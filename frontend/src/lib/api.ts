export type SettingsMap = Record<string, string | undefined>

export type SaveResult = 'ok' | 'unauthorized' | 'error'

// Notified whenever the server rejects a request with 401 (e.g. the session was
// lost because the backend restarted). The auth provider uses this to re-check
// the session so the login screen appears instead of a generic error toast.
type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler
}

function notifyUnauthorized() {
  try {
    unauthorizedHandler?.()
  } catch {
    /* ignore handler errors */
  }
}

export interface ApiResult<T = unknown> {
  ok: boolean
  data?: T
  error?: string
  status: number
}

let pendingCsrfToken: Promise<string> | null = null

function getCsrfToken(): Promise<string> {
  if (!pendingCsrfToken) {
    pendingCsrfToken = fetch('/api/csrf-token', {
      credentials: 'same-origin',
      mode: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
    }).then(async (res) => {
      if (!res.ok) throw new Error('Failed to load CSRF token (' + res.status + ')')
      const data = await res.json() as { token?: unknown }
      if (typeof data.token !== 'string' || !data.token) throw new Error('Invalid CSRF token response')
      return data.token
    }).finally(() => { pendingCsrfToken = null })
  }
  return pendingCsrfToken
}

async function csrfFetch(url: string, init?: RequestInit): Promise<Response> {
  if (['GET', 'HEAD', 'OPTIONS'].includes((init?.method || 'GET').toUpperCase())) return fetch(url, init)
  const headers = new Headers(init?.headers)
  const send = async () => {
    headers.set('x-csrf-token', await getCsrfToken())
    return fetch(url, { ...init, headers, credentials: 'same-origin', mode: 'same-origin' })
  }
  const res = await send()
  if (res.status === 403) {
    const data = await res.clone().json().catch(() => undefined) as { error?: string } | undefined
    if (data?.error === 'invalid_csrf_token') return send()
  }
  return res
}

async function request<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await csrfFetch(url, init)
    const data = (await res.json().catch(() => undefined)) as T | undefined
    if (res.status === 401) notifyUnauthorized()
    return { ok: res.ok, data, error: (data as { error?: string } | undefined)?.error, status: res.status }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'network error', status: 0 }
  }
}

export function apiGet<T>(url: string) {
  return request<T>(url)
}

export function apiSend<T>(url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown) {
  return request<T>(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

// ---- Settings ----
export async function apiGetSettings(): Promise<SettingsMap> {
  const res = await fetch('/api/settings')
  if (!res.ok) throw new Error('Failed to load settings (' + res.status + ')')
  return res.json()
}

export async function apiPatchSetting(key: string, value: string): Promise<SaveResult> {
  try {
    const res = await csrfFetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: value }),
    })
    if (res.ok) return 'ok'
    if (res.status === 401) {
      notifyUnauthorized()
      return 'unauthorized'
    }
    return 'error'
  } catch {
    return 'error'
  }
}

export function apiSmtpTest(to: string) {
  return apiSend('/api/admin/smtp/test', 'POST', { to })
}

export function apiClearHistory() {
  return apiSend('/api/admin/clear-history', 'DELETE')
}

export function apiRotateAdmin(currentPassword: string, newPassword: string) {
  return apiSend('/api/auth/local-rotate', 'POST', { currentPassword, newPassword })
}

export function apiClearAdmin() {
  return apiSend('/api/auth/local-clear', 'DELETE')
}

export function apiCreateAdmin(password: string) {
  return apiSend('/api/auth/local-setup', 'POST', { password })
}

// ---- Auth ----
export interface AuthInfo {
  oidc_enabled: boolean
  local_admin_setup: boolean
  authenticated: boolean
  user?: unknown
}

export function apiAuthInfo() {
  return apiGet<AuthInfo>('/api/auth/info')
}

export function apiLocalLogin(password: string) {
  return apiSend('/auth/local/login', 'POST', { username: 'admin', password })
}

export function apiLogout() {
  return apiSend<{ redirect: string }>('/auth/logout', 'POST')
}

export function apiLocalSetup(password: string) {
  return apiSend('/api/auth/local-setup', 'POST', { password })
}

// ---- Core data ----
export interface TableType {
  id: string
  name_en: string
  icon?: string | null
  background?: string | null
  backgroundOpacity?: number | null
  base_hourly_cents: number
  maxUsedHours?: number | null
  vatRatePercent?: number | null
}

export interface TableRow {
  id: string
  number: number
  status: string
  tableTypeId: string
  totalUsedSeconds?: number
  usedSinceMaintenanceSeconds?: number
}

export interface SessionRow {
  id: string
  tableId: string
  status: string
  startedAt: string
  numberOfPlayers?: number
  subscriberCount?: number
  lookingForPlayersCount?: number | null
  lookingForPlayersUpTo?: boolean
  pin?: string
}

export interface Drink {
  id: string
  name: string
  price_cents: number
  vatRatePercent?: number | null
  category?: string | null
}

export interface PendingOrder {
  id: string
  tableNumber?: number
  items: { quantity: number; description: string }[]
  totalCents: number
  createdAt: string
}

export interface WaitlistEntry {
  id: string
  patronName: string
  partySize: number
  tableTypeId: string
  tableTypeName: string
  tableTypeIcon?: string | null
  createdAt: string
  position?: number
  elapsedMinutes?: number
  expectedWaitMinutes?: number | null
}

export interface VenueEvent {
  id: string
  title: string
  description: string | null
  eventDate: string
  allDay: boolean
  startTime: string | null
  endTime: string | null
  tableTypeIds: string[]
  tableTypes: { id: string; name: string }[]
}

export interface VenueEventInput {
  title: string
  description: string
  eventDate: string
  allDay: boolean
  startTime: string | null
  endTime: string | null
  tableTypeIds: string[]
}

export interface WaitlistResponse {
  entries: WaitlistEntry[]
  queueDepth: number
  averageWaitMinutes: number | null
}

export interface PublicWaitlistTypeSummary {
  tableTypeId: string
  tableTypeName: string
  tableTypeIcon?: string | null
  queueDepth: number
  averageWaitMinutes: number | null
}

export interface PublicWaitlistSummary {
  queueDepth: number
  averageWaitMinutes: number | null
  byTableType: PublicWaitlistTypeSummary[]
}

export interface Subscription {
  id: string
  patronName?: string
  patronEmail?: string
  monthly_fee_cents: number
  active_from: string
  current_period_start?: string | null
}

export function apiTables() {
  return apiGet<TableRow[]>('/api/tables')
}

export function apiTableTypes() {
  return apiGet<TableType[]>('/api/table-types')
}

export function apiSessions() {
  return apiGet<SessionRow[]>('/api/sessions')
}

export interface SessionItem {
  id: string
  description: string
  quantity: number
  unitPrice: number
  totalCents: number
  vatRatePercent?: number | null
  type?: string
}

export interface SessionPlayerRow {
  id: string
  playerNumber: number
  isSubscriber: boolean
  joinedAt?: string
  leftAt?: string | null
  status?: string
  shareCents?: number
}

export interface SessionDetail {
  session?: SessionRow
  items?: SessionItem[]
  totalCents?: number
  tableCharge?: number
  players?: SessionPlayerRow[]
}

export function apiSessionDetail(id: string) {
  return apiGet<SessionDetail>('/api/sessions/' + id + '?t=' + Date.now())
}

export function apiDrinks(lang = 'en') {
  return apiGet<Drink[]>('/api/drinks?lang=' + encodeURIComponent(lang))
}

export function apiStartSession(tableId: string, numberOfPlayers: number, subscriberCount: number) {
  return apiSend('/api/sessions', 'POST', { tableId, numberOfPlayers, subscriberCount })
}

export function apiCancelSession(sessionId: string) {
  return apiSend('/api/sessions/' + sessionId + '/cancel', 'POST')
}

export function apiSetPlayerCount(sessionId: string, numberOfPlayers: number) {
  return apiSend('/api/sessions/' + sessionId, 'PATCH', { numberOfPlayers })
}

export function apiUpdateSession(sessionId: string, patch: { numberOfPlayers?: number; subscriberCount?: number }) {
  return apiSend('/api/sessions/' + sessionId, 'PATCH', patch)
}

export function apiCancelSessionPlayerSearch(sessionId: string) {
  return apiSend('/api/sessions/' + sessionId + '/looking-for-players', 'DELETE')
}

export function apiFulfillSessionPlayerSearch(sessionId: string, subscribersAdded: number, nonSubscribersAdded: number) {
  return apiSend<{ numberOfPlayers: number; subscriberCount: number; lookingForPlayersCount: null; lookingForPlayersUpTo: false }>(
    '/api/sessions/' + sessionId + '/looking-for-players/fulfill',
    'POST',
    { subscribersAdded, nonSubscribersAdded },
  )
}

export function apiAddTabItem(sessionId: string, item: { description: string; quantity: number; unitPrice: number; vatRatePercent?: number | null }) {
  return apiSend('/api/sessions/' + sessionId + '/items', 'POST', { type: 'menu_item', ...item })
}

export function apiRemoveTabItem(sessionId: string, itemId: string) {
  return apiSend('/api/sessions/' + sessionId + '/items/' + itemId, 'DELETE')
}

export function apiTransferSession(sessionId: string, newTableId: string) {
  return apiSend('/api/sessions/' + sessionId + '/switch', 'POST', { newTableId })
}

export interface ReceiptPayment {
  id: string
  method: 'cash' | 'card' | string
  provider?: string
  amountCents: number
  currency: string
  status: string
  details?: { tenderedCents?: number; changeCents?: number } | null
}

export interface PaymentInput {
  method: 'cash' | 'card'
  amountCents: number
  tenderedCents?: number
  /** Captured card payments are referenced (not re-created) at checkout. */
  paymentId?: string
}

export interface PaymentConfig {
  pos_enabled: boolean
  card_enabled: boolean
  provider: string | null
}

export interface CheckoutReceipt {
  receiptNumber: number
  year: number
  totalTtcCents: number
  subtotalHtCents: number
  vatCents: number
  discountCents: number
  items: { description: string; quantity: number; unitPrice: number; totalCents: number; vatRatePercent?: number | null }[]
  payments?: ReceiptPayment[]
}

export interface InvoiceRecord extends CheckoutReceipt {
  id: string
  sessionId: string
  createdAt: string
  sessionStartedAt: string | null
  sessionEndedAt: string | null
  tableNumber: number | null
}

export function apiInvoices(params: { from?: string; to?: string } = {}) {
  const query = new URLSearchParams()
  if (params.from) query.set('from', params.from)
  if (params.to) query.set('to', params.to)
  const suffix = query.size ? `?${query.toString()}` : ''
  return apiGet<InvoiceRecord[]>(`/api/reports/invoices${suffix}`)
}

export function apiCheckoutSession(sessionId: string, discountCents: number, payments?: PaymentInput[]) {
  return apiSend<CheckoutReceipt>('/api/sessions/' + sessionId + '/checkout', 'POST', {
    discountCents,
    ...(payments ? { payments } : {}),
  })
}

export function apiPaymentConfig() {
  return apiGet<PaymentConfig>('/api/payments/config')
}

export function apiCreateCardPayment(sessionId: string, amountCents: number, idempotencyKey?: string) {
  return apiSend<{ paymentId: string; status: string; provider: string; duplicate?: boolean }>('/api/payments/card', 'POST', {
    sessionId,
    amountCents,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  })
}

export function apiGetPayment(id: string) {
  return apiGet<ReceiptPayment>('/api/payments/' + id)
}

export function apiCancelPayment(id: string) {
  return apiSend<ReceiptPayment>('/api/payments/' + id + '/cancel', 'POST')
}

export function apiReconcileCardPayment(id: string, providerRef?: string) {
  return apiSend<ReceiptPayment>('/api/payments/' + encodeURIComponent(id) + '/reconcile', 'POST', providerRef ? { providerRef } : {})
}

export function apiSessionSettle(
  sessionId: string,
  body: { playerId?: string; tableSettlementCents?: number; items: { itemId: string; quantity: number }[]; isSubscriber?: boolean },
) {
  return apiSend('/api/sessions/' + sessionId + '/settle', 'POST', body)
}

export function apiEndSession(sessionId: string) {
  return apiSend('/api/sessions/' + sessionId + '/end', 'PATCH')
}

export function apiPendingOrders() {
  return apiGet<PendingOrder[]>('/api/pending-orders')
}

export function apiFulfillOrder(id: string) {
  return apiSend('/api/pending-orders/' + id + '/fulfill', 'POST')
}

export function apiCancelOrder(id: string) {
  return apiSend('/api/pending-orders/' + id + '/cancel', 'POST')
}

export function apiSetTableStatus(id: string, status: string) {
  return apiSend('/api/tables/' + id, 'PUT', { status })
}

export function apiDeleteTable(id: string) {
  return apiSend('/api/tables/' + id, 'DELETE')
}

export function apiUpdateTableNumber(id: string, number: number) {
  return apiSend('/api/tables/' + id, 'PUT', { number })
}

export interface TableArrangement {
  tables: ({ id: string; number: number } | { tableTypeId: string; number: number })[]
  removeIds: string[]
  availableIds: string[]
}

/** Atomically apply removals, additions, maintenance releases and numbering for every table. */
export function apiSaveTableArrangement(arrangement: TableArrangement) {
  return apiSend<TableRow[]>('/api/tables/arrangement', 'POST', arrangement)
}

export interface TableBackgroundImage {
  id: string
  contentType: string
}

export function apiTableBackgroundImages() {
  return apiGet<TableBackgroundImage[]>('/api/table-background-images')
}

export function apiDeleteTableBackgroundImage(id: string) {
  return apiSend('/api/table-background-images/' + encodeURIComponent(id), 'DELETE')
}

export function apiUploadTableBackgroundImage(file: File) {
  return request<TableBackgroundImage>('/api/table-background-images', {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
  })
}

export function apiCreateTableType(body: { name_en: string; icon: string; background: string | null; backgroundOpacity: number; base_hourly_cents: number; vatRatePercent: number; maxUsedHours?: number | null }) {
  return apiSend('/api/table-types', 'POST', { name_fr: body.name_en, ...body })
}

export function apiUpdateTableType(id: string, body: { name_en: string; icon: string; background: string | null; backgroundOpacity: number; base_hourly_cents: number; vatRatePercent: number; maxUsedHours?: number | null }) {
  return apiSend('/api/table-types/' + id, 'PUT', { name_fr: body.name_en, ...body })
}

export function apiDeleteTableType(id: string) {
  return apiSend('/api/table-types/' + id, 'DELETE')
}

export function apiAddTables(tableTypeId: string, quantity: number) {
  return apiSend('/api/tables/bulk', 'POST', { tableTypeId, quantity })
}

export function apiCreateDrink(body: { name_en: string; price_cents: number; vatRatePercent: number; category?: string | null }) {
  return apiSend('/api/admin/drinks', 'POST', { name_fr: body.name_en, ...body })
}

export function apiUpdateDrink(id: string, body: { name_en: string; price_cents: number; vatRatePercent: number; category?: string | null }) {
  return apiSend('/api/admin/drinks/' + id, 'PUT', { name_fr: body.name_en, ...body })
}

export function apiDeleteDrink(id: string) {
  return apiSend('/api/admin/drinks/' + id, 'DELETE')
}

export function apiSubscriptions() {
  return apiGet<Subscription[]>('/api/subscriptions')
}

export function apiCreateSubscription(body: { patron_name: string; patron_email: string; monthly_fee_cents: number }) {
  return apiSend('/api/subscriptions', 'POST', { plan_name: 'Standard', ...body })
}

export function apiRenewSubscription(id: string) {
  return apiSend('/api/subscriptions/' + id + '/renew', 'POST')
}

export function apiDeleteSubscription(id: string) {
  return apiSend('/api/subscriptions/' + id, 'DELETE')
}

export function apiVenueEvents(month: string) {
  return apiGet<VenueEvent[]>('/api/events?' + new URLSearchParams({ month }).toString())
}

export function apiCreateVenueEvent(body: VenueEventInput) {
  return apiSend<VenueEvent>('/api/events', 'POST', body)
}

export function apiUpdateVenueEvent(id: string, body: VenueEventInput) {
  return apiSend<VenueEvent>('/api/events/' + id, 'PUT', body)
}

export function apiDeleteVenueEvent(id: string) {
  return apiSend('/api/events/' + id, 'DELETE')
}

export function apiPublicVenueEvents(month: string, lang = 'en') {
  return apiGet<VenueEvent[]>('/api/public/events?' + new URLSearchParams({ month, lang }).toString())
}

export function apiWaitlist() {
  return apiGet<WaitlistResponse>('/api/waitlist')
}

export function apiCreateWaitlistEntry(body: { patronName: string; partySize: number; tableTypeId: string }) {
  return apiSend<WaitlistEntry>('/api/waitlist', 'POST', body)
}

export function apiSeatWaitlistEntry(id: string) {
  return apiSend('/api/waitlist/' + id + '/seat', 'POST')
}

export function apiCancelWaitlistEntry(id: string) {
  return apiSend('/api/waitlist/' + id, 'DELETE')
}

// ---- Reports ----
export interface FinancialReportTimePoint {
  label: string
  dayOfWeek?: string
  total: number
  tables?: number
  drinks?: number
  subscriptions?: number
}

export interface FinancialReport {
  totalRevenue: number
  byTableType: Record<string, number>
  drinksTotal: number
  subscriptionsTotal: number
  discountsTotal?: number
  refundsTotal?: number
  byPaymentMethod?: Record<string, number>
  timeSeries?: FinancialReportTimePoint[]
  dayOfWeekAnalysis?: { day: string; abbr: string; total: number; count: number }[]
  error?: string
}

export function apiFinancialReport(params: Record<string, string>) {
  return apiGet<FinancialReport>('/api/reports/financial?' + new URLSearchParams(params).toString())
}

export interface OperationsReport {
  weekStart: string
  days: string[]
  tableTypes: { id: string; name: string }[]
  utilizationByTableType: Record<string, number[][]>
  drinksByTableType: Record<string, number[][]>
  error?: string
}

export function apiOperationsReport(weekDate: string) {
  return apiGet<OperationsReport>('/api/reports/operations?' + new URLSearchParams({ weekDate }).toString())
}

export function apiEmailReport(body: {
  to: string
  format: 'html' | 'pdf'
  report: Record<string, unknown>
  pdfBase64?: string
}) {
  return apiSend<{ success: boolean }>('/api/reports/email', 'POST', body)
}

export interface VatRateBucket {
  totalTtcCents: number
  vatCents: number
  htCents: number
}

export interface VatReport {
  periodKey: string
  fromDate: string
  toDate: string
  byRate: Record<string, VatRateBucket>
  byCategory: Record<string, number>
  grandTotalTtcCents: number
  grandVatCents: number
  grandHtCents: number
  lineCount: number
  closed: boolean
  closedAt?: string | null
}

export function apiVatReport(params: Record<string, string>) {
  return apiGet<VatReport>('/api/reports/vat?' + new URLSearchParams(params).toString())
}

export function vatExportUrl(params: Record<string, string>) {
  return '/api/reports/vat/export?' + new URLSearchParams(params).toString()
}

export interface ClosurePeriod {
  id?: string
  periodType: string
  periodKey: string
  fromDate: string
  toDate: string
  totalHtCents: number
  totalVatCents: number
  totalTtcCents: number
  closedAt: string
  closedBy?: string
}

export function apiClosures() {
  return apiGet<ClosurePeriod[]>('/api/closures')
}

export function apiCreateClosure(body: Record<string, string>) {
  return apiSend<ClosurePeriod>('/api/closures', 'POST', body)
}

// ---- Payments & cash shifts (optional POS feature) ----
export interface PaymentRecord {
  id: string
  sessionId: string
  receiptId?: string | null
  method: string
  provider?: string
  amountCents: number
  refundedCents: number
  currency: string
  status: string
  createdAt: string
  tableNumber?: number | null
  details?: { tenderedCents?: number; changeCents?: number } | null
}

export interface CashShift {
  id: string
  openingFloatCents: number
  openedBy?: string | null
  openedAt: string
  countedCents?: number | null
  expectedCents?: number | null
  varianceCents?: number | null
  closedBy?: string | null
  closedAt?: string | null
  notes?: string | null
}

export interface CurrentCashShift {
  shift: CashShift | null
  totals?: { capturedCents: number; refundedCents: number; netCents: number; count: number; expectedCents: number }
}

export function apiPayments(limit = 100) {
  return apiGet<PaymentRecord[]>('/api/payments?limit=' + limit)
}

export interface RefundResult extends PaymentRecord {
  creditNote?: { id: string; number: number; year: number; totalTtcCents: number; vatCents: number } | null
}

export function apiRefundPayment(id: string, amountCents?: number, reason?: string) {
  return apiSend<RefundResult>('/api/payments/' + id + '/refund', 'POST', {
    ...(amountCents == null ? {} : { amountCents }),
    ...(reason ? { reason } : {}),
  })
}

export interface ReconciliationMethod {
  capturedCents: number
  refundedCents: number
  netCents: number
  count: number
}

export interface Reconciliation {
  date: string
  from: string
  to: string
  payments: {
    count: number
    capturedCents: number
    refundedCents: number
    netCents: number
    byMethod: Record<string, ReconciliationMethod>
  }
  creditNotes: { count: number; totalTtcCents: number }
  terminal?: {
    available: boolean
    grossCents?: number
    refundedCents?: number
    netCents?: number
    feeCents?: number
    error?: string
  }
  cashShifts: {
    count: number
    openShifts: number
    countedCents: number
    expectedCents: number
    varianceCents: number
    shifts: {
      id: string
      openedAt: string
      closedAt?: string | null
      openingFloatCents: number
      countedCents?: number | null
      expectedCents?: number | null
      varianceCents?: number | null
    }[]
  }
  closure: { periodKey: string; closedAt: string; closedBy?: string | null } | null
}

export interface CreditNoteRecord {
  id: string
  number: number
  year: number
  receiptId: string
  receiptNumber?: number | null
  receiptYear?: number | null
  sessionId: string
  tableNumber?: number | null
  items: {
    description: string
    quantity: number
    unitPrice: number
    totalCents: number
    vatRatePercent?: number | null
    vatAmountCents?: number | null
  }[]
  subtotalHtCents: number
  vatCents: number
  totalTtcCents: number
  reason?: string | null
  createdBy?: string | null
  createdAt: string
}

export function apiCreditNotes(limit = 50) {
  return apiGet<CreditNoteRecord[]>('/api/credit-notes?limit=' + limit)
}

export function apiReconciliation(date: string) {
  return apiGet<Reconciliation>('/api/reports/reconciliation?date=' + encodeURIComponent(date))
}

export function apiDayClose(date: string) {
  return apiSend<{ periodKey: string }>('/api/reports/day-close', 'POST', { date })
}

export function paymentsExportUrl(from: string, to: string) {
  return '/api/reports/payments/export?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)
}

export function apiCurrentCashShift() {
  return apiGet<CurrentCashShift>('/api/cash-shifts/current')
}

export function apiOpenCashShift(openingFloatCents: number) {
  return apiSend<CashShift>('/api/cash-shifts/open', 'POST', { openingFloatCents })
}

export function apiCloseCashShift(id: string, body: { countedCents: number; notes?: string }) {
  return apiSend<CashShift>('/api/cash-shifts/' + id + '/close', 'POST', body)
}

export function apiCashShifts() {
  return apiGet<CashShift[]>('/api/cash-shifts')
}

// ---- Database backup ----
export function backupExportUrl() {
  return '/api/admin/backup/export'
}

export interface BackupImportResult {
  ok?: boolean
  error?: string
  missing?: string[]
  message?: string
  sizeBytes?: number
  migrations?: { code: number; output: string }
  disconnected?: boolean
}

export async function apiImportBackup(file: File): Promise<{ ok: boolean; status: number; data?: BackupImportResult }> {
  try {
    const body = await file.arrayBuffer()
    const res = await csrfFetch('/api/admin/backup/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body,
    })
    const data = (await res.json().catch(() => undefined)) as BackupImportResult | undefined
    if (res.status === 401) notifyUnauthorized()
    return { ok: res.ok, status: res.status, data }
  } catch (err) {
    return { ok: false, status: 0, data: { error: 'network_error', message: err instanceof Error ? err.message : 'network error' } }
  }
}

// ---- Public (player / status) ----
export interface PublicTable {
  number: number
  status: string
  startedAt?: string | null
  numberOfPlayers?: number
  lookingForPlayersCount?: number
  lookingForPlayersUpTo?: boolean
  typeName?: string
  typeIcon?: string | null
  typeBackground?: string | null
  typeBackgroundOpacity?: number | null
  typeHourlyRateCents?: number | null
}

export interface PublicTableDetail {
  table: { number: number; name?: string; type?: string; icon?: string | null }
  session?: { startedAt: string; numberOfPlayers?: number; lookingForPlayersCount?: number | null; lookingForPlayersUpTo?: boolean } | null
  tableCharge?: number
  items?: { description: string; quantity: number; unitPrice: number; totalCents: number }[]
  totalCents?: number
  pendingOrders?: { totalCents: number; items: { quantity: number; description: string }[] }[]
}

export function apiPublicTables() {
  return apiGet<PublicTable[]>('/api/public/tables')
}

export function apiPublicWaitlistSummary() {
  return apiGet<PublicWaitlistSummary>('/api/public/waitlist')
}

export function apiPublicTable(number: string, pin: string) {
  return apiGet<PublicTableDetail>('/api/public/table/' + number + '?pin=' + encodeURIComponent(pin))
}

export function apiPlaceOrder(tableNumber: string, pin: string, items: { drinkId: string; quantity: number }[]) {
  return apiSend('/api/public/table/' + tableNumber + '/order', 'POST', { pin, items })
}

export function apiSetTableLookingForPlayers(tableNumber: string, pin: string, count: number, upTo: boolean) {
  return apiSend('/api/public/table/' + tableNumber + '/looking-for-players', 'POST', { pin, count, upTo })
}

export function apiCancelTableLookingForPlayers(tableNumber: string, pin: string) {
  return apiSend('/api/public/table/' + tableNumber + '/looking-for-players/cancel', 'POST', { pin })
}

export function apiFulfillTableLookingForPlayers(tableNumber: string, pin: string, subscribersAdded: number, nonSubscribersAdded: number) {
  return apiSend('/api/public/table/' + tableNumber + '/looking-for-players/fulfill', 'POST', { pin, subscribersAdded, nonSubscribersAdded })
}
