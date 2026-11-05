-- Storage buckets + policies, the realtime publication, and scheduled housekeeping.

-- ---------------------------------------------------------------------------
-- Buckets (all private; the app hands out short-lived signed URLs)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('order-files',          'order-files',          false, 10 * 1024 * 1024,
     array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('reports',              'reports',              false, 50 * 1024 * 1024,
     array['application/pdf']),
  ('question-attachments', 'question-attachments', false, 5 * 1024 * 1024,
     array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- order-files: <user_id>/<order_id>/<file>
--   upload / delete: owner, only while the order is draft / awaiting_payment
--   read: owner, or anyone who can see the matching order_files row (assigned staff, admin)
-- ---------------------------------------------------------------------------
create policy "order-files: upload to own editable order" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'order-files'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.orders o
       where o.id::text = (storage.foldername(name))[2]
         and o.user_id = (select auth.uid())
         and o.status in ('draft', 'awaiting_payment')
    )
  );

create policy "order-files: read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'order-files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (select 1 from public.order_files f where f.storage_path = name)
    )
  );

create policy "order-files: delete from own editable order" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'order-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.orders o
       where o.id::text = (storage.foldername(name))[2]
         and o.user_id = (select auth.uid())
         and o.status in ('draft', 'awaiting_payment')
    )
  );

-- ---------------------------------------------------------------------------
-- reports: <order_id>/<file>
--   upload: admin, or the report generator assigned to that order
--   read:   the current PDF of a report the caller can see (customer once delivered),
--           or any version for assigned staff / admin (report_versions RLS decides)
-- ---------------------------------------------------------------------------
create policy "reports: staff upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'reports'
    and array_length(storage.foldername(name), 1) = 1
    and (
      (select public.is_admin())
      or exists (
        select 1 from public.order_assignments a
         where a.order_id::text = (storage.foldername(name))[1]
           and a.user_id = (select auth.uid())
           and a.role = 'report_generator'
      )
    )
  );

create policy "reports: read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'reports'
    and (
      exists (select 1 from public.reports r where r.pdf_path = name)
      or exists (select 1 from public.report_versions v where v.pdf_path = name)
    )
  );

-- ---------------------------------------------------------------------------
-- question-attachments: <user_id>/<file>
-- ---------------------------------------------------------------------------
create policy "question-attachments: upload own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'question-attachments'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "question-attachments: read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'question-attachments'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (select 1 from public.questions q where q.attachment_path = name)
      or exists (select 1 from public.question_replies qr where qr.attachment_path = name)
    )
  );

-- ---------------------------------------------------------------------------
-- Realtime (postgres_changes honours RLS: users only receive rows they can select)
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.orders,
  public.order_events,
  public.order_assignments,
  public.notifications,
  public.questions,
  public.question_replies,
  public.bookings,
  public.busy_slots;

-- ---------------------------------------------------------------------------
-- Housekeeping: release lapsed booking holds every minute. pg_cron ships with Supabase; if it is
-- unavailable (other Postgres), call release_expired_holds() from any scheduler instead.
-- ---------------------------------------------------------------------------
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('release-expired-booking-holds', '* * * * *', 'select public.release_expired_holds()');
exception when others then
  raise notice 'pg_cron unavailable (%); schedule public.release_expired_holds() externally', sqlerrm;
end;
$$;
