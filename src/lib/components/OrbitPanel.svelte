<script lang="ts">
  import { RefreshCwIcon } from "@lucide/svelte"
  import { onDestroy } from "svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import { getSettingsStore } from "../context"
  import {
    loadOrbitTasks,
    refreshOrbitTasks,
    type OrbitFeed,
    type OrbitTask,
  } from "../orbit"
  import { readOrbitHost, readTrimmed } from "../settings.svelte"

  const settings = getSettingsStore()

  let feed = $state.raw<OrbitFeed>({ tasks: [], workspaceId: null, error: null })
  let status = $state<"loading" | "ready" | "error">("loading")
  let controller: AbortController | null = null
  let feedKey: string | null = null
  let loadedKey: string | null = null

  const host = $derived(readOrbitHost(settings.value.orbitHost))
  const apiKey = $derived(readTrimmed(settings.value.orbitApiKey))
  const workspaceId = $derived(readTrimmed(settings.value.orbitWorkspaceId))
  const configured = $derived(Boolean(host && apiKey))
  const configKey = $derived(`${host}\0${apiKey}\0${workspaceId}`)

  async function load(force = false) {
    controller?.abort()
    const current = new AbortController()
    controller = current

    if (!configured) {
      feed = { tasks: [], workspaceId: null, error: null }
      feedKey = null
      status = "ready"
      return
    }

    const activeKey = configKey
    status = "loading"
    try {
      const config = { host, apiKey, workspaceId }
      const next = force
        ? await refreshOrbitTasks(config, { signal: current.signal })
        : await loadOrbitTasks(config, { signal: current.signal })
      if (current.signal.aborted) return
      if (
        next.tasks.length === 0 &&
        next.error !== null &&
        feedKey === activeKey
      ) {
        feed = {
          tasks: feed.tasks,
          workspaceId: next.workspaceId,
          error: next.error,
        }
      } else {
        feed = next
        feedKey = activeKey
      }
      status = next.error && next.tasks.length === 0 ? "error" : "ready"
    } catch {
      if (current.signal.aborted) return
      feed = {
        tasks: feedKey === activeKey ? feed.tasks : [],
        workspaceId: feed.workspaceId,
        error: "Couldn’t load Orbit tasks.",
      }
      status = feed.tasks.length > 0 ? "ready" : "error"
    }
  }

  $effect(() => {
    const key = configKey
    if (loadedKey === key) return
    loadedKey = key
    void load()
  })

  onDestroy(() => controller?.abort())

  function formatDue(value: string | null): string | null {
    if (!value) return null
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
  }

  function sub(task: OrbitTask): string {
    const parts = [task.status]
    if (task.priority) parts.push(task.priority)
    const due = formatDue(task.dueAt)
    if (due) parts.push(`due ${due}`)
    return parts.join(" · ")
  }
</script>

<div class="feed-group">
  <div class="group-header">
    <h2 class="group-title">Orbit</h2>
    <span class="group-count">{feed.tasks.length}</span>
    <span class="feed-badge">Beta</span>
    <Button
      class="icon-button feed-refresh"
      aria-label="Refresh Orbit"
      title="Refresh"
      disabled={status === "loading"}
      onclick={() => load(true)}
    >
      <RefreshCwIcon
        class={status === "loading" ? "feed-refresh-spin" : undefined}
        aria-hidden="true"
      />
    </Button>
  </div>

  {#if !configured}
    <p class="feed-empty">
      Set your Orbit hostname and API key in Settings → Experimental.
    </p>
  {:else if feed.tasks.length > 0}
    <div class="feed-list">
      {#each feed.tasks as task (task.id)}
        {#if task.url}
          <a
            class="feed-item"
            href={task.url}
            target={settings.value.openLinksInNewTab ? "_blank" : undefined}
            rel={settings.value.openLinksInNewTab ? "noreferrer" : undefined}
          >
            <span class="feed-item-title">{task.title}</span>
            <span class="feed-item-sub">{sub(task)}</span>
          </a>
        {:else}
          <div class="feed-item">
            <span class="feed-item-title">{task.title}</span>
            <span class="feed-item-sub">{sub(task)}</span>
          </div>
        {/if}
      {/each}
    </div>
  {:else if status === "error"}
    <p class="feed-empty" role="status">
      {feed.error ?? "Couldn’t load Orbit tasks."}
      <Button class="text-button feed-retry" onclick={() => load(true)}>
        Try again
      </Button>
    </p>
  {:else if status === "loading"}
    <p class="feed-empty">Loading tasks…</p>
  {:else}
    <p class="feed-empty">No open tasks.</p>
  {/if}

  {#if configured && feed.tasks.length > 0 && feed.error}
    <p class="feed-empty" role="status">
      {feed.error}
      <Button class="text-button feed-retry" onclick={() => load(true)}>
        Try again
      </Button>
    </p>
  {/if}
</div>
