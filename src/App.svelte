<script lang="ts">
  import { onMount } from "svelte"
  import { createAlertDialogController } from "@ui-sdk/svelte/alert-dialog"
  import { createDialogController } from "@ui-sdk/svelte/dialog"
  import { createBoardStore, type BoardStore } from "./lib/board.svelte"
  import {
    setAppActions,
    setBoardStore,
    setSettingsStore,
    type AppActions,
    type SettingsRequest,
    type HelpRequest,
    type PaletteRequest,
  } from "./lib/context"
  import { exportBoard } from "./lib/backup"
  import {
    captureDialogReturnFocus,
    dialogFinalFocus,
  } from "./lib/dialogFocus"
  import { resolveTilePayload } from "./lib/board"
  import {
    buildDeepLink,
    isHelpTopicId,
    isSettingsSectionId,
    parseDeepLink,
    type DeepLink,
  } from "./lib/deeplink"
  import { createSettingsStore } from "./lib/settings.svelte"
  import { createPwaStore } from "./lib/pwa.svelte"
  import { createUpdatesStore } from "./lib/updates.svelte"
  import type {
    BulkAddPayload,
    ConfirmPayload,
    GroupPayload,
    TilePayload,
  } from "./lib/types"
  import BulkAddDialog from "./lib/components/BulkAddDialog.svelte"
  import ConfirmDialog from "./lib/components/ConfirmDialog.svelte"
  import EmptyBoard from "./lib/components/EmptyBoard.svelte"
  import GroupsList from "./lib/components/GroupsList.svelte"
  import GroupDialog from "./lib/components/GroupDialog.svelte"
  import PaletteDialog from "./lib/components/PaletteDialog.svelte"
  import HelpDialog from "./lib/components/HelpDialog.svelte"
  import Recovery from "./lib/components/Recovery.svelte"
  import SettingsDialog from "./lib/components/SettingsDialog.svelte"
  import TileDialog from "./lib/components/TileDialog.svelte"
  import UndoToast from "./lib/components/UndoToast.svelte"
  import ActivityFeed from "./lib/components/ActivityFeed.svelte"

  interface Props {
    store?: BoardStore
  }

  let { store: providedStore }: Props = $props()

  // svelte-ignore state_referenced_locally
  const store = providedStore ?? createBoardStore()
  setBoardStore(store)

  const settings = createSettingsStore()
  setSettingsStore(settings)
  const pwa = createPwaStore()
  const updates = createUpdatesStore({ runtime: pwa })

  const tileDialog = createDialogController<TilePayload>()
  const groupDialog = createDialogController<GroupPayload>()
  const confirmDialog = createAlertDialogController<ConfirmPayload>()
  const settingsDialog = createDialogController()
  const helpDialog = createDialogController()
  const bulkAddDialog = createDialogController<BulkAddPayload>()
  const paletteDialog = createDialogController()

  let settingsRequest = $state<SettingsRequest | null>(null)
  let helpRequest = $state<HelpRequest | null>(null)
  let paletteRequest = $state<PaletteRequest | null>(null)
  let pendingBulk = $state<BulkAddPayload | null>(null)

  // Passive version checks start on mount; a newer build updates silently
  // in the background and reloads the page by itself.
  // Deeplink shell: App is the only place hashes are written or applied.
// Dialogs report open/close/nav changes through callbacks; `applying`
  // suppresses those reports while an inbound route is being applied.
  let applying = false
  let lastHash = ""
  let routeNonce = 0

  function writeRoute(link: DeepLink, mode: "push" | "replace") {
    const target = buildDeepLink(link)
    if (window.location.hash === target) {
      lastHash = target
      return
    }
    if (mode === "push") history.pushState(null, "", target)
    else history.replaceState(null, "", target)
    lastHash = target
  }

  function clearRoute() {
    const current = parseDeepLink(window.location.hash)
    if (current && current.type !== "board") {
      writeRoute({ type: "board" }, "replace")
    } else {
      lastHash = window.location.hash
    }
  }

  function onDialogClosed(open: boolean) {
    if (!applying && !open) clearRoute()
  }

  function closeDialogsExcept(except?: string) {
    if (except !== "tile") tileDialog.close()
    if (except !== "group") groupDialog.close()
    if (except !== "bulk") bulkAddDialog.close()
    if (except !== "settings") settingsDialog.close()
    if (except !== "help") helpDialog.close()
    if (except !== "palette") paletteDialog.close()
  }

  function openBulkRoute(payload: BulkAddPayload) {
    writeRoute(
      { type: "add-bulk", groupId: payload.groupId, seed: payload.seed },
      "push",
    )
    captureDialogReturnFocus("bulk")
    bulkAddDialog.open({ payload })
  }

  function applyLink(link: DeepLink) {
    if (store.loadError && link.type !== "board") return
    applying = true
    try {
      switch (link.type) {
        case "board":
          closeDialogsExcept()
          break
        case "settings":
          closeDialogsExcept("settings")
          settingsRequest = { section: link.section }
          captureDialogReturnFocus("settings")
          settingsDialog.open()
          break
        case "help":
          closeDialogsExcept("help")
          helpRequest = { topic: link.topic, nonce: ++routeNonce }
          captureDialogReturnFocus("help")
          helpDialog.open()
          break
        case "palette":
          closeDialogsExcept("palette")
          paletteRequest = { query: link.query, nonce: ++routeNonce }
          break
        case "add-link": {
          const group = link.groupId
            ? store.board.groups.find((entry) => entry.id === link.groupId)
            : undefined
          const folder =
            link.folderId && group
              ? group.tiles.find(
                  (entry) =>
                    entry.id === link.folderId && entry.kind === "folder",
                )
              : undefined
          // An unknown group, or a folder destination that is not a folder
          // in that group (a folder without its group included), is an
          // invalid route — fall back to the board like edit-group/
          // edit-tile do for unknown ids, instead of opening a dialog
          // whose Save would silently go nowhere.
          if ((link.groupId && !group) || (link.folderId && !folder)) {
            closeDialogsExcept()
            writeRoute({ type: "board" }, "replace")
            break
          }
          closeDialogsExcept("tile")
          captureDialogReturnFocus("tile")
          tileDialog.open({
            payload: {
              kind: "link",
              groupId: link.groupId,
              folderId: link.folderId,
            },
          })
          break
        }
        case "add-folder": {
          const group = link.groupId
            ? store.board.groups.find((entry) => entry.id === link.groupId)
            : undefined
          if (link.groupId && !group) {
            closeDialogsExcept()
            writeRoute({ type: "board" }, "replace")
            break
          }
          closeDialogsExcept("tile")
          captureDialogReturnFocus("tile")
          tileDialog.open({
            payload: { kind: "folder", groupId: link.groupId },
          })
          break
        }
        case "add-group":
          closeDialogsExcept("group")
          captureDialogReturnFocus("group")
          groupDialog.open({ payload: {} })
          break
        case "add-bulk": {
          const group = link.groupId
            ? store.board.groups.find((entry) => entry.id === link.groupId)
            : undefined
          if (link.groupId && !group) {
            closeDialogsExcept()
            writeRoute({ type: "board" }, "replace")
            break
          }
          closeDialogsExcept("bulk")
          captureDialogReturnFocus("bulk")
          bulkAddDialog.open({
            payload: { seed: link.seed, groupId: link.groupId },
          })
          break
        }
        case "edit-group": {
          const group = store.board.groups.find(
            (entry) => entry.id === link.groupId,
          )
          if (!group) {
            closeDialogsExcept()
            writeRoute({ type: "board" }, "replace")
            break
          }
          closeDialogsExcept("group")
          captureDialogReturnFocus("group")
          groupDialog.open({ payload: { groupId: link.groupId } })
          break
        }
        case "edit-tile": {
          const payload = resolveTilePayload(store.board, link.tileId)
          if (!payload) {
            closeDialogsExcept()
            writeRoute({ type: "board" }, "replace")
            break
          }
          closeDialogsExcept("tile")
          captureDialogReturnFocus("tile")
          tileDialog.open({ payload })
          break
        }
      }
    } finally {
      applying = false
    }
  }

  function applyCurrentHash() {
    const hash = window.location.hash
    if (hash === lastHash) return
    lastHash = hash
    const link = parseDeepLink(hash)
    if (link) applyLink(link)
  }

  onMount(() => {
    const detach = updates.attach()
    const link = parseDeepLink(window.location.hash)
    if (link && link.type !== "board") {
      lastHash = window.location.hash
      applyLink(link)
    }
    window.addEventListener("popstate", applyCurrentHash)
    window.addEventListener("hashchange", applyCurrentHash)
    return () => {
      detach()
      window.removeEventListener("popstate", applyCurrentHash)
      window.removeEventListener("hashchange", applyCurrentHash)
    }
  })

  function openPendingBulk() {
    if (!pendingBulk) return
    const payload = pendingBulk
    pendingBulk = null
    openBulkRoute(payload)
  }

  const actions: AppActions = {
    openTile: (payload) => {
      writeRoute(
        payload.tileId
          ? { type: "edit-tile", tileId: payload.tileId }
          : payload.kind === "link"
            ? {
                type: "add-link",
                groupId: payload.groupId,
                folderId: payload.folderId,
              }
            : { type: "add-folder", groupId: payload.groupId },
        "push",
      )
      captureDialogReturnFocus("tile")
      tileDialog.open({ payload })
    },
    openGroup: (payload) => {
      writeRoute(
        payload.groupId
          ? { type: "edit-group", groupId: payload.groupId }
          : { type: "add-group" },
        "push",
      )
      captureDialogReturnFocus("group")
      groupDialog.open({ payload })
    },
    openSettings: (section, forceCheck) => {
      settingsRequest = { section: section ?? null, forceCheck: forceCheck === true }
      // No section: SettingsDialog reports the section it actually shows.
      if (section && isSettingsSectionId(section)) {
        writeRoute({ type: "settings", section }, "push")
      }
      captureDialogReturnFocus("settings")
      settingsDialog.open()
    },
    exportBoard: () => exportBoard(store),
    openHelp: (topic) => {
      // No topic: HelpDialog reports the topic it actually shows.
      if (topic && isHelpTopicId(topic)) {
        writeRoute({ type: "help", topic }, "push")
        helpRequest = { topic, nonce: ++routeNonce }
      }
      captureDialogReturnFocus("help")
      helpDialog.open()
    },
    openBulkAdd: (seed, groupId) => {
      if (store.loadError) return
      if (tileDialog.isOpen()) {
        pendingBulk = { seed, groupId }
        return
      }
      openBulkRoute({ seed, groupId })
    },
    confirm: (payload) => {
      captureDialogReturnFocus("confirm")
      confirmDialog.open({ payload })
    },
    ensureGroup: () => store.ensureGroup(),
  }
  setAppActions(actions)
</script>

{#if store.loadError}
  <Recovery {store} />
{:else}
  <div class="app-shell">
    <h1 class="visually-hidden" tabindex="-1">tiles</h1>

    <main class="page">
      <div class="workspace">
        <div
          class="groups-column"
          role="region"
          aria-label="Board"
          tabindex="-1"
          data-dialog-return-fallback
        >
          {#if store.board.groups.length === 0}
            <EmptyBoard />
          {:else}
            <GroupsList />
          {/if}
        </div>

        <ActivityFeed />
      </div>
    </main>

    {#if store.saveError}
      <div class="storage-warning" role="status">
        {store.saveError}
      </div>
    {/if}

    <span class="brand-watermark" aria-hidden="true">tiles</span>
    <UndoToast />
  </div>
{/if}

{#if !store.loadError}
  <PaletteDialog
    controller={paletteDialog}
    finalFocus={dialogFinalFocus("palette")}
    request={paletteRequest}
    onOpen={(query) => {
      if (!applying) writeRoute({ type: "palette", query }, "push")
    }}
    onClose={() => onDialogClosed(false)}
    onQueryChange={(query) => {
      if (!applying && paletteDialog.isOpen()) {
        writeRoute({ type: "palette", query }, "replace")
      }
    }}
  />
{/if}
<TileDialog
  controller={tileDialog}
  finalFocus={dialogFinalFocus("tile")}
  onCloseComplete={openPendingBulk}
  onOpenChange={onDialogClosed}
/>
<GroupDialog
  controller={groupDialog}
  finalFocus={dialogFinalFocus("group")}
  onOpenChange={onDialogClosed}
/>
<BulkAddDialog
  controller={bulkAddDialog}
  finalFocus={dialogFinalFocus("bulk")}
  onOpenChange={onDialogClosed}
/>
<SettingsDialog
  controller={settingsDialog}
  finalFocus={dialogFinalFocus("settings")}
  {pwa}
  {updates}
  request={settingsRequest}
  onOpenChange={(open, section) => {
    if (applying) return
    if (open) {
      writeRoute(
        {
          type: "settings",
          section: isSettingsSectionId(section) ? section : "general",
        },
        "push",
      )
    } else {
      clearRoute()
    }
  }}
  onSectionChange={(section) => {
    if (!applying && settingsDialog.isOpen() && isSettingsSectionId(section)) {
      writeRoute({ type: "settings", section }, "replace")
    }
  }}
/>
<HelpDialog
  controller={helpDialog}
  finalFocus={dialogFinalFocus("help")}
  request={helpRequest}
  onOpenChange={(open, topic) => {
    if (applying) return
    if (open) {
      writeRoute(
        { type: "help", topic: isHelpTopicId(topic) ? topic : "getting-started" },
        "push",
      )
    } else {
      clearRoute()
    }
  }}
  onTopicChange={(topic) => {
    if (!applying && helpDialog.isOpen()) {
      writeRoute({ type: "help", topic }, "replace")
    }
  }}
/>
<ConfirmDialog
  controller={confirmDialog}
  finalFocus={dialogFinalFocus("confirm")}
/>

