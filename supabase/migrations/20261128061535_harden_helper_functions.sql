-- Phase 5 — security hardening.
--
-- The membership helpers were SECURITY DEFINER functions in `public`, which
-- PostgREST exposes as RPC endpoints. They only ever describe the caller's own
-- membership, but a public RPC surface is still unnecessary. They now live in
-- the non-exposed `app` schema: RLS policies can call them, the REST API cannot.
--
-- Trigger-only functions also lose their EXECUTE grant; PostgreSQL checks that
-- privilege when the trigger is created, not when it fires.

create schema if not exists app;

revoke all on schema app from public, anon, authenticated;
grant usage on schema app to authenticated, service_role;

create or replace function app.is_business_member(p_business_id uuid)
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

create or replace function app.has_business_role(p_business_id uuid, p_roles text[])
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

create or replace function app.business_role(p_business_id uuid)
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

-- Storage object paths are business-prefixed: <business_id>/<file>.
create or replace function app.path_business_id(p_name text)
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

revoke all on function app.is_business_member(uuid) from public, anon;
revoke all on function app.has_business_role(uuid, text[]) from public, anon;
revoke all on function app.business_role(uuid) from public, anon;
revoke all on function app.path_business_id(text) from public, anon;
grant execute on function app.is_business_member(uuid) to authenticated, service_role;
grant execute on function app.has_business_role(uuid, text[]) to authenticated, service_role;
grant execute on function app.business_role(uuid) to authenticated, service_role;
grant execute on function app.path_business_id(text) to authenticated, service_role;

-- ------------------------------------------------------------------
-- Re-create every policy against the non-exposed helpers.
-- ------------------------------------------------------------------
drop policy businesses_select_members on public.businesses;
drop policy businesses_update_staff on public.businesses;

create policy businesses_select_members on public.businesses
  for select to authenticated
  using (app.is_business_member(id));

create policy businesses_update_staff on public.businesses
  for update to authenticated
  using (app.has_business_role(id, array['owner', 'admin']))
  with check (app.has_business_role(id, array['owner', 'admin']));

drop policy memberships_select_members on public.memberships;
drop policy memberships_insert_owner on public.memberships;
drop policy memberships_update_owner on public.memberships;
drop policy memberships_delete_owner on public.memberships;

create policy memberships_select_members on public.memberships
  for select to authenticated
  using (app.is_business_member(business_id));

create policy memberships_insert_owner on public.memberships
  for insert to authenticated
  with check (
    app.has_business_role(business_id, array['owner'])
    and role in ('admin', 'member')
  );

create policy memberships_update_owner on public.memberships
  for update to authenticated
  using (
    app.has_business_role(business_id, array['owner'])
    and role in ('admin', 'member')
  )
  with check (
    app.has_business_role(business_id, array['owner'])
    and role in ('admin', 'member')
  );

create policy memberships_delete_owner on public.memberships
  for delete to authenticated
  using (
    app.has_business_role(business_id, array['owner'])
    and role in ('admin', 'member')
  );

drop policy review_pages_select_members on public.review_pages;
drop policy review_pages_insert_staff on public.review_pages;
drop policy review_pages_update_staff on public.review_pages;
drop policy review_pages_delete_staff on public.review_pages;

create policy review_pages_select_members on public.review_pages
  for select to authenticated
  using (app.is_business_member(business_id));

create policy review_pages_insert_staff on public.review_pages
  for insert to authenticated
  with check (app.has_business_role(business_id, array['owner', 'admin']));

create policy review_pages_update_staff on public.review_pages
  for update to authenticated
  using (app.has_business_role(business_id, array['owner', 'admin']))
  with check (app.has_business_role(business_id, array['owner', 'admin']));

create policy review_pages_delete_staff on public.review_pages
  for delete to authenticated
  using (app.has_business_role(business_id, array['owner', 'admin']));

drop policy feedback_select_members on public.feedback;
drop policy feedback_update_staff on public.feedback;

create policy feedback_select_members on public.feedback
  for select to authenticated
  using (app.is_business_member(business_id));

create policy feedback_update_staff on public.feedback
  for update to authenticated
  using (app.has_business_role(business_id, array['owner', 'admin']))
  with check (app.has_business_role(business_id, array['owner', 'admin']));

drop policy scan_events_select_members on public.scan_events;
create policy scan_events_select_members on public.scan_events
  for select to authenticated
  using (app.is_business_member(business_id));

drop policy page_events_select_members on public.page_events;
create policy page_events_select_members on public.page_events
  for select to authenticated
  using (app.is_business_member(business_id));

drop policy business_assets_select_members on storage.objects;
drop policy business_assets_insert_staff on storage.objects;
drop policy business_assets_update_staff on storage.objects;
drop policy business_assets_delete_staff on storage.objects;

create policy business_assets_select_members on storage.objects
  for select to authenticated
  using (
    bucket_id = 'business-assets'
    and app.is_business_member(app.path_business_id(name))
  );

create policy business_assets_insert_staff on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'business-assets'
    and app.has_business_role(app.path_business_id(name), array['owner', 'admin'])
  );

create policy business_assets_update_staff on storage.objects
  for update to authenticated
  using (
    bucket_id = 'business-assets'
    and app.has_business_role(app.path_business_id(name), array['owner', 'admin'])
  )
  with check (
    bucket_id = 'business-assets'
    and app.has_business_role(app.path_business_id(name), array['owner', 'admin'])
  );

create policy business_assets_delete_staff on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'business-assets'
    and app.has_business_role(app.path_business_id(name), array['owner', 'admin'])
  );

-- ------------------------------------------------------------------
-- Retire the old public entry points and the trigger-only grants.
-- ------------------------------------------------------------------
drop function public.is_business_member(uuid);
drop function public.has_business_role(uuid, text[]);
drop function public.business_role(uuid);
drop function public.path_business_id(text);

revoke all on function public.enforce_location_limit() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.lock_business_category() from public, anon, authenticated;
