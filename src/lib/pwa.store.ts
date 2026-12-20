import { Observable, type Store } from "./observable"

export interface PwaStore extends Store {
  readonly offlineReady: boolean
  readonly isProduction: boolean
  /** Asks the browser to fetch and install a newer service worker, if any. */
  checkForUpdate: () => Promise<void>
}

export interface ReloadWhenSafeOptions {
  reload: () => void
  isSafe: () => boolean
  pollMs?: number
}

const RELOAD_POLL_MS = 1_000

/** True while a dialog is open, so a silent reload never discards form input. */
export function hasOpenDialog(doc: Document = document): boolean {
  return doc.querySelector('[role="dialog"], dialog[open]') !== null
}

/**
 * Reloads once the page is safe to reload. Polls until `isSafe` holds;
 * a dialog left open defers the update until it closes (or the next load).
 */
export async function reloadWhenSafe({
  reload,
  isSafe,
  pollMs = RELOAD_POLL_MS,
}: ReloadWhenSafeOptions): Promise<void> {
  while (!isSafe()) {
    await new Promise((resolve) => setTimeout(resolve, pollMs))
  }
  reload()
}

export interface PwaStoreOptions {
  reload?: () => void
  isSafeToReload?: () => boolean
  pollMs?: number
}

class PwaStoreImpl extends Observable implements PwaStore {
  private _offlineReady = false
  registration: ServiceWorkerRegistration | undefined

  get offlineReady(): boolean {
    return this._offlineReady
  }

  get isProduction(): boolean {
    return import.meta.env.PROD
  }

  markOfflineReady() {
    this._offlineReady = true
    this.changed()
  }

  async checkForUpdate() {
    if (!this.registration) return
    try {
      await this.registration.update()
    } catch {
      // Offline or a failed check; the next passive check retries.
    }
  }
}

export function createPwaStore(options: PwaStoreOptions = {}): PwaStore {
  const reload = options.reload ?? (() => window.location.reload())
  const isSafeToReload = options.isSafeToReload ?? (() => !hasOpenDialog())
  const store = new PwaStoreImpl()

  if (
    import.meta.env.PROD &&
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator
  ) {
    void import("virtual:pwa-register")
      .then(({ registerSW: register }) => {
        register({
          immediate: true,
          onNeedReload() {
            // autoUpdate: the new worker has taken control. Reload silently,
            // unless a dialog with unsaved input is open.
            void reloadWhenSafe({
              reload,
              isSafe: isSafeToReload,
              pollMs: options.pollMs,
            })
          },
          onOfflineReady() {
            store.markOfflineReady()
          },
          onRegisteredSW(_url, registered) {
            store.registration = registered
          },
        })
      })
      .catch(() => {
        // Development and browsers without service worker support.
      })
  }

  return store
}
