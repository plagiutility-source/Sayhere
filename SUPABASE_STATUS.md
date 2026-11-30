# Supabase wiring status — branch `adarsh`

Living record for the "move the app off Turso/Firebase mocks onto Supabase" effort.
**Update this file at the end of every phase** (done / pending / new gotchas), then commit it,
so the state is readable from the repository instead of from chat history.

Last updated: 2026-11-30 (after restarting the dev preview).

---

## How to resume (read this first)

- **Repo / branch:** `plagiutility-source/Sayhere`, branch `adarsh`.
- **Supabase project (dev):** `fqohmyvhgolaacdczjhw` → `https://fqohmyvhgolaacdczjhw.supabase.co`.
- **Schema changes are only ever applied through the Supabase MCP `apply_migration`** with a
  timestamped, clearly named file, and the SQL mirrored into `supabase/migrations/`. Never
  edit the remote schema by hand.
- **Rules that must keep holding:** tenant isolation by RLS with default deny; `service_role`
  never reaches the client; authorization reads `memberships` / `app_metadata`, never
  `user_metadata`; the frontend is not reshaped just to suit the backend (screens keep their
  stage-1 prop shapes and server loaders adapt).
- **Dev seed logins** (development data only): `owner.a@example.com` (business `aroma1`) and
  `owner.b@example.com` (`blulag`); password `DevPass123!`.
- **Run locally:**
  ```bash
  npm ci
  PORT=3005 npm run dev      # dev server on 0.0.0.0:3005
  npx tsc -b --noEmit        # typecheck
  npm run build              # production build
  ```
- **Preview gotcha:** Next 16 blocks cross-origin `/_next` dev resources, which silently stops
  hydration (a login click then becomes a GET with credentials in the URL). `.env.local`
  (gitignored) must contain `NEXT_DEV_ORIGINS=*.freebuff.site,*.agent37.app`, and the dev
  server must be restarted after the preview hostname changes. `.env.local` also holds
  `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Idle checkpoint:** `node_modules`, `.next` and running processes are dropped between
  sessions; reinstall with `npm ci` and restart the dev server. Tracked files survive.

## Schema in use (7 tables)

`profiles`, `businesses`, `memberships`, `review_pages`, `feedback`, `scan_events`, `page_events`.

Migrations applied (all mirrored in `supabase/migrations/`):

| Version | Purpose |
| --- | --- |
| `20261128060704` | `profiles` + auth triggers (`handle_new_user`, email-change sync) |
| `20261128060909` | core tenant tables |
| `20261128060926` | tenant-isolation helpers + RLS (14 policies) |
| `20261128060943` | development seed tenants |
| `20261128061320` | backend RPCs, storage policies, realtime |
| `20261128061535` | harden helper functions (18 policies, `search_path` pinning) |
| `20261128065356` | allow `business_type` update inside the locked category |
| `20261128065842` | extend the public page payload |
| `20261128070000` | relax category confirmation text |
| `20261128081805` | align seed scan-cycle window (dev data only) |

RPCs: `create_business`, `get_public_page`, `record_scan`, `record_page_event`,
`submit_feedback`, `active_page`, `business_role`, `has_business_role`,
`is_business_member`, `lock_business_category`, `path_business_id`, `enforce_location_limit`.

## Done (committed and verified)

| Commit | Scope |
| --- | --- |
| `f6a5ee1` | profiles + tenant schema with RLS |
| `f66e108` | guest RPCs, storage policies, `SECURITY_REPORT.md` |
| `d8b6580` | migration filenames aligned with applied versions |
| `1e55597` | auth, onboarding and owner dashboard on real data |
| `bb93ebe` | Settings + Locations on real data (`settingsFromTenant`, `getLocationsData`) |
| `6317eb2` | customer-page editor, `/r/[slug]` via `get_public_page`, Billing (read-only) |
| `a9f6c0d` | per-location scan counts: cycle start = `scan_reset_at − 30 days` |
| `d2cff0c` | merge of remote dish-photo change (`d22703f`) into the Supabase work |

Wire-up files: `lib/supabase/{client,server,auth,tenant,screens,writes,page-config,database.types}.ts`.
Client writes (`saveBusinessSettings`, `saveLocationReviewLink`, `createLocation`,
`saveCustomerPage`, `saveBusinessSocialLinks`) go through the authenticated browser client, so
RLS is the enforcement point.

Verified at the time of the commit: `npx tsc -b --noEmit` exit 0, `npm run build` exit 0
(24 routes), real second-account data isolation and signed RLS checks against the dev project,
and a real sign-in in the preview landing on `/dashboard` with live data.

## Pending

1. **Client-side writes have not been exercised through the UI.** Save settings, add/regenerate
   a location, save the customer page and save social links are implemented and typechecked but
   never clicked end-to-end. Do this before calling those screens finished.
2. **`/loyalty` is intentionally still a coming-soon screen on mocks** — no loyalty tables exist.
   Wire it when the loyalty schema lands (`LOYALTY_FEATURE.md`).
3. **Billing is read-only** — no subscription / payment / invoice tables yet (`cashfree-approval.md`).
   Mutations land with that schema.
4. **Deferred schema:** loyalty, ordering, CRM, admin and billing tables are not created.
5. **`auth_leaked_password_protection`** must be enabled manually in the Supabase dashboard
   (project settings → Auth).
6. **Dev seed `review_pages.page_config` is a placeholder shape**, which is why
   `normalizePageConfig` in `lib/supabase/page-config.ts` merges over `emptyPageConfig()` and
   returns `null` for foreign shapes. Replace the seed with real `PageConfig` JSON when convenient.
7. **Iframe sign-in caveat:** the Supabase session cookie is `SameSite=Lax`, so a signed-in
   session inside a cross-site preview iframe can be dropped by Safari/Firefox. Not an app bug;
   verify real sign-in on the deployed origin.
8. **`PROGRESS.md` predates this phase** (last touched at `1570a90`) and does not describe the
   Supabase wiring. This file is the source of truth for it.

## Current runtime state

Dev server runs on `0.0.0.0:3005` with the Freebuff preview panel attached. `/` and `/login`
return 200, `/dashboard` returns 307 to auth when signed out, dev assets load without
"Blocked cross-origin" warnings.
