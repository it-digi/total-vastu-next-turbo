-- Compass headings: store the AI-extracted heading (deg + cardinal direction) per compass slot
-- directly on the order. Compass images are processed in-browser and never stored in object storage.
--
-- Columns are nullable — existing orders and floor-plan files are unaffected.

alter table public.orders
  add column if not exists compass_entrance_deg       numeric(6,2),
  add column if not exists compass_entrance_cardinal  text,
  add column if not exists compass_center_deg         numeric(6,2),
  add column if not exists compass_center_cardinal    text,
  add column if not exists compass_last_wall_deg      numeric(6,2),
  add column if not exists compass_last_wall_cardinal text;

-- Allow the service-role and authenticated functions to update these columns.
grant update (
  compass_entrance_deg, compass_entrance_cardinal,
  compass_center_deg,   compass_center_cardinal,
  compass_last_wall_deg, compass_last_wall_cardinal
) on public.orders to service_role;

-- ---------------------------------------------------------------------------
-- save_compass_heading: customer directly updates or clears a compass heading
-- on their own editable draft or awaiting_payment order.
-- ---------------------------------------------------------------------------
create or replace function public.save_compass_heading(
  p_order    uuid,
  p_slot     text,
  p_deg      numeric default null,
  p_cardinal text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_slot not in ('entrance', 'center', 'lastWall') then
    raise exception 'invalid_slot' using errcode = 'check_violation';
  end if;

  if not exists (
    select 1 from public.orders
     where id = p_order
       and user_id = v_uid
       and status in ('draft', 'awaiting_payment')
  ) then
    raise exception 'order_locked' using errcode = 'check_violation';
  end if;

  if p_slot = 'entrance' then
    update public.orders
       set compass_entrance_deg = p_deg,
           compass_entrance_cardinal = p_cardinal
     where id = p_order and user_id = v_uid;
  elsif p_slot = 'center' then
    update public.orders
       set compass_center_deg = p_deg,
           compass_center_cardinal = p_cardinal
     where id = p_order and user_id = v_uid;
  elsif p_slot = 'lastWall' then
    update public.orders
       set compass_last_wall_deg = p_deg,
           compass_last_wall_cardinal = p_cardinal
     where id = p_order and user_id = v_uid;
  end if;
end;
$$;

revoke execute on function public.save_compass_heading(uuid, text, numeric, text) from public, anon;
grant execute on function public.save_compass_heading(uuid, text, numeric, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Update create_payment: replace the compass order_files count check with a
-- check on the new columns so the floor-plan-only check still passes correctly.
-- ---------------------------------------------------------------------------
create or replace function public.create_payment(
  p_purpose public.payment_purpose, p_ref uuid, p_coupon text default null, p_method text default 'upi'
)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_q       record;
  v_payment public.payments;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'insufficient_privilege';
  end if;
  if p_method is not null and p_method not in ('upi', 'card', 'netbanking') then
    raise exception 'invalid_method' using errcode = 'check_violation';
  end if;

  -- serialize concurrent checkouts of the same thing
  if p_purpose = 'report_order' then
    perform 1 from public.orders where id = p_ref and user_id = v_uid for update;
  else
    perform 1 from public.bookings where id = p_ref and user_id = v_uid for update;
  end if;
  if not found then
    raise exception 'not_found' using errcode = 'no_data_found';
  end if;

  select * into v_q from public._price_quote(v_uid, p_purpose, p_ref, p_coupon);

  if p_purpose = 'report_order' then
    -- order must be complete: >=1 floor plan AND all 3 compass headings captured
    if (select count(*) from public.order_files f where f.order_id = p_ref and f.kind = 'floor_plan') < 1
       or exists (
         select 1 from public.orders o
          where o.id = p_ref
            and (
              o.compass_entrance_deg is null
              or o.compass_center_deg is null
              or o.compass_last_wall_deg is null
            )
       ) then
      raise exception 'order_incomplete' using errcode = 'check_violation';
    end if;
    update public.orders
       set status = 'awaiting_payment', amount_paise = v_q.total_paise
     where id = p_ref and status = 'draft';
    update public.orders set amount_paise = v_q.total_paise where id = p_ref and status = 'awaiting_payment';
  end if;

  select * into v_payment from public.payments
   where status = 'created'
     and ((p_purpose = 'report_order' and order_id = p_ref) or (p_purpose = 'consultation' and booking_id = p_ref));

  if found then
    update public.payments
       set base_paise = v_q.base_paise, discount_paise = v_q.discount_paise, amount_paise = v_q.total_paise,
           tax_rate_bp = v_q.tax_rate_bp, tax_paise = v_q.tax_paise, coupon_id = v_q.coupon_id, method = p_method
     where id = v_payment.id
     returning * into v_payment;
  else
    insert into public.payments (user_id, purpose, order_id, booking_id, base_paise, discount_paise, amount_paise,
                                 tax_rate_bp, tax_paise, coupon_id, method)
    values (
      v_uid, p_purpose,
      case when p_purpose = 'report_order' then p_ref end,
      case when p_purpose = 'consultation' then p_ref end,
      v_q.base_paise, v_q.discount_paise, v_q.total_paise, v_q.tax_rate_bp, v_q.tax_paise, v_q.coupon_id, p_method
    )
    returning * into v_payment;
  end if;
  return v_payment;
end;
$$;
