import { describe, expect, test } from "vitest"
import { mergeFeed } from "./feed"
import type { GithubItem } from "./github"
import type { HnStory } from "./hn"

function release(
  id: string,
  createdAt: string,
  title = id,
): GithubItem {
  return {
    id,
    kind: "release",
    owner: "acme",
    repo: "lib",
    title,
    url: `https://github.com/acme/lib/releases/tag/${id}`,
    createdAt,
  }
}

function story(
  id: string,
  createdAt: number | null,
  title = id,
): HnStory {
  return {
    id,
    title,
    url: `https://example.com/${id}`,
    points: 1,
    comments: 0,
    createdAt,
  }
}

describe("activity feed", () => {
  test("interleaves both sources newest first", () => {
    const entries = mergeFeed(
      [release("v2", "2026-12-08T08:00:00Z")],
      [story("42", Date.parse("2026-12-08T10:00:00Z"), "A story")],
    )

    expect(entries.map((entry) => entry.id)).toEqual(["hn:42", "github:v2"])
    expect(entries[0].source).toBe("hn")
    expect(entries[1].source).toBe("github")
  })

  test("sorts undated entries last and keeps source order on ties", () => {
    const entries = mergeFeed(
      [release("a", "not a date"), release("b", "2026-12-08T08:00:00Z")],
      [story("1", null), story("2", Date.parse("2026-12-08T08:00:00Z"))],
    )

    expect(entries.map((entry) => entry.id)).toEqual([
      "github:b",
      "hn:2",
      "github:a",
      "hn:1",
    ])
  })

  test("drops duplicates inside a source", () => {
    const entries = mergeFeed(
      [release("v1", "2026-12-08T08:00:00Z"), release("v1", "2026-12-08T07:00:00Z")],
      [story("1", 1), story("1", 2)],
    )

    expect(entries).toHaveLength(2)
    expect(entries[0].id).toBe("github:v1")
    expect(entries[1].id).toBe("hn:1")
  })
})
