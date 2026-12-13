/**
 * The board URL limit (`validateBoard` in board.ts rejects longer stored
 * URLs). Defined here so normalization can refuse an href that would grow
 * past it — e.g. a scheme-less address gains `https://` — instead of
 * producing a URL the board validator would reject on reload.
 */
export const MAX_URL = 4096

const schemePattern = /^[a-zA-Z][a-zA-Z\d+.-]*:/
const hostPortPattern = /^[^/\s:]+:\d+(\/|$)/
const ipv4Pattern = /^(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:[/?#].*)?$/
const hostPattern =
  /^(?:[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.)+\p{L}{2,24}(?::\d+)?(?:[/?#].*)?$/u

/**
 * Whitespace inside an address is rejected before parsing, so acceptance
 * never hinges on a JS engine's `new URL()` leniency: some parsers encode
 * a space into the host (`exa%20mple.com`, a dead host) or strip tabs and
 * newlines outright, others throw. `\s` covers the common spaces (incl.
 * NBSP and ideographic space); `\p{White_Space}` adds NEL (U+0085).
 * Encoded whitespace (`%20` in a path or query) contains no literal
 * whitespace and stays valid.
 */
const whitespacePattern = /[\s\p{White_Space}]/u
const decodedHostWhitespacePattern = /[\s\p{White_Space}\p{Cc}]/u

/** True when a parsed hostname carries literal or percent-encoded whitespace/control, i.e. can never resolve. */
function hostnameHasWhitespace(hostname: string): boolean {
  if (!hostname) return false
  if (whitespacePattern.test(hostname)) return true
  if (!hostname.includes("%")) return false
  try {
    return decodedHostWhitespacePattern.test(decodeURIComponent(hostname))
  } catch {
    return true
  }
}

/**
 * A typed address, not merely anything containing a dot: `1.5*2` and `2.55`
 * are expressions or numbers, while `example.com` and `192.168.1.10` are hosts.
 */
export function looksLikeUrl(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || whitespacePattern.test(trimmed)) return false
  return (
    schemePattern.test(trimmed) ||
    hostPattern.test(trimmed) ||
    ipv4Pattern.test(trimmed)
  )
}

function hasScheme(value: string): boolean {
  return schemePattern.test(value) && !hostPortPattern.test(value)
}

export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed || whitespacePattern.test(trimmed)) return null
  const candidate = hasScheme(trimmed) ? trimmed : `https://${trimmed}`

  try {
    const url = new URL(candidate)
    if (url.protocol !== "http:" && url.protocol !== "https:") return null
    // A lenient parser may percent-encode whitespace into the host
    // (`exa%20mple.com` from `exa mple.com`); that host can never resolve.
    if (hostnameHasWhitespace(url.hostname)) return null
    return url.href.length > MAX_URL ? null : url.href
  } catch {
    return null
  }
}

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

export function faviconFor(url: string): string | null {
  return iconUrlsFor(url)[0] ?? null
}

export function iconUrlsFor(url: string): string[] {
  try {
    const origin = new URL(url).origin
    return [
      `${origin}/apple-touch-icon.png`,
      `${origin}/favicon.svg`,
      `${origin}/favicon.ico`,
      `${origin}/assets/favicon.ico`,
    ]
  } catch {
    return []
  }
}

export function titleFromUrl(url: string): string {
  return hostnameOf(url) || "Untitled"
}

export type SearchEngine =
  | "duckduckgo"
  | "google"
  | "bing"
  | "brave"
  | "startpage"

export const SEARCH_ENGINES: readonly {
  value: SearchEngine
  label: string
  url: (query: string) => string
}[] = [
  {
    value: "duckduckgo",
    label: "DuckDuckGo",
    url: (query) => `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
  },
  {
    value: "google",
    label: "Google",
    url: (query) => `https://www.google.com/search?q=${encodeURIComponent(query)}`,
  },
  {
    value: "bing",
    label: "Bing",
    url: (query) => `https://www.bing.com/search?q=${encodeURIComponent(query)}`,
  },
  {
    value: "brave",
    label: "Brave Search",
    url: (query) => `https://search.brave.com/search?q=${encodeURIComponent(query)}`,
  },
  {
    value: "startpage",
    label: "Startpage",
    url: (query) =>
      `https://www.startpage.com/sp/search?query=${encodeURIComponent(query)}`,
  },
]

export function searchTarget(
  query: string,
  engine: SearchEngine = "duckduckgo",
): string | null {
  const trimmed = query.trim()
  if (!trimmed) return null

  const direct = normalizeUrl(trimmed)

  if (looksLikeUrl(trimmed) && direct) return direct

  const selected = SEARCH_ENGINES.find((entry) => entry.value === engine)
  return (selected ?? SEARCH_ENGINES[0]).url(trimmed)
}

export function navigate(url: string) {
  window.location.assign(url)
}
