import { useEffect } from "react"

import { Button } from "@/components/ui/button"
import { useBoardStore, useSettingsStore } from "@/lib/context"
import { useStore } from "@/lib/useStore"

const UNDO_WINDOW_MS = 10_000

/**
 * Each stored entry gets its own ten-second window: the timer restarts
 * whenever the store publishes a new top entry, and undo pops LIFO.
 */
function useDismissAfterWindow(entry: object | null, dismiss: () => void) {
  useEffect(() => {
    if (!entry) return
    const timer = setTimeout(dismiss, UNDO_WINDOW_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dismiss is a stable store method
  }, [entry])
}

export function UndoToast() {
  const board = useStore(useBoardStore())
  const settings = useStore(useSettingsStore())
  const boardEntry = board.undoEntry
  const settingsEntry = settings.undoEntry

  useDismissAfterWindow(boardEntry, () => board.dismissUndo())
  useDismissAfterWindow(settingsEntry, () => settings.dismissUndo())

  const shown = settingsEntry
    ? { label: settingsEntry.label, undo: () => settings.undo() }
    : boardEntry
      ? { label: boardEntry.label, undo: () => board.undo() }
      : null
  if (!shown) return null

  return (
    <div
      role="status"
      className="fixed bottom-5 left-1/2 z-[60] flex w-max max-w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 items-center gap-2.5 rounded-lg bg-popover py-1.5 pr-1.5 pl-3 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 animate-in fade-in-0 slide-in-from-bottom-2 duration-100"
    >
      <span className="truncate">{shown.label}</span>
      <Button variant="outline" size="sm" className="shrink-0" onClick={shown.undo}>
        Undo
      </Button>
    </div>
  )
}
