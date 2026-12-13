import { describe, expect, test } from "vitest"
import { githubRowMeta, hnRowMeta } from "./feedRow"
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
    ).toEqual({ repo: "acme/lib", age: "3 days ago" })
  })
})
