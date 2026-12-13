<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button"

  import { githubVariables } from "../ai"
  import { getSettingsStore } from "../context"
  import type { FeedData } from "../feedData.svelte"
  import { formatStars } from "../feedMeta"
  import type { GithubItem } from "../github"
  import { groupGithubItems, githubRowMeta } from "../feedRow"
  import AiLink from "./AiLink.svelte"
  import FeedRefresh from "./FeedRefresh.svelte"

  interface Props {
    feed: FeedData
  }

  let { feed }: Props = $props()

  const settings = getSettingsStore()

  const SKELETON_ROWS = [0, 1, 2, 3, 4, 5, 6, 7]

  const items = $derived(groupGithubItems(feed.githubItems))

  let expanded = $state(new Set<string>())
  let sentinel = $state<HTMLDivElement | null>(null)

  function toggleBurst(key: string) {
    const next = new Set(expanded)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    expanded = next
  }

  function templateFor(item: GithubItem): string {
    return item.kind === "release"
      ? settings.value.aiPrompts.release
      : settings.value.aiPrompts.repo
  }

  /** A repository's link and title are its name; show the full `owner/repo`. */
  function titleOf(item: GithubItem): string {
    return item.kind === "repository" && item.title === item.repo
      ? `${item.owner}/${item.repo}`
      : item.title
  }

  function avatarFor(item: GithubItem): string {
    return `https://github.com/${item.owner}.png?size=144`
  }

  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)

  function burstDayLabel(item: GithubItem): string {
    const day = item.createdAt.slice(0, 10)
    if (day === today) return "today"
    if (day === yesterday) return "yesterday"
    return day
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
        <span class="row-repo">{meta.repo}</span>
        <span class="row-sep" aria-hidden="true">·</span>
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
  <div class="stream-head">
    <h2 class="stream-label">GitHub</h2>
    <FeedRefresh
      label="Refresh GitHub"
      loading={feed.githubStatus === "loading"}
      onclick={() => feed.refreshGithub()}
    />
  </div>

  {#if feed.owners.length === 0}
    <p class="row-wait">
      No GitHub accounts yet. Add one in Settings → General.
    </p>
  {:else if items.length > 0}
    <ul class="rows">
      {#each items as row (row.kind === "burst" ? row.key : row.item.id)}
        {#if row.kind === "burst"}
          {@const newest = row.items[0]}
          {@const meta = githubRowMeta(newest)}
          <li class="row">
            <div class="row-text">
              <Button
                class="row-title row-burst-toggle"
                aria-expanded={expanded.has(row.key)}
                onclick={() => toggleBurst(row.key)}
              >
                {newest.owner}/{newest.repo}
              </Button>
              <p class="row-meta">
                <span class="row-repo">{meta.repo}</span>
                <span class="row-sep" aria-hidden="true">·</span>
                <span>{row.items.length} releases {burstDayLabel(newest)}</span>
                <span class="row-sep" aria-hidden="true">·</span>
                <span>{meta.age}</span>
              </p>
            </div>
            {@render rowPic(newest)}
          </li>
          {#if expanded.has(row.key)}
            {#each row.items as item (item.id)}
              {@render rowItem(item)}
            {/each}
          {/if}
        {:else}
          {@render rowItem(row.item)}
        {/if}
      {/each}
    </ul>
  {:else if feed.githubStatus === "error"}
    <p class="row-wait">Couldn’t load GitHub.</p>
  {:else if feed.githubStatus === "loading"}
    <ul class="rows" aria-hidden="true">
      {#each SKELETON_ROWS as row (row)}
        <li class="row row-skeleton">
          <div class="row-text">
            <span class="skeleton skeleton-title"></span>
            <span class="skeleton skeleton-meta"></span>
          </div>
        </li>
      {/each}
    </ul>
  {:else if feed.githubErrors.length === 0 && !feed.githubHasMore}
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

  {#if feed.githubErrors.length > 0}
    <p class="row-wait" role="status">{feed.githubErrors.join(" ")}</p>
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

  /* The toggle is rendered by ui-sdk, so these rules are global; the
     headline size and weight come from .row-title in app.css. */
  :global(.row-burst-toggle) {
    background: none;
    border: 0;
    padding: 0;
    text-align: left;
    cursor: pointer;
  }

  .stream-sentinel {
    height: 1px;
  }

  :global(.row-pic[hidden]) {
    display: none;
  }
</style>
