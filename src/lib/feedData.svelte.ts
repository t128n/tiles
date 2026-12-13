/**
 * Shared fetching for the activity feed. Hacker News and GitHub stay
 * independent streams: one abort controller per stream, one load at a time.
 *
 * Both streams paint their last cached stories synchronously, then
 * revalidate in the background when the cache is stale
 * (stale-while-revalidate), so the reader always sees stories even offline
 * or with a slow network. Background refresh runs on a timer matching each
 * cache's freshness window, when the tab becomes visible again, and when
 * the connection returns; GitHub tranches beyond the first stay lazy —
 * fetched as the reader scrolls, plus one idle preload after the first load.
 */

import { getSettingsStore } from "./context"
import {
  extendGithubFeed,
  GITHUB_CACHE_MS,
  githubCacheIsFresh,
  readCachedGithubSession,
  refreshGithubFeed,
  startGithubFeed,
  type GithubFeedSession,
  type GithubItem,
  UNGH_BASE,
} from "./github"
import {
  fetchFrontPage,
  HN_CACHE_MS,
  readHnCache,
  writeHnCache,
  type HnStory,
} from "./hn"

export type FeedStatus = "loading" | "ready" | "error"

export interface RepoMeta {
  description: string
  stars: number
}

function repoKey(owner: string, repo: string): string {
  return `${owner}/${repo}`.toLowerCase()
}

function sameOwners(a: string[], b: string[]): boolean {
  const key = (owners: string[]) =>
    owners.map((owner) => owner.toLowerCase()).sort().join(",")
  return key(a) === key(b)
}

/** Delay before the idle preload of the next GitHub tranche. */
const IDLE_PRELOAD_MS = 1500

export type FeedData = ReturnType<typeof createFeedData>

export function createFeedData() {
  const settings = getSettingsStore()
  const owners = $derived(settings.value.githubOwners)
  const newTab = $derived(settings.value.openLinksInNewTab)
  const REPO_META = new Map<string, RepoMeta>()
  const META_OWNERS = new Set<string>()

  // Paint the cached stories before any request: the first frame already
  // has content, and a stale cache revalidates behind it.
  const hnCache = readHnCache()
  const seededGithub =
    settings.value.githubOwners.length > 0
      ? readCachedGithubSession(settings.value.githubOwners)
      : null

  let stories = $state.raw<HnStory[]>(hnCache?.stories ?? [])
  let hnFetchedAt = hnCache?.fetchedAt ?? 0
  let githubSession = $state.raw<GithubFeedSession | null>(seededGithub)
  let githubExtending = $state(false)
  let meta = $state.raw<Record<string, RepoMeta>>({})
  let hnStatus = $state<FeedStatus>(
    hnCache && hnCache.stories.length > 0 ? "ready" : "loading",
  )
  let githubStatus = $state<FeedStatus>(
    seededGithub && seededGithub.items.length > 0 ? "ready" : "loading",
  )
  let githubErrors = $state.raw<string[]>(
    seededGithub?.errors.map((error) => error.message) ?? [],
  )

  const githubItems = $derived(githubSession?.items ?? [])

  let hnController: AbortController | null = null
  let githubController: AbortController | null = null
  let metaController: AbortController | null = null
  let hnStarted = false
  let githubStarted = false
  let loadedOwners: string | null = null
  let liveStarted = false
  let hnTimer: ReturnType<typeof setInterval> | null = null
  let githubTimer: ReturnType<typeof setInterval> | null = null
  let idlePreloadTimer: ReturnType<typeof setTimeout> | null = null
  let idlePreloaded = false

  async function loadHn(force = false) {
    // A fresh cache needs no request; the seeded stories are already shown.
    if (
      !force &&
      stories.length > 0 &&
      Date.now() - hnFetchedAt <= HN_CACHE_MS
    ) {
      hnStatus = "ready"
      return
    }
    hnController?.abort()
    const current = new AbortController()
    hnController = current
    // "loading" only spins the refresh control here: with stories present
    // the stream keeps showing them while the new front page loads.
    hnStatus = "loading"
    try {
      const next = await fetchFrontPage({ signal: current.signal })
      if (current.signal.aborted) return
      if (next.length > 0) {
        stories = next
        hnFetchedAt = Date.now()
        writeHnCache(next)
      }
      hnStatus = "ready"
    } catch {
      if (current.signal.aborted) return
      // Keep the cached stories; the stream shows them with a retry note.
      hnStatus = "error"
    }
  }

  async function loadGithub(force = false) {
    const following = owners
    if (following.length === 0) {
      githubController?.abort()
      githubSession = null
      githubErrors = []
      githubStatus = "ready"
      return
    }

    // Never paint one owner set's rows under another: swap in the new
    // owners' cache (if any) before fetching.
    if (githubSession && !sameOwners(githubSession.owners, following)) {
      githubSession = readCachedGithubSession(following)
      githubErrors =
        githubSession?.errors.map((error) => error.message) ?? []
      idlePreloaded = false
    }

    // A fresh cache needs no request; the seeded items are already shown.
    if (!force && githubCacheIsFresh(githubSession)) {
      githubStatus = "ready"
      return
    }

    githubController?.abort()
    const current = new AbortController()
    githubController = current

    // "loading" only spins the refresh control here: with items present
    // the stream keeps showing them while the new session loads.
    githubStatus = "loading"
    try {
      const next = force
        ? await refreshGithubFeed(following, { signal: current.signal })
        : await startGithubFeed(following, { signal: current.signal })
      if (current.signal.aborted) return
      githubSession = next
      githubErrors = next.errors.map((error) => error.message)
      githubStatus = "ready"
      if (!force) scheduleIdlePreload()
    } catch {
      if (current.signal.aborted) return
      githubStatus = "error"
    }
  }

  /** Fetches the next tranche of candidates; the sentinel calls this. */
  async function loadMoreGithub() {
    const session = githubSession
    if (!session?.hasMore || githubExtending) return
    githubExtending = true
    try {
      const next = await extendGithubFeed(session, {
        signal: githubController?.signal,
      })
      if (githubSession !== session) return
      githubSession = next
      githubErrors = next.errors.map((error) => error.message)
    } catch {
      // A failed extension keeps the loaded rows; scrolling retries.
    } finally {
      githubExtending = false
    }
  }

  async function loadRepoMeta() {
    metaController?.abort()
    const current = new AbortController()
    metaController = current

    const following = owners
    await Promise.all(following.map((owner) => loadOwnerMeta(owner, current.signal)))
    if (current.signal.aborted) return

    const next: Record<string, RepoMeta> = {}
    for (const [key, value] of REPO_META) next[key] = value
    meta = next
  }

  async function loadOwnerMeta(owner: string, signal: AbortSignal) {
    if (META_OWNERS.has(owner)) return
    const endpoints = [
      `${UNGH_BASE}/orgs/${encodeURIComponent(owner)}/repos`,
      `${UNGH_BASE}/users/${encodeURIComponent(owner)}/repos`,
    ]
    for (const [index, endpoint] of endpoints.entries()) {
      try {
        const response = await fetch(endpoint, {
          signal,
          headers: { accept: "application/json" },
        })
        if (!response.ok) {
          if (response.status === 404 && index === 0) continue
          return
        }
        const payload = (await response.json()) as { repos?: unknown }
        if (!Array.isArray(payload.repos)) return
        for (const entry of payload.repos) {
          const record = (entry ?? {}) as Record<string, unknown>
          const full = typeof record.repo === "string" ? record.repo : ""
          if (!full) continue
          REPO_META.set(full.toLowerCase(), {
            description:
              typeof record.description === "string" ? record.description : "",
            stars:
              typeof record.stars === "number" && Number.isFinite(record.stars)
                ? record.stars
                : 0,
          })
        }
        META_OWNERS.add(owner)
        return
      } catch {
        return
      }
    }
  }

  function descriptionFor(item: GithubItem): string {
    return meta[repoKey(item.owner, item.repo)]?.description ?? ""
  }

  function starsFor(item: GithubItem): number {
    return meta[repoKey(item.owner, item.repo)]?.stars ?? 0
  }

  /**
   * Lazily fetches one more GitHub tranche shortly after the first load
   * settles, so the next scroll does not wait on the network. Further
   * tranches stay scroll-driven via the stream's sentinel.
   */
  function scheduleIdlePreload() {
    if (idlePreloaded || idlePreloadTimer !== null) return
    if (!githubSession?.hasMore) return
    idlePreloaded = true
    idlePreloadTimer = setTimeout(() => {
      idlePreloadTimer = null
      if (githubStarted && githubSession?.hasMore && !githubExtending) {
        void loadMoreGithub()
      }
    }, IDLE_PRELOAD_MS)
  }

  function revalidateStale() {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return
    }
    void loadHn()
    void loadGithub()
  }

  function onVisible() {
    if (document.visibilityState === "visible") revalidateStale()
  }

  /**
   * Live background updates for both streams: a timer per cache window,
   * plus revalidation when the tab is shown again or the connection
   * returns. Both loaders skip fresh caches, so these are cheap no-ops
   * when nothing is due.
   */
  function startLiveUpdates() {
    if (liveStarted || typeof window === "undefined") return
    liveStarted = true
    hnTimer = setInterval(() => {
      if (document.visibilityState === "visible") void loadHn()
    }, HN_CACHE_MS)
    githubTimer = setInterval(() => {
      if (document.visibilityState === "visible") void loadGithub()
    }, GITHUB_CACHE_MS)
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("online", revalidateStale)
  }

  function stopLiveUpdates() {
    if (hnTimer !== null) clearInterval(hnTimer)
    if (githubTimer !== null) clearInterval(githubTimer)
    hnTimer = null
    githubTimer = null
    if (idlePreloadTimer !== null) clearTimeout(idlePreloadTimer)
    idlePreloadTimer = null
    if (typeof window !== "undefined") {
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("online", revalidateStale)
    }
    liveStarted = false
  }

  /** Starts the Hacker News stream once; later calls are cheap. */
  function startHn() {
    if (hnStarted) return
    hnStarted = true
    startLiveUpdates()
    void loadHn()
  }

  /** Starts the GitHub stream and its repository metadata once. */
  function startGithub() {
    if (githubStarted) return
    githubStarted = true
    loadedOwners = owners.join(",")
    startLiveUpdates()
    void loadGithub()
    void loadRepoMeta()
  }

  // Owners live in Settings; adding or removing one refreshes the stream.
  $effect(() => {
    const key = owners.join(",")
    if (!githubStarted || loadedOwners === null || loadedOwners === key) return
    loadedOwners = key
    void loadGithub(true)
    void loadRepoMeta()
  })

  function stopHn() {
    hnController?.abort()
    hnStarted = false
  }

  function stopGithub() {
    githubController?.abort()
    metaController?.abort()
    githubStarted = false
  }

  function stop() {
    stopHn()
    stopGithub()
    stopLiveUpdates()
  }

  return {
    get stories() {
      return stories
    },
    get githubItems() {
      return githubItems
    },
    get hnStatus() {
      return hnStatus
    },
    get githubStatus() {
      return githubStatus
    },
    get githubErrors() {
      return githubErrors
    },
    get githubHasMore() {
      return githubSession?.hasMore ?? false
    },
    get githubExtending() {
      return githubExtending
    },
    get owners() {
      return owners
    },
    get newTab() {
      return newTab
    },
    descriptionFor,
    starsFor,
    startHn,
    startGithub,
    stopHn,
    stopGithub,
    stop,
    refreshHn: () => loadHn(true),
    refreshGithub: () => loadGithub(true),
    loadMoreGithub,
  }
}
