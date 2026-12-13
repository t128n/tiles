<script lang="ts">
  import {
    CheckIcon,
    DatabaseIcon,
    InfoIcon,
    PaletteIcon,
    SearchIcon,
    SlidersHorizontalIcon,
    SparklesIcon,
    XIcon,
  } from "@lucide/svelte"
  import { useShortcut } from "@ui-sdk/svelte/shortcuts"
  import { Button } from "@ui-sdk/svelte/button"
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
    type DialogController,
  } from "@ui-sdk/svelte/dialog"
  import {
    Field,
    FieldDescription,
    FieldError,
    FieldLabel,
  } from "@ui-sdk/svelte/field"
  import { Input } from "@ui-sdk/svelte/input"
  import { Textarea } from "@ui-sdk/svelte/textarea"
  import {
    Select,
    SelectContent,
    SelectItem,
    SelectItemIndicator,
    SelectTrigger,
    SelectValue,
  } from "@ui-sdk/svelte/select"
  import { parseMarkdownBoard } from "../markdown"
  import { boardSummary, exportBoard } from "../backup"
  import {
    getBoardStore,
    getSettingsStore,
    type SettingsRequest,
  } from "../context"
  import type { Board } from "../types"
  import { SEARCH_ENGINES, type SearchEngine } from "../url"
  import type { Theme } from "../settings.svelte"
  import {
    GITHUB_OWNER_LIMIT,
    addGithubOwners,
  } from "../settings.svelte"
  import {
    AI_PROVIDERS,
    DEFAULT_AI_PROMPTS,
    PROMPT_VARIABLES,
    aiProvider,
    validCustomUrl,
    type AiPrompts,
  } from "../ai"
  import type { PwaStore } from "../pwa.svelte"
  import type { UpdatesStore } from "../updates.svelte"
  import { formatBuiltAt } from "../version"
  import { markUpdateRequested, type UpdateResult } from "../update"
  import type { SettingsSectionId } from "../deeplink"

  interface Props {
    controller: DialogController
    pwa: PwaStore
    updates: UpdatesStore
    request?: SettingsRequest | null
    updated?: UpdateResult | null
    onOpenChange?: (open: boolean, section: string) => void
    onSectionChange?: (section: string) => void
  }

  let {
    controller,
    pwa,
    updates,
    request = null,
    updated = null,
    onOpenChange,
    onSectionChange,
  }: Props = $props()

  const settings = getSettingsStore()
  const store = getBoardStore()

  let showUpdated = $state(false)
  let search = $state("")
  let active = $state("general")
  let isOpen = $state(false)
  let pane: HTMLDivElement | undefined = $state()
  let checkedThisOpen = false

  let fileInput: HTMLInputElement | null = $state(null)
  let importPreview = $state<{ board: Board; name: string } | null>(null)
  let importError = $state("")

  let ownerInput = $state("")
  let ownerError = $state<string | null>(null)

  const owners = $derived(settings.value.githubOwners)
  const provider = $derived(aiProvider(settings.value.aiProvider))
  const customUrlError = $derived(
    settings.value.aiProvider === "custom" && settings.value.aiCustomUrl
      ? validCustomUrl(settings.value.aiCustomUrl)
      : null,
  )

  const promptRows: { key: keyof AiPrompts; label: string }[] = [
    { key: "hn", label: "Hacker News" },
    { key: "repo", label: "New repository" },
    { key: "release", label: "Release" },
  ]

  function updatePrompt(key: keyof AiPrompts, value: string) {
    settings.update({
      aiPrompts: { ...settings.value.aiPrompts, [key]: value },
    })
  }

  function resetPrompts() {
    settings.update({ aiPrompts: { ...DEFAULT_AI_PROMPTS } })
  }

  function commitAddOwners() {
    const result = addGithubOwners(owners, ownerInput)
    if (result.added.length > 0) {
      settings.update({ githubOwners: result.owners })
    }
    ownerError = result.error
    if (!result.error || result.added.length > 0) {
      ownerInput = ""
    }
  }

  function removeOwner(owner: string) {
    settings.update({
      githubOwners: owners.filter((item) => item !== owner),
    })
    ownerError = null
  }

  $effect(() => {
    if (request?.section) active = request.section
  })

  function chooseSection(section: SettingsSectionId) {
    active = section
    if (controller.isOpen()) onSectionChange?.(section)
  }

  $effect(() => {
    if (updated) showUpdated = true
  })

  async function updateNow() {
    if (updates.updating) return
    markUpdateRequested()
    await updates.update()
  }

  function chooseImportFile() {
    importError = ""
    fileInput?.click()
  }

  async function importFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ""
    if (!file) return
    importPreview = null
    importError = ""
    let raw: string
    try {
      raw = await file.text()
    } catch {
      importError = "Couldn't read that file."
      return
    }
    const parsed = parseMarkdownBoard(raw)
    if (!parsed.ok) {
      importError = parsed.error
      return
    }
    importPreview = { board: parsed.board, name: file.name }
  }

  function cancelImport() {
    importPreview = null
    importError = ""
  }

  function replaceBoard() {
    if (!importPreview) return
    if (!store.replaceBoard(importPreview.board)) {
      importError = "Couldn't write the board."
      return
    }
    importPreview = null
    controller.close()
  }

  const query = $derived(search.trim().toLowerCase())

  const sections: { id: SettingsSectionId; label: string; terms: string[] }[] = [
    {
      id: "general",
      label: "General",
      terms: [
        "general",
        "search engine",
        "google",
        "duckduckgo",
        "brave",
        "links",
        "new tab",
        "github",
        "owners",
        "users",
        "organisations",
      ],
    },
    {
      id: "appearance",
      label: "Appearance",
      terms: ["appearance", "theme", "light", "dark", "system"],
    },
    {
      id: "ai",
      label: "AI",
      terms: [
        "ai",
        "tldr",
        "summary",
        "prompt",
        "provider",
        "duck.ai",
        "chatgpt",
        "claude",
        "gemini",
        "mistral",
        "perplexity",
        "grok",
        "copilot",
        "deep link",
        "knap",
        "template",
        "variables",
      ],
    },
    {
      id: "data",
      label: "Data",
      terms: ["data", "export", "import", "backup", "restore", "markdown", "md"],
    },
    {
      id: "about",
      label: "About",
      terms: [
        "about",
        "version",
        "update",
        "offline",
        "cache",
        "service worker",
      ],
    },
  ]

  const visibleSections = $derived(
    sections.filter(
      (section) =>
        !query || section.terms.some((term) => term.includes(query)),
    ),
  )

  const current = $derived(
    visibleSections.find((section) => section.id === active) ??
      visibleSections[0] ??
      null,
  )

  $effect(() => {
    const section = current?.id
    if (!section || !pane) return
    pane.scrollTop = 0
  })

  $effect(() => {
    if (isOpen && current?.id === "about" && !checkedThisOpen) {
      checkedThisOpen = true
      void updates.check({ force: request?.forceCheck === true })
    }
  })

  function sectionVisible(id: string): boolean {
    return visibleSections.some((section) => section.id === id)
  }

  function show(...terms: string[]): boolean {
    return !query || terms.some((term) => term.includes(query))
  }

  const builtAtLabel = $derived(formatBuiltAt(updates.local.builtAt))
  const remoteBuiltAt = $derived(formatBuiltAt(updates.remote?.builtAt))

  const updateStatusText = $derived.by(() => {
    if (!pwa.isProduction) {
      return "Development build; the service worker is not active."
    }
    if (updates.state === "checking") return "Checking for updates…"
    if (updates.available) {
      return updates.remote ? "Update available." : "A new version is ready."
    }
    if (updates.state === "error") {
      return `Couldn't check for updates: ${updates.error ?? "unknown error"}`
    }
    if (updates.state === "current") return "Up to date."
    return "Not checked yet."
  })

  const updateActionLabel = $derived.by(() => {
    if (updates.updating) return "Updating…"
    if (updates.state === "checking") return "Checking…"
    if (updates.available) return "Update now"
    if (updates.state === "error") return "Try again"
    return "Check for updates"
  })

  const updateActionDisabled = $derived(
    updates.updating || updates.state === "checking",
  )

  function runUpdateAction() {
    if (updates.available) void updateNow()
    else void checkUpdates()
  }

  async function checkUpdates() {
    await updates.check({ force: true })
  }

  const engineItems = SEARCH_ENGINES.map((engine) => ({
    value: engine.value,
    label: engine.label,
  }))

  const themes = [
    { value: "system", label: "System" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
  ]

  const linkTargets = [
    { value: "same", label: "Same tab" },
    { value: "new", label: "New tab" },
  ]

  useShortcut(
    "mod+,",
    () => (controller.isOpen() ? controller.close() : controller.open()),
    { description: "Settings" },
  )
</script>

<Dialog
  {controller}
  onOpenChange={(open) => {
    isOpen = open
    onOpenChange?.(open, active)
    if (!open) {
      checkedThisOpen = false
      showUpdated = false
      importPreview = null
      importError = ""
      ownerInput = ""
      ownerError = null
      search = ""
      if (fileInput) fileInput.value = ""
    }
  }}
>
  <DialogBackdrop />
  <DialogContent
    class="dialog panel-dialog"
    initialFocus="#settings-search"
  >
    <div class="panel-shell">
      <aside class="panel-nav">
        <DialogTitle class="panel-nav-title">Settings</DialogTitle>

        <div class="settings-search">
          <SearchIcon aria-hidden="true" />
          <Input
            id="settings-search"
            value={search}
            onValueChange={(value) => (search = value)}
            type="text"
            autocomplete="off"
            spellcheck={false}
            aria-label="Search settings"
            placeholder="Search settings…"
          />
        </div>

        <nav class="panel-nav-list" aria-label="Settings sections">
          {#if sectionVisible("general") || sectionVisible("appearance") || sectionVisible("ai") || sectionVisible("data")}
            <p class="panel-nav-group">Options</p>
          {/if}
          {#if sectionVisible("general")}
            <Button
              class="panel-nav-item"
              aria-current={current?.id === "general" ? "page" : undefined}
              onclick={() => chooseSection("general")}
            >
              <SlidersHorizontalIcon aria-hidden="true" />
              General
            </Button>
          {/if}
          {#if sectionVisible("appearance")}
            <Button
              class="panel-nav-item"
              aria-current={current?.id === "appearance" ? "page" : undefined}
              onclick={() => chooseSection("appearance")}
            >
              <PaletteIcon aria-hidden="true" />
              Appearance
            </Button>
          {/if}
          {#if sectionVisible("ai")}
            <Button
              class="panel-nav-item"
              aria-current={current?.id === "ai" ? "page" : undefined}
              onclick={() => chooseSection("ai")}
            >
              <SparklesIcon aria-hidden="true" />
              AI
            </Button>
          {/if}
          {#if sectionVisible("data")}
            <Button
              class="panel-nav-item"
              aria-current={current?.id === "data" ? "page" : undefined}
              onclick={() => chooseSection("data")}
            >
              <DatabaseIcon aria-hidden="true" />
              Data
            </Button>
          {/if}

          {#if sectionVisible("about")}
            <p class="panel-nav-group">System</p>
            <Button
              class="panel-nav-item"
              aria-current={current?.id === "about" ? "page" : undefined}
              onclick={() => chooseSection("about")}
            >
              <InfoIcon aria-hidden="true" />
              About
            </Button>
          {/if}
        </nav>
      </aside>

      <section class="panel-pane" aria-label={current?.label ?? "Settings"}>
        <header class="panel-pane-header">
          <h2 class="panel-pane-title">{current?.label ?? "Settings"}</h2>
          <DialogClose class="icon-button panel-close" aria-label="Close settings">
            <XIcon aria-hidden="true" />
          </DialogClose>
        </header>

        <div class="panel-pane-body" bind:this={pane}>
          {#if !current}
            <p class="panel-empty">No settings match “{search.trim()}”.</p>
          {:else if current.id === "general"}
            <div class="settings-card">
              {#if show("search engine", "google", "duckduckgo", "brave")}
                <div class="settings-row">
                  <div class="settings-row-text">
                    <span class="settings-row-label">Search engine</span>
                    <span class="settings-row-description">
                      Used when a search term is not a URL.
                    </span>
                  </div>
                  <Select
                    items={engineItems}
                    value={settings.value.searchEngine}
                    onValueChange={(value) =>
                      value &&
                      settings.update({ searchEngine: value as SearchEngine })}
                  >
                    <SelectTrigger aria-label="Search engine" class="settings-control">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent class="menu">
                      {#each engineItems as engine (engine.value)}
                        <SelectItem value={engine.value}>
                          {engine.label}
                          <SelectItemIndicator>
                            <CheckIcon aria-hidden="true" />
                          </SelectItemIndicator>
                        </SelectItem>
                      {/each}
                    </SelectContent>
                  </Select>
                </div>
              {/if}

              {#if show("links", "new tab", "same tab", "target")}
                <div class="settings-row">
                  <div class="settings-row-text">
                    <span class="settings-row-label">Links open in</span>
                    <span class="settings-row-description">
                      Applies to tiles, folders and feed items.
                    </span>
                  </div>
                  <Select
                    items={linkTargets}
                    value={settings.value.openLinksInNewTab ? "new" : "same"}
                    onValueChange={(value) =>
                      value &&
                      settings.update({ openLinksInNewTab: value === "new" })}
                  >
                    <SelectTrigger aria-label="Links open in" class="settings-control">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent class="menu">
                      {#each linkTargets as target (target.value)}
                        <SelectItem value={target.value}>
                          {target.label}
                          <SelectItemIndicator>
                            <CheckIcon aria-hidden="true" />
                          </SelectItemIndicator>
                        </SelectItem>
                      {/each}
                    </SelectContent>
                  </Select>
                </div>
              {/if}

              {#if show("github", "owners", "users", "organisations")}
                <div class="settings-row settings-row-owners">
                  <Field
                    class="settings-owners-field"
                    invalid={ownerError ? true : undefined}
                  >
                    <div class="settings-owners-header">
                      <FieldLabel class="settings-row-label">
                        GitHub owners
                      </FieldLabel>
                      <FieldDescription class="settings-row-description">
                        Users or organisations the GitHub stream follows ({owners.length}/{GITHUB_OWNER_LIMIT}).
                      </FieldDescription>
                    </div>
                    <div class="settings-owners-input-row">
                      <Input
                        class="settings-control"
                        value={ownerInput}
                        onValueChange={(value) => {
                          ownerInput = value
                          if (ownerError) ownerError = null
                        }}
                        onkeydown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault()
                            commitAddOwners()
                          }
                        }}
                        type="text"
                        autocomplete="off"
                        spellcheck={false}
                        placeholder="vercel-labs, anomalyco, anthropics, openai"
                      />
                      <Button
                        class="button"
                        disabled={owners.length >= GITHUB_OWNER_LIMIT}
                        onclick={commitAddOwners}
                      >
                        Add
                      </Button>
                    </div>
                    {#if ownerError}
                      <FieldError match class="settings-import-error">
                        {ownerError}
                      </FieldError>
                    {/if}
                  </Field>
                  {#if owners.length > 0}
                    <ul
                      class="settings-owner-chips"
                      aria-label="Configured GitHub owners"
                    >
                      {#each owners as owner (owner)}
                        <li class="settings-owner-chip">
                          <span>{owner}</span>
                          <Button
                            class="icon-button"
                            aria-label={`Remove ${owner}`}
                            onclick={() => removeOwner(owner)}
                          >
                            <XIcon aria-hidden="true" />
                          </Button>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                </div>
              {/if}
            </div>
          {:else if current.id === "appearance"}
            <div class="settings-card">
              {#if show("theme", "light", "dark", "system")}
                <div class="settings-row">
                  <div class="settings-row-text">
                    <span class="settings-row-label">Theme</span>
                    <span class="settings-row-description">
                      System follows your operating system.
                    </span>
                  </div>
                  <Select
                    items={themes}
                    value={settings.value.theme}
                    onValueChange={(value) =>
                      value && settings.update({ theme: value as Theme })}
                  >
                    <SelectTrigger aria-label="Theme" class="settings-control">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent class="menu">
                      {#each themes as theme (theme.value)}
                        <SelectItem value={theme.value}>
                          {theme.label}
                          <SelectItemIndicator>
                            <CheckIcon aria-hidden="true" />
                          </SelectItemIndicator>
                        </SelectItem>
                      {/each}
                    </SelectContent>
                  </Select>
                </div>
              {/if}
            </div>
          {:else if current.id === "ai"}
            <div class="settings-card">
              {#if show("provider", "duck.ai", "chatgpt", "claude", "gemini", "mistral", "perplexity", "grok", "copilot")}
                <div class="settings-row">
                  <div class="settings-row-text">
                    <span class="settings-row-label">Provider</span>
                    <span class="settings-row-description">{provider.note}</span>
                  </div>
                  <Select
                    items={AI_PROVIDERS.map((item) => ({
                      value: item.id,
                      label: item.label,
                    }))}
                    value={settings.value.aiProvider}
                    onValueChange={(value) =>
                      value && settings.update({ aiProvider: value })}
                  >
                    <SelectTrigger aria-label="AI provider" class="settings-control">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent class="menu">
                      {#each AI_PROVIDERS as item (item.id)}
                        <SelectItem value={item.id}>
                          {item.label}
                          <SelectItemIndicator>
                            <CheckIcon aria-hidden="true" />
                          </SelectItemIndicator>
                        </SelectItem>
                      {/each}
                    </SelectContent>
                  </Select>
                </div>
              {/if}

              {#if settings.value.aiProvider === "custom" && show("deep link", "custom", "url")}
                <Field
                  class="settings-row settings-row-prompt"
                  invalid={customUrlError ? true : undefined}
                >
                  <div class="settings-row-text">
                    <FieldLabel class="settings-row-label">
                      Custom deep link
                    </FieldLabel>
                    <FieldDescription class="settings-row-description">
                      Put <code>{"{{ prompt }}"}</code> where the encoded prompt
                      goes, for example
                      <code>https://example.com/?q={"{{ prompt }}"}</code>.
                    </FieldDescription>
                  </div>
                  <Input
                    class="settings-control settings-prompt-input"
                    value={settings.value.aiCustomUrl}
                    onValueChange={(value) =>
                      settings.update({ aiCustomUrl: value })}
                    type="text"
                    autocomplete="off"
                    spellcheck={false}
                    placeholder="https://example.com/?q={{ prompt }}"
                    aria-label="Custom deep link"
                  />
                  {#if customUrlError}
                    <FieldError match class="settings-import-error">
                      {customUrlError}
                    </FieldError>
                  {/if}
                </Field>
              {/if}

              {#each promptRows as row (row.key)}
                {#if show("prompt", "template", "variables", "knap", "structured")}
                  <Field class="settings-row settings-row-prompt">
                    <div class="settings-row-text">
                      <FieldLabel class="settings-row-label">
                        {row.label} prompt
                      </FieldLabel>
                      <FieldDescription class="settings-row-description">
                        knap template for the TL;DR link.
                      </FieldDescription>
                    </div>
                    <Textarea
                      class="settings-prompt-input"
                      value={settings.value.aiPrompts[row.key]}
                      onValueChange={(value) => updatePrompt(row.key, value)}
                      rows={8}
                      spellcheck={false}
                      aria-label={`${row.label} prompt`}
                    />
                  </Field>
                {/if}
              {/each}

              {#if show("variables", "template", "knap")}
                <div class="settings-row settings-row-prompt">
                  <div class="settings-row-text">
                    <span class="settings-row-label">Variables</span>
                    <span class="settings-row-description">
                      {PROMPT_VARIABLES.map((variable) => variable.name).join(
                        ", ",
                      )}
                    </span>
                  </div>
                  <div class="settings-row-actions">
                    <Button class="button" onclick={resetPrompts}>
                      Reset prompts
                    </Button>
                  </div>
                </div>
              {/if}
            </div>
          {:else if current.id === "data"}
            <div class="settings-card">
              {#if show("export", "backup", "download", "markdown", "md")}
                <div class="settings-row">
                  <div class="settings-row-text">
                    <span class="settings-row-label">Export board</span>
                    <span class="settings-row-description">
                      Download every group, link and folder as Markdown.
                    </span>
                  </div>
                  <div class="settings-row-actions">
                    <Button class="button" onclick={() => exportBoard(store)}>Export</Button>
                  </div>
                </div>
              {/if}

              {#if show("import", "backup", "restore", "markdown", "md")}
                <div class="settings-row settings-row-import">
                  <div class="settings-row-text">
                    <span class="settings-row-label">Import board</span>
                    <span class="settings-row-description">
                      Replace this board with a Markdown file. Nothing changes
                      until you confirm.
                    </span>
                    {#if importPreview}
                      <span class="settings-import-preview">
                        {importPreview.name} · {boardSummary(importPreview.board)}
                      </span>
                    {/if}
                    {#if importError}
                      <span class="settings-import-error" role="alert">
                        {importError}
                      </span>
                    {/if}
                  </div>
                  <div class="settings-row-actions">
                    <input
                      bind:this={fileInput}
                      type="file"
                      accept=".md,.markdown,text/markdown"
                      hidden
                      onchange={importFile}
                    />
                    {#if importPreview}
                      <Button class="text-button" onclick={cancelImport}>
                        Cancel
                      </Button>
                      <Button
                        class="button destructive"
                        data-agent-confirm={`Replaces the board with ${importPreview.name}`}
                        onclick={replaceBoard}
                      >
                        Replace board
                      </Button>
                    {:else}
                      <Button class="button" onclick={chooseImportFile}>
                        Choose file…
                      </Button>
                    {/if}
                  </div>
                </div>
              {/if}
            </div>
          {:else if current.id === "about"}
            <div class="settings-card">
              {#if show("version", "update", "build")}
                <div class="settings-row">
                  <div class="settings-row-text">
                    <span class="settings-row-label">Version</span>
                    <span class="settings-row-description">
                      v{updates.local.version} · build {updates.local.buildId.slice(
                        0,
                        7,
                      )}{#if builtAtLabel} · {builtAtLabel}{/if}
                    </span>
                    <span
                      class="settings-update-status"
                      class:is-checking={updates.state === "checking"}
                      class:is-available={updates.state === "available"}
                      class:is-error={updates.state === "error"}
                      role="status"
                    >
                      <span class="settings-update-dot" aria-hidden="true"></span>
                      {updateStatusText}
                    </span>
                    {#if updates.remote}
                      <span class="settings-row-description">
                        Remote v{updates.remote.version} · build {updates.remote.buildId.slice(
                          0,
                          7,
                        )}{#if remoteBuiltAt} · {remoteBuiltAt}{/if}
                      </span>
                    {/if}
                    {#if showUpdated && updated}
                      {#if updated.updated}
                        <span class="settings-updated" role="status">
                          <CheckIcon aria-hidden="true" />
                          Updated from build {updated.previousBuildId.slice(0, 7)} to build {updates.local.buildId.slice(
                            0,
                            7,
                          )}.
                        </span>
                      {:else}
                        <div class="settings-updated is-muted">
                          <span role="status">
                            Still on build {updates.local.buildId.slice(
                              0,
                              7,
                            )} — the update did not take yet.
                          </span>
                          <Button
                            class="text-button settings-update-retry"
                            onclick={updateNow}
                          >
                            Try again
                          </Button>
                        </div>
                      {/if}
                    {/if}
                  </div>
                  {#if pwa.isProduction}
                    <div class="settings-row-actions">
                      <Button
                        class="button primary"
                        onclick={runUpdateAction}
                        disabled={updateActionDisabled}
                      >
                        {updateActionLabel}
                      </Button>
                    </div>
                  {/if}
                </div>
              {/if}

              {#if show("offline", "cache", "service worker")}
                <div class="settings-row">
                  <div class="settings-row-text">
                    <span class="settings-row-label">Offline use</span>
                    <span class="settings-row-description">
                      {pwa.isProduction
                        ? pwa.offlineReady
                          ? "The app shell is cached for offline use."
                          : "The app shell is cached after the first visit."
                        : "Available in a production build."}
                    </span>
                  </div>
                </div>
              {/if}
            </div>


          {/if}
        </div>

        <footer class="panel-footer">
          <Button
            class="text-button"
            onclick={() => {
              settings.reset()
              ownerInput = ""
              ownerError = null
            }}
          >
            Reset to defaults
          </Button>
          <DialogClose class="text-button">Done</DialogClose>
        </footer>
      </section>
    </div>
  </DialogContent>
</Dialog>
