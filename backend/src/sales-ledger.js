// Paid sales ledger shared by the VAT, financial and day-close reports.
//
// A sale counts when it is paid:
// - at checkout: every non-voided sale line of the session, dated by its receipt;
// - at settlement: a player who pays and leaves early is recorded as negative
//   `settlement` / `table_settlement` rows (they reduce the tab still due), so the
//   ledger flips them back into positive sales dated when they were paid.
// Lines on open tabs are not sales until one of those events happens.

const NON_SALE_TYPES = ['meta']
const SETTLEMENT_TYPES = ['settlement', 'table_settlement']

function inRange(value, startDate, endDate) {
  const time = new Date(value).getTime()
  return Number.isFinite(time) && time >= startDate.getTime() && time <= endDate.getTime()
}

function saleCategory(type) {
  if (type === 'table_time' || type === 'table_settlement') return 'table'
  if (type === 'discount') return 'discount'
  if (type === 'drink' || type === 'menu_item' || type === 'settlement') return 'drinks'
  return 'other'
}

function settlementAsSale(item) {
  return {
    ...item,
    quantity: Math.abs(Number(item.quantity) || 0),
    unitPrice: Math.abs(Number(item.unitPrice) || 0),
    totalCents: -(item.totalCents || 0),
    vatAmountCents: item.vatAmountCents == null ? item.vatAmountCents : -item.vatAmountCents,
  }
}

async function paidSaleLines(db, startDate, endDate) {
  const receipts = ((await db.receipt.findMany({
    where: { createdAt: { gte: startDate, lte: endDate } },
    select: { sessionId: true, createdAt: true },
  })) || []).filter((receipt) => receipt.sessionId && inRange(receipt.createdAt, startDate, endDate))
  const soldAtBySession = new Map(receipts.map((receipt) => [receipt.sessionId, receipt.createdAt]))
  const sessionIds = [...soldAtBySession.keys()]

  const checkoutItems = sessionIds.length
    ? ((await db.tabLineItem.findMany({
      where: { sessionId: { in: sessionIds }, voidedAt: null, type: { notIn: [...NON_SALE_TYPES, ...SETTLEMENT_TYPES] } },
    })) || [])
    : []
  const settlementItems = (await db.tabLineItem.findMany({
    where: { type: { in: SETTLEMENT_TYPES }, voidedAt: null, createdAt: { gte: startDate, lte: endDate } },
  })) || []

  const lines = []
  for (const item of checkoutItems) {
    if (item.voidedAt || NON_SALE_TYPES.includes(item.type) || SETTLEMENT_TYPES.includes(item.type)) continue
    if (!soldAtBySession.has(item.sessionId)) continue
    lines.push({ ...item, soldAt: soldAtBySession.get(item.sessionId), category: saleCategory(item.type) })
  }
  for (const item of settlementItems) {
    if (item.voidedAt || !SETTLEMENT_TYPES.includes(item.type) || !inRange(item.createdAt, startDate, endDate)) continue
    lines.push({ ...settlementAsSale(item), soldAt: item.createdAt, category: saleCategory(item.type) })
  }
  return lines
}

// Subscription fees are not recorded as payments, so revenue is estimated by prorating
// each monthly fee over the part of the period the subscription was active.
function proratedSubscriptionCents(subscriptions, startDate, endDate) {
  const periodStart = startDate.getTime()
  const periodEnd = endDate.getTime() + 1 // report periods end at 23:59:59.999 inclusive
  let total = 0
  for (const subscription of subscriptions || []) {
    const fee = Number(subscription.monthly_fee_cents) || 0
    const activeFrom = new Date(subscription.active_from).getTime()
    if (!fee || !Number.isFinite(activeFrom)) continue
    const activeUntil = subscription.active_until ? new Date(subscription.active_until).getTime() : Infinity
    let cursor = Math.max(periodStart, activeFrom)
    const stop = Math.min(periodEnd, activeUntil)
    while (cursor < stop) {
      const day = new Date(cursor)
      const monthStart = new Date(day.getFullYear(), day.getMonth(), 1).getTime()
      const monthEnd = new Date(day.getFullYear(), day.getMonth() + 1, 1).getTime()
      const segmentEnd = Math.min(stop, monthEnd)
      total += fee * ((segmentEnd - cursor) / (monthEnd - monthStart))
      cursor = segmentEnd
    }
  }
  return Math.round(total)
}

module.exports = { paidSaleLines, proratedSubscriptionCents, saleCategory }
