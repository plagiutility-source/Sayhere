# Dev-only seed — deliberately outside `supabase/migrations`

`20261128060943_seed_development_tenants.sql` creates two demo tenants and two
auth users (`owner.a@example.com`, `owner.b@example.com`, password
`DevPass123!`). It used to sit in `supabase/migrations/`, so replaying that
folder into the production project would have created those known logins.

It is kept here, outside the migration chain, and must only ever be applied to
a development project:

```bash
psql "$DEV_DATABASE_URL" -f supabase/dev-seed/20261128060943_seed_development_tenants.sql
```

or paste the file into the Supabase dashboard SQL editor **of the dev project**
(`fqohmyvhgolaacdczjhw`). It is idempotent enough for a fresh dev database and
was already applied there; do not re-run it against a database that has real
tenants.

`supabase/migrations/` is now the complete production chain and contains no
seed data.
