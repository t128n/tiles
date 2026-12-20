import { useSyncExternalStore } from "react"
import type { Store } from "./observable"

/** Re-renders the caller whenever the store calls `changed()`. Returns the store. */
export function useStore<T extends Store>(store: T): T {
  useSyncExternalStore(store.subscribe, () => store.version)
  return store
}
