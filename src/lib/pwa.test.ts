import { afterEach, describe, expect, test, vi } from "vitest"
import {
  activateWaitingWorker,
  unregisterAppWorkers,
  waitForWaitingWorker,
} from "./pwa.svelte"

type Listener = () => void

function fakeController() {
  const listeners = new Set<Listener>()
  const serviceWorker = {
    addEventListener: (_type: string, listener: Listener) => {
      listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: Listener) => {
      listeners.delete(listener)
    },
  }
  vi.stubGlobal("navigator", { serviceWorker })
  return listeners
}

function registration(waiting: { postMessage: (message: unknown) => void } | null) {
  return { waiting } as unknown as ServiceWorkerRegistration
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("activateWaitingWorker", () => {
  test("asks the waiting worker to skip waiting and reloads once it controls the page", async () => {
    const listeners = fakeController()
    const postMessage = vi.fn()
    const pending = activateWaitingWorker(registration({ postMessage }))

    expect(postMessage).toHaveBeenCalledTimes(1)
    expect(postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" })

    for (const listener of listeners) listener()
    await pending

    expect(listeners.size).toBe(0)
  })

  test("gives up after the timeout when the controller never changes", async () => {
    vi.useFakeTimers()
    const listeners = fakeController()
    const postMessage = vi.fn()
    const pending = activateWaitingWorker(registration({ postMessage }), 1_000)

    await vi.advanceTimersByTimeAsync(1_000)
    await pending

    expect(listeners.size).toBe(0)
  })

  test("does nothing without a waiting worker", async () => {
    const listeners = fakeController()
    await activateWaitingWorker(registration(null))
    expect(listeners.size).toBe(0)
  })
})

describe("waitForWaitingWorker", () => {
  test("returns as soon as a waiting worker appears", async () => {
    vi.useFakeTimers()
    const fake = { waiting: null as null | { postMessage: () => void } }
    const pending = waitForWaitingWorker(
      fake as unknown as ServiceWorkerRegistration,
      1_000,
      100,
    )

    fake.waiting = { postMessage: () => {} }
    await vi.advanceTimersByTimeAsync(100)

    await expect(pending).resolves.toBe(true)
  })

  test("returns false when none appears in time", async () => {
    vi.useFakeTimers()
    const pending = waitForWaitingWorker(
      registration(null),
      300,
      100,
    )

    await vi.advanceTimersByTimeAsync(300)

    await expect(pending).resolves.toBe(false)
  })
})

describe("unregisterAppWorkers", () => {
  test("removes only the workers under the app scope", async () => {
    const inside = vi.fn(async () => true)
    const outside = vi.fn(async () => true)
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistrations: async () => [
          { scope: "https://tiles.test/tiles/app/", unregister: inside },
          { scope: "https://other.test/tiles/app/", unregister: outside },
        ],
      },
    })
    vi.stubGlobal("window", {
      location: { href: "https://tiles.test/tiles/app/" },
    })

    await unregisterAppWorkers(undefined)

    expect(inside).toHaveBeenCalledTimes(1)
    expect(outside).not.toHaveBeenCalled()
  })
})
