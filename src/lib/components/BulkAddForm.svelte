<script lang="ts">
  import { CheckIcon } from "@lucide/svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import { DialogClose } from "@ui-sdk/svelte/dialog"
  import {
    Field,
    FieldDescription,
    FieldLabel,
  } from "@ui-sdk/svelte/field"
  import {
    Select,
    SelectContent,
    SelectItem,
    SelectItemIndicator,
    SelectTrigger,
    SelectValue,
  } from "@ui-sdk/svelte/select"
  import { Textarea } from "@ui-sdk/svelte/textarea"
  import { getAppActions, getBoardStore } from "../context"
  import { boardSummary } from "../backup"
  import { looksLikeMarkdownBoard, parseMarkdownBoard } from "../markdown"
  import { collectUrls } from "../suggestions"
  import { parseUrlList } from "../search/paste"
  import type { BulkAddPayload } from "../types"

  interface Props {
    payload: BulkAddPayload
    onclose: () => void
  }

  let { payload, onclose }: Props = $props()

  const store = getBoardStore()
  const actions = getAppActions()

  // svelte-ignore state_referenced_locally
  let text = $state(payload.seed ?? "")
  // svelte-ignore state_referenced_locally
  let groupId = $state(
    payload.groupId ?? store.board.groups[0]?.id ?? "",
  )
  let error = $state("")

  const groupItems = $derived(
    store.board.groups.map((entry) => ({
      value: entry.id,
      label: entry.title,
    })),
  )

  const parsed = $derived(parseUrlList(text, collectUrls(store.board)))
  const markdown = $derived(
    looksLikeMarkdownBoard(text) ? parseMarkdownBoard(text) : null,
  )
  const markdownBoard = $derived(markdown?.ok ? markdown.board : null)
  const canAdd = $derived(
    markdown
      ? markdownBoard !== null && markdownBoard.groups.length > 0
      : parsed.links.length > 0,
  )
  const submitLabel = $derived(
    markdown
      ? `Add ${markdownBoard?.groups.length ?? 0} ${markdownBoard?.groups.length === 1 ? "group" : "groups"}`
      : parsed.links.length === 1
        ? "Add 1 link"
        : `Add ${parsed.links.length} links`,
  )

  const summary = $derived.by(() => {
    if (markdown) {
      return markdown.ok ? boardSummary(markdown.board) : "Not a valid tiles board."
    }
    const count = parsed.links.length
    const parts = [`${count} ${count === 1 ? "link" : "links"}`]
    if (parsed.duplicates > 0) parts.push(`${parsed.duplicates} duplicate`)
    if (parsed.invalid > 0) parts.push(`${parsed.invalid} invalid`)
    if (parsed.overflow > 0) parts.push(`${parsed.overflow} over the limit`)
    return parts.join(" · ")
  })

  function save(event: SubmitEvent) {
    event.preventDefault()
    error = ""
    if (markdown) {
      if (!markdownBoard || markdownBoard.groups.length === 0) return
      if (!store.appendBoard(markdownBoard)) {
        error = "Couldn’t add these groups."
        return
      }
      onclose()
      return
    }
    if (parsed.links.length === 0) return
    const targetGroupId = groupId || actions.ensureGroup()
    if (!targetGroupId) return
    const added = store.addLinks(targetGroupId, parsed.links)
    if (added === 0) {
      error = "Couldn’t add these links."
      return
    }
    onclose()
  }
</script>

<form class="dialog-form" onsubmit={save}>
  <Field>
    <FieldLabel>URLs</FieldLabel>
    <Textarea
      value={text}
      onValueChange={(value) => {
        text = value
        error = ""
      }}
      rows={6}
      autocomplete="off"
      spellcheck={false}
      placeholder={"github.com\nsvelte.dev\nhttps://vite.dev"}
      aria-label="URLs"
    />
    <FieldDescription>
      {#if markdown}
        Markdown board: its groups are added as new groups.
      {:else}
        One address per line. Duplicates and existing links are skipped.
      {/if}
    </FieldDescription>
  </Field>

  {#if !markdown && groupItems.length > 0}
    <Field>
      <FieldLabel>Group</FieldLabel>
      <Select
        items={groupItems}
        value={groupId}
        onValueChange={(value) => value && (groupId = value)}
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
      <FieldDescription>{summary}</FieldDescription>
    </Field>
  {:else}
    <FieldDescription>{summary}</FieldDescription>
  {/if}

  {#if markdown && !markdown.ok}
    <p class="dialog-error" role="alert">{markdown.error}</p>
  {:else if error}
    <p class="dialog-error" role="alert">{error}</p>
  {/if}

  <div class="dialog-footer">
    <DialogClose class="text-button">Cancel</DialogClose>
    <Button type="submit" class="button primary" disabled={!canAdd}>
      {submitLabel}
    </Button>
  </div>
</form>
