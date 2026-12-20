import { useId, useRef, useState } from "react"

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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { MAX_TITLE, findFolder } from "@/lib/board"
import { useAppActions, useBoardStore, useSettingsStore } from "@/lib/context"
import type { DialogFinalFocus } from "@/lib/dialogFocus"
import { looksLikeMarkdownBoard } from "@/lib/markdown"
import { hasMultipleUrls } from "@/lib/search/paste"
import type { FolderLink, Tile, TilePayload } from "@/lib/types"
import { MAX_URL, normalizeUrl } from "@/lib/url"
import { useStore } from "@/lib/useStore"

interface TileFormProps {
  payload: TilePayload
  onclose: () => void
}

export function TileForm({ payload, onclose }: TileFormProps) {
  const store = useStore(useBoardStore())
  const actions = useAppActions()

  const group = store.board.groups.find((entry) => entry.id === payload.groupId)
  const folder = payload.folderId ? findFolder(store.board.groups, payload.folderId) : null
  const existing: Tile | FolderLink | undefined = payload.folderId
    ? folder?.links.find((link) => link.id === payload.tileId)
    : group?.tiles.find((tile) => tile.id === payload.tileId)

  const [title, setTitle] = useState(existing?.title ?? "")
  const [url, setUrl] = useState(existing && "url" in existing ? existing.url : "")
  const [groupId, setGroupId] = useState(payload.groupId ?? store.board.groups[0]?.id ?? "")
  const [urlError, setUrlError] = useState("")
  const [titleError, setTitleError] = useState("")
  const [formError, setFormError] = useState("")

  const urlRef = useRef<HTMLInputElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const urlId = useId()
  const titleId = useId()

  const isFolder = payload.kind === "folder"

  function clearErrors() {
    setUrlError("")
    setTitleError("")
    setFormError("")
  }

  function onUrlPaste(event: React.ClipboardEvent<HTMLInputElement>) {
    if (payload.folderId) return
    const text = event.clipboardData.getData("text") ?? ""
    if (!looksLikeMarkdownBoard(text) && !hasMultipleUrls(text)) return
    event.preventDefault()
    actions.openBulkAdd(text, groupId || undefined)
    // The bulk dialog opens once this one has closed, so two never overlap.
    onclose()
  }

  function save(event: React.FormEvent) {
    event.preventDefault()
    clearErrors()

    if (payload.kind === "folder") {
      if (!title.trim()) {
        setTitleError("Enter a folder name.")
        titleRef.current?.focus()
        return
      }
      if (title.trim().length > MAX_TITLE) {
        setTitleError(`Keep it to ${MAX_TITLE} characters or fewer.`)
        titleRef.current?.focus()
        return
      }
      let saved: boolean | string | null
      if (payload.tileId && payload.groupId) {
        saved = store.updateTile(payload.groupId, payload.tileId, { title }, groupId)
      } else {
        const targetGroupId = groupId || actions.ensureGroup()
        if (!targetGroupId) {
          setFormError("Couldn’t save this folder.")
          return
        }
        saved = store.addFolder(targetGroupId, title)
      }
      if (!saved) {
        setFormError("Couldn’t save this folder.")
        return
      }
      onclose()
      return
    }

    const normalized = normalizeUrl(url)
    if (!normalized) {
      setUrlError(
        url.trim().length > MAX_URL
          ? `This address is too long. Use an address of ${MAX_URL} characters or fewer.`
          : "Enter an address like example.com.",
      )
      urlRef.current?.focus()
      return
    }

    // A whitespace-only link title is fine: it falls back to the site name.
    // Over-long titles are an error, never a silent truncation.
    if (title.trim().length > MAX_TITLE) {
      setTitleError(`Keep it to ${MAX_TITLE} characters or fewer.`)
      titleRef.current?.focus()
      return
    }

    let saved: boolean | string | null
    if (payload.folderId && payload.tileId && payload.groupId) {
      saved = store.updateFolderLink(payload.folderId, payload.tileId, { title, url: normalized })
    } else if (payload.folderId && payload.groupId) {
      saved = store.addFolderLink(payload.groupId, payload.folderId, { title, url: normalized })
    } else if (payload.tileId && payload.groupId) {
      saved = store.updateTile(payload.groupId, payload.tileId, { title, url: normalized }, groupId)
    } else if (payload.folderId || payload.tileId) {
      // A folder/tile destination without its group must never fall
      // through to a top-level add, which would silently misplace it.
      // (The deeplink shell rejects such routes; this is defense in depth.)
      setFormError("Couldn’t save this link.")
      return
    } else {
      const targetGroupId = groupId || actions.ensureGroup()
      if (!targetGroupId) {
        setFormError("Couldn’t save this link.")
        return
      }
      saved = store.addLink(targetGroupId, { title, url: normalized })
    }
    if (!saved) {
      setFormError("Couldn’t save this link.")
      return
    }
    onclose()
  }

  const titleField = (
    <Field data-invalid={titleError ? true : undefined}>
      <FieldLabel htmlFor={titleId}>{isFolder ? "Folder name" : "Title"}</FieldLabel>
      <Input
        ref={titleRef}
        id={titleId}
        value={title}
        onChange={(event) => {
          setTitle(event.target.value)
          clearErrors()
        }}
        aria-invalid={titleError ? true : undefined}
        autoComplete="off"
        placeholder={isFolder ? "Dev tools" : "Leave empty to use the site name"}
      />
      {titleError ? (
        <FieldError>{titleError}</FieldError>
      ) : isFolder ? (
        <FieldDescription>Shown above the folder’s links.</FieldDescription>
      ) : null}
    </Field>
  )

  return (
    <form className="grid gap-4" noValidate onSubmit={save}>
      {isFolder ? (
        titleField
      ) : (
        <>
          <Field data-invalid={urlError ? true : undefined}>
            <FieldLabel htmlFor={urlId}>URL</FieldLabel>
            <Input
              ref={urlRef}
              id={urlId}
              value={url}
              onChange={(event) => {
                setUrl(event.target.value)
                clearErrors()
              }}
              onPaste={onUrlPaste}
              aria-invalid={urlError ? true : undefined}
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="github.com"
            />
            {urlError ? (
              <FieldError>{urlError}</FieldError>
            ) : (
              <FieldDescription>An http or https address.</FieldDescription>
            )}
          </Field>
          {titleField}
        </>
      )}

      {!payload.folderId && store.board.groups.length > 0 ? (
        <GroupSelect
          groups={store.board.groups}
          value={groupId}
          onValueChange={(next) => {
            setGroupId(next)
            setFormError("")
          }}
        />
      ) : null}

      {formError ? (
        <p className="text-sm text-destructive" role="alert">
          {formError}
        </p>
      ) : null}

      <DialogFooter>
        <DialogClose render={<Button variant="outline" type="button" />}>Cancel</DialogClose>
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  )
}

function dialogTitle(payload: TilePayload | null): string {
  if (!payload) return "Tile details"
  return `${payload.tileId ? "Edit" : "New"} ${payload.kind}`
}

export interface TileDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Kept through the close animation; null before the first open. */
  payload: TilePayload | null
  finalFocus?: DialogFinalFocus
  onCloseComplete?: () => void
}

export function TileDialog({
  open,
  onOpenChange,
  payload,
  finalFocus,
  onCloseComplete,
}: TileDialogProps) {
  const settings = useStore(useSettingsStore())
  const last = useRef<TilePayload | null>(payload)
  if (payload) last.current = payload
  const current = last.current
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) onCloseComplete?.()
      }}
    >
      <DialogContent showCloseButton={false} finalFocus={finalFocus}>
        <div className="grid gap-1">
          <DialogTitle>{dialogTitle(current)}</DialogTitle>
          <DialogDescription>
            {current?.kind === "folder"
              ? "Folders keep a few links together."
              : settings.value.openLinksInNewTab
                ? "Links open in a new tab."
                : "Links open in this tab."}
          </DialogDescription>
        </div>
        {current ? (
          <TileForm
            key={`${current.kind}:${current.groupId ?? ""}:${current.folderId ?? ""}:${current.tileId ?? ""}`}
            payload={current}
            onclose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
