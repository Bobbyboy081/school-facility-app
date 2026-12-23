# School Facility V2 — staging rebuild

Standalone Next.js App Router frontend. It does not load V1 HTML, CSS or app.js. The original Express domain API, validation, PostgreSQL schema, LINE and Word generator are intentionally preserved; this lets the school retain IDs, existing records, and the official memo template. The UI uses new React components, navigation and responsive layouts. Subtle motion respects reduced-motion. The Scroll Craft skill was not available in this environment.

## Run locally (from repository root)
Requires Node 22.13+.
```sh
npm ci
cd school-facility-v2
npm ci
npm run dev
```
Open http://localhost:3100. It uses a separate local SQLite file in the V2 directory. To use example records set V2_SEED_DEMO=1 before launching dev. No real LINE messages are sent by default. For production builds, npm run build then npm start; set V2_ALLOW_SQLITE=1 only for a disposable local test or V2_DATABASE_URL for staging. Set a strong V2_ADMIN_PASSWORD; existing database password settings may take precedence. V2 is not wired to DATABASE_URL automatically and the main branch is unchanged.

## Supabase migration (urgent, before the Render database expires on 10 January 2027)
1. Use the Render external connection URL via a secure local environment variable SOURCE_DATABASE_URL. Do not paste secrets into chat or git. Export the whole PostgreSQL database including photos (stored as data URLs), history, trash, sequence counters, settings. Encrypt the resulting backup and retain an independent copy. Use a compatible pg_dump client:
   ```sh
   pg_dump --format=custom --no-acl --no-owner --file=facility-backup.dump "$SOURCE_DATABASE_URL"
   pg_restore --list facility-backup.dump > facility-backup-manifest.txt
   ```
2. Create a separate Supabase project for staging and obtain the DB session-pooler/direct connection string with TLS, use it as TARGET_DATABASE_URL. Check total DB size and image growth against quota. Restore ONLY into an empty dedicated staging database/project:
   ```sh
   pg_restore --exit-on-error --no-owner --no-acl --dbname="$TARGET_DATABASE_URL" facility-backup.dump
   ```
3. This migration uses Supabase as managed PostgreSQL, not its public Data API. Disable the Data API if not required; ensure anon/authenticated have no privileges on app tables, and never expose connection credentials in front-end code. Explicitly review grants/RLS in Supabase before opening staging. Keep staging access restricted because cloned records contain teacher contact details and photos. Prefer a sanitized copy for general testing.
4. Launch V2 with V2_DATABASE_URL pointed to the staging DB. Only enable LINE in a production cutover with V2_ENABLE_LINE=1 and verified settings. Check all row counts, IDs, photo binary/content hashes, trash records, timeline, sequence counters. Test newly submitted repair/event, conflict detection, Word memo and appendix, login, admin edits/trash/restore, CSV, and actual iPhone/iPad.
5. Cutover: freeze writes to V1 during the final export, restore final snapshot into the verified replacement, repeat counts/tests, and only then switch production. Retain original DB and code during rollback window. The free Render web service may still sleep; Supabase free projects may pause on low usage. Keep backups outside the database.
6. Future stage: migrate embedded images to private Supabase Storage with validation and signed access, implement Supabase Auth role checks in API and RLS, and change public tracking to an authorization/token model. These are not part of this initial compatibility rebuild. Google sign-in, true per-role identity and storage conversion are not live yet.

## Deployment boundaries
Do not merge until staging acceptance. Configure a new service using repo root, build command `npm ci && cd school-facility-v2 && npm ci && npm run build`, start command `cd school-facility-v2 && npm start`. Use V2_DATABASE_URL rather than V1 database URL. Set secure admin/session environment variables. Existing render.yaml is intentionally unchanged. No new service is automatically provisioned.

## Remaining work
- Confirm the production schema and migration with a real backup; this repository contains no real database connection string.
- Complete privacy review, real admin settings UI for all LINE fields, role-based authentication, log retention and automated encrypted backups. V2 still uses the V1 express API with public tracking endpoints; avoid exposing a cloned database publicly.
