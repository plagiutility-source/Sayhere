-- Phase 3 — tenant isolation helpers + Row Level Security.
-- Every public table is default-deny: RLS is enabled, no policy names `anon`,
-- and anon/authenticated grants are narrowed to the exact operations the
-- dashboard needs. Public guest traffic goes through SECURITY DEFINER RPCs
-- (Phase 4), never through table grants.
--
-- The helpers are private (EXECUTE revoked from anon/authenticated is NOT the
-- case here — RLS policies call them as the authenticated user, so authenticated
-- needs EXECUTE, but the functions only ever return booleans/roles for the
-- calling user's own memberships).

create or replace function public.is_business_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_business_role(p_business_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;

create or replace function public.business_role(p_business_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.memberships m
  where m.business_id = p_business_id
    and m.user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function public.is_business_member(uuid) from public, anon;
revoke all on function public.has_business_role(uuid, text[]) from public, anon;
revoke all on function public.business_role(uuid) from public, anon;
grant execute on function public.is_business_member(uuid) to authenticated, service_role;
grant execute on function public.has_business_role(uuid, text[]) to authenticated, service_role;
grant execute on function public.business_role(uuid) to authenticated, service_role;

alter table public.businesses enable row level security;
alter table public.memberships enable row level security;
alter table public.review_pages enable row level security;
alter table public.feedback enable row level security;
alter table public.scan_events enable row level security;
alter table public.page_events enable row level security;

-- ============================================================
-- businesses
-- ============================================================
create policy businesses_select_members on public.businesses
  for select to authenticated
  using (public.is_business_member(id));

create policy businesses_update_staff on public.businesses
  for update to authenticated
  using (public.has_business_role(id, array['owner', 'admin']))
  with check (public.has_business_role(id, array['owner', 'admin']));

-- No INSERT/DELETE policy: a tenant is created only by public.create_business()
-- and deleted only by the service role (account deletion).

revoke all on table public.businesses from anon, authenticated;
grant select on table public.businesses to authenticated;
-- Column-level grant keeps plan/status/limits/verification server-owned, and the
-- category columns immutable (also guarded by trigger).
grant update (
  name, tagline, time_zone, logo_url, primary_color, secondary_color,
  color_source, google_review_url, social_links,
  google_account_email, google_connection_status, google_connected_at
) on table public.businesses to authenticated;

-- ============================================================
-- memberships
-- ============================================================
create policy memberships_select_members on public.memberships
  for select to authenticated
  using (public.is_business_member(business_id));

-- An owner may add/change/remove admins and members, but never grant or revoke
-- the owner role through the API (ownership transfer stays a service-role action).
create policy memberships_insert_owner on public.memberships
  for insert to authenticated
  with check (
    public.has_business_role(business_id, array['owner'])
    and role in ('admin', 'member')
  );

create policy memberships_update_owner on public.memberships
  for update to authenticated
  using (
    public.has_business_role(business_id, array['owner'])
    and role in ('admin', 'member')
  )
  with check (
    public.has_business_role(business_id, array['owner'])
    and role in ('admin', 'member')
  );

create policy memberships_delete_owner on public.memberships
  for delete to authenticated
  using (
    public.has_business_role(business_id, array['owner'])
    and role in ('admin', 'member')
  );

revoke all on table public.memberships from anon, authenticated;
grant select on table public.memberships to authenticated;
grant insert (business_id, user_id, role) on table public.memberships to authenticated;
grant update (role) on table public.memberships to authenticated;
grant delete on table public.memberships to authenticated;

-- ============================================================
-- review_pages (locations)
-- ============================================================
create policy review_pages_select_members on public.review_pages
  for select to authenticated
  using (public.is_business_member(business_id));

create policy review_pages_insert_staff on public.review_pages
  for insert to authenticated
  with check (public.has_business_role(business_id, array['owner', 'admin']));

create policy review_pages_update_staff on public.review_pages
  for update to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));

create policy review_pages_delete_staff on public.review_pages
  for delete to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));

revoke all on table public.review_pages from anon, authenticated;
grant select on table public.review_pages to authenticated;
grant insert (
  business_id, slug, location_name, google_review_url, gbp_location_name,
  qr_code_url, is_active, page_config, page_config_version, page_updated_at,
  page_custom_hidden
) on table public.review_pages to authenticated;
grant update (
  location_name, google_review_url, gbp_location_name, qr_code_url, is_active,
  deactivated_at, page_config, page_config_version, page_updated_at, page_custom_hidden
) on table public.review_pages to authenticated;
grant delete on table public.review_pages to authenticated;

-- ============================================================
-- feedback
-- ============================================================
create policy feedback_select_members on public.feedback
  for select to authenticated
  using (public.is_business_member(business_id));

-- Only the reply flag is writable by staff. Rows are appended by the public
-- submit_feedback() RPC and can never be edited or deleted from the client.
create policy feedback_update_staff on public.feedback
  for update to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));

revoke all on table public.feedback from anon, authenticated;
grant select on table public.feedback to authenticated;
grant update (owner_replied) on table public.feedback to authenticated;

-- ============================================================
-- scan_events / page_events (analytics, append-only)
-- ============================================================
create policy scan_events_select_members on public.scan_events
  for select to authenticated
  using (public.is_business_member(business_id));

create policy page_events_select_members on public.page_events
  for select to authenticated
  using (public.is_business_member(business_id));

revoke all on table public.scan_events from anon, authenticated;
revoke all on table public.page_events from anon, authenticated;
grant select on table public.scan_events to authenticated;
grant select on table public.page_events to authenticated;
