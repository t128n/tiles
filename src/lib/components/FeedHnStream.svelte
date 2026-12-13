<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button"
  import { hnVariables } from "../ai"
  import { getSettingsStore } from "../context"
  import type { FeedData } from "../feedData.svelte"
  import { hostnameOf } from "../url"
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

<section class="stream" aria-label="Hacker News">
  <div class="stream-head">
    <h2 class="stream-label">Hacker News</h2>
    <FeedRefresh
      label="Refresh Hacker News"
      loading={feed.hnStatus === "loading"}
      onclick={() => feed.refreshHn()}
    />
  </div>

  {#if stories.length > 0}
    <ul class="rows">
      {#each stories as story (story.id)}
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
              <span class="row-host">{hostnameOf(story.url)}</span>
              <span class="row-sep" aria-hidden="true">·</span>
              <span>{story.points} points</span>
              <span class="row-sep" aria-hidden="true">·</span>
              <a
                class="row-link"
                href={`https://news.ycombinator.com/item?id=${story.id}`}
                target={feed.newTab ? "_blank" : undefined}
                rel={feed.newTab ? "noreferrer" : undefined}
              >
                {story.comments === 0
                  ? "discuss"
                  : `${story.comments} comments`}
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
    <p class="row-wait">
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
        </li>
      {/each}
    </ul>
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

  .row-host {
    overflow: hidden;
    max-width: 20ch;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-sep {
    font-size: 12px;
  }

  .row-ai {
    display: inline-flex;
    align-items: baseline;
    gap: 4px;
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
  }

  .row-pic :global(img),
  .row-pic :global(.site-icon-letter) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .row-wait {
    margin: 8px 0 0;
    color: var(--muted);
    font-size: 14px;
    line-height: 18px;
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
