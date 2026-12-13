import { afterEach, describe, expect, test, vi } from "vitest"
import {
  CHECK_INTERVAL_MS,
  LAUNCH_CHECK_DELAY_MS,
  createUpdatesStore,
  isCheckDue,
  type UpdatesRuntime,
} from "./updates.svelte"
import { formatBuiltAt, localVersion, type RemoteVersion } from "./version"

function runtime(overrides: Partial<UpdatesRuntime> = {}): UpdatesRuntime {
  return {
    checkForUpdate: vi.fn(async () => {}),
    ...overrides,
  }
}

function sameVersion(overrides: Partial<RemoteVersion> = {}): RemoteVersion {
  return {
    version: localVersion.version,
    buildId: localVersion.buildId,
    ...overrides,
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe("isCheckDue", () => {
  test("allows the first check, then waits for the throttle window", () => {
    expect(isCheckDue(null, 0)).toBe(true)
    expect(isCheckDue(1_000, 1_000 + CHECK_INTERVAL_MS - 1)).toBe(false)
    expect(isCheckDue(1_000, 1_000 + CHECK_INTERVAL_MS)).toBe(true)
    expect(isCheckDue(1_000, 1_500, true)).toBe(true)
  })
})

describe("updates store", () => {
  test("never checks outside production", async () => {
    const checkRemote = vi.fn(async () => sameVersion())
    const store = createUpdatesStore({ production: false, checkRemote })

    await store.check({ force: true })

    expect(checkRemote).not.toHaveBeenCalled()
    expect(store.state).toBe("idle")
    expect(store.checkedAt).toBeNull()
  })

  test("moves from checking to current and records the time", async () => {
    let resolveRemote: (value: RemoteVersion) => void = () => {}
    const checkRemote = vi.fn(
      () =>
        new Promise<RemoteVersion>((resolve) => {
          resolveRemote = resolve
        }),
    )
    const store = createUpdatesStore({
      production: true,
      checkRemote,
      now: () => 5_000,
    })

    const pending = store.check()
    expect(store.state).toBe("checking")

    resolveRemote(sameVersion())
    await pending

    expect(store.state).toBe("current")
    expect(store.remote).toEqual(sameVersion())
    expect(store.checkedAt).toBe(5_000)
  })

  test("starts a background service-worker check when the remote build differs", async () => {
    const checkForUpdate = vi.fn(async () => {})
    const store = createUpdatesStore({
      production: true,
      checkRemote: async () =>
        sameVersion({ version: "2.0.0", buildId: "newer-build" }),
      runtime: runtime({ checkForUpdate }),
    })

    await store.check()

    expect(store.state).toBe("available")
    expect(store.remote?.buildId).toBe("newer-build")
    expect(store.error).toBeNull()
    expect(checkForUpdate).toHaveBeenCalledTimes(1)
  })

  test("does not start a background check when the remote build matches", async () => {
    const checkForUpdate = vi.fn(async () => {})
    const store = createUpdatesStore({
      production: true,
      checkRemote: async () => sameVersion(),
      runtime: runtime({ checkForUpdate }),
    })

    await store.check()

    expect(store.state).toBe("current")
    expect(store.available).toBe(false)
    expect(checkForUpdate).not.toHaveBeenCalled()
  })

  test("swallows a failed background check so the next check can retry", async () => {
    const checkForUpdate = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(undefined)
    const store = createUpdatesStore({
      production: true,
      checkRemote: async () =>
        sameVersion({ version: "2.0.0", buildId: "newer-build" }),
      runtime: runtime({ checkForUpdate }),
    })

    await store.check()
    expect(store.state).toBe("available")
    expect(store.error).toBeNull()

    await store.check({ force: true })
    expect(checkForUpdate).toHaveBeenCalledTimes(2)
  })

  test("reports an error and recovers on a forced retry", async () => {
    const checkRemote = vi
      .fn<() => Promise<RemoteVersion>>()
      .mockRejectedValueOnce(new Error("Version check returned 500."))
      .mockResolvedValueOnce(sameVersion())
    const store = createUpdatesStore({ production: true, checkRemote })

    await store.check()

    expect(store.state).toBe("error")
    expect(store.error).toBe("Version check returned 500.")
    expect(store.remote).toBeNull()

    await store.check({ force: true })

    expect(store.state).toBe("current")
    expect(store.error).toBeNull()
  })

  test("throttles passive checks but lets a manual press through", async () => {
    let now = 0
    const checkRemote = vi.fn(async () => sameVersion())
    const store = createUpdatesStore({
      production: true,
      checkRemote,
      now: () => now,
    })

    await store.check()
    now = CHECK_INTERVAL_MS - 1
    await store.check()
    expect(checkRemote).toHaveBeenCalledTimes(1)

    now = CHECK_INTERVAL_MS
    await store.check()
    expect(checkRemote).toHaveBeenCalledTimes(2)

    await store.check({ force: true })
    expect(checkRemote).toHaveBeenCalledTimes(3)
  })

  test("checks shortly after launch and throttles visibility checks", async () => {
    vi.useFakeTimers()
    const checkRemote = vi.fn(async () => sameVersion())
    const store = createUpdatesStore({ production: true, checkRemote })
    const detach = store.attach()

    await vi.advanceTimersByTimeAsync(LAUNCH_CHECK_DELAY_MS)
    expect(checkRemote).toHaveBeenCalledTimes(1)

    document.dispatchEvent(new Event("visibilitychange"))
    await vi.advanceTimersByTimeAsync(0)
    expect(checkRemote).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS)
    document.dispatchEvent(new Event("visibilitychange"))
    await vi.advanceTimersByTimeAsync(0)
    expect(checkRemote).toHaveBeenCalledTimes(2)

    window.dispatchEvent(new Event("online"))
    await vi.advanceTimersByTimeAsync(0)
    expect(checkRemote).toHaveBeenCalledTimes(3)

    detach()
  })

  test("never starts a background check outside check()", () => {
    const checkForUpdate = vi.fn(async () => {})
    const store = createUpdatesStore({
      production: true,
      runtime: runtime({ checkForUpdate }),
    })

    expect(store.available).toBe(false)
    expect(checkForUpdate).not.toHaveBeenCalled()
  })
})

describe("formatBuiltAt", () => {
  test("formats a build date and hides missing or invalid ones", () => {
    expect(formatBuiltAt("2026-12-11T14:32:00")).toBe("11 Dec 2026 at 14:32")
    expect(formatBuiltAt(undefined)).toBeNull()
    expect(formatBuiltAt("")).toBeNull()
    expect(formatBuiltAt("not a date")).toBeNull()
  })
})
