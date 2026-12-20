import { describe, expect, test } from "vitest"
import {
  PALETTE_PRESETS,
  PAPER_DARK,
  PAPER_LIGHT,
  accentOn,
  normalizeHex,
  paletteName,
  paletteVariables,
  parsePalette,
  readableOn,
  schemeOf,
  serializePalette,
} from "./theme-palette"

describe("palette", () => {
  test("normalises hex colours and rejects non-colours", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc")
    expect(normalizeHex(" f2458f ")).toBe("#f2458f")
    expect(normalizeHex("#12345")).toBeNull()
    expect(normalizeHex("red")).toBeNull()
    expect(normalizeHex("#ff6600; background: url(x)")).toBeNull()
  })

  test("round-trips a share code", () => {
    const code = serializePalette(PALETTE_PRESETS[2].palette)
    expect(parsePalette(code)).toEqual(PALETTE_PRESETS[2].palette)
    expect(parsePalette(code.split(",").join(" "))).toEqual(
      PALETTE_PRESETS[2].palette,
    )
  })

  test("reads a three-colour code, deriving the selected colour", () => {
    const palette = parsePalette("#ffffff,#3f0e40,#ecb22e")
    expect(palette?.canvas).toBe("#ffffff")
    expect(palette?.panel).toBe("#3f0e40")
    expect(palette?.accent).toBe("#ecb22e")
    expect(palette?.selected).not.toBe("#3f0e40")
  })

  test("rejects codes that are not palettes", () => {
    expect(parsePalette("")).toBeNull()
    expect(parsePalette("#ffffff,#000000")).toBeNull()
    expect(parsePalette("#ffffff,#000000,#111111,#222222,#333333")).toBeNull()
    expect(parsePalette("#ffffff,nope,#111111,#222222")).toBeNull()
  })

  test("picks readable text and reads the scheme from the canvas", () => {
    expect(readableOn("#ffffff")).toBe("#171717")
    expect(readableOn("#141413")).toBe("#ffffff")
    expect(schemeOf(PAPER_LIGHT)).toBe("light")
    expect(schemeOf(PAPER_DARK)).toBe("dark")
  })

  test("moves an unreadable accent toward the text colour", () => {
    expect(accentOn("#ffffff", "#ffff00")).not.toBe("#ffff00")
    expect(accentOn("#ffffff", "#141413")).toBe("#141413")
  })

  test("derives the full token set from the four anchors", () => {
    const variables = paletteVariables(PALETTE_PRESETS[3].palette)
    expect(variables["--background"]).toBe("#ffffff")
    expect(variables["--foreground"]).toBe("#171717")
    // Raised surfaces take only part of the strong panel colour.
    expect(variables["--card"]).toBe("#ae9daf")
    // Selected is blended toward the canvas so text stays readable on it.
    expect(variables["--accent"]).toBe("#94b9d6")
    // The fill accent stays as chosen; the focus ring accent is adjusted.
    expect(variables["--primary"]).toBe("#ecb22e")
    expect(variables["--ring"]).not.toBe("#ecb22e")
    expect(variables["--primary-foreground"]).toBe("#171717")
    expect(variables["--popover"]).toBe(variables["--card"])
    // Tokens the palette does not derive stay with the base scheme.
    expect(variables["--destructive"]).toBeUndefined()
  })

  test("names presets and calls everything else your colors", () => {
    expect(paletteName(PAPER_LIGHT)).toBe("Paper")
    expect(
      paletteName({ ...PAPER_LIGHT, accent: normalizeHex("#ff0000")! }),
    ).toBe("Your colors")
  })

  test("ships presets with valid, unique codes", () => {
    const codes = PALETTE_PRESETS.map((item) =>
      serializePalette(item.palette),
    )
    expect(new Set(codes).size).toBe(codes.length)
    for (const code of codes) expect(parsePalette(code)).not.toBeNull()
  })
})
