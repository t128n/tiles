/**
 * Shared fetching for the activity feed. Hacker News and GitHub stay
 * independent streams: one abort controller per stream, one load at a time.
 */

import { getSettingsStore } from "./context"
import {
  latestPerRepo,
  loadFeed,
  refreshFeed,
  type GithubItem,
  UNGH_BASE,
} from "./github"
import { fetchFrontPage, type HnStory } from "./hn"
import {
  addGithubOwners,
  type AddGithubOwnersResult,
} from "./settings.svelte"

export type FeedStatus = "loading" | "ready" | "error"

export interface RepoMeta {
  description: string
  stars: number
}

/** ungh answers the same lists, so one metadata request per owner is shared. */
const REPO_META = new Map<string, RepoMeta>()
const META_OWNERS = new Set<string>()

function repoKey(owner: string, repo: string): string {
  return `${owner}/${repo}`.toLowerCase()
}

export type FeedData = ReturnType<typeof createFeedData>

export function createFeedData() {
  const settings = getSettingsStore()
  const owners = $derived(settings.value.githubOwners)
  const newTab = $derived(settings.value.openLinksInNewTab)

  let stories = $state.raw<HnStory[]>([])
  let releases = $state.raw<GithubItem[]>([])
  let meta = $state.raw<Record<string, RepoMeta>>({})
  let hnStatus = $state<FeedStatus>("loading")
  let githubStatus = $state<FeedStatus>("loading")
  let githubErrors = $state.raw<string[]>([])

  const githubItems = $derived(latestPerRepo(releases))

  let hnController: AbortController | null = null
  let githubController: AbortController | null = null
  let metaController: AbortController | null = null
  let hnStarted = false
  let githubStarted = false

  async function loadHn() {
    hnController?.abort()
    const current = new AbortController()
    hnController = current
    hnStatus = "loading"
    try {
      const next = await fetchFrontPage({ signal: current.signal })
      if (current.signal.aborted) return
      stories = next
      hnStatus = "ready"
    } catch {
      if (current.signal.aborted) return
      hnStatus = "error"
    }
  }

  async function loadGithub(force = false) {
    githubController?.abort()
    const current = new AbortController()
    githubController = current

    const following = owners
    if (following.length === 0) {
      releases = []
      githubErrors = []
      githubStatus = "ready"
      return
    }

    githubStatus = "loading"
    try {
      const next = force
        ? await refreshFeed(following, { signal: current.signal })
        : await loadFeed(following, { signal: current.signal })
      if (current.signal.aborted) return
      releases = next.items
      githubErrors = next.errors.map((error) => error.message)
      githubStatus = "ready"
    } catch {
      if (current.signal.aborted) return
      githubStatus = "error"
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

  /** Starts the Hacker News stream once; later calls are cheap. */
  function startHn() {
    if (hnStarted) return
    hnStarted = true
    void loadHn()
  }

  /** Starts the GitHub stream and its repository metadata once. */
  function startGithub() {
    if (githubStarted) return
    githubStarted = true
    void loadGithub()
    void loadRepoMeta()
  }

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
  }

  function addOwner(input: string): AddGithubOwnersResult {
    const result = addGithubOwners(owners, input)
    if (result.added.length > 0) {
      settings.update({ githubOwners: result.owners })
      void loadGithub(true)
      void loadRepoMeta()
    }
    return result
  }

  function removeOwner(owner: string) {
    settings.update({
      githubOwners: owners.filter((entry) => entry !== owner),
    })
    void loadGithub(true)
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
    refreshHn: loadHn,
    refreshGithub: () => loadGithub(true),
    addOwner,
    removeOwner,
  }
}
