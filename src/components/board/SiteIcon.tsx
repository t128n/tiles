import { useEffect, useRef, useState } from "react"
import { cn } from "cn"
import { hostnameOf, iconUrlsFor } from "@/lib/url"

export type CachedIconState = number | "exhausted"

const ICON_STORAGE_KEY = "tiles:icons:v1"
const MAX_REMEMBERED_ORIGINS = 300

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readIconCache(): Map<string, CachedIconState> {
  const cache = new Map<string, CachedIconState>()
  try {
    const parsed: unknown = JSON.parse(storage()?.getItem(ICON_STORAGE_KEY) ?? "null")
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [origin, state] of Object.entries(parsed)) {
        if (state === "exhausted" || (Number.isInteger(state) && (state as number) >= 0)) {
          cache.set(origin, state as CachedIconState)
        }
      }
    }
  } catch {
    // Unreadable or unavailable storage: start with an empty cache.
  }
  return cache
}

// Remembered per origin across loads so icons paint on the first frame and
// dead origins are not probed again. Insertion order doubles as age.
const iconCache = readIconCache()

function rememberIcon(origin: string, state: CachedIconState) {
  if (iconCache.get(origin) === state) return
  iconCache.delete(origin)
  iconCache.set(origin, state)
  while (iconCache.size > MAX_REMEMBERED_ORIGINS) {
    iconCache.delete(iconCache.keys().next().value as string)
  }
  try {
    storage()?.setItem(ICON_STORAGE_KEY, JSON.stringify(Object.fromEntries(iconCache)))
  } catch {
    // Quota or private mode: the in-memory cache still works.
  }
}

export function clearIconCache() {
  iconCache.clear()
  try {
    storage()?.removeItem(ICON_STORAGE_KEY)
  } catch {
    // Nothing to clear.
  }
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

function initialIndexFor(url: string): number {
  const origin = originOf(url)
  const cached = origin ? iconCache.get(origin) : undefined
  if (cached === "exhausted") return iconUrlsFor(url).length
  if (cached !== undefined) return cached
  return 0
}

interface SiteIconProps {
  url: string
  title: string
  size?: number
  className?: string
}

export function SiteIcon({ url, title, size = 22, className }: SiteIconProps) {
  const origin = originOf(url)
  const [trackedOrigin, setTrackedOrigin] = useState(origin)
  const [sourceIndex, setSourceIndex] = useState(() => initialIndexFor(url))
  const [loaded, setLoaded] = useState(false)
  const [naturalWidth, setNaturalWidth] = useState(0)
  const imgRef = useRef<HTMLImageElement>(null)

  // A different origin restarts the probe; another path on the same origin keeps it.
  if (origin !== trackedOrigin) {
    setTrackedOrigin(origin)
    setSourceIndex(initialIndexFor(url))
    setLoaded(false)
    setNaturalWidth(0)
  }

  const sources = iconUrlsFor(url)
  const src = sources[sourceIndex] ?? null
  const exhausted = sourceIndex >= sources.length
  // A 16/32px favicon blown up to a 72px picture turns to mush. Keep hi-res
  // art (and vectors) full-bleed; inset anything smaller than the frame.
  const isVector = src?.toLowerCase().endsWith(".svg") ?? false
  const lowRes =
    loaded && size >= 48 && !isVector && naturalWidth > 0 && naturalWidth < size
  const insetSize = Math.round(
    Math.min(size * 0.66, Math.max(size * 0.44, naturalWidth)),
  )
  const displaySize = lowRes ? insetSize : size
  const initial = (title.trim()[0] || hostnameOf(url)[0] || "?").toUpperCase()

  useEffect(() => {
    const img = imgRef.current
    if (src && img?.complete && img.naturalWidth > 0) {
      setLoaded(true)
      setNaturalWidth(img.naturalWidth)
    }
  }, [src])

  function handleLoad(event: React.SyntheticEvent<HTMLImageElement>) {
    setLoaded(true)
    setNaturalWidth(event.currentTarget.naturalWidth)
    if (origin) rememberIcon(origin, sourceIndex)
  }

  function handleError() {
    setLoaded(false)
    setNaturalWidth(0)
    const next = sourceIndex + 1
    setSourceIndex(next)
    if (origin && next >= sources.length) rememberIcon(origin, "exhausted")
  }

  return (
    <span
      className={cn(
        "site-icon-wrap relative inline-grid flex-none place-items-center data-low-res:bg-muted [&>.site-icon-letter]:rounded-sm",
        className,
      )}
      style={{ width: size, height: size }}
      data-low-res={lowRes ? "" : undefined}
    >
      {!loaded || exhausted ? (
        <span
          className="site-icon site-icon-letter inline-grid place-items-center bg-muted font-semibold leading-none text-foreground before:content-[attr(data-letter)]"
          style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }}
          data-letter={initial}
          aria-hidden="true"
        />
      ) : null}
      {src && !exhausted ? (
        <img
          ref={imgRef}
          className="site-icon block object-contain data-loading:pointer-events-none data-loading:absolute data-loading:inset-0 data-loading:opacity-0"
          src={src}
          alt=""
          width={displaySize}
          height={displaySize}
          style={
            lowRes ? { width: displaySize, height: displaySize } : undefined
          }
          loading="lazy"
          decoding="async"
          data-loading={!loaded ? "" : undefined}
          onLoad={handleLoad}
          onError={handleError}
        />
      ) : null}
    </span>
  )
}
