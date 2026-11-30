# Syehere

A review funnel and customer page for local businesses, with a loyalty card coming soon.

The app runs on **Supabase** (Auth + Postgres with row-level security). Sign-up, sign-in, email
verification, password reset, onboarding, the owner dashboard, feedback, analytics, settings,
locations, the customer-page editor, the public review page and billing all read and write real
data. Loyalty is still a coming-soon screen, and payments are not wired yet. Current stage-by-stage
status, pending work and launch blockers: [SUPABASE_MIGRATION_RECORD.md](SUPABASE_MIGRATION_RECORD.md).

Every business has one locked category — Restaurant & Café (`food`), Hotel (`hotel`) or Other
business (`general`) — chosen once at sign-up.

## Requirements

- Node.js 20 LTS (or newer)
- npm (the repo uses `package-lock.json`; do not switch package managers)
- A Supabase project, with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in a
gitignored `.env.local` (see `env.example.txt`). The anon key is public by design; RLS protects the data.

## Run it

```bash
npm ci
npm run dev
```

Open <http://localhost:3000>. The dashboard is at `/dashboard`; the sidebar links to Feedback,
Analytics, Locations, the customer page, Billing and Settings, plus **Loyalty** marked "Soon"
(coming after launch). Starter is the same product as Free with higher limits.

Production build:

```bash
npm run build
npm start
```

## Demo data

Dashboard data comes from Supabase now. The `?demo=` switch remains for the screens and states
that still render stage-1 mock data (loyalty, plus the skeleton/error/long-name layout
scenarios). Add `?demo=` to a dashboard URL:

| Scenario | What it shows |
|---|---|
| `normal` (default) | Café on Starter with 12 weeks of activity |
| `empty` | Brand-new business, zero scans and feedback |
| `loading` / `error` | Skeleton and failure states |
| `limit` | Scan limit reached; customer side paused |
| `free` / `starter` | The same café on each plan |
| `long-name` | Long business name and email overflow |
| `over-limit` | 65 menu items after a downgrade to Starter |
| `cancel-pending` / `cancel-finalized` / `past-due` | Billing lifecycle states |
| `page_custom_hidden` | Admin hid the custom page (editor banner) |

Loyalty and AI-photo credits each have their own `syehere.mock.*` keys. To reset, clear site data
for `localhost:3000` (or just that key) and reload.

A menu can be added two ways: upload the printed menu as a PDF or photo, which customers see
whole and unchanged, or type the items yourself in the menu builder. An uploaded PDF is drawn
into one clear image per page in the browser, so customers never get the PDF viewer's download
bar, and while a file is uploaded only its pages are shown (typed items stay hidden). The
uploaded pages stay in this browser (IndexedDB); no PDF or customer data leaves it.

The PDF renderer (`pdfjs-dist`) needs its worker at `public/pdf.worker.min.mjs`; re-copy it from
`node_modules/pdfjs-dist/build/` after upgrading that package.

A happy customer reviews on Google, and the page editor can add up to six more review sites
(Zomato, Swiggy, Yelp, OYO, Airbnb or any other https link) in **Review sites**. Those are
"open the site" links; only Google gets the one-tap review form.

## Routes

- `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password` — Supabase Auth
  (`/reset-password` is where the emailed reset link lands, via `/auth/callback`)
- `/onboarding` — creates the business, the owner membership and the first page in one transaction
- `/dashboard`, `/dashboard/feedback`, `/dashboard/analytics`, `/dashboard/locations`, `/dashboard/settings`
- `/dashboard/customer-page` — public-page editor (whole-menu upload; AI photos are still a mock)
- `/dashboard/billing` — plan and usage, read-only until subscription/payment tables exist
- `/dashboard/loyalty` — coming-soon panel; ships after loyalty tables exist
- `/r/[slug]` — public review/customer page (dev seed: `/r/aroma1`, `/r/blulag`)

## Checks

```bash
npm run typecheck
npm run build
npx tsx scripts/category-check.ts   # text match, proofs and the category lock
npx tsx scripts/loyalty-rules-check.ts
```

The scripts print `N passed` / `N checks passed` and exit non-zero on failure.
`schema.sql` is the retired Turso/SQLite target and nothing reads it; the live schema is
`supabase/migrations/`.

## Supabase backend

The backend is Supabase: Auth, Postgres and Storage. The migrations in
`supabase/migrations/` are the source of truth and are already applied to the dev project.

Wired to Supabase today: sign-up / sign-in / sign-out (including the Google button, once that
provider is enabled in the project), email verification, password-reset email, route protection
(`proxy.ts`), onboarding through `create_business()`, and the Dashboard, Feedback, Analytics,
Settings, Locations, Customer page, Billing (read-only) and public `/r/[slug]` screens. Loyalty
is intentionally still a coming-soon screen on mock data.

```bash
# env (see env.example.txt)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=false   # true only once the Google provider exists
```

| Migration | What it does |
|---|---|
| `20261128060704_create_profiles_table_and_auth_triggers` | `profiles` mirror, signup/email-change triggers, own-row RLS |
| `20261128060909_create_core_tenant_tables` | 6 tenant tables, constraints, category lock, location-limit trigger |
| `20261128060926_add_tenant_isolation_helpers_and_rls` | RLS policies + column grants for every table |
| `20261128060943_seed_development_tenants` | moved out of the chain to `supabase/dev-seed/` — a production replay must not create demo logins |
| `20261128061320_add_backend_rpcs_storage_and_realtime` | guest RPCs, `business-assets` bucket + policies, `feedback` realtime |
| `20261128061535_harden_helper_functions` | helpers moved to the private `app` schema, trigger grants revoked |
| `20261128065356_grant_business_type_update` | allow `business_type` to change inside the locked category |
| `20261128065842_extend_public_page_payload` | extra fields for the public review page |
| `20261128070000_relax_category_confirmation_text` | loosen category confirmation text validation |
| `20261128081805_align_seed_scan_cycle_window` | dev-only seed scan-window correction |

**Authorization model:** a user is authorized by a row in `public.memberships` (`owner`, `admin`,
`member`). RLS resolves it in the database; a client-supplied `business_id` is never trusted and
`user_metadata` is never read. Onboarding goes through `create_business()`, which creates the
tenant, the owner membership and the first location in one transaction.

**Guest traffic** uses four RPCs and no table access: `get_public_page(slug)`,
`record_scan(slug, source, hash)`, `submit_feedback(slug, sentiment, message, email, left, hash)`,
`record_page_event(slug, type, target, hash)`. Each returns `{ok, reason?}`.

**Dev seed login:** `owner.a@example.com` / `owner.b@example.com`, password `DevPass123!`
(Cafe Aroma and Blue Lagoon Hotel, slugs `aroma1` and `blulag`). Delete that migration's data
before any production project is created.

Security model, test evidence and accepted risks: [SECURITY_REPORT.md](SECURITY_REPORT.md).

## Deploy (Netlify)

Production host is **Netlify, Free plan**: Netlify permits commercial use on Free, while Vercel
Hobby restricts projects to non-commercial personal use. Deploys run from Git — connect the
repository in Netlify, set the production branch to `adarsh`, and every push to it builds.

1. Netlify → **Add new site → Import an existing project** → GitHub → `plagiutility-source/Sayhere`.
2. Leave the build command, publish directory and Node version empty or as detected —
   `netlify.toml` supplies all three.
3. **Site configuration → Build & deploy → Branches and deploy contexts**: production branch
   `adarsh`.
4. **Site configuration → Environment variables**: add `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase → Project Settings → API), scope *All* / *Production*,
   then trigger a deploy.
5. Supabase → **Authentication → URL Configuration**: set the Site URL to the Netlify URL and add
   `https://<site>.netlify.app/auth/callback`, `/verify-email`, `/forgot-password`, `/reset-password`
   to the redirect allowlist.

`netlify.toml` carries the build settings, so the site needs no manual build configuration:

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Publish directory | `.next` |
| Node | 22 |
| Next.js runtime | `@netlify/plugin-nextjs`, installed automatically (not pinned) |

Environment variables, in **Site configuration > Environment variables** for the production
scope. Only the two Supabase values are required for the app to do anything; the rest are
optional and listed in `env.example.txt`:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=false
```

`npm run build` exits 0 with no environment variables at all, so an empty-env deploy builds — it
just has no backend until the two Supabase values are set. Do not add
`SUPABASE_SERVICE_ROLE_KEY` to the hosting environment: no app code reads it, and it bypasses
RLS, so it is one more place a total-database key can leak.

After the first deploy, put the site URL into the Supabase project's **Authentication > URL
Configuration**: the Site URL, plus `https://<site>.netlify.app/auth/callback`,
`/verify-email`, `/forgot-password` and `/reset-password` in the redirect allowlist, otherwise
confirmation and reset emails link to the wrong host. Reset links point at
`/auth/callback?next=/reset-password`, so the `/auth/callback` entry is the one that matters.

## Documentation

- [PRD.md](PRD.md) — product requirements
- [business-rules.md](business-rules.md) — binding behaviour rules
- [schema.sql](schema.sql) — target database schema
- [security-and-reliability.md](security-and-reliability.md) — security, uploads, retention
- [customer-page-ui-spec.md](customer-page-ui-spec.md) — editor and public-page wireframes
- [AI_MENU_PHOTOS.md](AI_MENU_PHOTOS.md) — AI photo costs, batch import and launch gates
- [SUPABASE_MIGRATION_RECORD.md](SUPABASE_MIGRATION_RECORD.md) — migration status, stage log, pending work, launch blockers
- [AGENTS.md](AGENTS.md) — agent-facing rules and where to start
- [PROGRESS.md](PROGRESS.md) — older build tracker and session log (pre-Supabase)
- [env.example.txt](env.example.txt) — variables needed only for later stages

Not production-ready yet. Client writes are verified end to end and the dev seed is out of the
migration chain; what is left is a separate production Supabase project and migration replay, the
owner-only dashboard settings (leaked-password protection, SMTP with a verified sender domain,
Site URL and redirect allowlist, Google provider), creating the Netlify site and setting its two
Supabase variables (see [Deploy](#deploy-netlify)), and observability/backups.
The full list with status lives in [SUPABASE_MIGRATION_RECORD.md](SUPABASE_MIGRATION_RECORD.md)
§10. `PROGRESS.md` predates the Supabase migration and describes the earlier mock-only frontend.
