/**
 * The tracker lists repositories through the direct GitHub API (newest and
 * most recently pushed first; ungh's list is the owner's oldest 100 and never
 * shows newer repositories), falling back to the ungh list when the direct
 * API is unreachable or rate-limited. Releases come from ungh per repository.
 * Discovery runs in tranches: the first batch renders immediately and the
 * feed extends repo by repo as the reader scrolls. The ten-minute cache
 * stores the session — candidates, progress and items — so a reload resumes
 * the same feed without new requests; an expired cache is still painted
 * instantly and revalidated in the background (stale-while-revalidate).
 */

export const UNGH_BASE = "https://ungh.cc"
export const GITHUB_API_BASE = "https://api.github.com"
export const GITHUB_CACHE_KEY = "tiles:github:v2"
export const GITHUB_CACHE_MS = 10 * 60 * 1000
/** Candidate repositories are those pushed or created within this window. */
export const GITHUB_RECENT_DAYS = 30
/** Repositories whose releases are fetched per tranche, per owner. */
export const GITHUB_TRANCHE_REPOS = 15

export interface GithubItem {
  id: string
  kind: "release" | "repository"
  owner: string
  repo: string
  title: string
  url: string
  createdAt: string
  /** The release before this one, so the prompt can pin the compare range. */
  previousTag?: string
}

export interface GithubError {
  owner: string
  message: string
}

export interface RepoRef {
  repo: string
  createdAt: string
  pushedAt: string
}

/**
 * One feed session: every candidate repository per owner, how many tranches
 * have been fetched, and the merged items so far, newest first.
 */
export interface GithubFeedSession {
  owners: string[]
  candidatesByOwner: Record<string, RepoRef[]>
  fetchedByOwner: Record<string, number>
  items: GithubItem[]
  errors: GithubError[]
  hasMore: boolean
  fetchedAt: number
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface GithubOptions {
  signal?: AbortSignal
  fetcher?: typeof fetch
  storage?: StorageLike | null
  now?: number
}

function readString(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {}
}

function httpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  try {
    const url = new URL(value)
    if (url.protocol === "http:" || url.protocol === "https:") return url.href
  } catch {
    // Not an address.
  }
  return null
}

function recent(iso: string, now: number): boolean {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return false
  return now - time <= GITHUB_RECENT_DAYS * 24 * 60 * 60 * 1000
}

export function parseRepos(payload: unknown): RepoRef[] {
  const repos = record(payload).repos
  if (!Array.isArray(repos)) return []
  const parsed: RepoRef[] = []
  for (const entry of repos) {
    const repo = readString(record(entry).repo)
    if (!repo) continue
    parsed.push({
      repo,
      createdAt: readString(record(entry).createdAt),
      pushedAt: readString(record(entry).pushedAt),
    })
  }
  return parsed
}

/** Reads repository dates from a direct GitHub API list payload. */
export function parseGithubRepos(payload: unknown): RepoRef[] {
  if (!Array.isArray(payload)) return []
  const parsed: RepoRef[] = []
  for (const entry of payload) {
    const repo = readString(record(entry).full_name)
    if (!repo) continue
    parsed.push({
      repo,
      createdAt: readString(record(entry).created_at),
      pushedAt: readString(record(entry).pushed_at),
    })
  }
  return parsed
}

/**
 * Repositories worth asking for releases: pushed or created within the
 * window, most recent activity (either date) first. Stable for ties.
 */
export function candidateRepos(repos: RepoRef[], now: number): RepoRef[] {
  const activity = (repo: RepoRef) =>
    Math.max(Date.parse(repo.pushedAt) || 0, Date.parse(repo.createdAt) || 0)
  return repos
    .filter((repo) => recent(repo.pushedAt, now) || recent(repo.createdAt, now))
    .sort((left, right) => activity(right) - activity(left))
}

/** Repositories created within the window, newest first. */
export function repoItems(repos: RepoRef[], now: number): GithubItem[] {
  return repos
    .filter((repo) => recent(repo.createdAt, now))
    .map((repo) => {
      const [owner, name] = repo.repo.split("/")
      return {
        id: `repo:${repo.repo}`,
        kind: "repository" as const,
        owner: owner || repo.repo,
        repo: name || repo.repo,
        title: name || repo.repo,
        url: `https://github.com/${repo.repo}`,
        createdAt: repo.createdAt,
      }
    })
}

/**
 * Every listed release, newest first, except drafts and prereleases. The
 * previous kept tag is retained: it is the base of the changelog range.
 */
export function parseReleases(repo: string, payload: unknown): GithubItem[] {
  const releases = record(payload).releases
  if (!Array.isArray(releases)) return []
  const [owner, name] = repo.split("/")

  const parsed: { tag: string; title: string; createdAt: string }[] = []
  for (const entry of releases) {
    const release = record(entry)
    if (release.draft === true || release.prerelease === true) continue
    const tag = readString(release.tag)
    if (!tag) continue
    parsed.push({
      tag,
      title: (readString(release.name) || tag).slice(0, 240),
      createdAt: readString(release.publishedAt) || readString(release.createdAt),
    })
  }

  return parsed.map((release, index) => {
    const previousTag = parsed[index + 1]?.tag
    return {
      id: `release:${repo}:${release.tag}`,
      kind: "release" as const,
      owner: owner || repo,
      repo: name || repo,
      title: release.title,
      url: `https://github.com/${repo}/releases/tag/${encodeURIComponent(release.tag)}`,
      createdAt: release.createdAt,
      ...(previousTag ? { previousTag } : {}),
    }
  })
}

const relativeTimeFormatter = new Intl.RelativeTimeFormat(undefined, {
  numeric: "auto",
})

export function relativeTime(iso: string, now = Date.now()): string {
  const then = Date.parse(iso)
  if (!Number.isFinite(then)) return ""
  const minutes = Math.round((then - now) / 60_000)
  if (Math.abs(minutes) < 60) {
    return relativeTimeFormatter.format(minutes, "minute")
  }
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) {
    return relativeTimeFormatter.format(hours, "hour")
  }
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 30) {
    return relativeTimeFormatter.format(days, "day")
  }
  return relativeTimeFormatter.format(Math.round(days / 30), "month")
}

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function isItem(value: unknown): value is GithubItem {
  const item = record(value)
  return (
    typeof item.id === "string" &&
    (item.kind === "release" || item.kind === "repository") &&
    typeof item.owner === "string" &&
    typeof item.repo === "string" &&
    typeof item.title === "string" &&
    typeof item.createdAt === "string" &&
    httpUrl(item.url) === item.url
  )
}

function isError(value: unknown): value is GithubError {
  const error = record(value)
  return typeof error.owner === "string" && typeof error.message === "string"
}

function isRepoRef(value: unknown): value is RepoRef {
  const repo = record(value)
  return (
    typeof repo.repo === "string" &&
    typeof repo.createdAt === "string" &&
    typeof repo.pushedAt === "string"
  )
}

function ownerKey(owners: string[]): string {
  return owners
    .map((owner) => owner.toLowerCase())
    .sort()
    .join(",")
}

function computeHasMore(session: Omit<GithubFeedSession, "hasMore">): boolean {
  return session.owners.some(
    (owner) =>
      (session.fetchedByOwner[owner] ?? 0) <
      (session.candidatesByOwner[owner]?.length ?? 0),
  )
}

function withHasMore(
  session: Omit<GithubFeedSession, "hasMore">,
): GithubFeedSession {
  return { ...session, hasMore: computeHasMore(session) }
}

function readCache(
  storage: StorageLike | null,
  now: number,
): GithubFeedSession | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(GITHUB_CACHE_KEY)
    if (!raw) return null
    const parsed = record(JSON.parse(raw))
    if (typeof parsed.fetchedAt !== "number") return null
    if (parsed.fetchedAt > now) return null
    if (!Array.isArray(parsed.owners) || !Array.isArray(parsed.items)) return null

    const seen = new Set<string>()
    const items: GithubItem[] = []
    for (const value of parsed.items) {
      if (!isItem(value) || seen.has(value.id)) return null
      seen.add(value.id)
      items.push(value)
    }

    const candidatesByOwner: Record<string, RepoRef[]> = {}
    const rawCandidates = record(parsed.candidatesByOwner)
    for (const [owner, value] of Object.entries(rawCandidates)) {
      if (!Array.isArray(value) || !value.every(isRepoRef)) return null
      candidatesByOwner[owner] = value
    }

    const fetchedByOwner: Record<string, number> = {}
    for (const [owner, value] of Object.entries(record(parsed.fetchedByOwner))) {
      if (typeof value !== "number" || !Number.isFinite(value)) return null
      fetchedByOwner[owner] = value
    }

    const errors = Array.isArray(parsed.errors)
      ? parsed.errors.filter(isError)
      : []

    return withHasMore({
      fetchedAt: parsed.fetchedAt,
      owners: parsed.owners.filter(
        (owner): owner is string => typeof owner === "string",
      ),
      candidatesByOwner,
      fetchedByOwner,
      items,
      errors,
    })
  } catch {
    return null
  }
}

function writeCache(
  storage: StorageLike | null,
  session: GithubFeedSession,
): void {
  if (!storage) return
  try {
    storage.setItem(
      GITHUB_CACHE_KEY,
      JSON.stringify({
        fetchedAt: session.fetchedAt,
        owners: session.owners,
        candidatesByOwner: session.candidatesByOwner,
        fetchedByOwner: session.fetchedByOwner,
        items: session.items,
        errors: session.errors,
      }),
    )
  } catch {
    // A full or blocked storage only costs the next request.
  }
}

async function loadRepos(
  owner: string,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<{ ok: true; repos: RepoRef[] } | { ok: false; message: string }> {
  const endpoints = [
    `${UNGH_BASE}/orgs/${encodeURIComponent(owner)}/repos`,
    `${UNGH_BASE}/users/${encodeURIComponent(owner)}/repos`,
  ]

  for (const [index, endpoint] of endpoints.entries()) {
    let response: Response
    try {
      response = await fetcher(endpoint, {
        signal,
        headers: { accept: "application/json" },
      })
    } catch {
      return { ok: false, message: "Couldn’t reach GitHub." }
    }
    if (response.ok) {
      try {
        return { ok: true, repos: parseRepos(await response.json()) }
      } catch {
        return { ok: false, message: "GitHub returned an unexpected payload." }
      }
    }
    if (response.status === 404 && index === 0) continue
    if (response.status === 404) {
      return { ok: false, message: `Unknown GitHub owner “${owner}”.` }
    }
    return { ok: false, message: `GitHub returned ${response.status}.` }
  }

  return { ok: false, message: `Unknown GitHub owner “${owner}”.` }
}

async function loadGithubList(
  owner: string,
  sort: "created" | "pushed",
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<RepoRef[] | null> {
  const query = `sort=${sort}&direction=desc&per_page=100`
  const endpoints = [
    `${GITHUB_API_BASE}/orgs/${encodeURIComponent(owner)}/repos?${query}`,
    `${GITHUB_API_BASE}/users/${encodeURIComponent(owner)}/repos?${query}`,
  ]

  for (const [index, endpoint] of endpoints.entries()) {
    let response: Response
    try {
      response = await fetcher(endpoint, {
        signal,
        headers: { accept: "application/vnd.github+json" },
      })
    } catch {
      return null
    }
    if (response.ok) {
      try {
        return parseGithubRepos(await response.json())
      } catch {
        return null
      }
    }
    if (response.status === 404 && index === 0) continue
    return null
  }
  return null
}

async function loadReposDirect(
  owner: string,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<RepoRef[] | null> {
  const [created, pushed] = await Promise.all([
    loadGithubList(owner, "created", fetcher, signal),
    loadGithubList(owner, "pushed", fetcher, signal),
  ])
  // Either list failing means half the discovery view is missing; the
  // caller's ungh fallback beats a silently partial direct result.
  if (!created || !pushed) return null
  const seen = new Set<string>()
  const merged: RepoRef[] = []
  for (const repo of [...(created ?? []), ...(pushed ?? [])]) {
    if (seen.has(repo.repo)) continue
    seen.add(repo.repo)
    merged.push(repo)
  }
  return merged
}

/** Null when the request failed, so the caller can retry this tranche. */
async function loadReleases(
  repo: string,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<GithubItem[] | null> {
  try {
    const response = await fetcher(
      `${UNGH_BASE}/repos/${repo}/releases`,
      { signal, headers: { accept: "application/json" } },
    )
    if (!response.ok) return null
    return parseReleases(repo, await response.json())
  } catch {
    return null
  }
}

/**
 * Fetches releases for one tranche. Only the leading run of successes counts
 * as fetched: a failed repository stays at the head of the next tranche for
 * retry instead of being skipped for the session.
 */
async function fetchReleasesFor(
  candidates: RepoRef[],
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<{ items: GithubItem[]; fetched: number }> {
  const results = await Promise.all(
    candidates.map((repo) => loadReleases(repo.repo, fetcher, signal)),
  )
  let fetched = 0
  while (fetched < results.length && results[fetched] !== null) fetched++
  return { items: results.flatMap((result) => result ?? []), fetched }
}

function mergeItems(items: GithubItem[]): GithubItem[] {
  const seen = new Set<string>()
  const merged: GithubItem[] = []
  for (const item of items) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    merged.push(item)
  }
  merged.sort(
    (left, right) =>
      (Date.parse(right.createdAt) || 0) - (Date.parse(left.createdAt) || 0),
  )
  return merged
}

function resolveStorage(options: GithubOptions): StorageLike | null {
  return options.storage === undefined ? browserStorage() : options.storage
}

function emptySession(owners: string[], fetchedAt: number): GithubFeedSession {
  return withHasMore({
    owners,
    candidatesByOwner: {},
    fetchedByOwner: {},
    items: [],
    errors: [],
    fetchedAt,
  })
}

/**
 * Starts a feed session: serves the ten-minute cache when fresh for these
 * owners, otherwise discovers candidates and fetches the first tranche. A
 * total failure keeps the cached session's items and records the errors,
 * without refreshing the cache timestamp.
 */
async function startFeed(
  owners: string[],
  options: GithubOptions,
  force: boolean,
): Promise<GithubFeedSession> {
  const now = options.now ?? Date.now()
  if (owners.length === 0) return emptySession([], now)

  const storage = resolveStorage(options)
  const cached = readCache(storage, now)
  const cachedSession =
    cached && ownerKey(cached.owners) === ownerKey(owners) ? cached : null
  if (
    !force &&
    cachedSession &&
    now - cachedSession.fetchedAt <= GITHUB_CACHE_MS
  ) {
    return cachedSession
  }

  const fetcher = options.fetcher ?? fetch
  const results = await Promise.all(
    owners.map(async (owner) => {
      const direct = await loadReposDirect(owner, fetcher, options.signal)
      const cachedOwner = cachedSession?.owners.find(
        (cached) => cached.toLowerCase() === owner.toLowerCase(),
      )

      let repos: RepoRef[]
      if (direct) {
        repos = direct
      } else {
        const ungh = await loadRepos(owner, fetcher, options.signal)
        if (!ungh.ok) {
          return {
            owner,
            candidates: [] as RepoRef[],
            fetched: 0,
            items: [] as GithubItem[],
            error: { owner, message: ungh.message } as GithubError,
          }
        }
        if (cachedOwner && cachedSession) {
          return {
            owner,
            candidates: cachedSession.candidatesByOwner[cachedOwner] ?? [],
            fetched: cachedSession.fetchedByOwner[cachedOwner] ?? 0,
            items: cachedSession.items.filter(
              (item) => item.owner.toLowerCase() === owner.toLowerCase(),
            ),
            error:
              cachedSession.errors.find(
                (error) => error.owner.toLowerCase() === owner.toLowerCase(),
              ) ?? null,
          }
        }
        repos = ungh.repos
      }
      const candidates = candidateRepos(repos, now)
      const tranche = candidates.slice(0, GITHUB_TRANCHE_REPOS)
      const candidateNames = new Set(
        candidates.map((candidate) => candidate.repo.toLowerCase()),
      )
      const { items: releases, fetched } = await fetchReleasesFor(
        tranche,
        fetcher,
        options.signal,
      )
      const cachedItems =
        cachedSession?.items.filter(
          (item) =>
            item.owner.toLowerCase() === owner.toLowerCase() &&
            candidateNames.has(`${item.owner}/${item.repo}`.toLowerCase()),
        ) ?? []
      return {
        owner,
        candidates,
        fetched,
        items: [...repoItems(repos, now), ...cachedItems, ...releases],
        error: null as GithubError | null,
      }
    }),
  )

  const session = withHasMore({
    owners: [...owners],
    candidatesByOwner: Object.fromEntries(
      results.map((result) => [result.owner, result.candidates]),
    ),
    fetchedByOwner: Object.fromEntries(
      results.map((result) => [result.owner, result.fetched]),
    ),
    items: mergeItems(results.flatMap((result) => result.items)),
    errors: results.flatMap((result) => (result.error ? [result.error] : [])),
    fetchedAt: now,
  })

  if (options.signal?.aborted) return session

  if (session.items.length === 0 && session.errors.length > 0 && cachedSession) {
    const stale = withHasMore({ ...cachedSession, errors: session.errors })
    writeCache(storage, stale)
    return stale
  }

  writeCache(storage, session)
  return session
}

export async function startGithubFeed(
  owners: string[],
  options: GithubOptions = {},
): Promise<GithubFeedSession> {
  return startFeed(owners, options, false)
}

/** Bypasses the cache; the refresh button calls this. */
export async function refreshGithubFeed(
  owners: string[],
  options: GithubOptions = {},
): Promise<GithubFeedSession> {
  return startFeed(owners, options, true)
}

/**
 * The cached session for these owners in any state of freshness, so the
 * feed can paint it instantly and revalidate in the background
 * (stale-while-revalidate). Null when the cache is missing, poisoned, or
 * belongs to a different owner set.
 */
export function readCachedGithubSession(
  owners: string[],
  options: GithubOptions = {},
): GithubFeedSession | null {
  const now = options.now ?? Date.now()
  const cached = readCache(resolveStorage(options), now)
  if (!cached || ownerKey(cached.owners) !== ownerKey(owners)) return null
  return cached
}

export function githubCacheIsFresh(
  session: GithubFeedSession | null,
  now = Date.now(),
): boolean {
  return session !== null && now - session.fetchedAt <= GITHUB_CACHE_MS
}

/**
 * Fetches the next tranche of candidates for every owner that has more,
 * merges the releases in, and caches the extended session (keeping the
 * original discovery timestamp).
 */
export async function extendGithubFeed(
  session: GithubFeedSession,
  options: GithubOptions = {},
): Promise<GithubFeedSession> {
  const fetcher = options.fetcher ?? fetch
  const storage = resolveStorage(options)
  const additions: Record<string, number> = {}

  const perOwner = await Promise.all(
    session.owners.map(async (owner) => {
      const candidates = session.candidatesByOwner[owner] ?? []
      const fetched = session.fetchedByOwner[owner] ?? 0
      const next = candidates.slice(fetched, fetched + GITHUB_TRANCHE_REPOS)
      if (next.length === 0) {
        additions[owner] = 0
        return [] as GithubItem[]
      }
      const { items, fetched: succeeded } = await fetchReleasesFor(
        next,
        fetcher,
        options.signal,
      )
      additions[owner] = succeeded
      return items
    }),
  )

  if (options.signal?.aborted) return session

  const extended = withHasMore({
    ...session,
    fetchedByOwner: Object.fromEntries(
      session.owners.map((owner) => [
        owner,
        (session.fetchedByOwner[owner] ?? 0) + (additions[owner] ?? 0),
      ]),
    ),
    items: mergeItems([...session.items, ...perOwner.flat()]),
  })

  writeCache(storage, extended)
  return extended
}
