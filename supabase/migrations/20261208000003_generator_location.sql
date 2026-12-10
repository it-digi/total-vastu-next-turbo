-- The assigned report generator (or an admin) may add or correct the property location while preparing the report.
-- Customers stay write-once (save_property_location).

create function public.set_property_location(p_order uuid, p_latitude numeric, p_longitude numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_property uuid;
begin
  if (select auth.uid()) is null or not (public.is_admin() or public.is_order_generator(p_order)) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  if p_latitude is null or p_longitude is null
     or not (p_latitude between -90 and 90) or not (p_longitude between -180 and 180) then
    raise exception 'invalid_location' using errcode = 'check_violation';
  end if;
  select o.property_id into v_property from public.orders o
   where o.id = p_order and o.status in ('data_verification', 'report_preparation');
  if v_property is null then
    raise exception 'workspace_locked: the order is not being prepared' using errcode = 'check_violation';
  end if;

  perform set_config('app.adding_location', 'on', true); -- passes properties_lock()
  update public.properties set latitude = p_latitude, longitude = p_longitude where id = v_property;
  perform set_config('app.adding_location', 'off', true);
end;
$$;

revoke execute on function public.set_property_location(uuid, numeric, numeric) from public, anon;
grant execute on function public.set_property_location(uuid, numeric, numeric) to authenticated, service_role;
