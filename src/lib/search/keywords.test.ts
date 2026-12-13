import { describe, expect, test } from "vitest"
import {
  isKeywordValueContext,
  matchesPaletteQuery,
  parsePaletteQuery,
} from "./keywords"

describe("palette keyword parsing", () => {
  test("splits keyword filters from free text", () => {
    expect(parsePaletteQuery("in:Dev github")).toEqual({
      filters: [{ key: "in", value: "Dev", negated: false }],
      residual: "github",
    })
  })

  test("reads quoted values and negation", () => {
    expect(parsePaletteQuery('-folder:"Old Stuff" host:github.com x')).toEqual({
      filters: [
        { key: "folder", value: "Old Stuff", negated: true },
        { key: "host", value: "github.com", negated: false },
      ],
      residual: "x",
    })
  })

  test("leaves a valueless keyword inactive but out of the residual", () => {
    expect(parsePaletteQuery("in: github")).toEqual({
      filters: [],
      residual: "github",
    })
    expect(parsePaletteQuery("-in:")).toEqual({ filters: [], residual: "" })
  })

  test("keeps unknown keywords and arithmetic in the residual", () => {
    expect(parsePaletteQuery("xyz:foo 2*(3+4)")).toEqual({
      filters: [],
      residual: "xyz:foo 2*(3+4)",
    })
  })

  test("matches keyword names case-insensitively", () => {
    expect(parsePaletteQuery("IN:dev")).toEqual({
      filters: [{ key: "in", value: "dev", negated: false }],
      residual: "",
    })
  })
})

describe("keyword value context", () => {
  test("recognises the caret inside a keyword value", () => {
    expect(isKeywordValueContext("in:", 3)).toBe(true)
    expect(isKeywordValueContext("in:Dev", 6)).toBe(true)
    expect(isKeywordValueContext("in:Dev", 4)).toBe(true)
    expect(isKeywordValueContext("-in:Dev", 7)).toBe(true)
    expect(isKeywordValueContext('in:"Dev Tools"', 12)).toBe(true)
    expect(isKeywordValueContext("in:Dev git", 4)).toBe(true)
    // Value start is just after the colon (the opening quote for a
    // quoted value): the first position considered inside the value.
    expect(isKeywordValueContext("in:Dev", 3)).toBe(true)
    expect(isKeywordValueContext("-in:Dev", 4)).toBe(true)
    expect(isKeywordValueContext('in:"Dev Tools"', 3)).toBe(true)
    expect(isKeywordValueContext('in:"Dev Tools"', 4)).toBe(true)
    expect(isKeywordValueContext("host:example.com", 5)).toBe(true)
    expect(isKeywordValueContext("-host:x", 6)).toBe(true)
    expect(isKeywordValueContext('-folder:"Old Stuff"', 8)).toBe(true)
    expect(isKeywordValueContext('-folder:"Old Stuff"', 9)).toBe(true)
  })

  test("rejects keyword-name, plain-text and empty contexts", () => {
    expect(isKeywordValueContext("", 0)).toBe(false)
    expect(isKeywordValueContext("git", 3)).toBe(false)
    expect(isKeywordValueContext("in", 2)).toBe(false)
    expect(isKeywordValueContext("in:Dev git", 10)).toBe(false)
    expect(isKeywordValueContext("xyz:foo", 7)).toBe(false)
    // Caret inside the keyword name, including just before the colon
    // (at the colon index), is not a value context.
    expect(isKeywordValueContext("in:Dev", 0)).toBe(false)
    expect(isKeywordValueContext("in:Dev", 1)).toBe(false)
    expect(isKeywordValueContext("in:Dev", 2)).toBe(false)
    expect(isKeywordValueContext("in:", 2)).toBe(false)
    expect(isKeywordValueContext("host:example.com", 2)).toBe(false)
    expect(isKeywordValueContext("host:example.com", 4)).toBe(false)
    expect(isKeywordValueContext("folder:Dev", 6)).toBe(false)
    expect(isKeywordValueContext("-in:Dev", 1)).toBe(false)
    expect(isKeywordValueContext("-in:Dev", 3)).toBe(false)
    expect(isKeywordValueContext("-host:x", 5)).toBe(false)
    expect(isKeywordValueContext('in:"Dev Tools"', 2)).toBe(false)
    expect(isKeywordValueContext('-folder:"Old Stuff"', 7)).toBe(false)
  })
})

describe("palette keyword matching", () => {
  const link = {
    label: "Svelte",
    keywords: [
      "https://svelte.dev/",
      "Dev Tools",
      "",
      "svelte.dev",
      "group:Dev Tools",
      "host:svelte.dev",
    ],
  }

  test("filters tiles by group, host and folder", () => {
    expect(matchesPaletteQuery(link, "in:dev")).toBe(true)
    expect(matchesPaletteQuery(link, "in:other")).toBe(false)
    expect(matchesPaletteQuery(link, "host:svelte")).toBe(true)
    expect(matchesPaletteQuery(link, "folder:anything")).toBe(false)
    expect(matchesPaletteQuery(link, "-folder:anything")).toBe(true)
    expect(matchesPaletteQuery(link, "-in:dev")).toBe(false)
  })

  test("combines keywords with free text", () => {
    expect(matchesPaletteQuery(link, "in:Dev svelte")).toBe(true)
    expect(matchesPaletteQuery(link, "in:Dev react")).toBe(false)
    expect(matchesPaletteQuery(link, "svelte.dev")).toBe(true)
  })

  test("hides actions under a positive filter, keeps the web row", () => {
    const action = { label: "Add link", keywords: [] }
    expect(matchesPaletteQuery(action, "in:Dev")).toBe(false)
    expect(matchesPaletteQuery(action, "add")).toBe(true)
    expect(matchesPaletteQuery(action, "-in:Dev add")).toBe(true)
    expect(
      matchesPaletteQuery({ value: "web", label: "Search", keywords: [] }, "in:Dev x"),
    ).toBe(true)
  })

  test("matches a group item by its group field", () => {
    const group = { label: "Go to Dev Tools", keywords: ["group:Dev Tools"] }
    expect(matchesPaletteQuery(group, "in:Dev")).toBe(true)
    expect(matchesPaletteQuery(group, "in:Other")).toBe(false)
  })
})
