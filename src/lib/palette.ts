import type { Board } from "./types"
import { hostnameOf } from "./url"

export interface PaletteLink {
  id: string
  title: string
  url: string
  host: string
  group: string
  folder?: string
}

/**
 * Every openable link on the board, including the links inside folders, in
 * board order. The palette searches this list instead of filtering the page.
 */
export function collectLinks(board: Board): PaletteLink[] {
  const links: PaletteLink[] = []
  for (const group of board.groups) {
    for (const tile of group.tiles) {
      if (tile.kind === "link") {
        links.push({
          id: tile.id,
          title: tile.title,
          url: tile.url,
          host: hostnameOf(tile.url),
          group: group.title,
        })
        continue
      }
      for (const link of tile.links) {
        links.push({
          id: link.id,
          title: link.title,
          url: link.url,
          host: hostnameOf(link.url),
          group: group.title,
          folder: tile.title,
        })
      }
    }
  }
  return links
}

/** Lower is better: title prefix, title word start, title substring, anything else. */
type TitleRank = 0 | 1 | 2 | 3

function titleRank(title: string, needle: string): TitleRank {
  const text = title.toLowerCase()
  const first = text.indexOf(needle)
  if (first === -1) return 3
  if (first === 0) return 0
  for (let at = first; at !== -1; at = text.indexOf(needle, at + 1)) {
    if (!/[\p{L}\p{N}]/u.test(text[at - 1] ?? "")) return 1
  }
  return 2
}

export interface RankedTiles<T> {
  items: T[]
  /** The best tile matches on its title (prefix or word start), so it deserves the first highlight. */
  titleLed: boolean
}

/**
 * Order tiles that already survived the palette filter by how well the
 * residual text matches the title: prefix, word start, substring, then
 * host/folder-only matches. Board order breaks ties. Without residual text
 * nothing is ranked.
 */
export function rankTiles<T extends { title: string }>(items: T[], residual: string): RankedTiles<T> {
  const needle = residual.trim().toLowerCase()
  if (!needle) return { items, titleLed: false }
  const ranked = items
    .map((item, index) => ({ item, index, rank: titleRank(item.title, needle) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
  return { items: ranked.map((entry) => entry.item), titleLed: (ranked[0]?.rank ?? 3) <= 1 }
}
