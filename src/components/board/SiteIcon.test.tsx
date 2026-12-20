import { fireEvent, render } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { SiteIcon, clearIconCache } from "./SiteIcon"

describe("SiteIcon", () => {
  beforeEach(() => {
    clearIconCache()
  })

  test("renders the letter tile underneath while probing and hides it once loaded", async () => {
    const { container } = render(<SiteIcon {...{
      url: "https://example.com/docs",
      title: "Example Docs",
    }} />)

    const letter = container.querySelector(".site-icon-letter")
    const img = container.querySelector("img")

    expect(letter).toBeInTheDocument()
    expect(letter).toHaveAttribute("data-letter", "E")
    expect(img).toHaveAttribute("src", "https://example.com/apple-touch-icon.png")
    expect(img).toHaveAttribute("data-loading")

    fireEvent.load(img!)

    expect(container.querySelector(".site-icon-letter")).not.toBeInTheDocument()
    expect(img).not.toHaveAttribute("data-loading")
  })

  test("probes /apple-touch-icon.png, /favicon.svg, /favicon.ico, /assets/favicon.ico in order before falling back", async () => {
    const { container } = render(<SiteIcon {...{
      url: "https://fallback.example/app",
      title: "Fallback",
    }} />)

    const img = container.querySelector("img")!
    expect(img).toHaveAttribute(
      "src",
      "https://fallback.example/apple-touch-icon.png",
    )
    expect(container.querySelector(".site-icon-letter")).toBeInTheDocument()

    fireEvent.error(img)
    expect(img).toHaveAttribute(
      "src",
      "https://fallback.example/favicon.svg",
    )
    expect(container.querySelector(".site-icon-letter")).toBeInTheDocument()

    fireEvent.error(img)
    expect(img).toHaveAttribute("src", "https://fallback.example/favicon.ico")
    expect(container.querySelector(".site-icon-letter")).toBeInTheDocument()

    fireEvent.error(img)
    expect(img).toHaveAttribute(
      "src",
      "https://fallback.example/assets/favicon.ico",
    )
    expect(container.querySelector(".site-icon-letter")).toBeInTheDocument()

    fireEvent.error(img)
    expect(container.querySelector("img")).not.toBeInTheDocument()
    expect(container.querySelector(".site-icon-letter")).toHaveAttribute(
      "data-letter",
      "F",
    )
  })

  test("caches the resolved probe index per origin across remounts", async () => {
    const first = render(<SiteIcon {...{
      url: "https://cached.example/one",
      title: "One",
    }} />)

    const firstImg = first.container.querySelector("img")!
    fireEvent.error(firstImg)
    expect(firstImg).toHaveAttribute(
      "src",
      "https://cached.example/favicon.svg",
    )
    fireEvent.load(firstImg)
    first.unmount()

    const second = render(<SiteIcon {...{
      url: "https://cached.example/two",
      title: "Two",
    }} />)

    const secondImg = second.container.querySelector("img")!
    expect(secondImg).toHaveAttribute(
      "src",
      "https://cached.example/favicon.svg",
    )
    expect(second.container.querySelector(".site-icon-letter")).toBeInTheDocument()
  })

  test("caches exhausted origins so remounts do not re-probe 404s", async () => {
    const first = render(<SiteIcon {...{
      url: "https://noicon.example/a",
      title: "No Icon",
    }} />)

    const firstImg = first.container.querySelector("img")!
    fireEvent.error(firstImg)
    fireEvent.error(firstImg)
    fireEvent.error(firstImg)
    fireEvent.error(firstImg)
    expect(first.container.querySelector("img")).not.toBeInTheDocument()
    first.unmount()

    const second = render(<SiteIcon {...{
      url: "https://noicon.example/b",
      title: "Still No Icon",
    }} />)

    expect(second.container.querySelector("img")).not.toBeInTheDocument()
    expect(second.container.querySelector(".site-icon-letter")).toHaveAttribute(
      "data-letter",
      "S",
    )
  })

  test("updates probe state from cache when url prop changes", async () => {
    const first = render(<SiteIcon {...{
      url: "https://third.example/",
      title: "Third",
    }} />)
    const firstImg = first.container.querySelector("img")!
    fireEvent.error(firstImg)
    fireEvent.error(firstImg)
    fireEvent.load(firstImg)
    first.unmount()

    const view = render(<SiteIcon {...{
      url: "https://fresh.example/",
      title: "Fresh",
    }} />)
    expect(view.container.querySelector("img")).toHaveAttribute(
      "src",
      "https://fresh.example/apple-touch-icon.png",
    )

    view.rerender(<SiteIcon {...{
      url: "https://third.example/subpage",
      title: "Third",
    }} />)
    expect(view.container.querySelector("img")).toHaveAttribute(
      "src",
      "https://third.example/favicon.ico",
    )
  })

  test("insets a low-resolution icon in a large frame instead of upscaling it to mush", async () => {
    const { container } = render(<SiteIcon {...{
      url: "https://www.youtube.com/watch",
      title: "YouTube",
      size: 72,
    }} />)

    const img = container.querySelector("img")!
    Object.defineProperty(img, "naturalWidth", {
      value: 16,
      configurable: true,
    })
    fireEvent.load(img)

    expect(container.querySelector(".site-icon-wrap")).toHaveAttribute(
      "data-low-res",
    )
    expect(img).toHaveAttribute("width", "32")
    expect(img).toHaveStyle({ width: "32px", height: "32px" })
  })

  test("keeps a hi-resolution icon full-frame", async () => {
    const { container } = render(<SiteIcon {...{
      url: "https://x.com/home",
      title: "X",
      size: 72,
    }} />)

    const img = container.querySelector("img")!
    Object.defineProperty(img, "naturalWidth", {
      value: 180,
      configurable: true,
    })
    fireEvent.load(img)

    expect(container.querySelector(".site-icon-wrap")).not.toHaveAttribute(
      "data-low-res",
    )
    expect(img).toHaveAttribute("width", "72")
  })

  test("does not inset icons in small frames", async () => {
    const { container } = render(<SiteIcon {...{
      url: "https://example.com/docs",
      title: "Example Docs",
      size: 18,
    }} />)

    const img = container.querySelector("img")!
    Object.defineProperty(img, "naturalWidth", {
      value: 16,
      configurable: true,
    })
    fireEvent.load(img)

    expect(container.querySelector(".site-icon-wrap")).not.toHaveAttribute(
      "data-low-res",
    )
    expect(img).toHaveAttribute("width", "18")
  })

  test("keeps the loaded icon visible when url changes to another path on the same origin", async () => {
    const view = render(<SiteIcon {...{
      url: "https://example.com/a",
      title: "Example A",
    }} />)

    const img = view.container.querySelector("img")!
    fireEvent.load(img)
    expect(view.container.querySelector(".site-icon-letter")).not.toBeInTheDocument()
    expect(img).not.toHaveAttribute("data-loading")

    view.rerender(<SiteIcon {...{
      url: "https://example.com/b",
      title: "Example B",
    }} />)

    expect(view.container.querySelector(".site-icon-letter")).not.toBeInTheDocument()
    expect(view.container.querySelector("img")).not.toHaveAttribute("data-loading")
  })

  describe("persistence in tiles:icons:v1", () => {
    async function freshModule(stored?: string) {
      localStorage.clear()
      if (stored !== undefined) localStorage.setItem("tiles:icons:v1", stored)
      vi.resetModules()
      return import("./SiteIcon")
    }

    test("a remembered origin renders its icon URL on the first render", async () => {
      const mod = await freshModule(JSON.stringify({ "https://remembered.example": 2 }))
      const { container } = render(<mod.SiteIcon url="https://remembered.example/x" title="R" />)
      expect(container.querySelector("img")).toHaveAttribute("src", "https://remembered.example/favicon.ico")
    })

    test("an exhausted origin renders the letter without probing", async () => {
      const mod = await freshModule(JSON.stringify({ "https://dead.example": "exhausted" }))
      const { container } = render(<mod.SiteIcon url="https://dead.example/" title="Dead" />)
      expect(container.querySelector("img")).not.toBeInTheDocument()
      expect(container.querySelector(".site-icon-letter")).toHaveAttribute("data-letter", "D")
    })

    test("corrupt or malformed storage is ignored", async () => {
      for (const stored of ["{not json", "[1,2]", JSON.stringify({ "https://bad.example": -3 })]) {
        const mod = await freshModule(stored)
        const { container, unmount } = render(<mod.SiteIcon url="https://bad.example/" title="Bad" />)
        expect(container.querySelector("img")).toHaveAttribute("src", "https://bad.example/apple-touch-icon.png")
        unmount()
      }
    })

    test("a remembered icon that fails falls through and the result is stored", async () => {
      const mod = await freshModule(JSON.stringify({ "https://moved.example": 1 }))
      const { container } = render(<mod.SiteIcon url="https://moved.example/" title="Moved" />)
      const img = container.querySelector("img")!
      fireEvent.error(img)
      expect(img).toHaveAttribute("src", "https://moved.example/favicon.ico")
      fireEvent.load(img)
      expect(JSON.parse(localStorage.getItem("tiles:icons:v1")!)["https://moved.example"]).toBe(2)
    })

    test("keeps the newest 300 origins and survives a throwing storage", async () => {
      const mod = await freshModule()
      for (let i = 0; i < 305; i++) {
        const view = render(<mod.SiteIcon url={`https://o${i}.example/`} title="x" />)
        fireEvent.load(view.container.querySelector("img")!)
        view.unmount()
      }
      const stored = JSON.parse(localStorage.getItem("tiles:icons:v1")!)
      expect(Object.keys(stored)).toHaveLength(300)
      expect(stored["https://o0.example"]).toBeUndefined()
      expect(stored["https://o304.example"]).toBe(0)

      const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("quota")
      })
      const view = render(<mod.SiteIcon url="https://quota.example/" title="Q" />)
      expect(() => fireEvent.load(view.container.querySelector("img")!)).not.toThrow()
      spy.mockRestore()
    })
  })
})
