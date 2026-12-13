<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button"
  import { githubVariables } from "../ai"
  import { getSettingsStore } from "../context"
  import type { FeedData } from "../feedData.svelte"
  import { formatStars, summarizeGithubErrors } from "../feedMeta"
  import type { GithubItem } from "../github"
  import { collapseSameDayReleases, githubRowMeta } from "../feedRow"
  import AiLink from "./AiLink.svelte"
  import FeedRefresh from "./FeedRefresh.svelte"

  interface Props {
    feed: FeedData
  }

  let { feed }: Props = $props()

  const settings = getSettingsStore()

  const SKELETON_ROWS = [0, 1, 2, 3, 4, 5, 6, 7]

  const items = $derived(collapseSameDayReleases(feed.githubItems))

  // A failed refresh is announced once at the column head, above any stale
  // rows, instead of one generic sentence per owner buried at the end.
  const errorText = $derived(
    summarizeGithubErrors(feed.githubErrors) ||
      (feed.githubStatus === "error" ? "Couldn’t load GitHub." : ""),
  )

  let sentinel = $state<HTMLDivElement | null>(null)

  function templateFor(item: GithubItem): string {
    return item.kind === "release"
      ? settings.value.aiPrompts.release
      : settings.value.aiPrompts.repo
  }

  /** The repository is the headline; the release name sits in the meta line. */
  function titleOf(item: GithubItem): string {
    return `${item.owner}/${item.repo}`
  }

  function avatarFor(item: GithubItem): string {
    return `https://github.com/${item.owner}.png?size=144`
  }

  function hideAvatar(event: Event) {
    const image = event.currentTarget as HTMLImageElement | null
    if (image) image.hidden = true
  }

  // Re-armed whenever the item count changes: a fresh observer reports the
  // sentinel's current intersection immediately, so extension keeps chaining
  // while the sentinel stays near the viewport instead of stalling after a
  // tranche that added only a few rows.
  $effect(() => {
    void feed.githubItems.length
    void feed.githubExtending
    const target = sentinel
    if (!target || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void feed.loadMoreGithub()
        }
      },
      { rootMargin: "400px" },
    )
    observer.observe(target)
    return () => observer.disconnect()
  })
</script>

{#snippet rowPic(item: GithubItem)}
  <img
    class="row-pic"
    src={avatarFor(item)}
    alt=""
    width="72"
    height="72"
    loading="lazy"
    decoding="async"
    onerror={hideAvatar}
  />
{/snippet}

{#snippet rowItem(item: GithubItem)}
  {@const meta = githubRowMeta(item)}
  <li class="row">
    <div class="row-text">
      <a
        class="row-title"
        href={item.url}
        target={feed.newTab ? "_blank" : undefined}
        rel={feed.newTab ? "noreferrer" : undefined}
      >
        {titleOf(item)}
      </a>
      <p class="row-meta">
        {#if meta.label}
          <span class="row-repo">{meta.label}</span>
          <span class="row-sep" aria-hidden="true">·</span>
        {/if}
        <span>{meta.age}</span>
        {#if feed.starsFor(item) > 0}
          <span class="row-sep" aria-hidden="true">·</span>
          <span
            class="row-stars"
            aria-label={`${feed.starsFor(item)} stars`}
          >
            ★ {formatStars(feed.starsFor(item))}
          </span>
        {/if}
        <span class="row-ai">
          <span class="row-sep" aria-hidden="true">·</span>
          <AiLink
            template={templateFor(item)}
            variables={githubVariables(item)}
          />
        </span>
      </p>
    </div>
    {@render rowPic(item)}
  </li>
{/snippet}

<section class="stream dashboard-stream" aria-label="GitHub" aria-busy={feed.githubStatus === "loading"}>
  {#if items.length > 0}
    <a class="skip-link" href="#github-results-end">Skip GitHub results</a>
  {/if}
  <div class="stream-head">
    <h2 class="stream-label">GitHub</h2>
    <FeedRefresh
      label="Refresh GitHub"
      loading={feed.githubStatus === "loading"}
      onclick={() => feed.refreshGithub()}
    />
  </div>

  {#if errorText}
    <p class="row-wait" role="status">
      {errorText}
      <Button
        class="row-retry"
        disabled={feed.githubStatus === "loading"}
        onclick={() => feed.refreshGithub()}
      >
        Try again
      </Button>
    </p>
  {/if}

  {#if feed.owners.length === 0}
    <p class="row-wait">
      No GitHub accounts yet. Add one in Settings → General.
    </p>
  {:else if items.length > 0}
    <ul class="rows">
      {#each items as item (item.id)}
        {@render rowItem(item)}
      {/each}
    </ul>
  {:else if feed.githubStatus === "loading"}
    <ul class="rows" aria-hidden="true">
      {#each SKELETON_ROWS as row (row)}
        <li class="row row-skeleton">
          <div class="row-text">
            <span class="skeleton skeleton-title"></span>
            <span class="skeleton skeleton-meta"></span>
          </div>
          <span class="row-pic skeleton"></span>
        </li>
      {/each}
    </ul>
  {:else if feed.githubStatus === "ready" && feed.githubErrors.length === 0 && !feed.githubHasMore}
    <p class="row-wait">
      Nothing recent. Follow an account in Settings → General.
    </p>
  {/if}

  {#if feed.githubExtending}
    <p class="row-wait" role="status">Loading more…</p>
  {/if}

  {#if feed.githubHasMore}
    <div bind:this={sentinel} class="stream-sentinel" aria-hidden="true"></div>
  {/if}

  {#if items.length > 0}
    <div id="github-results-end" class="stream-end" tabindex="-1"></div>
  {/if}
</section>

<style>
  .row-repo {
    overflow: hidden;
    max-width: 24ch;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-stars {
    font-variant-numeric: tabular-nums;
  }

  .stream-sentinel {
    height: 1px;
  }

  .stream-end {
    height: 1px;
  }

  .stream-end:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  /* ui-sdk renders the button, so this one class is global. */
  :global(.row-retry) {
    display: inline;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    font: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }

  :global(.row-retry:disabled) {
    cursor: default;
  }

  :global(.row-retry:focus-visible) {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  :global(.row-pic[hidden]) {
    display: none;
  }
</style>
