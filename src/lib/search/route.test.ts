import { describe, expect, test } from "vitest"
import { resolveQuery } from "./route"

const settings = { searchEngine: "duckduckgo" } as const

describe("query routing", () => {
  test("sends a typed address to itself", () => {
    expect(resolveQuery("github.com", settings)).toEqual({
      kind: "navigate",
      href: "https://github.com/",
      hint: null,
    })
  })

  test("an address wins over the calculator", () => {
    expect(resolveQuery("example.com", settings)).toEqual({
      kind: "navigate",
      href: "https://example.com/",
      hint: null,
    })
  })

  test("the calculator wins over the search engine", () => {
    expect(resolveQuery("18*3", settings)).toMatchObject({
      kind: "copy",
      value: "54",
    })
  })

  test("uses the configured engine", () => {
    expect(
      resolveQuery("svelte runes", { searchEngine: "google" }),
    ).toEqual({
      kind: "navigate",
      href: "https://www.google.com/search?q=svelte%20runes",
      hint: null,
    })
  })

  test("returns nothing for an empty query", () => {
    expect(resolveQuery("   ", settings)).toBeNull()
  })
})
