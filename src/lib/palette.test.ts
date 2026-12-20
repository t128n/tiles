import { describe, expect, test } from "vitest"
import { collectLinks, rankTiles } from "./palette"
import type { Board } from "./types"

const board: Board = {
  version: 1,
  groups: [
    {
      id: "g1",
      title: "Work",
      tiles: [
        { id: "l1", kind: "link", title: "GitHub", url: "https://github.com/" },
        {
          id: "f1",
          kind: "folder",
          title: "Docs",
          links: [
            { id: "fl1", title: "MDN", url: "https://developer.mozilla.org/" },
            { id: "fl2", title: "Svelte", url: "https://svelte.dev/" },
          ],
        },
      ],
    },
  ],
}

describe("palette links", () => {
  test("collects top-level and folder links in board order", () => {
    expect(collectLinks(board)).toEqual([
      {
        id: "l1",
        title: "GitHub",
        url: "https://github.com/",
        host: "github.com",
        group: "Work",
      },
      {
        id: "fl1",
        title: "MDN",
        url: "https://developer.mozilla.org/",
        host: "developer.mozilla.org",
        group: "Work",
        folder: "Docs",
      },
      {
        id: "fl2",
        title: "Svelte",
        url: "https://svelte.dev/",
        host: "svelte.dev",
        group: "Work",
        folder: "Docs",
      },
    ])
  })

  test("handles an empty board", () => {
    expect(collectLinks({ version: 1, groups: [] })).toEqual([])
  })
})

describe("rankTiles", () => {
  const titles = (items: { title: string }[]) => items.map((item) => item.title)
  const tile = (title: string) => ({ title })

  test("orders prefix, word start, substring, then non-title matches, keeping board order within a tier", () => {
    const { items } = rankTiles(
      [tile("Calendar"), tile("Big Gmail"), tile("Digg"), tile("Gmail"), tile("GitHub")],
      "g",
    )
    expect(titles(items)).toEqual(["Gmail", "GitHub", "Big Gmail", "Digg", "Calendar"])
  })

  test("is title-led when the best tile matches on a prefix or word start", () => {
    expect(rankTiles([tile("Calendar"), tile("GitHub")], "gi").titleLed).toBe(true)
    expect(rankTiles([tile("Calendar"), tile("Big GitHub")], "gi").titleLed).toBe(true)
  })

  test("is not title-led for substring or host-only matches", () => {
    expect(rankTiles([tile("Digg")], "g").titleLed).toBe(false)
    expect(rankTiles([tile("Calendar"), tile("Figma")], "google").titleLed).toBe(false)
  })

  test("leaves tiles unranked without residual text", () => {
    const input = [tile("b"), tile("a")]
    expect(rankTiles(input, "  ")).toEqual({ items: input, titleLed: false })
  })
})
