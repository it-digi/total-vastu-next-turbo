-- Report generators don't need the customer's phone number: show the name, or 'Client'.

create or replace function public.generator_tasks()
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
           coalesce(nullif(btrim(pr.full_name), ''), 'Client'),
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
