-- Settings may move the business type INSIDE the locked category. The
-- category columns stay immutable (trigger), plan/status/limits/verification
-- stay ungranted, and the category_matches_type CHECK still binds the type to
-- the locked category, so this only widens the owner's own profile edit.
grant update (business_type) on table public.businesses to authenticated;
