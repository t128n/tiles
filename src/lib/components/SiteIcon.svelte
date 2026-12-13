<script module lang="ts">
  export type CachedIconState = number | "exhausted"

  const iconCache = new Map<string, CachedIconState>()

  export function clearIconCache() {
    iconCache.clear()
  }

  function originOf(url: string): string | null {
    try {
      return new URL(url).origin
    } catch {
      return null
    }
  }
</script>

<script lang="ts">
  import { untrack } from "svelte"
  import { hostnameOf, iconUrlsFor } from "../url"

  interface Props {
    url: string
    title: string
    size?: number
  }

  let { url, title, size = 22 }: Props = $props()

  function initialIndexFor(targetUrl: string): number {
    const origin = originOf(targetUrl)
    const cached = origin ? iconCache.get(origin) : undefined
    if (cached === "exhausted") return iconUrlsFor(targetUrl).length
    if (cached !== undefined) return cached
    return 0
  }

  let trackedOrigin = untrack(() => originOf(url))
  let sourceIndex = $state(untrack(() => initialIndexFor(url)))
  let loaded = $state(false)
  let naturalWidth = $state(0)
  let imgEl: HTMLImageElement | undefined = $state()

  const origin = $derived(originOf(url))
  const sources = $derived(iconUrlsFor(url))
  const src = $derived(sources[sourceIndex] ?? null)
  const exhausted = $derived(sourceIndex >= sources.length)
  // A 16/32px favicon blown up to a 72px picture turns to mush. Keep
  // hi-res art (and vectors) full-bleed; inset anything smaller than
  // the frame at roughly its own size on the tile surface instead.
  const isVector = $derived(src?.toLowerCase().endsWith(".svg") ?? false)
  const lowRes = $derived(
    loaded &&
      size >= 48 &&
      !isVector &&
      naturalWidth > 0 &&
      naturalWidth < size,
  )
  const insetSize = $derived(
    Math.round(Math.min(size * 0.66, Math.max(size * 0.44, naturalWidth))),
  )
  const displaySize = $derived(lowRes ? insetSize : size)
  const initial = $derived(
    (title.trim()[0] || hostnameOf(url)[0] || "?").toUpperCase(),
  )

  $effect(() => {
    const nextOrigin = originOf(url)
    if (nextOrigin !== trackedOrigin) {
      trackedOrigin = nextOrigin
      sourceIndex = initialIndexFor(url)
      loaded = false
      naturalWidth = 0
    }
  })

  $effect(() => {
    if (src && imgEl?.complete && imgEl.naturalWidth > 0) {
      loaded = true
      naturalWidth = imgEl.naturalWidth
    }
  })

  function handleLoad() {
    loaded = true
    naturalWidth = imgEl?.naturalWidth ?? 0
    if (origin) {
      iconCache.set(origin, sourceIndex)
    }
  }

  function handleError() {
    loaded = false
    naturalWidth = 0
    const next = sourceIndex + 1
    sourceIndex = next
    if (origin && next >= sources.length) {
      iconCache.set(origin, "exhausted")
    }
  }
</script>

<span
  class="site-icon-wrap"
  style:width={`${size}px`}
  style:height={`${size}px`}
  data-low-res={lowRes ? "" : undefined}
>
  {#if !loaded || exhausted}
    <span
      class="site-icon site-icon-letter"
      style:width={`${size}px`}
      style:height={`${size}px`}
      style:font-size={`${Math.round(size * 0.48)}px`}
      data-letter={initial}
      aria-hidden="true"
    ></span>
  {/if}
  {#if src && !exhausted}
    <img
      bind:this={imgEl}
      class="site-icon"
      src={src}
      alt=""
      width={displaySize}
      height={displaySize}
      style:width={lowRes ? `${displaySize}px` : undefined}
      style:height={lowRes ? `${displaySize}px` : undefined}
      loading="lazy"
      decoding="async"
      data-loading={!loaded ? "" : undefined}
      onload={handleLoad}
      onerror={handleError}
    />
  {/if}
</span>
