import { afterEach, describe, expect, test, vi } from "vitest"
import { createPwaStore, hasOpenDialog, reloadWhenSafe } from "./pwa.svelte"

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ""
})

describe("hasOpenDialog", () => {
  test("is false when no dialog is open", () => {
    expect(hasOpenDialog()).toBe(false)
  })

  test("is true while a dialog is open", () => {
    const dialog = document.createElement("div")
    dialog.setAttribute("role", "dialog")
    document.body.append(dialog)

    expect(hasOpenDialog()).toBe(true)
  })
})

describe("reloadWhenSafe", () => {
  test("reloads immediately when safe", async () => {
    const reload = vi.fn()

    await reloadWhenSafe({ reload, isSafe: () => true })

    expect(reload).toHaveBeenCalledTimes(1)
  })

  test("waits until safe, then reloads exactly once", async () => {
    vi.useFakeTimers()
    const reload = vi.fn()
    let safe = false
    const pending = reloadWhenSafe({
      reload,
      isSafe: () => safe,
      pollMs: 100,
    })

    await vi.advanceTimersByTimeAsync(1_000)
    expect(reload).not.toHaveBeenCalled()

    safe = true
    await vi.advanceTimersByTimeAsync(100)
    await pending

    expect(reload).toHaveBeenCalledTimes(1)
  })
})

describe("createPwaStore", () => {
  test("checkForUpdate resolves without a registration", async () => {
    const store = createPwaStore()

    await expect(store.checkForUpdate()).resolves.toBeUndefined()
  })
})
