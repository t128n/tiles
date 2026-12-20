import { useEffect, useMemo, useRef, useState } from "react"
import { Board } from "@/components/board/Board"
import { Recovery } from "@/components/board/Recovery"
import { BulkAddDialog } from "@/components/dialogs/BulkAddDialog"
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog"
import { GroupDialog } from "@/components/dialogs/GroupDialog"
import { TileDialog } from "@/components/dialogs/TileDialog"
import { UndoToast } from "@/components/dialogs/UndoToast"
import { ActivityFeed } from "@/components/feed/ActivityFeed"
import { HelpDialog } from "@/components/help/HelpDialog"
import { PaletteDialog } from "@/components/palette/PaletteDialog"
import { SettingsDialog } from "@/components/settings/SettingsDialog"
import { exportBoard } from "@/lib/backup"
import { resolveTilePayload } from "@/lib/board"
import { createBoardStore, type BoardStore } from "@/lib/board.store"
import {
  ActionsProvider,
  BoardProvider,
  SettingsProvider,
  type AppActions,
  type HelpRequest,
  type PaletteRequest,
  type SettingsRequest,
} from "@/lib/context"
import {
  buildDeepLink,
  type HelpTopicId,
  type SettingsSectionId,
  isHelpTopicId,
  isSettingsSectionId,
  parseDeepLink,
  type DeepLink,
} from "@/lib/deeplink"
import { captureDialogReturnFocus, dialogFinalFocus } from "@/lib/dialogFocus"
import { createPwaStore } from "@/lib/pwa.store"
import { createSettingsStore, type SettingsStore } from "@/lib/settings.store"
import type {
  BulkAddPayload,
  ConfirmPayload,
  GroupPayload,
  TilePayload,
} from "@/lib/types"
import { createUpdatesStore } from "@/lib/updates.store"
import { useStore } from "@/lib/useStore"
import { TilesMark } from "@/components/TilesMark"

type DialogKey = "tile" | "group" | "bulk" | "settings" | "help" | "palette"

/**
 * State that handlers read synchronously (`isOpen`) and the tree renders.
 * The ref updates in the same tick as `set`, so back-to-back handler calls
 * (a hash applied right after a close) see the latest value.
 */
function useSyncState<T>(initial: T) {
  const [value, setValue] = useState(initial)
  const ref = useRef(initial)
  const set = useRef((next: T) => {
    ref.current = next
    setValue(next)
  }).current
  return [value, set, ref] as const
}

function isHelpToggle(event: KeyboardEvent): boolean {
  if (event.isComposing) return false
  const isQuestionMark =
    event.key === "?" || (event.code === "Slash" && event.shiftKey)
  if (!isQuestionMark) return false
  const mod = event.ctrlKey || event.metaKey
  return mod !== event.altKey
}

function isSettingsToggle(event: KeyboardEvent): boolean {
  return (
    !event.isComposing &&
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key === ","
  )
}

export interface AppProps {
  store?: BoardStore
  settings?: SettingsStore
}

/** Owns the stores and providers; `Shell` is the dashboard. */
export default function App({ store: providedStore, settings: providedSettings }: AppProps) {
  const [store] = useState(() => providedStore ?? createBoardStore())
  const [settings] = useState(() => providedSettings ?? createSettingsStore())
  return (
    <SettingsProvider store={settings}>
      <BoardProvider store={store}>
        <Shell store={store} />
      </BoardProvider>
    </SettingsProvider>
  )
}

function Shell({ store: boardStore }: { store: BoardStore }) {
  const store = useStore(boardStore)
  const [pwa] = useState(() => createPwaStore())
  const [updates] = useState(() => createUpdatesStore({ runtime: pwa }))

  const [tile, setTile, tileRef] = useSyncState<TilePayload | null>(null)
  const [group, setGroup, groupRef] = useSyncState<GroupPayload | null>(null)
  const [bulk, setBulk, bulkRef] = useSyncState<BulkAddPayload | null>(null)
  const [confirm, setConfirm] = useSyncState<ConfirmPayload | null>(null)
  const [settingsOpen, setSettingsOpen, settingsRef] = useSyncState(false)
  const [helpOpen, setHelpOpen, helpRef] = useSyncState(false)
  const [paletteOpen, setPaletteOpen, paletteRef] = useSyncState(false)
  const [query, setQueryState, queryRef] = useSyncState("")

  const [settingsRequest, setSettingsRequest] = useState<SettingsRequest | null>(null)
  const [helpRequest, setHelpRequest] = useState<HelpRequest | null>(null)
  const [paletteRequest, setPaletteRequest] = useState<PaletteRequest | null>(null)
  const pendingBulk = useRef<BulkAddPayload | null>(null)
  // The section/topic each dialog last showed, so opening without one can
  // still write its route (the dialogs keep their selection between opens).
  const shown = useRef<{ section: SettingsSectionId; topic: HelpTopicId }>({
    section: "general",
    topic: "getting-started",
  }).current

  // Deeplink shell: App is the only place hashes are written or applied.
  // Dialogs report open/close/nav changes through callbacks; `applying`
  // suppresses those reports while an inbound route is being applied.
  const route = useRef({ applying: false, lastHash: "", nonce: 0 }).current

  const api = useMemo(() => {
    function writeRoute(link: DeepLink, mode: "push" | "replace") {
      const target = buildDeepLink(link)
      if (window.location.hash !== target) {
        if (mode === "push") history.pushState(null, "", target)
        else history.replaceState(null, "", target)
      }
      route.lastHash = target
    }

    function clearRoute() {
      const current = parseDeepLink(window.location.hash)
      if (current && current.type !== "board") {
        writeRoute({ type: "board" }, "replace")
      } else {
        route.lastHash = window.location.hash
      }
    }

    function closeDialogsExcept(except?: DialogKey) {
      if (except !== "tile") setTile(null)
      if (except !== "group") setGroup(null)
      if (except !== "bulk") setBulk(null)
      if (except !== "settings") setSettingsOpen(false)
      if (except !== "help") setHelpOpen(false)
      if (except !== "palette") {
        setPaletteOpen(false)
        setQueryState("")
      }
    }

    function openBulkRoute(payload: BulkAddPayload) {
      writeRoute(
        { type: "add-bulk", groupId: payload.groupId, seed: payload.seed },
        "push",
      )
      captureDialogReturnFocus("bulk")
      setBulk(payload)
    }

    function toBoard() {
      closeDialogsExcept()
      writeRoute({ type: "board" }, "replace")
    }

    function applyLink(link: DeepLink) {
      if (store.loadError && link.type !== "board") return
      route.applying = true
      try {
        const groups = store.board.groups
        switch (link.type) {
          case "board":
            closeDialogsExcept()
            break
          case "settings":
            closeDialogsExcept("settings")
            shown.section = link.section
            setSettingsRequest({ section: link.section })
            captureDialogReturnFocus("settings")
            setSettingsOpen(true)
            break
          case "help":
            closeDialogsExcept("help")
            shown.topic = link.topic
            setHelpRequest({ topic: link.topic, nonce: ++route.nonce })
            captureDialogReturnFocus("help")
            setHelpOpen(true)
            break
          case "palette":
            closeDialogsExcept("palette")
            setPaletteRequest({ query: link.query, nonce: ++route.nonce })
            setQueryState(link.query)
            if (!paletteRef.current) captureDialogReturnFocus("palette")
            setPaletteOpen(true)
            break
          case "add-link": {
            const owner = link.groupId
              ? groups.find((entry) => entry.id === link.groupId)
              : undefined
            const folder =
              link.folderId && owner
                ? owner.tiles.find(
                    (entry) => entry.id === link.folderId && entry.kind === "folder",
                  )
                : undefined
            // An unknown group, or a folder destination that is not a folder
            // in that group (a folder without its group included), is an
            // invalid route: fall back to the board instead of opening a
            // dialog whose Save would silently go nowhere.
            if ((link.groupId && !owner) || (link.folderId && !folder)) {
              toBoard()
              break
            }
            closeDialogsExcept("tile")
            captureDialogReturnFocus("tile")
            setTile({ kind: "link", groupId: link.groupId, folderId: link.folderId })
            break
          }
          case "add-folder": {
            if (link.groupId && !groups.some((entry) => entry.id === link.groupId)) {
              toBoard()
              break
            }
            closeDialogsExcept("tile")
            captureDialogReturnFocus("tile")
            setTile({ kind: "folder", groupId: link.groupId })
            break
          }
          case "add-group":
            closeDialogsExcept("group")
            captureDialogReturnFocus("group")
            setGroup({})
            break
          case "add-bulk": {
            if (link.groupId && !groups.some((entry) => entry.id === link.groupId)) {
              toBoard()
              break
            }
            closeDialogsExcept("bulk")
            captureDialogReturnFocus("bulk")
            setBulk({ seed: link.seed, groupId: link.groupId })
            break
          }
          case "edit-group": {
            if (!groups.some((entry) => entry.id === link.groupId)) {
              toBoard()
              break
            }
            closeDialogsExcept("group")
            captureDialogReturnFocus("group")
            setGroup({ groupId: link.groupId })
            break
          }
          case "edit-tile": {
            const payload = resolveTilePayload(store.board, link.tileId)
            if (!payload) {
              toBoard()
              break
            }
            closeDialogsExcept("tile")
            captureDialogReturnFocus("tile")
            setTile(payload)
            break
          }
        }
      } finally {
        route.applying = false
      }
    }

    function applyCurrentHash() {
      const hash = window.location.hash
      if (hash === route.lastHash) return
      route.lastHash = hash
      const link = parseDeepLink(hash)
      if (link) applyLink(link)
    }

    const actions: AppActions = {
      openTile: (payload) => {
        writeRoute(
          payload.tileId
            ? { type: "edit-tile", tileId: payload.tileId }
            : payload.kind === "link"
              ? { type: "add-link", groupId: payload.groupId, folderId: payload.folderId }
              : { type: "add-folder", groupId: payload.groupId },
          "push",
        )
        captureDialogReturnFocus("tile")
        setTile(payload)
      },
      openGroup: (payload) => {
        writeRoute(
          payload.groupId
            ? { type: "edit-group", groupId: payload.groupId }
            : { type: "add-group" },
          "push",
        )
        captureDialogReturnFocus("group")
        setGroup(payload)
      },
      openSettings: (section, forceCheck) => {
        setSettingsRequest({ section: section ?? null, forceCheck: forceCheck === true })
        if (section && isSettingsSectionId(section)) shown.section = section
        writeRoute({ type: "settings", section: shown.section }, "push")
        captureDialogReturnFocus("settings")
        setHelpOpen(false)
        setSettingsOpen(true)
      },
      exportBoard: () => exportBoard(store),
      openHelp: (topic) => {
        if (topic && isHelpTopicId(topic)) {
          shown.topic = topic
          setHelpRequest({ topic, nonce: ++route.nonce })
        }
        writeRoute({ type: "help", topic: shown.topic }, "push")
        captureDialogReturnFocus("help")
        setSettingsOpen(false)
        setHelpOpen(true)
      },
      openBulkAdd: (seed, groupId) => {
        if (store.loadError) return
        if (tileRef.current) {
          // The bulk dialog opens once the tile dialog has closed.
          pendingBulk.current = { seed, groupId }
          return
        }
        openBulkRoute({ seed, groupId })
      },
      confirm: (payload) => {
        captureDialogReturnFocus("confirm")
        setConfirm(payload)
      },
      ensureGroup: () => store.ensureGroup(),
    }

    return {
      actions,
      writeRoute,
      clearRoute,
      applyLink,
      applyCurrentHash,
      openBulkRoute,
    }
    // Setters and refs are stable; the store is fixed for the shell's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store])

  // Passive version checks start on mount; a newer build updates silently.
  useEffect(() => updates.attach(), [updates])

  useEffect(() => {
    const link = parseDeepLink(window.location.hash)
    if (link && link.type !== "board") {
      route.lastHash = window.location.hash
      api.applyLink(link)
    }
    window.addEventListener("popstate", api.applyCurrentHash)
    window.addEventListener("hashchange", api.applyCurrentHash)
    return () => {
      window.removeEventListener("popstate", api.applyCurrentHash)
      window.removeEventListener("hashchange", api.applyCurrentHash)
    }
  }, [api, route])

  // Settings (mod+,) and Help (mod+? / alt+?, shifted or not) toggle their
  // dialog; opening one closes the other so they never stack.
  useEffect(() => {
    function onKeydown(event: KeyboardEvent) {
      if (isSettingsToggle(event)) {
        event.preventDefault()
        if (settingsRef.current) {
          setSettingsOpen(false)
          api.clearRoute()
        } else {
          api.actions.openSettings()
        }
      } else if (isHelpToggle(event)) {
        event.preventDefault()
        if (helpRef.current) {
          setHelpOpen(false)
          api.clearRoute()
        } else {
          api.actions.openHelp()
        }
      }
    }
    window.addEventListener("keydown", onKeydown)
    return () => window.removeEventListener("keydown", onKeydown)
  }, [api, settingsRef, helpRef, setSettingsOpen, setHelpOpen])

  const { actions, writeRoute, clearRoute } = api

  /** Route-backed dialogs only ever report a close; it clears the hash. */
  const closing = (close: () => void) => (next: boolean) => {
    if (next) return
    close()
    if (!route.applying) clearRoute()
  }

  return (
    <ActionsProvider actions={actions}>
      {store.loadError ? (
        <Recovery />
      ) : (
        <div className="h-dvh overflow-hidden max-[699px]:h-auto max-[699px]:overflow-visible">
          <h1 className="sr-only" tabIndex={-1}>
            tiles
          </h1>
          <main className="h-full max-[699px]:h-auto">
            <div className="grid h-full w-full grid-cols-3 grid-rows-[minmax(0,1fr)] items-stretch gap-7 max-[1099px]:grid-cols-2 max-[1099px]:grid-rows-[auto_minmax(0,1fr)] max-[699px]:h-auto max-[699px]:grid-cols-1 max-[699px]:grid-rows-none">
              <div
                role="region"
                aria-label="Board"
                // Tabbable on purpose: Base UI returns focus to the first
                // tabbable child of a non-tabbable target (the group grip).
                tabIndex={0}
                data-dialog-return-fallback
                className="h-full min-w-0 overflow-y-auto overscroll-contain py-6 ps-7 pe-3.5 pb-8 outline-none min-[1100px]:pb-14 max-[1099px]:col-span-full max-[1099px]:h-auto max-[1099px]:max-h-[38vh] max-[699px]:max-h-none max-[699px]:overflow-visible max-[699px]:px-4.5 max-[699px]:pt-4.5 max-[699px]:pb-0"
              >
                <Board />
              </div>
              <ActivityFeed />
            </div>
          </main>

          {store.saveError ? (
            <div
              role="status"
              className="fixed bottom-4 left-1/2 z-60 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-md border bg-popover px-3 py-2 text-center text-xs text-popover-foreground shadow-md"
            >
              {store.saveError}
            </div>
          ) : null}

          <span
            aria-hidden="true"
            className="pointer-events-none fixed bottom-3 left-3.5 z-30 inline-flex items-center gap-1.5 text-sm font-semibold tracking-tight text-muted-foreground select-none min-[681px]:bottom-4 min-[681px]:left-5"
          >
            <TilesMark size={14} className="opacity-50" />
            tiles
          </span>
          <UndoToast />
        </div>
      )}

      {store.loadError ? null : (
        <PaletteDialog
          open={paletteOpen}
          onOpenChange={(next) => {
            setPaletteOpen(next)
            if (next) {
              if (!route.applying) {
                writeRoute({ type: "palette", query: queryRef.current }, "push")
              }
            } else {
              setQueryState("")
              if (!route.applying) clearRoute()
            }
          }}
          query={query}
          onQueryChange={(next) => {
            setQueryState(next)
            if (!route.applying && paletteRef.current) {
              writeRoute({ type: "palette", query: next }, "replace")
            }
          }}
          request={paletteRequest}
          finalFocus={dialogFinalFocus("palette")}
        />
      )}
      <TileDialog
        open={tile !== null}
        onOpenChange={closing(() => setTile(null))}
        payload={tile}
        finalFocus={dialogFinalFocus("tile")}
        onCloseComplete={() => {
          const next = pendingBulk.current
          if (!next) return
          pendingBulk.current = null
          api.openBulkRoute(next)
        }}
      />
      <GroupDialog
        open={group !== null}
        onOpenChange={closing(() => setGroup(null))}
        payload={group}
        finalFocus={dialogFinalFocus("group")}
      />
      <BulkAddDialog
        open={bulk !== null}
        onOpenChange={closing(() => setBulk(null))}
        payload={bulk}
        finalFocus={dialogFinalFocus("bulk")}
      />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={(next, section) => {
          setSettingsOpen(next)
          if (isSettingsSectionId(section)) shown.section = section
          if (!route.applying && !next) clearRoute()
        }}
        onSectionChange={(section) => {
          if (!isSettingsSectionId(section)) return
          shown.section = section
          if (!route.applying && settingsRef.current) {
            writeRoute({ type: "settings", section }, "replace")
          }
        }}
        finalFocus={dialogFinalFocus("settings")}
        pwa={pwa}
        updates={updates}
        request={settingsRequest}
      />
      <HelpDialog
        open={helpOpen}
        onOpenChange={(next, topic) => {
          setHelpOpen(next)
          if (isHelpTopicId(topic)) shown.topic = topic
          if (!route.applying && !next) clearRoute()
        }}
        onTopicChange={(topic) => {
          shown.topic = topic
          if (!route.applying && helpRef.current) {
            writeRoute({ type: "help", topic }, "replace")
          }
        }}
        finalFocus={dialogFinalFocus("help")}
        request={helpRequest}
      />
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(next) => {
          if (!next) setConfirm(null)
        }}
        payload={confirm}
        finalFocus={dialogFinalFocus("confirm")}
      />
    </ActionsProvider>
  )
}
