import { countBoard } from "./board"
import type { BoardStore } from "./board.svelte"
import { downloadText } from "./download"
import { serializeBoard } from "./markdown"
import type { Board } from "./types"

export function boardFileName(date = new Date()): string {
  return `tiles-${date.toISOString().slice(0, 10)}.md`
}

export function exportBoard(store: BoardStore): void {
  if (store.loadError) {
    downloadText("tiles-unreadable.json", store.exportRaw())
    return
  }
  downloadText(boardFileName(), serializeBoard(store.board), "text/markdown")
}

function plural(value: number, word: string): string {
  return `${value} ${word}${value === 1 ? "" : "s"}`
}

export function boardSummary(board: Board): string {
  const counts = countBoard(board)
  return `${plural(counts.groups, "group")} · ${plural(counts.links, "link")} · ${plural(counts.folders, "folder")}`
}
