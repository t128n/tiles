<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button"
  import { hnVariables } from "../ai"
  import { hnRowMeta } from "../feedRow"
  import { getSettingsStore } from "../context"
  import type { FeedData } from "../feedData.svelte"
  import AiLink from "./AiLink.svelte"
  import FeedRefresh from "./FeedRefresh.svelte"
  import SiteIcon from "./SiteIcon.svelte"

  interface Props {
    feed: FeedData
  }

  let { feed }: Props = $props()

  const settings = getSettingsStore()

  const LIMIT = 18
  const SKELETON_ROWS = [0, 1, 2, 3, 4, 5, 6, 7]

  const stories = $derived(feed.stories.slice(0, LIMIT))
</script>

<section class="stream dashboard-stream" aria-label="Hacker News" aria-busy={feed.hnStatus === "loading"}>
  <div class="stream-head">
    <h2 class="stream-label">Hacker News</h2>
    <FeedRefresh
      label="Refresh Hacker News"
      loading={feed.hnStatus === "loading"}
      onclick={() => feed.refreshHn()}
    />
  </div>

  {#if stories.length > 0}
    {#if feed.hnStatus === "error"}
      <p class="row-wait" role="status">
        Couldn’t refresh Hacker News. Showing older stories.
        <Button class="row-retry" onclick={() => feed.refreshHn()}>
          Try again
        </Button>
      </p>
    {/if}
    <ul class="rows">
      {#each stories as story (story.id)}
        {@const meta = hnRowMeta(story)}
        <li class="row">
          <div class="row-text">
            <a
              class="row-title"
              href={story.url}
              target={feed.newTab ? "_blank" : undefined}
              rel={feed.newTab ? "noreferrer" : undefined}
            >
              {story.title}
            </a>
            <p class="row-meta">
              <span class="row-host">{meta.host}</span>
              <span class="row-sep" aria-hidden="true">·</span>
              <span>{meta.points}</span>
              <span class="row-sep" aria-hidden="true">·</span>
              <a
                class="row-link"
                href={`https://news.ycombinator.com/item?id=${story.id}`}
                target={feed.newTab ? "_blank" : undefined}
                rel={feed.newTab ? "noreferrer" : undefined}
              >
                {meta.comments}
              </a>
              <span class="row-ai">
                <span class="row-sep" aria-hidden="true">·</span>
                <AiLink
                  template={settings.value.aiPrompts.hn}
                  variables={hnVariables(story)}
                />
              </span>
            </p>
          </div>
          <span class="row-pic">
            <SiteIcon url={story.url} title={story.title} size={72} />
          </span>
        </li>
      {/each}
    </ul>
  {:else if feed.hnStatus === "error"}
    <p class="row-wait" role="status">
      Couldn’t load Hacker News.
      <Button class="row-retry" onclick={() => feed.refreshHn()}>
        Try again
      </Button>
    </p>
  {:else}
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
  {/if}
</section>

<style>
  .row-host {
    overflow: hidden;
    max-width: 20ch;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-link {
    color: inherit;
    text-decoration: none;
  }

  .row-link:hover {
    color: var(--text);
    text-decoration: underline;
    text-underline-offset: 2px;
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

  :global(.row-retry:focus-visible) {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
</style>
