-- Total Vastu — core: extensions, enums, identity (profiles + roles), settings, audit log.
--
-- Design rules (apply to every migration)
--   * money is integer paise (INR * 100); prices are always snapshotted onto the row that charges them
--   * every table has RLS enabled; grants are explicit (nothing is auto-exposed)
--   * customers never write status / price / payment columns: those move through SECURITY DEFINER
--     functions or the service role
--   * fixed state machines are enums; extensible catalogs (products, transitions, settings) are tables
--   * financial / legal records are never cascade-deleted with a user (ON DELETE RESTRICT)
--   * every foreign key is indexed; hot append-only tables get BRIN indexes on created_at

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums (fixed vocabularies backed by state machines or SQL constraints)
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('customer', 'consultant', 'report_generator', 'admin');
create type public.property_type as enum ('residential', 'commercial', 'industrial');
create type public.order_status as enum (
  'draft',               -- customer still filling the order flow
  'awaiting_payment',    -- submitted, payment created but not captured
  'paid',                -- "Payment Confirmed"
  'data_verification',   -- "Data Verification"
  'report_preparation',  -- "Report Preparation"
  'in_review',           -- "Review & Approval"
  'delivered',           -- "Final Delivery"
  'cancelled',
  'refunded'
);
create type public.order_file_kind as enum (
  'floor_plan', 'compass_entrance', 'compass_center', 'compass_last_wall'
);
create type public.booking_status as enum (
  'pending_payment', 'confirmed', 'completed', 'cancelled', 'no_show'
);
create type public.payment_purpose as enum ('report_order', 'consultation');
create type public.payment_status as enum ('created', 'paid', 'failed', 'refunded');
create type public.question_status as enum ('open', 'answered');

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users). Holds identity only — roles live in user_roles.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  phone       text,
  email       text,
  full_name   text check (full_name is null or char_length(full_name) between 1 and 120),
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index profiles_phone_key on public.profiles (phone) where phone is not null;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- A user can hold several roles (a consultant may also be a customer; an admin may also generate
-- reports). Granting a role is an admin / service-role operation, never user-supplied.
create table public.user_roles (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.app_role not null,
  granted_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (user_id, role)
);
create index user_roles_role_idx on public.user_roles (role);
create index user_roles_granted_by_idx on public.user_roles (granted_by) where granted_by is not null;

-- Role helpers. SECURITY DEFINER so policies can call them without needing SELECT on
-- user_roles, and so they cannot recurse into user_roles' own RLS.
create function public.has_role(r public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid()) and ur.role = r
  );
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('admin');
$$;

-- New auth user -> profile + the customer role. Elevating a role is a manual / service-role
-- operation, never derived from user-supplied metadata.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, phone, email)
  values (new.id, nullif(new.phone, ''), nullif(new.email, ''))
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role)
  values (new.id, 'customer')
  on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep phone/email in sync when auth changes them.
create function public.sync_profile_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
     set phone = nullif(new.phone, ''), email = nullif(new.email, '')
   where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_contact_updated
  after update of phone, email on auth.users
  for each row execute function public.sync_profile_contact();

-- ---------------------------------------------------------------------------
-- app_settings: operational knobs (limits, windows, default tax). Prices live in `products`.
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_at  timestamptz not null default now()
);
create trigger app_settings_set_updated_at before update on public.app_settings
  for each row execute function public.set_updated_at();

insert into public.app_settings (key, value, description) values
  ('booking_min_lead_minutes',  '120'::jsonb,  'Earliest a consultation can be booked from now'),
  ('booking_horizon_days',      '90'::jsonb,   'How far ahead a consultation can be booked'),
  ('booking_hold_minutes',      '15'::jsonb,   'How long an unpaid booking holds its slot'),
  ('booking_free_cancel_hours', '4'::jsonb,    'Customer can cancel up to this many hours before start'),
  ('max_open_booking_holds',    '3'::jsonb,    'Unpaid slot holds one customer may keep at once'),
  ('max_floor_plans_per_order', '5'::jsonb,    'Floor plan files allowed on one order'),
  ('default_tax_rate_bp',       '1800'::jsonb, 'GST in basis points for services without their own rate (prices are tax-inclusive)');

create function public.setting_int(p_key text, p_default int default 0)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::int from public.app_settings where key = p_key), p_default);
$$;

-- ---------------------------------------------------------------------------
-- audit_log: who changed which configuration / money row, with before/after.
-- Append-only (no grants to anyone but the service role); admins can read.
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid,                       -- auth.uid(); null for service-role / system changes
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name  text not null,
  row_id      text,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_log_row_idx on public.audit_log (table_name, row_id, created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id) where actor_id is not null;
create index audit_log_created_brin on public.audit_log using brin (created_at);

-- Generic row-change recorder. Usage: execute function public.audit_row_change('<pk column>').
-- The `raw` column (provider payloads) is stripped to keep the log small.
create function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'raw' end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'raw' end;
begin
  insert into public.audit_log (actor_id, action, table_name, row_id, old_data, new_data)
  values (
    (select auth.uid()), tg_op, tg_table_name,
    coalesce(v_new, v_old) ->> coalesce(tg_argv[0], 'id'),
    v_old, v_new
  );
  return null;
end;
$$;

create trigger audit_app_settings after insert or update or delete on public.app_settings
  for each row execute function public.audit_row_change('key');
create trigger audit_user_roles after insert or update or delete on public.user_roles
  for each row execute function public.audit_row_change('user_id');

-- ---------------------------------------------------------------------------
-- RLS + grants
-- ---------------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.user_roles   enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_log    enable row level security;

grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;   -- NOT phone/email
grant select on public.user_roles to authenticated;
grant insert, delete on public.user_roles to authenticated;                 -- gated to admins by RLS
grant select on public.app_settings to authenticated;
grant insert, update, delete on public.app_settings to authenticated;       -- gated to admins by RLS
grant select on public.audit_log to authenticated;                          -- gated to admins by RLS
grant all on public.profiles, public.user_roles, public.app_settings, public.audit_log to service_role;

create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "user_roles: read own or admin" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "user_roles: admin grants" on public.user_roles
  for insert to authenticated with check ((select public.is_admin()));
create policy "user_roles: admin revokes" on public.user_roles
  for delete to authenticated using ((select public.is_admin()));

create policy "settings: read" on public.app_settings
  for select to authenticated using (true);
create policy "settings: admin write" on public.app_settings
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "audit_log: admin read" on public.audit_log
  for select to authenticated using ((select public.is_admin()));

revoke execute on function public.has_role(public.app_role) from public, anon;
revoke execute on function public.is_admin() from public;
revoke execute on function public.setting_int(text, int) from public, anon;
grant execute on function public.has_role(public.app_role) to authenticated, service_role;
-- anon needs this too: RLS policies on public tables (e.g. the consultant directory) call it, and
-- policy expressions run with the caller's privileges. It returns false when there is no user.
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.setting_int(text, int) to authenticated, service_role;
