-- The onboarding flow locks the category BEFORE the business name is typed, so
-- the confirmation text cannot be compared with the business name. It is still
-- stored as an audit value and must be non-empty.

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

  if char_length(btrim(coalesce(p_category_confirm_text, ''))) not between 1 and 160 then
    raise exception 'category_confirmation_required' using errcode = '22023';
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
