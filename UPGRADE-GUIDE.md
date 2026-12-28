# Upgrade Guide

How the application was upgraded from the original vanilla-JS UI / Prisma 5 stack to the current
React UI + Prisma ORM 8 stack, and how to perform similar upgrades in the future.

## Prisma ORM 8 upgrade (December 2026)

| Component        | Before                                         | After |
| ---------------- | ---------------------------------------------- | ----- |
| Prisma ORM / CLI | 7.10.1 (`@prisma/client` + `@prisma/adapter-pg`) | 8.0.1 (`@prisma/orm-postgres` on `pg`) |
| Node.js          | 22.23.4 (`.nvmrc`, `node:22.23.4-alpine`)       | 24.24.0 (`.nvmrc`, `node:24.24.0-alpine`) |
| Schema source    | `prisma/schema.prisma`                          | `prisma/contract.prisma` (emitted to `src/prisma/contract.json`) |
| Migrations       | `prisma migrate deploy` over `prisma/migrations` | `scripts/migrate-database.js`: legacy SQL (`prisma/migrations-prisma7`) → `prisma db sign` → `prisma db migrate` |

**Database impact: no manual work, no table or data change.** On the first start of the new image
the entrypoint:

1. applies any pending legacy migrations (as `prisma migrate deploy` did; none for an up-to-date
   database) and records them in `_prisma_migrations`, which stays in place;
2. runs `prisma db sign` once: it verifies that the live schema matches the Prisma 8 baseline
   contract and records a signature in a new `prisma` schema (`prisma.signatures` and a few
   bookkeeping tables). Extra columns or indexes left by old manual changes are tolerated; a missing
   or differently typed column stops startup with a list of differences (`prisma db verify`);
3. runs `prisma db migrate`, a no-op until a release adds Prisma 8 migrations.

Rolling back to a Prisma 7 image is safe: it ignores the `prisma` schema and finds every legacy
migration already applied. Backups taken by either version restore on this version: an archive
without a signature is upgraded and signed after the restore.

**Why the contract is not the old schema.prisma:** the Prisma 7 schema described ids as text and
timestamps without time zone, while the migrations had created `uuid`, `timestamptz` and `numeric`
columns; Prisma 7 never checked. Prisma 8 refuses to adopt a database its contract does not
describe, so `contract.prisma` was inferred from a database built by the migrations and keeps the
former field names (the API's JSON keys). It also records that `PoolTable.number` has **no**
unique constraint in the database, although the old schema declared `@unique`.

**Data access:** `src/prismaClient.js` keeps the Prisma 7 call shapes used across `server.js` and
the tests, translated to the Prisma 8 query API, with Prisma 7's result types (`Date` for
`@db.Date`, numbers for `TabLineItem.quantity`, `BigInt`/`Decimal`-like values from raw SQL) and
error codes (`P2002`, `P2025`, `P2010`). Call sites can move to the native API (`prisma.$orm`) one
at a time.

**Node 24:** Prisma 8 ships ES modules only. Node 22.18+ loads them with `require()`, but Jest needs
Node 24.9+ (`--experimental-vm-modules`) for the PostgreSQL integration suites, so the pinned
runtime moved to the current LTS. The supported `engines` range is unchanged.

## Versions after the 2026 UI + backend upgrade

| Component        | Before                    | After                                   |
| ---------------- | ------------------------- | --------------------------------------- |
| Frontend         | Vanilla JS (`main.js`)    | React 19 · TypeScript 7 · Vite 8 · Tailwind 4 · shadcn style |
| Node.js (image)  | 22                        | 22 (`node:22-bookworm-slim`) — **>= 22.12 required natively** |
| PostgreSQL       | 18.6                      | 18.6 (`postgres:18`)                    |
| Prisma ORM / CLI | 6.19.3                    | 7.10.1 (driver adapter `@prisma/adapter-pg`, `prisma.config.ts`) |
| express          | 4.22.3                    | 5.3.0                                   |
| openid-client    | 5.7.1                     | 6.8.8                                   |
| other            | bcryptjs 2 · dotenv 16 · cors 2.8.5 · session 1.18 · nodemailer 10.0 | bcryptjs 3 · dotenv 18 · cors 2.8.6 · session 1.19 · nodemailer 10.3 |

`npm audit` reports **0 vulnerabilities** for both the backend (production deps) and the frontend.

## Container images

Release tags (`v*`) publish multi-arch images (`linux/amd64`, `linux/arm64`) to GHCR via
`.github/workflows/publish-image.yml`:

```bash
docker pull ghcr.io/sbourdeaud/pool-tables-manager:v1.1.0
docker pull ghcr.io/sbourdeaud/pool-tables-manager:latest
```

The runtime image is Alpine-based and built in a multi-stage Dockerfile (production-only
dependencies, npm cache excluded, dependency source maps stripped). Compose picks the published
image automatically (`docker compose pull`); `--build` still builds locally from source.

**Automated releases:** merging a branch into `master` (any push to `master`) runs
`.github/workflows/release-on-merge.yml`, which:

1. computes the next semver from the latest `v*` tag — `patch` by default, `minor` when commits use
   `feat:`/`feature:`, `major` on `feat!:`/`BREAKING CHANGE` (skip if HEAD is already tagged);
2. creates and pushes the annotated tag;
3. creates the GitHub release with auto-generated notes (plus a container-image pull snippet) and
   marks it latest;
4. dispatches `publish-image.yml` to build/push the multi-arch image for the new tag and move
   `:latest`.

Tag pushes made by `GITHUB_TOKEN` do not trigger other workflows, hence the explicit dispatch. Manual
tags/releases still work as before; the image workflow can also be dispatched with
`update_latest=false` to publish a pinned image without moving `:latest`.

## Database impact of the 2026 upgrade

**No manual database work is required.** The only schema change is migration
`00000000000009_add_drink_category`:

- `ALTER TABLE "Drink" ADD COLUMN "category" TEXT` — nullable, additive, no table rewrite.
- Best-effort backfill of the new column for common names (beer/wine… → `alcoholic`, soda/water… →
  `cold`, coffee/tea… → `warm`). Everything else stays `NULL` until set in Admin → Drinks Menu.

New settings (`dashboard_layout`, `table_type_order`) are ordinary `Setting` rows created on first
save — no migration. Rolling back to the previous image after this migration is safe: the old code
simply ignores the new nullable column.

**Procedure:** pull the new code and `docker compose up -d --build` — the entrypoint runs
`prisma migrate deploy` automatically. Take a `pg_dump` backup first as standard practice (see
[Deployment](DEPLOYMENT.md#manual-database-operations)).

## Why each change (2026 upgrade)

- **React UI** replaces the hand-built `main.js` SPA; the old client is archived at
  `backend/public/classic/` (unlinked) for reference.
- **Prisma 7 + driver adapter**: Rust query engines are gone; the client connects through
  `@prisma/adapter-pg` and the CLI reads the datasource URL from `prisma.config.ts` (the schema
  `url` field was removed upstream). This also removes the old Windows/WSL engine mismatch.
- **Express 5**: the bare `'*'` route pattern was removed upstream — the SPA fallback is now a
  middleware. Route syntax otherwise unchanged.
- **openid-client 6**: ESM-only, new functional API (`discovery`, `buildAuthorizationUrl`,
  `authorizationCodeGrant`, `fetchUserInfo`); the OIDC login/callback handlers were rewritten.
  Jest loads a stub because the unit tests do not exercise real OIDC flows.

## Verification performed

- `cd backend && npm test` → **12 suites, 39 tests passing**.
- `prisma migrate status` → 10 migrations, schema up to date; live smoke test of `/api/settings`,
  `/api/drinks`, SPA routes and local login.
- Frontend: type-check + production build (multi-entry), and a browser regression pass over login,
  dashboard (sections/tabs, collapse, icon nav, drag order), drinks/menu categories, table
  renumbering, checkout/settlement, reports (charts, PDF/Excel/email) and VAT tab.

---

Security posture after the upgrade: `npm audit` reports **0 vulnerabilities**
in the full dependency tree, and the production image (`npm install
--production`) reports 0 as well.

## Why each change

- **Node.js 18 → 22**: Node 18 is EOL and `nodemailer@10` requires Node >= 20.
  The base image moved from `node:18-bullseye-slim` to
  `node:22-bookworm-slim`. Debian Bullseye is also EOL — its security mirror
  had started 404-ing pinned package versions, which broke the image build.
  The `libssl1.1` apt install was dropped: Bookworm ships OpenSSL 3, which
  Prisma supports natively.
- **PostgreSQL 15 → 18**: freshness and supported lifetime. Nothing in the app
  is 15-specific. Because a major version bump changes the on-disk format, the
  data was migrated with `pg_dump`/`pg_restore` (see below).
- **Prisma 5.22 → 6.19.3**: Prisma 5's officially supported PostgreSQL range
  predates 17/18; Prisma 6 supports modern Postgres. Prisma 7/8 were not used
  because their CLI dependency trees currently reintroduce `high` npm
  advisories (`mysql2`, `deepmerge-ts`). The remaining `deepmerge-ts` advisory
  in Prisma 6's CLI is mitigated with an `overrides` pin in
  `backend/package.json` (verified against the CLI, see below). These are
  dev-CLI dependencies only — they are not installed in the production image
  (`npm install --production`), which only ships `@prisma/client`.

## What changed in the repo

- `docker-compose.yml`
  - `db` image: `postgres:15` → `postgres:18`.
  - Volume mount moved from `/var/lib/postgresql/data` to
    `/var/lib/postgresql` (required by the 18+ images, see gotcha below).
  - Named volume renamed `db_data` → `db_data_v18` (the old `db_data` volume
    was kept on the host as a rollback artifact).
- `backend/Dockerfile`: base image `node:22-bookworm-slim`, apt install
  reduced to `ca-certificates openssl`.
- `backend/package.json`: `prisma`/`@prisma/client` `^6.19.3`, plus
  `"overrides": { "deepmerge-ts": "^8.0.0" }`.
- Documentation updated (this file, README, DEVELOPER_README).

## Gotchas encountered

1. **`postgres:18` images changed the data-layout convention.** They expect a
   single mount at `/var/lib/postgresql` and store data in a
   major-version-specific subdirectory (`/var/lib/postgresql/18/docker`).
   Mounting the legacy `/var/lib/postgresql/data` path is refused at startup
   with an explanatory error (docker-library/postgres#1259). This is also what
   makes future `pg_upgrade --link` upgrades possible.
2. **Prisma 7/8 CLI dependencies are currently flagged** (`mysql2`,
   `deepmerge-ts`) by `npm audit`. If you upgrade beyond Prisma 6, re-run
   `npm audit` and consider overrides or waiting for upstream fixes.
3. **Beware stale shell working directories** when scripting the upgrade:
   `pg_dump -f` + `docker cp` is used instead of host redirection because the
   maintenance shell blocks output redirection.

## How the upgrade was performed (as executed)

### 0. Preconditions

- Tests green: `cd backend && npm test`.
- Prisma toolchain verified: `prisma validate` and `prisma generate` pass with
  the new version (run with `--schema backend/prisma/schema.prisma` if invoked
  from the repo root).

### 1. Freeze writes

```bash
docker compose stop app
```

### 2. Backup

```bash
docker exec pool-tables-manager-db-1 pg_dump -U postgres -Fc -f /tmp/dump pool_tables
docker cp pool-tables-manager-db-1:/tmp/dump ./pool_tables_15.dump
docker exec pool-tables-manager-db-1 rm /tmp/dump
```

Also snapshot row counts per table for verification later (single `SELECT
count(*) ... UNION ALL ...` over `PoolTable`, `TableType`, `Session`,
`TabLineItem`, `Drink`, `Receipt`, `Setting`, `PendingOrder`, and
`_prisma_migrations`).

Dumps contain customer data — keep them out of the repository and delete them
once the soak period ends.

### 3. Rehearse on scratch (strongly recommended)

Restore the dump into a throwaway `postgres:18` container, run the app image
against it, and verify before touching production:

```bash
docker run -d --name scratch-db -e POSTGRES_PASSWORD=example -e POSTGRES_DB=pool_tables postgres:18
docker cp pool_tables_15.dump scratch-db:/tmp/restore.dump
docker exec scratch-db pg_restore -U postgres -d pool_tables --no-owner --no-privileges /tmp/restore.dump
docker run -d --name scratch-app -p 3002:3000 \
  -e DATABASE_URL=postgres://postgres:example@scratch-db:5432/pool_tables \
  --network <scratch-network> pool-tables-manager-app:latest
# expect {"status":"ok"} and the settings payload on http://localhost:3002
```

Validation checklist used here (all passed):
- `SELECT version()` → `PostgreSQL 18.6 ...`.
- Row counts match the baseline snapshot exactly.
- `npx prisma migrate deploy` → "No pending migrations to apply".
- `/health` → `{"status":"ok"}`; `/api/settings` returns the stored settings
  (proves a live ORM round-trip on the new engine).
- Production install inside the image reports 0 vulnerabilities.

### 4. Cut over

1. Edit `docker-compose.yml` (image tag, new volume, mount at
   `/var/lib/postgresql`).
2. `docker compose up -d db --wait` — initializes a fresh 18.6 cluster in the
   new volume.
3. `docker cp <dump> pool-tables-manager-db-1:/tmp/restore.dump` and
   `docker exec pool-tables-manager-db-1 pg_restore -U postgres -d pool_tables --no-owner --no-privileges /tmp/restore.dump`.
4. `docker compose up -d --build --wait` — rebuilds the app image (Prisma 6
   client) and starts it.

### 5. Verify

- Row counts match the baseline; `_prisma_migrations` intact.
- Receipt numbering continuity: `SELECT year, max(number) FROM "Receipt" GROUP BY year`.
- `npx prisma migrate deploy` → no pending migrations.
- App smoke test: `/health`, dashboard loads, start/checkout a session if
  possible, reports render.
- `docker compose logs app` free of errors.

### 6. Rollback (if needed)

```bash
docker compose down
# point docker-compose.yml back at image postgres:15 + volume db_data, then:
docker compose up -d
```

The old `db_data` volume (Postgres 15) was intentionally left on the host as
the rollback artifact. Delete it only after a successful soak period (suggested:
1–2 weeks):

```bash
docker volume rm pool-tables-manager_db_data   # only after the soak period
```

## Historical: Node 18 → 22 / PostgreSQL 18 / Prisma 6 upgrade

How the stack was previously upgraded from Node.js 18 / PostgreSQL 15 / Prisma 5 to
Node.js 22 / PostgreSQL 18.6 / Prisma 6.

| Component          | Before            | After                          |
| ------------------ | ----------------- | ------------------------------ |
| Node.js (image)    | 18 (`node:18-bullseye-slim`) | 22 (`node:22-bookworm-slim`) |
| PostgreSQL         | 15.x              | 18.6 (`postgres:18`)           |
| Prisma ORM / CLI   | 5.22.0 / 5.3.x    | 6.19.3                         |
| express            | 4.22.1            | 4.22.3                         |
| nodemailer         | 6.10.x            | 10.0.13                        |

## Future minor upgrades

- **PostgreSQL 18.x**: minor versions are drop-in — just bump the tag, no data
  migration required.
- **Node 22.x**: drop-in for the same Debian suite.
- **Prisma**: patch/minor upgrades are low risk; run `prisma validate`,
  `prisma generate`, `npm test`, and re-audit.

## Checklist for any future major upgrade

1. Read the upstream image release notes (especially mount-path and
   init-script changes).
2. Freeze writes (`docker compose stop app`).
3. `pg_dump -Fc` + snapshot row counts.
4. Rehearse restore on a scratch instance of the new major.
5. Cut over with a **new** named volume; keep the old one.
6. Verify counts, migrations, receipt continuity, app smoke tests.
7. Keep the old volume as rollback; delete after a soak period.
