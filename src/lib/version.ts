export const localVersion = {
  version: __TILES_VERSION__,
  buildId: __TILES_BUILD__,
  builtAt: __TILES_BUILT_AT__,
}

export interface RemoteVersion {
  version: string
  buildId: string
  builtAt?: string
}

const builtAtFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

/** "11 Dec 2026 at 14:32", or null when an older build has no date. */
export function formatBuiltAt(value?: string | null): string | null {
  if (!value) return null
  const time = Date.parse(value)
  if (!Number.isFinite(time)) return null
  return builtAtFormatter.format(time).replace(",", " at")
}

export async function fetchRemoteVersion(): Promise<RemoteVersion | null> {
  const response = await fetch(
    `${import.meta.env.BASE_URL}version.json?t=${Date.now()}`,
    { cache: "no-store" },
  )
  if (!response.ok) {
    throw new Error(`Version check returned ${response.status}.`)
  }
  const value: unknown = await response.json()
  if (
    !value ||
    typeof value !== "object" ||
    typeof (value as RemoteVersion).version !== "string" ||
    typeof (value as RemoteVersion).buildId !== "string"
  ) {
    throw new Error("The remote version file is invalid.")
  }
  return value as RemoteVersion
}
