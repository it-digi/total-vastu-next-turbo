-- Rate limit for the public landing page contact form, shared by every server instance (in-memory limits are not).
-- Only the service role (the server action) can touch it: RLS is on with no policies, and execute is revoked from
-- anon and authenticated. Visitors are stored as a SHA-256 hash of their IP, never the IP itself.

create table public.enquiry_attempts (
  id          bigint generated always as identity primary key,
  visitor     text not null check (char_length(visitor) = 64),
  created_at  timestamptz not null default now()
);
create index enquiry_attempts_visitor_idx on public.enquiry_attempts (visitor, created_at desc);
create index enquiry_attempts_created_idx on public.enquiry_attempts (created_at desc);
alter table public.enquiry_attempts enable row level security;
revoke all on public.enquiry_attempts from anon, authenticated;

-- Reserves a slot for one enquiry: at most 1 per visitor per minute and p_max_total in the last 10 minutes overall.
-- Returns status 'ok' (with the attempt id, so a failed send can release it), 'visitor' or 'busy'.
create function public.enquiry_slot(p_visitor text, p_max_total int default 30)
returns table (status text, attempt_id bigint)
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
begin
  -- One caller at a time, so two simultaneous requests cannot both take the last slot.
  perform pg_advisory_xact_lock(hashtext('public.enquiry_slot'));
  delete from public.enquiry_attempts where created_at < now() - interval '1 day';

  if exists (select 1 from public.enquiry_attempts a where a.visitor = p_visitor and a.created_at > now() - interval '1 minute') then
    return query select 'visitor'::text, null::bigint;
    return;
  end if;
  if (select count(*) from public.enquiry_attempts a where a.created_at > now() - interval '10 minutes') >= p_max_total then
    return query select 'busy'::text, null::bigint;
    return;
  end if;

  insert into public.enquiry_attempts (visitor) values (p_visitor) returning id into v_id;
  return query select 'ok'::text, v_id;
end;
$$;

-- Gives a slot back when the email could not be sent, so the visitor can retry straight away.
create function public.enquiry_release(p_attempt_id bigint)
returns void
language sql
set search_path = ''
as $$ delete from public.enquiry_attempts where id = p_attempt_id $$;

revoke execute on function public.enquiry_slot(text, int) from public, anon, authenticated;
revoke execute on function public.enquiry_release(bigint) from public, anon, authenticated;
grant execute on function public.enquiry_slot(text, int) to service_role;
grant execute on function public.enquiry_release(bigint) to service_role;
