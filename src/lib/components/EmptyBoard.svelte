<script lang="ts">
  import { PlusIcon } from "@lucide/svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import { getAppActions } from "../context"

  const actions = getAppActions()

  function addFirstLink() {
    actions.openTile({ kind: "link" })
  }
</script>

<div class="empty-board">
  <div class="empty-mark" role="img" aria-label="A grid of pixels in ink and rust">
    <svg
      viewBox="0 0 16 16"
      width="56"
      height="56"
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      <rect width="16" height="16" fill="var(--accent)" />
      <rect x="3" y="3" width="4" height="4" fill="var(--text)" />
      <rect x="9" y="3" width="4" height="4" fill="var(--text)" />
      <rect x="3" y="9" width="4" height="4" fill="var(--text)" />
      <rect x="9" y="9" width="4" height="4" fill="var(--text)" />
    </svg>
  </div>
  <p class="empty-kicker">Local-first start page</p>
  <h2>Your start page is empty</h2>
  <p class="empty-lede">
    Pin a link to get started, or make a group first. Everything stays in this
    browser.
  </p>
  <div class="empty-actions">
    <Button class="button primary" onclick={addFirstLink}>
      <PlusIcon aria-hidden="true" />
      Add your first link
    </Button>
    <Button class="text-button" onclick={() => actions.openGroup({})}>
      Create a group
    </Button>
  </div>
</div>
