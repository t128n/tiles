<script lang="ts">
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

  function burstDayLabel(item: GithubItem): string {
    const day = item.createdAt.slice(0, 10)
    const today = new Date().toISOString().slice(0, 10)
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
    if (day === today) return "today"
    if (day === yesterday) return "yesterday"
    return day
  }

  function hideAvatar(event: Event) {
    const image = event.currentTarget as HTMLImageElement | null
    if (image) image.hidden = true
  }

  $effect(() => {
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

{#snippet rowItem(item: GithubItem)}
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
        <span class="row-repo">{githubRowMeta(item).repo}</span>
        <span class="row-sep" aria-hidden="true">·</span>
        <span>{githubRowMeta(item).age}</span>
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
          <li class="row">
            <div class="row-text">
              <button
                type="button"
                class="row-title row-burst-toggle"
                aria-expanded={expanded.has(row.key)}
                onclick={() => toggleBurst(row.key)}
              >
                {newest.owner}/{newest.repo} ×{row.items.length}
              </button>
              <p class="row-meta">
                <span class="row-repo">{githubRowMeta(newest).repo}</span>
                <span class="row-sep" aria-hidden="true">·</span>
                <span>{row.items.length} releases {burstDayLabel(newest)}</span>
                <span class="row-sep" aria-hidden="true">·</span>
                <span>{githubRowMeta(newest).age}</span>
              </p>
            </div>
            <img
              class="row-pic"
              src={avatarFor(newest)}
              alt=""
              width="72"
              height="72"
              loading="lazy"
              decoding="async"
              onerror={hideAvatar}
            />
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
    <div bind:this={sentinel} class="stream-sentinel" aria-hidden="true"></div>
    {#if feed.githubExtending}
      <p class="row-wait" role="status">Loading more…</p>
    {/if}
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
  {:else if feed.githubErrors.length === 0}
    <p class="row-wait">
      Nothing recent. Follow an account in Settings → General.
    </p>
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

  .row-burst-toggle {
    background: none;
    border: 0;
    padding: 0;
    font: inherit;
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
