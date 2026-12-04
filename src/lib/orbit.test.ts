import { describe, expect, test, vi } from "vitest"
import {
  ORBIT_CACHE_KEY,
  ORBIT_CACHE_MS,
  ORBIT_MAX_ITEMS,
  fetchOrbitTasks,
  loadOrbitTasks,
  parseTasks,
  parseWorkspaces,
  refreshOrbitTasks,
  type OrbitTask,
} from "./orbit"

type Storage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function memory(initial?: string): Storage & { value: string | null } {
  let value = initial ?? null
  return {
    get value() {
      return value
    },
    set value(next) {
      value = next
    },
    getItem: () => value,
    setItem: (_key, next) => {
      value = next
    },
  }
}

function response(payload: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => payload,
  } as unknown as Response
}

const config = {
  host: "https://app.orbit.so/",
  apiKey: "orb_test_key",
  workspaceId: "ws_1",
}

const sampleTasks: OrbitTask[] = [
  {
    id: "t1",
    title: "Ship Ticket 3a",
    status: "in_progress",
    priority: "high",
    dueAt: "2026-12-05T00:00:00Z",
    url: "https://app.orbit.so/tasks/t1",
    updatedAt: "2026-12-04T10:00:00Z",
  },
]

describe("Orbit client", () => {
  test("parses workspaces from object or array payloads", () => {
    expect(parseWorkspaces({ workspaces: [{ id: "ws_1" }, { id: " " }] })).toEqual([
      "ws_1",
    ])
    expect(parseWorkspaces({ data: [{ id: "ws_2" }] })).toEqual(["ws_2"])
    expect(parseWorkspaces([{ id: "ws_3" }])).toEqual(["ws_3"])
    expect(parseWorkspaces(null)).toEqual([])
  })

  test("parses tasks, deduplicates IDs, and sanitizes URLs", () => {
    const parsed = parseTasks({
      tasks: [
        {
          id: "t1",
          title: "First",
          status: "todo",
          priority: "high",
          dueAt: "2026-12-05T00:00:00Z",
          url: "https://app.orbit.so/t1",
          updatedAt: "2026-12-04T10:00:00Z",
        },
        {
          id: "t1",
          title: "Duplicate",
        },
        {
          id: "t2",
          name: "Fallback name",
          url: "javascript:alert(1)",
          createdAt: "2026-12-04T09:00:00Z",
        },
        {
          id: "t3",
          title: "   ",
        },
      ],
    })

    expect(parsed).toEqual([
      {
        id: "t1",
        title: "First",
        status: "todo",
        priority: "high",
        dueAt: "2026-12-05T00:00:00Z",
        url: "https://app.orbit.so/t1",
        updatedAt: "2026-12-04T10:00:00Z",
      },
      {
        id: "t2",
        title: "Fallback name",
        status: "open",
        priority: null,
        dueAt: null,
        url: null,
        updatedAt: "2026-12-04T09:00:00Z",
      },
    ])
  })

  test("caps parsed tasks at ORBIT_MAX_ITEMS", () => {
    const many = Array.from({ length: ORBIT_MAX_ITEMS + 10 }, (_, i) => ({
      id: `t-${i}`,
      title: `Task ${i}`,
    }))
    expect(parseTasks({ tasks: many })).toHaveLength(ORBIT_MAX_ITEMS)
  })

  test("fetches tasks directly when workspaceId is provided", async () => {
    const fetcher = vi.fn(async () =>
      response({
        tasks: [
          {
            id: "t1",
            title: "Ship Ticket 3a",
            status: "in_progress",
            priority: "high",
            dueAt: "2026-12-05T00:00:00Z",
            url: "https://app.orbit.so/tasks/t1",
            updatedAt: "2026-12-04T10:00:00Z",
          },
        ],
      }),
    ) as unknown as typeof fetch

    const feed = await fetchOrbitTasks(config, { fetcher })
    expect(feed).toEqual({
      tasks: sampleTasks,
      workspaceId: "ws_1",
      error: null,
    })
    expect(fetcher).toHaveBeenCalledWith(
      "https://app.orbit.so/api/public/v1/workspaces/ws_1/tasks",
      expect.objectContaining({
        headers: {
          accept: "application/json",
          authorization: "Bearer orb_test_key",
        },
      }),
    )
  })

  test("auto-discovers the first workspace when workspaceId is empty", async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      const target = String(url)
      if (target.endsWith("/api/public/v1/workspaces")) {
        return response({ workspaces: [{ id: "ws_auto" }, { id: "ws_second" }] })
      }
      if (target.endsWith("/api/public/v1/workspaces/ws_auto/tasks")) {
        return response({ tasks: [{ id: "t1", title: "Discovered" }] })
      }
      return response({}, 404)
    }) as unknown as typeof fetch

    const feed = await fetchOrbitTasks(
      { host: "https://app.orbit.so", apiKey: "orb_key", workspaceId: "" },
      { fetcher },
    )
    expect(feed.workspaceId).toBe("ws_auto")
    expect(feed.error).toBeNull()
    expect(feed.tasks[0]?.title).toBe("Discovered")
  })

  test("reports an error when auto-discovery finds no workspaces", async () => {
    const fetcher = vi.fn(async () =>
      response({ workspaces: [] }),
    ) as unknown as typeof fetch

    const feed = await fetchOrbitTasks(
      { host: "https://app.orbit.so", apiKey: "orb_key" },
      { fetcher },
    )
    expect(feed.tasks).toEqual([])
    expect(feed.error).toContain("No Orbit workspaces")
  })

  test("maps 401 and 403 to an invalid API key message", async () => {
    for (const status of [401, 403]) {
      const fetcher = vi.fn(async () =>
        response({}, status),
      ) as unknown as typeof fetch
      const feed = await fetchOrbitTasks(config, { fetcher })
      expect(feed.error).toContain("Invalid Orbit API key")
    }
  })

  test("maps network/CORS failures to a CORS troubleshooting message", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch")
    }) as unknown as typeof fetch

    const feed = await fetchOrbitTasks(config, { fetcher })
    expect(feed.error).toContain("ORBIT_PUBLIC_ORIGIN")
    expect(feed.error).toContain("Authorization")
  })

  test("makes no request when host or apiKey is missing", async () => {
    const fetcher = vi.fn() as unknown as typeof fetch
    expect(
      await loadOrbitTasks({ host: "", apiKey: "orb_key" }, { storage: memory(), fetcher }),
    ).toEqual({ tasks: [], workspaceId: null, error: null })
    expect(
      await loadOrbitTasks({ host: "https://app.orbit.so", apiKey: "" }, { storage: memory(), fetcher }),
    ).toEqual({ tasks: [], workspaceId: null, error: null })
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe("Orbit cache", () => {
  function entry(overrides: Record<string, unknown> = {}) {
    return JSON.stringify({
      fetchedAt: 1_000,
      host: "https://app.orbit.so",
      workspaceId: "ws_1",
      resolvedWorkspaceId: "ws_1",
      tasks: sampleTasks,
      error: null,
      ...overrides,
    })
  }

  test("serves a fresh cache without fetching", async () => {
    const storage = memory(entry())
    const fetcher = vi.fn() as unknown as typeof fetch

    const feed = await loadOrbitTasks(config, {
      storage,
      fetcher,
      now: 1_000 + ORBIT_CACHE_MS - 1,
    })
    expect(feed).toEqual({
      tasks: sampleTasks,
      workspaceId: "ws_1",
      error: null,
    })
    expect(fetcher).not.toHaveBeenCalled()
  })

  test("ignores cache for a different host or workspaceId", async () => {
    const storage = memory(entry())
    const fetcher = vi.fn(async () =>
      response({ tasks: [{ id: "t2", title: "Other" }] }),
    ) as unknown as typeof fetch

    const feed = await loadOrbitTasks(
      { ...config, workspaceId: "ws_other" },
      { storage, fetcher, now: 1_001 },
    )
    expect(fetcher).toHaveBeenCalled()
    expect(feed.tasks[0]?.id).toBe("t2")
  })

  test("rejects a poisoned cache", async () => {
    const storage = memory(
      entry({
        tasks: [{ ...sampleTasks[0], url: "javascript:alert(1)" }],
      }),
    )
    const fetcher = vi.fn(async () =>
      response({ tasks: [{ id: "t1", title: "Clean" }] }),
    ) as unknown as typeof fetch

    const feed = await loadOrbitTasks(config, { storage, fetcher, now: 1_001 })
    expect(fetcher).toHaveBeenCalled()
    expect(feed.tasks[0]?.title).toBe("Clean")
  })

  test("preserves stale tasks and fetchedAt on total failure so retries are not locked out", async () => {
    const storage = memory(entry({ fetchedAt: 1_000 }))
    const failing = vi.fn(async () =>
      response({}, 500),
    ) as unknown as typeof fetch
    const expiredAt = 1_000 + ORBIT_CACHE_MS + 1

    const failed = await loadOrbitTasks(config, {
      storage,
      fetcher: failing,
      now: expiredAt,
    })
    expect(failed.tasks).toEqual(sampleTasks)
    expect(failed.error).toBe("Orbit returned 500.")
    expect(JSON.parse(storage.value!).fetchedAt).toBe(1_000)

    const recovering = vi.fn(async () =>
      response({ tasks: [{ id: "t2", title: "Recovered" }] }),
    ) as unknown as typeof fetch
    const recovered = await loadOrbitTasks(config, {
      storage,
      fetcher: recovering,
      now: expiredAt + 1,
    })
    expect(recovering).toHaveBeenCalled()
    expect(recovered.error).toBeNull()
    expect(recovered.tasks[0]?.title).toBe("Recovered")
  })

  test("refreshOrbitTasks bypasses fresh cache", async () => {
    const storage = memory(entry())
    const fetcher = vi.fn(async () =>
      response({ tasks: [{ id: "t2", title: "Fresh" }] }),
    ) as unknown as typeof fetch

    const feed = await refreshOrbitTasks(config, {
      storage,
      fetcher,
      now: 1_001,
    })
    expect(fetcher).toHaveBeenCalled()
    expect(feed.tasks[0]?.title).toBe("Fresh")
  })

  test("does not cache an aborted fetch", async () => {
    const controller = new AbortController()
    const storage = memory()
    const fetcher = vi.fn(async () => {
      controller.abort()
      return response({ tasks: [{ id: "t1", title: "Aborted" }] })
    }) as unknown as typeof fetch

    await refreshOrbitTasks(config, {
      storage,
      fetcher,
      signal: controller.signal,
      now: 5_000,
    })
    expect(storage.value).toBeNull()
  })

  test("uses its own cache key", () => {
    expect(ORBIT_CACHE_KEY).toBe("tiles:orbit:v1")
  })
})
