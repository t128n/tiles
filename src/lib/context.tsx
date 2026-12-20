import { createContext, useContext, type ReactNode } from "react"
import type { BoardStore } from "./board.store"
import type { SettingsStore } from "./settings.store"
import type { ConfirmPayload, GroupPayload, TilePayload } from "./types"
import type { HelpTopicId } from "./deeplink"

export interface SettingsRequest {
  section: string | null
  /** A manual "Check for updates" must not be throttled. */
  forceCheck?: boolean
}

export interface HelpRequest {
  topic: HelpTopicId
  /** Incremented per request so opening the same topic again re-applies. */
  nonce: number
}

export interface PaletteRequest {
  query: string
  /** Incremented per request so reopening with the same query re-applies. */
  nonce: number
}

export interface AppActions {
  openTile: (payload: TilePayload) => void
  openGroup: (payload: GroupPayload) => void
  openSettings: (section?: string, forceCheck?: boolean) => void
  exportBoard: () => void
  openHelp: (topic?: HelpTopicId) => void
  openBulkAdd: (seed?: string, groupId?: string) => void
  confirm: (payload: ConfirmPayload) => void
  ensureGroup: () => string | null
}

const BoardContext = createContext<BoardStore | null>(null)
const SettingsContext = createContext<SettingsStore | null>(null)
const ActionsContext = createContext<AppActions | null>(null)

export function BoardProvider({ store, children }: { store: BoardStore; children: ReactNode }) {
  return <BoardContext.Provider value={store}>{children}</BoardContext.Provider>
}

export function SettingsProvider({ store, children }: { store: SettingsStore; children: ReactNode }) {
  return <SettingsContext.Provider value={store}>{children}</SettingsContext.Provider>
}

export function ActionsProvider({ actions, children }: { actions: AppActions; children: ReactNode }) {
  return <ActionsContext.Provider value={actions}>{children}</ActionsContext.Provider>
}

/** The store instance. Subscribe with `useStore(useBoardStore())` to re-render on change. */
export function useBoardStore(): BoardStore {
  const store = useContext(BoardContext)
  if (!store) throw new Error("The tiles board store is missing.")
  return store
}

export function useSettingsStore(): SettingsStore {
  const store = useContext(SettingsContext)
  if (!store) throw new Error("The tiles settings store is missing.")
  return store
}

export function useAppActions(): AppActions {
  const actions = useContext(ActionsContext)
  if (!actions) throw new Error("The tiles actions are missing.")
  return actions
}
