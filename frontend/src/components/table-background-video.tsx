import * as React from 'react'
import { TABLE_IMAGE_MAX_HEIGHT, tableAnimationUrl, tableBackgroundTint, tableBackgroundUrl } from '@/lib/utils'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = React.useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.(REDUCED_MOTION).matches))
  React.useEffect(() => {
    const query = window.matchMedia?.(REDUCED_MOTION)
    if (!query) return
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

/** Whether an occupied tile should play its table animation instead of the static image. */
export function useTableAnimations(enabledSetting: string | undefined) {
  const reduced = usePrefersReducedMotion()
  return enabledSetting === 'true' && !reduced
}

export function showsTableAnimation(enabled: boolean, background: string | null | undefined, occupied: boolean) {
  return enabled && occupied && tableAnimationUrl(background) !== null
}

/**
 * The looping game clip and its tint, painted behind a tile's content. The tile needs
 * `relative isolate` and the style from `tableBackgroundStyle(..., animated = true)`.
 */
export function TableBackgroundVideo({ background, opacity, occupied }: { background: string | null | undefined; opacity: number | null | undefined; occupied: boolean }) {
  const src = tableAnimationUrl(background)
  const video = React.useRef<HTMLVideoElement>(null)
  React.useEffect(() => {
    const element = video.current
    if (!element) return
    // React sets `muted` as a property only; set it before playing so autoplay is allowed.
    element.muted = true
    void element.play().catch(() => undefined)
  }, [src])
  if (!src) return null
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -z-10 overflow-hidden rounded-[inherit]" style={{ inset: '-1px', left: '-4px' }}>
      <video
        ref={video}
        className="absolute inset-x-0 top-0 w-full object-fill"
        style={{ height: `min(100%, ${TABLE_IMAGE_MAX_HEIGHT})` }}
        src={src}
        poster={tableBackgroundUrl(background) ?? undefined}
        autoPlay
        muted
        loop
        playsInline
        disablePictureInPicture
        preload="auto"
        tabIndex={-1}
      />
      <div className="absolute inset-0" style={{ backgroundImage: tableBackgroundTint(opacity, occupied) }} />
    </div>
  )
}
