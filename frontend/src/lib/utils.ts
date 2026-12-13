import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function tableBackgroundFileError(file: Pick<File, 'type' | 'size'>): 'type' | 'size' | 'empty' | null {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'type'
  if (file.size > 5 * 1024 * 1024) return 'size'
  if (file.size === 0) return 'empty'
  return null
}

const TABLE_BACKGROUND_PRESETS: Record<string, string> = {
  'preset-1': 'flag-us.jpg',
  'preset-2': 'flag-uk.jpg',
  'preset-3': 'flag-eu.jpg',
  'preset-4': 'flag-fr.jpg',
  'preset-5': 'table-american.png',
  'preset-6': 'table-english-pool.png',
  'preset-7': 'table-snooker.png',
  'preset-8': 'table-carom.png',
}

// Built-in flag and top-down table images span the tile width and are pinned to the top. Their height
// is capped at the height of an idle dashboard tile (padding, header, status line and two button rows),
// so taller occupied tiles keep the image undistorted and show the plain status colour below it.
// Uploaded images have unknown proportions and keep covering the whole tile.
const TABLE_IMAGE_PRESETS = new Set(Object.keys(TABLE_BACKGROUND_PRESETS))
const TABLE_IMAGE_MAX_HEIGHT = 'calc(11.5rem + 2px)'

export function tableBackgroundUrl(background?: string | null): string | null {
  if (background && Object.prototype.hasOwnProperty.call(TABLE_BACKGROUND_PRESETS, background)) return `/table-backgrounds/${TABLE_BACKGROUND_PRESETS[background]}`
  const match = /^upload:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(background || '')
  return match ? `/api/table-background-images/${match[1]}` : null
}

export function tableBackgroundStyle(background: string | null | undefined, opacity: number | null | undefined, occupied: boolean) {
  const url = tableBackgroundUrl(background)
  const alpha = typeof opacity === 'number' && Number.isFinite(opacity) ? Math.max(0, Math.min(100, opacity)) / 100 : 0.7
  const [top, bottom] = occupied ? ['153, 27, 27', '69, 10, 10'] : ['4, 120, 87', '2, 44, 34']
  if (!url) return undefined
  const tint = `linear-gradient(to bottom, rgba(${top}, ${alpha * 0.65}), rgba(${bottom}, ${alpha}))`
  const style = {
    backgroundColor: '#111827',
    backgroundImage: `${tint}, url("${url}")`,
    textShadow: '0 1px 3px #000, 0 0 6px #000, 0 0 10px #000',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  }
  if (!background || !TABLE_IMAGE_PRESETS.has(background)) return style
  return {
    ...style,
    backgroundImage: `${tint}, url("${url}"), linear-gradient(to bottom, rgb(${top}), rgb(${bottom}))`,
    backgroundSize: `100% 100%, 100% min(100%, ${TABLE_IMAGE_MAX_HEIGHT}), 100% 100%`,
    backgroundPosition: 'center, top, center',
    backgroundOrigin: 'border-box',
    backgroundRepeat: 'no-repeat',
  }
}
