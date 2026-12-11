const { paidSaleLines, proratedSubscriptionCents, saleCategory } = require('../src/sales-ledger');

const day = (iso) => new Date(iso);

function fakeDb({ receipts = [], items = [] }) {
  const matches = (item, where) => {
    if (where.sessionId && !where.sessionId.in.includes(item.sessionId)) return false;
    if (where.type?.in && !where.type.in.includes(item.type)) return false;
    if (where.type?.notIn && where.type.notIn.includes(item.type)) return false;
    if ('voidedAt' in where && item.voidedAt) return false;
    if (where.createdAt && (item.createdAt < where.createdAt.gte || item.createdAt > where.createdAt.lte)) return false;
    return true;
  };
  return {
    receipt: {
      findMany: jest.fn(async ({ where }) => receipts.filter((r) => r.createdAt >= where.createdAt.gte && r.createdAt <= where.createdAt.lte)),
    },
    tabLineItem: { findMany: jest.fn(async ({ where }) => items.filter((item) => matches(item, where))) },
  };
}

describe('paidSaleLines', () => {
  const start = day('2026-12-01T00:00:00');
  const end = day('2026-12-31T23:59:59.999');

  test('counts checked-out lines at the receipt time and ignores open tabs', async () => {
    const db = fakeDb({
      receipts: [{ sessionId: 'paid', createdAt: day('2026-12-10T22:00:00') }],
      items: [
        { id: 'a', sessionId: 'paid', type: 'table_time', totalCents: 3000, createdAt: day('2026-12-10T22:00:00') },
        { id: 'b', sessionId: 'paid', type: 'menu_item', totalCents: 1200, createdAt: day('2026-11-30T21:00:00') },
        { id: 'c', sessionId: 'paid', type: 'menu_item', totalCents: 600, voidedAt: day('2026-12-10T21:00:00'), createdAt: day('2026-12-10T20:00:00') },
        { id: 'd', sessionId: 'paid', type: 'meta', totalCents: 0, createdAt: day('2026-12-10T20:00:00') },
        { id: 'e', sessionId: 'open', type: 'menu_item', totalCents: 900, createdAt: day('2026-12-10T20:00:00') },
      ],
    });

    const lines = await paidSaleLines(db, start, end);

    expect(lines.map((line) => [line.id, line.category, line.totalCents])).toEqual([['a', 'table', 3000], ['b', 'drinks', 1200]]);
    expect(lines.every((line) => line.soldAt.getTime() === day('2026-12-10T22:00:00').getTime())).toBe(true);
  });

  test('turns player settlements into positive sales dated when paid', async () => {
    const db = fakeDb({
      items: [
        { id: 't', sessionId: 'open', type: 'table_settlement', quantity: 1, unitPrice: -500, totalCents: -500, vatAmountCents: -83, vatRatePercent: 20, createdAt: day('2026-12-11T13:00:00') },
        { id: 's', sessionId: 'open', type: 'settlement', quantity: -2, unitPrice: 600, totalCents: -1200, vatAmountCents: -200, vatRatePercent: 20, createdAt: day('2026-12-11T13:00:00') },
        { id: 'old', sessionId: 'open', type: 'settlement', quantity: -1, unitPrice: 600, totalCents: -600, vatAmountCents: -100, vatRatePercent: 20, createdAt: day('2026-11-11T13:00:00') },
      ],
    });

    const lines = await paidSaleLines(db, start, end);

    expect(lines).toEqual([
      expect.objectContaining({ id: 't', category: 'table', quantity: 1, unitPrice: 500, totalCents: 500, vatAmountCents: 83 }),
      expect.objectContaining({ id: 's', category: 'drinks', quantity: 2, unitPrice: 600, totalCents: 1200, vatAmountCents: 200 }),
    ]);
  });

  test('settlement rows are never double counted at checkout', async () => {
    const db = fakeDb({
      receipts: [{ sessionId: 'sess', createdAt: day('2026-12-11T14:00:00') }],
      items: [
        { id: 'settled', sessionId: 'sess', type: 'table_settlement', quantity: 1, unitPrice: -500, totalCents: -500, createdAt: day('2026-12-11T13:00:00') },
        { id: 'rest', sessionId: 'sess', type: 'table_time', quantity: 1, unitPrice: 500, totalCents: 500, createdAt: day('2026-12-11T14:00:00') },
      ],
    });

    const lines = await paidSaleLines(db, start, end);

    expect(lines.map((line) => [line.id, line.totalCents])).toEqual([['rest', 500], ['settled', 500]]);
  });
});

describe('saleCategory', () => {
  test.each([
    ['table_time', 'table'], ['table_settlement', 'table'], ['discount', 'discount'],
    ['menu_item', 'drinks'], ['drink', 'drinks'], ['settlement', 'drinks'], ['custom', 'other'],
  ])('%s -> %s', (type, category) => expect(saleCategory(type)).toBe(category));
});

describe('proratedSubscriptionCents', () => {
  const sub = (overrides) => ({ monthly_fee_cents: 3100, active_from: day('2026-01-01T00:00:00'), active_until: null, ...overrides });

  test('a full calendar month counts the whole fee', () => {
    expect(proratedSubscriptionCents([sub()], day('2026-12-01T00:00:00'), day('2026-12-31T23:59:59.999'))).toBe(3100);
  });

  test('a day counts its share of that month', () => {
    expect(proratedSubscriptionCents([sub()], day('2026-12-11T00:00:00'), day('2026-12-11T23:59:59.999'))).toBe(100);
  });

  test('only the active part of the period counts', () => {
    const subscriptions = [
      sub({ active_from: day('2026-12-16T00:00:00') }),
      sub({ active_until: day('2026-12-11T00:00:00') }),
      sub({ active_from: day('2027-01-01T00:00:00') }),
    ];
    expect(proratedSubscriptionCents(subscriptions, day('2026-12-01T00:00:00'), day('2026-12-31T23:59:59.999'))).toBe(1600 + 1000);
  });

  test('a year counts twelve monthly fees', () => {
    expect(proratedSubscriptionCents([sub({ monthly_fee_cents: 5000 })], day('2026-01-01T00:00:00'), day('2026-12-31T23:59:59.999'))).toBe(60000);
  });
});
