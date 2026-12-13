import { afterEach, beforeEach, describe, expect, test } from "vitest"
import { captureDialogReturnFocus, dialogFinalFocus } from "./dialogFocus"

function resolve(key: Parameters<typeof dialogFinalFocus>[0]) {
  const target = dialogFinalFocus(key)
  return typeof target === "function" ? target() : target
}

describe("dialogFocus", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <h1 tabindex="-1">tiles</h1>
      <div data-dialog-return-fallback tabindex="-1" role="region" aria-label="Board"></div>
      <button type="button">Invoker</button>
    `
  })

  afterEach(() => {
    document.body.innerHTML = ""
  })

  test("returns the element focused at capture time", () => {
    const button = document.querySelector("button")!
    button.focus()
    captureDialogReturnFocus("tile")
    expect(resolve("tile")).toBe(button)
  })

  test("falls back to the board landmark when the invoker is body", () => {
    captureDialogReturnFocus("settings")
    expect(resolve("settings")).toBe(
      document.querySelector("[data-dialog-return-fallback]"),
    )
  })

  test("falls back when the captured invoker left the document", () => {
    const button = document.querySelector("button")!
    button.focus()
    captureDialogReturnFocus("help")
    button.remove()
    expect(resolve("help")).toBe(
      document.querySelector("[data-dialog-return-fallback]"),
    )
  })

  test("captures are per-dialog and consumed on resolve", () => {
    const button = document.querySelector("button")!
    button.focus()
    captureDialogReturnFocus("tile")
    captureDialogReturnFocus("group")
    expect(resolve("tile")).toBe(button)
    // The tile capture is gone; the group capture is untouched.
    expect(resolve("tile")).toBe(
      document.querySelector("[data-dialog-return-fallback]"),
    )
    expect(resolve("group")).toBe(button)
  })
})
