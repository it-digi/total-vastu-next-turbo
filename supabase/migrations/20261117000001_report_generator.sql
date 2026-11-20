-- Report generator: the work queue, per-floor workspace persistence, submit-for-review, and the
-- consultant's approve / send-back step.
--
-- Pipeline (one order):
--   paid --claim_order--> (assigned) --staff_set_order_status--> data_verification -> report_preparation
--        --submit_report_for_review--> in_review --consultant_review_report--> delivered | report_preparation
-- Everything reuses the existing status machine (order_transitions) and its audit trail (order_events).

-- ---------------------------------------------------------------------------
-- Is the caller the report generator assigned to this order?
-- ---------------------------------------------------------------------------
create function public.is_order_generator(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.order_assignments a
     where a.order_id = p_order and a.user_id = (select auth.uid()) and a.role = 'report_generator'
  );
$$;
revoke execute on function public.is_order_generator(uuid) from public, anon;
grant execute on function public.is_order_generator(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- report_workspaces: the generator's working state, one row per order floor.
--   floor_key = order_files.id of the floor-plan file (text, so a deleted file never blocks the row)
--   geometry  = plot polygon, rooms, entrances, items, scale, orientation (the app's `Geometry`)
--   review    = the reviewer's edits to findings / remedies (the app's `ConsultantReviewState`)
-- Written only through save_report_workspace() so the status and size checks cannot be skipped.
-- ---------------------------------------------------------------------------
create table public.report_workspaces (
  order_id    uuid not null references public.orders (id) on delete cascade,
  floor_key   text not null check (char_length(floor_key) between 1 and 64),
  page        smallint not null default 1 check (page between 1 and 500),
  geometry    jsonb not null default '{}'::jsonb check (jsonb_typeof(geometry) = 'object'),
  review      jsonb check (review is null or jsonb_typeof(review) = 'object'),
  updated_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (order_id, floor_key)
);
create index report_workspaces_updated_by_idx on public.report_workspaces (updated_by) where updated_by is not null;
create trigger report_workspaces_set_updated_at before update on public.report_workspaces
  for each row execute function public.set_updated_at();

alter table public.report_workspaces enable row level security;
create policy "workspaces: generator or admin read" on public.report_workspaces
  for select to authenticated
  using ((select public.is_admin()) or public.is_order_generator(order_id));
grant select on public.report_workspaces to authenticated;
grant all on public.report_workspaces to service_role;

create function public.save_report_workspace(
  p_order    uuid,
  p_floor    text,
  p_geometry jsonb,
  p_review   jsonb default null,
  p_page     smallint default 1
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_status public.order_status;
  v_at     timestamptz;
begin
  if v_uid is null or not (public.is_admin() or public.is_order_generator(p_order)) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  select status into v_status from public.orders where id = p_order;
  if v_status is null or v_status not in ('data_verification', 'report_preparation') then
    raise exception 'workspace_locked: the order is not being prepared' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_geometry) is distinct from 'object' or octet_length(p_geometry::text) > 2 * 1024 * 1024
     or (p_review is not null and (jsonb_typeof(p_review) is distinct from 'object' or octet_length(p_review::text) > 2 * 1024 * 1024)) then
    raise exception 'invalid_workspace' using errcode = 'check_violation';
  end if;
  -- the floor must be one of this order's floor plans
  if not exists (
    select 1 from public.order_files f where f.order_id = p_order and f.kind = 'floor_plan' and f.id::text = p_floor
  ) then
    raise exception 'unknown_floor' using errcode = 'check_violation';
  end if;

  insert into public.report_workspaces (order_id, floor_key, page, geometry, review, updated_by)
  values (p_order, p_floor, coalesce(p_page, 1), p_geometry, p_review, v_uid)
  on conflict (order_id, floor_key) do update
    set page = excluded.page, geometry = excluded.geometry, review = excluded.review, updated_by = excluded.updated_by
  returning updated_at into v_at;
  return v_at;
end;
$$;
revoke execute on function public.save_report_workspace(uuid, text, jsonb, jsonb, smallint) from public, anon;
grant execute on function public.save_report_workspace(uuid, text, jsonb, jsonb, smallint) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- generator_tasks: the generator's work list in one call.
--   * mine      : orders assigned to the caller (any stage, newest first)
--   * available : paid / in-verification orders nobody has claimed yet
-- A generator cannot read other people's assignments (RLS), so "is it free?" needs this function.
-- ---------------------------------------------------------------------------
create function public.generator_tasks()
returns table (
  order_id            uuid,
  order_number        text,
  status              public.order_status,
  mine                boolean,
  property_name       text,
  property_type       public.property_type,
  address             text,
  city                text,
  state               text,
  latitude            numeric,
  longitude           numeric,
  client_name         text,
  paid_at             timestamptz,
  expected_delivery_at timestamptz,
  floor_count         integer,
  last_note           text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not (public.has_role('report_generator') or public.is_admin()) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;

  return query
    select o.id, o.order_number, o.status, coalesce(a.user_id = v_uid, false),
           p.name, p.property_type, p.address_line, p.city, p.state, p.latitude, p.longitude,
           coalesce(nullif(btrim(pr.full_name), ''), case when pr.phone is not null then '+' || pr.phone end, 'Client'),
           o.paid_at, o.expected_delivery_at,
           (select count(*)::int from public.order_files f where f.order_id = o.id and f.kind = 'floor_plan'),
           (select e.note from public.order_events e where e.order_id = o.id and e.note is not null order by e.id desc limit 1)
      from public.orders o
      join public.properties p on p.id = o.property_id
      join public.profiles pr on pr.id = o.user_id
      left join public.order_assignments a on a.order_id = o.id and a.role = 'report_generator'
     where a.user_id = v_uid
        or (a.user_id is null and o.status in ('paid', 'data_verification', 'report_preparation'))
     order by (a.user_id = v_uid) desc nulls last, o.expected_delivery_at nulls last, o.created_at;
end;
$$;
revoke execute on function public.generator_tasks() from public, anon;
grant execute on function public.generator_tasks() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- submit_report_for_review: publish the PDF as the next version, store the structured summary, and move
-- the order report_preparation -> in_review (one transaction). Tells the assigned consultant.
-- ---------------------------------------------------------------------------
create function public.submit_report_for_review(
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
  v_uid      uuid := (select auth.uid());
  v_status   public.order_status;
  v_report   public.reports;
  v_consult  uuid;
  v_number   text;
begin
  if v_uid is null or not (public.is_admin() or public.is_order_generator(p_order)) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  select status, order_number into v_status, v_number from public.orders where id = p_order for update;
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
   where id = v_report.id
   returning * into v_report;

  update public.orders set status = 'in_review' where id = p_order;
  update public.order_events set note = left(coalesce(p_notes, 'Submitted for review'), 1000)
   where id = (select max(e.id) from public.order_events e where e.order_id = p_order);

  select a.user_id into v_consult from public.order_assignments a where a.order_id = p_order and a.role = 'consultant';
  if v_consult is not null then
    perform public.notify_user(v_consult, 'report_review', 'Report ready for review',
      'Order ' || v_number || ' is waiting for your review.', '/reports/' || p_order::text,
      jsonb_build_object('order_id', p_order));
  end if;
  return v_report;
end;
$$;
revoke execute on function public.submit_report_for_review(uuid, text, bigint, int, jsonb, jsonb, jsonb, text) from public, anon;
grant execute on function public.submit_report_for_review(uuid, text, bigint, int, jsonb, jsonb, jsonb, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- consultant_review_report: the consultant of the order approves (-> delivered) or sends it back
-- (-> report_preparation, note required). Works for an assigned consultant or the consultant of a
-- booking attached to the order, like consultant_deliver_report.
-- ---------------------------------------------------------------------------
create function public.consultant_review_report(p_order uuid, p_approve boolean, p_note text default null)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := (select auth.uid());
  v_order     public.orders;
  v_generator uuid;
begin
  if v_uid is null or not (public.is_admin() or public.is_order_consultant(p_order)) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  select * into v_order from public.orders where id = p_order for update;
  if not found or v_order.status <> 'in_review' then
    raise exception 'order_not_in_review' using errcode = 'check_violation';
  end if;
  if not p_approve and coalesce(btrim(p_note), '') = '' then
    raise exception 'note_required: say what needs to change' using errcode = 'check_violation';
  end if;

  update public.orders
     set status = case when p_approve then 'delivered'::public.order_status else 'report_preparation'::public.order_status end
   where id = p_order
   returning * into v_order;
  if p_note is not null then
    update public.order_events set note = left(p_note, 1000)
     where id = (select max(e.id) from public.order_events e where e.order_id = p_order);
  end if;

  if not p_approve then
    select a.user_id into v_generator from public.order_assignments a where a.order_id = p_order and a.role = 'report_generator';
    if v_generator is not null then
      perform public.notify_user(v_generator, 'report_returned', 'Report sent back',
        'Order ' || v_order.order_number || ': ' || left(p_note, 200), '/tasks/' || p_order::text,
        jsonb_build_object('order_id', p_order));
    end if;
  end if;
  return v_order;
end;
$$;
revoke execute on function public.consultant_review_report(uuid, boolean, text) from public, anon;
grant execute on function public.consultant_review_report(uuid, boolean, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The generator reads the customer's compass photos and floor plans through order_files / order-files
-- RLS ("read via order"), which already covers queue orders. Nothing to add there.
-- ---------------------------------------------------------------------------
