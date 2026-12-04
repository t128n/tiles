/**
 * Reads tasks from an Orbit instance's public v1 API and caches them in
 * localStorage for ten minutes, keyed by host and workspace ID.
 */

import { readOrbitHost, readTrimmed } from "./settings.svelte"

export const ORBIT_CACHE_KEY = "tiles:orbit:v1"
export const ORBIT_CACHE_MS = 10 * 60 * 1000
export const ORBIT_MAX_ITEMS = 50

export interface OrbitTask {
  id: string
  title: string
  status: string
  priority: string | null
  dueAt: string | null
  url: string | null
  updatedAt: string
}

export interface OrbitConfig {
  host: string
  apiKey: string
  workspaceId?: string
}

export interface OrbitFeed {
  tasks: OrbitTask[]
  workspaceId: string | null
  error: string | null
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface OrbitOptions {
  signal?: AbortSignal
  fetcher?: typeof fetch
  storage?: StorageLike | null
  now?: number
}

interface CacheEntry {
  fetchedAt: number
  host: string
  workspaceId: string
  resolvedWorkspaceId: string | null
  tasks: OrbitTask[]
  error: string | null
}

function readString(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function httpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  try {
    const url = new URL(value)
    if (url.protocol === "http:" || url.protocol === "https:") return url.href
  } catch {
    // Not a valid HTTP(S) URL.
  }
  return null
}

function extractList(payload: unknown, keys: string[]): unknown[] {
  if (Array.isArray(payload)) return payload
  const obj = record(payload)
  for (const key of keys) {
    if (Array.isArray(obj[key])) return obj[key]
  }
  return []
}

export function parseWorkspaces(payload: unknown): string[] {
  const entries = extractList(payload, ["workspaces", "data", "items"])
  const ids: string[] = []
  for (const entry of entries) {
    const id = readString(record(entry).id).trim()
    if (id) ids.push(id)
  }
  return ids
}

export function parseTasks(payload: unknown): OrbitTask[] {
  const entries = extractList(payload, ["tasks", "data", "items"])
  const tasks: OrbitTask[] = []
  const seen = new Set<string>()

  for (const entry of entries) {
    const task = record(entry)
    const id = readString(task.id).trim()
    if (!id || seen.has(id)) continue
    const title = (readString(task.title) || readString(task.name)).trim()
    if (!title) continue
    seen.add(id)

    tasks.push({
      id,
      title: title.slice(0, 240),
      status: readString(task.status).trim() || "open",
      priority: readString(task.priority).trim() || null,
      dueAt:
        readString(task.dueAt).trim() ||
        readString(task.dueDate).trim() ||
        null,
      url: httpUrl(task.url),
      updatedAt:
        readString(task.updatedAt).trim() ||
        readString(task.createdAt).trim(),
    })

    if (tasks.length >= ORBIT_MAX_ITEMS) break
  }

  return tasks
}

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function isTask(value: unknown): value is OrbitTask {
  const task = record(value)
  return (
    typeof task.id === "string" &&
    typeof task.title === "string" &&
    typeof task.status === "string" &&
    (task.priority === null || typeof task.priority === "string") &&
    (task.dueAt === null || typeof task.dueAt === "string") &&
    (task.url === null || httpUrl(task.url) === task.url) &&
    typeof task.updatedAt === "string"
  )
}

function cacheKey(host: string, workspaceId: string): string {
  return `${host}\0${workspaceId}`
}

function readCache(storage: StorageLike | null, now: number): CacheEntry | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(ORBIT_CACHE_KEY)
    if (!raw) return null
    const parsed = record(JSON.parse(raw))
    if (typeof parsed.fetchedAt !== "number") return null
    if (parsed.fetchedAt > now) return null
    if (typeof parsed.host !== "string" || typeof parsed.workspaceId !== "string") {
      return null
    }
    if (!Array.isArray(parsed.tasks)) return null

    const seen = new Set<string>()
    const tasks: OrbitTask[] = []
    for (const value of parsed.tasks) {
      if (!isTask(value) || seen.has(value.id)) return null
      seen.add(value.id)
      tasks.push(value)
    }

    return {
      fetchedAt: parsed.fetchedAt,
      host: parsed.host,
      workspaceId: parsed.workspaceId,
      resolvedWorkspaceId:
        typeof parsed.resolvedWorkspaceId === "string"
          ? parsed.resolvedWorkspaceId
          : null,
      tasks: tasks.slice(0, ORBIT_MAX_ITEMS),
      error: typeof parsed.error === "string" ? parsed.error : null,
    }
  } catch {
    return null
  }
}

function writeCache(
  storage: StorageLike | null,
  entry: Omit<CacheEntry, "fetchedAt">,
  now: number,
): void {
  if (!storage) return
  try {
    storage.setItem(
      ORBIT_CACHE_KEY,
      JSON.stringify({
        fetchedAt: now,
        host: entry.host,
        workspaceId: entry.workspaceId,
        resolvedWorkspaceId: entry.resolvedWorkspaceId,
        tasks: entry.tasks.slice(0, ORBIT_MAX_ITEMS),
        error: entry.error,
      } satisfies CacheEntry),
    )
  } catch {
    // A full or blocked storage only costs the next request.
  }
}

function freshCache(
  storage: StorageLike | null,
  host: string,
  workspaceId: string,
  now: number,
): OrbitFeed | null {
  const cached = readCache(storage, now)
  if (!cached) return null
  if (cacheKey(cached.host, cached.workspaceId) !== cacheKey(host, workspaceId)) {
    return null
  }
  if (now - cached.fetchedAt > ORBIT_CACHE_MS) return null
  return {
    tasks: cached.tasks,
    workspaceId: cached.resolvedWorkspaceId,
    error: cached.error,
  }
}

function corsMessage(): string {
  return "Couldn’t reach Orbit. If Orbit is on another origin, check ORBIT_PUBLIC_ORIGIN and Authorization CORS preflight headers."
}

function authMessage(): string {
  return "Invalid Orbit API key. Check your token in Settings."
}

async function getJson(
  url: string,
  apiKey: string,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<{ ok: true; payload: unknown } | { ok: false; error: string }> {
  let response: Response
  try {
    response = await fetcher(url, {
      signal,
      headers: {
        accept: "application/json",
        authorization: `Bearer ${apiKey}`,
      },
    })
  } catch {
    return { ok: false, error: corsMessage() }
  }

  if (response.status === 401 || response.status === 403) {
    return { ok: false, error: authMessage() }
  }
  if (!response.ok) {
    return { ok: false, error: `Orbit returned ${response.status}.` }
  }

  try {
    return { ok: true, payload: await response.json() }
  } catch {
    return { ok: false, error: "Orbit returned an unexpected payload." }
  }
}

export async function fetchOrbitTasks(
  config: OrbitConfig,
  options: OrbitOptions = {},
): Promise<OrbitFeed> {
  const host = readOrbitHost(config.host)
  const apiKey = readTrimmed(config.apiKey)
  const requestedWorkspaceId = readTrimmed(config.workspaceId)

  if (!host || !apiKey) {
    return { tasks: [], workspaceId: null, error: null }
  }

  const fetcher = options.fetcher ?? fetch
  let workspaceId = requestedWorkspaceId

  if (!workspaceId) {
    const workspaces = await getJson(
      `${host}/api/public/v1/workspaces`,
      apiKey,
      fetcher,
      options.signal,
    )
    if (!workspaces.ok) {
      return { tasks: [], workspaceId: null, error: workspaces.error }
    }
    const first = parseWorkspaces(workspaces.payload)[0]
    if (!first) {
      return {
        tasks: [],
        workspaceId: null,
        error: "No Orbit workspaces found for this API key.",
      }
    }
    workspaceId = first
  }

  const tasksResult = await getJson(
    `${host}/api/public/v1/workspaces/${encodeURIComponent(workspaceId)}/tasks`,
    apiKey,
    fetcher,
    options.signal,
  )
  if (!tasksResult.ok) {
    return { tasks: [], workspaceId, error: tasksResult.error }
  }

  return {
    tasks: parseTasks(tasksResult.payload),
    workspaceId,
    error: null,
  }
}

function store(
  host: string,
  workspaceId: string,
  feed: OrbitFeed,
  options: OrbitOptions,
): OrbitFeed {
  if (options.signal?.aborted) return feed
  const storage =
    options.storage === undefined ? browserStorage() : options.storage
  const now = options.now ?? Date.now()

  let tasks = feed.tasks
  let resolvedWorkspaceId = feed.workspaceId
  let fetchedAt = now

  if (tasks.length === 0 && feed.error !== null) {
    const existing = readCache(storage, now)
    if (
      existing &&
      cacheKey(existing.host, existing.workspaceId) === cacheKey(host, workspaceId)
    ) {
      tasks = existing.tasks
      resolvedWorkspaceId = existing.resolvedWorkspaceId ?? resolvedWorkspaceId
      fetchedAt = existing.fetchedAt
    }
  }

  writeCache(
    storage,
    {
      host,
      workspaceId,
      resolvedWorkspaceId,
      tasks,
      error: feed.error,
    },
    fetchedAt,
  )

  return { tasks, workspaceId: resolvedWorkspaceId, error: feed.error }
}

/**
 * Serves the ten-minute cache when it is fresh for this host and workspace,
 * otherwise fetches. Total failure preserves stale tasks and fetchedAt.
 */
export async function loadOrbitTasks(
  config: OrbitConfig,
  options: OrbitOptions = {},
): Promise<OrbitFeed> {
  const host = readOrbitHost(config.host)
  const apiKey = readTrimmed(config.apiKey)
  const workspaceId = readTrimmed(config.workspaceId)

  if (!host || !apiKey) {
    return { tasks: [], workspaceId: null, error: null }
  }

  const storage =
    options.storage === undefined ? browserStorage() : options.storage
  const now = options.now ?? Date.now()

  const cached = freshCache(storage, host, workspaceId, now)
  if (cached) return cached

  return store(
    host,
    workspaceId,
    await fetchOrbitTasks({ host, apiKey, workspaceId }, options),
    options,
  )
}

/** Bypasses the cache; the refresh button calls this. */
export async function refreshOrbitTasks(
  config: OrbitConfig,
  options: OrbitOptions = {},
): Promise<OrbitFeed> {
  const host = readOrbitHost(config.host)
  const apiKey = readTrimmed(config.apiKey)
  const workspaceId = readTrimmed(config.workspaceId)

  if (!host || !apiKey) {
    return { tasks: [], workspaceId: null, error: null }
  }

  return store(
    host,
    workspaceId,
    await fetchOrbitTasks({ host, apiKey, workspaceId }, options),
    options,
  )
}
