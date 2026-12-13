<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button"
  import { DialogClose } from "@ui-sdk/svelte/dialog"
  import { Field, FieldError, FieldLabel } from "@ui-sdk/svelte/field"
  import { Input, createInputController } from "@ui-sdk/svelte/input"
  import { MAX_TITLE } from "../board"
  import { getBoardStore } from "../context"
  import type { GroupPayload } from "../types"

  interface Props {
    payload: GroupPayload
    onclose: () => void
  }

  let { payload, onclose }: Props = $props()

  const store = getBoardStore()
  const existing = $derived(
    payload.groupId
      ? store.board.groups.find((group) => group.id === payload.groupId)
      : undefined,
  )

  // svelte-ignore state_referenced_locally
  let title = $state(existing?.title ?? "")
  let nameError = $state("")
  let formError = $state("")

  const nameInput = createInputController()

  function save(event: SubmitEvent) {
    event.preventDefault()
    nameError = ""
    formError = ""
    if (!title.trim()) {
      nameError = "Enter a group name."
      nameInput.focus()
      return
    }
    if (title.trim().length > MAX_TITLE) {
      nameError = `Keep it to ${MAX_TITLE} characters or fewer.`
      nameInput.focus()
      return
    }
    if (payload.groupId) {
      store.renameGroup(payload.groupId, title)
    } else if (!store.addGroup(title)) {
      formError =
        "Couldn’t add this group. The board may have reached its limit."
      return
    }
    onclose()
  }
</script>

<form class="dialog-form" novalidate onsubmit={save}>
  <Field invalid={nameError || formError ? true : undefined}>
    <FieldLabel>Group name</FieldLabel>
    <Input
      controller={nameInput}
      value={title}
      onValueChange={(value) => {
        title = value
        nameError = ""
        formError = ""
      }}
      autocomplete="off"
      placeholder="Work"
    />
    {#if nameError}
      <FieldError match>{nameError}</FieldError>
    {:else if formError}
      <FieldError match>{formError}</FieldError>
    {/if}
  </Field>

  <div class="dialog-footer">
    <DialogClose class="text-button">Cancel</DialogClose>
    <Button type="submit" class="button primary">Save</Button>
  </div>
</form>
