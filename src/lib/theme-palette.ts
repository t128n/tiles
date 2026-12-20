/**
 * Orbit-style palettes: four anchor colours, every other token derived.
 * `null` palette (in settings) means the built-in paper themes follow
 * the System/Light/Dark choice; a palette replaces that choice, and its
 * canvas colour decides the scheme for tokens the palette does not set.
 */

/** A colour as `#rrggbb` in lower case. */
export type HexColor = string & { readonly __brand: "HexColor" }

export interface Palette {
  /** Page and column background (`--background`). */
  canvas: HexColor
  /** Raised surfaces: cards, menus, popovers (`--card`, `--popover`). */
  panel: HexColor
  /** Selected navigation and hover fill (`--accent`). */
  selected: HexColor
  /** Primary actions and focus (`--primary`, `--ring`). */
  accent: HexColor
}

export interface PalettePreset {
  name: string
  palette: Palette
}

const hex = (value: string): HexColor => value as HexColor

export const PAPER_LIGHT: Palette = {
  canvas: hex("#faf9f5"),
  panel: hex("#f1efe8"),
  selected: hex("#ece9e0"),
  accent: hex("#141413"),
}

export const PAPER_DARK: Palette = {
  canvas: hex("#141413"),
  panel: hex("#262522"),
  selected: hex("#2a2927"),
  accent: hex("#faf9f5"),
}

const preset = (
  name: string,
  canvas: string,
  panel: string,
  selected: string,
  accent: string,
): PalettePreset => ({
  name,
  palette: { canvas: hex(canvas), panel: hex(panel), selected: hex(selected), accent: hex(accent) },
})

export const PALETTE_PRESETS: readonly PalettePreset[] = [
  { name: "Paper", palette: PAPER_LIGHT },
  { name: "Ink", palette: PAPER_DARK },
  preset("Porcelain", "#ffffff", "#f7f7f5", "#ebebe9", "#2383e2"),
  preset("Aubergine", "#ffffff", "#3f0e40", "#1164a3", "#ecb22e"),
  preset("Graphite", "#16171a", "#0e0f11", "#24252a", "#5e6ad2"),
  preset("Sky", "#ffffff", "#f6f8fc", "#d3e3fd", "#0b57d0"),
  preset("Midnight", "#1a2338", "#0f172a", "#2e4a7d", "#f2458f"),
  preset("Forest", "#1b2a25", "#12342b", "#2c6e57", "#f4b860"),
  preset("Ember", "#241816", "#3b1410", "#8f2d1f", "#ffb86b"),
  preset("Slate", "#353b45", "#2b3038", "#4a5361", "#6cc4f5"),
  preset("Blossom", "#fff7fa", "#fde8f1", "#f9c4dc", "#d61f69"),
]

const HEX_PATTERN = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i
const LIGHT_TEXT = "#ffffff"
const DARK_TEXT = "#171717"

/** A colour as `#rrggbb` in lower case, or `null` when not a hex colour. */
export function normalizeHex(text: string): HexColor | null {
  const match = HEX_PATTERN.exec(text.trim())
  if (!match) return null
  const digits = match[1].toLowerCase()
  return hex(
    `#${digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits}`,
  )
}

/** WCAG relative luminance of a `#rrggbb` colour. */
function luminance(color: string): number {
  const channel = (offset: number) => {
    const value = Number.parseInt(color.slice(offset, offset + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** WCAG contrast ratio of two colours, from 1 to 21. */
function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

/** White or near-black, whichever has more contrast on this background. */
export function readableOn(background: string): HexColor {
  return hex(
    contrast(LIGHT_TEXT, background) >= contrast(DARK_TEXT, background)
      ? LIGHT_TEXT
      : DARK_TEXT,
  )
}

/** `from` moved toward `to` by `amount` (0 to 1), channel by channel. */
function mix(from: string, to: string, amount: number): HexColor {
  const channel = (offset: number) => {
    const start = Number.parseInt(from.slice(offset, offset + 2), 16)
    const end = Number.parseInt(to.slice(offset, offset + 2), 16)
    return Math.round(start + (end - start) * amount)
      .toString(16)
      .padStart(2, "0")
  }
  return hex(`#${channel(1)}${channel(3)}${channel(5)}`)
}

/**
 * The accent as it shows on a surface. An accent too close to the surface
 * moves toward its text colour until it reaches 3:1 contrast.
 */
export function accentOn(surface: string, accent: string): HexColor {
  const text = readableOn(surface)
  let color = hex(accent)
  for (let step = 0; step < 8 && contrast(color, surface) < 3; step += 1) {
    color = mix(color, text, 0.15)
  }
  return color
}

/** `dark` or `light`: the scheme the palette's canvas reads as. */
export function schemeOf(palette: Palette): "light" | "dark" {
  return readableOn(palette.canvas) === LIGHT_TEXT ? "dark" : "light"
}

/** The palette as a code to share: `canvas,panel,selected,accent` hex colours. */
export function serializePalette(palette: Palette): string {
  return [palette.canvas, palette.panel, palette.selected, palette.accent].join(",")
}

/**
 * Reads a shared code: hex colours separated by commas or spaces, `#`
 * optional. Three colours are canvas, panel and accent; the selected
 * colour is then a light tint of the panel toward its text colour.
 * `null` when the text is not a code.
 */
export function parsePalette(code: string): Palette | null {
  const colors = code
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(normalizeHex)
  if (colors.length !== 3 && colors.length !== 4) return null
  if (colors.some((color) => color === null)) return null
  const [canvas, panel, third, accent] = colors as HexColor[]
  if (colors.length === 4) {
    return { canvas, panel, selected: third, accent: accent as HexColor }
  }
  return {
    canvas,
    panel,
    selected: mix(panel, readableOn(panel), 0.12),
    accent: third,
  }
}

/** Reads a stored palette value (object or share code); `null` when unusable. */
export function readPalette(value: unknown): Palette | null {
  if (typeof value === "string") return value ? parsePalette(value) : null
  if (!value || typeof value !== "object") return null
  const candidate = value as Partial<Palette>
  const entries = ["canvas", "panel", "selected", "accent"] as const
  const palette = {} as Palette
  for (const key of entries) {
    const raw = candidate[key]
    const color = typeof raw === "string" ? normalizeHex(raw) : null
    if (!color) return null
    palette[key] = color
  }
  return palette
}

/** A palette's preset name, or `Your colors` when it matches no preset. */
export function paletteName(palette: Palette): string {
  const code = serializePalette(palette)
  return (
    PALETTE_PRESETS.find((item) => serializePalette(item.palette) === code)
      ?.name ?? "Your colors"
  )
}

// srgb, not oklch: the achromatic text colour has a powerless oklch hue,
// which contaminates mixed surfaces toward red (mauve/brown casts).
const tint = (text: string, surface: string, percent: number) =>
  `color-mix(in srgb, ${text} ${percent}%, ${surface})`

/**
 * The shadcn tokens a palette sets on `:root`; every other token (destructive,
 * charts, success, warning) is left to the base scheme, whose `.dark` class
 * follows `schemeOf`. The fill accent (`--primary`) stays as chosen, with its
 * contrast text derived; the accent used as a focus ring is first moved until
 * it reads on the canvas. Raised surfaces (`--card`, `--popover`, the sidebar)
 * take only part of the panel colour, so a strong panel (Aubergine plum)
 * tints them instead of owning them, and the soft selected colour
 * (`--accent`, the hover and selected fill) is blended toward the canvas
 * until canvas text stays readable on it.
 *
 * Mapping: canvas -> background; panel -> card, popover, sidebar; selected ->
 * accent, sidebar-accent; accent -> primary, sidebar-primary, ring.
 */
export function paletteVariables(palette: Palette): Record<string, string> {
  const text = readableOn(palette.canvas)
  const accentText = accentOn(palette.canvas, palette.accent)
  const raised = mix(palette.panel, mix(palette.canvas, text, 0.09), 0.65)
  let soft = mix(palette.selected, palette.canvas, 0.55)
  for (let step = 0; step < 8 && contrast(soft, text) < 3; step += 1) {
    soft = mix(soft, palette.canvas, 0.2)
  }
  const fillText = readableOn(palette.accent)
  const border = `color-mix(in srgb, ${text} 14%, transparent)`
  const subtle = tint(text, palette.canvas, 8)
  return {
    "--background": palette.canvas,
    "--foreground": text,
    "--card": raised,
    "--card-foreground": text,
    "--popover": raised,
    "--popover-foreground": text,
    "--primary": palette.accent,
    "--primary-foreground": fillText,
    "--secondary": subtle,
    "--secondary-foreground": text,
    "--muted": subtle,
    "--muted-foreground": tint(text, palette.canvas, 66),
    "--accent": soft,
    "--accent-foreground": text,
    "--border": border,
    "--input": `color-mix(in srgb, ${text} 24%, transparent)`,
    "--ring": accentText,
    "--sidebar": palette.canvas,
    "--sidebar-foreground": text,
    "--sidebar-primary": palette.accent,
    "--sidebar-primary-foreground": fillText,
    "--sidebar-accent": soft,
    "--sidebar-accent-foreground": text,
    "--sidebar-border": border,
    "--sidebar-ring": accentText,
  }
}

/** Every variable `paletteVariables` can set, for whole-replace clearing. */
export const PALETTE_VAR_NAMES: readonly string[] = Object.keys(
  paletteVariables(PAPER_LIGHT),
)
