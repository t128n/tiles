<script lang="ts">
  import { RefreshCwIcon } from "@lucide/svelte"
  import { Button } from "@ui-sdk/svelte/button"

  interface Props {
    label: string
    loading: boolean
    onclick: () => void
  }

  let { label, loading, onclick }: Props = $props()
</script>

<Button
  class="icon-button feed-refresh"
  aria-label={label}
  title={label}
  disabled={loading}
  {onclick}
>
  <RefreshCwIcon
    class={loading ? "feed-refresh-spin" : undefined}
    aria-hidden="true"
  />
</Button>
