import type { FolderLink, Tile } from "./types"
import { hostnameOf } from "./url"

/**
 * Accessible names for board tiles. Exact duplicates are allowed by design
 * (the same site can legitimately live in two groups or twice in one), so
 * labels carry host/group context, plus a "duplicate n of m" ordinal when
 * the same tile appears more than once among its siblings — otherwise
 * duplicates would be indistinguishable to assistive tech.
 */
function sameTile(a: Tile, b: Tile): boolean {
  if (a.title !== b.title || a.kind !== b.kind) return false
  return a.kind !== "link" || b.kind !== "link" || a.url === b.url
}

function duplicateSuffix(index: number, total: number): string {
  return total > 1 ? `, duplicate ${index} of ${total}` : ""
}

export function tileAccessibleLabel(
  tile: Tile,
  groupTitle: string,
  siblings: readonly Tile[],
): string {
  const duplicates = siblings.filter((entry) => sameTile(entry, tile))
  const index = duplicates.findIndex((entry) => entry.id === tile.id) + 1
  const suffix = duplicateSuffix(index, duplicates.length)
  if (tile.kind === "folder") {
    return `${tile.title} folder in ${groupTitle}${suffix}`
  }
  return `${tile.title}, ${hostnameOf(tile.url)} in ${groupTitle}${suffix}`
}

export function folderLinkAccessibleLabel(
  link: FolderLink,
  folderTitle: string,
  siblings: readonly FolderLink[],
): string {
  const duplicates = siblings.filter(
    (entry) => entry.title === link.title && entry.url === link.url,
  )
  const index = duplicates.findIndex((entry) => entry.id === link.id) + 1
  return `${link.title}, ${hostnameOf(link.url)} in ${folderTitle}${duplicateSuffix(index, duplicates.length)}`
}
