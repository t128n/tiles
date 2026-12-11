export interface PwaStore {
  readonly needRefresh: boolean
  readonly offlineReady: boolean
  readonly isProduction: boolean
  update: () => Promise<void>
}

const WAITING_TIMEOUT_MS = 5_000
const WAITING_POLL_MS = 100

export async function waitForWaitingWorker(
  registration: ServiceWorkerRegistration,
  timeoutMs = WAITING_TIMEOUT_MS,
  intervalMs = WAITING_POLL_MS,
): Promise<boolean> {
  if (registration.waiting) return true
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
    if (registration.waiting) return true
  }
  return false
}

/**
 * Activates the waiting worker and waits for the page to be controlled by it,
 * so the caller reloads once the new build serves the navigation.
 */
export async function activateWaitingWorker(
  registration: ServiceWorkerRegistration,
  timeoutMs = WAITING_TIMEOUT_MS,
): Promise<void> {
  const waiting = registration.waiting
  if (!waiting) return
  await new Promise<void>((resolve) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      navigator.serviceWorker.removeEventListener("controllerchange", done)
      resolve()
    }
    navigator.serviceWorker.addEventListener("controllerchange", done)
    setTimeout(done, timeoutMs)
    waiting.postMessage({ type: "SKIP_WAITING" })
  })
}

/**
 * Drops the app's own service workers so the reload fetches fresh HTML.
 * Nothing in localStorage is touched.
 */
export async function unregisterAppWorkers(
  registration: ServiceWorkerRegistration | undefined,
): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return
  }
  let registrations: readonly ServiceWorkerRegistration[]
  try {
    registrations = await navigator.serviceWorker.getRegistrations()
  } catch {
    return
  }
  const scope = new URL(import.meta.env.BASE_URL, window.location.href).href
  await Promise.all(
    registrations
      .filter((item) => item === registration || item.scope.startsWith(scope))
      .map((item) => item.unregister().catch(() => false)),
  )
}

export function createPwaStore(): PwaStore {
  let needRefresh = $state(false)
  let offlineReady = $state(false)
  let registration: ServiceWorkerRegistration | undefined

  if (
    import.meta.env.PROD &&
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator
  ) {
    void import("virtual:pwa-register")
      .then(({ registerSW: register }) => {
        register({
          immediate: true,
          onNeedRefresh() {
            needRefresh = true
          },
          onOfflineReady() {
            offlineReady = true
          },
          onRegisteredSW(_url, registered) {
            registration = registered
          },
        })
      })
      .catch(() => {
        // Development and browsers without service worker support.
      })
  }

  return {
    get needRefresh() {
      return needRefresh
    },
    get offlineReady() {
      return offlineReady
    },
    get isProduction() {
      return import.meta.env.PROD
    },
    async update() {
      const current = registration
      if (current) {
        try {
          await current.update()
        } catch {
          // Offline or a failed registration check; the fallback below still runs.
        }
        const waiting = await waitForWaitingWorker(current)
        if (waiting) {
          // The new worker takes over first; one reload then serves its build.
          await activateWaitingWorker(current)
          window.location.reload()
          return
        }
      }

      // No waiting worker arrived: remove the app's workers and reload so the
      // browser fetches fresh HTML instead of the cached shell.
      await unregisterAppWorkers(current)
      window.location.reload()
    },
  }
}
