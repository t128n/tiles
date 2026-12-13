<script lang="ts">
  import { githubVariables } from "../ai"
  import { getSettingsStore } from "../context"
  import type { FeedData } from "../feedData.svelte"
  import { formatStars } from "../feedMeta"
  import type { GithubItem } from "../github"
  import { githubRowMeta } from "../feedRow"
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
  .row-repo {
    overflow: hidden;
    max-width: 24ch;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-stars {
    font-variant-numeric: tabular-nums;
  }

  :global(.row-pic[hidden]) {
    display: none;
  }
</style>
