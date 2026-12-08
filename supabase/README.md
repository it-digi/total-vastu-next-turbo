# Total Vastu — Supabase backend

Shared by all apps (`customer`, `admin`, `consultant`, `report-generator`). Next.js remains the app/server layer.

## Run locally (optional)
The apps connect to a **remote** Supabase project in every environment: set `NEXT_PUBLIC_SUPABASE_URL` and the keys in the root `.env.local`. The local stack below is only needed for `@repo/db` tests.
```sh
supabase start -x logflare,vector,imgproxy,edge-runtime,studio,mailpit   # ports 54421 (API) / 54422 (DB)
supabase db reset                                                        # migrations + seed.sql
cp apps/customer/.env.example apps/customer/.env.local                   # fill from `supabase status`
supabase link --project-ref <ref>                                        # once; gen:types reads the linked remote project
pnpm --filter @repo/db gen:types                                         # after any schema change
pnpm --filter @repo/db test                                              # RLS / RPC / storage / realtime tests (local stack only: they refuse a remote URL)
```
Ports are shifted +100 from defaults so this can run beside another local Supabase project.

## Environments
Set `APP_ENV` on every deployment (`apps/customer/lib/app-env.ts`).

**Where variables live**
- **Root `.env.local`** (templates: `.env.example`, `.env.staging.example`, `.env.production.example`): shared by every app: `APP_ENV`, `DEV_OTP`, Supabase URL/keys, `RAZORPAY_KEY_ID`, `SMS_PROVIDER`.
- **`apps/<app>/.env.local`** (template: that app's `.env.example`): that app only, e.g. the customer app's `CRON_SECRET` and `SELLER_*`. A value here overrides the root one for that app.
- **Host environment** (CI, Vercel, ...): staging/production values go here, not in files. It beats both files.
- Loading: each app's `next.config.js` calls `loadRootEnv()` from `packages/env` (precedence: host env > app files > root files; within a directory `.env.<mode>.local` > `.env.local` > `.env.<mode>` > `.env`, same as Next.js).
- Turbo: the root `turbo.json` declares the shared names (`globalEnv` for values that change build output, `globalPassThroughEnv` for secrets that are available at runtime without busting the cache) and lists the root files in `globalDependencies`, so editing a shared value invalidates every app's cache. App-only names are `passThroughEnv` on the tasks.

| | `development` | `staging` | `production` |
|---|---|---|---|
| Runs on | your machine | deployed server | deployed server |
| Supabase | hosted project (dev), **its own** | hosted project, **its own** | hosted project, separate from staging |
| Login | any phone + `DEV_OTP` (default `123456`) | any phone + `DEV_OTP` (**must be set**, no default) | real SMS OTP via Supabase Auth |
| Payments | stub, auto-capture | stub, auto-capture | free while `RAZORPAY_KEY_ID` is empty; with a key it throws (gateway not built yet) |
| SMS notifications | logged | logged | real provider (not built yet; throws until configured) |

Fail-safe: an unset or unknown `APP_ENV` on a production build means `production`; an explicit `APP_ENV` always wins, so `APP_ENV=development` on a production build (`next build`/`start`) keeps services stubbed, so never set it on a public server; `DEV_OTP` is ignored in production, so the dev login is unreachable there. The rules are pinned in `lib/__tests__/app-env.test.ts`.

Dev/staging login signs in through a synthetic identity (`<digits>@dev-login.invalid` + the phone), so it needs no SMS provider on the hosted project.

### Hosted projects (staging / production)
```sh
supabase login
supabase link --project-ref <ref>        # once per environment; re-link to switch
supabase db push                         # applies supabase/migrations/* (add --include-seed on staging only to load seed.sql)
pnpm --filter @repo/db gen:types         # regenerates from the LOCAL db; keep local and remote migrations identical
```
Per project, in the dashboard: set the API URL / publishable key / secret key in the host's env, enable Realtime for the tables in `20261103000006_storage_realtime.sql` (the migration adds them to the publication), and check that `release-expired-booking-holds` exists in `cron.job` (the migration creates `pg_cron` and schedules it; if the project can't, call `release_expired_holds()` from your own scheduler). Production additionally needs login OTP delivery (below). **Never point staging at the production project**: staging accepts a shared code for every phone number.

### Production login OTP (2Factor)
Supabase generates and verifies the code; the customer app's `/api/auth/send-sms` delivers it for all four apps.
1. Customer app host env: `TWOFACTOR_API_KEY`, `TWOFACTOR_TEMPLATE` (approved template name).
2. Supabase dashboard > Authentication > Sign In / Providers > Phone: enable, OTP length 6, short expiry (e.g. 300s).
3. Authentication > Hooks > Send SMS: HTTPS, `https://<customer-domain>/api/auth/send-sms`, generate the secret and set it as `SEND_SMS_HOOK_SECRET` in the same host env.
4. Check the SMS rate limit under Authentication > Rate Limits, then sign in with a real phone.

### Staff roles
Give someone a staff role (roles are additive; everyone is also a `customer`):
```sql
insert into public.user_roles (user_id, role) values ('<auth user uuid>', 'admin');   -- or consultant / report_generator
```

## Design rules
- **Money** is integer paise, tax-inclusive. The charged amount, tax rate and tax portion are *snapshotted* on the order/payment, so later price changes never rewrite history.
- **State machines are data where they need to grow**: order transitions live in `order_transitions` (who may move X → Y), settings in `app_settings`, prices/SLA/free-questions in `products`. Fixed vocabularies (statuses, roles) are enums.
- **Financial and legal records are never cascade-deleted** with a user (`ON DELETE RESTRICT`); user-generated content (questions, notifications) cascades.
- **Every foreign key is indexed**; append-only logs have BRIN indexes on time. Queue/hot paths have partial indexes.
- **Writes go through functions**, reads go through RLS. Customers have no INSERT/UPDATE on orders, bookings or payments.

## Model

| Area | Tables | Why it is shaped this way |
|---|---|---|
| Identity | `profiles`, `user_roles` | Roles in their own table: a user can be customer + consultant + admin. `report_generator` exists for the report-generator app. |
| Config | `app_settings`, `audit_log` | Operational knobs (limits, hold windows, default GST). `audit_log` records who changed settings, roles, products, coupons, consultants, assignments, transitions, payments and refunds (before/after). |
| Catalog | `products` | A report type is a row: price, GST, SLA hours, free questions, property type. Adding a tier or a commercial report is an `INSERT`; `default_report_product()` picks the product. |
| Property | `properties` | The real-world property is its own entity (reusable across orders/consultations, geo fields ready) and is frozen once a submitted order references it. |
| Orders | `orders`, `order_events`, `order_files`, `order_transitions`, `order_assignments` | One draft per customer. The status machine is `order_transitions` (rows also list which staff roles may do each move; empty = system only). Assignments are per role (`report_generator`, `consultant`), one assignee per role per order. |
| Reports | `reports`, `report_versions` | Every uploaded PDF is kept; `reports` mirrors the current version. Customers only ever see the current PDF of a *delivered* report. |
| Consultations | `consultants`, `consultant_availability`, `bookings`, `busy_slots`, `consultant_reviews` | Exclusion constraint on `busy_slots` makes double-booking impossible; unpaid holds expire (15 min, swept every minute by pg_cron). `rating` is a generated column from `rating_sum / review_count`, maintained by trigger from reviews. |
| Support | `questions`, `question_replies` | Free quota is `products.free_questions` for the bought product, enforced in Postgres (advisory-locked). All assigned staff are notified. |
| Money | `payments`, `refunds`, `payment_events`, `coupons`, `coupon_redemptions`, `invoices`, `invoice_counters` | Priced only in SQL. `payment_events` is a unique-keyed webhook log (retries are no-ops). Partial refunds supported; payment flips to `refunded` when fully covered. Each captured payment gets one GST invoice (`TV/2026-27/000001`, gapless per Apr–Mar financial year, buyer details snapshotted); late captures flagged `refund_required` get none. |
| Messaging | `notifications`, `notification_preferences`, `notification_deliveries` | In-app feed (realtime bell) plus an outbox per channel (SMS/email/push/WhatsApp). A worker drains it via `claim_notification_deliveries()` (`SKIP LOCKED`, retries with backoff). Producers only call `notify_user()`. |

### Order lifecycle
```
draft ──create_payment──▶ awaiting_payment ──mark_payment_paid──▶ paid
paid ─▶ data_verification ─▶ report_preparation ─▶ delivered      (report_generator / admin; `deliver_generated_report`, no consultant approval)
(`in_review` remains in the enum but is no longer used. A consultant sees a delivered report only through a confirmed/completed booking attached to the order: `is_order_consultant`.)
                                  ▲                    │
                                  └── reviewer sends back ┘
any paid stage ─▶ refunded (admin)     draft/awaiting/paid/verification ─▶ cancelled (admin)
```
`delivered` requires a published report PDF. Staff move orders with `staff_set_order_status`; the caller must be an admin or assigned to the order in a role the transition allows.

### Function API (all `SECURITY DEFINER`, `search_path = ''`)
| Caller | Functions |
|---|---|
| Customer | `save_order_draft`, `quote_checkout`, `create_payment`, `available_slots`, `create_booking`, `cancel_booking`, `submit_review` |
| Staff | `claim_order` (report generator), `staff_set_order_status`, `publish_report_version`, `finish_booking` (consultant), `assign_order` and `request_refund` (admin) |
| Service role only | `anonymise_user`, `issue_invoice`, `mark_payment_paid`, `mark_payment_failed`, `record_payment_event`, `complete_refund`, `notify_user`, `claim_notification_deliveries`, `complete_notification_delivery`, `release_expired_holds` |

## Security rules (all verified in `packages/db/tests/rls.test.ts`, 29 tests)
- RLS on every table; grants are explicit and column-level (customers cannot write `status`, amounts, roles, or reviewer identity).
- Role grants are admin-only (RLS on `user_roles`); `has_role`/`is_admin` read a separate table so they cannot be recursed or spoofed.
- Staff access is least-privilege: report generators see the work queue but can only move orders they *claimed*; only the assigned report generator (or admin) may upload to / publish in the `reports` bucket; consultants only see orders assigned to them.
- Storage buckets are private; the app issues short-lived signed URLs. Superseded report versions are staff-only.
- `busy_slots` exposes times only (no customer identity); public reviews never expose `user_id`.
- Payment capture, refund completion, webhook logging and notification delivery are service-role only.

## Realtime
Published: `orders`, `order_events`, `order_assignments`, `notifications`, `questions`, `question_replies`, `bookings`, `busy_slots`.
Customer app: order timeline, reports list, report status, question replies, booking page, notification bell, live slot availability. Staff apps can subscribe to `orders` (work queue) and `order_assignments`.

## Scaling notes
- Hot reads are index-backed: `orders (status, created_at)` for work queues, `orders (user_id, created_at)`, partial indexes for unread notifications, pending deliveries, open holds, `refund_required` payments.
- Append-only tables (`audit_log`, `order_events`, `payment_events`) are BRIN-indexed on time and are the first candidates for monthly range partitioning / archival when they grow; nothing references their ids.
- Aggregates are incremental (reviews → consultant rating, coupon `used_count`), never recomputed per read.
- Policies call `(select auth.uid())` / `(select is_admin())` so Postgres caches them once per statement instead of per row.
- Worker concurrency is safe by construction: delivery claims use `FOR UPDATE SKIP LOCKED`; booking, quota and checkout paths use row locks or advisory locks.

## Going to production — checklist
1. Real SMS provider (Twilio/MSG91 + DLT) for Supabase Auth OTP; delete `[auth.sms.test_otp]` + the placeholder Twilio block; deploy with `APP_ENV=production`.
2. Real payment gateway: add an adapter in `apps/customer/lib/payments/provider.ts` **and** a signed webhook route that calls `record_payment_event` (dedupe) then `mark_payment_paid`. The `stub` provider is refused when `NODE_ENV=production`.
3. Notification worker: `GET /api/cron/notifications` (bearer `CRON_SECRET`) is built and drains the SMS outbox through `lib/notifications/sms.ts`. Schedule it every minute and add a real SMS adapter (MSG91/Twilio + DLT templates); the `stub` provider is refused in production. Email/push/WhatsApp channels have no sender yet.
4. Staff apps (admin/consultant/report-generator): `claim_order` / `assign_order` → `staff_set_order_status` → upload to `reports/<order_id>/…` + `publish_report_version`; answer questions via `question_replies`.
5. Account deletion is anonymisation (`anonymise_user`, called by the customer app's `/account` page): PII, files, notifications and roles are erased, the login is banned, financial rows stay. It refuses while an order is in flight or a consultation is upcoming. Invoices keep the buyer snapshot on purpose (GST retention).
6. Payments flagged `refund_required` (late capture after a hold expired) → `request_refund` → provider → `complete_refund`.
7. Invoices: set `SELLER_NAME` / `SELLER_GSTIN` / `SELLER_ADDRESS`; the page is `/reports/<order>/invoice` (print to PDF). CGST/SGST vs IGST split needs a place-of-supply rule and credit notes for refunds are not modelled yet; consultation invoices have no page yet.
