import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { PROMPTS, type Prompt } from "../../lib/prompts"

/** The agent prompts, each with a copy button and a collapsed preview. */
export function PromptList() {
  const [copied, setCopied] = useState("")
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy(prompt: Prompt) {
    try {
      await navigator.clipboard.writeText(prompt.text)
      setCopied(prompt.id)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(""), 1600)
    } catch {
      setCopied("")
    }
  }

  return (
    <>
      <div className="prompt-list grid gap-3.5">
        {PROMPTS.map((prompt) => (
          <article
            key={prompt.id}
            className="prompt-item grid gap-1.5 rounded-lg border bg-card p-3.5"
          >
            <div className="prompt-head flex items-start justify-between gap-3">
              <div className="prompt-copy grid gap-0.5">
                <h3 className="prompt-title m-0 text-[13px] font-semibold">
                  {prompt.title}
                </h3>
                <p className="prompt-description m-0 text-xs leading-snug text-muted-foreground">
                  {prompt.description}
                </p>
              </div>
              <Button variant="outline" onClick={() => copy(prompt)}>
                {copied === prompt.id ? "Copied" : "Copy"}
              </Button>
            </div>
            <details className="prompt-details group/details">
              <summary className="w-fit cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                Show prompt
              </summary>
              <pre className="prompt-text mt-2 max-h-65 overflow-auto rounded-md border bg-background p-2.5 font-mono text-[11px] leading-normal wrap-anywhere whitespace-pre-wrap text-foreground">
                {prompt.text}
              </pre>
            </details>
          </article>
        ))}
      </div>
      <span className="sr-only visually-hidden" aria-live="polite">
        {copied ? "Prompt copied to the clipboard." : ""}
      </span>
    </>
  )
}
