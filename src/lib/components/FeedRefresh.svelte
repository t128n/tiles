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
  class="stream-refresh"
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

<style>
  /* The button and its glyph are rendered by ui-sdk and lucide, so these
     rules are global to this one class name. */
  :global(.stream-refresh) {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-s);
    background: none;
    color: var(--text);
    cursor: pointer;
  }

  :global(.stream-refresh svg) {
    width: 13px;
    height: 13px;
    opacity: 0.5;
  }

  :global(.stream-refresh:hover svg),
  :global(.stream-refresh:focus-visible svg),
  :global(.stream-refresh:disabled svg) {
    opacity: 1;
  }

  :global(.stream-refresh:focus-visible) {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  :global(.stream-refresh:disabled) {
    cursor: default;
  }

  :global(.feed-refresh-spin) {
    animation: stream-spin 0.9s linear infinite;
  }

  @keyframes stream-spin {
    to {
      transform: rotate(360deg);
    }
  }

  /* Coarse pointers get a 44px hit area; the glyph and the quiet fine-pointer
     20px box above are unchanged. Coordinated with the tile-tool targets in
     #50: this is the one sizing rule for the stream refresh buttons. */
  @media (pointer: coarse) {
    :global(.stream-refresh) {
      min-width: 44px;
      min-height: 44px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :global(.feed-refresh-spin) {
      animation: none;
    }
  }
</style>
