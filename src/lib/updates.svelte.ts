import { didUpdateTake } from "./update"
import {
  fetchRemoteVersion,
  localVersion,
  type RemoteVersion,
} from "./version"

export type UpdateState = "idle" | "checking" | "current" | "available" | "error"

export const CHECK_INTERVAL_MS = 30 * 60 * 1000
export const LAUNCH_CHECK_DELAY_MS = 3_000

export interface UpdatesRuntime {
  readonly needRefresh: boolean
  update: () => Promise<void>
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

export class UpdatesStore {
  state = $state<UpdateState>("idle")
  remote = $state.raw<RemoteVersion | null>(null)
  error = $state<string | null>(null)
  checkedAt = $state<number | null>(null)
  updating = $state(false)
  readonly local = localVersion

  /** A check found a newer build, or the browser already reports a waiting worker. */
  get available(): boolean {
    return this.state === "available" || this.runtime?.needRefresh === true
  }

  private readonly runtime: UpdatesRuntime | undefined
  private readonly checkRemote: () => Promise<RemoteVersion | null>
  private readonly production: boolean
  private readonly now: () => number
  private inFlight: Promise<void> | null = null

  constructor(options: UpdatesStoreOptions = {}) {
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
      const available =
        Boolean(next && didUpdateTake(this.local.buildId, next.buildId)) ||
        this.runtime?.needRefresh === true
      this.state = available ? "available" : "current"
    } catch (cause) {
      this.remote = null
      if (this.runtime?.needRefresh) {
        this.state = "available"
      } else {
        this.state = "error"
        this.error = message(cause)
      }
    } finally {
      this.checkedAt = this.now()
    }
  }

  async update(): Promise<void> {
    if (!this.runtime || this.updating) return
    this.updating = true
    this.error = null
    try {
      await this.runtime.update()
    } catch (cause) {
      this.state = "error"
      this.error = message(cause)
    } finally {
      this.updating = false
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
