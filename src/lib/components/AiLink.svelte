<script lang="ts">
  import { SparklesIcon } from "@lucide/svelte"
  import {
    aiProvider,
    buildAiLink,
    type PromptVariables,
  } from "../ai"
  import { getSettingsStore } from "../context"

  interface Props {
    /** knap template for this row; the settings hold the editable copy. */
    template: string
    variables: PromptVariables
  }

  let { template, variables }: Props = $props()

  const settings = getSettingsStore()

  let href = $state(
    aiProvider(settings.value.aiProvider).url ||
      "https://duckduckgo.com/?ia=chat",
  )
  let prompt = $state("")
  let copyPrompt = $state(false)
  let title = $state("TL;DR")
  let run = 0

  const provider = $derived(aiProvider(settings.value.aiProvider))
  const fallbackHref = $derived(
    provider.url || "https://duckduckgo.com/?ia=chat",
  )

  $effect(() => {
    const providerId = settings.value.aiProvider
    const customUrl = settings.value.aiCustomUrl
    const source = template
    const values = variables
    const current = ++run

    void buildAiLink({
      providerId,
      customUrl,
      template: source,
      variables: values,
    }).then((link) => {
      if (current !== run) return
      href = link.href || fallbackHref
      prompt = link.prompt
      copyPrompt = link.copyPrompt
      title = link.error
        ? `TL;DR — ${link.error}`
        : link.copyPrompt
          ? `TL;DR — copies the prompt and opens ${provider.label}`
          : `TL;DR — opens ${provider.label} with the prompt`
    })
  })

  function open(event: MouseEvent) {
    if (!copyPrompt) return
    event.preventDefault()
    window.open(href || fallbackHref, "_blank", "noreferrer")
    if (prompt) void navigator.clipboard?.writeText(prompt).catch(() => {})
  }
</script>

<a
  class="feed-meta-link feed-tldr"
  {href}
  {title}
  target="_blank"
  rel="noreferrer"
  onclick={open}
>
  <SparklesIcon aria-hidden="true" />
  TL;DR
</a>
