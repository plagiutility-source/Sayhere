# Project instructions (agent-facing)

**Before starting work on the Supabase migration, read
[`SUPABASE_MIGRATION_RECORD.md`](SUPABASE_MIGRATION_RECORD.md).** It is the single source of
truth for what is done, what is pending, the schema, the decisions and the environment gotchas.
Update it at the end of any session that changes that state, and commit it with the work.

## Non-negotiables

1. Tenant isolation is Postgres RLS with default deny. `service_role` never appears in app code,
   the browser, or a committed env file.
2. Never authorize from `user_metadata`. Roles come from `memberships` / `app_metadata`.
3. Schema changes only through the Supabase MCP `apply_migration`, with a timestamped, clearly
   named file mirrored into `supabase/migrations/` in the same commit. Never hand-edit the remote
   schema. Dev project: `fqohmyvhgolaacdczjhw`.
4. Do not reshape the frontend to fit the backend. Screens keep their existing prop shapes; the
   server loaders in `lib/supabase/screens.ts` adapt database rows to them.
5. Client writes go through the authenticated browser client (`lib/supabase/writes.ts`) so RLS is
   the enforcement point.
6. `review_pages.page_config` is untrusted input — always pass it through
   `normalizePageConfig` (`lib/supabase/page-config.ts`).
7. Billing is read-only until subscription/payment tables exist; `/loyalty` stays coming-soon
   until loyalty tables exist. Do not invent tables or fake mutations for either.
8. Record claims only with evidence: a query result, an exit code, an HTTP status. No phase is
   complete without it.

## Run

```bash
npm ci
PORT=3005 npm run dev      # dev server on 0.0.0.0:3005
npx tsc -b --noEmit
npm run build
```

Dev-only secrets live in gitignored `.env.local` (`NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_DEV_ORIGINS`). See §9 of the migration record for the
preview/hydration and idle-checkpoint gotchas.
