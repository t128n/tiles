import { useEffect, useState } from "react"
import { SparklesIcon } from "lucide-react"
import {
  aiLinkTitle,
  aiProvider,
  buildAiLink,
  type PromptVariables,
} from "@/lib/ai"
import { useSettingsStore } from "@/lib/context"
import { useStore } from "@/lib/useStore"

interface AiLinkProps {
  /** knap template for this row; the settings hold the editable copy. */
  template: string
  variables: PromptVariables
}

const DEFAULT_HREF = "https://duckduckgo.com/?ia=chat"

export function AiLink({ template, variables }: AiLinkProps) {
  const settings = useStore(useSettingsStore())
  const { aiProvider: providerId, aiCustomUrl: customUrl } = settings.value
  const provider = aiProvider(providerId)
  const fallbackHref = provider.url || DEFAULT_HREF

  const [link, setLink] = useState({
    href: fallbackHref,
    prompt: "",
    copyPrompt: false,
    title: "TL;DR",
  })

  // `variables` is a fresh object every render; key the effect on its content.
  const variablesKey = JSON.stringify(variables)
  useEffect(() => {
    let current = true
    void buildAiLink({ providerId, customUrl, template, variables }).then(
      (built) => {
        if (!current) return
        setLink({
          href: built.href || fallbackHref,
          prompt: built.prompt,
          copyPrompt: built.copyPrompt,
          title: aiLinkTitle(built, provider),
        })
      },
    )
    return () => {
      current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerId, customUrl, template, variablesKey])

  function open(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!link.copyPrompt) return
    event.preventDefault()
    window.open(link.href || fallbackHref, "_blank", "noreferrer")
    if (link.prompt) void navigator.clipboard?.writeText(link.prompt).catch(() => {})
  }

  return (
    <a
      className="feed-meta-link feed-tldr inline-flex items-center gap-[3px] text-foreground no-underline hover:underline hover:underline-offset-2"
      href={link.href}
      title={link.title}
      target="_blank"
      rel="noreferrer"
      onClick={open}
    >
      <SparklesIcon aria-hidden="true" className="size-3" />
      TL;DR
    </a>
  )
}
