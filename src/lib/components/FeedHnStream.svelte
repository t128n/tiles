<script lang="ts">
  import { SparklesIcon } from "@lucide/svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import type { FeedData } from "../feedData.svelte"
  import { tldrHref } from "../feedMeta"
  import { hostnameOf } from "../url"
  import FeedRefresh from "./FeedRefresh.svelte"

  interface Props {
    feed: FeedData
  }

  let { feed }: Props = $props()
</script>

<section class="feed-stream" aria-labelledby="activity-hn">
  <header class="feed-stream-head">
    <span class="feed-mark feed-mark-hn" aria-hidden="true">HN</span>
    <h3 id="activity-hn">Hacker News</h3>
    <span class="feed-count">{feed.stories.length}</span>
    <FeedRefresh
      label="Refresh Hacker News"
      loading={feed.hnStatus === "loading"}
      onclick={() => feed.refreshHn()}
    />
  </header>

  {#if feed.stories.length > 0}
    <ol class="feed-rows">
      {#each feed.stories as story, index (story.id)}
        <li class="feed-row">
          <span class="feed-rank" aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <div class="feed-body">
            <a
              class="feed-title"
              href={story.url}
              target={feed.newTab ? "_blank" : undefined}
              rel={feed.newTab ? "noreferrer" : undefined}
            >
              {story.title}
            </a>
            <p class="feed-meta">
              <span class="feed-domain">{hostnameOf(story.url)}</span>
              <span class="feed-sep" aria-hidden="true">·</span>
              <span class="feed-points">{story.points} points</span>
              <span class="feed-sep" aria-hidden="true">·</span>
              <a
                class="feed-meta-link"
                href={`https://news.ycombinator.com/item?id=${story.id}`}
                target={feed.newTab ? "_blank" : undefined}
                rel={feed.newTab ? "noreferrer" : undefined}
              >
                {story.comments === 0 ? "discuss" : `${story.comments} comments`}
              </a>
              <span class="feed-sep" aria-hidden="true">·</span>
              <a
                class="feed-meta-link feed-tldr"
                href={tldrHref(
                  story.url,
                  `https://news.ycombinator.com/item?id=${story.id}`,
                )}
                target="_blank"
                rel="noreferrer"
              >
                <SparklesIcon aria-hidden="true" />
                TL;DR
              </a>
            </p>
          </div>
        </li>
      {/each}
    </ol>
  {:else if feed.hnStatus === "error"}
    <p class="feed-empty">
      Couldn’t load Hacker News.
      <Button class="text-button feed-retry" onclick={() => feed.refreshHn()}>
        Try again
      </Button>
    </p>
  {:else}
    <p class="feed-empty">Loading stories…</p>
  {/if}
</section>
