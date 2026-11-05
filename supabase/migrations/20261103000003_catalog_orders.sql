-- Catalog + orders: what we sell (products), what it is about (properties), and the fulfilment
-- pipeline (orders -> assignments -> report versions -> delivery).
--
-- Why this shape
--   * products   : price, GST, SLA and free-question allowance live on a sellable row, not in code,
--                  so adding a report type / tier is an INSERT. Orders point at a product and snapshot
--                  the charged amount at checkout.
--   * properties : a customer's real-world property is its own entity, reusable across orders and
--                  consultations, and frozen once a submitted order references it.
--   * order_transitions : the status machine is data (who may move X -> Y), not a hard-coded function.
--   * order_assignments : staff work orders per role (report_generator, consultant) — many staff,
--                  many roles, one assignee per role per order.
--   * report_versions   : every uploaded PDF is kept; `reports` mirrors the current one.

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------
create table public.products (
  id              uuid primary key default gen_random_uuid(),
  sku             text not null unique check (sku ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind            text not null default 'report' check (kind in ('report')),   -- widen when new kinds ship
  name            text not null check (char_length(name) between 1 and 120),
  description     text,
  property_type   public.property_type,                       -- null = sold for any property type
  price_paise     integer not null check (price_paise >= 0),  -- tax-inclusive
  tax_rate_bp     integer not null default 1800 check (tax_rate_bp between 0 and 10000),
  sla_hours       integer not null default 48 check (sla_hours > 0),
  free_questions  integer not null default 1 check (free_questions >= 0),
  sort_order      integer not null default 0,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index products_lookup_idx on public.products (kind, property_type, sort_order) where is_active;
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.audit_row_change('id');

-- Picks the product to sell for a property type: most specific match, then lowest sort_order.
create function public.default_report_product(p_type public.property_type)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
    from public.products p
   where p.kind = 'report' and p.is_active and (p.property_type = p_type or p.property_type is null)
   order by (p.property_type is null), p.sort_order, p.created_at
   limit 1;
$$;

-- ---------------------------------------------------------------------------
-- properties
-- ---------------------------------------------------------------------------
create table public.properties (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  property_type  public.property_type not null,
  name           text not null check (char_length(btrim(name)) between 1 and 120),
  address_line   text check (address_line is null or char_length(address_line) <= 300),
  city           text not null check (char_length(btrim(city)) between 1 and 80),
  state          text check (state is null or char_length(state) <= 80),
  postal_code    text check (postal_code is null or char_length(postal_code) <= 12),
  country        text not null default 'IN' check (char_length(country) = 2),
  latitude       numeric(9, 6) check (latitude is null or latitude between -90 and 90),
  longitude      numeric(9, 6) check (longitude is null or longitude between -180 and 180),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index properties_user_idx on public.properties (user_id, created_at desc);
create trigger properties_set_updated_at before update on public.properties
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------------------
create sequence public.order_number_seq start 10000;

create table public.orders (
  id                   uuid primary key default gen_random_uuid(),
  order_number         text not null unique default ('VST-' || nextval('public.order_number_seq')),
  user_id              uuid not null references public.profiles (id) on delete restrict,
  product_id           uuid not null references public.products (id) on delete restrict,
  property_id          uuid not null references public.properties (id) on delete restrict,
  status               public.order_status not null default 'draft',
  amount_paise         integer check (amount_paise is null or amount_paise >= 0),   -- snapshot at checkout
  submitted_at         timestamptz,
  paid_at              timestamptz,
  expected_delivery_at timestamptz,
  delivered_at         timestamptz,
  cancelled_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at);            -- staff work queues
create index orders_product_idx on public.orders (product_id);
create index orders_property_idx on public.orders (property_id);
-- One in-progress draft per customer: the order flow always resumes it.
create unique index orders_one_draft_per_user on public.orders (user_id) where status = 'draft';
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- Staff <-> order, per role. Reassigning = updating user_id.
create table public.order_assignments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete restrict,
  role         public.app_role not null check (role in ('report_generator', 'consultant')),
  assigned_by  uuid references public.profiles (id) on delete set null,
  assigned_at  timestamptz not null default now(),
  unique (order_id, role)
);
create index order_assignments_user_idx on public.order_assignments (user_id);
create index order_assignments_assigned_by_idx on public.order_assignments (assigned_by) where assigned_by is not null;
create trigger audit_order_assignments after insert or update or delete on public.order_assignments
  for each row execute function public.audit_row_change('order_id');

create table public.order_events (
  id           bigint generated always as identity primary key,
  order_id     uuid not null references public.orders (id) on delete cascade,
  from_status  public.order_status,
  status       public.order_status not null,
  note         text,
  actor_id     uuid,
  created_at   timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);
create index order_events_created_brin on public.order_events using brin (created_at);

-- ---------------------------------------------------------------------------
-- Status machine as data. allowed_roles = which staff roles may trigger the move through
-- staff_set_order_status(); an EMPTY array means system-only (payment capture, checkout).
-- ---------------------------------------------------------------------------
create table public.order_transitions (
  from_status    public.order_status not null,
  to_status      public.order_status not null,
  allowed_roles  public.app_role[] not null default '{}',
  primary key (from_status, to_status),
  check (from_status <> to_status)
);
create trigger audit_order_transitions after insert or update or delete on public.order_transitions
  for each row execute function public.audit_row_change('from_status');

insert into public.order_transitions (from_status, to_status, allowed_roles) values
  ('draft',              'awaiting_payment',   '{}'),
  ('draft',              'cancelled',          '{admin}'),
  ('awaiting_payment',   'paid',               '{}'),
  ('awaiting_payment',   'cancelled',          '{admin}'),
  ('paid',               'data_verification',  '{report_generator,admin}'),
  ('paid',               'cancelled',          '{admin}'),
  ('paid',               'refunded',           '{admin}'),
  ('data_verification',  'report_preparation', '{report_generator,admin}'),
  ('data_verification',  'cancelled',          '{admin}'),
  ('data_verification',  'refunded',           '{admin}'),
  ('report_preparation', 'in_review',          '{report_generator,admin}'),
  ('report_preparation', 'refunded',           '{admin}'),
  ('in_review',          'delivered',          '{consultant,admin}'),
  ('in_review',          'report_preparation', '{consultant,admin}'),   -- reviewer sends it back
  ('in_review',          'refunded',           '{admin}'),
  ('delivered',          'refunded',           '{admin}');

-- ---------------------------------------------------------------------------
-- reports + report_versions
-- ---------------------------------------------------------------------------
create table public.reports (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null unique references public.orders (id) on delete restrict,
  user_id             uuid not null references public.profiles (id) on delete restrict,
  title               text not null,
  current_version     integer not null default 0,
  -- mirror of the current version (maintained by trigger) so reads need no join
  pdf_path            text,                                   -- object path inside the private `reports` bucket
  pdf_size_bytes      bigint check (pdf_size_bytes is null or pdf_size_bytes >= 0),
  page_count          integer check (page_count is null or page_count > 0),
  directions_summary  jsonb not null default '{}'::jsonb,
  remedies            jsonb not null default '[]'::jsonb,
  created_by          uuid references public.profiles (id) on delete set null,
  delivered_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index reports_user_idx on public.reports (user_id, delivered_at desc);
create trigger reports_set_updated_at before update on public.reports
  for each row execute function public.set_updated_at();

create table public.report_versions (
  id              uuid primary key default gen_random_uuid(),
  report_id       uuid not null references public.reports (id) on delete cascade,
  version         integer not null check (version > 0),
  pdf_path        text not null unique,
  pdf_size_bytes  bigint check (pdf_size_bytes is null or pdf_size_bytes >= 0),
  page_count      integer check (page_count is null or page_count > 0),
  notes           text,
  created_by      uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (report_id, version)
);
create index report_versions_created_by_idx on public.report_versions (created_by) where created_by is not null;

create function public.report_versions_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.reports
     set current_version = new.version, pdf_path = new.pdf_path,
         pdf_size_bytes = new.pdf_size_bytes, page_count = new.page_count
   where id = new.report_id;
  return new;
end;
$$;
create trigger report_versions_after_insert after insert on public.report_versions
  for each row execute function public.report_versions_after_insert();

-- ---------------------------------------------------------------------------
-- Guards + side effects on orders
-- ---------------------------------------------------------------------------
create function public.properties_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.anonymising', true), '') = 'on' then
    return new;                                   -- set only inside anonymise_user (service role)
  end if;
  if exists (
    select 1 from public.orders o
     where o.property_id = new.id and o.status not in ('draft', 'awaiting_payment', 'cancelled')
  ) then
    raise exception 'property_locked: a submitted order references this property'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger properties_lock before update on public.properties
  for each row execute function public.properties_lock();

create function public.orders_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sla int;
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'immutable_column: user_id' using errcode = 'check_violation';
  end if;
  if old.status not in ('draft', 'awaiting_payment')
     and (new.product_id is distinct from old.product_id or new.property_id is distinct from old.property_id) then
    raise exception 'order_locked: product / property cannot change after payment' using errcode = 'check_violation';
  end if;

  if new.status is distinct from old.status then
    if not exists (
      select 1 from public.order_transitions t where t.from_status = old.status and t.to_status = new.status
    ) then
      raise exception 'invalid_order_transition: % -> %', old.status, new.status
        using errcode = 'check_violation';
    end if;

    if new.status = 'awaiting_payment' then
      new.submitted_at := coalesce(new.submitted_at, now());
    elsif new.status = 'paid' then
      select p.sla_hours into v_sla from public.products p where p.id = new.product_id;
      new.paid_at := now();
      new.expected_delivery_at := now() + make_interval(hours => coalesce(v_sla, 48));
    elsif new.status = 'delivered' then
      if not exists (select 1 from public.reports r where r.order_id = new.id and r.pdf_path is not null) then
        raise exception 'report_missing: upload the report PDF before delivery'
          using errcode = 'check_violation';
      end if;
      new.delivered_at := now();
    elsif new.status in ('cancelled', 'refunded') then
      new.cancelled_at := coalesce(new.cancelled_at, now());
    end if;
  end if;
  return new;
end;
$$;
create trigger orders_before_update before update on public.orders
  for each row execute function public.orders_before_update();

create function public.orders_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_body  text;
  v_name  text;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  insert into public.order_events (order_id, from_status, status, actor_id)
  values (new.id, old.status, new.status, (select auth.uid()));

  if new.status = 'delivered' then
    update public.reports set delivered_at = new.delivered_at where order_id = new.id;
  end if;

  select p.name into v_name from public.properties p where p.id = new.property_id;
  select case new.status
           when 'paid'               then 'Payment confirmed'
           when 'data_verification'  then 'We are verifying your data'
           when 'report_preparation' then 'Your report is being prepared'
           when 'delivered'          then 'Your Vastu report is ready'
           when 'refunded'           then 'Order refunded'
           when 'cancelled'          then 'Order cancelled'
         end,
         case new.status
           when 'paid'               then 'Order ' || new.order_number || ' is confirmed.'
           when 'data_verification'  then 'Our team is checking floor dimensions and compass orientation.'
           when 'report_preparation' then 'Energy mapping and zone calculations are under way.'
           when 'delivered'          then v_name || ' — view or download your report.'
         end
    into v_title, v_body;

  if v_title is not null then
    perform public.notify_user(
      new.user_id, 'order_' || new.status::text, v_title, v_body, '/reports/' || new.id::text,
      jsonb_build_object('order_id', new.id, 'order_number', new.order_number),
      case when new.status = 'delivered' then array['sms']::public.notification_channel[]
           else '{}'::public.notification_channel[] end
    );
  end if;
  return new;
end;
$$;
create trigger orders_after_update after update on public.orders
  for each row execute function public.orders_after_update();

-- ---------------------------------------------------------------------------
-- order_files (metadata for objects in the private `order-files` bucket)
-- ---------------------------------------------------------------------------
create table public.order_files (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id) on delete cascade,
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  kind          public.order_file_kind not null,
  storage_path  text not null unique,
  file_name     text not null check (char_length(file_name) between 1 and 255),
  mime_type     text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes    integer not null check (size_bytes > 0 and size_bytes <= 10 * 1024 * 1024),
  created_at    timestamptz not null default now(),
  -- object path must live under <user>/<order>/ so storage policies and this row agree
  constraint order_files_path_matches check (storage_path like user_id::text || '/' || order_id::text || '/%')
);
create index order_files_order_idx on public.order_files (order_id);
create index order_files_user_idx on public.order_files (user_id);
-- exactly one photo per compass slot; any number (capped by trigger) of floor plans
create unique index order_files_one_per_compass_slot on public.order_files (order_id, kind)
  where kind <> 'floor_plan';

create function public.order_files_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_max int := public.setting_int('max_floor_plans_per_order', 5);
begin
  if new.kind = 'floor_plan' then
    perform pg_advisory_xact_lock(hashtextextended(new.order_id::text, 0));
    if (select count(*) from public.order_files f where f.order_id = new.order_id and f.kind = 'floor_plan') >= v_max then
      raise exception 'floor_plan_limit: at most % floor plan files per order', v_max
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
create trigger order_files_limit before insert on public.order_files
  for each row execute function public.order_files_limit();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.products          enable row level security;
alter table public.properties        enable row level security;
alter table public.orders            enable row level security;
alter table public.order_assignments enable row level security;
alter table public.order_events      enable row level security;
alter table public.order_transitions enable row level security;
alter table public.order_files       enable row level security;
alter table public.reports           enable row level security;
alter table public.report_versions   enable row level security;

-- products: a public catalog (landing page pricing), admin-managed
create policy "products: public read" on public.products for select to anon, authenticated using (true);
create policy "products: admin write" on public.products
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;   -- gated to admins by RLS

-- properties: the owner manages them; staff see those attached to an order they can see
create policy "properties: read own, via order, or admin" on public.properties
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_admin())
    or exists (select 1 from public.orders o where o.property_id = properties.id)   -- orders RLS applies
  );
create policy "properties: create own" on public.properties
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "properties: edit own" on public.properties
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "properties: delete own" on public.properties
  for delete to authenticated using (user_id = (select auth.uid()));
grant select, delete on public.properties to authenticated;
grant insert (property_type, name, address_line, city, state, postal_code, latitude, longitude)
  on public.properties to authenticated;
grant update (property_type, name, address_line, city, state, postal_code, latitude, longitude)
  on public.properties to authenticated;

-- orders: customers READ their own; all writes go through save_order_draft / create_payment / staff RPCs.
create policy "orders: read own, assigned, queue or admin" on public.orders
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_admin())
    or exists (select 1 from public.order_assignments a where a.order_id = orders.id and a.user_id = (select auth.uid()))
    or (status in ('paid', 'data_verification', 'report_preparation', 'in_review')
        and (select public.has_role('report_generator')))
  );
create policy "orders: delete own draft" on public.orders
  for delete to authenticated
  using (user_id = (select auth.uid()) and status = 'draft');
grant select, delete on public.orders to authenticated;

create policy "order_assignments: read own or admin" on public.order_assignments
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
grant select on public.order_assignments to authenticated;

create policy "order_events: read via order" on public.order_events
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_events.order_id));
grant select on public.order_events to authenticated;

create policy "order_transitions: read" on public.order_transitions for select to authenticated using (true);
create policy "order_transitions: admin write" on public.order_transitions
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, insert, update, delete on public.order_transitions to authenticated;

create policy "order_files: read via order" on public.order_files
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_files.order_id));
create policy "order_files: add to own editable order" on public.order_files
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.orders o
      where o.id = order_files.order_id and o.user_id = (select auth.uid()) and o.status in ('draft', 'awaiting_payment')
    )
  );
create policy "order_files: remove from own editable order" on public.order_files
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.orders o
      where o.id = order_files.order_id and o.user_id = (select auth.uid()) and o.status in ('draft', 'awaiting_payment')
    )
  );
grant select, delete on public.order_files to authenticated;
grant insert (order_id, kind, storage_path, file_name, mime_type, size_bytes) on public.order_files to authenticated;

-- reports: customers see only delivered reports; staff see the ones they work on
create policy "reports: read own delivered, assigned or admin" on public.reports
  for select to authenticated
  using (
    (user_id = (select auth.uid()) and delivered_at is not null)
    or (select public.is_admin())
    or exists (select 1 from public.order_assignments a where a.order_id = reports.order_id and a.user_id = (select auth.uid()))
  );
grant select on public.reports to authenticated;

-- report_versions: staff only (customers never see drafts / superseded versions)
create policy "report_versions: staff read" on public.report_versions
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.reports r
        join public.order_assignments a on a.order_id = r.order_id
       where r.id = report_versions.report_id and a.user_id = (select auth.uid())
    )
  );
grant select on public.report_versions to authenticated;

grant all on public.products, public.properties, public.orders, public.order_assignments, public.order_events,
             public.order_transitions, public.order_files, public.reports, public.report_versions to service_role;
grant usage, select on sequence public.order_number_seq to service_role;
grant usage on all sequences in schema public to service_role;

revoke execute on function public.default_report_product(public.property_type) from public, anon;
grant execute on function public.default_report_product(public.property_type) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- save_order_draft: the ONLY way a customer creates / edits an order. Creates (or updates) the
-- property and the draft order together and resolves the product server-side.
-- ---------------------------------------------------------------------------
create function public.save_order_draft(
  p_property_type public.property_type,
  p_name          text,
  p_city          text,
  p_state         text default null,
  p_address       text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_product uuid;
  v_order   public.orders;
  v_prop    uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'insufficient_privilege';
  end if;

  v_product := public.default_report_product(p_property_type);
  if v_product is null then
    raise exception 'product_unavailable' using errcode = 'check_violation';
  end if;

  -- serialize double-submits / two tabs for the same customer
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 2));

  select * into v_order from public.orders
   where user_id = v_uid and status in ('draft', 'awaiting_payment')
   order by created_at desc limit 1
   for update;

  if found then
    update public.properties
       set property_type = p_property_type, name = p_name, city = p_city, state = p_state,
           address_line = coalesce(p_address, address_line)
     where id = v_order.property_id;
    update public.orders set product_id = v_product where id = v_order.id returning * into v_order;
  else
    insert into public.properties (user_id, property_type, name, city, state, address_line)
    values (v_uid, p_property_type, p_name, p_city, p_state, p_address)
    returning id into v_prop;
    insert into public.orders (user_id, product_id, property_id)
    values (v_uid, v_product, v_prop)
    returning * into v_order;
  end if;
  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff operations
-- ---------------------------------------------------------------------------

-- Move an order along the status machine. Allowed when the move exists in order_transitions AND the
-- caller is admin or is assigned to the order in one of the roles that transition allows.
create function public.staff_set_order_status(p_order uuid, p_status public.order_status, p_note text default null)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_order public.orders;
  v_roles public.app_role[];
begin
  -- one generic answer for "no such order" and "not yours" so ids cannot be probed
  if v_uid is null or not (
    public.is_admin()
    or exists (select 1 from public.order_assignments a where a.order_id = p_order and a.user_id = v_uid)
  ) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;

  select * into v_order from public.orders where id = p_order for update;
  if not found then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;

  select t.allowed_roles into v_roles
    from public.order_transitions t
   where t.from_status = v_order.status and t.to_status = p_status;
  if not found then
    raise exception 'invalid_order_transition: % -> %', v_order.status, p_status using errcode = 'check_violation';
  end if;
  if coalesce(array_length(v_roles, 1), 0) = 0 then
    raise exception 'forbidden_status: % is system-controlled', p_status using errcode = 'insufficient_privilege';
  end if;

  if not (
    (public.is_admin() and 'admin' = any (v_roles))
    or exists (
      select 1 from public.order_assignments a
       where a.order_id = p_order and a.user_id = v_uid and a.role = any (v_roles)
    )
  ) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;

  update public.orders set status = p_status where id = p_order returning * into v_order;
  if p_note is not null then
    update public.order_events set note = left(p_note, 1000)
     where id = (select max(e.id) from public.order_events e where e.order_id = p_order);
  end if;
  return v_order;
end;
$$;

-- Admin assigns (or reassigns) an order to a staff member for a role.
create function public.assign_order(p_order uuid, p_user uuid, p_role public.app_role)
returns public.order_assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.order_assignments;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  if p_role not in ('report_generator', 'consultant') then
    raise exception 'invalid_role' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.user_roles ur where ur.user_id = p_user and ur.role = p_role) then
    raise exception 'user_lacks_role: %', p_role using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.orders o where o.id = p_order) then
    raise exception 'order_not_found' using errcode = 'no_data_found';
  end if;

  insert into public.order_assignments (order_id, user_id, role, assigned_by)
  values (p_order, p_user, p_role, (select auth.uid()))
  on conflict (order_id, role)
  do update set user_id = excluded.user_id, assigned_by = excluded.assigned_by, assigned_at = now()
  returning * into v_row;

  perform public.notify_user(p_user, 'order_assigned', 'New order assigned', null, null,
                             jsonb_build_object('order_id', p_order, 'role', p_role));
  return v_row;
end;
$$;

-- A report generator picks an unassigned order from the work queue.
create function public.claim_order(p_order uuid)
returns public.order_assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.order_assignments;
begin
  if v_uid is null or not public.has_role('report_generator') then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  if not exists (
    select 1 from public.orders o
     where o.id = p_order and o.status in ('paid', 'data_verification', 'report_preparation', 'in_review')
  ) then
    raise exception 'order_not_claimable' using errcode = 'check_violation';
  end if;

  insert into public.order_assignments (order_id, user_id, role, assigned_by)
  values (p_order, v_uid, 'report_generator', v_uid)
  on conflict (order_id, role) do nothing
  returning * into v_row;

  if not found then
    select * into v_row from public.order_assignments a where a.order_id = p_order and a.role = 'report_generator';
    if v_row.user_id <> v_uid then
      raise exception 'already_assigned' using errcode = 'unique_violation';
    end if;
  end if;
  return v_row;
end;
$$;

-- Attach a PDF (already uploaded to the `reports` bucket under <order_id>/…) as the next report version.
create function public.publish_report_version(
  p_order uuid, p_path text, p_size bigint default null, p_pages int default null, p_notes text default null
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
begin
  select * into v_order from public.orders where id = p_order for update;
  if v_uid is null or not found or not (
    public.is_admin()
    or exists (select 1 from public.order_assignments a where a.order_id = p_order and a.user_id = v_uid and a.role = 'report_generator')
  ) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  if v_order.status not in ('report_preparation', 'in_review') then
    raise exception 'order_not_in_production' using errcode = 'check_violation';
  end if;
  if p_path is null or p_path not like p_order::text || '/%' then
    raise exception 'invalid_path: must start with <order_id>/' using errcode = 'check_violation';
  end if;

  select * into v_report from public.reports where order_id = p_order for update;
  if not found then
    insert into public.reports (order_id, user_id, title, created_by)
    values (p_order, v_order.user_id, (select p.name from public.properties p where p.id = v_order.property_id), v_uid)
    returning * into v_report;
  end if;

  insert into public.report_versions (report_id, version, pdf_path, pdf_size_bytes, page_count, notes, created_by)
  values (v_report.id, v_report.current_version + 1, p_path, p_size, p_pages, p_notes, v_uid);

  select * into v_report from public.reports where id = v_report.id;
  return v_report;
end;
$$;

revoke execute on function public.save_order_draft(public.property_type, text, text, text, text) from public, anon;
revoke execute on function public.staff_set_order_status(uuid, public.order_status, text) from public, anon;
revoke execute on function public.assign_order(uuid, uuid, public.app_role) from public, anon;
revoke execute on function public.claim_order(uuid) from public, anon;
revoke execute on function public.publish_report_version(uuid, text, bigint, int, text) from public, anon;
grant execute on function public.save_order_draft(public.property_type, text, text, text, text) to authenticated, service_role;
grant execute on function public.staff_set_order_status(uuid, public.order_status, text) to authenticated, service_role;
grant execute on function public.assign_order(uuid, uuid, public.app_role) to authenticated, service_role;
grant execute on function public.claim_order(uuid) to authenticated, service_role;
grant execute on function public.publish_report_version(uuid, text, bigint, int, text) to authenticated, service_role;
