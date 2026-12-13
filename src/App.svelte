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
  } from "./lib/context"
  import { exportBoard } from "./lib/backup"
  import { createSettingsStore } from "./lib/settings.svelte"
  import { createPwaStore } from "./lib/pwa.svelte"
  import { createUpdatesStore } from "./lib/updates.svelte"
  import { consumeUpdateRequest, type UpdateResult } from "./lib/update"
  import type {
    BulkAddPayload,
    ConfirmPayload,
    GroupPayload,
    TilePayload,
  } from "./lib/types"
  import BulkAddDialog from "./lib/components/BulkAddDialog.svelte"
  import ConfirmDialog from "./lib/components/ConfirmDialog.svelte"
  import BottomDock from "./lib/components/BottomDock.svelte"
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

  let settingsRequest = $state<SettingsRequest | null>(null)
  let pendingBulk = $state<BulkAddPayload | null>(null)
  let updateResult = $state<UpdateResult | null>(null)

  // A reload after "Update now" comes back here: reopen Settings and say
  // whether the build changed. Passive update checks start at the same time.
  onMount(() => {
    const detach = updates.attach()
    const result = consumeUpdateRequest()
    if (result) {
      updateResult = result
      settingsRequest = { section: "about" }
      settingsDialog.open()
    }
    return detach
  })

  function openPendingBulk() {
    if (!pendingBulk) return
    const payload = pendingBulk
    pendingBulk = null
    bulkAddDialog.open({ payload })
  }

  const actions: AppActions = {
    openTile: (payload) => tileDialog.open({ payload }),
    openGroup: (payload) => groupDialog.open({ payload }),
    openSettings: (section, forceCheck) => {
      settingsRequest = { section: section ?? null, forceCheck: forceCheck === true }
      settingsDialog.open()
    },
    exportBoard: () => exportBoard(store),
    openHelp: () => helpDialog.open(),
    openBulkAdd: (seed, groupId) => {
      if (store.loadError) return
      if (tileDialog.isOpen()) {
        pendingBulk = { seed, groupId }
        return
      }
      bulkAddDialog.open({ payload: { seed, groupId } })
    },
    confirm: (payload) => confirmDialog.open({ payload }),
    ensureGroup: () => store.ensureGroup(),
  }
  setAppActions(actions)
</script>

{#if store.loadError}
  <Recovery {store} />
{:else}
  <div class="app-shell">
    <h1 class="visually-hidden">tiles</h1>

    <main class="page">
      <div class="workspace">
        <div class="groups-column" role="region" aria-label="Board">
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

    <BottomDock {updates} />
    <UndoToast />
  </div>
{/if}

{#if !store.loadError}
  <PaletteDialog />
{/if}
<TileDialog controller={tileDialog} onCloseComplete={openPendingBulk} />
<GroupDialog controller={groupDialog} />
<BulkAddDialog controller={bulkAddDialog} />
<SettingsDialog controller={settingsDialog} {pwa} {updates} request={settingsRequest} updated={updateResult} />
<HelpDialog controller={helpDialog} />
<ConfirmDialog controller={confirmDialog} />

