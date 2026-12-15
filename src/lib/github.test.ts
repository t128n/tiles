import { describe, expect, test, vi } from "vitest"
import {
  GITHUB_CACHE_KEY,
  GITHUB_CACHE_MS,
  GITHUB_TRANCHE_REPOS,
  candidateRepos,
  extendGithubFeed,
  githubCacheIsFresh,
  parseGithubRepos,
  parseReleases,
  parseRepos,
  readCachedGithubSession,
  refreshGithubFeed,
  relativeTime,
  repoItems,
  startGithubFeed,
} from "./github"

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

const now = Date.parse("2026-11-14T12:00:00Z")

const repos = {
  repos: [
    {
      repo: "acme/lib",
      createdAt: "2026-11-10T00:00:00Z",
      pushedAt: "2026-11-14T00:00:00Z",
    },
    {
      repo: "acme/old",
      createdAt: "2020-01-01T00:00:00Z",
      pushedAt: "2026-11-13T00:00:00Z",
    },
    {
      repo: "acme/silent",
      createdAt: "2020-02-01T00:00:00Z",
      pushedAt: "2020-03-01T00:00:00Z",
    },
  ],
}

const apiRepos = repos.repos.map((repo) => ({
  full_name: repo.repo,
  created_at: repo.createdAt,
  pushed_at: repo.pushedAt,
}))

const releases = {
  releases: [
    { tag: "v2.0.0", name: "Lib 2.0", publishedAt: "2026-11-13T00:00:00Z" },
    { tag: "v0.1.0", name: "", publishedAt: "2020-01-01T00:00:00Z" },
  ],
}

function router(options: {
  apiOrg?: number
  apiUser?: number
  unghOrg?: number
  unghUser?: number
  apiPayload?: unknown
  unghPayload?: unknown
  release?: unknown
}) {
  return vi.fn(async (url: string | URL | Request) => {
    const target = String(url)
    if (target.includes("api.github.com")) {
      if (target.includes("/orgs/") && options.apiOrg) {
        return response({}, options.apiOrg)
      }
      if (target.includes("/users/") && options.apiUser) {
        return response({}, options.apiUser)
      }
      return response(options.apiPayload ?? apiRepos)
    }
    if (target.includes("/releases")) {
      return response(options.release ?? releases)
    }
    if (target.includes("/orgs/")) {
      if (options.unghOrg) return response({}, options.unghOrg)
      return response(options.unghPayload ?? repos)
    }
    if (target.includes("/users/")) {
      if (options.unghUser) return response({}, options.unghUser)
      return response(options.unghPayload ?? repos)
    }
    return response({})
  }) as unknown as typeof fetch
}

type Fetcher = typeof fetch

function calls(fetcher: Fetcher): unknown[][] {
  return (fetcher as unknown as { mock: { calls: unknown[][] } }).mock.calls
}

describe("GitHub repositories and releases", () => {
  test("reads repository dates from the ungh payload", () => {
    expect(parseRepos(repos)).toEqual([
      {
        repo: "acme/lib",
        createdAt: "2026-11-10T00:00:00Z",
        pushedAt: "2026-11-14T00:00:00Z",
      },
      {
        repo: "acme/old",
        createdAt: "2020-01-01T00:00:00Z",
        pushedAt: "2026-11-13T00:00:00Z",
      },
      {
        repo: "acme/silent",
        createdAt: "2020-02-01T00:00:00Z",
        pushedAt: "2020-03-01T00:00:00Z",
      },
    ])
    expect(parseRepos({ repos: [null, {}, { repo: "" }] })).toEqual([])
    expect(parseRepos({ nope: true })).toEqual([])
  })

  test("keeps only recently created repositories", () => {
    expect(repoItems(parseRepos(repos), now)).toEqual([
      {
        id: "repo:acme/lib",
        kind: "repository",
        owner: "acme",
        repo: "lib",
        title: "lib",
        url: "https://github.com/acme/lib",
        createdAt: "2026-11-10T00:00:00Z",
      },
    ])
  })

  test("keeps every listed release and builds the tag URL", () => {
    const items = parseReleases("acme/lib", releases)
    expect(items).toEqual([
      {
        id: "release:acme/lib:v2.0.0",
        kind: "release",
        owner: "acme",
        repo: "lib",
        title: "Lib 2.0",
        url: "https://github.com/acme/lib/releases/tag/v2.0.0",
        createdAt: "2026-11-13T00:00:00Z",
        previousTag: "v0.1.0",
      },
      {
        id: "release:acme/lib:v0.1.0",
        kind: "release",
        owner: "acme",
        repo: "lib",
        title: "v0.1.0",
        url: "https://github.com/acme/lib/releases/tag/v0.1.0",
        createdAt: "2020-01-01T00:00:00Z",
      },
    ])
    expect(parseReleases("acme/lib", { releases: [] })).toEqual([])
  })

  test("excludes drafts and prereleases", () => {
    const items = parseReleases("acme/lib", {
      releases: [
        { tag: "v3.0.0", publishedAt: "2026-11-13T00:00:00Z" },
        { tag: "v3.0.0-rc.1", publishedAt: "2026-11-12T00:00:00Z", prerelease: true },
        { tag: "v4.0.0", publishedAt: null, createdAt: "2026-11-13T00:00:00Z", draft: true },
      ],
    })
    expect(items.map((item) => item.title)).toEqual(["v3.0.0"])
    expect(items[0].previousTag).toBeUndefined()
  })

  test("reads repository dates from the GitHub API payload", () => {
    expect(
      parseGithubRepos([
        {
          full_name: "acme/lib",
          created_at: "2026-11-10T00:00:00Z",
          pushed_at: "2026-11-14T00:00:00Z",
        },
        null,
        { full_name: "" },
      ]),
    ).toEqual([
      {
        repo: "acme/lib",
        createdAt: "2026-11-10T00:00:00Z",
        pushedAt: "2026-11-14T00:00:00Z",
      },
    ])
    expect(parseGithubRepos({ nope: true })).toEqual([])
  })

  test("candidates are repos pushed or created in the window, newest activity first", () => {
    const refs = [
      { repo: "acme/stale", createdAt: "2020-01-01T00:00:00Z", pushedAt: "2020-06-01T00:00:00Z" },
      { repo: "acme/old", createdAt: "2020-01-01T00:00:00Z", pushedAt: "2026-11-13T00:00:00Z" },
      { repo: "acme/lib", createdAt: "2026-11-10T00:00:00Z", pushedAt: "2026-11-14T00:00:00Z" },
      { repo: "acme/new", createdAt: "2026-11-14T00:00:00Z", pushedAt: "2020-01-01T00:00:00Z" },
    ]
    expect(candidateRepos(refs, now).map((repo) => repo.repo)).toEqual([
      "acme/lib",
      "acme/new",
      "acme/old",
    ])
  })

  test("formats relative time from an explicit clock", () => {
    expect(relativeTime("2026-11-14T11:30:00Z", now)).toContain("30")
    expect(relativeTime("2026-11-14T09:00:00Z", now)).toContain("3")
    expect(relativeTime("2026-11-10T12:00:00Z", now)).toContain("4")
    expect(relativeTime("not a date", now)).toBe("")
  })
})

describe("GitHub feed tranches", () => {
  test("falls back from the org endpoint to the user endpoint", async () => {
    const fetcher = router({ apiOrg: 404 })
    const feed = await startGithubFeed(["acme"], { fetcher, now, storage: memory() })
    expect(feed.items.some((item) => item.kind === "repository")).toBe(true)
    expect(String(calls(fetcher)[0][0])).toContain("/orgs/acme/repos")
  })

  test("falls back to ungh when the direct API fails", async () => {
    const fetcher = router({ apiOrg: 403, apiUser: 403 })
    const feed = await startGithubFeed(["acme"], { fetcher, now, storage: memory() })
    expect(feed.errors).toEqual([])
    expect(feed.items.some((item) => item.repo === "lib")).toBe(true)
    expect(calls(fetcher).some(([url]) => String(url).includes("ungh.cc/orgs/"))).toBe(true)
  })

  test("reports an unknown owner when every endpoint misses", async () => {
    const fetcher = router({ apiOrg: 404, apiUser: 404, unghOrg: 404, unghUser: 404 })
    const feed = await startGithubFeed(["ghost"], { fetcher, now, storage: memory() })
    expect(feed.errors).toEqual([
      { owner: "ghost", message: "Unknown GitHub owner “ghost”." },
    ])
  })

  test("fetches one tranche first, then the rest on extend", async () => {
    const many = Array.from({ length: GITHUB_TRANCHE_REPOS + 5 }, (_, index) => ({
      full_name: `acme/repo-${index}`,
      created_at: "2020-01-01T00:00:00Z",
      pushed_at: new Date(Date.UTC(2026, 10, 14, 0, index)).toISOString(),
    }))
    const fetcher = router({ apiPayload: many })
    const first = await startGithubFeed(["acme"], { fetcher, now, storage: memory() })
    const releaseCalls = () =>
      calls(fetcher).filter(([url]) => String(url).includes("/releases")).length
    expect(releaseCalls()).toBe(GITHUB_TRANCHE_REPOS)
    expect(first.hasMore).toBe(true)
    // repo-0 was pushed longest ago, so it sits in the second tranche
    expect(first.items.some((item) => item.url.includes("repo-0/"))).toBe(false)

    const extended = await extendGithubFeed(first, { fetcher, now })
    expect(releaseCalls()).toBe(GITHUB_TRANCHE_REPOS + 5)
    expect(extended.hasMore).toBe(false)
    expect(extended.items.some((item) => item.url.includes("repo-0/"))).toBe(true)
  })

  test("retries a failed repository on the next tranche instead of skipping it", async () => {
    const trio = [2, 1, 0].map((index) => ({
      full_name: `acme/repo-${index}`,
      created_at: "2020-01-01T00:00:00Z",
      pushed_at: new Date(Date.UTC(2026, 10, 14, 0, index)).toISOString(),
    }))
    const flaky = vi.fn(async (url: string | URL | Request) => {
      const target = String(url)
      if (target.includes("/releases") && target.includes("repo-2")) {
        return response({}, 500)
      }
      if (target.includes("/releases")) return response(releases)
      if (target.includes("api.github.com")) return response(trio)
      return response(repos)
    }) as unknown as typeof fetch

    const first = await startGithubFeed(["acme"], { fetcher: flaky, now, storage: memory() })
    expect(first.hasMore).toBe(true)
    expect(first.items.some((item) => item.url.includes("repo-2"))).toBe(false)

    const healthy = router({ apiPayload: trio })
    const extended = await extendGithubFeed(first, { fetcher: healthy, now })
    expect(extended.items.some((item) => item.url.includes("repo-2"))).toBe(true)
    expect(extended.hasMore).toBe(false)
  })

  test("keeps repository items when a release request fails", async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      const target = String(url)
      if (target.includes("/releases")) throw new Error("offline")
      if (target.includes("api.github.com")) return response(apiRepos)
      return response(repos)
    }) as unknown as typeof fetch

    const feed = await startGithubFeed(["acme"], { fetcher, now, storage: memory() })
    expect(feed.items).toEqual(repoItems(parseRepos(repos), now))
    expect(feed.errors).toEqual([])
  })

  test("merges and sorts across owners without a cap", async () => {
    const many = Array.from({ length: 60 }, (_, index) => ({
      full_name: `acme/repo-${index}`,
      created_at: new Date(Date.UTC(2026, 10, 1, 0, index)).toISOString(),
      pushed_at: new Date(Date.UTC(2026, 10, 1, 0, index)).toISOString(),
    }))
    const fetcher = router({ apiPayload: many, release: { releases: [] } })
    const feed = await startGithubFeed(["acme"], { fetcher, now, storage: memory() })
    expect(feed.items).toHaveLength(60)
    expect(feed.items[0].createdAt).toBe("2026-11-01T00:59:00.000Z")
    expect(feed.hasMore).toBe(true)
  })

  test("isolates a failing owner from the others", async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      const target = String(url)
      if (target.includes("ghost")) return response({}, 404)
      if (target.includes("/releases")) return response({ releases: [] })
      if (target.includes("api.github.com")) return response(apiRepos)
      return response(repos)
    }) as unknown as typeof fetch

    const feed = await startGithubFeed(["ghost", "acme"], { fetcher, now, storage: memory() })
    expect(feed.errors).toEqual([
      { owner: "ghost", message: "Unknown GitHub owner “ghost”." },
    ])
    expect(feed.items.some((item) => item.repo === "lib")).toBe(true)
  })

  test("fetches owners in parallel", async () => {
    const started: string[] = []
    const resolvers = new Map<string, (value: Response) => void>()

    const fetcher = vi.fn((url: string | URL | Request) => {
      const target = String(url)
      if (target.includes("/releases")) {
        return Promise.resolve(response({ releases: [] }))
      }
      const owner = target.match(/\/orgs\/([^/]+)\/repos/)?.[1] ?? ""
      if (!started.includes(owner)) started.push(owner)
      return new Promise<Response>((resolve) => {
        resolvers.set(`${owner}:${target.includes("sort=pushed") ? "pushed" : "created"}`, resolve)
      })
    }) as unknown as typeof fetch

    const pending = startGithubFeed(["alpha", "beta", "gamma"], {
      fetcher,
      now,
      storage: memory(),
    })
    await Promise.resolve()

    expect(started).toEqual(["alpha", "beta", "gamma"])

    for (const [key, resolve] of resolvers) {
      const owner = key.split(":")[0]
      resolve(
        response([
          {
            full_name: `${owner}/lib`,
            created_at: "2026-11-10T00:00:00Z",
            pushed_at: "2026-11-14T00:00:00Z",
          },
        ]),
      )
    }

    const feed = await pending
    expect(feed.items.map((item) => item.owner).sort()).toEqual([
      "alpha",
      "beta",
      "gamma",
    ])
  })

  test("makes no request without owners", async () => {
    const fetcher = vi.fn() as unknown as typeof fetch
    const feed = await startGithubFeed([], { storage: memory(), fetcher })
    // session shape beyond items/errors is internal to the feed
    expect(feed.items).toEqual([])
    expect(feed.errors).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })

  test("uses its own cache key", () => {
    expect(GITHUB_CACHE_KEY).toBe("tiles:github:v2")
  })
})

describe("GitHub cache", () => {
  const cached = [
    {
      id: "release:acme/lib:v2",
      kind: "release",
      owner: "acme",
      repo: "lib",
      title: "Lib 2",
      url: "https://github.com/acme/lib/releases/tag/v2",
      createdAt: "2026-11-13T00:00:00Z",
    },
  ]

  function entry(overrides: Record<string, unknown> = {}) {
    return JSON.stringify({
      fetchedAt: 1_000,
      owners: ["acme"],
      candidatesByOwner: {
        acme: [
          { repo: "acme/lib", createdAt: "2026-11-10T00:00:00Z", pushedAt: "2026-11-14T00:00:00Z" },
        ],
      },
      fetchedByOwner: { acme: 1 },
      items: cached,
      errors: [],
      ...overrides,
    })
  }

  test("serves a fresh cache without a request", async () => {
    const storage = memory(entry())
    const fetcher = vi.fn() as unknown as typeof fetch

    const feed = await startGithubFeed(["acme"], {
      storage,
      fetcher,
      now: 1_000 + GITHUB_CACHE_MS - 1,
    })
    expect(feed.items).toEqual(cached)
    expect(feed.errors).toEqual([])
    expect(feed.hasMore).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  test("remembers a cached failure for the same owners", async () => {
    const storage = memory(
      entry({ errors: [{ owner: "acme", message: "GitHub returned 500." }] }),
    )
    const fetcher = vi.fn() as unknown as typeof fetch

    const feed = await startGithubFeed(["acme"], { storage, fetcher, now: 1_001 })
    expect(feed.errors[0].message).toBe("GitHub returned 500.")
    expect(fetcher).not.toHaveBeenCalled()
  })

  test("ignores a cache for a different owner set", async () => {
    const storage = memory(entry())
    const fetcher = router({})
    const feed = await startGithubFeed(["other"], { storage, fetcher, now: 1_001 })
    expect(fetcher).toHaveBeenCalled()
    expect(feed.items.some((item) => item.repo === "lib")).toBe(true)
  })

  test("rejects a poisoned cache", async () => {
    const storage = memory(
      entry({
        items: [{ ...cached[0], url: "javascript:alert(1)" }],
      }),
    )
    const fetcher = router({})
    const feed = await startGithubFeed(["acme"], { storage, fetcher, now: 1_001 })
    expect(fetcher).toHaveBeenCalled()
    expect(feed.items.every((item) => item.url.startsWith("http"))).toBe(true)
  })

  test("caches empty results and failed owners", async () => {
    const storage = memory()
    const quiet = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes("/releases")) return response({ releases: [] })
      if (String(url).includes("api.github.com")) return response([])
      return response({ repos: [] })
    }) as unknown as typeof fetch

    await startGithubFeed(["acme"], { storage, fetcher: quiet, now: 5_000 })
    expect(storage.value).toContain("\"owners\":[\"acme\"]")

    const before = calls(quiet).length
    await startGithubFeed(["acme"], { storage, fetcher: quiet, now: 5_001 })
    expect(calls(quiet).length).toBe(before)

    const failing = vi.fn(async () => response({}, 404)) as unknown as typeof fetch
    const broken = memory()
    const feed = await refreshGithubFeed(["acme"], {
      storage: broken,
      fetcher: failing,
      now: 5_000,
    })
    expect(feed.errors).toHaveLength(1)
    expect(broken.value).toContain("Unknown GitHub owner")
  })

  test("does not cache an aborted fetch", async () => {
    const controller = new AbortController()
    const storage = memory()
    const fetcher = vi.fn(async () => {
      controller.abort()
      if (!controller.signal.aborted) return response(apiRepos)
      return response(apiRepos)
    }) as unknown as typeof fetch

    await refreshGithubFeed(["acme"], {
      storage,
      fetcher,
      signal: controller.signal,
      now: 5_000,
    })
    expect(storage.value).toBeNull()
  })

  test("falls back to stale items when a refresh has nothing to show", async () => {
    const storage = memory(entry({ fetchedAt: 0 }))
    const fetcher = vi.fn(async () => response({}, 404)) as unknown as typeof fetch

    const feed = await startGithubFeed(["acme"], {
      storage,
      fetcher,
      now: GITHUB_CACHE_MS * 2,
    })
    expect(feed.items).toEqual(cached)
    expect(feed.errors[0].message).toContain("Unknown GitHub owner")
  })

  test("preserves existing fetchedAt when all owners fail so retries are not locked out", async () => {
    const storage = memory(entry({ fetchedAt: 1_000 }))
    const failing = vi.fn(async () => response({}, 404)) as unknown as typeof fetch
    const expiredAt = 1_000 + GITHUB_CACHE_MS + 1

    const failed = await startGithubFeed(["acme"], {
      storage,
      fetcher: failing,
      now: expiredAt,
    })
    expect(failed.items).toEqual(cached)
    expect(failed.errors).toHaveLength(1)
    expect(JSON.parse(storage.value!).fetchedAt).toBe(1_000)

    const recovering = router({})
    const recovered = await startGithubFeed(["acme"], {
      storage,
      fetcher: recovering,
      now: expiredAt + 1,
    })
    expect(recovering).toHaveBeenCalled()
    expect(recovered.errors).toEqual([])
    expect(recovered.items.some((item) => item.repo === "lib")).toBe(true)
  })

  test("an extended feed is what the cache restores", async () => {
    const many = Array.from({ length: GITHUB_TRANCHE_REPOS + 5 }, (_, index) => ({
      full_name: `acme/repo-${index}`,
      created_at: "2020-01-01T00:00:00Z",
      pushed_at: new Date(Date.UTC(2026, 10, 14, 0, index)).toISOString(),
    }))
    const storage = memory()
    const fetcher = router({ apiPayload: many })
    const first = await startGithubFeed(["acme"], { fetcher, now, storage })
    const extended = await extendGithubFeed(first, { fetcher, now, storage })
    expect(extended.hasMore).toBe(false)

    const silent = vi.fn() as unknown as typeof fetch
    const restored = await startGithubFeed(["acme"], {
      storage,
      fetcher: silent,
      now: now + 1_000,
    })
    expect(silent).not.toHaveBeenCalled()
    expect(restored.items).toEqual(extended.items)
    expect(restored.hasMore).toBe(false)
  })

  test("keeps loaded rows when a stale cache is revalidated", async () => {
    const many = Array.from({ length: GITHUB_TRANCHE_REPOS + 5 }, (_, index) => ({
      full_name: `acme/repo-${index}`,
      created_at: "2020-01-01T00:00:00Z",
      pushed_at: new Date(Date.UTC(2026, 10, 14, 0, index)).toISOString(),
    }))
    const storage = memory()
    const fetcher = router({ apiPayload: many })
    const first = await startGithubFeed(["acme"], { fetcher, now, storage })
    const extended = await extendGithubFeed(first, { fetcher, now, storage })
    const revalidated = await startGithubFeed(["acme"], {
      fetcher,
      now: now + GITHUB_CACHE_MS + 1,
      storage,
    })

    expect(revalidated.items).toEqual(extended.items)
  })

  test("keeps a stale owner's session when direct discovery is unavailable", async () => {
    const many = Array.from({ length: GITHUB_TRANCHE_REPOS + 5 }, (_, index) => ({
      full_name: `acme/repo-${index}`,
      created_at: "2020-01-01T00:00:00Z",
      pushed_at: new Date(Date.UTC(2026, 10, 14, 0, index)).toISOString(),
    }))
    const storage = memory()
    const fetcher = router({ apiPayload: many })
    const first = await startGithubFeed(["acme"], { fetcher, now, storage })
    const extended = await extendGithubFeed(first, { fetcher, now, storage })
    const fallbackFetcher = router({ apiOrg: 403, apiUser: 403 })
    const stale = await startGithubFeed(["acme"], {
      fetcher: fallbackFetcher,
      now: now + GITHUB_CACHE_MS + 1,
      storage,
    })

    expect(stale.items).toEqual(extended.items)
    expect(calls(fallbackFetcher).some(([url]) => String(url).includes("ungh.cc"))).toBe(
      true,
    )
  })

  test("reads a stale cache for instant painting, owner set permitting", () => {
    const storage = memory(entry({ fetchedAt: 0 }))
    const staleAt = GITHUB_CACHE_MS * 10

    const session = readCachedGithubSession(["acme"], { storage, now: staleAt })
    expect(session?.items).toEqual(cached)
    expect(githubCacheIsFresh(session, staleAt)).toBe(false)
    expect(githubCacheIsFresh(session, GITHUB_CACHE_MS - 1)).toBe(true)
    expect(githubCacheIsFresh(null)).toBe(false)

    expect(readCachedGithubSession(["other"], { storage, now: staleAt })).toBeNull()
    expect(readCachedGithubSession([], { storage, now: staleAt })).toBeNull()
    expect(readCachedGithubSession(["acme"], { storage: null, now: staleAt })).toBeNull()
    expect(readCachedGithubSession(["acme"], { storage: memory(), now: staleAt })).toBeNull()
  })
})
