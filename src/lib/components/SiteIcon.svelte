<script module lang="ts">
  export type CachedIconState = 0 | 1 | 2 | "exhausted"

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
  let imgEl: HTMLImageElement | undefined = $state()

  const origin = $derived(originOf(url))
  const sources = $derived(iconUrlsFor(url))
  const src = $derived(sources[sourceIndex] ?? null)
  const exhausted = $derived(sourceIndex >= sources.length)
  const initial = $derived(
    (title.trim()[0] || hostnameOf(url)[0] || "?").toUpperCase(),
  )

  $effect(() => {
    const nextOrigin = originOf(url)
    if (nextOrigin !== trackedOrigin) {
      trackedOrigin = nextOrigin
      sourceIndex = initialIndexFor(url)
      loaded = false
    }
  })

  $effect(() => {
    if (src && imgEl?.complete && imgEl.naturalWidth > 0) {
      loaded = true
    }
  })

  function handleLoad() {
    loaded = true
    if (origin && (sourceIndex === 0 || sourceIndex === 1 || sourceIndex === 2)) {
      iconCache.set(origin, sourceIndex)
    }
  }

  function handleError() {
    loaded = false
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
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      data-loading={!loaded ? "" : undefined}
      onload={handleLoad}
      onerror={handleError}
    />
  {/if}
</span>
