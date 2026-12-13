import type { DialogFinalFocus } from "@ui-sdk/svelte/dialog"

export type DialogFocusKey =
  | "palette"
  | "tile"
  | "group"
  | "bulk"
  | "settings"
  | "help"
  | "confirm"

const captured = new Map<DialogFocusKey, HTMLElement | null>()

// ui-sdk's default return chain (trigger, then previously focused element)
// is empty when a dialog opens from <body>, dropping focus there on close.
// Capturing the invoker at open time lets final focus fall back to the board.
export function captureDialogReturnFocus(key: DialogFocusKey): void {
  const active = document.activeElement
  captured.set(
    key,
    active instanceof HTMLElement &&
      active !== document.body &&
      active !== document.documentElement
      ? active
      : null,
  )
}

export function dialogFinalFocus(key: DialogFocusKey): DialogFinalFocus {
  return () => {
    const invoker = captured.get(key)
    captured.delete(key)
    if (invoker?.isConnected) return invoker
    return (
      document.querySelector<HTMLElement>("[data-dialog-return-fallback]") ??
      document.querySelector<HTMLElement>("h1")
    )
  }
}
