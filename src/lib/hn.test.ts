import { describe, expect, test } from "vitest"
import {
  HN_CACHE_KEY,
  HN_CACHE_MS,
  HN_FRONT_PAGE_API,
  fetchFrontPage,
  hnCacheIsFresh,
  parseFrontPage,
  readHnCache,
  writeHnCache,
  type HnStory,
} from "./hn"

describe("Hacker News front page", () => {
  test("maps Algolia hits to stories", () => {
    const stories = parseFrontPage({
      hits: [
        {
          objectID: "1",
          title: "A story",
          url: "https://example.com/a",
          points: 120,
          num_comments: 44,
          created_at_i: 1_700_000_000,
          author: "pg",
        },
        {
          objectID: "2",
          story_title: "Ask HN: Anything?",
          url: null,
          points: 3,
          num_comments: null,
          created_at_i: "yesterday",
        },
      ],
    })

    expect(stories).toEqual([
      {
        id: "1",
        title: "A story",
        url: "https://example.com/a",
        points: 120,
        comments: 44,
        createdAt: 1_700_000_000_000,
        author: "pg",
      },
      {
        id: "2",
        title: "Ask HN: Anything?",
        url: "https://news.ycombinator.com/item?id=2",
        points: 3,
        comments: 0,
        createdAt: null,
      },
    ])
  })

  test("skips unusable entries and duplicates", () => {
    const stories = parseFrontPage({
      hits: [
        { objectID: "1", title: "  " },
        { objectID: "2", title: "Kept" },
        { objectID: "2", title: "Duplicate" },
        { title: "No id" },
        { objectID: "3", title: "Bad link", url: "javascript:alert(1)" },
        null,
        "nope",
      ],
    })

    expect(stories.map((story) => story.title)).toEqual(["Kept", "Bad link"])
    expect(stories[1].url).toBe("https://news.ycombinator.com/item?id=3")
  })

  test("caps the list", () => {
    const hits = Array.from({ length: 60 }, (_, index) => ({
      objectID: String(index),
      title: `Story ${index}`,
    }))
    expect(parseFrontPage({ hits })).toHaveLength(40)
  })

  test("rejects an unexpected payload", () => {
    expect(() => parseFrontPage({})).toThrow()
    expect(() => parseFrontPage(null)).toThrow()
  })

  test("fetches the front page from Algolia", async () => {
    const calls: string[] = []
    const fetcher = (async (input: RequestInfo | URL) => {
      calls.push(String(input))
      return {
        ok: true,
        json: async () => ({ hits: [{ objectID: "9", title: "Nine" }] }),
      } as Response
    }) as typeof fetch

    const stories = await fetchFrontPage({ fetcher })
    expect(calls).toEqual([HN_FRONT_PAGE_API])
    expect(stories[0].title).toBe("Nine")
  })

  test("reports a failed request", async () => {
    const fetcher = (async () =>
      ({ ok: false, status: 503 }) as Response) as typeof fetch
    await expect(fetchFrontPage({ fetcher })).rejects.toThrow("503")
  })
})

describe("Hacker News cache", () => {
  const story: HnStory = {
    id: "1",
    title: "A story",
    url: "https://example.com/a",
    points: 10,
    comments: 2,
    createdAt: 1_700_000_000_000,
  }

  function memory(initial?: string) {
    let value = initial ?? null
    return {
      get value() {
        return value
      },
      getItem: () => value,
      setItem: (_key: string, next: string) => {
        value = next
      },
    }
  }

  test("uses its own cache key", () => {
    expect(HN_CACHE_KEY).toBe("tiles:hn:v1")
  })

  test("round-trips stories with their fetch time", () => {
    const storage = memory()
    writeHnCache([story], { storage, now: 5_000 })
    expect(readHnCache({ storage, now: 6_000 })).toEqual({
      fetchedAt: 5_000,
      stories: [story],
    })
  })

  test("still serves a stale cache; freshness is a separate question", () => {
    const storage = memory()
    writeHnCache([story], { storage, now: 0 })
    const cache = readHnCache({ storage, now: HN_CACHE_MS * 10 })
    expect(cache?.stories).toEqual([story])
    expect(hnCacheIsFresh(cache, HN_CACHE_MS - 1)).toBe(true)
    expect(hnCacheIsFresh(cache, HN_CACHE_MS + 1)).toBe(false)
    expect(hnCacheIsFresh(null)).toBe(false)
  })

  test("rejects missing, empty, future-dated and poisoned caches", () => {
    const entry = (overrides: Record<string, unknown>) =>
      JSON.stringify({ fetchedAt: 1_000, stories: [story], ...overrides })
    const at = { now: 2_000 }
    expect(readHnCache({ storage: memory(), ...at })).toBeNull()
    expect(readHnCache({ storage: memory(entry({ stories: [] })), ...at })).toBeNull()
    expect(
      readHnCache({ storage: memory(entry({ fetchedAt: 9_999 })), ...at }),
    ).toBeNull()
    expect(
      readHnCache({
        storage: memory(entry({ stories: [{ ...story, url: "javascript:alert(1)" }] })),
        ...at,
      }),
    ).toBeNull()
    expect(
      readHnCache({
        storage: memory(entry({ stories: [{ ...story, points: "many" }] })),
        ...at,
      }),
    ).toBeNull()
    expect(
      readHnCache({
        storage: memory(entry({ stories: [{ ...story, id: "" }] })),
        ...at,
      }),
    ).toBeNull()
    expect(readHnCache({ storage: memory("not json"), ...at })).toBeNull()
  })

  test("does not write an empty front page over a good cache", () => {
    const storage = memory()
    writeHnCache([], { storage, now: 1_000 })
    expect(storage.value).toBeNull()
  })
})
