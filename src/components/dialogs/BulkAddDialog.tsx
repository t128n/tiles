import { useRef, useState } from "react"

import { GroupSelect } from "@/components/dialogs/GroupSelect"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { boardSummary } from "@/lib/backup"
import { useAppActions, useBoardStore } from "@/lib/context"
import type { DialogFinalFocus } from "@/lib/dialogFocus"
import { looksLikeMarkdownBoard, parseMarkdownBoard } from "@/lib/markdown"
import { parseUrlList } from "@/lib/search/paste"
import { collectUrls } from "@/lib/suggestions"
import type { BulkAddPayload } from "@/lib/types"
import { useStore } from "@/lib/useStore"

interface BulkAddFormProps {
  payload: BulkAddPayload
  onclose: () => void
}

export function BulkAddForm({ payload, onclose }: BulkAddFormProps) {
  const store = useStore(useBoardStore())
  const actions = useAppActions()

  const [text, setText] = useState(payload.seed ?? "")
  const [groupId, setGroupId] = useState(payload.groupId ?? store.board.groups[0]?.id ?? "")
  const [error, setError] = useState("")

  const parsed = parseUrlList(text, collectUrls(store.board))
  const markdown = looksLikeMarkdownBoard(text) ? parseMarkdownBoard(text) : null
  const markdownBoard = markdown?.ok ? markdown.board : null
  const canAdd = markdown
    ? markdownBoard !== null && markdownBoard.groups.length > 0
    : parsed.links.length > 0
  const submitLabel = markdown
    ? `Add ${markdownBoard?.groups.length ?? 0} ${markdownBoard?.groups.length === 1 ? "group" : "groups"}`
    : parsed.links.length === 1
      ? "Add 1 link"
      : `Add ${parsed.links.length} links`

  let summary: string
  if (markdown) {
    summary = markdown.ok ? boardSummary(markdown.board) : "Not a valid tiles board."
  } else {
    const count = parsed.links.length
    const parts = [`${count} ${count === 1 ? "link" : "links"}`]
    if (parsed.duplicates > 0) parts.push(`${parsed.duplicates} duplicate`)
    if (parsed.invalid > 0) parts.push(`${parsed.invalid} invalid`)
    if (parsed.overflow > 0) parts.push(`${parsed.overflow} over the limit`)
    summary = parts.join(" · ")
  }

  function save(event: React.FormEvent) {
    event.preventDefault()
    setError("")
    if (markdown) {
      if (!markdownBoard || markdownBoard.groups.length === 0) return
      if (!store.appendBoard(markdownBoard)) {
        setError("Couldn’t add these groups.")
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
      setError("Couldn’t add these links.")
      return
    }
    onclose()
  }

  const showGroup = !markdown && store.board.groups.length > 0

  return (
    <form className="grid gap-4" onSubmit={save}>
      <Field>
        <FieldLabel htmlFor="bulk-add-urls">URLs</FieldLabel>
        <Textarea
          id="bulk-add-urls"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setError("")
          }}
          rows={6}
          autoComplete="off"
          spellCheck={false}
          placeholder={"github.com\nreact.dev\nhttps://vite.dev"}
        />
        <FieldDescription>
          {markdown
            ? "Markdown board: its groups are added as new groups."
            : "One address per line. Duplicates and existing links are skipped."}
        </FieldDescription>
      </Field>

      {showGroup ? (
        <GroupSelect
          groups={store.board.groups}
          value={groupId}
          onValueChange={setGroupId}
        >
          <FieldDescription>{summary}</FieldDescription>
        </GroupSelect>
      ) : (
        <FieldDescription>{summary}</FieldDescription>
      )}

      {markdown && !markdown.ok ? (
        <p className="text-sm text-destructive" role="alert">
          {markdown.error}
        </p>
      ) : error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <DialogFooter>
        <DialogClose render={<Button variant="outline" type="button" />}>Cancel</DialogClose>
        <Button type="submit" disabled={!canAdd}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}

export interface BulkAddDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Kept through the close animation; null before the first open. */
  payload: BulkAddPayload | null
  finalFocus?: DialogFinalFocus
}

export function BulkAddDialog({ open, onOpenChange, payload, finalFocus }: BulkAddDialogProps) {
  const last = useRef<BulkAddPayload | null>(payload)
  if (payload) last.current = payload
  const current = last.current
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} finalFocus={finalFocus}>
        <div className="grid gap-1">
          <DialogTitle>Add links</DialogTitle>
          <DialogDescription>
            Paste addresses, or a Markdown board to add whole groups.
          </DialogDescription>
        </div>
        {current ? (
          <BulkAddForm
            key={`${current.groupId ?? ""}:${current.seed ?? ""}`}
            payload={current}
            onclose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
