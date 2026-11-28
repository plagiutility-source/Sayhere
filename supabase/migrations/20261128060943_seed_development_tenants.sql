-- Phase 3 — DEV-ONLY seed fixtures (two isolated tenants).
-- Do NOT ship this to a production project: it creates two auth users with a
-- known development password. Delete this migration's data before production.
--
--   Tenant A: "Cafe Aroma"    owner.a@example.com  / DevPass123!
--   Tenant B: "Blue Lagoon"   owner.b@example.com  / DevPass123!
--
-- Users are inserted through auth.users so the on_auth_user_created trigger
-- creates their profiles; identities are inserted so email sign-in works.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111',
   'authenticated', 'authenticated', 'owner.a@example.com',
   extensions.crypt('DevPass123!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Aarti Sharma"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222',
   'authenticated', 'authenticated', 'owner.b@example.com',
   extensions.crypt('DevPass123!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Rohan Mehta"}', now(), now())
on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111',
   '11111111-1111-4111-8111-111111111111',
   '{"sub":"11111111-1111-4111-8111-111111111111","email":"owner.a@example.com","email_verified":true}',
   'email', now(), now(), now()),
  (gen_random_uuid(), '22222222-2222-4222-8222-222222222222',
   '22222222-2222-4222-8222-222222222222',
   '{"sub":"22222222-2222-4222-8222-222222222222","email":"owner.b@example.com","email_verified":true}',
   'email', now(), now(), now())
on conflict do nothing;

-- GoTrue scans these token columns into strings; a manual insert leaves them
-- NULL and every sign-in then fails with "Database error querying schema".
update auth.users set
  confirmation_token = coalesce(confirmation_token, ''),
  recovery_token = coalesce(recovery_token, ''),
  email_change_token_new = coalesce(email_change_token_new, ''),
  email_change = coalesce(email_change, ''),
  email_change_token_current = coalesce(email_change_token_current, ''),
  email_change_confirm_status = coalesce(email_change_confirm_status, 0),
  phone_change = coalesce(phone_change, ''),
  phone_change_token = coalesce(phone_change_token, ''),
  reauthentication_token = coalesce(reauthentication_token, '')
where id in (
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222'
);

insert into public.businesses (
  id, name, business_category, category_confirm_text, category_confirmed_at,
  business_type, verification_status, tagline, primary_color, secondary_color,
  google_review_url, scan_limit, location_limit, scan_reset_at, plan
) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Cafe Aroma', 'food', 'Cafe Aroma', now(),
   'cafe', 'approved', 'Slow coffee, warm bread', '#7C3AED', '#F5F3FF',
   'https://search.google.com/local/writereview?placeid=ChIJaroma', 10, 1,
   now() + interval '30 days', 'free'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'Blue Lagoon Hotel', 'hotel', 'Blue Lagoon Hotel', now(),
   'hotel', 'approved', 'Stay by the water', '#0EA5E9', '#F0F9FF',
   'https://search.google.com/local/writereview?placeid=ChIJblue', 10000, 1,
   now() + interval '30 days', 'starter')
on conflict (id) do nothing;

insert into public.memberships (id, business_id, user_id, role) values
  ('a0000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   '11111111-1111-4111-8111-111111111111', 'owner'),
  ('b0000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
   '22222222-2222-4222-8222-222222222222', 'owner')
on conflict (business_id, user_id) do nothing;

insert into public.review_pages (
  id, business_id, slug, location_name, google_review_url, page_config, page_updated_at
) values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   'aroma1', 'Indiranagar', 'https://search.google.com/local/writereview?placeid=ChIJaroma',
   '{"version":1,"buttons":[{"key":"menu","type":"menu","on":true},{"key":"wifi","type":"wifi","on":true}]}', now()),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
   'blulag', 'Marine Drive', 'https://search.google.com/local/writereview?placeid=ChIJblue',
   '{"version":1,"buttons":[{"key":"wifi","type":"wifi","on":true}]}', now())
on conflict (id) do nothing;

insert into public.feedback (
  id, business_id, review_page_id, sentiment, message, customer_email,
  google_review_left, created_at
) values
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd01', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'positive', 'Best filter coffee in the city.',
   'guest1@example.com', true, now() - interval '2 days'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd02', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'negative', 'Waited 20 minutes for a table.',
   null, false, now() - interval '1 day'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd03', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'positive', 'Lovely staff, will come back.',
   null, false, now() - interval '3 hours'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd04', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'positive', 'Sea view rooms are worth it.',
   'guest2@example.com', true, now() - interval '4 days'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd05', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'negative', 'Air conditioning was noisy.',
   null, false, now() - interval '6 hours')
on conflict (id) do nothing;

insert into public.scan_events (id, business_id, review_page_id, source, visitor_hash, created_at) values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'qr', 'hash-a-1', now() - interval '2 days'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'qr', 'hash-a-2', now() - interval '1 day'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'link', 'hash-a-3', now() - interval '5 hours'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee04', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'qr', 'hash-b-1', now() - interval '3 days'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee05', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'qr', 'hash-b-2', now() - interval '2 hours')
on conflict (id) do nothing;

insert into public.page_events (id, business_id, review_page_id, event_type, target_key, visitor_hash, created_at) values
  ('ffffffff-ffff-4fff-8fff-ffffffffff01', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'menu_view', 'menu', 'hash-a-1', now() - interval '2 days'),
  ('ffffffff-ffff-4fff-8fff-ffffffffff02', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'link_click', 'instagram', 'hash-a-2', now() - interval '1 day'),
  ('ffffffff-ffff-4fff-8fff-ffffffffff03', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
   'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'wifi_copy', 'wifi', 'hash-b-1', now() - interval '3 days')
on conflict (id) do nothing;

update public.businesses b
set scans_used = sub.total
from (
  select business_id, count(*)::int as total
  from public.scan_events
  group by business_id
) sub
where b.id = sub.business_id;
