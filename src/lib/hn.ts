/**
 * The Algolia Hacker News API is CORS-open, so the browser can read the front
 * page directly. hnrss.org is not, which is why this does not use it.
 */
export const HN_FRONT_PAGE_API =
  "https://hn.algolia.com/api/v1/search?tags=front_page"

export interface HnStory {
  id: string
  title: string
  url: string
  points: number
  comments: number
  /** When the story was posted, in epoch milliseconds. */
  createdAt: number | null
  author?: string
}

interface AlgoliaHit {
  objectID?: unknown
  title?: unknown
  story_title?: unknown
  url?: unknown
  points?: unknown
  num_comments?: unknown
  created_at_i?: unknown
  author?: unknown
}

function timestamp(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null
  }
  return Math.round(value * 1000)
}

function safeUrl(value: unknown, id: string): string {
  if (typeof value === "string") {
    try {
      const url = new URL(value)
      if (url.protocol === "http:" || url.protocol === "https:") return url.href
    } catch {
      // Fall back to the discussion thread below.
    }
  }
  return `https://news.ycombinator.com/item?id=${encodeURIComponent(id)}`
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : 0
}

export function parseFrontPage(payload: unknown): HnStory[] {
  const hits = (payload as { hits?: unknown } | null)?.hits
  if (!Array.isArray(hits)) {
    throw new Error("Hacker News returned an unexpected payload.")
  }

  const stories: HnStory[] = []
  const seen = new Set<string>()
  for (const entry of hits) {
    if (!entry || typeof entry !== "object") continue
    const hit = entry as AlgoliaHit
    const id = typeof hit.objectID === "string" ? hit.objectID : ""
    const title =
      (typeof hit.title === "string" ? hit.title : "") ||
      (typeof hit.story_title === "string" ? hit.story_title : "")
    if (!id || !title.trim() || seen.has(id)) continue
    seen.add(id)
    stories.push({
      id,
      title: title.trim().slice(0, 240),
      url: safeUrl(hit.url, id),
      points: count(hit.points),
      comments: count(hit.num_comments),
      createdAt: timestamp(hit.created_at_i),
      ...(typeof hit.author === "string" && hit.author
        ? { author: hit.author.slice(0, 80) }
        : {}),
    })
    if (stories.length >= 40) break
  }
  return stories
}

export interface FetchFrontPageOptions {
  signal?: AbortSignal
  fetcher?: typeof fetch
}

export async function fetchFrontPage(
  options: FetchFrontPageOptions = {},
): Promise<HnStory[]> {
  const fetcher = options.fetcher ?? fetch
  const response = await fetcher(HN_FRONT_PAGE_API, {
    signal: options.signal,
    headers: { accept: "application/json" },
  })
  if (!response.ok) {
    throw new Error(`Hacker News returned ${response.status}.`)
  }
  return parseFrontPage(await response.json())
}

/**
 * The last good front page, persisted so a reload paints stories instantly
 * and revalidates in the background (stale-while-revalidate). A cache older
 * than {@link HN_CACHE_MS} is still served; it is only refreshed.
 */
export const HN_CACHE_KEY = "tiles:hn:v1"
export const HN_CACHE_MS = 5 * 60 * 1000

export interface HnCache {
  fetchedAt: number
  stories: HnStory[]
}

export interface HnStorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface HnCacheOptions {
  storage?: HnStorageLike | null
  now?: number
}

function browserStorage(): HnStorageLike | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function resolveStorage(options: HnCacheOptions): HnStorageLike | null {
  return options.storage === undefined ? browserStorage() : options.storage
}

function isStory(value: unknown): value is HnStory {
  if (!value || typeof value !== "object") return false
  const story = value as Record<string, unknown>
  if (typeof story.id !== "string" || !story.id) return false
  if (typeof story.title !== "string" || !story.title.trim()) return false
  if (typeof story.url !== "string") return false
  try {
    const url = new URL(story.url)
    if (url.protocol !== "http:" && url.protocol !== "https:") return false
  } catch {
    return false
  }
  if (typeof story.points !== "number" || !Number.isFinite(story.points)) return false
  if (typeof story.comments !== "number" || !Number.isFinite(story.comments)) return false
  if (
    story.createdAt !== null &&
    (typeof story.createdAt !== "number" || !Number.isFinite(story.createdAt))
  ) {
    return false
  }
  if (story.author !== undefined && typeof story.author !== "string") return false
  return true
}

/** Reads the cached front page in any state of freshness, or null. */
export function readHnCache(options: HnCacheOptions = {}): HnCache | null {
  const storage = resolveStorage(options)
  if (!storage) return null
  const now = options.now ?? Date.now()
  try {
    const raw = storage.getItem(HN_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { fetchedAt?: unknown; stories?: unknown }
    if (typeof parsed.fetchedAt !== "number" || !Number.isFinite(parsed.fetchedAt)) {
      return null
    }
    if (parsed.fetchedAt > now) return null
    if (!Array.isArray(parsed.stories) || parsed.stories.length === 0) return null
    const seen = new Set<string>()
    const stories: HnStory[] = []
    for (const value of parsed.stories) {
      if (!isStory(value) || seen.has(value.id)) return null
      seen.add(value.id)
      stories.push(value)
    }
    return { fetchedAt: parsed.fetchedAt, stories }
  } catch {
    return null
  }
}

export function writeHnCache(stories: HnStory[], options: HnCacheOptions = {}): void {
  const storage = resolveStorage(options)
  if (!storage || stories.length === 0) return
  try {
    storage.setItem(
      HN_CACHE_KEY,
      JSON.stringify({ fetchedAt: options.now ?? Date.now(), stories }),
    )
  } catch {
    // A full or blocked storage only costs the next request.
  }
}

export function hnCacheIsFresh(cache: HnCache | null, now = Date.now()): boolean {
  return cache !== null && now - cache.fetchedAt <= HN_CACHE_MS
}
