-- Notifications: an in-app feed (realtime bell) plus an outbox of per-channel deliveries (SMS, email,
-- push, WhatsApp) that a worker drains with claim_notification_deliveries() — safe for many workers
-- (FOR UPDATE SKIP LOCKED), retried with exponential backoff.
--
-- Producers call notify_user() from triggers / RPCs. They never talk to a provider directly.

create type public.notification_channel as enum ('in_app', 'sms', 'email', 'push', 'whatsapp');

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null,                           -- e.g. order_delivered, booking_confirmed
  title       text not null,
  body        text,
  link        text,
  data        jsonb not null default '{}'::jsonb,       -- structured payload for clients / templates
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_unread_idx on public.notifications (user_id, created_at desc)
  where read_at is null;
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

-- Per-user opt-outs. kind = '*' mutes a channel entirely. Absence of a row means enabled.
create table public.notification_preferences (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  kind     text not null default '*',
  channel  public.notification_channel not null,
  enabled  boolean not null default true,
  primary key (user_id, kind, channel)
);

create table public.notification_deliveries (
  id              bigint generated always as identity primary key,
  notification_id uuid not null references public.notifications (id) on delete cascade,
  channel         public.notification_channel not null check (channel <> 'in_app'),
  status          text not null default 'pending' check (status in ('pending', 'processing', 'sent', 'failed')),
  attempts        integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error      text,
  sent_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index notification_deliveries_notification_idx on public.notification_deliveries (notification_id);
-- the worker's hot query
create index notification_deliveries_queue_idx on public.notification_deliveries (channel, next_attempt_at)
  where status in ('pending', 'processing');

create function public.notify_user(
  p_user     uuid,
  p_kind     text,
  p_title    text,
  p_body     text default null,
  p_link     text default null,
  p_data     jsonb default '{}'::jsonb,
  p_channels public.notification_channel[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_ch public.notification_channel;
begin
  insert into public.notifications (user_id, kind, title, body, link, data)
  values (p_user, p_kind, p_title, p_body, p_link, coalesce(p_data, '{}'::jsonb))
  returning id into v_id;

  foreach v_ch in array p_channels loop
    continue when v_ch = 'in_app';
    continue when exists (
      select 1 from public.notification_preferences np
       where np.user_id = p_user and np.channel = v_ch and np.kind in (p_kind, '*') and not np.enabled
    );
    insert into public.notification_deliveries (notification_id, channel) values (v_id, v_ch);
  end loop;
  return v_id;
end;
$$;

-- Worker API (service role only). Returns what to send; the worker reports back with complete_*.
create function public.claim_notification_deliveries(p_channel public.notification_channel, p_limit int default 50)
returns table (
  delivery_id     bigint,
  notification_id uuid,
  channel         public.notification_channel,
  user_id         uuid,
  phone           text,
  email           text,
  kind            text,
  title           text,
  body            text,
  link            text,
  attempts        integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with picked as (
    select d.id
      from public.notification_deliveries d
     where d.channel = p_channel
       and (
         (d.status = 'pending' and d.next_attempt_at <= now())
         or (d.status = 'processing' and d.updated_at < now() - interval '10 minutes')   -- crashed worker
       )
     order by d.next_attempt_at
     limit p_limit
       for update skip locked
  ), claimed as (
    update public.notification_deliveries d
       set status = 'processing', attempts = d.attempts + 1, updated_at = now()
      from picked
     where d.id = picked.id
    returning d.id, d.notification_id, d.channel, d.attempts
  )
  select c.id, c.notification_id, c.channel, n.user_id, p.phone, p.email, n.kind, n.title, n.body, n.link, c.attempts
    from claimed c
    join public.notifications n on n.id = c.notification_id
    join public.profiles p on p.id = n.user_id;
end;
$$;

create function public.complete_notification_delivery(p_id bigint, p_ok boolean, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notification_deliveries d
     set status          = case when p_ok then 'sent' when d.attempts >= 5 then 'failed' else 'pending' end,
         sent_at         = case when p_ok then now() end,
         last_error      = left(p_error, 500),
         next_attempt_at = case
                             when p_ok or d.attempts >= 5 then d.next_attempt_at
                             else now() + make_interval(mins => power(2, d.attempts)::int)   -- 2, 4, 8, 16 min
                           end,
         updated_at      = now()
   where d.id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- RLS + grants
-- ---------------------------------------------------------------------------
alter table public.notifications            enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_deliveries  enable row level security;   -- no policies: service role only

create policy "notifications: own read" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications: own mark read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications: own delete" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "notification_preferences: own" on public.notification_preferences
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.notification_preferences to authenticated;

grant all on public.notifications, public.notification_preferences, public.notification_deliveries to service_role;

revoke execute on function public.notify_user(uuid, text, text, text, text, jsonb, public.notification_channel[])
  from public, anon, authenticated;
revoke execute on function public.claim_notification_deliveries(public.notification_channel, int)
  from public, anon, authenticated;
revoke execute on function public.complete_notification_delivery(bigint, boolean, text)
  from public, anon, authenticated;
grant execute on function public.notify_user(uuid, text, text, text, text, jsonb, public.notification_channel[])
  to service_role;
grant execute on function public.claim_notification_deliveries(public.notification_channel, int) to service_role;
grant execute on function public.complete_notification_delivery(bigint, boolean, text) to service_role;
