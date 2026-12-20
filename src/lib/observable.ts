export type Listener = () => void

/** What `useStore` needs from a store. */
export interface Store {
  readonly version: number
  subscribe: (listener: Listener) => () => void
}

/**
 * Framework-agnostic change notification. Subclasses call `changed()` after
 * every state mutation; `useStore` reads `version` as the snapshot.
 */
export class Observable {
  private listeners = new Set<Listener>()
  private _version = 0

  get version(): number {
    return this._version
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  protected changed(): void {
    this._version++
    for (const listener of [...this.listeners]) listener()
  }
}
