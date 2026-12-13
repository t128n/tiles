<script lang="ts">
  import { CheckIcon } from "@lucide/svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import { DialogClose } from "@ui-sdk/svelte/dialog"
  import {
    Field,
    FieldDescription,
    FieldError,
    FieldLabel,
  } from "@ui-sdk/svelte/field"
  import { Input, createInputController } from "@ui-sdk/svelte/input"
  import {
    Select,
    SelectContent,
    SelectItem,
    SelectItemIndicator,
    SelectTrigger,
    SelectValue,
  } from "@ui-sdk/svelte/select"
  import { findFolder } from "../board"
  import {
    getAppActions,
    getBoardStore,
  } from "../context"
  import { looksLikeMarkdownBoard } from "../markdown"
  import { hasMultipleUrls } from "../search/paste"
  import type { FolderLink, Tile, TilePayload } from "../types"
  import { MAX_URL, normalizeUrl } from "../url"

  interface Props {
    payload: TilePayload
    onclose: () => void
  }

  let { payload, onclose }: Props = $props()

  const store = getBoardStore()
  const actions = getAppActions()

  const group = $derived(
    store.board.groups.find((entry) => entry.id === payload.groupId),
  )
  const folder = $derived(
    payload.folderId ? findFolder(store.board.groups, payload.folderId) : null,
  )
  const existing = $derived.by((): Tile | FolderLink | undefined => {
    if (payload.folderId) {
      return folder?.links.find((link) => link.id === payload.tileId)
    }
    return group?.tiles.find((tile) => tile.id === payload.tileId)
  })

  // svelte-ignore state_referenced_locally
  let title = $state(existing?.title ?? "")
  // svelte-ignore state_referenced_locally
  let url = $state(existing && "url" in existing ? existing.url : "")
  // svelte-ignore state_referenced_locally
  let groupId = $state(payload.groupId ?? store.board.groups[0]?.id ?? "")
  let urlError = $state("")
  let formError = $state("")

  const urlInput = createInputController()

  const groupItems = $derived(
    store.board.groups.map((entry) => ({
      value: entry.id,
      label: entry.title,
    })),
  )

  const isFolder = $derived(payload.kind === "folder")

  function onUrlPaste(event: ClipboardEvent) {
    if (payload.folderId) return
    const text = event.clipboardData?.getData("text") ?? ""
    if (!looksLikeMarkdownBoard(text) && !hasMultipleUrls(text)) return
    event.preventDefault()
    actions.openBulkAdd(text, groupId || undefined)
    // The bulk dialog opens once this one has closed, so two never overlap.
    onclose()
  }

  function save(event: SubmitEvent) {
    event.preventDefault()
    urlError = ""
    formError = ""

    if (payload.kind === "folder") {
      let saved: boolean | string | null
      if (payload.tileId && payload.groupId) {
        saved = store.updateTile(payload.groupId, payload.tileId, { title }, groupId)
      } else {
        const targetGroupId = groupId || actions.ensureGroup()
        if (!targetGroupId) {
          formError = "Couldn’t save this folder."
          return
        }
        saved = store.addFolder(targetGroupId, title)
      }
      if (!saved) {
        formError = "Couldn’t save this folder."
        return
      }
      onclose()
      return
    }

    const normalized = normalizeUrl(url)
    if (!normalized) {
      urlError =
        url.trim().length > MAX_URL
          ? `This address is too long. Use an address of ${MAX_URL} characters or fewer.`
          : "Enter an address like example.com."
      urlInput.focus()
      return
    }

    let saved: boolean | string | null
    if (payload.folderId && payload.tileId && payload.groupId) {
      saved = store.updateFolderLink(payload.folderId, payload.tileId, {
        title,
        url: normalized,
      })
    } else if (payload.folderId && payload.groupId) {
      saved = store.addFolderLink(payload.groupId, payload.folderId, {
        title,
        url: normalized,
      })
    } else if (payload.tileId && payload.groupId) {
      saved = store.updateTile(
        payload.groupId,
        payload.tileId,
        { title, url: normalized },
        groupId,
      )
    } else if (payload.folderId || payload.tileId) {
      // A folder/tile destination without its group must never fall
      // through to a top-level add, which would silently misplace it.
      // (The deeplink shell rejects such routes; this is defense in depth.)
      formError = "Couldn’t save this link."
      return
    } else {
      const targetGroupId = groupId || actions.ensureGroup()
      if (!targetGroupId) {
        formError = "Couldn’t save this link."
        return
      }
      saved = store.addLink(targetGroupId, { title, url: normalized })
    }
    if (!saved) {
      formError = "Couldn’t save this link."
      return
    }
    onclose()
  }
</script>

<form class="dialog-form" onsubmit={save}>
  {#if isFolder}
    <Field>
      <FieldLabel>Folder name</FieldLabel>
      <Input
        value={title}
        onValueChange={(value) => {
          title = value
          formError = ""
        }}
        required
        maxlength={120}
        placeholder="Dev tools"
        autocomplete="off"
      />
      <FieldDescription>Shown above the folder’s links.</FieldDescription>
    </Field>
  {:else}
    <Field invalid={urlError ? true : undefined}>
      <FieldLabel>URL</FieldLabel>
      <Input
        controller={urlInput}
        value={url}
        onValueChange={(value) => {
          url = value
          urlError = ""
          formError = ""
        }}
        inputmode="url"
        autocomplete="off"
        spellcheck={false}
        placeholder="github.com"
        required
        onpaste={onUrlPaste}
      />
      {#if urlError}
        <FieldError match>{urlError}</FieldError>
      {:else}
        <FieldDescription>An http or https address.</FieldDescription>
      {/if}
    </Field>

    <Field>
      <FieldLabel>Title</FieldLabel>
      <Input
        value={title}
        onValueChange={(value) => {
          title = value
          formError = ""
        }}
        maxlength={120}
        autocomplete="off"
        placeholder="Leave empty to use the site name"
      />
    </Field>
  {/if}

  {#if !payload.folderId && groupItems.length > 0}
    <Field>
      <FieldLabel>Group</FieldLabel>
      <Select
        items={groupItems}
        value={groupId}
        onValueChange={(value) => {
          if (value) {
            groupId = value
            formError = ""
          }
        }}
      >
        <SelectTrigger>
          <SelectValue placeholder="Choose a group" />
        </SelectTrigger>
        <SelectContent class="menu">
          {#each groupItems as item (item.value)}
            <SelectItem value={item.value}>
              {item.label}
              <SelectItemIndicator>
                <CheckIcon aria-hidden="true" />
              </SelectItemIndicator>
            </SelectItem>
          {/each}
        </SelectContent>
      </Select>
    </Field>
  {/if}

  {#if formError}
    <p class="dialog-error" role="alert">{formError}</p>
  {/if}

  <div class="dialog-footer">
    <DialogClose class="text-button">Cancel</DialogClose>
    <Button type="submit" class="button primary">Save</Button>
  </div>
</form>
