import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

HTMLElement.prototype.showPopover = function () {}
HTMLElement.prototype.hidePopover = function () {}
// jsdom's ElementInternals lacks setFormValue, which <rich-input> calls.
const attachInternals = HTMLElement.prototype.attachInternals
if (attachInternals) {
  HTMLElement.prototype.attachInternals = function (this: HTMLElement) {
    const internals = attachInternals.call(this)
    if (typeof internals.setFormValue !== "function") {
      internals.setFormValue = () => {}
    }
    return internals
  } as typeof HTMLElement.prototype.attachInternals
}
// dnd-kit's pointer sensor captures the pointer on <body> when a drag starts.
Element.prototype.setPointerCapture ??= () => {}
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.getAnimations = () => []
// dnd-kit animates the dropped item back into place.
Element.prototype.animate ??= function () {
  return {
    finished: Promise.resolve(),
    cancel() {},
    finish() {},
    commitStyles() {},
    addEventListener() {},
    removeEventListener() {},
  } as unknown as Animation
}
document.getAnimations = () => []
Element.prototype.scrollIntoView = function () {}
Element.prototype.checkVisibility = () => true
Element.prototype.getClientRects = () => [] as unknown as DOMRectList
document.elementFromPoint = () => null
document.elementsFromPoint = () => []
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// dnd-kit's drag sensors observe positions with IntersectionObserver.
globalThis.IntersectionObserver ??= class {
  root = null
  rootMargin = ""
  thresholds = []
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
} as unknown as typeof IntersectionObserver

// jsdom has no layout, so every clientHeight is 0. The GitHub stream renders
// only the rows inside its column's viewport (TanStack Virtual), so give the
// stream columns a window-sized viewport for their rows to fill.
const clientHeight = Object.getOwnPropertyDescriptor(Element.prototype, "clientHeight")
Object.defineProperty(Element.prototype, "clientHeight", {
  configurable: true,
  get(this: Element) {
    if (this.classList.contains("stream")) return window.innerHeight
    return clientHeight?.get?.call(this) ?? 0
  },
})

document.head.append(
  Object.assign(document.createElement("style"), {
    textContent: "[popover] { display: block !important }",
  }),
)

Object.defineProperty(window, "matchMedia", {
  configurable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
})

URL.createObjectURL ??= () => "blob:tiles"
URL.revokeObjectURL ??= () => {}

afterEach(() => {
  cleanup()
  // SettingsStore.applyTheme writes to <html>; keep it from leaking between tests.
  const root = document.documentElement
  root.className = ""
  root.removeAttribute("style")
  root.removeAttribute("data-theme-switching")
})
