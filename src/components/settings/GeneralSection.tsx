import { useId, useState } from "react"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useSettingsStore } from "../../lib/context"
import {
  GITHUB_OWNER_LIMIT,
  addGithubOwners,
} from "../../lib/settings.store"
import { SEARCH_ENGINES, type SearchEngine } from "../../lib/url"
import { useStore } from "../../lib/useStore"
import { SettingsCard, SettingsRow } from "./rows"
import { SelectControl } from "./select-control"

const ENGINE_ITEMS = SEARCH_ENGINES.map((engine) => ({
  value: engine.value,
  label: engine.label,
}))

const LINK_TARGETS = [
  { value: "same", label: "Same tab" },
  { value: "new", label: "New tab" },
]

/** `show` filters rows by the settings search; owner input state resets on close. */
export function GeneralSection({
  show,
  ownerInput,
  onOwnerInput,
  ownerError,
  onOwnerError,
}: {
  show: (...terms: string[]) => boolean
  ownerInput: string
  onOwnerInput: (value: string) => void
  ownerError: string | null
  onOwnerError: (value: string | null) => void
}) {
  const settings = useStore(useSettingsStore())
  const ownersId = useId()
  const errorId = useId()
  const owners = settings.value.githubOwners

  function commitAddOwners() {
    const result = addGithubOwners(owners, ownerInput)
    if (result.added.length > 0) {
      settings.update({ githubOwners: result.owners })
    }
    onOwnerError(result.error)
    if (!result.error) {
      onOwnerInput("")
    } else if (result.added.length > 0) {
      // Partial add: keep only the rejected candidates in the field, so the
      // error still refers to visible, editable text. Added handles are
      // already in the list and its chips. Consume one matching candidate
      // per added handle, so a repeated token stays when it was rejected
      // as a duplicate of the copy that was added.
      const added = [...result.added]
      const kept = ownerInput
        .split(/[\s,]+/)
        .map((entry) => entry.trim())
        .filter(Boolean)
        .filter((candidate) => {
          const index = added.findIndex(
            (entry) => entry.toLowerCase() === candidate.toLowerCase(),
          )
          if (index >= 0) {
            added.splice(index, 1)
            return false
          }
          return true
        })
      if (kept.length > 0) onOwnerInput(kept.join(", "))
    }
  }

  function removeOwner(owner: string) {
    settings.update({ githubOwners: owners.filter((item) => item !== owner) })
    onOwnerError(null)
  }

  return (
    <SettingsCard>
      {show("search engine", "google", "duckduckgo", "brave") && (
        <SettingsRow
          label="Search engine"
          description="Used when a search term is not a URL."
        >
          <SelectControl
            label="Search engine"
            items={ENGINE_ITEMS}
            value={settings.value.searchEngine}
            onValueChange={(value) =>
              settings.update({ searchEngine: value as SearchEngine })
            }
          />
        </SettingsRow>
      )}

      {show("links", "new tab", "same tab", "target") && (
        <SettingsRow
          label="Links open in"
          description="Applies to tiles, folders and feed items."
        >
          <SelectControl
            label="Links open in"
            items={LINK_TARGETS}
            value={settings.value.openLinksInNewTab ? "new" : "same"}
            onValueChange={(value) =>
              settings.update({ openLinksInNewTab: value === "new" })
            }
          />
        </SettingsRow>
      )}

      {show("github", "owners", "users", "organisations") && (
        <div className="settings-row settings-row-owners flex flex-col gap-2.5 py-3.5">
          <Field
            className="settings-owners-field gap-2"
            data-invalid={ownerError ? true : undefined}
          >
            <div className="settings-owners-header flex flex-col gap-0.5">
              <FieldLabel
                htmlFor={ownersId}
                className="settings-row-label text-sm font-medium"
              >
                GitHub owners
              </FieldLabel>
              <FieldDescription className="settings-row-description text-xs">
                Users or organisations the GitHub stream follows ({owners.length}/
                {GITHUB_OWNER_LIMIT}).
              </FieldDescription>
            </div>
            <div className="settings-owners-input-row flex items-center gap-2">
              <Input
                id={ownersId}
                className="settings-control min-w-0 flex-1"
                value={ownerInput}
                onChange={(event) => {
                  onOwnerInput(event.target.value)
                  if (ownerError) onOwnerError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault()
                    // Match the disabled Add button at the cap:
                    // Enter is a no-op there, not a submit+error.
                    if (owners.length < GITHUB_OWNER_LIMIT) commitAddOwners()
                  }
                }}
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="vercel-labs, anomalyco, anthropics, openai"
                aria-invalid={ownerError ? true : undefined}
                aria-describedby={ownerError ? errorId : undefined}
              />
              <Button
                variant="outline"
                disabled={owners.length >= GITHUB_OWNER_LIMIT}
                onClick={commitAddOwners}
              >
                Add
              </Button>
            </div>
            {ownerError && (
              <FieldError id={errorId} className="settings-import-error text-xs">
                {ownerError}
              </FieldError>
            )}
          </Field>
          {owners.length > 0 && (
            <ul
              className="settings-owner-chips m-0 flex list-none flex-wrap gap-1.5 p-0"
              aria-label="Configured GitHub owners"
            >
              {owners.map((owner) => (
                <li
                  key={owner}
                  className="settings-owner-chip inline-flex h-7 items-center gap-0.5 rounded-md border bg-card py-0 pr-1 pl-2.5 text-xs leading-none"
                >
                  <span>{owner}</span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="icon-button"
                    aria-label={`Remove ${owner}`}
                    onClick={() => removeOwner(owner)}
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </SettingsCard>
  )
}

export function useOwnerDraft() {
  const [ownerInput, setOwnerInput] = useState("")
  const [ownerError, setOwnerError] = useState<string | null>(null)
  return { ownerInput, setOwnerInput, ownerError, setOwnerError }
}
