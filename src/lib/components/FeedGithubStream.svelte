<script lang="ts">
  import { githubVariables } from "../ai"
  import { getSettingsStore } from "../context"
  import type { FeedData } from "../feedData.svelte"
  import { formatStars } from "../feedMeta"
  import { relativeTime, type GithubItem } from "../github"
  import AiLink from "./AiLink.svelte"
  import FeedRefresh from "./FeedRefresh.svelte"

  interface Props {
    feed: FeedData
  }

  let { feed }: Props = $props()

  const settings = getSettingsStore()

  const LIMIT = 12
  const SKELETON_ROWS = [0, 1, 2, 3, 4, 5, 6, 7]

  const items = $derived(feed.githubItems.slice(0, LIMIT))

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

  function hideAvatar(event: Event) {
    const image = event.currentTarget as HTMLImageElement | null
    if (image) image.hidden = true
  }
</script>

<section class="stream" aria-label="GitHub">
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
      {#each items as item (item.id)}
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
              <span class="row-repo">{item.owner}/{item.repo}</span>
              <span class="row-sep" aria-hidden="true">·</span>
              <span>{relativeTime(item.createdAt)}</span>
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
  .stream {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .stream-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 9px;
  }

  .stream-label {
    margin: 0;
    color: var(--muted);
    font-size: 11px;
    font-weight: 400;
    letter-spacing: 0.05em;
    line-height: 14px;
    text-transform: uppercase;
  }

  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 72px;
    column-gap: 14px;
    align-items: start;
    padding: 12px 0 13px;
    border-top: 1px solid var(--border);
  }

  .rows > .row:first-child {
    border-top: 0;
  }

  .row-text {
    min-width: 0;
  }

  .row-title {
    display: -webkit-box;
    overflow: hidden;
    color: var(--text);
    font-size: 17px;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 20px;
    text-decoration: none;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .row-title:hover {
    color: var(--muted);
  }

  .row-title:visited {
    color: var(--read);
  }

  .row-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px;
    margin: 4px 0 0;
    color: var(--muted);
    font-size: 14px;
    line-height: 18px;
  }

  .row-repo {
    overflow: hidden;
    max-width: 24ch;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-sep {
    font-size: 12px;
  }

  .row-stars {
    font-variant-numeric: tabular-nums;
  }

  .row-ai {
    display: inline-flex;
    align-items: baseline;
    gap: 4px;
  }

  /* AiLink keeps its own classes; the stream gives them the row's type. */
  .row-meta :global(.feed-tldr) {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: var(--text);
    text-decoration: none;
  }

  .row-meta :global(.feed-tldr:hover) {
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .row-meta :global(.feed-tldr svg) {
    width: 12px;
    height: 12px;
  }

  .row-pic {
    display: block;
    overflow: hidden;
    width: 72px;
    height: 72px;
    border-radius: 6px;
    background: var(--surface-2);
    object-fit: cover;
  }

  :global(.row-pic[hidden]) {
    display: none;
  }

  .row-wait {
    margin: 8px 0 0;
    color: var(--muted);
    font-size: 14px;
    line-height: 18px;
  }

  .skeleton {
    display: block;
    border-radius: 2px;
    background: var(--surface-2);
  }

  .skeleton-title {
    width: 92%;
    height: 13px;
    margin: 3px 0 8px;
  }

  .skeleton-meta {
    width: 58%;
    height: 10px;
  }
</style>
