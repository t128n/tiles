<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button"
  import { githubVariables } from "../ai"
  import { getSettingsStore } from "../context"
  import type { FeedData } from "../feedData.svelte"
  import { formatStars } from "../feedMeta"
  import { relativeTime } from "../github"
  import AiLink from "./AiLink.svelte"
  import FeedOwnerEditor from "./FeedOwnerEditor.svelte"
  import FeedRefresh from "./FeedRefresh.svelte"

  interface Props {
    feed: FeedData
  }

  let { feed }: Props = $props()

  const settings = getSettingsStore()

  function templateFor(item: FeedData["githubItems"][number]): string {
    return item.kind === "release"
      ? settings.value.aiPrompts.release
      : settings.value.aiPrompts.repo
  }

</script>

<section class="feed-stream" aria-labelledby="activity-github">
  <header class="feed-stream-head">
    <span class="feed-mark feed-mark-gh" aria-hidden="true">GH</span>
    <h3 id="activity-github">GitHub</h3>
    <span class="feed-count">{feed.githubItems.length}</span>
    <FeedRefresh
      label="Refresh GitHub"
      loading={feed.githubStatus === "loading"}
      onclick={() => feed.refreshGithub()}
    />
  </header>

  <div class="feed-accounts">
    <div class="feed-accounts-head">
      <span class="feed-accounts-label">Following</span>
      <span class="feed-accounts-count">{feed.owners.length}</span>
    </div>
    <FeedOwnerEditor
      {feed}
      label="GitHub account to follow"
      placeholder="Add owner…"
    />
  </div>

  {#if feed.owners.length === 0}
    <p class="feed-empty">No GitHub accounts yet. Add one above.</p>
  {:else if feed.githubItems.length > 0}
    <ol class="feed-rows">
      {#each feed.githubItems as item (item.id)}
        <li class="feed-row feed-gh-row">
          <div class="feed-body">
            <a
              class="feed-gh-link"
              href={item.url}
              target={feed.newTab ? "_blank" : undefined}
              rel={feed.newTab ? "noreferrer" : undefined}
            >
              <span class="feed-gh-title">
                <span class="feed-repo">{item.owner}/{item.repo}</span>
                <span class="feed-kind">
                  {item.kind === "release" ? "Release" : "New repo"}
                </span>
              </span>
              {#if item.title !== item.repo}
                <span class="feed-release">{item.title}</span>
              {/if}
              {#if feed.descriptionFor(item)}
                <span class="feed-description">{feed.descriptionFor(item)}</span>
              {/if}
            </a>
            <p class="feed-meta">
              <span>{relativeTime(item.createdAt)}</span>
              {#if feed.starsFor(item) > 0}
                <span class="feed-sep" aria-hidden="true">·</span>
                <span
                  class="feed-stars"
                  aria-label={`${feed.starsFor(item)} stars`}
                >
                  ★ {formatStars(feed.starsFor(item))}
                </span>
              {/if}
              <span class="feed-sep" aria-hidden="true">·</span>
              <AiLink
                template={templateFor(item)}
                variables={githubVariables(item)}
              />
            </p>
          </div>
        </li>
      {/each}
    </ol>
  {:else if feed.githubStatus === "error"}
    <p class="feed-empty">Couldn’t load GitHub.</p>
  {:else if feed.githubStatus === "loading"}
    <p class="feed-empty">Loading activity…</p>
  {:else if feed.githubErrors.length === 0}
    <p class="feed-empty">Nothing recent. Follow an account above.</p>
  {/if}

  {#if feed.githubErrors.length > 0}
    <p class="feed-empty" role="status">{feed.githubErrors.join(" ")}</p>
  {/if}
</section>
