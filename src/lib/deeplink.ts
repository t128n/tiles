/**
 * Hash deeplinks for the tiles app: `#/<verb>/<noun>/<id>?<params>`.
 *
 * This module is the pure core: it parses a location hash into a DeepLink
 * union and builds a hash back from one. It never touches the DOM, the
 * history, or the board; App.svelte is the shell that applies a parsed
 * link and writes hashes as dialogs open and close. Unknown or malformed
 * hashes parse to null (for example a plain `#group-<id>` anchor) and the
 * shell ignores them.
 */
export const SETTINGS_SECTION_IDS = [
  "general",
  "appearance",
  "ai",
  "data",
  "about",
] as const;
export type SettingsSectionId = (typeof SETTINGS_SECTION_IDS)[number];

export const HELP_TOPIC_IDS = [
  "getting-started",
  "browser-setup",
  "keyboard",
  "your-data",
  "prompts",
] as const;
export type HelpTopicId = (typeof HELP_TOPIC_IDS)[number];

export function isSettingsSectionId(
  value: string,
): value is SettingsSectionId {
  return (SETTINGS_SECTION_IDS as readonly string[]).includes(value);
}

export function isHelpTopicId(value: string): value is HelpTopicId {
  return (HELP_TOPIC_IDS as readonly string[]).includes(value);
}

export type DeepLink =
  | { type: "board" }
  | { type: "settings"; section: SettingsSectionId }
  | { type: "help"; topic: HelpTopicId }
  | { type: "palette"; query: string }
  | { type: "add-link"; groupId?: string; folderId?: string }
  | { type: "add-folder"; groupId?: string }
  | { type: "add-group" }
  | { type: "add-bulk"; groupId?: string; seed?: string }
  | { type: "edit-group"; groupId: string }
  | { type: "edit-tile"; tileId: string };

function decodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function param(params: URLSearchParams, name: string): string | undefined {
  const value = params.get(name);
  return value ? value : undefined;
}

export function parseDeepLink(hash: string): DeepLink | null {
  if (hash === "" || hash === "#" || hash === "#/") return { type: "board" };
  if (!hash.startsWith("#/")) return null;

  const rest = hash.slice(2);
  const queryIndex = rest.indexOf("?");
  const path = queryIndex >= 0 ? rest.slice(0, queryIndex) : rest;
  const params = new URLSearchParams(
    queryIndex >= 0 ? rest.slice(queryIndex + 1) : "",
  );

  const segments: string[] = [];
  for (const raw of path.split("/")) {
    if (!raw) continue;
    const decoded = decodeSegment(raw);
    if (decoded === null) return null;
    segments.push(decoded);
  }
  if (segments.length === 0) return { type: "board" };

  const [first, second, third] = segments;

  if (first === "settings" && segments.length <= 2) {
    const section = second ?? "general";
    return isSettingsSectionId(section)
      ? { type: "settings", section }
      : null;
  }
  if (first === "help" && segments.length <= 2) {
    const topic = second ?? HELP_TOPIC_IDS[0];
    return isHelpTopicId(topic) ? { type: "help", topic } : null;
  }
  if (first === "palette" && segments.length === 1) {
    return { type: "palette", query: params.get("q") ?? "" };
  }
  if (first === "add" && segments.length === 2) {
    if (second === "link") {
      return {
        type: "add-link",
        groupId: param(params, "group"),
        folderId: param(params, "folder"),
      };
    }
    if (second === "folder") {
      return { type: "add-folder", groupId: param(params, "group") };
    }
    if (second === "group") return { type: "add-group" };
    if (second === "bulk") {
      return {
        type: "add-bulk",
        groupId: param(params, "group"),
        seed: param(params, "seed"),
      };
    }
    return null;
  }
  if (first === "edit" && segments.length === 3 && third) {
    if (second === "group") return { type: "edit-group", groupId: third };
    if (second === "tile") return { type: "edit-tile", tileId: third };
  }
  return null;
}

function queryString(entries: [string, string | undefined][]): string {
  const params = new URLSearchParams();
  for (const [name, value] of entries) {
    if (value) params.set(name, value);
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function buildDeepLink(link: DeepLink): string {
  switch (link.type) {
    case "board":
      return "#/";
    case "settings":
      return `#/settings/${link.section}`;
    case "help":
      return `#/help/${link.topic}`;
    case "palette":
      return `#/palette${queryString([["q", link.query]])}`;
    case "add-link":
      return `#/add/link${queryString([
        ["group", link.groupId],
        ["folder", link.folderId],
      ])}`;
    case "add-folder":
      return `#/add/folder${queryString([["group", link.groupId]])}`;
    case "add-group":
      return "#/add/group";
    case "add-bulk":
      return `#/add/bulk${queryString([
        ["group", link.groupId],
        ["seed", link.seed],
      ])}`;
    case "edit-group":
      return `#/edit/group/${encodeURIComponent(link.groupId)}`;
    case "edit-tile":
      return `#/edit/tile/${encodeURIComponent(link.tileId)}`;
  }
}
