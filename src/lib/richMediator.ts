/**
 * Arbitrates keys between `<rich-input>`'s own suggestion popover and the
 * shadcn Command (cmdk) list wrapped around it:
 *
 * - Popover open: rich-input owns arrows/Escape. It preventDefaults them,
 *   and cmdk's root keydown handler skips preventDefaulted events, so Command
 *   already stands down. We still stop Escape here as a belt-and-braces
 *   measure, and cancel any delayed popover.
 * - ArrowDown from closed: rich-input preventDefaults ArrowDown while
 *   force-opening its keyword popover in any context. Command would never
 *   hear the key (its handler ignores preventDefaulted events), freezing
 *   list navigation. So intercept at capture before rich-input sees it,
 *   suppress its popover, and re-dispatch a clean ArrowDown on the host
 *   for Command. Typing a keyword still opens the popover as before.
 * - Escape from closed: cancel rich-input's delayed suggestion popover
 *   so it cannot reopen over the cleared query; Command then clears.
 *
 * Enter needs no mediation: rich-input stops propagation itself when a
 * suggestion is selected, and otherwise Command runs the highlight.
 *
 * Popover policy: only keyword-value suggestions (`in:<here>`) may show.
 * Rich-input also opens its popover for keyword names, on focus of an
 * empty field, and on a delayed timer after a space — all of which cover
 * the palette list for no benefit, and can land stale over a changed
 * query. An observer on the inner input's `aria-expanded` (which
 * rich-input toggles around every show/hide) suppresses any opening
 * whose caret is not inside a keyword value. Surviving popovers are
 * pinned to the field's own box (full width, directly below it) instead
 * of rich-input's caret anchoring, which strands them mid-list.
 */
import { isKeywordValueContext } from "./search/keywords"

/** Dismiss any open rich-input suggestions (e.g. after an external query sync). */
export function hideRichInputSuggestions(el: HTMLElement): void {
  const rich = el as HTMLElement & { hideSuggestions?: () => void }
  if (typeof rich.hideSuggestions === "function") rich.hideSuggestions()
}

export function attachRichInputMediator(el: HTMLElement): () => void {
  const root = el.shadowRoot
  if (!root) return () => {}

  let wasOpen = false
  const popoverOpen = (): boolean => {
    try {
      return !!root
        .querySelector('[part~="popover"]')
        ?.matches(":popover-open")
    } catch {
      return false
    }
  }
  const hideSuggestions = () => hideRichInputSuggestions(el)
  const onCapture = (rawEvent: Event) => {
    const event = rawEvent as KeyboardEvent
    wasOpen = popoverOpen()
    if (event.key === "ArrowDown" && !wasOpen) {
      event.preventDefault()
      event.stopPropagation()
      hideSuggestions()
      el.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowDown",
          bubbles: true,
          composed: true,
          cancelable: true,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
        }),
      )
    }
  }
  const onBubble = (rawEvent: Event) => {
    const event = rawEvent as KeyboardEvent
    if (event.key === "Escape") {
      hideSuggestions()
      if (wasOpen) event.stopPropagation()
    }
  }

  const inValueContext = (): boolean => {
    const inner = root.querySelector<HTMLElement>(".search-input")
    const value =
      (inner as HTMLInputElement | null)?.value ?? inner?.textContent ?? ""
    const caret =
      (el as HTMLElement & { selectionStart?: number | null }).selectionStart ??
      value.length
    return isKeywordValueContext(value, caret)
  }
  const pinPopover = () => {
    const pop = root.querySelector<HTMLElement>('[part~="popover"]')
    if (!pop) return
    const rect = el.getBoundingClientRect()
    pop.style.left = `${Math.round(rect.left)}px`
    pop.style.top = `${Math.round(rect.bottom + 6)}px`
    pop.style.width = `${Math.round(rect.width)}px`
    pop.style.minWidth = "0"
    pop.style.maxWidth = "none"
  }
  const reconcile = () => {
    if (!popoverOpen()) return
    if (inValueContext()) {
      pinPopover()
    } else {
      hideSuggestions()
    }
  }
  const observer = new MutationObserver(reconcile)
  observer.observe(root, {
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-expanded"],
  })
  const onResize = () => reconcile()

  root.addEventListener("keydown", onCapture, true)
  root.addEventListener("keydown", onBubble)
  // Typing repositions the popover to the caret on every keystroke;
  // pinning runs after rich-input's own input handler (bubble order).
  root.addEventListener("input", reconcile)
  window.addEventListener("resize", onResize)
  return () => {
    observer.disconnect()
    window.removeEventListener("resize", onResize)
    root.removeEventListener("input", reconcile)
    root.removeEventListener("keydown", onCapture, true)
    root.removeEventListener("keydown", onBubble)
  }
}
