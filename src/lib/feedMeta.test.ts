import { describe, expect, test } from "vitest"
import { explainRepoHref, formatStars, tldrHref } from "./feedMeta"

function promptOf(href: string): string {
  return new URL(href).searchParams.get("q") ?? ""
}

describe("feed meta", () => {
  test("formats star counts for scanning", () => {
    expect(formatStars(0)).toBe("0")
    expect(formatStars(999)).toBe("999")
    expect(formatStars(1000)).toBe("1k")
    expect(formatStars(2700)).toBe("2.7k")
    expect(formatStars(42_000)).toBe("42k")
  })

  test("asks Duck.ai to summarise a Hacker News link with its discussion", () => {
    const href = tldrHref(
      "https://example.com/story",
      "https://news.ycombinator.com/item?id=1",
    )
    const prompt = promptOf(href)
    expect(href).toContain("https://duckduckgo.com/?")
    expect(prompt).toBe(
      "Summarize this and explain why it matters: https://example.com/story. Also weigh the Hacker News discussion: https://news.ycombinator.com/item?id=1",
    )
    expect(prompt).toContain("https://example.com/story")
    expect(prompt).toContain("https://news.ycombinator.com/item?id=1")
  })

  test("asks Duck.ai for a quick explainer on a GitHub repository or release", () => {
    const href = explainRepoHref("https://github.com/acme/lib/releases/tag/v2.0.0")
    expect(promptOf(href)).toBe(
      "Explain what https://github.com/acme/lib/releases/tag/v2.0.0 is, what similar projects or alternatives exist, and what makes it different.",
    )
  })
})
