<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button"
  import { getBoardStore, getSettingsStore } from "../context"

  const store = getBoardStore()
  const settings = getSettingsStore()

  let timer: ReturnType<typeof setTimeout> | undefined
  let settingsTimer: ReturnType<typeof setTimeout> | undefined

  $effect(() => {
    const entry = store.undoEntry
    clearTimeout(timer)
    if (!entry) return
    timer = setTimeout(() => store.dismissUndo(), 10_000)
    return () => clearTimeout(timer)
  })

  $effect(() => {
    const entry = settings.undoEntry
    clearTimeout(settingsTimer)
    if (!entry) return
    settingsTimer = setTimeout(() => settings.dismissUndo(), 10_000)
    return () => clearTimeout(settingsTimer)
  })
</script>

{#if settings.undoEntry}
  <div class="undo-toast" role="status">
    <span class="undo-message">{settings.undoEntry.label}</span>
    <Button class="button undo-action" onclick={() => settings.undo()}>Undo</Button>
  </div>
{:else if store.undoEntry}
  <div class="undo-toast" role="status">
    <span class="undo-message">{store.undoEntry.label}</span>
    <Button class="button undo-action" onclick={() => store.undo()}>Undo</Button>
  </div>
{/if}
