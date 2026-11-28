-- Phase 4 — backend logic, storage and realtime.
--
-- Guest traffic never touches a table directly. Anonymous users get EXECUTE on
-- four SECURITY DEFINER functions only; each one takes a slug (never a
-- business_id) and resolves the tenant server-side:
--   get_public_page(slug)                read-only customer page payload
--   record_scan(slug, source, hash)      quota-enforced scan counter
--   submit_feedback(slug, ...)           validated guest feedback
--   record_page_event(slug, type, key)   validated analytics event
--
-- Owners get create_business() for onboarding, because a client must never be
-- able to insert a business row (and then grant itself the owner role).

-- ------------------------------------------------------------------
-- feedback: a positive rating may omit the message; a negative one may not.
-- visitor_hash enables per-visitor rate limiting without storing IPs.
-- ------------------------------------------------------------------
alter table public.feedback drop constraint feedback_message_present;
alter table public.feedback add constraint feedback_message_present check (
  sentiment = 'positive'
  or (message is not null and char_length(btrim(message)) > 0)
);

alter table public.feedback add column visitor_hash text
  check (visitor_hash is null or char_length(visitor_hash) <= 128);

create index feedback_rate_limit_idx
  on public.feedback (review_page_id, visitor_hash, created_at desc);

-- ------------------------------------------------------------------
-- Helpers
-- ------------------------------------------------------------------
create or replace function public.path_business_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_first text;
begin
  v_first := split_part(p_name, '/', 1);
  if v_first ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_first::uuid;
  end if;
  return null;
end;
$$;

revoke all on function public.path_business_id(text) from public;
grant execute on function public.path_business_id(text) to anon, authenticated, service_role;

-- Resolve an ACTIVE public page, or NULL. Used by every guest RPC.
create or replace function public.active_page(p_slug text)
returns public.review_pages
language sql
stable
security definer
set search_path = ''
as $$
  select rp.*
  from public.review_pages rp
  join public.businesses b on b.id = rp.business_id
  where rp.slug = lower(btrim(coalesce(p_slug, '')))
    and rp.is_active
    and b.status = 'active'
  limit 1;
$$;

revoke all on function public.active_page(text) from public, anon, authenticated;

-- ------------------------------------------------------------------
-- Onboarding: business + owner membership + first location in one transaction.
-- ------------------------------------------------------------------
create or replace function public.create_business(
  p_name text,
  p_business_category text,
  p_business_type text,
  p_category_confirm_text text,
  p_tagline text default null,
  p_time_zone text default 'Asia/Kolkata',
  p_location_name text default null,
  p_google_review_url text default null,
  p_onboarding_proof jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_business_id uuid;
  v_slug text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_business_category not in ('food', 'hotel', 'general') then
    raise exception 'invalid_category' using errcode = '22023';
  end if;

  if btrim(coalesce(p_category_confirm_text, '')) = ''
     or btrim(p_category_confirm_text) is distinct from btrim(p_name) then
    raise exception 'category_confirmation_mismatch' using errcode = '22023';
  end if;

  insert into public.businesses (
    name, business_category, business_type, category_confirm_text,
    category_confirmed_at, tagline, time_zone, google_review_url,
    onboarding_proof, plan, scan_limit, location_limit, scan_reset_at
  ) values (
    btrim(p_name), p_business_category, p_business_type, btrim(p_category_confirm_text),
    now(), nullif(btrim(coalesce(p_tagline, '')), ''), p_time_zone,
    nullif(btrim(coalesce(p_google_review_url, '')), ''),
    p_onboarding_proof, 'free', 10, 1, now() + interval '30 days'
  )
  returning id into v_business_id;

  insert into public.memberships (business_id, user_id, role)
  values (v_business_id, v_uid, 'owner');

  loop
    v_slug := lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.review_pages rp where rp.slug = v_slug);
  end loop;

  insert into public.review_pages (business_id, slug, location_name, google_review_url)
  values (
    v_business_id, v_slug,
    nullif(btrim(coalesce(p_location_name, '')), ''),
    nullif(btrim(coalesce(p_google_review_url, '')), '')
  );

  return jsonb_build_object('business_id', v_business_id, 'slug', v_slug);
end;
$$;

revoke all on function public.create_business(text, text, text, text, text, text, text, text, jsonb)
  from public, anon;
grant execute on function public.create_business(text, text, text, text, text, text, text, text, jsonb)
  to authenticated;

-- ------------------------------------------------------------------
-- Public customer page payload
-- ------------------------------------------------------------------
create or replace function public.get_public_page(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page public.review_pages;
  v_business public.businesses;
begin
  v_page := public.active_page(p_slug);
  if v_page.id is null then
    return null;
  end if;

  select * into v_business from public.businesses b where b.id = v_page.business_id;

  return jsonb_build_object(
    'business', jsonb_build_object(
      'name', v_business.name,
      'tagline', v_business.tagline,
      'business_type', v_business.business_type,
      'logo_url', v_business.logo_url,
      'primary_color', v_business.primary_color,
      'secondary_color', v_business.secondary_color,
      'google_review_url', coalesce(v_page.google_review_url, v_business.google_review_url),
      'social_links', v_business.social_links
    ),
    'page', jsonb_build_object(
      'slug', v_page.slug,
      'location_name', v_page.location_name,
      'page_config', case when v_page.page_custom_hidden then null else v_page.page_config end,
      'page_config_version', v_page.page_config_version
    )
  );
end;
$$;

revoke all on function public.get_public_page(text) from public;
grant execute on function public.get_public_page(text) to anon, authenticated;

-- ------------------------------------------------------------------
-- Scan counting — quota enforced atomically, repeated visitors deduped.
-- ------------------------------------------------------------------
create or replace function public.record_scan(
  p_slug text,
  p_source text default 'qr',
  p_visitor_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page public.review_pages;
  v_source text := case when p_source in ('qr', 'link') then p_source else 'link' end;
  v_hash text := nullif(left(coalesce(p_visitor_hash, ''), 128), '');
  v_reset_at timestamptz;
  v_counted boolean;
begin
  v_page := public.active_page(p_slug);
  if v_page.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if v_hash is not null and exists (
    select 1 from public.scan_events se
    where se.review_page_id = v_page.id
      and se.visitor_hash = v_hash
      and se.created_at > now() - interval '1 hour'
  ) then
    return jsonb_build_object('ok', true, 'deduped', true);
  end if;

  -- Lazy monthly reset (Free) / cycle reset (paid), then atomic quota check.
  update public.businesses b
  set scans_used = 0, scan_reset_at = now() + interval '30 days'
  where b.id = v_page.business_id
    and b.scan_reset_at is not null
    and b.scan_reset_at <= now();

  update public.businesses b
  set scans_used = b.scans_used + 1
  where b.id = v_page.business_id
    and b.scans_used < b.scan_limit
  returning true into v_counted;

  if v_counted is not true then
    return jsonb_build_object('ok', false, 'reason', 'scan_limit_reached');
  end if;

  insert into public.scan_events (business_id, review_page_id, source, visitor_hash)
  values (v_page.business_id, v_page.id, v_source, v_hash);

  return jsonb_build_object('ok', true, 'deduped', false);
end;
$$;

revoke all on function public.record_scan(text, text, text) from public;
grant execute on function public.record_scan(text, text, text) to anon, authenticated;

-- ------------------------------------------------------------------
-- Guest feedback
-- ------------------------------------------------------------------
create or replace function public.submit_feedback(
  p_slug text,
  p_sentiment text,
  p_message text default null,
  p_customer_email text default null,
  p_google_review_left boolean default false,
  p_visitor_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page public.review_pages;
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
  v_email text := nullif(lower(btrim(coalesce(p_customer_email, ''))), '');
  v_hash text := nullif(left(coalesce(p_visitor_hash, ''), 128), '');
  v_recent integer;
  v_id uuid;
begin
  v_page := public.active_page(p_slug);
  if v_page.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if p_sentiment is null or p_sentiment not in ('positive', 'negative') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_sentiment');
  end if;

  if v_message is not null and char_length(v_message) > 2000 then
    return jsonb_build_object('ok', false, 'reason', 'message_too_long');
  end if;

  if p_sentiment = 'negative' and v_message is null then
    return jsonb_build_object('ok', false, 'reason', 'message_required');
  end if;

  if v_email is not null and v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_email');
  end if;

  if v_hash is not null then
    select count(*) into v_recent
    from public.feedback f
    where f.review_page_id = v_page.id
      and f.visitor_hash = v_hash
      and f.created_at > now() - interval '24 hours';

    if v_recent >= 5 then
      return jsonb_build_object('ok', false, 'reason', 'rate_limited');
    end if;
  end if;

  insert into public.feedback (
    business_id, review_page_id, sentiment, message, customer_email,
    google_review_left, visitor_hash
  ) values (
    v_page.business_id, v_page.id, p_sentiment, v_message, v_email,
    coalesce(p_google_review_left, false), v_hash
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.submit_feedback(text, text, text, text, boolean, text) from public;
grant execute on function public.submit_feedback(text, text, text, text, boolean, text)
  to anon, authenticated;

-- ------------------------------------------------------------------
-- Page analytics events (never count toward scans_used)
-- ------------------------------------------------------------------
create or replace function public.record_page_event(
  p_slug text,
  p_event_type text,
  p_target_key text default null,
  p_visitor_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page public.review_pages;
  v_key text := nullif(left(coalesce(p_target_key, ''), 80), '');
  v_hash text := nullif(left(coalesce(p_visitor_hash, ''), 128), '');
begin
  v_page := public.active_page(p_slug);
  if v_page.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if p_event_type not in (
    'menu_view', 'link_click', 'call_tap', 'whatsapp_tap', 'directions_tap', 'wifi_copy'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_event_type');
  end if;

  -- Coalesce duplicate taps (same event/target within 30 seconds).
  if v_hash is not null and exists (
    select 1 from public.page_events pe
    where pe.review_page_id = v_page.id
      and pe.event_type = p_event_type
      and pe.target_key is not distinct from v_key
      and pe.visitor_hash = v_hash
      and pe.created_at > now() - interval '30 seconds'
  ) then
    return jsonb_build_object('ok', true, 'deduped', true);
  end if;

  insert into public.page_events (business_id, review_page_id, event_type, target_key, visitor_hash)
  values (v_page.business_id, v_page.id, p_event_type, v_key, v_hash);

  return jsonb_build_object('ok', true, 'deduped', false);
end;
$$;

revoke all on function public.record_page_event(text, text, text, text) from public;
grant execute on function public.record_page_event(text, text, text, text) to anon, authenticated;

-- ------------------------------------------------------------------
-- Storage: one private bucket, tenant-prefixed object paths.
--   business-assets/<business_id>/...
-- Reads: any member of that business. Writes: owner/admin only.
-- ------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-assets', 'business-assets', false, 5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists business_assets_select_members on storage.objects;
drop policy if exists business_assets_insert_staff on storage.objects;
drop policy if exists business_assets_update_staff on storage.objects;
drop policy if exists business_assets_delete_staff on storage.objects;

create policy business_assets_select_members on storage.objects
  for select to authenticated
  using (
    bucket_id = 'business-assets'
    and public.is_business_member(public.path_business_id(name))
  );

create policy business_assets_insert_staff on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'business-assets'
    and public.has_business_role(public.path_business_id(name), array['owner', 'admin'])
  );

create policy business_assets_update_staff on storage.objects
  for update to authenticated
  using (
    bucket_id = 'business-assets'
    and public.has_business_role(public.path_business_id(name), array['owner', 'admin'])
  )
  with check (
    bucket_id = 'business-assets'
    and public.has_business_role(public.path_business_id(name), array['owner', 'admin'])
  );

create policy business_assets_delete_staff on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'business-assets'
    and public.has_business_role(public.path_business_id(name), array['owner', 'admin'])
  );

-- ------------------------------------------------------------------
-- Realtime: owners get new feedback rows pushed live.
-- Presence/broadcast are not needed for this surface.
-- ------------------------------------------------------------------
alter table public.feedback replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'feedback'
     ) then
    alter publication supabase_realtime add table public.feedback;
  end if;
end
$$;
