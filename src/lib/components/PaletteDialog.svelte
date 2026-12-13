<script lang="ts">
  import {
    ArrowUpRightIcon,
    CircleHelpIcon,
    ClipboardPasteIcon,
    CopyIcon,
    DownloadIcon,
    FolderIcon,
    FolderPlusIcon,
    LinkIcon,
    PlusIcon,
    RefreshCwIcon,
    SearchIcon,
    SettingsIcon,
    Trash2Icon,
    UploadIcon,
  } from "@lucide/svelte"
  import { onMount } from "svelte"
  import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandGroupLabel,
    CommandItem,
    CommandItemIcon,
    CommandItemText,
    CommandList,
    CommandSeparator,
  } from "@ui-sdk/svelte/command"
  import PaletteSearchInput from "./PaletteSearchInput.svelte"
  import {
    Dialog,
    DialogBackdrop,
    DialogContent,
    DialogTitle,
    createDialogController,
      type DialogController,
      type DialogFinalFocus,
    } from "@ui-sdk/svelte/dialog"
  import {
    getAppActions,
    getBoardStore,
    getSettingsStore,
    type PaletteRequest,
  } from "../context"
  import { countTiles } from "../board"
  import { matchesPaletteQuery, parsePaletteQuery } from "../search/keywords"
  import { captureDialogReturnFocus } from "../dialogFocus"
  import { resolveQuery } from "../search/route"
  import { collectLinks } from "../palette"
  import { SEARCH_ENGINES, looksLikeUrl, navigate, normalizeUrl } from "../url"

  interface Props {
    controller?: DialogController
    finalFocus?: DialogFinalFocus
    request?: PaletteRequest | null
    onOpen?: (query: string) => void
    onClose?: () => void
    onQueryChange?: (query: string) => void
  }
  let {
    controller: providedController,
    finalFocus,
    request = null,
    onOpen,
    onClose,
    onQueryChange,
  }: Props = $props()
  // svelte-ignore state_referenced_locally
  const controller = providedController ?? createDialogController()
  const store = getBoardStore()
  const settings = getSettingsStore()
  const actions = getAppActions()

  let query = $state("")
  let pending: (() => void) | null = null

  const groups = $derived(store.board.groups)
  const links = $derived(collectLinks(store.board))
  const groupNames = $derived(groups.map((group) => group.title))
  const hosts = $derived([...new Set(links.map((link) => link.host))])
  const folders = $derived(
    [...new Set(links.flatMap((link) => (link.folder ? [link.folder] : [])))],
  )
  // Keyword filters (`in:`/`host:`/`folder:`) narrow the list; the residual
  // free text alone drives web search, addresses and the calculator.
  const trimmed = $derived(parsePaletteQuery(query).residual)
  const resolution = $derived(resolveQuery(trimmed, settings.value))
  const address = $derived(looksLikeUrl(trimmed) && normalizeUrl(trimmed) !== null)
  const engine = $derived(
    SEARCH_ENGINES.find((entry) => entry.value === settings.value.searchEngine) ??
      SEARCH_ENGINES[0],
  )
  const mode = $derived.by<"none" | "copy" | "address" | "search">(() => {
    if (!trimmed || !resolution) return "none"
    if (resolution.kind === "copy") return "copy"
    return address ? "address" : "search"
  })
  const label = $derived.by(() => {
    if (mode === "none" || !resolution) return ""
    if (mode === "copy" && resolution.kind === "copy") {
      return `Copy ${resolution.value}`
    }
    if (mode === "address") return `Open ${trimmed}`
    return `Search ${engine.label} for “${trimmed}”`
  })

  function open(value = "") {
    captureDialogReturnFocus("palette")
    // `query` is bound to the Command below (not just its initial text), so
    // a deeplink request arriving while the palette is already open resyncs
    // the field, the filtered list and the highlight to the new query.
    query = value
    controller.open()
    onOpen?.(value)
  }

  $effect(() => {
    if (request) open(request.query)
  })

  function close() {
    controller.close()
  }

  function onOpenChange(isOpen: boolean) {
    if (!isOpen) {
      query = ""
      onClose?.()
    }
  }

  function onCloseComplete(isOpen: boolean) {
    if (isOpen || !pending) return
    const action = pending
    pending = null
    action()
  }

  /** Run a command after the dialog has closed, so two dialogs never overlap. */
  function later(action: () => void) {
    pending = action
    close()
  }

  function openLink(url: string) {
    if (settings.value.openLinksInNewTab) {
      window.open(url, "_blank", "noreferrer")
      return
    }
    navigate(url)
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      // Nothing to copy when the clipboard is blocked.
    }
  }

  function resetAll() {
    actions.confirm({
      title: "Reset all tiles?",
      description: `This deletes all ${store.board.groups.length} groups and ${countTiles(store.board)} tiles in this browser.`,
      confirmLabel: "Reset everything",
      agentConfirm: "Deletes every group and tile on the start page",
      onConfirm: () => store.startFresh(),
    })
  }

  function run(value: string) {
    if (value.startsWith("link:")) {
      const link = links.find((entry) => entry.id === value.slice(5))
      if (!link) return
      close()
      openLink(link.url)
      return
    }

    if (value === "web") {
      const hit = resolution
      if (!hit) return
      close()
      if (hit.kind === "copy") void copy(hit.value)
      else openLink(hit.href)
      return
    }

    if (value === "export-board") {
      actions.exportBoard()
      close()
      return
    }

    if (value === "add-link") {
      later(() => {
        actions.openTile({ kind: "link", groupId: groups[0]?.id })
      })
      return
    }
    if (value === "add-folder") {
      later(() => {
        actions.openTile({ kind: "folder", groupId: groups[0]?.id })
      })
      return
    }
    if (value === "add-links") {
      later(() => actions.openBulkAdd())
      return
    }
    if (value === "new-group") {
      later(() => actions.openGroup({}))
      return
    }
    if (value.startsWith("group:")) {
      const id = value.slice(6)
      close()
      document
        .getElementById(`group-${id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" })
      return
    }
    if (value === "settings") {
      later(() => actions.openSettings())
      return
    }
    if (value === "help") {
      later(() => actions.openHelp())
      return
    }
    if (value === "import-board") {
      later(() => actions.openSettings("data"))
      return
    }
    if (value === "reset-board") {
      later(() => resetAll())
      return
    }
    if (value === "check-updates") {
      later(() => actions.openSettings("about", true))
    }
  }

  function filterCommand(
    item: { value?: string; label: string; keywords?: string[] },
    search: string,
  ): boolean {
    return matchesPaletteQuery(item, search)
  }

  function typing(target: EventTarget | null): boolean {
    return (
      target instanceof Element &&
      !!target.closest(
        "input, textarea, select, rich-input, [contenteditable='true'], [role='textbox']",
      )
    )
  }

  function popupOpen(): boolean {
    return !!document.querySelector(
      '[data-slot="dialog-content"], [data-slot="alert-dialog-content"], [data-slot="menu-content"], [data-slot="popover-content"]',
    )
  }

  onMount(() => {
    function onKeydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return
      if (event.metaKey || event.ctrlKey) {
        if (event.altKey) return
        const key = event.key.toLowerCase()
        if (key !== "k" && key !== "f") return
        if (controller.isOpen()) {
          event.preventDefault()
          close()
          return
        }
        // The palette itself is handled above; any other popup or dialog
        // (e.g. Settings) owns the shortcut, so never stack over it.
        if (popupOpen()) return
        event.preventDefault()
        open()
        return
      }
      if (event.altKey) return
      if (popupOpen()) return
      if (typing(event.target)) return
      if (event.key.length !== 1) return
      if (event.key === " ") return
      event.preventDefault()
      open(event.key === "/" ? "" : event.key)
    }

    window.addEventListener("keydown", onKeydown)
    return () => {
      window.removeEventListener("keydown", onKeydown)
    }
  })
</script>

<Dialog
  {controller}
  onOpenChange={onOpenChange}
  onOpenChangeComplete={onCloseComplete}
>
  <DialogBackdrop />
  <DialogContent
    class="dialog command-dialog"
    initialFocus="#tiles-palette-input"
    {finalFocus}
  >
    <DialogTitle class="visually-hidden">Search and commands</DialogTitle>
    <Command
      bind:query
      onQueryChange={(value) => {
        query = value
        onQueryChange?.(value)
      }}
      onAction={run}
      autoHighlight
      filter={filterCommand}
    >
      <div class="command-input-row">
        <SearchIcon aria-hidden="true" />
        <PaletteSearchInput
          id="tiles-palette-input"
          aria-label="Search tiles, the web, or run a command"
          placeholder="Search tiles, the web, or run a command"
          groups={groupNames}
          {hosts}
          {folders}
          syncKey={request?.nonce}
        />
        <kbd class="command-esc" aria-hidden="true">esc</kbd>
      </div>
      <CommandEmpty>No results.</CommandEmpty>
      <CommandList class="command-list">
        {#if mode !== "none" && resolution}
          <CommandGroup>
            <CommandGroupLabel>
              {mode === "address" ? "Address" : "Web"}
            </CommandGroupLabel>
            <CommandItem value="web">
              <CommandItemIcon>
                {#if mode === "copy"}
                  <CopyIcon aria-hidden="true" />
                {:else if mode === "address"}
                  <ArrowUpRightIcon aria-hidden="true" />
                {:else}
                  <SearchIcon aria-hidden="true" />
                {/if}
              </CommandItemIcon>
              <span data-slot="command-item-text">{label}</span>
              {#if mode === "copy" && resolution.hint}
                <span class="command-meta">{resolution.hint}</span>
              {/if}
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
        {/if}

        {#if links.length > 0}
          <CommandGroup>
            <CommandGroupLabel>Tiles</CommandGroupLabel>
            {#each links as link (link.id)}
              <CommandItem
                value={`link:${link.id}`}
                keywords={[
                  link.url,
                  link.group,
                  link.folder ?? "",
                  link.host,
                  `group:${link.group}`,
                  `host:${link.host}`,
                  ...(link.folder ? [`folder:${link.folder}`] : []),
                ]}
              >
                <CommandItemIcon>
                  <LinkIcon aria-hidden="true" />
                </CommandItemIcon>
                <CommandItemText>{link.title}</CommandItemText>
                <span class="command-meta">
                  {link.folder ?? link.host}
                </span>
              </CommandItem>
            {/each}
          </CommandGroup>
          <CommandSeparator />
        {/if}

        <CommandGroup>
          <CommandGroupLabel>Actions</CommandGroupLabel>
          <CommandItem value="add-link">
            <CommandItemIcon>
              <PlusIcon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>Add link</CommandItemText>
          </CommandItem>
          <CommandItem value="add-folder">
            <CommandItemIcon>
              <FolderPlusIcon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>Add folder</CommandItemText>
          </CommandItem>
          <CommandItem value="add-links">
            <CommandItemIcon>
              <ClipboardPasteIcon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>Add links…</CommandItemText>
          </CommandItem>
          <CommandItem value="new-group">
            <CommandItemIcon>
              <FolderIcon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>New group</CommandItemText>
          </CommandItem>
          <CommandItem value="settings">
            <CommandItemIcon>
              <SettingsIcon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>Settings</CommandItemText>
          </CommandItem>
          <CommandItem value="check-updates" keywords={["update", "version", "about"]}>
            <CommandItemIcon>
              <RefreshCwIcon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>Check for updates…</CommandItemText>
          </CommandItem>
          <CommandItem value="help">
            <CommandItemIcon>
              <CircleHelpIcon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>Help</CommandItemText>
          </CommandItem>
          <CommandItem value="export-board">
            <CommandItemIcon>
              <DownloadIcon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>Export board</CommandItemText>
          </CommandItem>
          <CommandItem value="import-board">
            <CommandItemIcon>
              <UploadIcon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>Import board</CommandItemText>
          </CommandItem>
          <CommandItem value="reset-board" keywords={["reset", "delete", "clear"]}>
            <CommandItemIcon>
              <Trash2Icon aria-hidden="true" />
            </CommandItemIcon>
            <CommandItemText>Reset all tiles…</CommandItemText>
          </CommandItem>
        </CommandGroup>

        {#if groups.length > 0}
          <CommandSeparator />
          <CommandGroup>
            <CommandGroupLabel>Groups</CommandGroupLabel>
            {#each groups as group (group.id)}
              <CommandItem
                value={`group:${group.id}`}
                keywords={[group.title, `group:${group.title}`]}
              >
                <CommandItemIcon>
                  <FolderIcon aria-hidden="true" />
                </CommandItemIcon>
                <CommandItemText>Go to {group.title}</CommandItemText>
              </CommandItem>
            {/each}
          </CommandGroup>
        {/if}
      </CommandList>
    </Command>
  </DialogContent>
</Dialog>




