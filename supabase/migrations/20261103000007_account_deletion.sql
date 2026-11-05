-- Account deletion = anonymisation. Orders, payments, invoices and bookings are financial/legal
-- records (ON DELETE RESTRICT), so the user row is never removed; instead every piece of personal
-- data is erased and the login is disabled.
--
-- Service role only. The Next.js server action authenticates the caller, calls this, then removes
-- the returned storage objects and signs the user out.

create function public.anonymise_user(p_user uuid)
returns text[]                                   -- storage paths (bucket order-files) to delete
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paths text[];
begin
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'user_not_found' using errcode = 'no_data_found';
  end if;

  -- refuse while the business still owes the customer something
  if exists (
       select 1 from public.orders
        where user_id = p_user and status in ('awaiting_payment', 'paid', 'data_verification', 'report_preparation', 'in_review')
     ) or exists (
       select 1 from public.bookings
        where user_id = p_user and status = 'confirmed' and ends_at > now()
     ) then
    raise exception 'account_has_active_work' using errcode = 'check_violation';
  end if;

  -- release anything still holding a slot
  update public.bookings
     set status = 'cancelled', cancelled_at = now(), cancel_reason = 'account_deleted'
   where user_id = p_user and status = 'pending_payment';

  select coalesce(array_agg(storage_path), '{}') into v_paths from public.order_files where user_id = p_user;
  delete from public.order_files where user_id = p_user;

  -- user-generated content and feeds
  delete from public.notifications            where user_id = p_user;
  delete from public.notification_preferences where user_id = p_user;
  delete from public.questions                where user_id = p_user;   -- cascades replies
  delete from public.user_roles               where user_id = p_user;

  -- erase PII on the records we must keep
  -- (tax invoices keep the buyer snapshot: GST law requires retaining them for years)
  update public.profiles set phone = null, email = null, full_name = 'Deleted user', avatar_url = null where id = p_user;
  update public.consultant_reviews set comment = null where user_id = p_user;
  perform set_config('app.anonymising', 'on', true);        -- lets properties_lock allow this one edit
  update public.properties
     set name = 'Deleted property', address_line = null, postal_code = null, latitude = null, longitude = null
   where user_id = p_user;

  -- disable the login, free the phone number for re-registration, kill sessions
  update auth.users
     set phone = null, email = null, raw_user_meta_data = '{}'::jsonb, raw_app_meta_data = raw_app_meta_data - 'provider',
         banned_until = 'infinity'
   where id = p_user;
  delete from auth.identities where user_id = p_user;
  delete from auth.sessions   where user_id = p_user;

  return v_paths;
end;
$$;

revoke execute on function public.anonymise_user(uuid) from public, anon, authenticated;
grant execute on function public.anonymise_user(uuid) to service_role;
