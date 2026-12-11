<script lang="ts">
  import { XIcon } from "@lucide/svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import { Input } from "@ui-sdk/svelte/input"
  import type { FeedData } from "../feedData.svelte"

  interface Props {
    feed: FeedData
    label: string
    placeholder: string
  }

  let { feed, label, placeholder }: Props = $props()

  let draft = $state("")
  let error = $state<string | null>(null)

  function follow(event: SubmitEvent) {
    event.preventDefault()
    const result = feed.addOwner(draft)
    error = result.error
    if (result.added.length > 0) draft = ""
  }
</script>

<div class="feed-owners">
  {#each feed.owners as owner (owner)}
    <span class="feed-owner">
      {owner}
      <Button
        class="feed-owner-remove"
        aria-label={`Stop following ${owner}`}
        onclick={() => feed.removeOwner(owner)}
      >
        <XIcon aria-hidden="true" />
      </Button>
    </span>
  {/each}
  {#if feed.owners.length === 0}
    <span class="feed-owners-empty">No accounts followed yet.</span>
  {/if}
  <form class="feed-follow" onsubmit={follow}>
    <Input
      class="feed-owner-input"
      value={draft}
      onValueChange={(value) => {
        draft = value
        if (error) error = null
      }}
      aria-label={label}
      placeholder={placeholder}
      autocomplete="off"
      spellcheck={false}
    />
    <Button type="submit" class="button primary feed-owner-add">Add</Button>
  </form>
  {#if error}
    <p class="feed-owners-error" role="status">{error}</p>
  {/if}
</div>
