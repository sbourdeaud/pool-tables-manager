'use strict';

// Data access on Prisma ORM 8.
//
// The application talks to the database through the small Prisma-7-shaped
// surface below (prisma.<model>.findMany/create/update/..., $transaction,
// $queryRawUnsafe, ...). Each call is translated to the Prisma 8 query API
// (db.orm.public.<Model>.where(...).all(), ...), so route handlers and the
// test mocks keep their shape while the runtime, contract and migrations are
// Prisma 8. Only the subset this application uses is implemented; anything
// else throws instead of guessing. New code may use the native client through
// `prisma.$orm` (or `tx.$orm` inside a transaction).
//
// Raw SQL goes straight to `pg` on the same connection (Prisma 8's raw lane
// needs a typed row spec), with type parsers that return what Prisma 7 did.

const { Pool, types: pgTypes } = require('pg');
const { default: postgres, BigNumber } = require('@prisma/orm-postgres/runtime');
const { contractFromJson } = require('@prisma/orm-postgres/static');
const { and, or, not, all } = require('@prisma/orm-postgres/orm-client');
const contractJson = require('./prisma/contract.json');

const contract = contractFromJson(contractJson);
const MODELS = contractJson.domain.namespaces.public.models;

// ---------------------------------------------------------------------------
// Errors shaped like Prisma 7's, so callers that check err.code keep working.

class PrismaCompatError extends Error {
  constructor(message, code, meta, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'PrismaClientKnownRequestError';
    this.code = code;
    this.meta = meta;
  }
}

function sqlStateOf(err) {
  if (!err || typeof err !== 'object') return undefined;
  if (typeof err.sqlState === 'string') return err.sqlState;
  if (err.cause && typeof err.cause.sqlState === 'string') return err.cause.sqlState;
  return undefined;
}

function driverMeta(err, sqlState) {
  return {
    code: sqlState,
    driverAdapterError: { cause: { originalCode: sqlState, originalMessage: err.message } },
  };
}

// ORM errors: unique violation -> P2002, FK violation -> P2003, as Prisma 7 did.
function mapOrmError(err, modelName) {
  if (err instanceof PrismaCompatError) return err;
  const sqlState = sqlStateOf(err);
  if (sqlState === '23505') return new PrismaCompatError(err.message, 'P2002', { modelName, ...driverMeta(err, sqlState) }, err);
  if (sqlState === '23503') return new PrismaCompatError(err.message, 'P2003', { modelName, ...driverMeta(err, sqlState) }, err);
  return err;
}

// Raw SQL errors: Prisma 7 reported every database error of a raw query as P2010.
function mapRawError(err) {
  if (err && typeof err.code === 'string' && /^[0-9A-Z]{5}$/.test(err.code) && err.severity) {
    return new PrismaCompatError(err.message, 'P2010', driverMeta(err, err.code), err);
  }
  return err;
}

function notFound(modelName, operation) {
  const what = operation === 'delete' ? 'a delete' : 'an update';
  return new PrismaCompatError(
    `An operation failed because it depends on one or more records that were required but not found. No record was found for ${what}.`,
    'P2025',
    { modelName, cause: `No record was found for ${what}.` },
  );
}

function unsupported(what) {
  return new Error(`prismaClient: ${what} is not supported by the Prisma 8 adapter; use prisma.$orm or raw SQL`);
}

// ---------------------------------------------------------------------------
// Raw SQL: parse values the way Prisma 7 (driver adapter pg) returned them.

const OID = { INT8: 20, NUMERIC: 1700, DATE: 1082, TIME: 1083, TIMESTAMP: 1114, BYTEA: 17 };

function rawTypeParser(oid, format) {
  if (format === 'binary') return pgTypes.getTypeParser(oid, format);
  switch (oid) {
    case OID.INT8: return (v) => BigInt(v);
    // Prisma 7 returned a Decimal; its JSON and Number() forms match the string.
    case OID.NUMERIC: return (v) => v;
    case OID.DATE: return (v) => new Date(`${v}T00:00:00.000Z`);
    case OID.TIME: return (v) => new Date(`1970-01-01T${v}Z`);
    case OID.TIMESTAMP: return (v) => new Date(`${v.replace(' ', 'T')}Z`);
    case OID.BYTEA: {
      const parse = pgTypes.getTypeParser(oid, format);
      return (v) => new Uint8Array(parse(v));
    }
    default: return pgTypes.getTypeParser(oid, format);
  }
}
const RAW_TYPES = { getTypeParser: rawTypeParser };

function normalizeParam(value) {
  if (typeof value === 'bigint') return value.toString();
  return value;
}

function templateToQuery(strings, values) {
  let text = strings[0];
  for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1]}`;
  return { text, values };
}

// ---------------------------------------------------------------------------
// Value encoding/decoding for the few codecs whose Prisma 8 form differs.

function fieldsOf(modelName) {
  return MODELS[modelName].fields;
}

function codecOf(modelName, field) {
  const f = fieldsOf(modelName)[field];
  if (!f) throw new Error(`prismaClient: unknown field ${modelName}.${field}`);
  return f.type && f.type.codecId;
}

const NUMERIC = 'pg/numeric-bignumber@1';
const DATE_STRING = 'pg/date-string@1';

function encodeValue(modelName, field, value) {
  if (value === null || value === undefined) return value;
  const codec = codecOf(modelName, field);
  if (codec === NUMERIC) return value instanceof BigNumber ? value : new BigNumber(String(value));
  if (codec === DATE_STRING && value instanceof Date) return value.toISOString().slice(0, 10);
  return value;
}

function decodeRow(modelName, row) {
  if (!row) return row;
  const fields = fieldsOf(modelName);
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    const codec = fields[key] && fields[key].type && fields[key].type.codecId;
    if (value === null || value === undefined) out[key] = value;
    // Prisma 7 declared TabLineItem.quantity as Float.
    else if (codec === NUMERIC) out[key] = Number(value);
    // Prisma 7 returned @db.Date as a Date at UTC midnight.
    else if (codec === DATE_STRING) out[key] = new Date(`${value}T00:00:00.000Z`);
    else out[key] = value;
  }
  return out;
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !(v instanceof Date) && !(v instanceof Uint8Array) && !Array.isArray(v) && !(v instanceof BigNumber);
}

function encodeData(modelName, data) {
  const out = {};
  for (const [key, value] of Object.entries(data || {})) {
    if (value === undefined) continue;
    if (isPlainObject(value)) {
      if (Object.keys(value).length === 1 && Object.prototype.hasOwnProperty.call(value, 'set')) {
        out[key] = encodeValue(modelName, key, value.set);
        continue;
      }
      throw unsupported(`nested write "${modelName}.${key}"`);
    }
    out[key] = encodeValue(modelName, key, value);
  }
  return out;
}

// ---------------------------------------------------------------------------
// where / select / orderBy translation.

function escapeLike(s) {
  return String(s).replace(/[\\%_]/g, (c) => `\\${c}`);
}

const never = () => not(all());

function combineAnd(parts) {
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  return and(...parts);
}

function fieldFilter(modelName, ref, field, filter) {
  const enc = (v) => encodeValue(modelName, field, v);
  const insensitive = filter.mode === 'insensitive';
  const parts = [];
  for (const [op, value] of Object.entries(filter)) {
    if (value === undefined || op === 'mode') continue;
    switch (op) {
      case 'equals':
        if (value === null) parts.push(ref.isNull());
        else parts.push(insensitive ? ref.ilike(escapeLike(value)) : ref.eq(enc(value)));
        break;
      case 'in':
        parts.push(value.length === 0 ? never() : ref.in(value.map(enc)));
        break;
      case 'notIn':
        if (value.length > 0) parts.push(ref.notIn(value.map(enc)));
        break;
      case 'not':
        if (value === null) parts.push(ref.isNotNull());
        else if (isPlainObject(value)) {
          const inner = fieldFilter(modelName, ref, field, { ...value, mode: filter.mode });
          if (inner) parts.push(not(inner));
        } else parts.push(insensitive ? not(ref.ilike(escapeLike(value))) : ref.neq(enc(value)));
        break;
      case 'lt': parts.push(ref.lt(enc(value))); break;
      case 'lte': parts.push(ref.lte(enc(value))); break;
      case 'gt': parts.push(ref.gt(enc(value))); break;
      case 'gte': parts.push(ref.gte(enc(value))); break;
      case 'contains':
      case 'startsWith':
      case 'endsWith': {
        const escaped = escapeLike(value);
        const pattern = op === 'contains' ? `%${escaped}%` : op === 'startsWith' ? `${escaped}%` : `%${escaped}`;
        parts.push(insensitive ? ref.ilike(pattern) : ref.like(pattern));
        break;
      }
      default:
        throw unsupported(`filter "${op}" on ${modelName}.${field}`);
    }
  }
  return combineAnd(parts);
}

// Prisma 7 names a compound unique filter after its fields joined by "_",
// such as { periodType_periodKey: { periodType, periodKey } }. Spread it into
// one equality per field.
function isCompoundKey(modelName, key, value) {
  if (fieldsOf(modelName)[key] || !isPlainObject(value)) return false;
  const parts = Object.keys(value);
  return parts.length > 1 && parts.join('_') === key && parts.every((f) => fieldsOf(modelName)[f]);
}

function expandCompound(modelName, where) {
  if (!where) return where;
  const out = {};
  for (const [key, value] of Object.entries(where)) {
    if (isCompoundKey(modelName, key, value)) Object.assign(out, value);
    else out[key] = value;
  }
  return out;
}

function buildCondition(modelName, m, rawWhere) {
  const parts = [];
  const where = expandCompound(modelName, rawWhere);
  for (const [key, value] of Object.entries(where || {})) {
    if (value === undefined) continue;
    if (key === 'AND') {
      const list = (Array.isArray(value) ? value : [value]).map((w) => buildCondition(modelName, m, w)).filter(Boolean);
      if (list.length) parts.push(combineAnd(list));
      continue;
    }
    if (key === 'OR') {
      if (value.length === 0) { parts.push(never()); continue; }
      const list = value.map((w) => buildCondition(modelName, m, w));
      // A branch without conditions matches every row, so the OR does too.
      if (list.some((c) => !c)) continue;
      parts.push(list.length === 1 ? list[0] : or(...list));
      continue;
    }
    if (key === 'NOT') {
      const list = (Array.isArray(value) ? value : [value]).map((w) => buildCondition(modelName, m, w)).filter(Boolean);
      for (const c of list) parts.push(not(c));
      continue;
    }
    if (!fieldsOf(modelName)[key]) throw unsupported(`filter on "${modelName}.${key}"`);
    const ref = m[key];
    if (value === null) parts.push(ref.isNull());
    else if (isPlainObject(value)) {
      const c = fieldFilter(modelName, ref, key, value);
      if (c) parts.push(c);
    } else parts.push(ref.eq(encodeValue(modelName, key, value)));
  }
  return combineAnd(parts);
}

function hasCondition(where) {
  return Object.values(where || {}).some((v) => v !== undefined);
}

function selectedFields(modelName, select) {
  if (!select) return null;
  const keys = [];
  for (const [key, on] of Object.entries(select)) {
    if (!on) continue;
    if (!fieldsOf(modelName)[key]) throw unsupported(`select "${modelName}.${key}"`);
    keys.push(key);
  }
  return keys;
}

function orderItems(modelName, orderBy) {
  const list = Array.isArray(orderBy) ? orderBy : [orderBy];
  const items = [];
  for (const entry of list) {
    for (const [field, spec] of Object.entries(entry || {})) {
      if (spec === undefined) continue;
      if (!fieldsOf(modelName)[field]) throw unsupported(`orderBy "${modelName}.${field}"`);
      const dir = typeof spec === 'string' ? spec : spec.sort;
      const nulls = typeof spec === 'object' ? spec.nulls : undefined;
      const opts = nulls ? { nulls } : undefined;
      // Prisma 8 cannot order by a boolean column; order by its integer cast,
      // which sorts false before true like PostgreSQL's boolean order.
      const orderable = codecOf(modelName, field) === 'pg/bool@1'
        ? (m, tools) => tools.fns.raw`(${m[field]})::int`.returns('pg/int4@1')
        : (m) => m[field];
      items.push((m, tools) => (dir === 'desc' ? orderable(m, tools).desc(opts) : orderable(m, tools).asc(opts)));
    }
  }
  return items;
}

// ---------------------------------------------------------------------------
// Model delegate (prisma.<model>).

function lowerFirst(s) {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function makeDelegate(getOrm, modelName) {
  const collection = () => getOrm()[modelName];
  const whereFn = (where) => (m) => buildCondition(modelName, m, where) || all();

  function query({ where, select, orderBy, take, skip } = {}, { requireWhere = false } = {}) {
    let q = collection();
    if (hasCondition(where)) q = q.where(whereFn(where));
    else if (requireWhere) throw new Error(`prismaClient: ${modelName} needs a unique filter`);
    if (orderBy) {
      const items = orderItems(modelName, orderBy);
      if (items.length) q = q.orderBy(items);
    }
    if (take !== undefined) {
      if (take < 0) throw unsupported('negative take');
      q = q.limit(take);
    }
    if (skip) q = q.offset(skip);
    const fields = selectedFields(modelName, select);
    if (fields && fields.length) q = q.select(...fields);
    return q;
  }

  // Writes return the whole row; `select` is applied afterwards.
  function project(row, select) {
    if (!row) return row;
    const decoded = decodeRow(modelName, row);
    const fields = selectedFields(modelName, select);
    if (!fields) return decoded;
    return Object.fromEntries(fields.map((f) => [f, decoded[f]]));
  }

  const run = async (fn) => {
    try {
      return await fn();
    } catch (err) {
      throw mapOrmError(err, modelName);
    }
  };

  const requireUnique = (where, op) => {
    if (!hasCondition(where)) throw new Error(`prismaClient: ${modelName}.${op} needs a unique filter`);
  };

  return {
    findMany: (args = {}) => run(async () => (await query(args).all()).map((r) => decodeRow(modelName, r))),
    findFirst: (args = {}) => run(async () => decodeRow(modelName, await query(args).first())),
    findUnique: (args = {}) => run(async () => decodeRow(modelName, await query(args, { requireWhere: true }).first())),
    count: (args = {}) => run(async () => {
      if (args.select) throw unsupported('count with select');
      const r = await query({ where: args.where }).aggregate((a) => ({ n: a.count() }));
      return Number(r.n);
    }),
    aggregate: (args = {}) => run(async () => {
      const wanted = [];
      for (const op of ['_sum', '_avg', '_min', '_max']) {
        for (const [field, on] of Object.entries(args[op] || {})) {
          if (!on) continue;
          if (!fieldsOf(modelName)[field]) throw unsupported(`${op} on "${modelName}.${field}"`);
          wanted.push({ op, field, key: `${op}__${field}` });
        }
      }
      let countMode = null;
      if (args._count === true) countMode = 'number';
      else if (isPlainObject(args._count)) {
        if (Object.keys(args._count).some((k) => k !== '_all')) throw unsupported('_count on fields');
        countMode = '_all';
      }
      const r = await query({ where: args.where }).aggregate((a) => {
        const out = {};
        for (const { op, field, key } of wanted) out[key] = a[op.slice(1)](field);
        if (countMode) out.__count = a.count();
        return out;
      });
      const result = {};
      for (const { op, field, key } of wanted) {
        let v = r[key];
        if (v === undefined) v = null;
        // Sums of numeric columns come back as strings; Prisma 7 typed them as Float.
        if (typeof v === 'string' || v instanceof BigNumber) v = Number(v);
        result[op] = result[op] || {};
        result[op][field] = v;
      }
      if (countMode === 'number') result._count = Number(r.__count);
      if (countMode === '_all') result._count = { _all: Number(r.__count) };
      return result;
    }),
    create: ({ data, select } = {}) => run(async () => project(await collection().create(encodeData(modelName, data)), select)),
    createMany: ({ data, skipDuplicates } = {}) => run(async () => {
      const rows = (Array.isArray(data) ? data : [data]).map((d) => encodeData(modelName, d));
      if (rows.length === 0) return { count: 0 };
      const count = skipDuplicates
        ? await collection().createAndCount(rows, { onConflict: 'skip' })
        : await collection().createAndCount(rows);
      return { count };
    }),
    update: ({ where, data, select } = {}) => run(async () => {
      requireUnique(where, 'update');
      const values = encodeData(modelName, data);
      const q = collection().where(whereFn(where));
      const row = Object.keys(values).length ? await q.updateFirst(values) : await q.first();
      if (!row) throw notFound(modelName, 'update');
      return project(row, select);
    }),
    updateMany: ({ where, data } = {}) => run(async () => {
      const values = encodeData(modelName, data);
      if (Object.keys(values).length === 0) return { count: 0 };
      const count = await collection().where(whereFn(where)).updateAndCount(values);
      return { count };
    }),
    upsert: ({ where, create, update, select } = {}) => run(async () => {
      requireUnique(where, 'upsert');
      where = expandCompound(modelName, where);
      const keys = Object.keys(where).filter((k) => where[k] !== undefined);
      const args = {
        create: encodeData(modelName, { ...where, ...create }),
        update: encodeData(modelName, update),
      };
      // Without conflictOn Prisma 8 resolves conflicts on the primary key.
      if (!(keys.length === 1 && keys[0] === 'id')) args.conflictOn = keys;
      return project(await collection().upsert(args), select);
    }),
    delete: ({ where, select } = {}) => run(async () => {
      requireUnique(where, 'delete');
      const row = await collection().where(whereFn(where)).deleteFirst();
      if (!row) throw notFound(modelName, 'delete');
      return project(row, select);
    }),
    deleteMany: (args = {}) => run(async () => {
      const count = await collection().where(whereFn(args.where)).deleteAndCount();
      return { count };
    }),
  };
}

// ---------------------------------------------------------------------------
// Clients.

function attachDelegates(target, getOrm) {
  for (const modelName of Object.keys(MODELS)) {
    target[lowerFirst(modelName)] = makeDelegate(getOrm, modelName);
  }
  return target;
}

function rawMethods(queryable) {
  const send = async (text, values) => {
    try {
      return await queryable.query({ text, values: values.map(normalizeParam), types: RAW_TYPES });
    } catch (err) {
      throw mapRawError(err);
    }
  };
  return {
    $queryRawUnsafe: async (text, ...values) => (await send(text, values)).rows,
    $executeRawUnsafe: async (text, ...values) => (await send(text, values)).rowCount ?? 0,
    $queryRaw: async (strings, ...values) => {
      const q = templateToQuery(strings, values);
      return (await send(q.text, q.values)).rows;
    },
    $executeRaw: async (strings, ...values) => {
      const q = templateToQuery(strings, values);
      return (await send(q.text, q.values)).rowCount ?? 0;
    },
  };
}

const ISOLATION = {
  ReadUncommitted: 'READ UNCOMMITTED',
  ReadCommitted: 'READ COMMITTED',
  RepeatableRead: 'REPEATABLE READ',
  Serializable: 'SERIALIZABLE',
};

function createClient(options = {}) {
  const pool = options.pool || new Pool({ connectionString: options.url || process.env.DATABASE_URL });
  let db = null;
  const getDb = () => {
    if (!db) db = postgres({ contract, pg: pool });
    return db;
  };

  const client = attachDelegates({}, () => getDb().orm.public);
  Object.assign(client, rawMethods(pool));
  Object.defineProperty(client, '$orm', { get: () => getDb().orm.public });
  client.$pool = pool;

  client.$connect = async () => { await pool.query('SELECT 1'); };

  client.$disconnect = async () => {
    const current = db;
    db = null;
    if (current) await current.close().catch(() => {});
    if (!pool.ended) await pool.end();
  };

  // Interactive transactions, as Prisma 7's $transaction(async (tx) => ...):
  // ORM and raw statements share one pg connection between BEGIN and COMMIT.
  client.$transaction = async (fn, txOptions = {}) => {
    if (typeof fn !== 'function') throw unsupported('$transaction with an array');
    const timeout = txOptions.timeout ?? 5000;
    const isolation = txOptions.isolationLevel ? ISOLATION[txOptions.isolationLevel] : null;
    if (txOptions.isolationLevel && !isolation) throw unsupported(`isolation level ${txOptions.isolationLevel}`);
    const conn = await pool.connect();
    const txDb = postgres({ contract, pg: conn, verifyContractSignature: false });
    const started = Date.now();
    let broken;
    try {
      await conn.query(isolation ? `BEGIN ISOLATION LEVEL ${isolation}` : 'BEGIN');
      const tx = attachDelegates({}, () => txDb.orm.public);
      Object.assign(tx, rawMethods(conn));
      Object.defineProperty(tx, '$orm', { get: () => txDb.orm.public });
      const result = await fn(tx);
      if (Date.now() - started > timeout) {
        throw new PrismaCompatError(
          `Transaction already closed: A commit cannot be executed on an expired transaction. The timeout for this transaction was ${timeout} ms.`,
          'P2028',
          { timeout },
        );
      }
      await conn.query('COMMIT');
      return result;
    } catch (err) {
      await conn.query('ROLLBACK').catch((e) => { broken = e; });
      throw err;
    } finally {
      await txDb.close().catch(() => {});
      // A connection whose ROLLBACK failed is destroyed instead of reused.
      conn.release(broken);
    }
  };

  return client;
}

const prisma = createClient();

module.exports = prisma;
module.exports.createClient = createClient;
module.exports.PrismaCompatError = PrismaCompatError;
