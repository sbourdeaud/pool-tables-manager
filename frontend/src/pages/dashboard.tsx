import * as React from 'react'
import { Link } from 'react-router-dom'
import { User, Plus, Minus, ArrowLeftRight, Beer, Play, Wrench, Trash2, Bell, Check, X, CheckCircle2, GripVertical, ChevronDown, Search, UserPlus, Lock, Rows3, PanelTop, Pencil, Clapperboard } from 'lucide-react'
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, horizontalListSortingStrategy, rectSortingStrategy, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { restrictToHorizontalAxis, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  apiAddTabItem,
  apiCancelSession,
  apiCancelSessionPlayerSearch,
  apiCancelWaitlistEntry,
  apiDeleteTable,
  apiDrinks,
  apiFulfillSessionPlayerSearch,
  apiFulfillOrder,
  apiCancelOrder,
  apiPendingOrders,
  apiRemoveTabItem,
  apiSaveTableArrangement,
  apiSeatWaitlistEntry,
  apiSessionDetail,
  apiSessions,
  apiSetTableStatus,
  apiStartSession,
  apiTableTypes,
  apiTables,
  apiTransferSession,
  apiUpdateSession,
  apiWaitlist,
  type Drink,
  type PendingOrder,
  type SessionRow,
  type TableRow,
  type TableType,
  type WaitlistEntry,
} from '@/lib/api'
import { buildQrSvg, tableSessionUrl } from '@/lib/qr'
import { CheckoutDialog } from '@/components/checkout-dialog'
import { TableTypeIcon } from '@/components/type-icon'
import { DRINK_CATEGORIES, groupDrinks, type DrinkCategory } from '@/lib/menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { SettlementDialog } from '@/components/settlement-dialog'
import { playNewOrderChime, playPoolBallSound } from '@/lib/audio'
import { useI18n } from '@/lib/i18n'
import { chargedHours, elapsedDuration, money, minutesAgo } from '@/lib/format'
import { formatWaitTime } from '@/lib/waitlist-format'
import { lookingForPlayersLabel } from '@/lib/player-search'
import { useSettings } from '@/components/settings/settings-context'
import { ConfirmDialog } from '@/components/settings/confirm-dialog'
import { useDashboardEdit } from '@/lib/dashboard-edit'
import { addTable, arrangementChanged, arrangementRequest, computeNumbers, createDraft, moveTable, moveType, removeTable, setReleased, type DraftTable, type TableDraft } from '@/lib/table-arrangement'
import { useToast } from '@/components/toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn, tableBackgroundStyle } from '@/lib/utils'
import { showsTableAnimation, TableBackgroundVideo, usePrefersReducedMotion } from '@/components/table-background-video'

const PALETTE = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#e11d48', '#06b6d4']

function hashColor(str: string) {
  let h = 0
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h) + str.charCodeAt(i)
    h |= 0
  }
  return PALETTE[Math.abs(h) % PALETTE.length]
}


type DialogState =
  | { kind: 'start'; table: TableRow; waitlistEntry?: WaitlistEntry }
  | { kind: 'drink'; session: SessionRow }
  | { kind: 'transfer'; session: SessionRow }
  | { kind: 'checkout'; session: SessionRow }
  | { kind: 'cancel'; session: SessionRow }
  | { kind: 'settle'; session: SessionRow }
  | { kind: 'add-player'; session: SessionRow }
  | { kind: 'fulfill-player-search'; session: SessionRow }
  | { kind: 'qr'; tableNumber: number; pin?: string }
  | null

export function DashboardPage() {
  const { settings, save: saveSetting } = useSettings()
  const { toast } = useToast()
  const { t } = useI18n()
  const currency = settings.currency || localStorage.getItem('currency') || '$'
  const reducedMotion = usePrefersReducedMotion()
  const animationsSetting = settings.table_animations === 'true'
  const animations = animationsSetting && !reducedMotion
  const [types, setTypes] = React.useState<TableType[]>([])
  const [tables, setTables] = React.useState<TableRow[]>([])
  const [sessions, setSessions] = React.useState<SessionRow[]>([])
  const [totals, setTotals] = React.useState<Record<string, number>>({})
  const [orders, setOrders] = React.useState<PendingOrder[]>([])
  const [waitlistEntries, setWaitlistEntries] = React.useState<WaitlistEntry[]>([])
  const [now, setNow] = React.useState(Date.now())
  const [loading, setLoading] = React.useState(true)
  const [dialog, setDialog] = React.useState<DialogState>(null)
  const seenOrders = React.useRef<Set<string> | null>(null)

  const load = React.useCallback(async () => {
    const [tablesRes, typesRes, sessionsRes] = await Promise.all([apiTables(), apiTableTypes(), apiSessions()])
    const active = (sessionsRes.data || []).filter((s) => s.status === 'active')
    if (tablesRes.ok && tablesRes.data) setTables(tablesRes.data)
    if (typesRes.ok && typesRes.data) setTypes(typesRes.data)
    if (sessionsRes.ok && sessionsRes.data) setSessions(sessionsRes.data)
    const details = await Promise.all(active.map((s) => apiSessionDetail(s.id)))
    const nextTotals: Record<string, number> = {}
    details.forEach((d, i) => {
      if (d.ok && d.data) nextTotals[active[i].id] = d.data.totalCents || 0
    })
    setTotals(nextTotals)
    setLoading(false)
    return tablesRes.ok && typesRes.ok && sessionsRes.ok
      ? { tables: tablesRes.data || [], types: typesRes.data || [], sessions: sessionsRes.data || [] }
      : null
  }, [])

  const loadOrders = React.useCallback(async () => {
    const result = await apiPendingOrders()
    if (!result.ok || !result.data) return
    const ids = new Set(result.data.map((o) => o.id))
    if (seenOrders.current === null) {
      seenOrders.current = ids
    } else {
      const hasNew = [...ids].some((id) => !seenOrders.current!.has(id))
      seenOrders.current = ids
      if (hasNew) playNewOrderChime()
    }
    setOrders(result.data)
  }, [])

  const loadWaitlist = React.useCallback(async () => {
    const result = await apiWaitlist()
    if (result.ok && Array.isArray(result.data?.entries)) setWaitlistEntries(result.data.entries)
  }, [])

  const removeWaitlistEntry = async (entry: WaitlistEntry) => {
    const result = await apiCancelWaitlistEntry(entry.id)
    if (!result.ok) {
      toast({ title: t('Failed to remove party'), variant: 'error' })
      return
    }
    toast({ title: t('Party removed from waitlist') })
    await loadWaitlist()
  }

  React.useEffect(() => {
    void load()
    void loadOrders()
    void loadWaitlist()
  }, [load, loadOrders, loadWaitlist])

  React.useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    const refresh = window.setInterval(() => void load(), 15000)
    const pollOrders = window.setInterval(() => void loadOrders(), 10000)
    const pollWaitlist = window.setInterval(() => void loadWaitlist(), 30000)
    return () => {
      window.clearInterval(tick)
      window.clearInterval(refresh)
      window.clearInterval(pollOrders)
      window.clearInterval(pollWaitlist)
    }
  }, [load, loadOrders, loadWaitlist])

  const activeSessionFor = (tableId: string) => sessions.find((s) => s.tableId === tableId && s.status === 'active')

  const finishAction = async (message: string) => {
    toast({ title: message })
    setDialog(null)
    await load()
  }

  const renderTile = (tb: TableRow, type: TableType) => {
    const session = activeSessionFor(tb.id)
    return (
      <TableTile
        key={tb.id}
        table={tb}
        type={type}
        session={session}
        totalCents={session ? totals[session.id] : undefined}
        now={now}
        currency={currency}
        animations={animations}
        onStart={() => setDialog({ kind: 'start', table: tb })}
        onAddDrink={(s) => setDialog({ kind: 'drink', session: s })}
        onTransfer={(s) => setDialog({ kind: 'transfer', session: s })}
        onQr={(pin) => setDialog({ kind: 'qr', tableNumber: tb.number, pin })}
        onCheckout={(s) => setDialog({ kind: 'checkout', session: s })}
        onCancel={(s) => setDialog({ kind: 'cancel', session: s })}
        onSettle={(s) => setDialog({ kind: 'settle', session: s })}
        onAddPlayer={(s) => setDialog({ kind: 'add-player', session: s })}
        onFulfillPlayerSearch={(s) => setDialog({ kind: 'fulfill-player-search', session: s })}
        onCancelPlayerSearch={async (s) => {
          const result = await apiCancelSessionPlayerSearch(s.id)
          if (!result.ok) {
            toast({ title: t('Failed to cancel player request'), description: result.error || `Error ${result.status}`, variant: 'error' })
            return
          }
          toast({ title: t('Player request canceled') })
          await load()
        }}
        onMaintenance={async () => {
          const result = await apiSetTableStatus(tb.id, 'maintenance')
          if (!result.ok) toast({ title: 'Failed to update table', variant: 'error' })
          await load()
        }}
        onDelete={async () => {
          const result = await apiDeleteTable(tb.id)
          if (!result.ok) toast({ title: 'Failed to delete table', variant: 'error' })
          await load()
        }}
      />
    )
  }

  const typeOrder = React.useMemo<string[]>(() => {
    try {
      const value = JSON.parse(settings.table_type_order || '[]')
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
    } catch {
      return []
    }
  }, [settings.table_type_order])

  const groups = React.useMemo(() => {
    const rank = (name: string) => {
      const index = typeOrder.indexOf(name)
      return index === -1 ? Number.MAX_SAFE_INTEGER : index
    }
    return types
      .map((type) => ({
        type,
        tables: tables
          .filter((tb) => tb.tableTypeId === type.id && tb.status !== 'maintenance')
          .sort((a, b) => a.number - b.number),
      }))
      .sort((a, b) => rank(a.type.name_en) - rank(b.type.name_en))
  }, [types, tables, typeOrder])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const names = groups.map((g) => g.type.name_en)
    const from = names.indexOf(String(active.id))
    const to = names.indexOf(String(over.id))
    if (from === -1 || to === -1) return
    const next = names.slice()
    next.splice(to, 0, next.splice(from, 1)[0])
    const allNames = types.map((t) => t.name_en)
    const merged = [...next, ...allNames.filter((n) => !next.includes(n))]
    void saveSetting('table_type_order', JSON.stringify(merged))
  }

  const layout = settings.dashboard_layout === 'tabs' ? 'tabs' : 'sections'
  const [collapsedTypes, setCollapsedTypes] = React.useState<string[]>(() => {
    try {
      const value = JSON.parse(localStorage.getItem('dashboard_collapsed_types') || '[]')
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
    } catch {
      return []
    }
  })
  const [activeTab, setActiveTab] = React.useState('')
  React.useEffect(() => {
    if (groups.length > 0 && !groups.some((g) => g.type.name_en === activeTab)) {
      setActiveTab(groups[0].type.name_en)
    }
  }, [groups, activeTab])
  const toggleCollapsed = (name: string) => {
    setCollapsedTypes((prev) => {
      const next = prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
      localStorage.setItem('dashboard_collapsed_types', JSON.stringify(next))
      return next
    })
  }

  // ---- Edit mode (toggled from the header) ----
  const edit = useDashboardEdit()
  const editing = edit.editing
  const [draft, setDraft] = React.useState<TableDraft | null>(null)
  const [draftLayout, setDraftLayout] = React.useState<'tabs' | 'sections'>(layout)
  const [draftAnimations, setDraftAnimations] = React.useState(animationsSetting)

  const sortTypes = React.useCallback((list: TableType[]) => {
    const rank = (name: string) => {
      const index = typeOrder.indexOf(name)
      return index === -1 ? Number.MAX_SAFE_INTEGER : index
    }
    return list.slice().sort((a, b) => rank(a.name_en) - rank(b.name_en))
  }, [typeOrder])

  React.useEffect(() => {
    if (!editing) {
      setDraft(null)
      return
    }
    let cancelled = false
    void load().then((fresh) => {
      if (cancelled) return
      if (!fresh) {
        toast({ title: t('Failed to load tables'), variant: 'error' })
        edit.cancel()
        return
      }
      const occupied = new Set(fresh.sessions.filter((s) => s.status === 'active').map((s) => s.tableId))
      setDraft(createDraft(fresh.tables, sortTypes(fresh.types).map((type) => type.id), occupied))
      setDraftLayout(layout)
      setDraftAnimations(animationsSetting)
    })
    return () => { cancelled = true }
    // Only (re)build the draft when edit mode starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing])

  const saveEdits = async (): Promise<boolean> => {
    if (!draft) return true
    if (arrangementChanged(draft)) {
      const result = await apiSaveTableArrangement(arrangementRequest(draft))
      if (!result.ok) {
        if (result.status === 409) {
          toast({
            title: t('Tables changed while you were editing'),
            description: result.error === 'table_occupied'
              ? t('A session started on a table you changed. Your changes were not saved; please make them again.')
              : t('Your changes were not saved; please make them again.'),
            variant: 'error',
          })
          await load()
          return true
        }
        toast({ title: t('Failed to save table changes'), description: result.error || t('Something went wrong'), variant: 'error' })
        return false
      }
    }
    const typesById = new Map(types.map((type) => [type.id, type]))
    const names = draft.typeIds.map((id) => typesById.get(id)?.name_en).filter((name): name is string => Boolean(name))
    const currentNames = sortTypes(types).map((type) => type.name_en)
    if (names.join('\u0000') !== currentNames.join('\u0000')) {
      const merged = [...names, ...types.map((type) => type.name_en).filter((name) => !names.includes(name))]
      if (!(await saveSetting('table_type_order', JSON.stringify(merged)))) return false
    }
    if (draftLayout !== layout && !(await saveSetting('dashboard_layout', draftLayout))) return false
    if (draftAnimations !== animationsSetting && !(await saveSetting('table_animations', String(draftAnimations)))) return false
    toast({ title: t('Table changes saved') })
    await load()
    return true
  }
  const saveRef = React.useRef(saveEdits)
  saveRef.current = saveEdits
  const { register: registerEdit } = edit
  React.useEffect(() => registerEdit({ save: () => saveRef.current() }), [registerEdit])

  const draftNumbers = React.useMemo(() => (draft ? computeNumbers(draft) : new Map<string, number>()), [draft])
  const typesById = React.useMemo(() => new Map(types.map((type) => [type.id, type])), [types])
  const editGroups = React.useMemo(() => (draft
    ? draft.typeIds.flatMap((id) => {
      const type = typesById.get(id)
      return type ? [{ type, tables: draft.byType[id] || [] }] : []
    })
    : []), [draft, typesById])
  const inEditMode = editing && draft !== null
  const viewLayout = inEditMode ? draftLayout : layout
  const viewGroups: { type: TableType; count: number; occupied: number }[] = inEditMode
    ? editGroups.map(({ type, tables: list }) => ({ type, count: list.length, occupied: list.filter((tb) => tb.locked).length }))
    : groups.map(({ type, tables: list }) => ({ type, count: list.length, occupied: list.filter((tb) => activeSessionFor(tb.id)).length }))

  const handleTypeDragEnd = (event: DragEndEvent) => {
    if (!inEditMode) return handleDragEnd(event)
    const { active, over } = event
    if (!over || active.id === over.id) return
    const byName = new Map(types.map((type) => [type.name_en, type.id]))
    const from = byName.get(String(active.id))
    const to = byName.get(String(over.id))
    if (from && to) setDraft((current) => current && moveType(current, from, to))
  }

  const renderTypeBody = (type: TableType, groupTables: TableRow[]) => {
    if (inEditMode && draft) {
      const list = draft.byType[type.id] || []
      return (
        <EditableTableGrid
          type={type}
          tables={list}
          numbers={draftNumbers}
          animations={draftAnimations && !reducedMotion}
          onMove={(fromKey, toKey) => setDraft((current) => current && moveTable(current, type.id, fromKey, toKey))}
          onAdd={() => setDraft((current) => current && addTable(current, type.id))}
          onRemove={(key) => setDraft((current) => current && removeTable(current, key))}
          onRelease={(key, released) => setDraft((current) => current && setReleased(current, key, released))}
        />
      )
    }
    return (
      <>
        <TableTypeWaitlist
          type={type}
          entries={waitlistEntries.filter((entry) => entry.tableTypeId === type.id)}
          availableTables={groupTables.filter((table) => table.status === 'available' && !activeSessionFor(table.id))}
          now={now}
          onSeat={(entry, table) => setDialog({ kind: 'start', table, waitlistEntry: entry })}
          onRemove={(entry) => void removeWaitlistEntry(entry)}
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{groupTables.map((tb) => renderTile(tb, type))}</div>
      </>
    )
  }
  const tablesOf = (typeId: string) => groups.find((group) => group.type.id === typeId)?.tables || []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('Tables')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('Live view of sessions, tabs and pending drink orders.')}
          </p>
        </div>
      </div>

      {editing && (
        <Card className="border-primary/40 bg-primary/[0.05]">
          <CardContent className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-2 text-sm font-bold"><Pencil className="h-4 w-4" /> {t('Edit mode')}</h2>
              <p className="text-xs text-muted-foreground">
                {t('Add, remove or drag tables to reorder them; numbers update automatically. Occupied tables keep their number. Press Done to save.')}
              </p>
            </div>
            <div className="inline-flex rounded-md border bg-background p-0.5" role="group" aria-label={t('Dashboard layout')}>
              <Button size="sm" variant={draftLayout === 'sections' ? 'secondary' : 'ghost'} aria-pressed={draftLayout === 'sections'} onClick={() => setDraftLayout('sections')} disabled={!inEditMode}>
                <Rows3 /> {t('Single list')}
              </Button>
              <Button size="sm" variant={draftLayout === 'tabs' ? 'secondary' : 'ghost'} aria-pressed={draftLayout === 'tabs'} onClick={() => setDraftLayout('tabs')} disabled={!inEditMode}>
                <PanelTop /> {t('Tabs')}
              </Button>
            </div>
            <Button
              size="sm"
              variant={draftAnimations ? 'secondary' : 'outline'}
              aria-pressed={draftAnimations}
              title={t('Occupied tables that use a built-in top-down table background show a short looping game animation, on the dashboard and the public status board. Devices set to reduce motion keep the still image.')}
              onClick={() => setDraftAnimations((on) => !on)}
              disabled={!inEditMode}
            >
              <Clapperboard /> {draftAnimations ? t('Animations on') : t('Animations off')}
            </Button>
            <Button size="sm" variant="outline" onClick={edit.cancel} disabled={edit.saving}>
              <X /> {t('Cancel')}
            </Button>
          </CardContent>
        </Card>
      )}

      {orders.length > 0 && (
        <PendingOrdersPanel
          orders={orders}
          currency={currency}
          onChanged={loadOrders}
        />
      )}

      {loading ? (
        <div className="grid gap-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <Card key={i} className="h-40 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            {t('No tables configured yet. Add table types and tables under Admin → Table Types & Inventory.')}
          </CardContent>
        </Card>
      ) : viewLayout === 'tabs' ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToHorizontalAxis]} onDragEnd={handleTypeDragEnd}>
          <SortableContext items={viewGroups.map((g) => g.type.name_en)} strategy={horizontalListSortingStrategy}>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="group-data-[orientation=horizontal]/tabs:h-auto h-auto w-full justify-start gap-1 overflow-x-auto overflow-y-hidden rounded-lg bg-muted/40 p-1">
                {viewGroups.map(({ type, count, occupied }) => (
                  <SortableTabTrigger
                    key={type.id}
                    id={type.name_en}
                    name={type.name_en}
                    icon={type.icon}
                    count={count}
                    occupied={occupied}
                  />
                ))}
              </TabsList>
              {viewGroups.map(({ type }) => (
                <TabsContent key={type.id} value={type.name_en} className="mt-3 space-y-3">
                  {renderTypeBody(type, tablesOf(type.id))}
                </TabsContent>
              ))}
            </Tabs>
          </SortableContext>
        </DndContext>
      ) : (
        <>
          <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1" role="navigation" aria-label="Table types">
            {viewGroups.map(({ type, count }) => (
              <button
                key={type.id}
                type="button"
                onClick={() => {
                  if (collapsedTypes.includes(type.name_en)) toggleCollapsed(type.name_en)
                  document.getElementById(`type-${type.name_en.replace(/\s+/g, '-')}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-semibold shadow-sm transition-colors hover:bg-accent"
                title={`Jump to ${type.name_en}`}
              >
                <TableTypeIcon icon={type.icon} className="h-4 w-4" />
                {type.name_en}
                <span className="text-muted-foreground">{count}</span>
              </button>
            ))}
          </div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleTypeDragEnd}>
            <SortableContext items={viewGroups.map((g) => g.type.name_en)} strategy={verticalListSortingStrategy}>
              {viewGroups.map(({ type, count }) => {
                const collapsed = collapsedTypes.includes(type.name_en)
                return (
                  <SortableTypeSection key={type.id} id={type.name_en} name={type.name_en}>
                    {(handle) => (
                      <>
                        <div id={`type-${type.name_en.replace(/\s+/g, '-')}`} className="flex scroll-mt-20 items-center gap-3">
                          {handle}
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold text-white"
                            style={{ background: hashColor(type.name_en) }}
                          >
                            <TableTypeIcon icon={type.icon} className="h-5 w-5" />
                            {type.name_en}
                          </span>
                          <span className="text-sm text-muted-foreground">
                            {count} {count === 1 ? t('table') : t('tables')}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="ml-auto h-7 w-7"
                            aria-label={collapsed ? t('Expand section') : t('Collapse section')}
                            onClick={() => toggleCollapsed(type.name_en)}
                          >
                            <ChevronDown className={cn('h-4 w-4 transition-transform', collapsed && '-rotate-90')} />
                          </Button>
                        </div>
                        <Collapsible open={!collapsed}>
                          <CollapsibleContent className="space-y-3">
                            {renderTypeBody(type, tablesOf(type.id))}
                          </CollapsibleContent>
                        </Collapsible>
                      </>
                    )}
                  </SortableTypeSection>
                )
              })}
            </SortableContext>
          </DndContext>
        </>
      )}

      <StartSessionDialog
        state={dialog}
        onClose={() => setDialog(null)}
        onWaitlistUpdated={loadWaitlist}
        onStarted={() => void finishAction(t('Session started'))}
      />
      <AddDrinkDialog
        state={dialog}
        currency={currency}
        onClose={() => setDialog(null)}
        onDone={() => void finishAction('Items added to tab')}
      />
      <TransferDialog
        state={dialog}
        tables={tables}
        sessions={sessions}
        onClose={() => setDialog(null)}
        onDone={() => void finishAction(t('Session transferred'))}
      />
      {dialog?.kind === 'cancel' && (
        <CancelSessionDialog
          session={dialog.session}
          onClose={() => setDialog(null)}
          onRefresh={async () => { await Promise.all([load(), loadOrders(), loadWaitlist()]) }}
        />
      )}
      <QrDialog state={dialog} onClose={() => setDialog(null)} />
      <CheckoutDialog
        open={dialog?.kind === 'checkout'}
        sessionId={dialog?.kind === 'checkout' ? dialog.session.id : null}
        numberOfPlayers={dialog?.kind === 'checkout' ? dialog.session.numberOfPlayers || 1 : 1}
        onClose={() => setDialog(null)}
        onDone={() => void load()}
      />
      <AddPlayerDialog
        state={dialog}
        onClose={() => setDialog(null)}
        onDone={() => { setDialog(null); void load() }}
      />
      <FulfillPlayerSearchDialog
        state={dialog}
        onClose={() => setDialog(null)}
        onDone={() => { setDialog(null); void load() }}
      />
      <SettlementDialog
        open={dialog?.kind === 'settle'}
        sessionId={dialog?.kind === 'settle' ? dialog.session.id : null}
        numberOfPlayers={dialog?.kind === 'settle' ? dialog.session.numberOfPlayers || 1 : 1}
        onClose={() => setDialog(null)}
        onDone={() => void load()}
      />
    </div>
  )
}

function TableTypeWaitlist({ type, entries, availableTables, now, onSeat, onRemove }: { type: TableType; entries: WaitlistEntry[]; availableTables: TableRow[]; now: number; onSeat: (entry: WaitlistEntry, table: TableRow) => void; onRemove: (entry: WaitlistEntry) => void }) {
  const { t } = useI18n()
  if (entries.length === 0 && availableTables.length > 0) return null
  return (
    <section className="space-y-2 rounded-lg border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <TableTypeIcon icon={type.icon} className="h-4 w-4" />
            {t('Waiting list')} — {type.name_en}
          </h3>
          <p className="text-xs text-muted-foreground">{t('{count} parties waiting', { count: entries.length })}</p>
        </div>
        {availableTables.length === 0 && (
          <Button asChild size="sm" variant="outline">
            <Link to={`/admin/waitlist?type=${encodeURIComponent(type.id)}`}>
              <UserPlus /> {t('Add to waiting list')}
            </Link>
          </Button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('No parties are waiting for this type.')}</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {entries.map((entry) => (
            <div key={entry.id} className="flex items-center justify-between gap-3 rounded-md bg-background px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{entry.patronName} · {t('Party of {count}', { count: entry.partySize })}</p>
                <p className="text-xs text-muted-foreground">{t('Queue #{position}', { position: entry.position || 1 })} · {t('Waiting {time}', { time: elapsedDuration(entry.createdAt, now) })}</p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <div className="text-right">
                  <p className="text-[11px] text-muted-foreground">{t('Expected wait')}</p>
                  <p className="text-sm font-semibold tabular-nums">{formatWaitTime(entry.expectedWaitMinutes ?? null, t)}</p>
                </div>
                {availableTables.length > 0 && (
                  <Button size="sm" onClick={() => onSeat(entry, availableTables[0])}>
                    <Play /> {t('Seat party')}
                  </Button>
                )}
                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => onRemove(entry)} aria-label={t('Remove from waiting list')}>
                  <X />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function SortableTypeSection({ id, name, children }: { id: string; name: string; children: (handle: React.ReactNode) => React.ReactNode }) {
  const { t } = useI18n()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, data: { name } })
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.85 : undefined,
    position: isDragging ? 'relative' : undefined,
  }
  return (
    <section ref={setNodeRef} style={style} className="space-y-3">
      {children(
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={t('Reorder table type')}
          title={t('Drag to reorder')}
          className="cursor-grab touch-none rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>,
      )}
    </section>
  )
}

function SortableTabTrigger({ id, name, icon, count, occupied }: { id: string; name: string; icon?: string | null; count: number; occupied: number }) {
  const { t } = useI18n()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.8 : undefined }}
      className="flex shrink-0 items-center"
    >
      <TabsTrigger value={name} className="gap-1.5 data-[state=active]:shadow-sm">
        <TableTypeIcon icon={icon} className="h-4 w-4" />
        {name}
        <span className="text-xs font-normal text-muted-foreground">{count}</span>
        {occupied > 0 && <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-label={`${occupied} occupied`} />}
      </TabsTrigger>
      {/* Drag listeners live on a separate grip: attaching them to the trigger
          swallows the tab click. */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`${t('Reorder table type')}: ${name}`}
        title={t('Drag to reorder')}
        className="ml-0.5 cursor-grab touch-none rounded-md p-1 text-muted-foreground/70 transition-colors hover:bg-accent hover:text-foreground active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

function EditableTableGrid({ type, tables, numbers, animations, onMove, onAdd, onRemove, onRelease }: {
  type: TableType
  tables: DraftTable[]
  numbers: Map<string, number>
  animations: boolean
  onMove: (fromKey: string, toKey: string) => void
  onAdd: () => void
  onRemove: (key: string) => void
  onRelease: (key: string, released: boolean) => void
}) {
  const { t } = useI18n()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (over && active.id !== over.id) onMove(String(active.id), String(over.id))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={tables.map((table) => table.key)} strategy={rectSortingStrategy}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tables.map((table) => (
            <EditableTableTile
              key={table.key}
              animations={animations}
              table={table}
              type={type}
              number={numbers.get(table.key) ?? 0}
              onRemove={() => onRemove(table.key)}
              onRelease={(released) => onRelease(table.key, released)}
            />
          ))}
          <button
            type="button"
            onClick={onAdd}
            aria-label={t('Add a {type} table', { type: type.name_en })}
            title={t('Add a {type} table', { type: type.name_en })}
            className="flex min-h-36 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-muted-foreground/30 bg-muted/40 text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted hover:text-foreground"
          >
            <Plus className="h-8 w-8" />
            <span className="text-xs font-semibold">{t('Add table')}</span>
          </button>
        </div>
      </SortableContext>
    </DndContext>
  )
}

function EditableTableTile({ table, type, number, animations, onRemove, onRelease }: {
  animations: boolean
  table: DraftTable
  type: TableType
  number: number
  onRemove: () => void
  onRelease: (released: boolean) => void
}) {
  const { t } = useI18n()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: table.key, disabled: table.locked })
  const occupied = table.locked
  const inMaintenance = table.status === 'maintenance' && !table.released
  // Occupied (locked) tiles preview the table animation setting being edited.
  const animated = showsTableAnimation(animations, type.background, occupied && !inMaintenance)
  const backgroundStyle = tableBackgroundStyle(type.background, type.backgroundOpacity, occupied, animated)
  const renumbered = table.originalNumber != null && table.originalNumber !== number
  // Keep clicks and key presses on the tile's buttons from starting a drag.
  const stopDrag = { onPointerDown: (event: React.PointerEvent) => event.stopPropagation(), onKeyDown: (event: React.KeyboardEvent) => event.stopPropagation() }
  const status = !table.id ? t('New') : occupied ? t('Occupied') : inMaintenance ? t('Maintenance') : t('Available')
  const removeButton = (
    <Button
      type="button"
      size="icon"
      variant="outline"
      className="absolute right-1.5 top-1.5 h-6 w-6 rounded-full bg-background/80 text-muted-foreground hover:text-destructive"
      aria-label={t('Remove table #{number}', { number })}
      title={t('Remove table')}
      {...stopDrag}
    >
      <Minus className="h-3.5 w-3.5" />
    </Button>
  )
  return (
    <Card
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-roledescription={table.locked ? undefined : t('Draggable table')}
      style={{ ...backgroundStyle, transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined, opacity: isDragging ? 0.85 : undefined }}
      className={cn(
        'relative flex min-h-36 flex-col gap-2 border-l-4 p-4',
        table.locked ? 'cursor-not-allowed' : 'cursor-grab touch-none active:cursor-grabbing',
        inMaintenance
          ? 'border-l-amber-500/70 bg-gradient-to-b from-amber-500/10 to-amber-600/[0.06]'
          : occupied
            ? 'border-l-red-500/70 bg-gradient-to-b from-red-500/10 to-red-600/[0.06]'
            : 'border-l-emerald-500/70 bg-gradient-to-b from-emerald-500/10 to-emerald-600/[0.06]',
        !table.id && 'border-dashed',
        backgroundStyle && 'text-white',
        animated && 'isolate',
      )}
    >
      {animated && <TableBackgroundVideo background={type.background} opacity={type.backgroundOpacity} occupied />}
      {table.locked ? (
        <span className="absolute right-2 top-2 text-muted-foreground" title={t('Occupied tables cannot be moved or removed')}>
          <Lock className="h-4 w-4" aria-label={t('Occupied tables cannot be moved or removed')} />
        </span>
      ) : table.id ? (
        // React events from the dialog portal bubble to the tile: stop them before they reach the drag listeners.
        <span {...stopDrag}>
          <ConfirmDialog
            trigger={removeButton}
            title={t('Remove table #{number}?', { number })}
            description={t('The table will be removed from the venue when you save your changes.')}
            confirmLabel={t('Remove table')}
            onConfirm={onRemove}
          />
        </span>
      ) : (
        React.cloneElement(removeButton, { onClick: onRemove })
      )}
      <div className="flex items-center gap-2 pr-7">
        {!table.locked && <GripVertical className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />}
        <span className="text-lg font-extrabold">#{number}</span>
        {renumbered && <span className="text-xs opacity-70">{t('was #{number}', { number: table.originalNumber! })}</span>}
      </div>
      <span className={cn('w-fit rounded-md bg-background/70 px-2 py-1 text-xs font-semibold', backgroundStyle && 'bg-black/70 text-white')}>{status}</span>
      {table.status === 'maintenance' && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={cn('mt-auto w-full', backgroundStyle && 'text-foreground')}
          onClick={() => onRelease(!table.released)}
          {...stopDrag}
        >
          <Wrench /> {table.released ? t('Keep in maintenance') : t('Remove from maintenance')}
        </Button>
      )}
    </Card>
  )
}

function PendingOrdersPanel({ orders, currency, onChanged }: { orders: PendingOrder[]; currency: string; onChanged: () => Promise<void> }) {
  const { toast } = useToast()
  const { t } = useI18n()

  const act = async (order: PendingOrder, fulfill: boolean) => {
    const result = fulfill ? await apiFulfillOrder(order.id) : await apiCancelOrder(order.id)
    if (!result.ok) toast({ title: 'Failed to update order', variant: 'error' })
    await onChanged()
  }

  return (
    <Card className="border-amber-500/40 bg-amber-500/[0.06]">
      <CardContent className="space-y-3 p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <Bell className="h-4 w-4 text-amber-600" /> {t('Pending Orders ({count})', { count: orders.length })}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {orders.map((order) => (
            <div key={order.id} className="space-y-2 rounded-lg border bg-card p-3">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>{t('Table #{number}', { number: order.tableNumber ?? '?' })}</span>
                <span className="text-xs font-normal text-muted-foreground">{minutesAgo(order.createdAt)}</span>
              </div>
              <p className="text-sm">{order.items.map((i) => `${i.quantity} × ${i.description}`).join(', ')}</p>
              <p className="text-xs text-muted-foreground">{money(order.totalCents, currency)}</p>
              <div className="flex gap-2 pt-1">
                <Button size="sm" className="flex-1" onClick={() => void act(order, true)}>
                  <Check /> {t('Fulfilled')}
                </Button>
                <Button size="sm" variant="outline" className="flex-1" onClick={() => void act(order, false)}>
                  <X /> {t('Cancel')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

interface TableTileProps {
  table: TableRow
  type: TableType
  session?: SessionRow
  totalCents?: number
  now: number
  currency: string
  animations: boolean
  onStart: () => void
  onAddDrink: (session: SessionRow) => void
  onTransfer: (session: SessionRow) => void
  onCheckout: (session: SessionRow) => void
  onCancel: (session: SessionRow) => void
  onSettle: (session: SessionRow) => void
  onQr: (pin?: string) => void
  onAddPlayer: (session: SessionRow) => void
  onFulfillPlayerSearch: (session: SessionRow) => void
  onCancelPlayerSearch: (session: SessionRow) => Promise<void>
  onMaintenance: () => Promise<void>
  onDelete: () => Promise<void>
}

function TableTile(props: TableTileProps) {
  const { t } = useI18n()
  const { table, session, totalCents, now, currency, type } = props
  const occupied = Boolean(session)
  const start = session?.startedAt
  const maintenanceDue =
    type.maxUsedHours != null && type.maxUsedHours > 0 && ((table.usedSinceMaintenanceSeconds || 0) + (start ? (now - new Date(start).getTime()) / 1000 : 0)) >= type.maxUsedHours * 3600

  const qrSvg = occupied ? buildQrSvg(tableSessionUrl(table.number, session!.pin), 4, 2) : ''
  const animated = showsTableAnimation(props.animations, type.background, occupied)
  const backgroundStyle = tableBackgroundStyle(type.background, type.backgroundOpacity, occupied, animated)

  return (
    <Card
      className={cn(
        'flex flex-col gap-3 border-l-4 p-4',
        occupied
          ? 'border-l-red-500/70 bg-gradient-to-b from-red-500/10 to-red-600/[0.06]'
          : 'border-l-emerald-500/70 bg-gradient-to-b from-emerald-500/10 to-emerald-600/[0.06]',
        backgroundStyle && 'text-white [&_button]:[text-shadow:none]',
        animated && 'relative isolate',
      )}
      style={backgroundStyle}
    >
      {animated && <TableBackgroundVideo background={type.background} opacity={type.backgroundOpacity} occupied={occupied} />}
      <div className="flex items-center justify-between">
        <div className="text-lg font-extrabold">
          #{table.number}
          {session?.pin && <span className="ml-2 font-mono text-sm font-bold opacity-70">({session.pin})</span>}
        </div>
        <span className={cn('rounded-md bg-background/70 px-2 py-1 text-xs font-semibold capitalize', backgroundStyle && 'bg-black/70 text-white')}>{occupied ? t('Occupied') : t(table.status)}</span>
      </div>

      {maintenanceDue && (
        <div className={cn('rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1.5 text-xs font-bold text-amber-600', backgroundStyle && 'bg-black/70 text-amber-200')}>
          {t('Maintenance due — {used}h / {max}h used', { used: (((table.usedSinceMaintenanceSeconds || 0) + (start ? (now - new Date(start).getTime()) / 1000 : 0)) / 3600).toFixed(1), max: type.maxUsedHours ?? '' })}
        </div>
      )}

      {session ? (
        <>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <User className="h-4 w-4" />
            <span>
              {session.numberOfPlayers || 1} {(session.numberOfPlayers || 1) > 1 ? t('players') : t('player')}
            </span>
            <div className="ml-auto flex items-center gap-1">
              <Button variant="outline" size="icon" className={cn('h-7 w-7', backgroundStyle && 'text-foreground')} onClick={() => props.onSettle(session)} aria-label={t('Settle player')}>
                <Minus />
              </Button>
              <Button variant="outline" size="icon" className={cn('h-7 w-7', backgroundStyle && 'text-foreground')} onClick={() => props.onAddPlayer(session)} aria-label={t('Add player')}>
                <Plus />
              </Button>
            </div>
          </div>
          {session.lookingForPlayersCount ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/10 px-2 py-1.5">
              <span className="text-xs font-semibold">
                {lookingForPlayersLabel(session.lookingForPlayersCount, Boolean(session.lookingForPlayersUpTo), t)}
              </span>
              <Button size="sm" variant="outline" className={cn('h-7 text-xs', backgroundStyle && 'text-foreground')} onClick={() => props.onFulfillPlayerSearch(session)}>
                <Check /> {t('Mark as fulfilled')}
              </Button>
              <Button size="sm" variant="outline" className={cn('h-7 text-xs', backgroundStyle && 'text-foreground')} onClick={() => void props.onCancelPlayerSearch(session)}>
                <X /> {t('Cancel request')}
              </Button>
            </div>
          ) : null}
          <div className="flex items-center justify-between text-sm">
            <span className="font-mono font-semibold tabular-nums">{elapsedDuration(start, now)}</span>
            <span className={cn('text-xs text-muted-foreground', backgroundStyle && 'text-white')}>({chargedHours(start, now)}h charged)</span>
          </div>
          <div className="flex items-center justify-between">
            <span className={cn('text-xs text-muted-foreground', backgroundStyle && 'text-white')}>{t('Open tab')}</span>
            <span className="text-sm font-bold">{totalCents != null ? money(totalCents, currency) : '—'}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Show QR code"
              onClick={() => props.onQr(session.pin)}
              className="h-14 w-14 shrink-0 overflow-hidden rounded-md bg-white p-1 shadow-sm transition-transform hover:scale-105 [&_svg]:h-full [&_svg]:w-full"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <p className={cn('text-[11px] leading-tight text-muted-foreground', backgroundStyle && 'text-white')}>Scan to track your time &amp; tab</p>
          </div>
          <div className="mt-auto flex flex-wrap gap-2 border-t pt-3">
            <Button size="sm" variant="outline" className={cn('flex-1', backgroundStyle && 'text-foreground')} onClick={() => props.onAddDrink(session)}>
              <Beer /> {t('Drink')}
            </Button>
            <Button size="sm" variant="outline" className={cn('flex-1', backgroundStyle && 'text-foreground')} onClick={() => props.onTransfer(session)}>
              <ArrowLeftRight /> {t('Transfer')}
            </Button>
            <Button size="sm" className="flex-1" onClick={() => props.onCheckout(session)}>
              <CheckCircle2 /> {t('Checkout')}
            </Button>
          </div>
          <Button size="sm" variant="destructive" className="w-full" onClick={() => props.onCancel(session)}>
            <X /> {t('Cancel session')}
          </Button>
        </>
      ) : (
        <>
          <p className={cn('text-sm text-muted-foreground', backgroundStyle && 'text-white')}>{t('Available')}</p>
          <Button className="mt-auto w-full" onClick={props.onStart}>
            <Play /> {t('Start Session')}
          </Button>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className={cn('flex-1', backgroundStyle && 'text-foreground')} onClick={() => void props.onMaintenance()}>
              <Wrench /> {t('Maintenance')}
            </Button>
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="outline" className="flex-1 text-destructive">
                  <Trash2 /> {t('Delete')}
                </Button>
              }
              title={t('Remove table #{number}?', { number: table.number })}
              description={t('The table will be removed from the venue.')}
              confirmLabel={t('Remove table')}
              onConfirm={() => void props.onDelete()}
            />
          </div>
        </>
      )}
    </Card>
  )
}

function CancelSessionDialog({ session, onClose, onRefresh }: { session: SessionRow; onClose: () => void; onRefresh: () => Promise<void> }) {
  const { t } = useI18n()
  const { toast } = useToast()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const inFlight = React.useRef(false)

  const cancel = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const result = await apiCancelSession(session.id)
      if (!result.ok) {
        const message = result.error === 'session_has_activity'
          ? 'Cancellation blocked: this session has items, orders, settlements or payments. Use checkout instead.'
          : result.error === 'session_not_active'
            ? 'This session is no longer active.'
            : result.error === 'session_not_found'
              ? 'This session was not found.'
              : 'Failed to cancel session. Please try again.'
        setError(t(message))
        if (result.status === 409 || result.status === 404) await onRefresh()
        return
      }
      toast({ title: t('Session canceled') })
      onClose()
      await onRefresh()
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !inFlight.current) onClose() }}>
      <AlertDialogContent aria-busy={busy}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('Cancel session')}</AlertDialogTitle>
          <AlertDialogDescription>{t('Session ends without checkout charge; cancellation blocked if it has items, orders, settlements or payments')}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t('Keep session')}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={busy} onClick={(event) => {
            event.preventDefault()
            void cancel()
          }}>
            {busy ? t('Canceling…') : t('Cancel session')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function AddPlayerDialog({ state, onClose, onDone }: { state: DialogState; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast()
  const { t } = useI18n()
  const open = state?.kind === 'add-player'
  const session = state?.kind === 'add-player' ? state.session : null
  const [busy, setBusy] = React.useState(false)

  const add = async (isSubscriber: boolean) => {
    if (!session) return
    setBusy(true)
    const numberOfPlayers = (session.numberOfPlayers || 1) + 1
    const subscriberCount = (session.subscriberCount || 0) + (isSubscriber ? 1 : 0)
    const result = await apiUpdateSession(session.id, { numberOfPlayers, subscriberCount })
    setBusy(false)
    if (!result.ok) {
      return toast({ title: t('Failed to add player'), description: result.error || `Error ${result.status}`, variant: 'error' })
    }
    toast({ title: isSubscriber ? t('Subscriber added') : t('Non-subscriber added') })
    onDone()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Add player')}</DialogTitle>
          <DialogDescription>
            {session
              ? t('The session now has {count} player(s). Is the new player a subscriber?', { count: session.numberOfPlayers || 1 })
              : t('Is the new player a subscriber?')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-2">
          <Button className="w-full justify-start" disabled={busy} onClick={() => void add(true)}>
            <User /> {t('Subscriber — free table time')}
          </Button>
          <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={() => void add(false)}>
            <User /> {t('Non-subscriber — pays their share')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('New players start sharing from the next hourly billing slot.')}</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FulfillPlayerSearchDialog({ state, onClose, onDone }: { state: DialogState; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n()
  const { toast } = useToast()
  const open = state?.kind === 'fulfill-player-search'
  const session = state?.kind === 'fulfill-player-search' ? state.session : null
  const [subscribersAdded, setSubscribersAdded] = React.useState('0')
  const [nonSubscribersAdded, setNonSubscribersAdded] = React.useState('1')
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setSubscribersAdded('0')
      setNonSubscribersAdded(String(session?.lookingForPlayersCount || 1))
    }
  }, [open, session?.id])

  const fulfill = async () => {
    if (!session) return
    const subscribers = Number(subscribersAdded)
    const nonSubscribers = Number(nonSubscribersAdded)
    const total = subscribers + nonSubscribers
    if (!Number.isInteger(subscribers) || !Number.isInteger(nonSubscribers) || total < 1 || total > 50) return
    setBusy(true)
    const result = await apiFulfillSessionPlayerSearch(session.id, subscribers, nonSubscribers)
    setBusy(false)
    if (!result.ok) {
      toast({ title: t('Failed to confirm players'), description: result.error || `Error ${result.status}`, variant: 'error' })
      return
    }
    toast({ title: t('Players added to the table') })
    onDone()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Confirm players')}</DialogTitle>
          <DialogDescription>
            {session?.lookingForPlayersCount && lookingForPlayersLabel(session.lookingForPlayersCount, Boolean(session.lookingForPlayersUpTo), t)}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="dashboard-subscribers-added">{t('Subscribers (free table time)')}</Label>
            <Input id="dashboard-subscribers-added" type="number" min="0" max="50" value={subscribersAdded} onChange={(event) => setSubscribersAdded(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dashboard-non-subscribers-added">{t('Non-subscribers')}</Label>
            <Input id="dashboard-non-subscribers-added" type="number" min="0" max="50" value={nonSubscribersAdded} onChange={(event) => setNonSubscribersAdded(event.target.value)} />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('Cancel')}</Button>
          <Button onClick={() => void fulfill()} disabled={busy || !Number.isInteger(Number(subscribersAdded)) || !Number.isInteger(Number(nonSubscribersAdded)) || Number(subscribersAdded) + Number(nonSubscribersAdded) < 1 || Number(subscribersAdded) + Number(nonSubscribersAdded) > 50}>
            <Check /> {busy ? t('Saving…') : t('Confirm players')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function StartSessionDialog({ state, onClose, onStarted, onWaitlistUpdated }: { state: DialogState; onClose: () => void; onStarted: () => void; onWaitlistUpdated: () => Promise<void> }) {
  const { t } = useI18n()
  const { toast } = useToast()
  const [subs, setSubs] = React.useState(0)
  const [nonsubs, setNonsubs] = React.useState(1)
  const [busy, setBusy] = React.useState(false)
  const open = state?.kind === 'start'
  const table = state?.kind === 'start' ? state.table : null
  const waitlistEntry = state?.kind === 'start' ? state.waitlistEntry : undefined

  React.useEffect(() => {
    if (open) {
      setSubs(0)
      setNonsubs(Math.max(1, waitlistEntry?.partySize ?? 1))
    }
  }, [open, waitlistEntry?.id])

  const start = async () => {
    if (!table) return
    if (subs + nonsubs < 1) return
    setBusy(true)
    const result = await apiStartSession(table.id, subs + nonsubs, subs)
    if (result.ok && waitlistEntry) {
      const removed = await apiSeatWaitlistEntry(waitlistEntry.id)
      if (!removed.ok) toast({ title: t('Failed to remove party from the waiting list'), variant: 'error' })
      await onWaitlistUpdated()
    }
    setBusy(false)
    if (result.ok) {
      playPoolBallSound()
      onStarted()
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Start Session — Table #{number}', { number: table?.number ?? '' })}</DialogTitle>
          <DialogDescription>{t('How many players are playing?')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <Counter label={t('Subscribers (free table time)')} value={subs} onChange={setSubs} />
          <Counter label={t('Non-subscribers')} value={nonsubs} min={0} onChange={setNonsubs} />
          <p className={`text-xs ${subs + nonsubs === 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
            {subs + nonsubs === 0 ? t('Add at least one player to start the session.') : t('Total players: {count}', { count: subs + nonsubs })}
          </p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => void start()} disabled={busy || subs + nonsubs < 1}>
            <Play /> {busy ? t('Starting…') : t('Start Session')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Counter({ label, value, onChange, min = 0 }: { label: string; value: number; onChange: (v: number) => void; min?: number }) {
  return (
    <div className="space-y-2">
      <Label className="block">{label}</Label>
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" onClick={() => onChange(Math.max(min, value - 1))} aria-label="Decrease">
          <Minus />
        </Button>
        <span className="w-10 text-center text-2xl font-bold tabular-nums">{value}</span>
        <Button variant="outline" size="icon" onClick={() => onChange(Math.min(50, value + 1))} aria-label="Increase">
          <Plus />
        </Button>
      </div>
    </div>
  )
}

function AddDrinkDialog({ state, currency, onClose, onDone }: { state: DialogState; currency: string; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast()
  const { t } = useI18n()
  const open = state?.kind === 'drink'
  const session = state?.kind === 'drink' ? state.session : null
  const [drinks, setDrinks] = React.useState<Drink[]>([])
  const [items, setItems] = React.useState<{ id: string; description: string; quantity: number; unitPrice: number }[]>([])
  const [basket, setBasket] = React.useState<Record<string, number>>({})
  const [busy, setBusy] = React.useState(false)
  const [activeCategory, setActiveCategory] = React.useState<'all' | DrinkCategory>('all')
  const [search, setSearch] = React.useState('')
  const menuGroups = React.useMemo(() => groupDrinks(drinks), [drinks])
  const visibleGroups = React.useMemo(() => {
    const term = search.trim().toLowerCase()
    return menuGroups
      .filter((group) => activeCategory === 'all' || group.value === activeCategory)
      .map((group) => ({ ...group, drinks: group.drinks.filter((d) => d.name.toLowerCase().includes(term)) }))
      .filter((group) => group.drinks.length > 0)
  }, [menuGroups, activeCategory, search])

  React.useEffect(() => {
    if (!open || !session) return
    setBasket({})
    setSearch('')
    setActiveCategory('all')
    void apiDrinks(localStorage.getItem('lang') || 'en').then((r) => setDrinks(r.data || []))
    void apiSessionDetail(session.id).then((r) => setItems((r.data?.items || []).map((i) => ({ id: i.id, description: i.description, quantity: i.quantity, unitPrice: i.unitPrice }))))
  }, [open, session])

  const removeItem = async (itemId: string) => {
    if (!session) return
    const result = await apiRemoveTabItem(session.id, itemId)
    if (result.ok) {
      setItems((current) => current.filter((i) => i.id !== itemId))
    } else {
      toast({ title: t('Failed to remove item'), variant: 'error' })
    }
  }

  const place = async () => {
    if (!session) return
    const lines = drinks.filter((d) => (basket[d.id] || 0) > 0)
    if (lines.length === 0) return
    setBusy(true)
    for (const d of lines) {
      const result = await apiAddTabItem(session.id, {
        description: d.name,
        quantity: basket[d.id],
        unitPrice: d.price_cents,
        vatRatePercent: d.vatRatePercent,
      })
      if (!result.ok) {
        toast({ title: t('Failed to add item'), description: d.name, variant: 'error' })
        setBusy(false)
        return
      }
    }
    setBusy(false)
    onDone()
  }

  const basketTotal = drinks.reduce((sum, d) => sum + (basket[d.id] || 0) * d.price_cents, 0)

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Add Drinks')}</DialogTitle>
          <DialogDescription>{t('Add items to the open tab.')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {items.length > 0 && (
            <div className="space-y-2">
              <Label className="block">{t('On this tab')}</Label>
              {items.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm">
                  <span>
                    {item.quantity} × {item.description}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{money(item.quantity * item.unitPrice, currency)}</span>
                    <button type="button" className="text-muted-foreground hover:text-destructive" onClick={() => void removeItem(item.id)} aria-label="Remove">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="space-y-2">
            <Label className="block">{t('Menu')}</Label>
            {drinks.length === 0 && <p className="text-sm text-muted-foreground">{t('No drinks configured.')}</p>}
            {drinks.length > 0 && (
              <>
                <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
                  {(['all', ...DRINK_CATEGORIES.map((c) => c.value)] as const).map((value) => {
                    const group = menuGroups.find((g) => g.value === value)
                    if (value !== 'all' && !group) return null
                    const active = activeCategory === value
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setActiveCategory(value)}
                        className={cn(
                          'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                          active ? 'border-primary bg-primary text-primary-foreground' : 'bg-muted/40 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {value === 'all' ? t('All') : t(DRINK_CATEGORIES.find((c) => c.value === value)?.short || '')}
                      </button>
                    )
                  })}
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input className="pl-8" placeholder={t('Search the menu…')} value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
              </>
            )}
            {drinks.length > 0 && visibleGroups.length === 0 && <p className="py-2 text-center text-sm text-muted-foreground">{t('Nothing matches that search.')}</p>}
            {visibleGroups.map((group) => (
              <div key={group.value} className="space-y-2">
                <p className="flex items-center gap-1.5 pt-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <group.icon className="h-3.5 w-3.5" /> {t(group.label)}
                </p>
                {group.drinks.map((d) => (
                  <div key={d.id} className="flex items-center justify-between rounded-md border px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{d.name}</p>
                      <p className="text-xs text-muted-foreground">{money(d.price_cents, currency)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => setBasket((b) => ({ ...b, [d.id]: Math.max(0, (b[d.id] || 0) - 1) }))}
                        aria-label="Decrease"
                      >
                        <Minus />
                      </Button>
                      <span className="w-6 text-center text-sm font-semibold tabular-nums">{basket[d.id] || 0}</span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => setBasket((b) => ({ ...b, [d.id]: Math.min(50, (b[d.id] || 0) + 1) }))}
                        aria-label="Increase"
                      >
                        <Plus />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </DialogBody>
        <DialogFooter>
          <span className="mr-auto self-center text-sm font-semibold">{money(basketTotal, currency)}</span>
          <Button variant="outline" onClick={onClose}>
            {t('Close')}
          </Button>
          <Button onClick={() => void place()} disabled={busy || basketTotal <= 0}>
            {busy ? t('Adding…') : t('Add to tab')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function TransferDialog({ state, tables, sessions, onClose, onDone }: { state: DialogState; tables: TableRow[]; sessions: SessionRow[]; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast()
  const { t } = useI18n()
  const open = state?.kind === 'transfer'
  const session = state?.kind === 'transfer' ? state.session : null
  const [busy, setBusy] = React.useState(false)

  const occupied = new Set(sessions.filter((s) => s.status === 'active').map((s) => s.tableId))
  const candidates = tables
    .filter((tb) => tb.id !== session?.tableId && tb.status !== 'maintenance' && !occupied.has(tb.id))
    .sort((a, b) => a.number - b.number)

  const transfer = async (tableId: string) => {
    if (!session) return
    setBusy(true)
    const result = await apiTransferSession(session.id, tableId)
    setBusy(false)
    if (result.ok) onDone()
    else toast({ title: t('Failed to transfer'), variant: 'error' })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Transfer to Table')}</DialogTitle>
          <DialogDescription>{t('Choose an available table for this session.')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-2">
          {candidates.length === 0 && <p className="text-sm text-muted-foreground">{t('No other tables are available.')}</p>}
          {candidates.map((tb) => (
            <Button key={tb.id} variant="outline" className="w-full justify-start" disabled={busy} onClick={() => void transfer(tb.id)}>
              {t('Table #{number}', { number: tb.number })}
            </Button>
          ))}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('Cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function QrDialog({ state, onClose }: { state: DialogState; onClose: () => void }) {
  const { t } = useI18n()
  const open = state?.kind === 'qr'
  const tableNumber = state?.kind === 'qr' ? state.tableNumber : 0
  const pin = state?.kind === 'qr' ? state.pin : undefined
  const url = tableNumber ? tableSessionUrl(tableNumber, pin) : ''
  const svg = open ? buildQrSvg(url, 6, 4) : ''

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('Scan to View Tab — Table #{number}', { number: tableNumber })}</DialogTitle>
        </DialogHeader>
        <DialogBody className="flex flex-col items-center gap-3">
          <div className="h-64 w-64 rounded-lg bg-white p-2 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
          <p className="break-all text-center text-xs text-muted-foreground">{url}</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('Close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
