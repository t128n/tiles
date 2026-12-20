import { useState } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useSettingsStore } from "../../lib/context"
import type { Theme } from "../../lib/settings.store"
import {
  PALETTE_PRESETS,
  PAPER_DARK,
  PAPER_LIGHT,
  normalizeHex,
  paletteName,
  parsePalette,
  readableOn,
  serializePalette,
  type Palette,
} from "../../lib/theme-palette"
import { useStore } from "../../lib/useStore"
import { RowDescription, RowLabel, RowText, SettingsCard, SettingsRow } from "./rows"
import { SelectControl } from "./select-control"

const THEMES = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
]

const PALETTE_FIELDS: {
  key: keyof Palette
  label: string
  description: string
}[] = [
  { key: "canvas", label: "Canvas", description: "Board and feeds" },
  { key: "panel", label: "Panels", description: "Raised surfaces" },
  { key: "selected", label: "Selected", description: "Selected navigation" },
  { key: "accent", label: "Accent", description: "Primary actions, focus" },
]

function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  )
}

/** Keeps what is typed while it is not yet a valid colour; follows the palette otherwise. */
function HexInput({
  value,
  label,
  onCommit,
}: {
  value: string
  label: string
  onCommit: (raw: string) => void
}) {
  const [draft, setDraft] = useState(value)
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    setDraft(value)
  }
  return (
    <Input
      className="settings-control palette-hex-input w-full font-mono"
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value)
        onCommit(event.target.value)
      }}
      type="text"
      autoComplete="off"
      spellCheck={false}
      aria-label={label}
    />
  )
}

export function AppearanceSection({
  show,
}: {
  show: (...terms: string[]) => boolean
}) {
  const settings = useStore(useSettingsStore())
  const [paletteCode, setPaletteCode] = useState("")
  const [paletteCodeError, setPaletteCodeError] = useState("")
  const [paletteCopied, setPaletteCopied] = useState(false)

  const active = settings.value.palette
  /** The palette being edited: the active one, or Paper for the current scheme. */
  const editing: Palette =
    active ??
    (settings.value.theme === "dark" ||
    (settings.value.theme === "system" && systemPrefersDark())
      ? PAPER_DARK
      : PAPER_LIGHT)

  function updateColor(key: keyof Palette, raw: string) {
    const color = normalizeHex(raw)
    if (!color) return
    setPaletteCopied(false)
    settings.update({ palette: { ...editing, [key]: color } })
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(serializePalette(editing))
      setPaletteCopied(true)
    } catch {
      setPaletteCopied(false)
      setPaletteCodeError("Couldn't copy the code.")
    }
  }

  function applyCode() {
    const palette = parsePalette(paletteCode)
    if (!palette) {
      setPaletteCodeError(
        "That is not a palette code. Use four hex colors: canvas, panel, selected, accent.",
      )
      return
    }
    setPaletteCodeError("")
    setPaletteCopied(false)
    settings.update({ palette })
  }

  return (
    <SettingsCard>
      {show("theme", "light", "dark", "system") && (
        <SettingsRow
          label="Theme"
          description={
            active
              ? `${paletteName(active)} replaces Theme.`
              : "System follows your operating system."
          }
        >
          <SelectControl
            label="Theme"
            items={THEMES}
            value={settings.value.theme}
            onValueChange={(value) =>
              settings.update({ theme: value as Theme })
            }
          />
        </SettingsRow>
      )}

      {show("palette", "preset", "color", "colour", "custom") && (
        <div className="settings-palette flex min-w-0 flex-col gap-3.5 py-3.5">
          <RowText>
            <RowLabel>Palette</RowLabel>
            <RowDescription>
              {active
                ? `${paletteName(active)} — four colors, the rest is derived.`
                : "Tiles default. Pick a palette or set your own colors."}
            </RowDescription>
          </RowText>

          <div
            className="palette-preset-grid grid grid-cols-4 items-start gap-2.5 max-[560px]:grid-cols-3"
            role="group"
            aria-label="Palette presets"
          >
            {PALETTE_PRESETS.map((preset) => {
              const pressed =
                active !== null &&
                serializePalette(active) === serializePalette(preset.palette)
              return (
                <Button
                  key={preset.name}
                  variant="ghost"
                  className="palette-preset group/preset h-auto min-h-0 flex-col items-stretch justify-start gap-1.5 overflow-visible p-0 text-left whitespace-normal hover:bg-transparent dark:hover:bg-transparent"
                  aria-label={`${preset.name} palette`}
                  aria-pressed={pressed}
                  onClick={() => settings.update({ palette: preset.palette })}
                >
                  <span
                    className="palette-thumb block h-11 w-full rounded-md border p-1.5 group-aria-pressed/preset:border-primary group-aria-pressed/preset:ring-1 group-aria-pressed/preset:ring-primary"
                    style={{
                      background: preset.palette.canvas,
                      color: readableOn(preset.palette.canvas),
                    }}
                  >
                    <span
                      className="palette-thumb-panel flex h-full w-[55%] flex-col justify-between rounded-sm border border-current/20 p-1"
                      style={{ background: preset.palette.panel }}
                    >
                      <span
                        className="palette-thumb-dot size-[7px] rounded-full"
                        style={{ background: preset.palette.accent }}
                      />
                      <span
                        className="palette-thumb-bar h-[7px] w-[70%] rounded-full"
                        style={{ background: preset.palette.selected }}
                      />
                    </span>
                  </span>
                  <span
                    className={cn(
                      "palette-preset-name text-xs font-medium",
                      pressed && "font-semibold",
                    )}
                  >
                    {preset.name}
                  </span>
                </Button>
              )
            })}
          </div>

          {PALETTE_FIELDS.map((field) => (
            <div
              key={field.key}
              className="palette-color-row grid min-w-0 grid-cols-[minmax(96px,1fr)_32px_104px] items-center gap-2.5 sm:grid-cols-[minmax(118px,1fr)_32px_124px]"
            >
              <RowText className="palette-color-label">
                <RowLabel>{field.label}</RowLabel>
                <RowDescription>{field.description}</RowDescription>
              </RowText>
              <input
                className="palette-color-input size-8 cursor-pointer rounded-md border border-input bg-transparent p-0.5"
                type="color"
                value={editing[field.key]}
                aria-label={`Pick ${field.label} color`}
                onChange={(event) => updateColor(field.key, event.target.value)}
              />
              <HexInput
                value={editing[field.key]}
                label={`${field.label} hex color`}
                onCommit={(raw) => updateColor(field.key, raw)}
              />
            </div>
          ))}

          <div className="palette-code-row flex flex-wrap gap-2">
            <Input
              className="settings-control palette-code-input min-w-0 flex-[1_1_180px] font-mono"
              value={paletteCode}
              onChange={(event) => {
                setPaletteCode(event.target.value)
                setPaletteCodeError("")
              }}
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="#faf9f5,#f1efe8,#ece9e0,#141413"
              aria-label="Palette code"
            />
            <Button variant="outline" className="palette-code-button" onClick={applyCode}>
              Apply code
            </Button>
            <Button variant="outline" className="palette-code-button" onClick={copyCode}>
              {paletteCopied ? "Copied" : "Copy code"}
            </Button>
            {active && (
              <Button
                variant="outline"
                className="palette-code-button"
                onClick={() => settings.update({ palette: null })}
              >
                Use Tiles default
              </Button>
            )}
          </div>
          {paletteCodeError && (
            <FieldError className="settings-import-error text-xs">
              {paletteCodeError}
            </FieldError>
          )}
        </div>
      )}
    </SettingsCard>
  )
}
