import { describe, expect, test } from "vitest"
import {
  faviconFor,
  hostnameOf,
  iconUrlsFor,
  looksLikeUrl,
  normalizeUrl,
  searchTarget,
  titleFromUrl,
} from "./url"

describe("URLs", () => {
  test("normalizes http and https addresses", () => {
    expect(normalizeUrl("github.com")).toBe("https://github.com/")
    expect(normalizeUrl("https://example.com/a?b=1")).toBe(
      "https://example.com/a?b=1",
    )
    expect(normalizeUrl("http://localhost:5173")).toBe("http://localhost:5173/")
    expect(normalizeUrl("localhost:3000")).toBe("https://localhost:3000/")
    expect(normalizeUrl("example.com:8080/path")).toBe(
      "https://example.com:8080/path",
    )
  })

  test("rejects other protocols and empty input", () => {
    expect(normalizeUrl("javascript:alert(1)")).toBeNull()
    expect(normalizeUrl("mailto:hi@example.com")).toBeNull()
    expect(normalizeUrl("   ")).toBeNull()
  })

  test("rejects whitespace in the host regardless of URL-parser leniency (#27)", () => {
    // The guard runs before `new URL()`, so these are rejected even in an
    // engine whose parser percent-encodes a space into the host instead of
    // throwing (the fuzz browser produced the dead tile
    // `https://exa%20mple.com/`). The test must not rely on the local
    // engine rejecting the input.
    for (const input of [
      "exa mple.com",
      "https://exa mple.com",
      "https://exa mple.com/path",
      "exa\tmple.com",
      "exa\u00a0mple.com", // NBSP
      "exa\u202fmple.com", // narrow NBSP
      "exa\u3000mple.com", // ideographic space
      "exa\u2003mple.com", // em space
      "exa\u0085mple.com", // NEL
      "https://exa\u3000mple.com/path?q=1",
    ]) {
      expect(normalizeUrl(input), input).toBeNull()
    }
    // Whitespace already percent-encoded into the host (e.g. a tile saved
    // by a lenient parser) is a dead host in every engine.
    expect(normalizeUrl("https://exa%20mple.com/")).toBeNull()
    expect(normalizeUrl("https://exa%09mple.com/")).toBeNull()
  })

  test("rejects literal whitespace anywhere, accepts it percent-encoded (#27)", () => {
    // Conscious decision, matching `looksLikeUrl`, Markdown import and
    // paste tokenisation: a literal space in an address is ambiguous
    // (engines encode it in paths but strip tabs/newlines), so it is
    // rejected everywhere; `%20` in path/query/fragment stays valid.
    expect(normalizeUrl("example.com/a b")).toBeNull()
    expect(normalizeUrl("https://example.com/?q=a b")).toBeNull()
    expect(normalizeUrl("example.com/a%20b")).toBe("https://example.com/a%20b")
    expect(normalizeUrl("https://example.com/path?q=a%20b#x%20y")).toBe(
      "https://example.com/path?q=a%20b#x%20y",
    )
  })

  test("accepts unicode hosts", () => {
    expect(normalizeUrl("münchen.de")).toBe("https://xn--mnchen-3ya.de/")
    expect(normalizeUrl("https://münchen.de/a%20b")).toBe(
      "https://xn--mnchen-3ya.de/a%20b",
    )
  })

  test("falls back to web search for a whitespace host, never a dead host (#27)", () => {
    expect(searchTarget("exa mple.com")).toBe(
      "https://duckduckgo.com/?q=exa%20mple.com",
    )
    expect(searchTarget("https://exa%20mple.com/")).toBe(
      "https://duckduckgo.com/?q=https%3A%2F%2Fexa%2520mple.com%2F",
    )
  })

  test("rejects addresses whose normalized href is over the board URL limit", () => {
    const atLimit = `https://example.com/${"a".repeat(4076)}`
    expect(atLimit).toHaveLength(4096)
    expect(normalizeUrl(atLimit)).toBe(atLimit)

    expect(normalizeUrl(`https://example.com/${"a".repeat(5000)}`)).toBeNull()
    // Raw input within the limit but the https:// prefix pushes the href over.
    expect(normalizeUrl(`example.com/${"a".repeat(4084)}`)).toBeNull()
  })

  test("derives hostnames, titles and favicons", () => {
    expect(hostnameOf("https://www.github.com/a")).toBe("github.com")
    expect(titleFromUrl("https://www.github.com/a")).toBe("github.com")
    expect(faviconFor("https://github.com/a")).toBe(
      "https://github.com/apple-touch-icon.png",
    )
    expect(iconUrlsFor("https://github.com/a")).toEqual([
      "https://github.com/apple-touch-icon.png",
      "https://github.com/favicon.svg",
      "https://github.com/favicon.ico",
      "https://github.com/assets/favicon.ico",
    ])
    expect(faviconFor("nope")).toBeNull()
  })

  test("tells hosts from expressions", () => {
    expect(looksLikeUrl("example.com")).toBe(true)
    expect(looksLikeUrl("sub.example.co.uk/path?q=1")).toBe(true)
    expect(looksLikeUrl("example.com:8080")).toBe(true)
    expect(looksLikeUrl("https://example.com")).toBe(true)
    expect(looksLikeUrl("192.168.1.10")).toBe(true)
    expect(looksLikeUrl("münchen.de")).toBe(true)

    expect(looksLikeUrl("1.5*2")).toBe(false)
    expect(looksLikeUrl("2.55")).toBe(false)
    expect(looksLikeUrl("0.1+0.2")).toBe(false)
    expect(looksLikeUrl("2^10")).toBe(false)
    expect(looksLikeUrl("svelte runes")).toBe(false)
    expect(looksLikeUrl("")).toBe(false)
  })

  test("keeps arithmetic out of the direct-URL path", () => {
    expect(searchTarget("1.5*2")).toBe("https://duckduckgo.com/?q=1.5*2")
    expect(searchTarget("2.55")).toBe("https://duckduckgo.com/?q=2.55")
  })

  test("chooses a direct URL or a DuckDuckGo search", () => {
    expect(searchTarget("github.com")).toBe("https://github.com/")
    expect(searchTarget("https://example.com/a")).toBe("https://example.com/a")
    expect(searchTarget("svelte runes")).toBe(
      "https://duckduckgo.com/?q=svelte%20runes",
    )
    expect(searchTarget("svelte runes", "google")).toBe(
      "https://www.google.com/search?q=svelte%20runes",
    )
    expect(searchTarget("svelte runes", "brave")).toBe(
      "https://search.brave.com/search?q=svelte%20runes",
    )
    expect(searchTarget("  ")).toBeNull()
  })
})
