<script lang="ts">
  import {
    Dialog,
    DialogBackdrop,
    DialogContent,
    DialogDescription,
    DialogTitle,
    type DialogContentState,
    type DialogController,
    type DialogFinalFocus,
  } from "@ui-sdk/svelte/dialog"
  import { getSettingsStore } from "../context"
  import type { TilePayload } from "../types"
  import TileForm from "./TileForm.svelte"

  interface Props {
    controller: DialogController<TilePayload>
    finalFocus?: DialogFinalFocus
    onCloseComplete?: () => void
    onOpenChange?: (open: boolean) => void
  }

  let { controller, finalFocus, onCloseComplete, onOpenChange }: Props = $props()

  const settings = getSettingsStore()

  function dialogTitle(payload: TilePayload | undefined): string {
    if (!payload) return "Tile details"
    const action = payload.tileId ? "Edit" : "New"
    return `${action} ${payload.kind}`
  }
</script>

<Dialog
  controller={controller}
  onOpenChange={(isOpen) => onOpenChange?.(isOpen)}
  onOpenChangeComplete={(isOpen) => {
    if (!isOpen) onCloseComplete?.()
  }}
>
  <DialogBackdrop />
  <DialogContent class="dialog" {finalFocus}>
    {#snippet children(state: DialogContentState<TilePayload>)}
      <DialogTitle class="dialog-title">{dialogTitle(state.payload)}</DialogTitle>
      <DialogDescription class="dialog-description">
        {state.payload?.kind === "folder"
          ? "Folders keep a few links together."
          : settings.value.openLinksInNewTab
            ? "Links open in a new tab."
            : "Links open in this tab."}
      </DialogDescription>
      {#if state.payload}
        {#key `${state.payload.kind}:${state.payload.groupId ?? ""}:${state.payload.folderId ?? ""}:${state.payload.tileId ?? ""}`}
          <TileForm payload={state.payload} onclose={() => controller.close()} />
        {/key}
      {/if}
    {/snippet}
  </DialogContent>
</Dialog>
