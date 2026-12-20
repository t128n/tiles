import { useId, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { MAX_TITLE } from "@/lib/board"
import { useBoardStore } from "@/lib/context"
import type { DialogFinalFocus } from "@/lib/dialogFocus"
import type { GroupPayload } from "@/lib/types"
import { useStore } from "@/lib/useStore"

interface GroupFormProps {
  payload: GroupPayload
  onclose: () => void
}

export function GroupForm({ payload, onclose }: GroupFormProps) {
  const store = useStore(useBoardStore())
  const existing = payload.groupId
    ? store.board.groups.find((group) => group.id === payload.groupId)
    : undefined
  const [title, setTitle] = useState(existing?.title ?? "")
  const [nameError, setNameError] = useState("")
  const [formError, setFormError] = useState("")
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const error = nameError || formError

  function save(event: React.FormEvent) {
    event.preventDefault()
    setNameError("")
    setFormError("")
    if (!title.trim()) {
      setNameError("Enter a group name.")
      input.current?.focus()
      return
    }
    if (title.trim().length > MAX_TITLE) {
      setNameError(`Keep it to ${MAX_TITLE} characters or fewer.`)
      input.current?.focus()
      return
    }
    if (payload.groupId) {
      store.renameGroup(payload.groupId, title)
    } else if (!store.addGroup(title)) {
      setFormError("Couldn’t add this group. The board may have reached its limit.")
      return
    }
    onclose()
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={save}>
      <Field data-invalid={error ? true : undefined}>
        <FieldLabel htmlFor={id}>Group name</FieldLabel>
        <Input
          ref={input}
          id={id}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value)
            setNameError("")
            setFormError("")
          }}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          placeholder="Work"
        />
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" type="button" />}>Cancel</DialogClose>
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  )
}

export interface GroupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Kept through the close animation; null before the first open. */
  payload: GroupPayload | null
  finalFocus?: DialogFinalFocus
}

export function GroupDialog({ open, onOpenChange, payload, finalFocus }: GroupDialogProps) {
  const last = useRef<GroupPayload | null>(payload)
  if (payload) last.current = payload
  const current = last.current
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} finalFocus={finalFocus}>
        <div className="grid gap-1">
          <DialogTitle>{current?.groupId ? "Edit group" : "New group"}</DialogTitle>
          <DialogDescription>Groups keep related tiles together.</DialogDescription>
        </div>
        {current ? (
          <GroupForm
            key={current.groupId ?? "new"}
            payload={current}
            onclose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
