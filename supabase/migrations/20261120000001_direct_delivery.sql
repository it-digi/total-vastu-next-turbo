-- Direct delivery: the report generator's report goes straight to the customer. There is no consultant approval step.
--
-- Pipeline (one order):
--   paid -> data_verification -> report_preparation --deliver_generated_report--> delivered
-- A consultant only ever sees a report when the customer has booked (and paid for) a consultation with them and that
-- booking is attached to the order (the consultant app and the admin UI never assign consultants to orders). `in_review` stays in the enum (enum values cannot be dropped) but nothing moves an
-- order there any more.

-- ---------------------------------------------------------------------------
-- Status machine: the generator (or an admin) can deliver from report_preparation.
-- ---------------------------------------------------------------------------
insert into public.order_transitions (from_status, to_status, allowed_roles)
values ('report_preparation', 'delivered', '{report_generator,admin}')
on conflict (from_status, to_status) do update set allowed_roles = excluded.allowed_roles;

-- Orders already parked in review (from the previous flow) are simply delivered.
update public.orders set status = 'delivered' where status = 'in_review';

-- ---------------------------------------------------------------------------
-- The consultant approval + consultant-authored report builder are gone.
-- ---------------------------------------------------------------------------
drop function public.consultant_review_report(uuid, boolean, text);
drop function public.submit_report_for_review(uuid, text, bigint, int, jsonb, jsonb, jsonb, text);
drop function public.consultant_deliver_report(uuid, text, bigint, jsonb, jsonb, jsonb);
drop table public.report_drafts;

-- ---------------------------------------------------------------------------
-- Is the caller the consultant of a paid consultation that is attached to this order?
-- (An assignment no longer counts; the consultant app only reads through this function's rule.)
-- ---------------------------------------------------------------------------
create or replace function public.is_order_consultant(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
      join public.consultants c on c.id = b.consultant_id
     where b.order_id = p_order and c.profile_id = (select auth.uid())
       and b.status in ('confirmed', 'completed')
  );
$$;

-- The booked consultant reads the DELIVERED report (its PDF is then readable through the `reports` bucket policy,
-- which defers to this policy). Drafts and superseded versions stay staff-only.
create policy "reports: booked consultant reads delivered" on public.reports
  for select to authenticated
  using (delivered_at is not null and public.is_order_consultant(order_id));

-- ---------------------------------------------------------------------------
-- deliver_generated_report: publish the PDF as the next version, store the structured summary, and move the order
-- report_preparation -> delivered in one transaction. The customer is notified by the order status trigger.
-- ---------------------------------------------------------------------------
create function public.deliver_generated_report(
  p_order      uuid,
  p_path       text,
  p_size       bigint,
  p_pages      int,
  p_analysis   jsonb default '{}'::jsonb,
  p_directions jsonb default '[]'::jsonb,
  p_remedies   jsonb default '[]'::jsonb,
  p_notes      text default null
)
returns public.reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_status public.order_status;
  v_report public.reports;
begin
  if v_uid is null or not (public.is_admin() or public.is_order_generator(p_order)) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  select status into v_status from public.orders where id = p_order for update;
  if v_status is distinct from 'report_preparation' then
    raise exception 'order_not_in_preparation' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_directions) is distinct from 'array' or jsonb_typeof(p_remedies) is distinct from 'array'
     or jsonb_typeof(p_analysis) is distinct from 'object' then
    raise exception 'invalid_report' using errcode = 'check_violation';
  end if;

  -- version + path checks live in publish_report_version (same caller, same transaction)
  v_report := public.publish_report_version(p_order, p_path, p_size, p_pages, p_notes);

  update public.reports
     set directions_summary = p_analysis || jsonb_build_object('directions', p_directions),
         remedies = p_remedies
   where id = v_report.id;

  update public.orders set status = 'delivered' where id = p_order;
  update public.order_events set note = left(coalesce(p_notes, 'Report delivered'), 1000)
   where id = (select max(e.id) from public.order_events e where e.order_id = p_order);

  select * into v_report from public.reports where id = v_report.id;
  return v_report;
end;
$$;
revoke execute on function public.deliver_generated_report(uuid, text, bigint, int, jsonb, jsonb, jsonb, text) from public, anon;
grant execute on function public.deliver_generated_report(uuid, text, bigint, int, jsonb, jsonb, jsonb, text) to authenticated, service_role;
