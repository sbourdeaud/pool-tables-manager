import { cn } from '@/lib/utils'

export type TableTypeIconId = 'american' | 'english_pool' | 'snooker' | 'carom' | 'pyramid'

export const TABLE_TYPE_ICON_OPTIONS: { id: TableTypeIconId; label: string }[] = [
  { id: 'american', label: 'American' },
  { id: 'english_pool', label: 'English Pool' },
  { id: 'snooker', label: 'Snooker' },
  { id: 'carom', label: 'Carom' },
  { id: 'pyramid', label: 'Pyramid' },
]

const ICON_IDS = new Set<string>(TABLE_TYPE_ICON_OPTIONS.map((option) => option.id))

export function normalizeTableTypeIcon(icon?: string | null): TableTypeIconId {
  return icon && ICON_IDS.has(icon) ? (icon as TableTypeIconId) : 'american'
}

export function tableTypeIconForName(name?: string | null): TableTypeIconId {
  const value = (name || '').toLowerCase()
  if (value.includes('snooker')) return 'snooker'
  if (value.includes('pyramid')) return 'pyramid'
  if (value.includes('carom') || value.includes('carambole') || value.includes('french') || value.includes('français') || value.includes('francais')) return 'carom'
  if (value.includes('english') || value === 'pool') return 'english_pool'
  return 'american'
}

const ICON_SOURCES: Record<TableTypeIconId, string> = {
  american: '/table-icons/american.png',
  english_pool: '/table-icons/english_pool.png',
  snooker: '/table-icons/snooker.png',
  carom: '/table-icons/carom.png',
  pyramid: '/table-icons/pyramid.png',
}

export function TableTypeIcon({ icon, className }: { icon?: string | null; className?: string }) {
  return (
    <span className={cn('inline-flex h-5 w-5 shrink-0', className)}>
      <img src={ICON_SOURCES[normalizeTableTypeIcon(icon)]} alt="" aria-hidden="true" draggable={false} className="h-full w-full object-contain" />
    </span>
  )
}

export function TableIconPicker({
  value,
  onChange,
  disabled,
  getLabel,
}: {
  value?: string | null
  onChange: (icon: TableTypeIconId) => void
  disabled?: boolean
  getLabel?: (label: string) => string
}) {
  const selected = normalizeTableTypeIcon(value)
  return (
    <div role="radiogroup" className="flex flex-wrap gap-2">
      {TABLE_TYPE_ICON_OPTIONS.map((option) => {
        const active = option.id === selected
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(option.id)}
            className={cn(
              'flex min-w-[96px] flex-col items-center gap-1.5 rounded-lg border bg-card p-2 text-xs font-semibold transition-colors',
              active ? 'border-primary bg-primary/10 text-primary shadow-sm' : 'hover:bg-accent disabled:opacity-50',
            )}
          >
            <TableTypeIcon icon={option.id} className="h-9 w-9" />
            <span>{getLabel ? getLabel(option.label) : option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
