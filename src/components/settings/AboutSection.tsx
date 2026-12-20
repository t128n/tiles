import { cn } from "cn"

import { Button } from "@/components/ui/button"
import type { PwaStore } from "../../lib/pwa.store"
import type { UpdatesStore } from "../../lib/updates.store"
import { useStore } from "../../lib/useStore"
import { formatBuiltAt } from "../../lib/version"
import {
  RowActions,
  RowDescription,
  RowLabel,
  RowText,
  SettingsCard,
} from "./rows"

function updateStatusText(pwa: PwaStore, updates: UpdatesStore): string {
  if (!pwa.isProduction) {
    return "Development build; the service worker is not active."
  }
  if (updates.state === "checking") return "Checking for updates…"
  if (updates.available) return "Updating in the background…"
  if (updates.state === "error") {
    return `Couldn't check for updates: ${updates.error ?? "unknown error"}`
  }
  if (updates.state === "current") return "Up to date."
  return "Not checked yet."
}

/** Version, build and the manual update check, which only forces a check. */
export function AboutSection({
  show,
  pwa,
  updates,
}: {
  show: (...terms: string[]) => boolean
  pwa: PwaStore
  updates: UpdatesStore
}) {
  useStore(pwa)
  useStore(updates)
  const builtAt = formatBuiltAt(updates.local.builtAt)
  const remoteBuiltAt = formatBuiltAt(updates.remote?.builtAt)
  const checking = updates.state === "checking"

  return (
    <SettingsCard>
      {show("version", "update", "build") && (
        <div className="settings-row flex items-center justify-between gap-4 py-3.5">
          <RowText>
            <RowLabel>Version</RowLabel>
            <RowDescription>
              v{updates.local.version} · build {updates.local.buildId.slice(0, 7)}
              {builtAt ? ` · ${builtAt}` : ""}
            </RowDescription>
            <span
              className={cn(
                "settings-update-status inline-flex items-center gap-1.5 text-xs text-muted-foreground",
                checking && "is-checking",
                updates.state === "available" && "is-available",
                updates.state === "error" && "is-error text-destructive",
              )}
              role="status"
            >
              <span
                className={cn(
                  "settings-update-dot size-1.5 rounded-full bg-muted-foreground/60",
                  checking && "animate-pulse",
                  updates.state === "available" && "bg-primary",
                  updates.state === "current" && "bg-success",
                  updates.state === "error" && "bg-destructive",
                )}
                aria-hidden="true"
              />
              {updateStatusText(pwa, updates)}
            </span>
            {updates.remote && (
              <RowDescription>
                Remote v{updates.remote.version} · build{" "}
                {updates.remote.buildId.slice(0, 7)}
                {remoteBuiltAt ? ` · ${remoteBuiltAt}` : ""}
              </RowDescription>
            )}
          </RowText>
          {pwa.isProduction && (
            <RowActions>
              <Button
                onClick={() => void updates.check({ force: true })}
                disabled={checking}
              >
                {checking ? "Checking…" : "Check for updates"}
              </Button>
            </RowActions>
          )}
        </div>
      )}

      {show("offline", "cache", "service worker") && (
        <div className="settings-row flex items-center justify-between gap-4 py-3.5">
          <RowText>
            <RowLabel>Offline use</RowLabel>
            <RowDescription>
              {pwa.isProduction
                ? pwa.offlineReady
                  ? "The app shell is cached for offline use."
                  : "The app shell is cached after the first visit."
                : "Available in a production build."}
            </RowDescription>
          </RowText>
        </div>
      )}
    </SettingsCard>
  )
}
