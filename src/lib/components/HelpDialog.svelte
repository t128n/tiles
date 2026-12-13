<script lang="ts">
  import {
    BotIcon,
    BookOpenIcon,
    DatabaseIcon,
    KeyboardIcon,
    MonitorIcon,
    XIcon,
  } from "@lucide/svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import { useShortcut } from "@ui-sdk/svelte/shortcuts"
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
    type DialogController,
    type DialogFinalFocus,
  } from "@ui-sdk/svelte/dialog"
  import { captureDialogReturnFocus } from "../dialogFocus"
  import { HELP_DOCS } from "../help"
  import type { HelpRequest } from "../context"
  import { isHelpTopicId, type HelpTopicId } from "../deeplink"
  import PromptList from "./PromptList.svelte"

  interface Props {
    controller: DialogController
    finalFocus?: DialogFinalFocus
    request?: HelpRequest | null
    onOpenChange?: (open: boolean, topic: string) => void
    onTopicChange?: (topic: HelpTopicId) => void
  }

  let {
    controller,
    finalFocus,
    request = null,
    onOpenChange,
    onTopicChange,
  }: Props = $props()

  const topics = [
    ...HELP_DOCS.map((doc) => ({
      id: doc.id,
      title: doc.title,
      html: doc.html,
    })),
    { id: "prompts", title: "Agent prompts", html: "" },
  ]

  let active = $state(topics[0].id)
  let pane: HTMLDivElement | undefined = $state()

  $effect(() => {
    const topic = active
    if (!topic || !pane) return
    pane.scrollTop = 0
  })

  const current = $derived(
    topics.find((topic) => topic.id === active) ?? topics[0],
  )

  function choose(topic: HelpTopicId) {
    active = topic
    if (controller.isOpen()) onTopicChange?.(topic)
  }

  $effect(() => {
    if (request && isHelpTopicId(request.topic)) active = request.topic
  })

  const toggle = () => {
    if (controller.isOpen()) {
      controller.close()
    } else {
      captureDialogReturnFocus("help")
      controller.open()
    }
  }

  useShortcut("mod+?", toggle, { description: "Help" })
  useShortcut("mod+shift+?", toggle, { description: "Help" })
  useShortcut("alt+?", toggle, { description: "Help" })
  useShortcut("alt+shift+?", toggle, { description: "Help" })
</script>

<Dialog {controller} onOpenChange={(open) => onOpenChange?.(open, active)}>
  <DialogBackdrop />
  <DialogContent class="dialog panel-dialog" {finalFocus}>
    <div class="panel-shell">
      <aside class="panel-nav">
        <DialogTitle class="panel-nav-title">Help</DialogTitle>

        <nav class="panel-nav-list" aria-label="Help topics">
          <p class="panel-nav-group">Guide</p>
          <Button
            class="panel-nav-item"
            aria-current={active === "getting-started" ? "page" : undefined}
            onclick={() => choose("getting-started")}
          >
            <BookOpenIcon aria-hidden="true" />
            Getting started
          </Button>
          <Button
            class="panel-nav-item"
            aria-current={active === "browser-setup" ? "page" : undefined}
            onclick={() => choose("browser-setup")}
          >
            <MonitorIcon aria-hidden="true" />
            Browser setup
          </Button>
          <Button
            class="panel-nav-item"
            aria-current={active === "keyboard" ? "page" : undefined}
            onclick={() => choose("keyboard")}
          >
            <KeyboardIcon aria-hidden="true" />
            Keyboard
          </Button>
          <Button
            class="panel-nav-item"
            aria-current={active === "your-data" ? "page" : undefined}
            onclick={() => choose("your-data")}
          >
            <DatabaseIcon aria-hidden="true" />
            Your data
          </Button>

          <p class="panel-nav-group">For agents</p>
          <Button
            class="panel-nav-item"
            aria-current={active === "prompts" ? "page" : undefined}
            onclick={() => choose("prompts")}
          >
            <BotIcon aria-hidden="true" />
            Agent prompts
          </Button>
        </nav>
      </aside>

      <section class="panel-pane" aria-label={current.title}>
        <header class="panel-pane-header">
          <h2 class="panel-pane-title">{current.title}</h2>
          <DialogClose class="icon-button panel-close" aria-label="Close help">
            <XIcon aria-hidden="true" />
          </DialogClose>
        </header>

        <div class="panel-pane-body" bind:this={pane}>
          {#if active === "prompts"}
            <p class="help-lede">
              Copy the prompt into an agent session. It reads your local browser
              history with shell commands and ends with a tiles Markdown board
              that you paste into Add links yourself.
            </p>
            <PromptList />
          {:else}
            <article class="help-doc">{@html current.html}</article>
          {/if}
        </div>
      </section>
    </div>
  </DialogContent>
</Dialog>
