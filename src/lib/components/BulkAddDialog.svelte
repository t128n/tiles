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
  import type { BulkAddPayload } from "../types"
  import BulkAddForm from "./BulkAddForm.svelte"

  interface Props {
    controller: DialogController<BulkAddPayload>
    finalFocus?: DialogFinalFocus
    onOpenChange?: (open: boolean) => void
  }

  let { controller, finalFocus, onOpenChange }: Props = $props()

  function key(payload: BulkAddPayload | undefined): string {
    return `${payload?.groupId ?? ""}:${payload?.seed ?? ""}`
  }
</script>

<Dialog
  controller={controller}
  onOpenChange={(isOpen) => onOpenChange?.(isOpen)}
>
  <DialogBackdrop />
  <DialogContent class="dialog" {finalFocus}>
    {#snippet children(state: DialogContentState<BulkAddPayload>)}
      <DialogTitle class="dialog-title">Add links</DialogTitle>
      <DialogDescription class="dialog-description">
        Paste addresses, or a Markdown board to add whole groups.
      </DialogDescription>
      {#if state.payload !== undefined}
        {#key key(state.payload)}
          <BulkAddForm
            payload={state.payload}
            onclose={() => controller.close()}
          />
        {/key}
      {/if}
    {/snippet}
  </DialogContent>
</Dialog>
