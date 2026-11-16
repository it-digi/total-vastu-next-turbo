-- Consultant portal: profile fields, payouts, and the report builder (drafts + delivery).

-- ---------------------------------------------------------------------------
-- consultants: profile fields the portal edits / shows
-- ---------------------------------------------------------------------------
alter table public.consultants
  add column languages        text[]  not null default '{}',
  add column is_verified      boolean not null default false,          -- set by admins (service role) only
  add column is_listed        boolean not null default true,           -- the consultant's own "show me to customers" switch
  -- Share of each completed session's fee that is paid out. 10000 = 100%. Set by admins; the default
  -- is a placeholder until the real commercial split is decided.
  add column payout_share_bp  integer not null default 10000 check (payout_share_bp between 0 and 10000);

-- Hidden = either deactivated by an admin (is_active) or switched off by the consultant (is_listed).
-- The consultant can always read their own row, so the portal keeps working while unlisted.
drop policy "consultants: public directory" on public.consultants;
create policy "consultants: public directory" on public.consultants
  for select to anon, authenticated
  using ((is_active and is_listed) or profile_id = (select auth.uid()) or (select public.is_admin()));

-- available_slots must not offer an unlisted consultant either.
create or replace function public.available_slots(p_consultant uuid, p_date date)
returns table (slot_start timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.starts
    from public.consultants c
    join public.consultant_availability a
      on a.consultant_id = c.id and a.weekday = extract(dow from p_date)::smallint
    cross join lateral (select ((p_date + a.start_time) at time zone c.timezone) as starts) s
   where c.id = p_consultant
     and c.is_active and c.is_listed
     and s.starts >= now() + make_interval(mins => public.setting_int('booking_min_lead_minutes', 120))
     and s.starts <  now() + make_interval(days => public.setting_int('booking_horizon_days', 90))
     and not exists (
       select 1
         from public.busy_slots b
         left join public.bookings bk on bk.id = b.booking_id
        where b.consultant_id = c.id
          and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(s.starts, s.starts + make_interval(mins => c.duration_mins), '[)')
          and not (bk.status = 'pending_payment' and bk.hold_expires_at < now())
     )
   order by s.starts;
$$;

-- Consultants edit their own listing text and switches (fee, rating, verification stay admin-only).
grant update (languages, years_experience, is_listed) on public.consultants to authenticated;

-- ---------------------------------------------------------------------------
-- consultant_payouts: one row per consultant per month, written by admins / the payout job
-- ---------------------------------------------------------------------------
create table public.consultant_payouts (
  id            uuid primary key default gen_random_uuid(),
  consultant_id uuid not null references public.consultants (id) on delete restrict,
  period_month  date not null check (period_month = date_trunc('month', period_month)::date),
  amount_paise  integer not null check (amount_paise >= 0),
  status        text not null default 'pending' check (status in ('pending', 'completed')),
  paid_at       timestamptz,
  reference     text,
  created_at    timestamptz not null default now(),
  unique (consultant_id, period_month)
);
alter table public.consultant_payouts enable row level security;
create policy "payouts: read own or admin" on public.consultant_payouts
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.consultants c where c.id = consultant_payouts.consultant_id and c.profile_id = (select auth.uid()))
  );
grant select on public.consultant_payouts to authenticated;
grant all on public.consultant_payouts to service_role;

-- ---------------------------------------------------------------------------
-- Report builder
-- ---------------------------------------------------------------------------
-- Is the caller the consultant on this order? (assigned by an admin, or the consultant of a booking
-- that is attached to it)
create function public.is_order_consultant(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.order_assignments a
            where a.order_id = p_order and a.user_id = (select auth.uid()) and a.role = 'consultant'
         )
      or exists (
           select 1 from public.bookings b
             join public.consultants c on c.id = b.consultant_id
            where b.order_id = p_order and c.profile_id = (select auth.uid())
              and b.status in ('confirmed', 'completed')
         );
$$;
revoke execute on function public.is_order_consultant(uuid) from public, anon;
grant execute on function public.is_order_consultant(uuid) to authenticated, service_role;

create table public.report_drafts (
  order_id    uuid primary key references public.orders (id) on delete cascade,
  author_id   uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  step        smallint not null default 1 check (step between 1 and 4),
  analysis    jsonb not null default '{}'::jsonb,   -- {propertyType, builtUpArea, facing, floors}
  directions  jsonb not null default '[]'::jsonb,   -- [{direction, note}]
  remedies    jsonb not null default '[]'::jsonb,   -- [{title, detail}]
  pdf_path    text,                                  -- uploaded to the `reports` bucket under <order_id>/
  pdf_size_bytes bigint check (pdf_size_bytes is null or pdf_size_bytes >= 0),
  updated_at  timestamptz not null default now()
);
create index report_drafts_author_idx on public.report_drafts (author_id);
create trigger report_drafts_set_updated_at before update on public.report_drafts
  for each row execute function public.set_updated_at();

alter table public.report_drafts enable row level security;
create policy "drafts: consultant or admin" on public.report_drafts
  for all to authenticated
  using ((select public.is_admin()) or public.is_order_consultant(order_id))
  with check (author_id = (select auth.uid()) and ((select public.is_admin()) or public.is_order_consultant(order_id)));
grant select on public.report_drafts to authenticated;
grant insert (order_id, step, analysis, directions, remedies, pdf_path, pdf_size_bytes) on public.report_drafts to authenticated;
grant update (step, analysis, directions, remedies, pdf_path, pdf_size_bytes) on public.report_drafts to authenticated;
grant all on public.report_drafts to service_role;

-- Deliver the finished report: stores the structured analysis, publishes the PDF as the next version and
-- moves the order to `delivered`. The consultant is the reviewer AND the author here, so an order that
-- has not been through the report-generator steps yet is walked through them (every step is a valid row in
-- order_transitions; the order_events trail records each one).
create function public.consultant_deliver_report(
  p_order      uuid,
  p_path       text,
  p_size       bigint,
  p_directions jsonb,
  p_remedies   jsonb,
  p_analysis   jsonb default '{}'::jsonb
)
returns public.reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_order  public.orders;
  v_report public.reports;
  v_step   public.order_status;
begin
  if v_uid is null or not (public.is_admin() or public.is_order_consultant(p_order)) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;

  select * into v_order from public.orders where id = p_order for update;
  if not found or v_order.status not in ('paid', 'data_verification', 'report_preparation', 'in_review') then
    raise exception 'order_not_deliverable' using errcode = 'check_violation';
  end if;
  if p_path is null or p_path not like p_order::text || '/%' then
    raise exception 'invalid_path: must start with <order_id>/' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_directions) is distinct from 'array' or jsonb_typeof(p_remedies) is distinct from 'array' then
    raise exception 'invalid_report' using errcode = 'check_violation';
  end if;

  select * into v_report from public.reports where order_id = p_order for update;
  if not found then
    insert into public.reports (order_id, user_id, title, created_by)
    values (p_order, v_order.user_id, (select p.name from public.properties p where p.id = v_order.property_id), v_uid)
    returning * into v_report;
  end if;

  insert into public.report_versions (report_id, version, pdf_path, pdf_size_bytes, created_by)
  values (v_report.id, v_report.current_version + 1, p_path, p_size, v_uid);

  update public.reports
     set directions_summary = coalesce(p_analysis, '{}'::jsonb) || jsonb_build_object('directions', p_directions),
         remedies = p_remedies
   where id = v_report.id;

  -- paid -> data_verification -> report_preparation -> in_review -> delivered
  foreach v_step in array array['data_verification', 'report_preparation', 'in_review', 'delivered']::public.order_status[] loop
    exit when v_order.status = 'delivered';
    if (v_order.status = 'paid' and v_step = 'data_verification')
       or (v_order.status = 'data_verification' and v_step = 'report_preparation')
       or (v_order.status = 'report_preparation' and v_step = 'in_review')
       or (v_order.status = 'in_review' and v_step = 'delivered') then
      update public.orders set status = v_step where id = p_order returning * into v_order;
    end if;
  end loop;

  delete from public.report_drafts where order_id = p_order;
  select * into v_report from public.reports where id = v_report.id;
  return v_report;
end;
$$;
revoke execute on function public.consultant_deliver_report(uuid, text, bigint, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.consultant_deliver_report(uuid, text, bigint, jsonb, jsonb, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Replies: the consultant of a booking attached to the order may answer too (not only assigned staff)
-- ---------------------------------------------------------------------------
drop policy "replies: staff answer" on public.question_replies;
create policy "replies: staff answer" on public.question_replies
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      (select public.is_admin())
      or exists (
        select 1 from public.questions q
          join public.reports r on r.id = q.report_id
         where q.id = question_replies.question_id
           and (
             exists (select 1 from public.order_assignments a where a.order_id = r.order_id and a.user_id = (select auth.uid()))
             or public.is_order_consultant(r.order_id)
           )
      )
    )
  );
