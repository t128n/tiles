import { parseSearchQuery } from "rich-input"

export type PaletteKeyword = "in" | "host" | "folder"

export interface KeywordFilter {
  key: PaletteKeyword
  value: string
  negated: boolean
}

export interface ParsedPaletteQuery {
  filters: KeywordFilter[]
  /** The query with recognised keyword tokens removed: drives web search,
   * addresses and the calculator, and free-text matching. */
  residual: string
}

const KEYS = new Set<string>(["in", "host", "folder"])

let cachedFor = ""
let cachedResult: ParsedPaletteQuery | null = null

function unquote(value: string): string {
  const trimmed = value.trim()
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

/**
 * Splits a palette query into keyword filters (`in:`, `host:`, `folder:`,
 * with `-` negation and quoted values) and the residual free text. Parsing
 * is delegated to rich-input's own parser so filtering always agrees with
 * what the input highlighted and autocompleted. A keyword with no value
 * yet (`in:` while typing) is inactive.
 */
export function parsePaletteQuery(query: string): ParsedPaletteQuery {
  if (query === cachedFor && cachedResult) return cachedResult

  const { tokens } = parseSearchQuery(query)
  const filters: KeywordFilter[] = []
  const spans: Array<[number, number]> = []

  for (const token of tokens) {
    if (token.type !== "keyword") continue
    const key = (token.keywordLower ?? token.keyword ?? "").toLowerCase()
    if (!KEYS.has(key)) continue
    spans.push([token.start, token.end])
    const value = unquote(token.innerValue ?? token.rawValue ?? "")
    if (!value) continue
    filters.push({
      key: key as PaletteKeyword,
      value,
      negated: token.operator === "-",
    })
  }

  let residual = ""
  let at = 0
  for (const [start, end] of spans) {
    residual += query.slice(at, start)
    at = end
  }
  residual += query.slice(at)
  residual = residual.replace(/\s+/g, " ").trim()

  cachedFor = query
  cachedResult = { filters, residual }
  return cachedResult
}

/**
 * Whether the caret sits inside a recognised keyword's value (`in:Dev|`),
 * where rich-input's value suggestions belong. Keyword-name, plain-text
 * and empty contexts return false: the palette list below already covers
 * those, and rich-input's popover opening there only covers the list.
 *
 * Boundary: a caret at the colon index (just before `:`) is still in the
 * name and returns false; a caret at the value start (just after `:`, the
 * opening quote for a quoted value) is the first value position. The
 * token spans the whole `name:value`, so the value start — not the token
 * start — is the lower bound.
 */
export function isKeywordValueContext(value: string, caret: number): boolean {
  if (!value) return false
  const at = Math.max(0, Math.min(caret, value.length))
  return parseSearchQuery(value).tokens.some((token) => {
    if (token.type !== "keyword") return false
    if (!KEYS.has((token.keywordLower ?? token.keyword ?? "").toLowerCase())) {
      return false
    }
    const valueStart =
      token.valueStart ??
      (token.colonIndex !== undefined ? token.colonIndex + 1 : undefined)
    return valueStart !== undefined && valueStart <= at && at <= token.end
  })
}

export interface PaletteMatchItem {
  value?: string
  label: string
  keywords?: string[]
}

function fieldOf(keywords: string[], prefix: string): string | null {
  for (const keyword of keywords) {
    if (keyword.toLowerCase().startsWith(prefix)) {
      return keyword.slice(prefix.length)
    }
  }
  return null
}

/**
 * Whether a palette item survives a query: every keyword filter must pass
 * (substring, case-insensitive; `-` inverts), and the residual free text
 * must appear in the label or a plain keyword, as substring search did
 * before keywords existed. Structured fields ride in `keywords` as
 * `group:`/`host:`/`folder:` entries; the web row always survives.
 */
export function matchesPaletteQuery(
  item: PaletteMatchItem,
  query: string,
): boolean {
  if (item.value === "web") return true

  const { filters, residual } = parsePaletteQuery(query)
  const keywords = item.keywords ?? []

  for (const filter of filters) {
    const field = fieldOf(keywords, `${filter.key === "in" ? "group" : filter.key}:`)
    const pass =
      field !== null &&
      field.toLowerCase().includes(filter.value.toLowerCase())
    if (filter.negated ? pass : !pass) return false
  }

  if (!residual) return true
  const needle = residual.toLowerCase()
  if (item.label.toLowerCase().includes(needle)) return true
  return keywords.some(
    (keyword) =>
      !/^(group|host|folder):/i.test(keyword) &&
      keyword.toLowerCase().includes(needle),
  )
}
