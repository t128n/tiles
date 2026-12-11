/** What the palette should do with the current query. */
export type SearchResolution =
  | { kind: "navigate"; href: string; hint: string | null }
  | { kind: "copy"; value: string; hint: string }
