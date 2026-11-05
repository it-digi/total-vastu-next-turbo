-- Consultations: consultants, weekly availability, bookings, reviews, and the busy_slots table that
-- makes double-booking impossible (exclusion constraint) and doubles as a PII-free realtime feed for
-- the schedule screen.

create table public.consultants (
  id                  uuid primary key default gen_random_uuid(),
  profile_id          uuid unique references public.profiles (id) on delete set null,  -- login for the consultant app
  slug                text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name                text not null,
  -- rating is DERIVED from review aggregates so it can never drift from consultant_reviews
  rating_sum          bigint not null default 0 check (rating_sum >= 0),
  review_count        integer not null default 0 check (review_count >= 0),
  rating              numeric(2, 1) generated always as (
                        case when review_count = 0 then 0 else round(rating_sum::numeric / review_count, 1) end
                      ) stored,
  highlights          text[] not null default '{}',
  categories          public.property_type[] not null default '{}',
  tags                text[] not null default '{}',
  expertise           text[] not null default '{}',
  about               text not null default '',
  years_experience    integer not null default 0 check (years_experience >= 0),
  consultations_count integer not null default 0 check (consultations_count >= 0),
  fee_paise           integer not null check (fee_paise >= 0),   -- tax-inclusive
  duration_mins       integer not null default 60 check (duration_mins between 15 and 240),
  timezone            text not null default 'Asia/Kolkata',
  photo_url           text,
  list_photo_url      text,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index consultants_directory_idx on public.consultants (rating desc) where is_active;
create trigger consultants_set_updated_at before update on public.consultants
  for each row execute function public.set_updated_at();
create trigger audit_consultants after insert or update or delete on public.consultants
  for each row execute function public.audit_row_change('id');

-- Weekly template: one row per bookable start time (in the consultant's timezone).
create table public.consultant_availability (
  id            uuid primary key default gen_random_uuid(),
  consultant_id uuid not null references public.consultants (id) on delete cascade,
  weekday       smallint not null check (weekday between 0 and 6),   -- 0 = Sunday (matches extract(dow))
  start_time    time not null,
  unique (consultant_id, weekday, start_time)
);

create table public.bookings (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete restrict,
  consultant_id   uuid not null references public.consultants (id) on delete restrict,
  order_id        uuid references public.orders (id) on delete set null,   -- report under discussion
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  status          public.booking_status not null default 'pending_payment',
  fee_paise       integer not null check (fee_paise >= 0),                  -- snapshot of the consultant's fee
  meet_url        text,
  hold_expires_at timestamptz,
  confirmed_at    timestamptz,
  completed_at    timestamptz,
  cancelled_at    timestamptz,
  cancel_reason   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index bookings_user_idx on public.bookings (user_id, starts_at desc);
create index bookings_consultant_idx on public.bookings (consultant_id, starts_at);
create index bookings_order_idx on public.bookings (order_id) where order_id is not null;
create index bookings_hold_idx on public.bookings (hold_expires_at) where status = 'pending_payment';
create trigger bookings_set_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

create table public.busy_slots (
  id            uuid primary key default gen_random_uuid(),
  consultant_id uuid not null references public.consultants (id) on delete cascade,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  booking_id    uuid unique references public.bookings (id) on delete cascade,  -- null = manual block
  reason        text,
  created_at    timestamptz not null default now(),
  check (ends_at > starts_at),
  constraint busy_slots_no_overlap exclude using gist (
    consultant_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
);
create index busy_slots_lookup_idx on public.busy_slots (consultant_id, starts_at);
alter table public.busy_slots replica identity full;   -- realtime DELETE payloads carry the row

-- One review per completed booking. user_id stays private (column grants below).
create table public.consultant_reviews (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null unique references public.bookings (id) on delete cascade,
  consultant_id uuid not null references public.consultants (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  rating        smallint not null check (rating between 1 and 5),
  comment       text check (comment is null or char_length(comment) <= 1000),
  created_at    timestamptz not null default now()
);
create index consultant_reviews_consultant_idx on public.consultant_reviews (consultant_id, created_at desc);
create index consultant_reviews_user_idx on public.consultant_reviews (user_id);

-- Keep consultant aggregates in step with reviews (incremental, O(1)).
create function public.consultant_reviews_aggregate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.consultants
       set rating_sum = rating_sum + new.rating, review_count = review_count + 1
     where id = new.consultant_id;
  elsif tg_op = 'DELETE' then
    update public.consultants
       set rating_sum = greatest(rating_sum - old.rating, 0), review_count = greatest(review_count - 1, 0)
     where id = old.consultant_id;
  end if;
  return null;
end;
$$;
create trigger consultant_reviews_aggregate after insert or delete on public.consultant_reviews
  for each row execute function public.consultant_reviews_aggregate();

-- Keep busy_slots in step with bookings.
create function public.bookings_sync_busy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active constant public.booking_status[] := array['pending_payment', 'confirmed']::public.booking_status[];
begin
  if tg_op = 'INSERT' then
    if new.status = any (v_active) then
      insert into public.busy_slots (consultant_id, starts_at, ends_at, booking_id, reason)
      values (new.consultant_id, new.starts_at, new.ends_at, new.id, 'booking');   -- exclusion_violation if taken
    end if;
  elsif tg_op = 'UPDATE' then
    if (old.status = any (v_active)) and not (new.status = any (v_active)) then
      delete from public.busy_slots where booking_id = new.id;
    end if;
  end if;
  return new;
end;
$$;
create trigger bookings_sync_busy after insert or update of status on public.bookings
  for each row execute function public.bookings_sync_busy();

-- Stamp + notify on status changes.
create function public.bookings_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_prof uuid;
  v_data jsonb := jsonb_build_object('booking_id', new.id, 'consultant_id', new.consultant_id);
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  select c.name, c.profile_id into v_name, v_prof from public.consultants c where c.id = new.consultant_id;

  if new.status = 'confirmed' then
    new.confirmed_at := coalesce(new.confirmed_at, now());
    perform public.notify_user(new.user_id, 'booking_confirmed', 'Consultation confirmed',
      'Session with ' || v_name || ' is confirmed.',
      '/consultants/' || new.consultant_id::text || '/confirmed?booking=' || new.id::text,
      v_data, array['sms']::public.notification_channel[]);
    if v_prof is not null then
      perform public.notify_user(v_prof, 'booking_new', 'New consultation booked', 'A customer booked a session.', null, v_data);
    end if;
  elsif new.status = 'completed' then
    new.completed_at := coalesce(new.completed_at, now());
  elsif new.status = 'cancelled' then
    new.cancelled_at := coalesce(new.cancelled_at, now());
    if old.status = 'confirmed' then
      perform public.notify_user(new.user_id, 'booking_cancelled', 'Consultation cancelled',
        'Your session with ' || v_name || ' was cancelled.', null, v_data);
    end if;
  end if;
  return new;
end;
$$;
-- BEFORE so the row itself carries the timestamps
create trigger bookings_notify before update of status on public.bookings
  for each row execute function public.bookings_notify();

create function public.bookings_after_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    update public.consultants set consultations_count = consultations_count + 1 where id = new.consultant_id;
  end if;
  return null;
end;
$$;
create trigger bookings_after_completed after update of status on public.bookings
  for each row execute function public.bookings_after_completed();

-- ---------------------------------------------------------------------------
-- Slot lookup: bookable start times for a consultant on a calendar date (consultant tz).
-- Expired unpaid holds count as free.
-- ---------------------------------------------------------------------------
create function public.available_slots(p_consultant uuid, p_date date)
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
     and c.is_active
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

-- ---------------------------------------------------------------------------
-- create_booking: the ONLY way a customer creates a booking. Validates the slot
-- server-side, takes a time-boxed hold, never trusts client price/duration.
-- ---------------------------------------------------------------------------
create function public.create_booking(p_consultant uuid, p_starts_at timestamptz, p_order uuid default null)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_c       public.consultants;
  v_local   timestamp;
  v_booking public.bookings;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'insufficient_privilege';
  end if;

  select * into v_c from public.consultants where id = p_consultant and is_active;
  if not found then
    raise exception 'consultant_not_found' using errcode = 'no_data_found';
  end if;

  if p_order is not null and not exists (
    select 1 from public.orders o where o.id = p_order and o.user_id = v_uid
  ) then
    raise exception 'order_not_found' using errcode = 'no_data_found';
  end if;

  if p_starts_at < now() + make_interval(mins => public.setting_int('booking_min_lead_minutes', 120))
     or p_starts_at > now() + make_interval(days => public.setting_int('booking_horizon_days', 90)) then
    raise exception 'slot_out_of_range' using errcode = 'check_violation';
  end if;

  v_local := p_starts_at at time zone v_c.timezone;
  if not exists (
    select 1 from public.consultant_availability a
     where a.consultant_id = v_c.id
       and a.weekday = extract(dow from v_local)::smallint
       and a.start_time = v_local::time
  ) then
    raise exception 'slot_not_offered' using errcode = 'check_violation';
  end if;

  -- free expired holds so their slots become bookable again
  update public.bookings
     set status = 'cancelled', cancelled_at = now(), cancel_reason = 'hold_expired'
   where consultant_id = v_c.id and status = 'pending_payment' and hold_expires_at < now();

  -- same customer re-taking the same slot: return the live hold
  select * into v_booking from public.bookings
   where user_id = v_uid and consultant_id = v_c.id and starts_at = p_starts_at and status = 'pending_payment';
  if found then
    return v_booking;
  end if;

  -- cap unpaid holds per customer so holds cannot be used to block a calendar
  if (select count(*) from public.bookings b where b.user_id = v_uid and b.status = 'pending_payment')
       >= public.setting_int('max_open_booking_holds', 3) then
    raise exception 'too_many_holds' using errcode = 'check_violation';
  end if;

  begin
    insert into public.bookings (user_id, consultant_id, order_id, starts_at, ends_at, fee_paise, hold_expires_at)
    values (
      v_uid, v_c.id, p_order, p_starts_at,
      p_starts_at + make_interval(mins => v_c.duration_mins),
      v_c.fee_paise,
      now() + make_interval(mins => public.setting_int('booking_hold_minutes', 15))
    )
    returning * into v_booking;
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = 'unique_violation';
  end;

  return v_booking;
end;
$$;

create function public.cancel_booking(p_booking uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_b   public.bookings;
begin
  select * into v_b from public.bookings where id = p_booking for update;
  if not found or not (v_b.user_id = v_uid or public.is_admin()) then
    raise exception 'booking_not_found' using errcode = 'no_data_found';
  end if;
  if v_b.status not in ('pending_payment', 'confirmed') then
    raise exception 'booking_not_cancellable' using errcode = 'check_violation';
  end if;
  if v_b.status = 'confirmed'
     and not public.is_admin()
     and v_b.starts_at < now() + make_interval(hours => public.setting_int('booking_free_cancel_hours', 4)) then
    raise exception 'too_late_to_cancel' using errcode = 'check_violation';
  end if;

  update public.bookings
     set status = 'cancelled', cancelled_at = now(),
         cancel_reason = case when v_uid = v_b.user_id then 'customer' else 'staff' end
   where id = p_booking
   returning * into v_b;
  return v_b;
end;
$$;

-- Consultant (or admin) closes out a session after it started.
create function public.finish_booking(p_booking uuid, p_status public.booking_status)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_b   public.bookings;
begin
  if p_status not in ('completed', 'no_show') then
    raise exception 'invalid_status' using errcode = 'check_violation';
  end if;
  select b.* into v_b from public.bookings b where b.id = p_booking for update;
  if v_uid is null or not found or not (
    public.is_admin()
    or exists (select 1 from public.consultants c where c.id = v_b.consultant_id and c.profile_id = v_uid)
  ) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  if v_b.status <> 'confirmed' or v_b.starts_at > now() then
    raise exception 'booking_not_finishable' using errcode = 'check_violation';
  end if;
  update public.bookings set status = p_status where id = p_booking returning * into v_b;
  return v_b;
end;
$$;

-- Customer reviews a completed session (once).
create function public.submit_review(p_booking uuid, p_rating int, p_comment text default null)
returns public.consultant_reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_b   public.bookings;
  v_r   public.consultant_reviews;
begin
  select * into v_b from public.bookings where id = p_booking and user_id = v_uid;
  if v_uid is null or not found then
    raise exception 'booking_not_found' using errcode = 'no_data_found';
  end if;
  if v_b.status <> 'completed' then
    raise exception 'booking_not_reviewable' using errcode = 'check_violation';
  end if;
  begin
    insert into public.consultant_reviews (booking_id, consultant_id, user_id, rating, comment)
    values (p_booking, v_b.consultant_id, v_uid, p_rating, nullif(btrim(p_comment), ''))
    returning * into v_r;
  exception when unique_violation then
    raise exception 'already_reviewed' using errcode = 'unique_violation';
  end;
  return v_r;
end;
$$;

-- Housekeeping (scheduled, see the storage/realtime migration): release lapsed unpaid holds.
-- Returns how many bookings were released. (An expired hold can no longer be paid: checkout
-- requires status = 'pending_payment'.)
create function public.release_expired_holds()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  with released as (
    update public.bookings
       set status = 'cancelled', cancelled_at = now(), cancel_reason = 'hold_expired'
     where status = 'pending_payment' and hold_expires_at < now()
    returning id
  )
  select count(*) into v_n from released;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS + grants
-- ---------------------------------------------------------------------------
alter table public.consultants             enable row level security;
alter table public.consultant_availability enable row level security;
alter table public.bookings                enable row level security;
alter table public.busy_slots              enable row level security;
alter table public.consultant_reviews      enable row level security;

-- Directory is public (browse before sign-in).
create policy "consultants: public directory" on public.consultants
  for select to anon, authenticated
  using (is_active or profile_id = (select auth.uid()) or (select public.is_admin()));
create policy "consultants: edit own profile" on public.consultants
  for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
grant select on public.consultants to anon, authenticated;
grant update (about, highlights, expertise, tags, photo_url, list_photo_url) on public.consultants to authenticated;
-- (fee, slug, status etc. are changed by admins through the service role in the admin app)

create policy "availability: public read" on public.consultant_availability
  for select to anon, authenticated using (true);
create policy "availability: consultant manages own" on public.consultant_availability
  for all to authenticated
  using (exists (select 1 from public.consultants c where c.id = consultant_availability.consultant_id and c.profile_id = (select auth.uid())))
  with check (exists (select 1 from public.consultants c where c.id = consultant_availability.consultant_id and c.profile_id = (select auth.uid())));
grant select on public.consultant_availability to anon, authenticated;
grant insert, update, delete on public.consultant_availability to authenticated;

-- Customers can read but never write bookings directly (RPCs only).
create policy "bookings: read own, own-consultant or admin" on public.bookings
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_admin())
    or exists (select 1 from public.consultants c where c.id = bookings.consultant_id and c.profile_id = (select auth.uid()))
  );
grant select on public.bookings to authenticated;

-- busy_slots: contains no customer data; everyone signed in can read for the schedule UI.
create policy "busy_slots: read" on public.busy_slots
  for select to authenticated using (true);
create policy "busy_slots: consultant blocks own time" on public.busy_slots
  for insert to authenticated
  with check (
    booking_id is null
    and exists (select 1 from public.consultants c where c.id = busy_slots.consultant_id and c.profile_id = (select auth.uid()))
  );
create policy "busy_slots: consultant unblocks own time" on public.busy_slots
  for delete to authenticated
  using (
    booking_id is null
    and exists (select 1 from public.consultants c where c.id = busy_slots.consultant_id and c.profile_id = (select auth.uid()))
  );
grant select on public.busy_slots to authenticated;
grant insert (consultant_id, starts_at, ends_at, reason), delete on public.busy_slots to authenticated;

-- Reviews are public on the consultant profile, but WITHOUT the reviewer's identity (user_id is not
-- granted to anon/authenticated, and the policy does not reference it).
create policy "reviews: public read" on public.consultant_reviews
  for select to anon, authenticated using (true);
grant select (id, consultant_id, rating, comment, created_at) on public.consultant_reviews to anon, authenticated;

grant all on public.consultants, public.consultant_availability, public.bookings, public.busy_slots,
             public.consultant_reviews to service_role;

revoke execute on function public.available_slots(uuid, date) from public, anon;
revoke execute on function public.create_booking(uuid, timestamptz, uuid) from public, anon;
revoke execute on function public.cancel_booking(uuid) from public, anon;
revoke execute on function public.finish_booking(uuid, public.booking_status) from public, anon;
revoke execute on function public.submit_review(uuid, int, text) from public, anon;
revoke execute on function public.release_expired_holds() from public, anon, authenticated;
grant execute on function public.available_slots(uuid, date) to authenticated, service_role;
grant execute on function public.create_booking(uuid, timestamptz, uuid) to authenticated, service_role;
grant execute on function public.cancel_booking(uuid) to authenticated, service_role;
grant execute on function public.finish_booking(uuid, public.booking_status) to authenticated, service_role;
grant execute on function public.submit_review(uuid, int, text) to authenticated, service_role;
grant execute on function public.release_expired_holds() to service_role;
