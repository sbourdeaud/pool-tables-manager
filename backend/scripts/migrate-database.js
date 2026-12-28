#!/usr/bin/env node
'use strict';

// Brings the database schema up to date. Runs at container start and after a
// backup restore.
//
// 1. Legacy history: the frozen Prisma 7 SQL migrations in
//    prisma/migrations-prisma7 build the schema the Prisma 8 baseline
//    describes. Pending ones are applied and recorded in _prisma_migrations,
//    the way `prisma migrate deploy` did, so a database (or a restored backup)
//    from any earlier release catches up. An empty database starts here too.
// 2. Adoption: a database without a Prisma 8 contract signature is signed
//    against the baseline (`prisma db sign`), which first verifies that its
//    schema matches the baseline contract.
// 3. `prisma db migrate` applies the Prisma 8 migrations planned after it.
//
// New schema changes are Prisma 8 migrations (`npm run prisma:plan`); the
// legacy folder must not change.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { Client } = require('pg');

const ROOT = path.join(__dirname, '..');
const LEGACY_DIR = path.join(ROOT, 'prisma', 'migrations-prisma7');
const APP_MIGRATIONS_DIR = path.join(ROOT, 'prisma', 'migrations', 'app');
const PRISMA_BIN = path.join(ROOT, 'node_modules', 'prisma', 'dist', 'prisma.js');
// The advisory lock key Prisma Migrate used, so a Prisma 7 container and this
// script never migrate the same database at once.
const LOCK_KEY = 72707369;

function log(message) {
  process.stdout.write(`[migrate] ${message}\n`);
}

function legacyMigrations() {
  return fs.readdirSync(LEGACY_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(LEGACY_DIR, d.name, 'migration.sql')))
    .map((d) => d.name)
    .sort();
}

function baselineMigration() {
  const dirs = fs.readdirSync(APP_MIGRATIONS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory());
  for (const d of dirs) {
    const file = path.join(APP_MIGRATIONS_DIR, d.name, 'migration.json');
    if (!fs.existsSync(file)) continue;
    const meta = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (meta.from === null) return d.name;
  }
  throw new Error(`no baseline migration (from: null) in ${APP_MIGRATIONS_DIR}`);
}

async function exists(client, regclass) {
  const { rows } = await client.query('SELECT to_regclass($1) IS NOT NULL AS ok', [regclass]);
  return rows[0].ok;
}

async function isSigned(client) {
  if (!(await exists(client, 'prisma.signatures'))) return false;
  const { rows } = await client.query("SELECT 1 FROM prisma.signatures WHERE space = 'app'");
  return rows.length > 0;
}

async function hasAppTables(client) {
  return exists(client, 'public."Setting"');
}

const LEGACY_TABLE_DDL = `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id" VARCHAR(36) PRIMARY KEY NOT NULL,
  "checksum" VARCHAR(64) NOT NULL,
  "finished_at" TIMESTAMPTZ,
  "migration_name" VARCHAR(255) NOT NULL,
  "logs" TEXT,
  "rolled_back_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
)`;

// Applies pending legacy migrations; returns their names.
async function applyLegacyMigrations(client) {
  await client.query(LEGACY_TABLE_DDL);
  const { rows } = await client.query('SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"');
  const failed = rows.filter((r) => !r.finished_at && !r.rolled_back_at).map((r) => r.migration_name);
  if (failed.length) {
    throw new Error(`migration(s) ${failed.join(', ')} failed earlier and were not resolved; fix the database, then mark them rolled back (rolled_back_at) or applied (finished_at)`);
  }
  const applied = new Set(rows.filter((r) => r.finished_at && !r.rolled_back_at).map((r) => r.migration_name));
  const done = [];
  for (const name of legacyMigrations()) {
    if (applied.has(name)) continue;
    const sql = fs.readFileSync(path.join(LEGACY_DIR, name, 'migration.sql'), 'utf8');
    const checksum = crypto.createHash('sha256').update(sql).digest('hex');
    const id = crypto.randomUUID();
    await client.query(
      'INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at, applied_steps_count) VALUES ($1, $2, $3, now(), 0)',
      [id, checksum, name],
    );
    try {
      // One simple-protocol query: PostgreSQL runs the whole script atomically.
      await client.query(sql);
    } catch (err) {
      await client.query('UPDATE "_prisma_migrations" SET logs = $2 WHERE id = $1', [id, String(err.message)]);
      throw new Error(`legacy migration ${name} failed: ${err.message}`, { cause: err });
    }
    await client.query('UPDATE "_prisma_migrations" SET finished_at = now(), applied_steps_count = 1 WHERE id = $1', [id]);
    log(`applied legacy migration ${name}`);
    done.push(name);
  }
  return done;
}

function prisma(args, databaseUrl) {
  const res = spawnSync(process.execPath, [PRISMA_BIN, ...args, '--db', databaseUrl, '--no-advance-ref', '--no-interactive'], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'inherit',
  });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`prisma ${args.join(' ')} exited with ${res.status}`);
}

async function migrateDatabase(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) throw new Error('DATABASE_URL is not set');
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  let signed;
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    try {
      signed = await isSigned(client);
      const legacy = await exists(client, 'public."_prisma_migrations"');
      if (!signed && !legacy && (await hasAppTables(client))) {
        throw new Error('the database has application tables but neither a Prisma 8 signature nor a _prisma_migrations table; refusing to guess its schema');
      }
      if (!signed || legacy) {
        const applied = await applyLegacyMigrations(client);
        if (signed && applied.length) {
          throw new Error('legacy migrations were pending on a database already signed by Prisma 8; restore it from a backup or re-sign it manually');
        }
        if (!applied.length) log('legacy migrations up to date');
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    }
  } finally {
    await client.end();
  }

  if (!signed) {
    const baseline = baselineMigration();
    log(`signing the database against the Prisma 8 baseline ${baseline}`);
    prisma(['db', 'sign', baseline], databaseUrl);
  }
  log('applying Prisma 8 migrations');
  prisma(['db', 'migrate'], databaseUrl);
}

module.exports = { migrateDatabase, applyLegacyMigrations, baselineMigration };

if (require.main === module) {
  migrateDatabase().then(
    () => log('database is up to date'),
    (err) => {
      process.stderr.write(`[migrate] ${err.message}\n`);
      process.exit(1);
    },
  );
}
