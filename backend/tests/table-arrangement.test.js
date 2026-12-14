const request = require('./helpers/csrfRequest');
const supertest = require('supertest');
const { setupAuthBypass } = require('./helpers/authBypass');

jest.mock('../src/prismaClient', () => require('./__mocks__/src/prismaClient'));
const prisma = require('../src/prismaClient');
const app = require('../server');

const ROWS = [
  { id: 'tbl-a', table_type_id: 'tt-1', number: 1, status: 'available' },
  { id: 'tbl-b', table_type_id: 'tt-1', number: 2, status: 'available' },
  { id: 'tbl-c', table_type_id: 'tt-2', number: 3, status: 'maintenance' },
];

describe('POST /api/tables/arrangement', () => {
  const agent = request.agent(app);

  beforeEach(() => {
    jest.resetAllMocks();
    setupAuthBypass(prisma);
    prisma.$transaction.mockImplementation(async (fn) => fn(prisma));
    prisma.$queryRawUnsafe.mockImplementation(async (sql) => String(sql).includes('FOR UPDATE') ? ROWS : []);
    prisma.$executeRawUnsafe.mockResolvedValue(1);
    prisma.session.findMany.mockResolvedValue([]);
    prisma.tableType.findMany.mockResolvedValue([{ id: 'tt-1' }]);
  });

  const executed = () => prisma.$executeRawUnsafe.mock.calls.map(([sql, ...params]) => ({ sql: String(sql), params }));

  test('removes, swaps numbers through temporary values, releases maintenance and adds tables', async () => {
    const res = await agent.post('/api/tables/arrangement').send({
      tables: [{ id: 'tbl-b', number: 1 }, { id: 'tbl-a', number: 2 }, { tableTypeId: 'tt-1', number: 3 }],
      removeIds: ['tbl-c'],
      availableIds: [],
    });

    expect(res.status).toBe(200);
    const calls = executed();
    expect(calls[0]).toEqual({ sql: expect.stringContaining('DELETE FROM "PoolTable"'), params: [['tbl-c']] });
    const renumbers = calls.filter((c) => c.sql.includes('SET number'));
    expect(renumbers.map((c) => c.params)).toEqual([[-1, 'tbl-b'], [-2, 'tbl-a'], [1, 'tbl-b'], [2, 'tbl-a']]);
    const insert = calls.find((c) => c.sql.includes('INSERT INTO "PoolTable"'));
    expect(insert.params.slice(1)).toEqual(['tt-1', 3]);
    expect(calls.indexOf(insert)).toBeGreaterThan(calls.indexOf(renumbers[3]));
  });

  test('releases a maintenance table and resets its maintenance counter', async () => {
    const res = await agent.post('/api/tables/arrangement').send({
      tables: [{ id: 'tbl-a', number: 1 }, { id: 'tbl-b', number: 2 }, { id: 'tbl-c', number: 3 }],
      availableIds: ['tbl-c'],
    });

    expect(res.status).toBe(200);
    const release = executed().find((c) => c.sql.includes('used_since_maintenance_seconds = 0'));
    expect(release.params).toEqual(['available', 'tbl-c']);
    expect(executed().some((c) => c.sql.includes('SET number'))).toBe(false);
  });

  test('rejects a stale view that does not list every current table', async () => {
    const res = await agent.post('/api/tables/arrangement').send({ tables: [{ id: 'tbl-a', number: 1 }, { id: 'tbl-b', number: 2 }] });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'stale_layout' });
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  test('refuses to remove an occupied table', async () => {
    prisma.session.findMany.mockResolvedValue([{ tableId: 'tbl-c' }]);

    const res = await agent.post('/api/tables/arrangement').send({ tables: [{ id: 'tbl-a', number: 1 }, { id: 'tbl-b', number: 2 }], removeIds: ['tbl-c'] });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'table_occupied', tableId: 'tbl-c' });
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  test('refuses to renumber an occupied table', async () => {
    prisma.session.findMany.mockResolvedValue([{ tableId: 'tbl-a' }]);

    const res = await agent.post('/api/tables/arrangement').send({ tables: [{ id: 'tbl-a', number: 2 }, { id: 'tbl-b', number: 1 }, { id: 'tbl-c', number: 3 }] });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'table_occupied', tableId: 'tbl-a' });
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  test('rejects unknown table types for new tables', async () => {
    prisma.tableType.findMany.mockResolvedValue([]);

    const res = await agent.post('/api/tables/arrangement').send({
      tables: [{ id: 'tbl-a', number: 1 }, { id: 'tbl-b', number: 2 }, { id: 'tbl-c', number: 3 }, { tableTypeId: 'tt-missing', number: 4 }],
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'unknown_table_type' });
  });

  test.each([
    ['duplicate numbers', { tables: [{ id: 'tbl-a', number: 1 }, { id: 'tbl-b', number: 1 }] }, 'duplicate_number'],
    ['non-positive numbers', { tables: [{ id: 'tbl-a', number: 0 }] }, 'invalid_arrangement'],
    ['a table both kept and removed', { tables: [{ id: 'tbl-a', number: 1 }], removeIds: ['tbl-a'] }, 'invalid_arrangement'],
    ['releasing a table that is not kept', { tables: [{ id: 'tbl-a', number: 1 }], availableIds: ['tbl-c'] }, 'invalid_arrangement'],
    ['a missing tables list', {}, 'invalid_arrangement'],
  ])('rejects %s', async (_label, body, error) => {
    const res = await agent.post('/api/tables/arrangement').send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  test('requires a CSRF token', async () => {
    const res = await supertest(app).post('/api/tables/arrangement').send({ tables: [] });

    expect(res.status).toBe(403);
  });
});
