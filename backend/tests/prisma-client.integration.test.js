// The Prisma-7-shaped adapter in src/prismaClient.js, against a real migrated
// PostgreSQL database. These are the call shapes Prisma 8 does not offer
// natively, so only a real database shows they still work.
const describePostgres = process.env.SESSION_TEST_POSTGRES_URL ? describe : describe.skip;

const PERIOD_TYPE = 'adapter-test';
const EVENT_DAY = new Date('2099-01-01T00:00:00.000Z');

describePostgres('Prisma client adapter PostgreSQL integration', () => {
  let prisma;
  const originalEnv = { ...process.env };

  const cleanup = async () => {
    await prisma.closurePeriod.deleteMany({ where: { periodType: PERIOD_TYPE } });
    await prisma.venueEvent.deleteMany({ where: { eventDate: EVENT_DAY } });
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.SESSION_TEST_POSTGRES_URL;
    prisma = require('../src/prismaClient');
    await cleanup();
  });

  afterAll(async () => {
    if (prisma) {
      await cleanup();
      await prisma.$disconnect();
    }
    process.env = originalEnv;
  });

  const closure = (periodKey, totalTtcCents) => ({
    periodType: PERIOD_TYPE,
    periodKey,
    fromDate: new Date('2099-01-01T00:00:00.000Z'),
    toDate: new Date('2099-02-01T00:00:00.000Z'),
    totalsJson: '{}',
    totalHtCents: 0,
    totalVatCents: 0,
    totalTtcCents,
  });

  test('orders by a boolean column in both directions, false first ascending', async () => {
    await prisma.venueEvent.create({ data: { title: 'timed', eventDate: EVENT_DAY, allDay: false, startTime: '10:00', endTime: '11:00', tableTypeIdsJson: '[]' } });
    await prisma.venueEvent.create({ data: { title: 'all day', eventDate: EVENT_DAY, allDay: true, tableTypeIdsJson: '[]' } });

    const desc = await prisma.venueEvent.findMany({
      where: { eventDate: { gte: EVENT_DAY } },
      orderBy: [{ eventDate: 'asc' }, { allDay: 'desc' }, { startTime: 'asc' }],
    });
    expect(desc.map((e) => e.title)).toEqual(['all day', 'timed']);
    expect(desc[0].eventDate).toEqual(EVENT_DAY);

    const asc = await prisma.venueEvent.findMany({ where: { eventDate: EVENT_DAY }, orderBy: { allDay: 'asc' } });
    expect(asc.map((e) => e.allDay)).toEqual([false, true]);
  });

  test('finds and upserts by a compound unique key', async () => {
    const key = (periodKey) => ({ periodType_periodKey: { periodType: PERIOD_TYPE, periodKey } });

    await expect(prisma.closurePeriod.findUnique({ where: key('2099-01') })).resolves.toBeNull();

    const created = await prisma.closurePeriod.upsert({ where: key('2099-01'), create: closure('2099-01', 100), update: { totalTtcCents: 999 } });
    expect(created).toMatchObject({ periodType: PERIOD_TYPE, periodKey: '2099-01', totalTtcCents: 100 });

    const updated = await prisma.closurePeriod.upsert({ where: key('2099-01'), create: closure('2099-01', 100), update: { totalTtcCents: 250 } });
    expect(updated.id).toBe(created.id);
    expect(updated.totalTtcCents).toBe(250);

    await expect(prisma.closurePeriod.findUnique({ where: key('2099-01') })).resolves.toMatchObject({ id: created.id, totalTtcCents: 250 });
    await expect(prisma.closurePeriod.findUnique({ where: key('2099-02') })).resolves.toBeNull();
  });

  test('keeps Prisma 7 error codes for unique violations and missing rows', async () => {
    await prisma.closurePeriod.create({ data: closure('2099-03', 1) });
    await expect(prisma.closurePeriod.create({ data: closure('2099-03', 2) })).rejects.toMatchObject({ code: 'P2002' });
    await expect(prisma.closurePeriod.update({ where: { periodType_periodKey: { periodType: PERIOD_TYPE, periodKey: '2099-04' } }, data: { totalTtcCents: 5 } }))
      .rejects.toMatchObject({ code: 'P2025' });
  });

  test('rejects a filter key that names neither a field nor a compound key of fields', async () => {
    await expect(prisma.closurePeriod.findFirst({ where: { periodType_closedBy: { periodType: PERIOD_TYPE, periodKey: 'x' } } }))
      .rejects.toThrow(/periodType_closedBy/);
  });
});
