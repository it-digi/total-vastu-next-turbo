-- Payments (prices, tax, coupons, refunds, provider event log) and follow-up questions.

-- ---------------------------------------------------------------------------
-- Questions (free quota per report comes from the order's product)
-- ---------------------------------------------------------------------------
create table public.questions (
  id               uuid primary key default gen_random_uuid(),
  report_id        uuid not null references public.reports (id) on delete cascade,
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body             text not null check (char_length(btrim(body)) between 1 and 500),
  attachment_path  text,                                   -- object in private `question-attachments` bucket
  status           public.question_status not null default 'open',
  answered_at      timestamptz,
  created_at       timestamptz not null default now(),
  constraint questions_attachment_owner check (attachment_path is null or attachment_path like user_id::text || '/%')
);
create index questions_report_idx on public.questions (report_id, created_at);
create index questions_user_idx on public.questions (user_id, created_at desc);

create table public.question_replies (
  id               uuid primary key default gen_random_uuid(),
  question_id      uuid not null references public.questions (id) on delete cascade,
  author_id        uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  body             text not null check (char_length(btrim(body)) between 1 and 4000),
  attachment_path  text,                                   -- staff-uploaded reference image
  created_at       timestamptz not null default now()
);
create index question_replies_question_idx on public.question_replies (question_id, created_at);
create index question_replies_author_idx on public.question_replies (author_id);

-- Free-question quota, race-safe via an advisory lock per report.
create function public.questions_enforce_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int;
begin
  select p.free_questions into v_limit
    from public.reports r
    join public.orders o on o.id = r.order_id
    join public.products p on p.id = o.product_id
   where r.id = new.report_id;

  perform pg_advisory_xact_lock(hashtextextended(new.report_id::text, 1));
  if (select count(*) from public.questions q where q.report_id = new.report_id) >= coalesce(v_limit, 1) then
    raise exception 'free_question_limit_reached' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger questions_enforce_quota before insert on public.questions
  for each row execute function public.questions_enforce_quota();

create function public.questions_notify_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff uuid;
begin
  for v_staff in
    select a.user_id
      from public.reports r
      join public.order_assignments a on a.order_id = r.order_id
     where r.id = new.report_id
  loop
    perform public.notify_user(v_staff, 'question_new', 'New customer question', left(new.body, 140), null,
                               jsonb_build_object('question_id', new.id, 'report_id', new.report_id));
  end loop;
  return new;
end;
$$;
create trigger questions_notify_staff after insert on public.questions
  for each row execute function public.questions_notify_staff();

create function public.question_replies_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q public.questions;
  v_order uuid;
begin
  update public.questions set status = 'answered', answered_at = coalesce(answered_at, now())
   where id = new.question_id and status <> 'answered'
   returning * into v_q;
  if not found then
    select * into v_q from public.questions where id = new.question_id;
  end if;

  select r.order_id into v_order from public.reports r where r.id = v_q.report_id;
  if v_q.user_id is distinct from new.author_id then
    perform public.notify_user(v_q.user_id, 'question_reply', 'Your question was answered',
      left(new.body, 140), '/reports/' || v_order::text || '/questions?question=' || v_q.id::text,
      jsonb_build_object('question_id', v_q.id, 'order_id', v_order));
  end if;
  return new;
end;
$$;
create trigger question_replies_after_insert after insert on public.question_replies
  for each row execute function public.question_replies_after_insert();

-- ---------------------------------------------------------------------------
-- Coupons
-- ---------------------------------------------------------------------------
create table public.coupons (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique check (code = upper(code) and char_length(code) between 3 and 32),
  kind               text not null check (kind in ('percent', 'flat')),
  value              integer not null check (value > 0),
  max_discount_paise int check (max_discount_paise is null or max_discount_paise > 0),
  min_amount_paise   int not null default 0 check (min_amount_paise >= 0),
  applies_to         public.payment_purpose[] not null default array['report_order', 'consultation']::public.payment_purpose[],
  max_uses           int check (max_uses is null or max_uses > 0),
  used_count         int not null default 0 check (used_count >= 0),
  per_user_limit     int not null default 1 check (per_user_limit > 0),
  starts_at          timestamptz,
  expires_at         timestamptz,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  constraint coupons_percent_range check (kind <> 'percent' or value <= 100)
);
create trigger audit_coupons after insert or update or delete on public.coupons
  for each row execute function public.audit_row_change('id');

-- ---------------------------------------------------------------------------
-- Payments (written ONLY by create_payment / service role; customers read their own)
--   amount = base - discount, tax-INCLUSIVE; tax_paise is the GST portion of `amount`.
-- ---------------------------------------------------------------------------
create table public.payments (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete restrict,
  purpose             public.payment_purpose not null,
  order_id            uuid references public.orders (id) on delete restrict,
  booking_id          uuid references public.bookings (id) on delete restrict,
  base_paise          integer not null check (base_paise >= 0),
  discount_paise      integer not null default 0 check (discount_paise >= 0),
  amount_paise        integer not null check (amount_paise >= 0),
  tax_rate_bp         integer not null default 0 check (tax_rate_bp between 0 and 10000),
  tax_paise           integer not null default 0 check (tax_paise >= 0),
  currency            text not null default 'INR' check (currency = 'INR'),
  coupon_id           uuid references public.coupons (id) on delete set null,
  status              public.payment_status not null default 'created',
  provider            text not null default 'stub',
  method              text check (method is null or method in ('upi', 'card', 'netbanking')),
  provider_order_id   text,
  provider_payment_id text,
  failure_reason      text,
  refund_required     boolean not null default false,
  raw                 jsonb,
  paid_at             timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint payments_target check (
    (purpose = 'report_order' and order_id is not null and booking_id is null)
    or (purpose = 'consultation' and booking_id is not null and order_id is null)
  ),
  constraint payments_amount check (amount_paise = base_paise - discount_paise),
  constraint payments_tax check (tax_paise <= amount_paise)
);
create index payments_user_idx on public.payments (user_id, created_at desc);
create index payments_coupon_idx on public.payments (coupon_id) where coupon_id is not null;
create index payments_refund_required_idx on public.payments (created_at) where refund_required;
create unique index payments_one_open_per_order on public.payments (order_id)
  where status = 'created' and order_id is not null;
create unique index payments_one_open_per_booking on public.payments (booking_id)
  where status = 'created' and booking_id is not null;
create unique index payments_one_paid_per_order on public.payments (order_id)
  where status = 'paid' and order_id is not null;
create unique index payments_one_paid_per_booking on public.payments (booking_id)
  where status = 'paid' and booking_id is not null;
create unique index payments_provider_payment_key on public.payments (provider, provider_payment_id)
  where provider_payment_id is not null;
create index payments_booking_idx on public.payments (booking_id) where booking_id is not null;
create index payments_order_idx on public.payments (order_id) where order_id is not null;
create trigger payments_set_updated_at before update on public.payments
  for each row execute function public.set_updated_at();
create trigger audit_payments after insert or update or delete on public.payments
  for each row execute function public.audit_row_change('id');

create table public.coupon_redemptions (
  id          uuid primary key default gen_random_uuid(),
  coupon_id   uuid not null references public.coupons (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete restrict,
  payment_id  uuid not null unique references public.payments (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index coupon_redemptions_lookup_idx on public.coupon_redemptions (coupon_id, user_id);
create index coupon_redemptions_user_idx on public.coupon_redemptions (user_id);

-- Money going back. A payment can have several (partial) refunds; the payment becomes `refunded`
-- when the succeeded refunds cover its full amount.
create table public.refunds (
  id                 uuid primary key default gen_random_uuid(),
  payment_id         uuid not null references public.payments (id) on delete restrict,
  amount_paise       integer not null check (amount_paise > 0),
  reason             text,
  status             text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  provider_refund_id text,
  requested_by       uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  processed_at       timestamptz
);
create index refunds_payment_idx on public.refunds (payment_id);
create index refunds_requested_by_idx on public.refunds (requested_by) where requested_by is not null;
create unique index refunds_provider_key on public.refunds (provider_refund_id) where provider_refund_id is not null;
create trigger audit_refunds after insert or update or delete on public.refunds
  for each row execute function public.audit_row_change('id');

-- Append-only log of provider webhooks. (provider, event id) is unique, so a retried delivery is
-- detected and ignored — webhook handlers call record_payment_event() first.
create table public.payment_events (
  id                 bigint generated always as identity primary key,
  provider           text not null,
  provider_event_id  text not null,
  event_type         text not null,
  payment_id         uuid references public.payments (id) on delete set null,
  payload            jsonb not null,
  received_at        timestamptz not null default now(),
  unique (provider, provider_event_id)
);
create index payment_events_payment_idx on public.payment_events (payment_id) where payment_id is not null;
create index payment_events_received_brin on public.payment_events using brin (received_at);

-- ---------------------------------------------------------------------------
-- Pricing: single source of truth for what a checkout costs.
-- ---------------------------------------------------------------------------
create function public._price_quote(
  p_user uuid, p_purpose public.payment_purpose, p_ref uuid, p_coupon text,
  out base_paise int, out discount_paise int, out tax_rate_bp int, out tax_paise int, out total_paise int,
  out coupon_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_coupon public.coupons;
  v_code   text := nullif(upper(btrim(coalesce(p_coupon, ''))), '');
begin
  if p_purpose = 'report_order' then
    select pr.price_paise, pr.tax_rate_bp into base_paise, tax_rate_bp
      from public.orders o
      join public.products pr on pr.id = o.product_id
     where o.id = p_ref and o.user_id = p_user and o.status in ('draft', 'awaiting_payment');
    if not found then
      raise exception 'order_not_payable' using errcode = 'check_violation';
    end if;
  else
    select b.fee_paise, public.setting_int('default_tax_rate_bp', 1800) into base_paise, tax_rate_bp
      from public.bookings b
     where b.id = p_ref and b.user_id = p_user and b.status = 'pending_payment' and b.hold_expires_at >= now();
    if not found then
      raise exception 'booking_not_payable' using errcode = 'check_violation';
    end if;
  end if;

  discount_paise := 0;
  if v_code is not null then
    select * into v_coupon from public.coupons c where c.code = v_code;
    if not found
       or not v_coupon.is_active
       or (v_coupon.starts_at is not null and v_coupon.starts_at > now())
       or (v_coupon.expires_at is not null and v_coupon.expires_at <= now())
       or not (p_purpose = any (v_coupon.applies_to))
       or base_paise < v_coupon.min_amount_paise
       or (v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses)
       or (select count(*) from public.coupon_redemptions r
            where r.coupon_id = v_coupon.id and r.user_id = p_user) >= v_coupon.per_user_limit
    then
      -- one generic error: do not reveal why / whether a code exists
      raise exception 'coupon_invalid' using errcode = 'check_violation';
    end if;

    discount_paise := case v_coupon.kind
      when 'percent' then (base_paise::bigint * v_coupon.value / 100)::int
      else v_coupon.value
    end;
    discount_paise := least(discount_paise, coalesce(v_coupon.max_discount_paise, discount_paise), base_paise);
    coupon_id := v_coupon.id;
  end if;

  total_paise := base_paise - discount_paise;
  -- prices are tax-inclusive: tax = total - total / (1 + rate)
  tax_paise := total_paise - ((total_paise::bigint * 10000 + (10000 + tax_rate_bp) / 2) / (10000 + tax_rate_bp))::int;
end;
$$;
revoke execute on function public._price_quote(uuid, public.payment_purpose, uuid, text) from public, anon, authenticated;

-- Preview for the "Apply Coupon" button.
create function public.quote_checkout(p_purpose public.payment_purpose, p_ref uuid, p_coupon text default null)
returns table (base_paise int, discount_paise int, tax_paise int, total_paise int)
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
  return query
    select q.base_paise, q.discount_paise, q.tax_paise, q.total_paise
      from public._price_quote(v_uid, p_purpose, p_ref, p_coupon) q;
end;
$$;

-- Create (or refresh) the open payment for an order / booking.
create function public.create_payment(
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
    -- order must be complete: >=1 floor plan and all 3 compass photos
    if (select count(*) from public.order_files f where f.order_id = p_ref and f.kind = 'floor_plan') < 1
       or (select count(distinct f.kind) from public.order_files f where f.order_id = p_ref and f.kind <> 'floor_plan') < 3 then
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

-- ---------------------------------------------------------------------------
-- Tax invoices. One per captured payment, numbered gaplessly per Indian financial year (Apr-Mar,
-- IST) as required for GST. Issued by mark_payment_paid; immutable afterwards (a refund does not
-- edit the invoice, a credit note would be a separate document).
-- ---------------------------------------------------------------------------
create table public.invoice_counters (
  fy       text primary key,                        -- '2026-27'
  last_no  integer not null default 0
);

create table public.invoices (
  id             uuid primary key default gen_random_uuid(),
  invoice_no     text not null unique,              -- 'TV/2026-27/000001'
  payment_id     uuid not null unique references public.payments (id) on delete restrict,
  user_id        uuid not null references public.profiles (id) on delete restrict,
  buyer_name     text,                              -- snapshots: later profile edits must not rewrite history
  buyer_phone    text,
  description    text not null,
  total_paise    integer not null check (total_paise >= 0),
  taxable_paise  integer not null check (taxable_paise >= 0),
  tax_rate_bp    integer not null check (tax_rate_bp between 0 and 10000),
  tax_paise      integer not null check (tax_paise >= 0),
  currency       text not null default 'INR',
  issued_at      timestamptz not null default now(),
  check (total_paise = taxable_paise + tax_paise)
);
create index invoices_user_idx on public.invoices (user_id, issued_at desc);

create function public.invoices_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'invoice_immutable' using errcode = 'check_violation';
end;
$$;
create trigger invoices_no_change before update or delete on public.invoices
  for each row execute function public.invoices_immutable();

create function public.issue_invoice(p_payment uuid)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p    public.payments;
  v_inv  public.invoices;
  v_fy   text;
  v_no   integer;
  v_ist  timestamp := now() at time zone 'Asia/Kolkata';
  v_desc text;
  v_prof public.profiles;
begin
  select * into v_inv from public.invoices where payment_id = p_payment;
  if found then return v_inv; end if;                          -- idempotent

  select * into v_p from public.payments where id = p_payment;
  if not found or v_p.status <> 'paid' then
    raise exception 'payment_not_paid' using errcode = 'check_violation';
  end if;

  v_fy := case when extract(month from v_ist) >= 4
               then extract(year from v_ist)::int || '-' || lpad(((extract(year from v_ist)::int + 1) % 100)::text, 2, '0')
               else (extract(year from v_ist)::int - 1) || '-' || lpad((extract(year from v_ist)::int % 100)::text, 2, '0')
          end;

  -- row lock on the counter makes numbering gapless and race-free
  insert into public.invoice_counters (fy, last_no) values (v_fy, 1)
  on conflict (fy) do update set last_no = public.invoice_counters.last_no + 1
  returning last_no into v_no;

  if v_p.purpose = 'report_order' then
    select pr.name into v_desc
      from public.orders o join public.products pr on pr.id = o.product_id
     where o.id = v_p.order_id;
  else
    select 'Vastu consultation with ' || c.name into v_desc
      from public.bookings b join public.consultants c on c.id = b.consultant_id
     where b.id = v_p.booking_id;
  end if;

  select * into v_prof from public.profiles where id = v_p.user_id;

  insert into public.invoices
    (invoice_no, payment_id, user_id, buyer_name, buyer_phone, description,
     total_paise, taxable_paise, tax_rate_bp, tax_paise)
  values
    ('TV/' || v_fy || '/' || lpad(v_no::text, 6, '0'), v_p.id, v_p.user_id, v_prof.full_name, v_prof.phone,
     coalesce(v_desc, 'Vastu service'), v_p.amount_paise, v_p.amount_paise - v_p.tax_paise, v_p.tax_rate_bp, v_p.tax_paise)
  returning * into v_inv;
  return v_inv;
end;
$$;

-- Capture. Called by the payment webhook / stub confirm with the SERVICE ROLE only.
create function public.mark_payment_paid(
  p_payment uuid, p_provider_payment_id text default null, p_method text default null, p_raw jsonb default null
)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.payments;
begin
  select * into v_p from public.payments where id = p_payment for update;
  if not found then
    raise exception 'payment_not_found' using errcode = 'no_data_found';
  end if;
  if v_p.status = 'paid' then
    return v_p;                                   -- idempotent (webhook retries)
  end if;
  if v_p.status <> 'created' then
    raise exception 'payment_not_capturable: %', v_p.status using errcode = 'check_violation';
  end if;

  update public.payments
     set status = 'paid', paid_at = now(),
         provider_payment_id = coalesce(p_provider_payment_id, provider_payment_id),
         method = coalesce(p_method, method),
         raw = coalesce(p_raw, raw)
   where id = p_payment
   returning * into v_p;

  if v_p.purpose = 'report_order' then
    update public.orders set status = 'paid' where id = v_p.order_id and status = 'awaiting_payment';
    if not found then
      update public.payments set refund_required = true where id = p_payment returning * into v_p;
    end if;
  else
    update public.bookings
       set status = 'confirmed'
     where id = v_p.booking_id and status = 'pending_payment';
    if not found then
      -- hold already released and slot may be gone: money taken, no booking -> flag for refund
      update public.payments set refund_required = true where id = p_payment returning * into v_p;
    end if;
  end if;

  if v_p.coupon_id is not null then
    insert into public.coupon_redemptions (coupon_id, user_id, payment_id)
    values (v_p.coupon_id, v_p.user_id, v_p.id)
    on conflict (payment_id) do nothing;
    update public.coupons set used_count = used_count + 1 where id = v_p.coupon_id;
  end if;

  -- money that must go back (late capture) is not a sale: no invoice
  if not v_p.refund_required then
    perform public.issue_invoice(v_p.id);
  end if;
  return v_p;
end;
$$;

create function public.mark_payment_failed(p_payment uuid, p_reason text default null)
returns public.payments
language sql
security definer
set search_path = ''
as $$
  update public.payments set status = 'failed', failure_reason = left(p_reason, 500)
   where id = p_payment and status = 'created'
   returning *;
$$;

-- Webhook idempotency: true the first time an event id is seen, false on a retry.
create function public.record_payment_event(
  p_provider text, p_event_id text, p_type text, p_payload jsonb, p_payment uuid default null
)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with ins as (
    insert into public.payment_events (provider, provider_event_id, event_type, payload, payment_id)
    values (p_provider, p_event_id, p_type, p_payload, p_payment)
    on conflict (provider, provider_event_id) do nothing
    returning 1
  )
  select exists (select 1 from ins);
$$;

-- Refund flow: an admin (or the service role) requests, the provider call happens outside the DB,
-- then complete_refund() books the result.
create function public.request_refund(p_payment uuid, p_amount int, p_reason text default null)
returns public.refunds
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.payments;
  v_r public.refunds;
  v_committed int;
begin
  if not (public.is_admin() or (select auth.jwt() ->> 'role') = 'service_role') then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  select * into v_p from public.payments where id = p_payment for update;
  if not found then
    raise exception 'payment_not_found' using errcode = 'no_data_found';
  end if;
  if v_p.status <> 'paid' then
    raise exception 'payment_not_refundable: %', v_p.status using errcode = 'check_violation';
  end if;
  select coalesce(sum(r.amount_paise), 0) into v_committed
    from public.refunds r where r.payment_id = p_payment and r.status in ('pending', 'succeeded');
  if p_amount is null or p_amount <= 0 or v_committed + p_amount > v_p.amount_paise then
    raise exception 'refund_amount_invalid' using errcode = 'check_violation';
  end if;

  insert into public.refunds (payment_id, amount_paise, reason, requested_by)
  values (p_payment, p_amount, left(p_reason, 500), (select auth.uid()))
  returning * into v_r;
  return v_r;
end;
$$;

create function public.complete_refund(p_refund uuid, p_provider_refund_id text default null)
returns public.refunds
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r     public.refunds;
  v_p     public.payments;
  v_total int;
begin
  select * into v_r from public.refunds where id = p_refund for update;
  if not found then
    raise exception 'refund_not_found' using errcode = 'no_data_found';
  end if;
  if v_r.status = 'succeeded' then
    return v_r;                                   -- idempotent
  end if;
  if v_r.status <> 'pending' then
    raise exception 'refund_not_completable: %', v_r.status using errcode = 'check_violation';
  end if;

  update public.refunds
     set status = 'succeeded', provider_refund_id = coalesce(p_provider_refund_id, provider_refund_id), processed_at = now()
   where id = p_refund
   returning * into v_r;

  select * into v_p from public.payments where id = v_r.payment_id for update;
  select coalesce(sum(r.amount_paise), 0) into v_total
    from public.refunds r where r.payment_id = v_p.id and r.status = 'succeeded';

  if v_total >= v_p.amount_paise then
    update public.payments set status = 'refunded' where id = v_p.id;
    if v_p.order_id is not null then
      update public.orders set status = 'refunded'
       where id = v_p.order_id
         and status in ('paid', 'data_verification', 'report_preparation', 'in_review', 'delivered');
    else
      update public.bookings set status = 'cancelled', cancel_reason = 'refunded'
       where id = v_p.booking_id and status in ('pending_payment', 'confirmed');
    end if;
  end if;
  return v_r;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS + grants
-- ---------------------------------------------------------------------------
alter table public.questions          enable row level security;
alter table public.question_replies   enable row level security;
alter table public.coupons            enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.payments           enable row level security;
alter table public.refunds            enable row level security;
alter table public.payment_events     enable row level security;   -- no policies: service role only
alter table public.invoices           enable row level security;
alter table public.invoice_counters   enable row level security;   -- no policies: service role only

create policy "invoices: read own or admin" on public.invoices
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
grant select on public.invoices to authenticated;

create policy "questions: read own, assigned or admin" on public.questions
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_admin())
    or exists (
      select 1 from public.reports r
        join public.order_assignments a on a.order_id = r.order_id
       where r.id = questions.report_id and a.user_id = (select auth.uid())
    )
  );
create policy "questions: ask on own delivered report" on public.questions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.reports r
       where r.id = questions.report_id and r.user_id = (select auth.uid()) and r.delivered_at is not null
    )
  );
grant select on public.questions to authenticated;
grant insert (report_id, body, attachment_path) on public.questions to authenticated;

create policy "replies: read via question" on public.question_replies
  for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_replies.question_id));
create policy "replies: staff answer" on public.question_replies
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      (select public.is_admin())
      or exists (
        select 1 from public.questions q
          join public.reports r on r.id = q.report_id
          join public.order_assignments a on a.order_id = r.order_id
         where q.id = question_replies.question_id and a.user_id = (select auth.uid())
      )
    )
  );
grant select on public.question_replies to authenticated;
grant insert (question_id, body, attachment_path) on public.question_replies to authenticated;

-- coupons / redemptions: no customer access at all (codes are validated server-side)
create policy "coupons: admin read" on public.coupons for select to authenticated using ((select public.is_admin()));
grant select on public.coupons to authenticated;

create policy "payments: read own or admin" on public.payments
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
grant select on public.payments to authenticated;

create policy "refunds: read own or admin" on public.refunds
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.payments p where p.id = refunds.payment_id and p.user_id = (select auth.uid()))
  );
grant select on public.refunds to authenticated;

grant all on public.questions, public.question_replies, public.coupons, public.coupon_redemptions,
             public.payments, public.refunds, public.payment_events, public.invoices, public.invoice_counters
  to service_role;
grant usage on all sequences in schema public to service_role;

revoke execute on function public.quote_checkout(public.payment_purpose, uuid, text) from public, anon;
revoke execute on function public.create_payment(public.payment_purpose, uuid, text, text) from public, anon;
revoke execute on function public.issue_invoice(uuid) from public, anon, authenticated;
grant execute on function public.issue_invoice(uuid) to service_role;
revoke execute on function public.mark_payment_paid(uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.mark_payment_failed(uuid, text) from public, anon, authenticated;
revoke execute on function public.record_payment_event(text, text, text, jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.request_refund(uuid, int, text) from public, anon;
revoke execute on function public.complete_refund(uuid, text) from public, anon, authenticated;
grant execute on function public.quote_checkout(public.payment_purpose, uuid, text) to authenticated, service_role;
grant execute on function public.create_payment(public.payment_purpose, uuid, text, text) to authenticated, service_role;
grant execute on function public.mark_payment_paid(uuid, text, text, jsonb) to service_role;
grant execute on function public.mark_payment_failed(uuid, text) to service_role;
grant execute on function public.record_payment_event(text, text, text, jsonb, uuid) to service_role;
grant execute on function public.request_refund(uuid, int, text) to authenticated, service_role;
grant execute on function public.complete_refund(uuid, text) to service_role;
