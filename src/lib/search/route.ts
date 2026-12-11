import type { Settings } from "../settings.svelte"
import { looksLikeUrl, searchTarget } from "../url"
import { resolveCalculation } from "./calculator"
import type { SearchResolution } from "./types"

/**
 * A typed address always wins, then the calculator, then the configured
 * search engine.
 */
export function resolveQuery(
  query: string,
  settings: Pick<Settings, "searchEngine">,
): SearchResolution | null {
  const trimmed = query.trim()
  if (!trimmed) return null

  if (looksLikeUrl(trimmed)) {
    const href = searchTarget(trimmed, settings.searchEngine)
    return href ? { kind: "navigate", href, hint: null } : null
  }

  const calculation = resolveCalculation(trimmed)
  if (calculation) return calculation

  const href = searchTarget(trimmed, settings.searchEngine)
  return href ? { kind: "navigate", href, hint: null } : null
}
