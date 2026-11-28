-- The public page renders "Open now", the announcement banner and the menu
-- limit from the business row, so the guest payload carries the time zone and
-- plan too. It also exposes page_custom_hidden so the page can show the
-- admin-hidden state instead of re-deriving it. Only public, non-sensitive
-- columns are added; the page_config stays nulled while it is hidden.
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
      'social_links', v_business.social_links,
      'time_zone', v_business.time_zone,
      'plan', v_business.plan
    ),
    'page', jsonb_build_object(
      'slug', v_page.slug,
      'location_name', v_page.location_name,
      'page_config', case when v_page.page_custom_hidden then null else v_page.page_config end,
      'page_config_version', v_page.page_config_version,
      'page_custom_hidden', v_page.page_custom_hidden
    )
  );
end;
$$;

revoke all on function public.get_public_page(text) from public;
grant execute on function public.get_public_page(text) to anon, authenticated;
