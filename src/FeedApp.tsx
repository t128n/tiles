import { useEffect, useState } from "react"
import { ActivityFeed } from "@/components/feed/ActivityFeed"
import { SettingsProvider } from "@/lib/context"
import { createPwaStore } from "@/lib/pwa.store"
import { createSettingsStore, type SettingsStore } from "@/lib/settings.store"
import { createUpdatesStore } from "@/lib/updates.store"

export interface FeedAppProps {
  settings?: SettingsStore
}

/**
 * The installable feed-only app at /tiles/app/feed/: the Hacker News and
 * GitHub streams without the board. It shares the app's service worker,
 * settings and feed caches, and updates silently like the dashboard.
 */
export default function FeedApp({ settings: providedSettings }: FeedAppProps) {
  const [settings] = useState(() => providedSettings ?? createSettingsStore())
  const [updates] = useState(() => createUpdatesStore({ runtime: createPwaStore() }))

  useEffect(() => updates.attach(), [updates])

  return (
    <SettingsProvider store={settings}>
      <div className="h-dvh overflow-hidden max-[699px]:h-auto max-[699px]:overflow-visible">
        <h1 className="sr-only">tiles feed</h1>
        <main className="grid h-full w-full grid-cols-2 grid-rows-[minmax(0,1fr)] items-stretch gap-7 max-[699px]:h-auto max-[699px]:grid-cols-1 max-[699px]:grid-rows-none min-[701px]:[&>section:first-child]:ps-7">
          <ActivityFeed />
        </main>
      </div>
    </SettingsProvider>
  )
}
