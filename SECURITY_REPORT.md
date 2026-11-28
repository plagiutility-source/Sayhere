# Security Report — Supabase backend

**Project:** Syehere (`plagiutility-source/Sayhere`, branch `adarsh`)
**Supabase project:** `fqohmyvhgolaacdczjhw` (dev project, approved by the owner before any write)
**Date:** 2026-11-28
**Scope:** the backend that replaces Firebase Auth + Turso. The Next.js UI is unchanged and still renders mock data.

---

## 1. What was built

| Layer | Implementation |
|---|---|
| Auth | Supabase Auth (email/password). `auth.users` → `public.profiles` mirror via an `AFTER INSERT` trigger. No role data in `user_metadata`. |
| Database | 7 Postgres tables: `profiles`, `businesses`, `memberships`, `review_pages`, `feedback`, `scan_events`, `page_events`. |
| Tenant isolation | Row Level Security on every table, default deny. Membership resolved in the database by a private helper, never from a client-supplied `business_id`. |
| Guest surface | Four `SECURITY DEFINER` RPCs that take a **slug**, never an id: `get_public_page`, `record_scan`, `submit_feedback`, `record_page_event`. Anon has no table grants at all. |
| Storage | One private bucket `business-assets` (5 MB, png/jpeg/webp), paths `{business_id}/…`, four policies keyed on the path prefix. |
| Realtime | `feedback` added to the `supabase_realtime` publication so the owner's feedback list can update live. |
| Frontend wiring | Auth screens, route protection (middleware), onboarding, Dashboard, Feedback and Analytics read Supabase. Settings/Locations/Customer page/Billing still read the mock layer. |

Deferred (no live UI on this branch): loyalty, table/room ordering, CRM, admin surface, subscriptions/payments, refunds, AI image jobs, Google OAuth token storage.

---

## 2. Trust boundaries

```
browser ──anon key──▶ PostgREST ──RLS──▶ tables (no anon grants)
   │                     └──────────▶ 4 guest RPCs (SECURITY DEFINER, slug-scoped)
   └─session cookie──▶ PostgREST ──RLS──▶ member rows only
server  ──service_role (never shipped)──▶ admin/maintenance only
```

* The client holds only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
* `SUPABASE_SERVICE_ROLE_KEY` is server-only and is **not** used by any current route.
* No secret is committed. `env.example.txt` lists names only.
* Authorization is read from `public.memberships` only. `profiles` is display data; request metadata is never consulted for access decisions.

---

## 3. RLS matrix

Default deny means: RLS enabled, no `anon` policy, and table privileges revoked from `anon` entirely.

| Table | RLS | anon SELECT | authenticated SELECT | Writes |
|---|---|---|---|---|
| `profiles` | ✅ | denied | own row only | own row, column-granted (`full_name`, `phone`, `avatar_url`, `locale`) |
| `businesses` | ✅ | denied | member | owner/admin, column-granted; no INSERT/DELETE policy |
| `memberships` | ✅ | denied | member | owner only, and **cannot grant or change `owner`** |
| `review_pages` | ✅ | denied | member | owner/admin; `slug` immutable |
| `feedback` | ✅ | denied | member | `owner_replied` only; inserts via RPC |
| `scan_events` | ✅ | denied | member | append-only via RPC |
| `page_events` | ✅ | denied | member | append-only via RPC |

Server-owned columns (`plan`, `status`, `scan_limit`, `scans_used`, `location_limit`, `verification_status`, `category_*`) are **not** in the authenticated UPDATE grant, so the API cannot change them even inside a permitted row.

---

## 4. Database-enforced business rules

| Rule | Enforcement |
|---|---|
| Category is chosen once and locked | `businesses_category_is_locked` trigger raises `category_locked` |
| Category/type combinations | `category_matches_type` CHECK constraint |
| Slug format, permanence | `CHECK (slug ~ '^[a-z0-9]{6}$')`, no UPDATE grant on `slug` |
| Location limit per plan | `review_pages_enforce_location_limit` trigger → `location_limit_reached` |
| Scan quota + monthly reset | `record_scan()`: lazy reset then `UPDATE … WHERE scans_used < scan_limit` (atomic), then insert |
| Scan/event dedupe | same `visitor_hash` on a page within 1 h (scans) / 30 s (events) is not counted twice |
| Feedback abuse | 5 submissions per visitor hash per 24 h; negative feedback requires a message; email format checked; message ≤ 2000 chars |
| Page config size | `pg_column_size(page_config) <= 102400` |
| Raw IPs never stored | only SHA-256 `visitor_hash`, capped at 128 chars |

---

## 5. Verification evidence

All checks were executed against the live dev project through the Supabase MCP server (`execute_sql`), impersonating a user exactly the way PostgREST does: `set role authenticated` + `request.jwt.claims = {"sub": "<uuid>", "role": "authenticated"}`.

| # | Test | Result |
|---|---|---|
| 1 | Auth trigger creates a profile | ✅ profile row `trigger.test@example.com`, `full_name` copied from metadata |
| 2 | Tenant A reads its data | ✅ 1 business, 1 page, 3 feedback, 3 scans, 1 membership — `business_name = Cafe Aroma` |
| 3 | Tenant B reads its data | ✅ 1 business, 1 page, 2 feedback, 2 scans — `Blue Lagoon Hotel` |
| 4 | A sees B's rows | ✅ none (RLS filtered) |
| 5 | A inserts a page into B | ✅ `42501 new row violates row-level security policy for table "review_pages"` |
| 6 | A updates B's rows | ✅ `0` rows affected |
| 7 | anon reads `businesses` | ✅ `42501 permission denied for table businesses` |
| 8 | A updates `businesses.plan` | ✅ `42501 permission denied` (column-level grant) |
| 9 | Owner inserts an `owner` membership | ✅ `42501 new row violates row-level security policy for table "memberships"` |
| 10 | Client inserts feedback directly | ✅ `42501 permission denied for table feedback` |
| 11 | Signed-in user changes the category | ✅ `23514 category_locked` |
| 12 | Free plan adds a second location | ✅ `23514 location_limit_reached` |
| 13 | `get_public_page('aroma1')` as anon | ✅ returns business + page JSON; `nosuch` → `null` |
| 14 | `record_scan` twice with one hash | ✅ `{deduped:false}` then `{deduped:true}`; unknown slug → `not_found` |
| 15 | `submit_feedback` validation | ✅ `message_required`, `invalid_email`, `invalid_sentiment`; valid positive returned an id |
| 16 | `record_page_event` validation | ✅ `invalid_event_type`; duplicate tap deduped |
| 17 | `create_business` onboarding | ✅ returns `{business_id, slug:"a9e362"}`; owner membership + first page created atomically |
| 18 | Storage upload under own prefix | ✅ allowed |
| 19 | Storage upload under another tenant's prefix | ✅ `42501 new row violates row-level security policy for table "objects"` |
| 20 | Bucket + policies + realtime | ✅ `public=false`, 5 MB limit, 4 storage policies, `feedback` in `supabase_realtime` |
| 21 | Real sign-in over the Auth API | ✅ `POST /auth/v1/token?grant_type=password` for both seed owners returns a session |
| 22 | PostgreSQL layer with that session (PostgREST) | ✅ A sees only `Cafe Aroma` and 3 feedback rows; B sees only `Blue Lagoon Hotel` |
| 23 | anon REST access | ✅ `42501 permission denied for table businesses` (no table grants) |
| 24 | Route protection | ✅ `/dashboard`, `/analytics`, `/onboarding` answer `307 → /login?next=…` without a session |

Tests 2–13 and 18–19 were re-run **after** the Phase 5 hardening migration; all results held.

**Catalog audit** — all 7 public tables: `relrowsecurity = true`, `anon` has no SELECT, `authenticated` has SELECT, 1–4 policies each.

**Function audit** — every `SECURITY DEFINER` function pins `search_path = ""` and fully qualifies its references.

---

## 6. Supabase advisors

`get_advisors(security)` after hardening reports:

| Lint | Count | Disposition |
|---|---|---|
| `anon_security_definer_function_executable` | 4 | **Accepted.** These *are* the public guest API. Each one takes only a slug, validates every input, and writes/reads a single tenant's row. |
| `authenticated_security_definer_function_executable` | 5 | **Accepted.** The same four plus `create_business()`, which creates a tenant and its owner membership atomically so a client never needs INSERT rights on `businesses`. |
| `auth_leaked_password_protection` | 1 | **Open (manual).** Enable in Supabase Dashboard → Authentication → Providers → Email → "Prevent use of leaked passwords". No MCP tool exposes this setting. |

`get_advisors(performance)` reports only INFO-level "unused index" notices, expected on a freshly seeded database.

Earlier advisor findings that were fixed: `public.is_business_member`, `has_business_role`, `business_role` (now in the non-exposed `app` schema) and `public.enforce_location_limit` (EXECUTE revoked; trigger privileges are checked at `CREATE TRIGGER` time).

---

## 7. Accepted risks and follow-ups

1. **Leaked-password protection is off** — one dashboard toggle, listed above.
2. **Service-role scripts** — none written. Account deletion, plan changes and payment webhooks will need one; keep it server-only.
3. **Google OAuth tokens** — deliberately not stored yet. When the Google connection ships, encrypt before insert (AES-256-GCM, `TOKEN_ENCRYPTION_KEY`) or use Supabase Vault. Plaintext columns were not created.
4. **Bot protection** — guest RPCs are rate-limited by `visitor_hash` only. Cloudflare Turnstile should be verified server-side before `submit_feedback` in production (`TURNSTILE_SECRET_KEY` already in the env template).
5. **Analytics retention** — `scan_events` / `page_events` grow forever. Add a 90-day purge job.
6. **Frontend integration** — auth, onboarding, Dashboard, Feedback and Analytics are wired. Settings, Locations, Customer page and Billing still read `lib/mock/*` and need the same treatment.

---

## 8. Reproducing the tests

Every check is plain SQL; run it in the Supabase SQL editor with the dev seed loaded:

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';
select (select count(*) from public.businesses) as businesses_visible,   -- 1
       (select count(*) from public.feedback) as feedback_visible,       -- 3
       app.business_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1') as my_role; -- owner
rollback;
```

Cross-tenant write (must fail with `42501`):

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';
insert into public.review_pages (business_id, slug)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'cros1a');
rollback;
```
