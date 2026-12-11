-- Onboarding form for new consultants (/consultant_form on the customer app, an unlisted link sent to applicants).
--
-- Who can do what:
--   * insert: only the service role (the form's server action). Applicants are not signed in.
--   * select: admins only (RLS policy). Nobody else, signed in or not, can read a row.
--   * update: admins only, and only the status column. delete: admins only (to clear spam or test rows).
--
-- PAN, Aadhaar and the bank account number are encrypted by the app (AES-256-GCM, key CONSULTANT_DATA_KEY, see
-- packages/db/src/sealed.ts) before they reach the database: the *_sealed columns hold ciphertext, never the number.
-- Only the last 4 characters are kept in clear, so lists can show which application is which.
-- The applicant's photo, PAN card and Aadhaar card (required by the form) and an optional profile / resume are stored in
-- the private order-files bucket (consultant-applications/<id>/), paths in the *_path columns.
-- The applicant's IP is stored as a SHA-256 hash, only for rate limiting.

create table public.consultant_applications (
  id                  uuid primary key default gen_random_uuid(),
  full_name           text not null check (char_length(full_name) between 2 and 60),
  phone               text not null check (phone ~ '^[6-9][0-9]{9}$'),
  age                 smallint not null check (age between 18 and 100),
  qualification       text not null check (char_length(qualification) between 2 and 200),
  experience_years    smallint not null check (experience_years between 0 and 70),
  experience_details  text check (char_length(experience_details) <= 1000),
  pan_sealed          text not null,
  pan_last4           text not null check (char_length(pan_last4) = 4),
  aadhaar_sealed      text not null,
  aadhaar_last4       text not null check (aadhaar_last4 ~ '^[0-9]{4}$'),
  account_holder      text not null check (char_length(account_holder) between 2 and 100),
  bank_name           text not null check (char_length(bank_name) between 2 and 100),
  ifsc                text not null check (ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
  account_sealed      text not null,
  account_last4       text not null check (account_last4 ~ '^[0-9]{4}$'),
  photo_path          text check (photo_path ~ '^consultant-applications/[0-9a-f-]{36}/photo\.(jpg|png|webp)$'), -- required by the form; in the order-files bucket
  resume_path         text check (resume_path ~ '^consultant-applications/[0-9a-f-]{36}/resume\.(pdf|jpg|png|webp)$'), -- in the order-files bucket
  pan_card_path       text check (pan_card_path ~ '^consultant-applications/[0-9a-f-]{36}/panCard\.(pdf|jpg|png|webp)$'), -- required by the form
  aadhaar_card_path   text check (aadhaar_card_path ~ '^consultant-applications/[0-9a-f-]{36}/aadhaarCard\.(pdf|jpg|png|webp)$'), -- required by the form
  status              text not null default 'new' check (status in ('new', 'approved', 'rejected')),
  consent_at          timestamptz not null,
  visitor             text not null check (char_length(visitor) = 64),
  created_at          timestamptz not null default now()
);
create index consultant_applications_created_idx on public.consultant_applications (created_at desc);
create index consultant_applications_visitor_idx on public.consultant_applications (visitor, created_at desc);

alter table public.consultant_applications enable row level security;
revoke all on public.consultant_applications from anon, authenticated;
grant select, delete on public.consultant_applications to authenticated;
grant update (status) on public.consultant_applications to authenticated; -- the submitted details stay as submitted

create policy consultant_applications_admin_read on public.consultant_applications
  for select to authenticated using ((select public.is_admin()));
create policy consultant_applications_admin_update on public.consultant_applications
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy consultant_applications_admin_delete on public.consultant_applications
  for delete to authenticated using ((select public.is_admin()));
