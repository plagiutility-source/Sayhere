-- Phase 3 — multi-tenant core schema.
-- Postgres replacement for the Turso/SQLite schema.sql. Tenant = businesses;
-- review locations = review_pages. Every table here is tenant-scoped and gets
-- RLS in 20261128062000_add_tenant_isolation_helpers_and_rls.sql — isolation is
-- never left to application code.
--
-- Deliberately NOT created yet (no live UI on this branch): loyalty, table/room
-- ordering, CRM, admin surface, subscriptions/payments, AI image jobs.

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  business_category text not null check (business_category in ('food', 'hotel', 'general')),
  category_confirm_text text not null,
  category_confirmed_at timestamptz not null default now(),
  business_type text not null,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'approved', 'rejected')),
  verified_at timestamptz,
  verified_by text,
  onboarding_proof jsonb,
  tagline text check (tagline is null or char_length(tagline) <= 120),
  time_zone text not null default 'Asia/Kolkata',
  logo_url text,
  primary_color text,
  secondary_color text,
  color_source text not null default 'preset' check (color_source in ('preset', 'custom')),
  -- Fallback review link; a location may override it in review_pages.
  google_review_url text check (google_review_url is null or google_review_url ~ '^https://'),
  google_account_email text,
  google_connection_status text not null default 'not_connected'
    check (google_connection_status in ('not_connected', 'connected', 'needs_reconnect')),
  google_connected_at timestamptz,
  google_reconnect_notified_at timestamptz,
  -- Allowlisted keys only (instagram, facebook, youtube, x, website), validated in app code.
  social_links jsonb,
  -- Billing/limit columns are server-owned; clients never receive UPDATE grants on them.
  plan text not null default 'free' check (plan in ('free', 'starter')),
  status text not null default 'active'
    check (status in ('active', 'past_due', 'suspended', 'cancelled')),
  scan_limit integer not null default 10 check (scan_limit between 0 and 1000000),
  scans_used integer not null default 0 check (scans_used >= 0),
  location_limit integer not null default 1 check (location_limit between 1 and 100),
  billing_cycle_end timestamptz,
  -- Next moment scans_used resets to 0; applied lazily by the scan RPC.
  scan_reset_at timestamptz,
  scan_limit_notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint category_matches_type check (
    (business_category = 'food' and business_type in ('cafe', 'restaurant'))
    or (business_category = 'hotel' and business_type = 'hotel')
    or (business_category = 'general' and business_type in ('salon', 'gym', 'retail', 'other'))
  )
);

comment on table public.businesses is
  'Tenant root. Authorization never reads a client-supplied business_id; RLS resolves membership server-side.';

-- Membership is the ONLY source of authorization. user_metadata is never read.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create index memberships_user_id_idx on public.memberships (user_id);
create index memberships_business_id_idx on public.memberships (business_id);

create table public.review_pages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- The ONLY value encoded in a printed QR. Permanent: never regenerated in place.
  slug text not null unique check (slug ~ '^[a-z0-9]{6}$'),
  location_name text check (location_name is null or char_length(location_name) <= 120),
  google_review_url text check (google_review_url is null or google_review_url ~ '^https://'),
  gbp_location_name text,
  qr_code_url text,
  is_active boolean not null default true,
  deactivated_at timestamptz,
  -- Validated customer-page JSON, max 100 KB, one shared validator in app code.
  page_config jsonb check (page_config is null or pg_column_size(page_config) <= 102400),
  page_config_version integer not null default 1 check (page_config_version >= 1),
  page_updated_at timestamptz,
  page_custom_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index review_pages_business_id_idx on public.review_pages (business_id);
create unique index review_pages_gbp_location_key
  on public.review_pages (gbp_location_name)
  where gbp_location_name is not null;

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  review_page_id uuid references public.review_pages (id) on delete set null,
  sentiment text not null check (sentiment in ('positive', 'negative')),
  message text check (message is null or char_length(message) <= 2000),
  customer_email text check (customer_email is null or char_length(customer_email) <= 254),
  google_review_left boolean not null default false,
  owner_replied boolean not null default false,
  created_at timestamptz not null default now(),
  -- A negative rating must carry its message; a positive one must not be empty either.
  constraint feedback_message_present check (
    message is not null and char_length(btrim(message)) > 0
  )
);

create index feedback_business_created_idx on public.feedback (business_id, created_at desc);
create index feedback_page_idx on public.feedback (review_page_id);

create table public.scan_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  review_page_id uuid references public.review_pages (id) on delete set null,
  source text check (source is null or source in ('qr', 'link')),
  -- SHA-256(ip + user-agent + daily salt). Raw IP is never stored.
  visitor_hash text check (visitor_hash is null or char_length(visitor_hash) <= 128),
  created_at timestamptz not null default now()
);

create index scan_events_business_created_idx on public.scan_events (business_id, created_at desc);
create index scan_events_dedupe_idx
  on public.scan_events (review_page_id, visitor_hash, created_at desc);

create table public.page_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  review_page_id uuid references public.review_pages (id) on delete set null,
  event_type text not null check (event_type in (
    'menu_view', 'link_click', 'call_tap', 'whatsapp_tap', 'directions_tap', 'wifi_copy'
  )),
  target_key text check (target_key is null or char_length(target_key) <= 80),
  visitor_hash text check (visitor_hash is null or char_length(visitor_hash) <= 128),
  created_at timestamptz not null default now()
);

create index page_events_business_created_idx on public.page_events (business_id, created_at desc);
create index page_events_dedupe_idx
  on public.page_events (review_page_id, event_type, target_key, visitor_hash, created_at desc);

-- updated_at maintenance (function created in the Phase 2 migration).
create trigger businesses_set_updated_at
  before update on public.businesses
  for each row execute function public.set_updated_at();

create trigger memberships_set_updated_at
  before update on public.memberships
  for each row execute function public.set_updated_at();

create trigger review_pages_set_updated_at
  before update on public.review_pages
  for each row execute function public.set_updated_at();

-- The category chosen at onboarding is locked forever, in the database, so an
-- application bug can never change it.
create or replace function public.lock_business_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.business_category is distinct from old.business_category
     or new.category_confirm_text is distinct from old.category_confirm_text
     or new.category_confirmed_at is distinct from old.category_confirmed_at then
    raise exception 'category_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger businesses_category_is_locked
  before update of business_category, category_confirm_text, category_confirmed_at
  on public.businesses
  for each row execute function public.lock_business_category();

-- Plan location limits are enforced by the database, not the dashboard.
create or replace function public.enforce_location_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_used integer;
begin
  select b.location_limit into v_limit
  from public.businesses b
  where b.id = new.business_id;

  select count(*) into v_used
  from public.review_pages rp
  where rp.business_id = new.business_id;

  if v_limit is null then
    raise exception 'unknown_business' using errcode = '23503';
  end if;

  if v_used >= v_limit then
    raise exception 'location_limit_reached' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger review_pages_enforce_location_limit
  before insert on public.review_pages
  for each row execute function public.enforce_location_limit();
