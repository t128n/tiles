<script lang="ts">
  import { command } from "@ui-sdk/core/command"
  import { createParts } from "@ui-sdk/svelte/primitive"
  import "rich-input"
  import {
    attachRichInputMediator,
    hideRichInputSuggestions,
  } from "../richMediator"

  interface Props {
    id?: string
    "aria-label": string
    placeholder?: string
    groups: string[]
    hosts: string[]
    folders: string[]
    /** Deeplink palette-request nonce: changes only on external requests, never on typing. */
    syncKey?: number
  }

  let {
    id,
    "aria-label": ariaLabel,
    placeholder,
    groups,
    hosts,
    folders,
    syncKey,
  }: Props = $props()

  // The Command field, rendered as a <rich-input> instead of a bare input:
  // same query state, highlight and keyboard behaviour, plus rich-input's
  // keyword autocomplete and highlighting in its shadow tree.
  const { Input: RichCommandInput } = createParts(command, {
    input: "rich-input",
  })

  // <rich-input> takes focus through its own focus() override (delegated to
  // the shadow input), which ui-sdk's dev check cannot see: it only accepts
  // natively focusable tags for a "native"-focus slot. The focus string is
  // otherwise inert here, so declare the slot "tab-stop" (host carries
  // tabindex="-1" below) instead of warning on every mount.
  ;(command.slots.input as { focus: string }).focus = "tab-stop"

  let wrap = $state<HTMLDivElement | null>(null)

  $effect(() => {
    const el = wrap?.querySelector<HTMLElement>("rich-input")
    if (!el) return
    return attachRichInputMediator(el)
  })

  // An external deeplink query replaces the field text programmatically, so
  // rich-input never fires `input` for the mediator to reconcile against:
  // dismiss any suggestion popover left over from the previous query. Typing,
  // which replaces the hash without a new request nonce, is unaffected.
  $effect(() => {
    if (syncKey === undefined) return
    const el = wrap?.querySelector<HTMLElement>("rich-input")
    if (el) hideRichInputSuggestions(el)
  })

  // <datalist label> is rich-input config, not standard HTML.
  const labelled =
    (label: string) =>
    (el: HTMLElement) => {
      el.setAttribute("label", label)
    }
</script>

<div bind:this={wrap} class="palette-search-input">
  <RichCommandInput id={id} aria-label={ariaLabel} {placeholder} tabindex="-1">
    <datalist id="in" {@attach labelled("Group")}>
      {#each groups as group (group)}
        <option value={group}></option>
      {/each}
    </datalist>
    <datalist id="host" {@attach labelled("Host")}>
      {#each hosts as host (host)}
        <option value={host}></option>
      {/each}
    </datalist>
    <datalist id="folder" {@attach labelled("Folder")}>
      {#each folders as folder (folder)}
        <option value={folder}></option>
      {/each}
    </datalist>
  </RichCommandInput>
</div>
