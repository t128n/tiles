import { describe, expect, test } from "vitest"
import { collapseSameDayReleases, githubRowMeta, hnRowMeta } from "./feedRow"
import type { GithubItem } from "./github"
import type { HnStory } from "./hn"

const story: HnStory = {
  id: "1",
  title: "A story",
  url: "https://www.example.com/a/story",
  points: 42,
  comments: 7,
  createdAt: null,
}

describe("hnRowMeta", () => {
  test("shows the host without www, the points and the comment count", () => {
    expect(hnRowMeta(story)).toEqual({
      host: "example.com",
      points: "42 points",
      comments: "7 comments",
    })
  })

  test("invites discussion when there are no comments", () => {
    expect(hnRowMeta({ ...story, comments: 0 }).comments).toBe("discuss")
  })
})

describe("githubRowMeta", () => {
  test("shows owner/repo and the age of the item", () => {
    const now = Date.parse("2026-12-13T12:00:00Z")
    expect(
      githubRowMeta(
        {
          id: "r1",
          kind: "release",
          owner: "acme",
          repo: "lib",
          title: "Lib 2.0",
          url: "https://github.com/acme/lib/releases/tag/v2.0.0",
          createdAt: "2026-12-10T12:00:00Z",
        },
        now,
      ),
    ).toEqual({ repo: "acme/lib", label: "Lib 2.0", age: "3 days ago" })
  })
})

describe("collapseSameDayReleases", () => {
  const release = (n: number, createdAt: string, repo = "lib"): GithubItem => ({
    id: `release:acme/${repo}:v${n}`,
    kind: "release",
    owner: "acme",
    repo,
    title: `v${n}`,
    url: `https://github.com/acme/${repo}/releases/tag/v${n}`,
    createdAt,
  })
  const created: GithubItem = {
    id: "repo:acme/lib",
    kind: "repository",
    owner: "acme",
    repo: "lib",
    title: "lib",
    url: "https://github.com/acme/lib",
    createdAt: "2026-12-13T09:00:00Z",
  }

  test("keeps only the newest same-repo release per day, filters the rest", () => {
    const kept = collapseSameDayReleases([
      release(3, "2026-12-13T10:00:00Z"),
      release(1, "2026-12-13T08:00:00Z", "other"),
      release(2, "2026-12-13T09:30:00Z"),
      release(0, "2026-12-12T09:00:00Z"),
    ])
    expect(kept.map((item) => item.id)).toEqual([
      "release:acme/lib:v3",
      "release:acme/other:v1",
      "release:acme/lib:v0",
    ])
  })

  test("never filters repository items", () => {
    const kept = collapseSameDayReleases([
      created,
      release(2, "2026-12-13T09:30:00Z"),
      release(1, "2026-12-13T08:00:00Z"),
    ])
    expect(kept.map((item) => item.id)).toEqual([
      "repo:acme/lib",
      "release:acme/lib:v2",
    ])
  })
})
