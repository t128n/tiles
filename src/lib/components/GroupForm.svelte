<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button"
  import { DialogClose } from "@ui-sdk/svelte/dialog"
  import { Field, FieldError, FieldLabel } from "@ui-sdk/svelte/field"
  import { Input } from "@ui-sdk/svelte/input"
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
  let formError = $state("")

  function save(event: SubmitEvent) {
    event.preventDefault()
    formError = ""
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

<form class="dialog-form" onsubmit={save}>
  <Field invalid={formError ? true : undefined}>
    <FieldLabel>Group name</FieldLabel>
    <Input
      value={title}
      onValueChange={(value) => {
        title = value
        formError = ""
      }}
      required
      maxlength={120}
      autocomplete="off"
      placeholder="Work"
    />
    {#if formError}
      <FieldError match>{formError}</FieldError>
    {/if}
  </Field>

  <div class="dialog-footer">
    <DialogClose class="text-button">Cancel</DialogClose>
    <Button type="submit" class="button primary">Save</Button>
  </div>
</form>
