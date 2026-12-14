import * as React from 'react'
import { Megaphone, Moon, Sun } from 'lucide-react'
import { apiGetSettings, apiPublicTables, apiPublicWaitlistSummary, type PublicTable, type PublicWaitlistSummary, type SettingsMap } from '@/lib/api'
import { elapsedDuration, money } from '@/lib/format'
import { formatWaitTime } from '@/lib/waitlist-format'
import { isVenueOpenAt, parseWeeklyOpeningHours } from '@/lib/opening-hours'
import { lookingForPlayersLabel } from '@/lib/player-search'
import { applyTheme, getStoredTheme } from '@/lib/theme'
import { cn, tableBackgroundStyle } from '@/lib/utils'
import { showsTableAnimation, TableBackgroundVideo, useTableAnimations } from '@/components/table-background-video'
import { LanguageSelect, useI18n } from '@/lib/i18n'
import { PublicInfoMenu } from '@/components/public-info-menu'
import { TableTypeIcon } from '@/components/type-icon'

const PALETTE = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#e11d48', '#06b6d4']

function hashColor(str: string) {
  let h = 0
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h) + str.charCodeAt(i)
    h |= 0
  }
  return PALETTE[Math.abs(h) % PALETTE.length]
}

const POLL_MS = 5000

export function StatusApp() {
  const { t } = useI18n()
  const [tables, setTables] = React.useState<PublicTable[] | null>(null)
  const [live, setLive] = React.useState(true)
  const [now, setNow] = React.useState(Date.now())
  const [theme, setTheme] = React.useState(getStoredTheme())
  const [typeOrder, setTypeOrder] = React.useState<string[]>([])
  const [publicSettings, setPublicSettings] = React.useState<SettingsMap | null>(null)
  const [settingsLoading, setSettingsLoading] = React.useState(true)
  const [settingsError, setSettingsError] = React.useState(false)
  const animations = useTableAnimations(publicSettings?.table_animations)
  const [waitlistSummary, setWaitlistSummary] = React.useState<PublicWaitlistSummary | null>(null)

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next)
    setTheme(next)
  }

  const load = React.useCallback(async () => {
    const result = await apiPublicTables()
    if (result.ok && result.data) {
      setTables(result.data)
      setLive(true)
    } else {
      setLive(false)
    }
  }, [])

  const loadWaitlistSummary = React.useCallback(async () => {
    const result = await apiPublicWaitlistSummary()
    if (result.ok && result.data && typeof result.data.queueDepth === 'number') setWaitlistSummary(result.data)
  }, [])

  React.useEffect(() => {
    void apiGetSettings()
      .then((settings) => {
        setPublicSettings(settings)
        try {
          const value = JSON.parse(settings.table_type_order || '[]')
          if (Array.isArray(value)) setTypeOrder(value.filter((v): v is string => typeof v === 'string'))
        } catch {
          /* ignore malformed order */
        }
      })
      .catch(() => setSettingsError(true))
      .finally(() => setSettingsLoading(false))
    void load()
    void loadWaitlistSummary()
    const poll = window.setInterval(() => void load(), POLL_MS)
    const waitlistPoll = window.setInterval(() => void loadWaitlistSummary(), 30000)
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      window.clearInterval(poll)
      window.clearInterval(waitlistPoll)
      window.clearInterval(tick)
    }
  }, [load, loadWaitlistSummary])

  const groups = React.useMemo(() => {
    const map = new Map<string, PublicTable[]>()
    for (const tb of tables || []) {
      const key = tb.typeName || 'Other'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(tb)
    }
    const rank = (name: string) => {
      const index = typeOrder.indexOf(name)
      return index === -1 ? Number.MAX_SAFE_INTEGER : index
    }
    return [...map.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
  }, [tables, typeOrder])
  const motd = publicSettings?.venue_motd?.trim()
  const currency = publicSettings?.currency || '$'
  const schedule = React.useMemo(() => parseWeeklyOpeningHours(publicSettings?.venue_opening_hours), [publicSettings?.venue_opening_hours])
  const venueOpen = React.useMemo(() => (schedule ? isVenueOpenAt(schedule, new Date(now)) : null), [schedule, now])
  const waitlistByType = React.useMemo(() => {
    if (!waitlistSummary || !Array.isArray(waitlistSummary.byTableType)) return []
    const order = new Map(typeOrder.map((name, index) => [name, index]))
    return waitlistSummary.byTableType
      .slice()
      .sort((a, b) => {
        const rank = (name: string) => order.has(name) ? order.get(name)! : Number.MAX_SAFE_INTEGER
        return rank(a.tableTypeName) - rank(b.tableTypeName) || a.tableTypeName.localeCompare(b.tableTypeName)
      })
  }, [waitlistSummary, typeOrder])

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('Table Status')}</h1>
            <p className="text-sm text-muted-foreground">{t('Live availability — updates automatically')}</p>
          </div>
          <div className="flex items-center gap-2">
            <PublicInfoMenu settings={publicSettings} settingsLoading={settingsLoading} settingsError={settingsError} />
            <LanguageSelect className="rounded-lg border bg-card shadow-sm" />
            {venueOpen !== null && (
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold',
                  venueOpen ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600',
                )}
              >
                {venueOpen ? t('Open') : t('Closed')}
              </span>
            )}
            <span
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold',
                live ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600',
              )}
            >
              {live ? t('Live') : t('Reconnecting…')}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border bg-card shadow-sm"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {motd && (
          <section aria-label={t('Message of the Day')} role="status" aria-live="polite" className="rounded-xl border border-primary/20 bg-primary/10 px-4 py-3">
            <div className="flex items-start gap-3">
              <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">{t('Message of the Day')}</h2>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">{motd}</p>
              </div>
            </div>
          </section>
        )}

        {waitlistByType.length > 0 && (
          <section aria-label={t('Waiting List')} className="space-y-3 rounded-xl border bg-card px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">{t('Waiting List')}</h2>
              <p className="text-xs text-muted-foreground">{t('{count} parties waiting', { count: waitlistSummary?.queueDepth ?? 0 })}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {waitlistByType.map((type) => (
                <div key={type.tableTypeId} className="rounded-lg border bg-muted/20 p-3">
                  <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                    <TableTypeIcon icon={type.tableTypeIcon} className="h-4 w-4" />
                    {type.tableTypeName}
                  </p>
                  <div className="mt-2 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-muted-foreground">{t('Waiting parties')}</p>
                      <p className="text-lg font-bold tabular-nums">{type.queueDepth}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-muted-foreground">{t('Average estimated wait')}</p>
                      <p className="text-sm font-bold tabular-nums">
                        {type.queueDepth === 0 ? t('No current wait') : formatWaitTime(type.averageWaitMinutes, t)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tables === null ? (
          <p className="py-12 text-center text-sm text-muted-foreground">{t('Loading…')}</p>
        ) : groups.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">{t('No tables configured')}</p>
        ) : (
          groups.map(([typeName, groupTables]) => (
            <section key={typeName} className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold text-white" style={{ background: hashColor(typeName) }}>
                  <TableTypeIcon icon={groupTables[0]?.typeIcon} className="h-5 w-5" />
                  {typeName}
                </span>
                <span className="text-sm text-muted-foreground">
                  {groupTables.length} {groupTables.length === 1 ? t('table') : t('tables')}
                  {groupTables[0]?.typeHourlyRateCents != null && (
                    <> · {t('{amount}/h', { amount: money(groupTables[0].typeHourlyRateCents, currency) })}</>
                  )}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {groupTables
                  .slice()
                  .sort((a, b) => a.number - b.number)
                  .map((tb) => {
                    const status = venueOpen === false ? 'unavailable' : (tb.status || 'available')
                    const animated = showsTableAnimation(animations, tb.typeBackground, tb.status === 'occupied')
                    const backgroundStyle = tableBackgroundStyle(tb.typeBackground, tb.typeBackgroundOpacity, tb.status === 'occupied', animated)
                    return (
                      <div
                        key={tb.number}
                        className={cn(
                          'flex min-h-[104px] flex-col justify-between rounded-xl border border-l-4 p-3',
                          status === 'occupied' && 'border-l-red-500/70 bg-gradient-to-b from-red-500/15 to-red-600/10',
                          status === 'maintenance' && 'border-l-gray-400/70 bg-gradient-to-b from-gray-500/15 to-gray-600/10',
                          status === 'available' && 'border-l-emerald-500/70 bg-gradient-to-b from-emerald-500/15 to-emerald-600/10',
                          status === 'unavailable' && 'border-l-rose-500/70 bg-gradient-to-b from-rose-500/15 to-rose-600/10',
                          backgroundStyle && 'text-white',
                          animated && 'relative isolate',
                        )}
                        style={backgroundStyle}
                      >
                        {animated && <TableBackgroundVideo background={tb.typeBackground} opacity={tb.typeBackgroundOpacity} occupied />}
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xl font-bold">#{tb.number}</span>
                          <span className="text-[11px] uppercase tracking-wider opacity-75">{t(status.charAt(0).toUpperCase() + status.slice(1))}</span>
                        </div>
                        {status === 'occupied' && (
                          <div className="flex flex-col gap-1 text-[13px] opacity-85">
                            <span>
                              {tb.numberOfPlayers || 1} {((tb.numberOfPlayers || 1) > 1 ? t('players') : t('player'))}
                            </span>
                            {tb.lookingForPlayersCount ? (
                              <span className={cn('font-semibold text-primary', backgroundStyle && 'text-white')}>
                                {lookingForPlayersLabel(tb.lookingForPlayersCount, Boolean(tb.lookingForPlayersUpTo), t)}
                              </span>
                            ) : null}
                            <span className="font-semibold tabular-nums">{elapsedDuration(tb.startedAt, now)}</span>
                          </div>
                        )}
                      </div>
                    )
                  })}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
