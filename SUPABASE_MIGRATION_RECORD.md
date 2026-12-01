# Supabase migration — working record

Dedicated, self-contained record for the "move the app off Turso/Firebase mocks onto Supabase"
effort on `plagiutility-source/Sayhere`. It is written so that **a fresh chat / another person
can resume without reading any prior conversation**: current state, every stage, the evidence,
the decisions, the gotchas and the next task all live here.

**Maintenance rule:** update this file at the end of every work session — mark stages
`DONE` / `IN PROGRESS` / `PENDING`, add new gotchas, append to the change log — then commit it
on the working branch. Nothing about the task state should live only in a chat.

Last updated: 2026-12-01 · Record version: 11 · Branch `adarsh` @ `48680de` (+ this revision)

---

## 0. Start here (first 10 minutes in a fresh chat)

1. Check out `plagiutility-source/Sayhere`, branch `adarsh`. It is the only branch carrying the
   Supabase work; `main` does not have it.
2. Read this file top to bottom, then §4 (stage log) and §8 (pending).
3. Look at the real state, not the prose:
   ```bash
   git log --oneline -12          # what landed
   git status                     # is anything uncommitted?
   ls supabase/migrations         # schema truth
   ```
4. Run it (§9 for the environment steps):
   ```bash
   npm ci
   npx tsc -b --noEmit
   PORT=3005 npm run dev
   ```
5. Pick the top item in §8, do it, update this file, commit.

**Do not** re-plan the migration or redo finished stages. The schema and the screen wiring
already exist; the remaining work is finishing (UI writes, loyalty, billing mutations) and
polish, plus the manual dashboard toggle.

---

## 1. Project facts

| Item | Value |
| --- | --- |
| Repo | `plagiutility-source/Sayhere` (Next.js 16.4.5 App Router, TypeScript, Tailwind) |
| Working branch | `adarsh` |
| Supabase dev project | `fqohmyvhgolaacdczjhw` — `https://fqohmyvhgolaacdczjhw.supabase.co` |
| Supabase access | MCP tools `apply_migration`, `execute_sql`, `get_project` (remote MCP server) |
| Auth model | Supabase Auth (email + password), `@supabase/ssr` cookie sessions |
| Dev seed logins | `owner.a@example.com` → business `Cafe Aroma` (`aroma1`); `owner.b@example.com` → (`blulag`); password `DevPass123!` |
| Dev port | `3005`, bound to `0.0.0.0` |
| Env keys (`.env.local`, gitignored) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_DEV_ORIGINS` |

Secrets: only the **anon** key is in the client. `service_role` must never appear in app code,
env files committed to git, or the browser.

---

## 2. Scope, decisions and non-negotiables

Decisions taken at the start and still in force:

1. **Tenant = `businesses`.** A location is a `review_pages` row (one QR/review page per
   location). There is no separate `locations` table; the UI's "location" maps to a review page.
2. **Only the 7 tables the shipped screens need were created.** Loyalty, ordering, CRM, admin and
   billing/subscription tables are deliberately deferred until their features are built. Building
   them now would be speculative schema.
3. **Screens keep their stage-1 prop shapes.** The existing components were designed against mock
   data modules (`lib/mock/*`) with `Mock*` types. Rather than rewrite 20+ components to match
   database row shapes, server loaders adapt rows into those shapes
   (`lib/supabase/screens.ts`). The frontend was **not** reshaped to fit the backend, and was not
   allowed to be.
4. **All writes go through the authenticated browser client**, so Postgres RLS is the single
   enforcement point. No server action uses `service_role` to bypass policy.
5. **Never authorize from `user_metadata`** (user-editable). Roles come from `memberships` and
   `app_metadata`, checked by `SECURITY DEFINER` helpers with pinned `search_path`.
6. **Default deny on every table**: RLS enabled, no permissive catch-all policies.
7. **Schema changes only via MCP `apply_migration`**, timestamped and clearly named, mirrored into
   `supabase/migrations/` in the same commit. Never edit the remote schema by hand.
8. **`page_config` is never trusted.** It is a JSON blob written by owners; `normalizePageConfig`
   (`lib/supabase/page-config.ts`) merges it over `emptyPageConfig()` and returns `null` for
   foreign shapes, so a malformed or seed-placeholder blob can't crash the public page.
9. **Business type may change only inside the locked category.** Category is trigger-immutable
   after onboarding (`lock_business_category`), but `business_type` is updatable within it
   (migration `20261128065356`).
10. **Account deletion stays support-only** until there is a deletion flow with data export; no
    half-built self-serve delete.
11. **Billing is read-only** until subscription/payment tables exist. No fake "upgrade" button
    that writes nowhere.

---

## 3. Architecture: where the seam is

```
app/(dashboard)/*/page.tsx        server components
        │  await requireTenant() / getTenantContext()      lib/supabase/tenant.ts
        ▼
lib/supabase/screens.ts           server loaders → adapt rows to existing Mock* shapes
        │  createServerClient(cookies)                     lib/supabase/server.ts
        ▼
Postgres + RLS                    memberships / app_metadata → policies on every table
        ▲
        │  createBrowserClient()                           lib/supabase/client.ts
lib/supabase/writes.ts            client-side mutations, typed WriteResult
```

Key files:

| File | Responsibility |
| --- | --- |
| `lib/supabase/client.ts` | browser client (`createBrowserClient`) |
| `lib/supabase/server.ts` | server client (`createServerClient`, cookie `getAll`/`setAll`) |
| `lib/supabase/auth.ts` | `signIn`, `signUp`, `signOut`, password reset via Supabase Auth |
| `lib/supabase/tenant.ts` | resolve the signed-in user's tenant/business, membership role |
| `lib/supabase/screens.ts` | loaders: `settingsFromTenant`, `getLocationsData`, `businessForScreen`, `getCustomerPageEditorData`, `getBillingData` |
| `lib/supabase/writes.ts` | `saveBusinessSettings`, `saveLocationReviewLink`, `createLocation`, `saveCustomerPage`, `saveBusinessSocialLinks` |
| `lib/supabase/page-config.ts` | `normalizePageConfig` guard for the JSON blob |
| `lib/supabase/database.types.ts` | generated table/RPC types |
| `proxy.ts` (formerly `middleware.ts`) | session refresh + `/dashboard/*` auth guard |
| `supabase/migrations/*.sql` | the applied schema, in order |

---

## 4. Stage log

Each stage is one commit on `adarsh`. Evidence column = what was actually checked, not claims.

### Stage 0 — Audit and scope `DONE` (no commit)
Read the existing app, catalogued every screen that read from `lib/mock/*`, and decided the
tenant/location model (§2). Outcome: 7 tables is enough for every shipped screen; everything else
is deferred.

### Stage 1 — Schema, RLS and security foundation `DONE`
Commits: `f6a5ee1` (4 files, +637) → `f66e108` (10 files, +1281/−12) → `d8b6580` (filename
alignment) → `1e55597` auth wiring (see Stage 2).

- Created `profiles` + auth triggers (`handle_new_user` creates the profile row on signup,
  `handle_user_email_change` keeps it in sync).
- Created `businesses`, `memberships`, `review_pages`, `feedback`, `scan_events`, `page_events`.
- Tenant-isolation helpers (`is_business_member`, `has_business_role`, `business_role`,
  `path_business_id`) as `SECURITY DEFINER` with pinned `search_path`; RLS on every table,
  default deny (~38 policy statements across the files).
- Guest-facing RPCs: `get_public_page`, `record_scan`, `record_page_event`, `submit_feedback`,
  `active_page` — so an anonymous visitor can record a scan / leave feedback without table grants.
- Storage policies for the dish-photo bucket; dev seed tenants.
- `SECURITY_REPORT.md` written (trust boundaries, RLS matrix, business rules, verification
  evidence, accepted risks) — read it before touching policies.

**Evidence:** migrations applied to `fqohmyvhgolaacdczjhw` via MCP; signed-out requests to
protected tables denied; `owner.b` cannot read `owner.a` rows; advisor findings triaged in
`SECURITY_REPORT.md` §6.

**Gotcha:** applied migration versions are the source of truth — filenames were re-aligned in
`d8b6580` after the first mismatch. If you add a migration, take the version Postgres returns.

### Stage 2 — Auth, onboarding, owner dashboard `DONE` — `1e55597` (25 files, +715/−171)
- `app/(auth)/login|signup|verify-email|forgot-password` wired to `lib/supabase/auth.ts`.
- Route protection in `proxy.ts`/middleware; signed-out `/dashboard` → `/login?next=…`.
- Onboarding writes through `create_business` RPC (atomic business + membership + first
  review page), category lock enforced in the database.
- Dashboard, Feedback and Analytics on real data (scan counts, feedback rows, page events).

**Evidence:** `npx tsc -b --noEmit` exit 0; real sign-in in the preview reached `/dashboard` with
live data (Cafe Aroma, 3 scans, 1 feedback, Free plan, 1 location); second-account isolation
checked.

### Stage 3 — Settings and Locations `DONE` — `bb93ebe` (8 files, +564/−249)
- Settings: business profile, category-locked business type, social links, review-link settings.
- Locations: list + per-location QR/review link + "add a location" honouring the plan's location
  limit (enforced in DB by `enforce_location_limit`).
- New loader `settingsFromTenant` / `getLocationsData` / `businessForScreen`.

**Evidence:** typecheck + build clean; both screens render real rows for both seed tenants.

### Stage 4 — Customer page editor, public page, Billing `DONE` — `6317eb2` (11 files, +470/−811)
- `/dashboard/customer-page`: editor reads `getCustomerPageEditorData`, saves through
  `saveCustomerPage` (validated `page_config`).
- Public `/r/[slug]`: reads via `get_public_page` RPC (anon-safe payload: business name, branding,
  links, menu photos, review targets), records a scan via `record_scan`.
- Billing: read-only plan/usage screen from `getBillingData`; mock billing imports and the
  plan-cap rows removed.

**Evidence:** typecheck + build clean; `/r/aroma1` returns 200 and the payload is the RPC's,
not a mock.

### Stage 5 — Scan-cycle bug `DONE` — `a9f6c0d` (2 files)
Per-location scan counts were computed from the wrong window. Fix: cycle start =
`scan_reset_at − 30 days` (`lib/supabase/screens.ts`) + dev-only seed correction
`supabase/migrations/20261128081805_align_seed_scan_cycle_window.sql`.
**Evidence:** renders 3/3 and 2/2 for the two seed locations.

### Stage 6 — Merge with remote work `DONE` — `d2cff0c` (21 files)
Remote `adarsh` had diverged at `d22703f` ("Let owners add their own dish photos and drop the
menu-item plan caps"; merge-base `3bbc1f7`). Merged rather than rebased, because the Supabase
branch was already pushed. One conflict in `components/dashboard/billing-content.tsx`: kept the
Supabase `BillingPageData` version, dropped the mock billing imports, `aiImageAllowanceLabel` and
the menu-item / AI-photo limit rows.
**Evidence:** `npx tsc -b --noEmit` exit 0, `npm run build` exit 0 (24 routes), push
`d22703f..d2cff0c`, remote == local.

### Stage 7 — Record-keeping `DONE` — `623f7b2`
`SUPABASE_STATUS.md` created (superseded by this file), committed and pushed.

### Stage 8 — Client writes exercised end to end `DONE` (no schema change)
Signed in through the browser at the preview origin and clicked the real forms. Every write was
confirmed by reading the row back with `execute_sql`, not by trusting the UI:

| Write | How it was exercised | Result |
| --- | --- | --- |
| `saveBusinessSettings` | Settings → Tagline edited → **Save changes** | `PATCH /rest/v1/businesses?id=eq.…` → 204; `tagline` + `updated_at` changed in Postgres; page re-rendered |
| `saveLocationReviewLink` | Locations → Google review link edited → **Regenerate** | link updated in place, `slug` stayed `aroma1` (QR is safe) |
| `saveCustomerPage` | Customer page → Wi-Fi activated + SSID `Aroma-Guest`, thank-you text → **Save changes** | `page_config_version` 1 → 2, real `PageConfig` JSON written; `/r/aroma1` then showed the new tagline and the Wi-Fi button |
| `saveBusinessSocialLinks` | Customer page → Instagram activated + URL → **Save changes** | `businesses.social_links = {"instagram":{"on":true,"url":"https://instagram.com/cafearoma"}}` |
| `createLocation` | **Cannot be reached from the UI** — every plan in `lib/mock/plans.ts` allows exactly 1 location, so the button is permanently disabled. Verified the DB path instead: an `authenticated` insert as `owner.a` succeeded when the limit allowed it, was rejected with `42501` (RLS) for another tenant's business, and with `23514 location_limit_reached` at the limit. |

Seed data touched by the test was restored (`tagline`, `google_review_url`); the real
`PageConfig` and `social_links` written by the test were kept deliberately.

### Stage 9 — Findings from the read-through `DONE` (§8.7–§8.9)
- Add-location is unreachable with the current plan catalogue (all plans: 1 location). Fixed in the
  UI: the limit now comes from `businesses.location_limit` (the value the trigger enforces), so the
  control enables itself as soon as a tenant's limit is raised. The plan-catalogue decision is still
  open (§8.7).
- Two stale stage-1 strings shipped: `locations-content.tsx` hardcoded "Your plan includes 1
  location", and Settings said "Nothing is uploaded in this demo" next to the logo uploader. Both
  corrected; the dashboard header's copy was fixed the same way (§8.8).
- Google sign-in was wired in code but the provider is disabled in the project (`400 … provider is
  not enabled`), so the button was a dead end. The button and its "or" divider now render only when
  `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=true` (§8.9).
- `README.md` still described the mock-only frontend; it has been corrected and now points at this
  record for status and launch blockers.

---

## 5. Schema reference

**Tables (7):** `profiles`, `businesses`, `memberships`, `review_pages`, `feedback`,
`scan_events`, `page_events`.

**Migrations (in `supabase/migrations/`, in applied order):**

| Version | Purpose |
| --- | --- |
| `20261128060704_create_profiles_table_and_auth_triggers.sql` | `profiles`, `handle_new_user`, `handle_user_email_change` |
| `20261128060909_create_core_tenant_tables.sql` | businesses / memberships / review_pages / feedback / scan_events / page_events |
| `20261128060926_add_tenant_isolation_helpers_and_rls.sql` | helpers + RLS |
| `20261128061320_add_backend_rpcs_storage_and_realtime.sql` | guest RPCs, storage policies |
| `20261128061535_harden_helper_functions.sql` | pinned `search_path`, tightened policies |
| `20261128065356_grant_business_type_update.sql` | `business_type` updatable inside locked category |
| `20261128065842_extend_public_page_payload.sql` | extra fields for `/r/[slug]` |
| `20261128070000_relax_category_confirmation_text.sql` | confirmation text validation loosened |
| `20261128081805_align_seed_scan_cycle_window.sql` | dev seed scan window correction |

The dev seed (`20261128060943_seed_development_tenants.sql`) is no longer in
`supabase/migrations/`; it lives in `supabase/dev-seed/` with a README. A production replay of the
migrations folder therefore cannot create the demo logins.

**RPCs:** `create_business`, `get_public_page`, `record_scan`, `record_page_event`,
`submit_feedback`, `active_page`, `business_role`, `has_business_role`, `is_business_member`,
`lock_business_category`, `path_business_id`, `enforce_location_limit`.

---

## 6. Screen-by-screen status

| Route | Data source | Status |
| --- | --- | --- |
| `/` (marketing home) | static content | unchanged, not part of migration |
| `/pricing`, legal pages (`/terms`, `/privacy`, `/refund-policy`, `/cancellation-policy`, `/payment-policy`, `/about`, `/contact`) | static content | unchanged |
| `/login`, `/signup`, `/verify-email`, `/forgot-password` | Supabase Auth | **live** |
| `/onboarding` | `create_business` RPC | **live** |
| `/dashboard` | real: businesses, review_pages, scan_events, feedback | **live** (still imports `lib/mock/demo` only for the `?demo=` scenario switch — not data) |
| `/dashboard/feedback` | `feedback` | **live** |
| `/dashboard/analytics` | `scan_events`, `page_events` | **live** |
| `/dashboard/settings` | `businesses` | **live**, save verified (Stage 8) |
| `/dashboard/locations` | `review_pages` | **live**, regenerate verified; add-location follows the server-owned `location_limit` (§8.7) |
| `/dashboard/customer-page` | `review_pages.page_config` + `businesses.social_links` | **live**, save verified (Stage 8) |
| `/dashboard/billing` | `businesses` plan + usage counts | **read-only** — no subscription/payment tables |
| `/dashboard/loyalty` | `LoyaltyComingSoon` on mocks | **intentionally not wired** — no loyalty tables |
| `/r/[slug]` | `get_public_page` + `record_scan` | **live** |

`lib/mock/*` modules still exist and are still imported by the loyalty screen and the demo
scenario helper. Do not delete them until loyalty is wired.

---

## 7. Verification evidence (what was actually run)

- `npx tsc -b --noEmit` → exit 0 (Stages 2–6).
- `npm run build` → exit 0, 24 routes (Stage 6).
- RLS checks via MCP `execute_sql`: signed-out reads denied; `owner.b` cannot see `owner.a` data;
  role checks read `memberships`, not `user_metadata`.
- Real sign-in in the preview: `owner.a@example.com` → `/dashboard` with live data, session
  cookie `sb-fqohmyvhgolaacdczjhw-auth-token` set.
- `/r/aroma1` → 200 with the RPC payload.
- Dev server: `/` 200, `/login` 200, `/dashboard` 307 when signed out, dev chunks 200 with no
  "Blocked cross-origin" warnings.
- Client writes clicked through the browser UI and read back with SQL (Stage 8, table above).
- Cross-tenant write isolation: `authenticated` insert into another tenant's `review_pages` →
  `42501 new row violates row-level security policy`.
- Location-limit trigger: own-tenant insert past the plan limit → `23514 location_limit_reached`.
- Google provider: `GET /auth/v1/authorize?provider=google` → `400 … provider is not enabled`.
- `/` renders the saved tagline and the Wi-Fi button after the editor save (public RPC path).
- Stage 9 fixes (v5): `npx tsc -b --noEmit` → exit 0 and `npm run build` → exit 0 (24 routes)
  after the copy/limit/Google changes. The changed screens were **not** re-opened in a browser, so
  the new copy is checked by inspection only.
- Dev seed move: `ls supabase/migrations` → 9 files, no seed; `ls supabase/dev-seed` → the seed +
  README. The dev project already had the migration applied, so its data is unchanged.
- **Not** verified: loyalty; billing mutations; `auth_leaked_password_protection`;
  `createLocation` through the UI (limit still 1, see §8.7).

---

## 8. Pending work, in order

Feature backlog below; the launch checklist is §10.2 (production blockers).

**8.1 Client-side writes** — `DONE` in Stage 8, except `createLocation`, which is unreachable
from the UI (§8.7). Re-run the table in Stage 8 after any change to `lib/supabase/writes.ts`.

**8.2 Loyalty** — build the loyalty schema (see `LOYALTY_FEATURE.md`), then replace
`LoyaltyComingSoon` with the real screen. Keep the same loader/writes seam.

**8.3 Billing mutations** — subscription/payment/invoice tables (see `cashfree-approval.md`),
then upgrade/cancel writes; billing stays read-only until then.

**8.4 Manual dashboard toggle** — enable `auth_leaked_password_protection` in Supabase
dashboard → Authentication → Providers (cannot be done via SQL; needs the project owner).

**8.5 Dev seed `page_config`** — `DONE` for the live dev row: it now holds a real `PageConfig`
(version 3, written through the editor). The seed *migration* still inserts the placeholder shape;
new environments will start from the placeholder and the normalizer handles it, or replay this fix
by editing the page once. Editing an already-applied migration is not allowed, so leave the file
alone.

**8.7 Add-location reachability** — `FIXED` in the UI. `getLocationsData` now returns the
server-owned `businesses.location_limit` as `LocationsData.locationLimit`, and
`locations-content.tsx` derives `atLimit` and its copy from that instead of `plans[…].locations`;
the dashboard header does the same from the plan status. When a tenant's limit is raised in the
database (manual/enterprise), the control enables itself and `createLocation` becomes reachable with
no code change. **Still a product decision:** whether Starter should ship with more than one
location. Until it does, both plans are `locations: 1` and the button is disabled for the seed
tenants — which now matches the trigger instead of contradicting it.

**8.8 Stale stage-1 copy** — `DONE`. `locations-content.tsx` builds "Your plan includes N
location(s)" from the limit; `dashboard-content.tsx` no longer hardcodes the sentence; Settings now
says the logo "is saved with your business profile", which is literally true because
`saveBusinessSettings` persists the downscaled data URL to `businesses.logo_url`.

**8.9 Google sign-in** — `FIXED` for the dead end. `components/google-button.tsx` exports
`googleOAuthEnabled = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED === "true"`; `/login` and
`/signup` render the button and the "or" divider only when it is true. With the flag unset (the
current state) both pages offer email/password only. To turn Google on: configure the provider in
the Supabase dashboard (Google client id/secret, redirect
`https://<project>.supabase.co/auth/v1/callback`, app origin in the allowlist), then set
`NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=true` and redeploy. The flag is documented in `env.example.txt`.

**8.6 Optional hardening** — add integration tests for the RPCs (`record_scan`,
`submit_feedback`, `create_business`) since those are the anon-facing write paths.

**8.10 Password-breach check (Free-plan substitute for the Pro toggle)** — `DONE`.
`lib/supabase/password-check.ts` hashes the password locally (Web Crypto SHA-1) and asks
HaveIBeenPwned for the five-character hash prefix only, with `Add-Padding: true` so response size
leaks nothing; entries at index 0 are decoys and are ignored by requiring a count above zero. The
signup form blocks a known-breached password with `PASSWORD_BREACHED_MESSAGE`. Fails open after a
4 s timeout. `npx tsc -b --noEmit` exit 0; the range lookup was exercised from Node against the
live API (`password` and `123456` → breached, a random 26-character password → safe).

**8.11 Password-reset entry point** — `DONE` (v9). `requestPasswordReset` now sends the email to
`<origin>/auth/callback?next=/reset-password`, so the existing callback exchanges the one-time
PKCE code for a recovery session and lands on `app/(auth)/reset-password/page.tsx`. That page
confirms the session with `auth.getUser()` before showing anything: no session means the link
expired, was already used, or was opened in another browser, and it offers a fresh link instead
of a form that cannot work. The form asks for the new password twice (8+ characters, matched),
runs the same `checkPasswordBreached` HIBP check as signup and Settings, calls
`auth.updateUser({ password })`, revokes other sessions (`signOut({ scope: "others" })`) and
routes to `/dashboard`. Unlike Settings, it does not ask for the current password — the recovery
session is the proof of ownership, and a user who forgot the password cannot supply it.
Evidence: `npx tsc -b --noEmit` exits 0; `npm run build` exits 0 and lists `○ /reset-password`.
Not exercised end to end: no real inbox in the sandbox, so the emailed link click itself was not
observed. Remaining limitation: the reset email still uses Supabase's default sender until custom
SMTP is configured (§10.2 item 4).

---

## 9. Environment, run and preview

```bash
npm ci                                  # lockfile is authoritative; deps are NOT restored with the workspace
PORT=3005 npm run dev                   # 0.0.0.0:3005
npx tsc -b --noEmit                     # typecheck
npm run build                           # production build (not for Workers; this app is not deployed)
```

`.env.local` (gitignored, dev only):

```
NEXT_PUBLIC_SUPABASE_URL=…
NEXT_PUBLIC_SUPABASE_ANON_KEY=…
NEXT_DEV_ORIGINS=*.freebuff.site,*.agent37.app
```

Gotchas, in the order you will hit them:

1. **Idle checkpoint drops `node_modules`, `.next` and running processes.** Tracked files and
   `.env.local` survive. Reinstall with `npm ci`, restart the dev server.
2. **Next 16 blocks cross-origin dev resources** unless the preview host is in
   `allowedDevOrigins`. Symptom: page renders but never hydrates, and a login click turns into
   `GET /login?email=…&password=…` (credentials in the URL). Fix: add the host wildcard to
   `NEXT_DEV_ORIGINS` in `.env.local` and restart; `next.config.ts` reads it. Never commit a
   preview hostname.
3. **Preview hostnames change** between sessions (`*.freebuff.site` and `*.agent37.app` are both
   covered by the wildcard). The panel iframe needs its own ticket cookie; if it shows "This
   preview is private", reload the panel — the agent cannot mint that cookie.
4. **Supabase session cookie is `SameSite=Lax`** (library default, not overridden), so a session
   inside a cross-site iframe can be dropped by Safari/Firefox. Verify sign-in on a real origin.
5. **Next 16 warns that `middleware` is deprecated in favour of `proxy`.** The app's `proxy.ts`
   is what runs; the warning is harmless.
6. **Never `pkill -f`** — stop the dev server by the PID from `ss -ltnp | grep :3005`.
7. **`PROGRESS.md` and `MERGE_PROGRESS.md` predate this work** (last touched `1570a90` and
   `8e86805`). They describe the earlier Turso/Firebase-era app. This file is the source of truth
   for the Supabase migration.
8. **`NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED`** (optional, defaults off): only `true` shows the Google
   button. Leave it unset until the Supabase project has a Google provider, otherwise the button is
   a dead end (`provider is not enabled`).

---

## 10. Production readiness (checked 2026-11-30)

**Verdict: ready to demo/QA against the dev project; NOT ready for a production launch.**
Checks run on 2026-11-30: `npx tsc -b --noEmit` → exit 0; `npm run build` → exit 0 (24 routes);
Supabase security + performance advisors; RLS coverage query on the dev project. The typecheck and
build were repeated on 2026-12-01 after the security-header work, together with the header and
dependency rows below.

### 10.1 Green (verified, not assumed)

| Check | Result |
| --- | --- |
| Typecheck | `npx tsc -b --noEmit` exit 0 |
| Production build | `npm run build` exit 0, 24 routes (static + dynamic + proxy) |
| Security headers | 2026-12-01, production build served by `next start` + `curl -I`: `/` 200 and `/login` 200 carry `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` and, in production, `X-Frame-Options: DENY` + `Strict-Transport-Security`; no `X-Powered-By`. `/r/[slug]` and `/dashboard` answered 500 in this workspace because it has no `.env.local` (no Supabase env), not because of a header; the 307 checks above still stand on the dev keys |
| Dependencies | 2026-12-01 `npm audit --omit=dev --audit-level=high` exit 0 — `found 0 vulnerabilities` |
| Guest feedback write path | 2026-12-01, production build served by `next start` + `curl -X POST /api/feedback`: with no Supabase env in this workspace → `503 {"ok":false,"code":"generic"}`; honeypot filled → `200 {"ok":true}` storing nothing; blank message → `400`; 6th POST from one IP within an hour → `429` (the 5/hour limit is enforced). The row is written by the `submit_feedback` guest RPC (anon-executable, `security definer`, validates slug/sentiment/length/email and applies its own 5-per-24 h per `visitor_hash`). Not exercised against Postgres: this workspace has no `.env.local` |
| AI review text | 2026-12-01, `POST /api/review-text` with no AI keys → `200 {"text":"Lovely spot…","usedFallback":true,"source":"template"}` (the §8 template, so the customer never sees an error); malformed slug → `400 {"error":"invalid_slug"}`. The Groq → Gemini path itself is unexercised: no `GROQ_API_KEY`/`GOOGLE_API_KEY` here |
| RLS coverage | all 7 public tables have `relrowsecurity = true` and ≥1 SELECT policy each (`businesses` 2, `feedback` 2, `memberships` 4, `page_events` 1, `profiles` 2, `review_pages` 4, `scan_events` 1) |
| Abuse limits in DB | `record_scan` 1/visitor/hour, `submit_feedback` 1/visitor/24h, `record_page_event` 1/30s — keyed on `visitor_hash`, no IP stored |
| Plan limits | `location_limit` enforced by trigger, not by the UI |
| Secrets | only the anon key is client-side; no `service_role` anywhere in the repo |
| Client writes (UI) | settings, review link, customer page and social links all saved through the browser and read back from Postgres (Stage 8). `createLocation` unreachable by plan design (§8.7) |
| Docs | `README.md` corrected (it still described the mock-only frontend) and now links this record |

### 10.2 Blockers that must be closed before production

1. **Production backend is the existing "Adarsh" project — accepted, with conditions.** Owner
   decision 2026-11-30: launch on `fqohmyvhgolaacdczjhw` ("Adarsh", `ap-northeast-1`, Postgres 17,
   Free plan) as the production backend instead of opening a second project, and revisit a separate
   production project when there is funding. Consequences that stay open until then:
   - the two demo accounts from `supabase/dev-seed/` still exist in it with the password published
     in this repository, so any reader can sign in to Cafe Aroma / Blue Lagoon Hotel. Remove those
     tenants and `auth.users` rows (or rotate the passwords) before announcing the URL
     ([dev-seed README](supabase/dev-seed/README.md)). Verified 2026-11-30 on `fqohmyvhgolaacdczjhw`:
     `auth.users` = 2 (`owner.a@example.com`, `owner.b@example.com`), `businesses` = 2 (Cafe
     Aroma, Blue Lagoon Hotel), `memberships` = 2, `feedback` = 5, public tables `businesses,
     feedback, memberships, page_events, profiles, review_pages, scan_events`. That seed is the
     entire dataset, so there is no real customer data to migrate or preserve;
   - Free plan has no automatic backups: take a manual `pg_dump` before any risky change;
   - Free projects pause after 7 days without traffic and need a manual restore from the dashboard;
   - the region is `ap-northeast-1` while the customers are in India — accepted latency.
2. **Dev seed is out of the production chain.** `20261128060943_seed_development_tenants.sql` was
   moved from `supabase/migrations/` to `supabase/dev-seed/` (with its own README), so replaying the
   migrations folder into production no longer creates `owner.a@` / `owner.b@` / `DevPass123!`.
   When standing up production, confirm the fresh project has no rows in `auth.users` or
   `businesses` after the replay. The dev project already had the seed applied; its data is intact.
3. **Leaked-password protection is Pro-only.** The GoTrue toggle refuses the Free plan
   ("Configuring leaked password protection via HaveIBeenPwned.org is available on Pro Plans and
   up"). Compensating control shipped: `lib/supabase/password-check.ts` calls the HaveIBeenPwned
   range API with k-anonymity (only five SHA-1 characters leave the browser, `Add-Padding` on) from
   the signup form, and a breached password is rejected. It **fails open** on network failure, and
   it only guards the signup form — Supabase would still accept a breached password set another
   way. Upgrade to Pro and enable the toggle for the authoritative control.
4. **Auth email and site URLs are unconfigured.** Signup verification and password reset use
   Supabase's default SMTP, which is rate-limited and not intended for production traffic;
   production needs a custom SMTP provider + sender domain. The project also needs the Site URL and
   redirect allowlist entries for `/auth/callback` (used by Google sign-in *and* password reset),
   `/verify-email`, `/forgot-password` and `/reset-password`.
5. **Host decided and configured; the Netlify site itself is not created.** Netlify Free is the
   production host, because Netlify allows commercial use on Free while Vercel Hobby restricts
   projects to non-commercial personal use. `netlify.toml` (added in v8) sets the build command
   (`npm run build`), the publish directory (`.next`) and Node 22; the Next.js runtime
   (`@netlify/plugin-nextjs`, OpenNext based) is installed by Netlify itself and deliberately not
   pinned, and Netlify has announced Next.js 16 deploy support. Evidence: `npm run build` exits 0
   both with `.env.local` present and with it moved away, so an empty-env deploy builds; the same
   build served by `next start` on the "Adarsh" keys answered `/login` 200, `/pricing` 200,
   `/r/aroma1` 200 and `/dashboard` 307 (redirect to `/login`). Owner-side
   remainder: create the site from this repository, set the production branch to `adarsh`, and set
   `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the values of the "Adarsh" project
   (`https://fqohmyvhgolaacdczjhw.supabase.co` and its anon key) in the site's environment
   variables. Then set that site URL as the Supabase project's Site URL with
   `/auth/callback`, `/verify-email` and `/forgot-password` in the redirect allowlist. `wrangler` and `@opennextjs/cloudflare` stay in `devDependencies` as the later
   Cloudflare path; no wrangler config or deploy script is committed for it.
6. **Google sign-in is hidden but not available** (§8.9). The buttons render only with
   `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=true`, so there is no dead end, but because the provider is not
   configured, Google sign-in is not offered yet. Configure the provider before enabling the flag.
7. **Docs** — `DONE`. `README.md` was corrected in Stage 9 and again in the v6 pass: routes now
   match the app, the env block lists only the anon key plus the Google flag (no `service_role`),
   the migration table records the seed move, and the launch-blocker paragraph matches §10.2.
   `env.example.txt` is the env template. Only the `?demo=` gating decision remains (§10.3).
8. **Billing and loyalty are incomplete by design.** No payment gateway is live:
   `lib/billing/cashfree.ts` and `lib/billing/paddle.ts` exist but no route, webhook or server
   action uses them, and there are no subscription/payment tables. Loyalty is coming-soon.
9. **No observability.** No error tracking, structured logging, uptime check or alerting.
10. **Backups / PITR and abuse alerting** on the production project are unconfirmed.

### 10.3 Accepted or non-blocking (knowingly shipped)

- **Advisor warnings for `SECURITY DEFINER` RPCs** (4 anon, 5 authenticated) are intentional:
  they are the public guest-write API and the onboarding entry point. Re-review the grant list
  whenever a function changes.
- **5 unused indexes** (advisor, `INFO`): dev data is tiny; re-check after real traffic instead of
  deleting them now.
- **`lib/mock/*` and the `?demo=` switch still ship.** Decide before launch whether to gate the
  demo scenarios behind `NODE_ENV !== "production"`.
- **`SameSite=Lax` session cookie** inside a cross-site preview iframe: preview-only concern,
  not an app defect.
- **Rate limiting is in-process unless Upstash is configured.** `lib/rate-limit.ts` uses Upstash
  REST when `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` are set and an in-memory fixed
  window otherwise (per serverless instance, reset on deploy). Set Upstash before launch to get
  the shared limits in `security-and-reliability.md` §3.
- **Turnstile and Resend are opt-in by environment.** With no `TURNSTILE_SECRET_KEY` the bot
  check is skipped and the widget renders nothing; with no `RESEND_API_KEY` + `SUPPORT_EMAIL` no
  email is sent (the feedback row still saves and still appears live in the dashboard). Both turn
  on from env alone — no code change.
- **Cashfree/Paddle webhooks are still not built** (§10.2 item 8): there are no
  subscription/payment tables, so an endpoint would have nothing to write.

## 11. Change log of this record

| Date | Change |
| --- | --- |
| 2026-12-01 | v11: the customer flow writes for real. New `POST /api/feedback` (guest `submit_feedback` RPC, honeypot, Turnstile when configured, 5/hour/IP/page, optional Resend notification fired with `after()`), new `POST /api/review-text` (Groq primary → Gemini fallback over their plain REST APIs, no SDK dependency, pre-written template on every failure, 10/hour/IP + 200/day/page), and the supporting `lib/rate-limit.ts`, `lib/turnstile.ts`, `lib/visitor-hash.ts`, `lib/supabase/guest.ts`, `lib/email/notify.ts`, `components/customer-page/turnstile-widget.tsx`. The review and feedback screens now call the routes and fall back to the §8 templates; the thumb a customer tapped now sets the feedback `sentiment`; `env.example.txt` gained `RESEND_FROM`; §10.1 gained the route evidence and §10.3 the opt-in/limiter notes. |
| 2026-12-01 | v10: security headers shipped (`security-and-reliability.md` §5) — `next.config.ts` now has `headers()` setting an enforced CSP (Supabase https/wss and Turnstile allow-listed, `object-src`/`frame-ancestors` locked, no `unsafe-eval` in production), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; `X-Frame-Options: DENY` and HSTS in production only so local preview iframes still work. `productionBrowserSourceMaps` pinned off, `lib/supabase/server.ts` comment corrected (the session cookie is deliberately not httpOnly), §10.1 gained the `curl -I` and `npm audit` evidence. |
| 2026-11-30 | v9: password reset completed end to end — the reset email now routes through `/auth/callback?next=/reset-password`, new `app/(auth)/reset-password/page.tsx` (recovery-session check, matched password fields, HIBP check, other sessions revoked, `/dashboard`); §8.11 marked DONE, §10.2 item 4 and README URL-allowlist steps updated. |
| 2026-11-30 | v1: `SUPABASE_STATUS.md` — done/pending summary (commit `623f7b2`). |
| 2026-11-30 | v2: replaced by this record — full stage log, decisions, schema, screen matrix, evidence, ordered backlog, environment gotchas. |
| 2026-11-30 | v3: §10 production readiness with today's verified checks (typecheck, build, RLS coverage, advisors) and the 10 launch blockers. |
| 2026-11-30 | v4: Stage 8 — every client write exercised in the browser and confirmed in Postgres; Stage 9 findings (add-location unreachable, stale copy, Google provider disabled); README corrected. |
| 2026-11-30 | v8: Netlify Free chosen as the production host and configured — `netlify.toml` (build, `.next`, Node 22), README "Deploy (Netlify)", `env.example.txt` host references, §10.2 item 5 rewritten. No app code changed. |
| 2026-11-30 | v7: Free-plan leaked-password substitute shipped (`lib/supabase/password-check.ts`, wired into signup) and §10.2 item 3 rewritten; §8.11 records the incomplete reset flow. |
| 2026-11-30 | v6: production-docs blocker closed — `README.md` routes/env/migration table/blockers corrected and §10.2 item 7 marked DONE. |
| 2026-11-30 | v5: Stage 9 closed — location limits and copy follow `businesses.location_limit`; Settings logo copy corrected; Google button gated behind `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED`; dev seed moved to `supabase/dev-seed/` so a production replay cannot create demo logins. |
