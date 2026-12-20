import { useId } from "react"

import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  AI_PROVIDERS,
  DEFAULT_AI_PROMPTS,
  PROMPT_VARIABLES,
  PROMPT_VARIABLES_BY_STREAM,
  aiProvider,
  customDeepLinkError,
  validateAiPrompt,
  type AiPrompts,
} from "../../lib/ai"
import { useSettingsStore } from "../../lib/context"
import { useStore } from "../../lib/useStore"
import { RowActions, SettingsCard, SettingsRow } from "./rows"
import { SelectControl } from "./select-control"

const PROVIDER_ITEMS = AI_PROVIDERS.map((item) => ({
  value: item.id,
  label: item.label,
}))

const PROMPT_ROWS: { key: keyof AiPrompts; label: string }[] = [
  { key: "hn", label: "Hacker News" },
  { key: "repo", label: "New repository" },
  { key: "release", label: "Release" },
]

const PROMPT_FIELD = "settings-row settings-row-prompt flex flex-col items-stretch gap-2.5 py-3.5"
const LABEL = "settings-row-label text-sm font-medium"
const DESCRIPTION = "settings-row-description text-xs"
const ERROR = "settings-import-error text-xs"

function PromptField({
  promptKey,
  label,
  show,
}: {
  promptKey: keyof AiPrompts
  label: string
  show: (...terms: string[]) => boolean
}) {
  const settings = useStore(useSettingsStore())
  const id = useId()
  const errorId = useId()
  if (!show("prompt", "template", "variables", "knap", "structured")) return null

  const template = settings.value.aiPrompts[promptKey]
  const promptError = validateAiPrompt(promptKey, template)
  const empty = !template.trim()
  const invalid = Boolean(promptError) || empty

  // Prompts save as they are typed, like the custom deep link, so an invalid
  // template warns inline below instead of blocking or reverting the text;
  // buildAiLink repeats the check so a TL;DR never sends it with holes.
  function update(value: string) {
    settings.update({
      aiPrompts: { ...settings.value.aiPrompts, [promptKey]: value },
    })
  }

  return (
    <Field className={PROMPT_FIELD} data-invalid={invalid ? true : undefined}>
      <div className="settings-row-text flex flex-col gap-0.5">
        <FieldLabel htmlFor={id} className={LABEL}>
          {label} prompt
        </FieldLabel>
        <FieldDescription className={DESCRIPTION}>
          knap template for the TL;DR link. Variables:{" "}
          {PROMPT_VARIABLES_BY_STREAM[promptKey].join(", ")}.
        </FieldDescription>
      </div>
      <Textarea
        id={id}
        className="settings-prompt-input min-h-24 w-full font-mono text-xs leading-normal whitespace-pre-wrap"
        value={template}
        onChange={(event) => update(event.target.value)}
        rows={8}
        spellCheck={false}
        aria-label={`${label} prompt`}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? errorId : undefined}
      />
      {empty ? (
        <>
          <FieldError id={errorId} className={ERROR}>
            Template is empty. TL;DR links will show an empty-template error.
          </FieldError>
          <RowActions>
            <Button
              variant="outline"
              onClick={() => update(DEFAULT_AI_PROMPTS[promptKey])}
            >
              Reset to default
            </Button>
          </RowActions>
        </>
      ) : promptError ? (
        <FieldError id={errorId} className={ERROR}>
          {promptError}
        </FieldError>
      ) : null}
    </Field>
  )
}

export function AiSection({
  show,
}: {
  show: (...terms: string[]) => boolean
}) {
  const settings = useStore(useSettingsStore())
  const urlId = useId()
  const urlErrorId = useId()
  const provider = aiProvider(settings.value.aiProvider)
  const customUrlError = customDeepLinkError(
    settings.value.aiProvider,
    settings.value.aiCustomUrl,
  )

  return (
    <SettingsCard>
      {show(
        "provider",
        "duck.ai",
        "chatgpt",
        "claude",
        "gemini",
        "mistral",
        "perplexity",
        "grok",
        "copilot",
      ) && (
        <SettingsRow label="Provider" description={provider.note}>
          <SelectControl
            label="AI provider"
            items={PROVIDER_ITEMS}
            value={settings.value.aiProvider}
            onValueChange={(value) => settings.update({ aiProvider: value })}
          />
        </SettingsRow>
      )}

      {settings.value.aiProvider === "custom" &&
        show("deep link", "custom", "url") && (
          <Field
            className={PROMPT_FIELD}
            data-invalid={customUrlError ? true : undefined}
          >
            <div className="settings-row-text flex flex-col gap-0.5">
              <FieldLabel htmlFor={urlId} className={LABEL}>
                Custom deep link
              </FieldLabel>
              <FieldDescription className={DESCRIPTION}>
                Put <code>{"{{ prompt }}"}</code> where the encoded prompt goes,
                for example <code>{"https://example.com/?q={{ prompt }}"}</code>.
              </FieldDescription>
            </div>
            <Input
              id={urlId}
              className="settings-control settings-prompt-input w-full"
              value={settings.value.aiCustomUrl}
              onChange={(event) =>
                settings.update({ aiCustomUrl: event.target.value })
              }
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://example.com/?q={{ prompt }}"
              aria-label="Custom deep link"
              aria-invalid={customUrlError ? true : undefined}
              aria-describedby={customUrlError ? urlErrorId : undefined}
            />
            {customUrlError && (
              <FieldError id={urlErrorId} className={ERROR}>
                {customUrlError}
              </FieldError>
            )}
          </Field>
        )}

      {PROMPT_ROWS.map((row) => (
        <PromptField key={row.key} promptKey={row.key} label={row.label} show={show} />
      ))}

      {show("variables", "template", "knap") && (
        <div className={PROMPT_FIELD}>
          <div className="settings-row-text flex flex-col gap-0.5">
            <span className={LABEL}>Variables</span>
            <span className="settings-row-description text-xs text-muted-foreground">
              {PROMPT_VARIABLES.map((variable) => variable.name).join(", ")}
            </span>
          </div>
          <RowActions>
            <Button
              variant="outline"
              onClick={() =>
                settings.update({ aiPrompts: { ...DEFAULT_AI_PROMPTS } })
              }
            >
              Reset prompts
            </Button>
          </RowActions>
        </div>
      )}
    </SettingsCard>
  )
}
