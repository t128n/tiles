import { Observable } from "./observable"
import {
  fetchRemoteVersion,
  localVersion,
  type RemoteVersion,
} from "./version"

export type UpdateState = "idle" | "checking" | "current" | "available" | "error"

export const CHECK_INTERVAL_MS = 30 * 60 * 1000
export const LAUNCH_CHECK_DELAY_MS = 3_000

export interface UpdatesRuntime {
  /** Asks the browser to fetch and install a newer service worker, if any. */
  checkForUpdate: () => Promise<void>
}

export interface UpdatesStoreOptions {
  runtime?: UpdatesRuntime
  checkRemote?: () => Promise<RemoteVersion | null>
  production?: boolean
  now?: () => number
}

export interface CheckOptions {
  force?: boolean
}

/** Passive checks are throttled; a manual press or a reconnect may force one. */
export function isCheckDue(
  lastCheckedAt: number | null,
  at: number,
  force = false,
): boolean {
  if (force || lastCheckedAt === null) return true
  return at - lastCheckedAt >= CHECK_INTERVAL_MS
}

function message(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export class UpdatesStore extends Observable {
  private _state: UpdateState = "idle"
  private _remote: RemoteVersion | null = null
  private _error: string | null = null
  private _checkedAt: number | null = null
  readonly local = localVersion

  /** The last check found a newer build; its install runs in the background. */
  get available(): boolean {
    return this.state === "available"
  }

  private readonly runtime: UpdatesRuntime | undefined
  private readonly checkRemote: () => Promise<RemoteVersion | null>
  private readonly production: boolean
  private readonly now: () => number
  private inFlight: Promise<void> | null = null

  get state(): UpdateState {
    return this._state
  }
  set state(value: UpdateState) {
    this._state = value
    this.changed()
  }

  get remote(): RemoteVersion | null {
    return this._remote
  }
  set remote(value: RemoteVersion | null) {
    this._remote = value
    this.changed()
  }

  get error(): string | null {
    return this._error
  }
  set error(value: string | null) {
    this._error = value
    this.changed()
  }

  get checkedAt(): number | null {
    return this._checkedAt
  }
  set checkedAt(value: number | null) {
    this._checkedAt = value
    this.changed()
  }

  constructor(options: UpdatesStoreOptions = {}) {
    super()
    this.runtime = options.runtime
    this.checkRemote = options.checkRemote ?? fetchRemoteVersion
    this.production = options.production ?? import.meta.env.PROD
    this.now = options.now ?? Date.now
  }

  check(options: CheckOptions = {}): Promise<void> {
    if (!this.production) return Promise.resolve()
    if (!isCheckDue(this.checkedAt, this.now(), options.force)) {
      return Promise.resolve()
    }
    if (this.inFlight) return this.inFlight
    this.inFlight = this.runCheck().finally(() => {
      this.inFlight = null
    })
    return this.inFlight
  }

  private async runCheck(): Promise<void> {
    this.state = "checking"
    this.error = null
    try {
      const next = await this.checkRemote()
      this.remote = next
      const available = Boolean(
        next && next.buildId !== this.local.buildId,
      )
      this.state = available ? "available" : "current"
      if (available) {
        // Silent background update: fetch and install the new service
        // worker now. It activates and reloads the page by itself; a
        // failure here is retried by the next passive check.
        try {
          await this.runtime?.checkForUpdate()
        } catch {
          // Retried on the next check; never surface a version error for it.
        }
      }
    } catch (cause) {
      this.remote = null
      this.state = "error"
      this.error = message(cause)
    } finally {
      this.checkedAt = this.now()
    }
  }

  /** Wires the passive checks: shortly after launch, on visibility and on reconnect. */
  attach(): () => void {
    if (!this.production || typeof window === "undefined") return () => {}

    const launch = setTimeout(() => {
      void this.check()
    }, LAUNCH_CHECK_DELAY_MS)

    const onVisibility = () => {
      if (document.visibilityState === "visible") void this.check()
    }
    const onOnline = () => {
      void this.check({ force: true })
    }

    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("online", onOnline)

    return () => {
      clearTimeout(launch)
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("online", onOnline)
    }
  }
}

export function createUpdatesStore(
  options: UpdatesStoreOptions = {},
): UpdatesStore {
  return new UpdatesStore(options)
}
