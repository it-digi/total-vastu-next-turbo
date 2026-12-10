-- Dev seed (runs on `supabase db reset`). Mirrors apps/customer/lib/data.ts.

-- Sellable reports. Prices are tax-inclusive paise. Commercial is catalogued but not on sale yet.
insert into public.products (sku, name, description, property_type, price_paise, tax_rate_bp, sla_hours, free_questions, sort_order, is_active)
values
  ('report-residential', 'Residential Vastu Report', 'Directional analysis, zone mapping and non-demolition remedies for homes.',
   'residential', 299900, 1800, 48, 3, 10, true),
  ('report-industrial',  'Industrial Vastu Report',  'Plant, factory and warehouse layout analysis with corrective remedies.',
   'industrial',  299900, 1800, 48, 3, 20, true),
  ('report-commercial',  'Commercial Vastu Report',  'Office, retail and showroom layout analysis.',
   'commercial',  299900, 1800, 48, 3, 30, false)
on conflict (sku) do nothing;

-- Existing review totals are seeded as sums so `rating` (derived) matches the design: 4.9 / 4.7 / 4.8.
insert into public.consultants
  (slug, name, rating_sum, review_count, highlights, categories, tags, expertise, about,
   years_experience, consultations_count, fee_paise, duration_mins, photo_url, list_photo_url)
values
  ('meera-sharma', 'Dr. Meera Sharma', 1568, 320,
   array['10+ Years Experience', 'Gemstone & Energy Specialist'],
   array['residential', 'commercial']::public.property_type[], array['Residential', 'Commercial'],
   array['Home', 'Apartment', 'Office', 'Plots', 'Interiors', 'Remedies'],
   'Specialist in residential and commercial Vastu with practical and modern solutions. Expert in energy harmonization and architectural alignment without structural demolition.',
   10, 2000, 150000, 60, '/photos/consultant-meera.jpg', '/photos/consultant-meera-list.png'),
  ('rohit-verma', 'Acharya Rohit Verma', 893, 190,
   array['12+ Years Experience', 'Industrial Vastu Specialist'],
   array['industrial']::public.property_type[], array['Remedies'],
   array['Factory', 'Warehouse', 'Plots', 'Remedies'],
   'Industrial Vastu specialist focused on factory layouts, plot alignment and non-demolition remedies.',
   12, 1500, 150000, 60, '/photos/consultant-rohit.png', '/photos/consultant-rohit.png'),
  ('sk-iyer', 'Pandit S.K. Iyer', 1032, 215,
   array['15+ Years Experience', 'Vedic Temple & Plot Architecture'],
   array['residential', 'commercial']::public.property_type[], array[]::text[],
   array['Temples', 'Plots', 'Home', 'Remedies'],
   'Vedic temple and plot architecture specialist with deep experience in traditional Vastu Shastra.',
   15, 3000, 150000, 60, '/photos/consultant-iyer.png', '/photos/consultant-iyer.png')
on conflict (slug) do nothing;

-- Same daily start times the UI offered before (IST).
insert into public.consultant_availability (consultant_id, weekday, start_time)
select c.id, d.weekday, t.start_time
  from public.consultants c
 cross join generate_series(0, 6) as d(weekday)
 cross join (values ('10:00'::time), ('11:00'), ('12:00'), ('14:00'), ('15:00'), ('16:00'), ('18:00'), ('19:00'), ('20:00')) as t(start_time)
on conflict do nothing;

insert into public.coupons (code, kind, value, max_discount_paise, per_user_limit)
values ('WELCOME10', 'percent', 10, 50000, 1)
on conflict (code) do nothing;

-- Staff are created in the Auth dashboard / admin app, then granted roles, e.g.:
--   insert into public.user_roles (user_id, role) values ('<uuid>', 'admin');
