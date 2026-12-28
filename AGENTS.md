# Repository guidance

## Setup and boundaries

- There is no root npm workspace: run `npm ci` and package commands separately in `backend/` and `frontend/`.
- Run `nvm install && nvm use` at the repository root. `.nvmrc` drives CI; keep it aligned with both Node image tags in `backend/Dockerfile`. Keep manifest engine ranges and lockfile root engines aligned across packages.
- `backend/server.js` is the Express entrypoint and exports the app without listening when imported by tests. Domain modules in `backend/src/` share its Prisma instance. Preserve middleware/route registration order when extracting handlers; `backend/src/venue-events.js` demonstrates dependency injection with separate staff/public registrations.
- The current UI is in `frontend/`; `backend/public/classic/` is the archived client, not the UI to modify.

## Verification commands

Run in the indicated package directory; neither package defines a formatter script.

| Package | Checks | Focused test |
| --- | --- | --- |
| `backend/` | `npm run lint` then `npm test` | `npm test -- --runTestsByPath tests/events.test.js` |
| `frontend/` | `npm run lint`, `npm test`, `npx tsc --noEmit` | `node --experimental-strip-types --test scripts/reports.test.mjs` |

- Backend uses Jest serially with `NODE_ENV=test`; frontend uses `node:test`, not Jest/Vitest. Existing component tests transform TSX with Vite and mock modules/hooks in a VM.
- For mocked API tests, mock `src/prismaClient` before requiring `server.js`. Use `tests/helpers/csrfRequest` instead of raw Supertest for ordinary mutations: CSRF remains active in tests. Use raw Supertest for rejection/security tests.
- Stateful mock reset order: `jest.resetAllMocks()` → `restoreStatefulMocks(prisma)` → reset relevant `prisma.state` fields → `setupAuthBypass(prisma)`; see `backend/tests/subscriptions.test.js`.
- PostgreSQL suites skip unless explicitly enabled; they load the real Prisma 8 client and need Node 24.9+ (`npm test` passes `--experimental-vm-modules` for Jest's `require(esm)`). `SESSION_TEST_POSTGRES_URL` must point to a disposable DB migrated with `node scripts/migrate-database.js`: tests delete table contents. `PAYMENT_TEST_POSTGRES_URL` and `BACKUP_TEST_POSTGRES_URL` create/drop databases and need creation privileges; backup tests also need `psql`, `pg_dump`, and `pg_restore`. Never use the application DB for these.
- Full PostgreSQL CI setup/order is in `.github/workflows/ci.yml`: PostgreSQL 18, `npm ci` → lint → contract freshness check (`prisma contract emit` + `git diff --exit-code src/prisma`) → `node scripts/migrate-database.js` → tests. The separate `backend-tests.yml` workflow is manual-only and runs without a database service. CI enables real backup/restore tests with PostgreSQL 18 clients and collects backend coverage in its single test invocation.

## Builds and local deployment

- In `frontend/`, `npm run build` typechecks, writes the three HTML entries and hashed assets into `backend/public/`, and copies `USER_GUIDE*.md` into `backend/public/help/`. Generated frontend files are tracked; do not hand-edit bundles.
- Vite uses `emptyOutDir: false` because `backend/public/` also contains non-generated resources. Never empty that directory wholesale; preserve `classic/`, `vendor/`, and other static resources when refreshing assets.
- Docker builds from `backend/` only and does **not** compile the frontend. To test UI changes locally, build the frontend first, then `docker compose build app && docker compose up -d --no-build --pull never app` from the root. Probe `curl --fail http://localhost:3000/health`.
- App startup automatically applies Prisma migrations. Reuse the existing Compose project and `db_data_v18` volume; back up before deployment and do not use `down -v` as a rebuild shortcut.
- On this WSL `/mnt/*` checkout, large Node writes can truncate at 512 KiB and native dependencies can be unusable. Install/build on a native Linux filesystem, then copy artifacts back; follow `frontend/README.md`'s WSL workflow. Verify large bundles before publishing.
- Builds outside the Git checkout need truthful `BUILD_COMMIT_SHA` and `BUILD_GIT_STATUS` overrides (`clean`, `dirty`, or `unknown`); see `frontend/vite.config.ts`. Help-copy paths can be set with `DOCS_SOURCE_DIR`/`DOCS_OUT_DIR`.

## Codegen and publishing

- Prisma ORM 8: the schema is `backend/prisma/contract.prisma`; there is no `prisma generate`. After a schema change run `npm run prisma:emit` in `backend/` and commit `src/prisma/contract.{json,d.ts}` (CI and the Docker build reject a stale contract). `prisma.config.ts` reads `DATABASE_URL`; emitting does not connect (`DATABASE_URL=postgres://build:build@localhost:5432/build npm run prisma:emit`). Plan migrations with `npm run prisma:plan -- --name <change>` against a disposable up-to-date DB; never edit `prisma/migrations-prisma7/` (frozen Prisma 7 history that `scripts/migrate-database.js` replays before `prisma db sign`/`db migrate`). Migration commands must target the intended real database.
- `backend/src/prismaClient.js` translates the Prisma 7 call shapes routes and test mocks use into the Prisma 8 query API; extend it (with a PostgreSQL integration test) rather than calling an unsupported option. Native Prisma 8 queries are available as `prisma.$orm`/`tx.$orm`.
- Use `npm run ui:add -- <component>` / `npm run ui:update -- <component>` in `frontend/`, not bare shadcn: the wrappers repair generated `cn` imports to `#lib/utils`.
- Successful push CI on `master`/`main` triggers automatic version/tag/draft creation, image publication, then release finalization at the tested SHA; `release` pushes run CI without that release trigger. Manual release dispatch is read-only. Check `.github/workflows/release-on-merge.yml` and `.github/GITHUB_ACTIONS_README.md` before release operations.
