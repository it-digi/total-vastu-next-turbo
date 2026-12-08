-- The Google Maps link is optional, like the compass headings: a customer who skipped it may add the
-- location until the report is delivered. Once stored on a submitted order it can't be changed.

create or replace function public.properties_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- set only inside anonymise_user (service role) and save_property_location
  if coalesce(current_setting('app.anonymising', true), '') = 'on'
     or coalesce(current_setting('app.adding_location', true), '') = 'on' then
    return new;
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

create function public.save_property_location(p_order uuid, p_latitude numeric, p_longitude numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_property uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'insufficient_privilege';
  end if;
  if p_latitude is null or p_longitude is null
     or not (p_latitude between -90 and 90) or not (p_longitude between -180 and 180) then
    raise exception 'invalid_location' using errcode = 'check_violation';
  end if;

  select o.property_id into v_property from public.orders o
   where o.id = p_order and o.user_id = v_uid
     and o.status in ('paid', 'data_verification', 'report_preparation', 'in_review');
  if not found then
    raise exception 'order_locked' using errcode = 'check_violation';
  end if;

  perform set_config('app.adding_location', 'on', true);
  -- "latitude is null" makes it write-once, also for two concurrent saves
  update public.properties set latitude = p_latitude, longitude = p_longitude
   where id = v_property and latitude is null;
  if not found then
    raise exception 'order_locked' using errcode = 'check_violation';
  end if;
  perform set_config('app.adding_location', 'off', true);
end;
$$;

revoke execute on function public.save_property_location(uuid, numeric, numeric) from public, anon;
grant execute on function public.save_property_location(uuid, numeric, numeric) to authenticated, service_role;
