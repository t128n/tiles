<script lang="ts">
  import { RefreshCwIcon } from "@lucide/svelte"
  import { onMount } from "svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import { getSettingsStore } from "../context"
  import { mergeFeed } from "../feed"
  import {
    latestPerRepo,
    loadFeed,
    refreshFeed,
    relativeTime,
    type GithubFeed,
    type GithubItem,
  } from "../github"
  import { fetchFrontPage, type HnStory } from "../hn"

  const settings = getSettingsStore()

  let github = $state.raw<GithubFeed>({ items: [], errors: [] })
  let stories = $state.raw<HnStory[]>([])
  let githubStatus = $state<"loading" | "ready" | "error">("loading")
  let hnStatus = $state<"loading" | "ready" | "error">("loading")
  let githubController: AbortController | null = null
  let hnController: AbortController | null = null
  let githubKey: string | null = null

  const owners = $derived(settings.value.githubOwners)
  const ownerKey = $derived(owners.join(","))
  const entries = $derived(mergeFeed(latestPerRepo(github.items), stories))
  const loading = $derived(
    githubStatus === "loading" || hnStatus === "loading",
  )
  let loadedKey: string | null = null

  async function loadGithub(force = false) {
    githubController?.abort()
    const current = new AbortController()
    githubController = current

    if (owners.length === 0) {
      github = { items: [], errors: [] }
      githubStatus = "ready"
      return
    }

    githubStatus = "loading"
    try {
      const next = force
        ? await refreshFeed(owners, { signal: current.signal })
        : await loadFeed(owners, { signal: current.signal })
      if (current.signal.aborted) return
      if (
        next.items.length === 0 &&
        next.errors.length > 0 &&
        githubKey === ownerKey
      ) {
        github = { items: github.items, errors: next.errors }
      } else {
        github = next
        githubKey = ownerKey
      }
      githubStatus = "ready"
    } catch {
      if (current.signal.aborted) return
      githubStatus = "error"
    }
  }

  async function loadHn() {
    hnController?.abort()
    const current = new AbortController()
    hnController = current
    hnStatus = "loading"
    try {
      const next = await fetchFrontPage({ signal: current.signal })
      if (current.signal.aborted) return
      stories = next
      hnStatus = "ready"
    } catch {
      if (current.signal.aborted) return
      hnStatus = "error"
    }
  }

  function refresh() {
    void loadGithub(true)
    void loadHn()
  }

  $effect(() => {
    const key = ownerKey
    if (loadedKey === key) return
    loadedKey = key
    void loadGithub()
  })

  onMount(() => {
    void loadHn()
    return () => {
      githubController?.abort()
      hnController?.abort()
    }
  })

  function problemCopy(): string {
    const messages = new Set(github.errors.map((error) => error.message))
    return [...messages].join(" ")
  }

  function sub(item: GithubItem): string {
    const age = relativeTime(item.createdAt)
    const label = item.kind === "release" ? item.title : "new repository"
    return age ? `${label} · ${age}` : label
  }

  function storyAge(story: HnStory): string {
    return story.createdAt
      ? relativeTime(new Date(story.createdAt).toISOString())
      : ""
  }
</script>

<div class="feed-group">
  <div class="group-header">
    <h2 class="group-title">Activity feed</h2>
    <span class="group-count">{entries.length}</span>
    <span class="feed-badge">Beta</span>
    <Button
      class="icon-button feed-refresh"
      aria-label="Refresh activity feed"
      title="Refresh"
      disabled={loading}
      onclick={refresh}
    >
      <RefreshCwIcon
        class={loading ? "feed-refresh-spin" : undefined}
        aria-hidden="true"
      />
    </Button>
  </div>

  {#if entries.length > 0}
    <div class="feed-list">
      {#each entries as entry (entry.id)}
        {#if entry.source === "github"}
          <a
            class="feed-item"
            href={entry.item.url}
            target={settings.value.openLinksInNewTab ? "_blank" : undefined}
            rel={settings.value.openLinksInNewTab ? "noreferrer" : undefined}
          >
            <span class="feed-item-head">
              <span class="feed-source">GitHub</span>
              <span class="feed-item-title feed-item-repo"
                >{entry.item.owner}/{entry.item.repo}</span
              >
            </span>
            <span class="feed-item-sub">{sub(entry.item)}</span>
          </a>
        {:else}
          <div class="feed-item">
            <span class="feed-item-head">
              <span class="feed-source">HN</span>
              <a
                class="feed-item-title feed-title-link"
                href={entry.story.url}
                target={settings.value.openLinksInNewTab
                  ? "_blank"
                  : undefined}
                rel={settings.value.openLinksInNewTab ? "noreferrer" : undefined}
              >
                {entry.story.title}
              </a>
            </span>
            <span class="feed-item-meta">
              {entry.story.points}
              {entry.story.points === 1 ? "point" : "points"}
              ·
              <a
                class="feed-comments"
                href={`https://news.ycombinator.com/item?id=${entry.story.id}`}
                target={settings.value.openLinksInNewTab
                  ? "_blank"
                  : undefined}
                rel={settings.value.openLinksInNewTab ? "noreferrer" : undefined}
              >
                {entry.story.comments === 0
                  ? "discuss"
                  : `${entry.story.comments} comments`}
              </a>
              {#if entry.story.author}
                · {entry.story.author}
              {/if}
              {#if storyAge(entry.story)}
                · {storyAge(entry.story)}
              {/if}
            </span>
          </div>
        {/if}
      {/each}
    </div>
  {:else if githubStatus === "error" && hnStatus === "error"}
    <p class="feed-empty">
      Couldn't load the feed.
      <Button class="text-button feed-retry" onclick={refresh}>
        Try again
      </Button>
    </p>
  {:else if loading}
    <p class="feed-empty">Loading activity…</p>
  {:else if githubStatus === "error" || hnStatus === "error"}
    <p class="feed-empty">
      {githubStatus === "error" ? "Couldn't load GitHub." : "Couldn't load Hacker News."}
      <Button class="text-button feed-retry" onclick={refresh}>
        Try again
      </Button>
    </p>
  {:else}
    <p class="feed-empty">Nothing recent.</p>
  {/if}

  {#if owners.length === 0}
    <p class="feed-empty">
      Add GitHub owners in Settings → Advanced → Experimental.
    </p>
  {:else if github.errors.length > 0}
    <p class="feed-empty" role="status">{problemCopy()}</p>
  {/if}
</div>
