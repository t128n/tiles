import type { ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import {
  ArrowUpRightIcon,
  ChevronDownIcon,
  FolderIcon,
  LinkIcon,
  MoonIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"
import { Button, buttonVariants } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { TilesMark } from "@/components/TilesMark"
import { cellNameClass, cellPicClass } from "@/components/board/cell"
import {
  rowClass,
  rowMetaClass,
  rowPicClass,
  rowsClass,
  rowTitleClass,
  streamHeadClass,
  streamLabelClass,
} from "@/components/feed/feedClasses"

/** The landing page as static markup, injected into landing/index.html at build time. */
export function renderLanding(): string {
  return renderToStaticMarkup(<Landing />)
}

const APP = "/tiles/app/"
const SOURCE = "https://github.com/t128n/tiles"

const kicker = "font-mono text-[11px] leading-normal tracking-[0.02em] text-muted-foreground uppercase"
const lede = "max-w-[56ch] text-base leading-relaxed text-muted-foreground"

function Landing() {
  return (
    <div className="mx-auto w-full max-w-5xl px-5 sm:px-8">
      <Header />
      <main>
        <Hero />
        <figure className="m-0 mb-12 md:mb-16">
          <figcaption className="sr-only">
            An example board: Pinned, Reading and Tools groups of site pictures, with a folder
            and an add cell at the end of each group.
          </figcaption>
          <MockBoard />
        </figure>
        <Features />
        <Faq />
      </main>
      <Footer />
    </div>
  )
}

function Header() {
  const nav = cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")
  return (
    <header className="flex h-16 items-center gap-2 border-b">
      <a href="./" className="me-4 inline-flex items-center gap-2 rounded-sm text-[15px] font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label="tiles, home">
        <TilesMark size={18} />
        tiles
      </a>
      <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
        <a className={nav} href="#features">Features</a>
        <a className={nav} href="#faq">FAQ</a>
        <a className={nav} href={SOURCE}>
          GitHub
          <ArrowUpRightIcon aria-hidden="true" />
        </a>
      </nav>
      <div className="ms-auto flex items-center gap-2">
        <Button id="theme-toggle" variant="ghost" size="icon" aria-label="Dark theme" aria-pressed="false" className="aria-pressed:bg-muted">
          <MoonIcon aria-hidden="true" />
        </Button>
        <a className={buttonVariants()} href={APP}>Open tiles</a>
      </div>
    </header>
  )
}

function Hero() {
  return (
    <section className="flex flex-col items-start gap-5 pt-16 pb-12 sm:pt-24 sm:pb-16">
      <span role="img" aria-label="A grid of pixels in two tones">
        <TilesMark />
      </span>
      <p className={kicker}>Local-first start page</p>
      <h1 className="max-w-[15ch] text-[clamp(40px,7vw,64px)] leading-[1.04] font-medium tracking-tight text-balance">
        A start page without the noise
      </h1>
      <p className="max-w-[56ch] text-lg leading-relaxed text-muted-foreground">
        tiles keeps the links you actually use in one board, with groups, folders, and a palette
        that opens as you type. Everything stays in your browser.
      </p>
      <div className="mt-1 flex w-full flex-wrap items-center gap-3">
        <a className={cn(buttonVariants({ size: "lg" }), "px-4 max-[420px]:flex-1")} href={APP}>
          Open tiles
        </a>
        <a className={cn(buttonVariants({ variant: "outline", size: "lg" }), "px-4 max-[420px]:flex-1")} href={SOURCE}>
          View the source
        </a>
      </div>
      <a
        className="inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        href="media/tiles-promo.mp4"
      >
        <PlayIcon aria-hidden="true" className="size-3.5" />
        Watch the 30 second film
      </a>
    </section>
  )
}

/* ---------- the board, drawn with the real board's cell classes ---------- */

/** Site pictures below 72px are inset on bg-muted at about their own size, as SiteIcon does. */
type Pic =
  | { kind: "icon"; file: string; width: number }
  | { kind: "letter" }
  | { kind: "folder" }

interface MockTile {
  title: string
  pic: Pic
}

const icon = (file: string, width = 64): Pic => ({ kind: "icon", file, width })
const letter: Pic = { kind: "letter" }

const BOARD: { title: string; tiles: MockTile[] }[] = [
  {
    title: "Pinned",
    tiles: [
      { title: "GitHub", pic: icon("github_com.png", 32) },
      { title: "Linear", pic: icon("linear_app.png") },
      { title: "Figma", pic: icon("figma_com.png") },
      { title: "Hacker News", pic: icon("news_ycombinator_com.png") },
      { title: "Are.na", pic: icon("are_na.png") },
      { title: "Notion", pic: letter },
      { title: "Gmail", pic: letter },
      { title: "Calendar", pic: letter },
    ],
  },
  {
    title: "Reading",
    tiles: [
      { title: "Reader", pic: letter },
      { title: "Miniflux", pic: letter },
      { title: "Lobsters", pic: icon("lobste_rs.png") },
      { title: "Wikipedia", pic: letter },
    ],
  },
  {
    title: "Tools",
    tiles: [
      { title: "Dev tools", pic: { kind: "folder" } },
      { title: "Excalidraw", pic: icon("excalidraw_com.png") },
      { title: "Squoosh", pic: letter },
      { title: "Hoppscotch", pic: icon("hoppscotch_io.png") },
    ],
  },
]

const CELL = 72

function insetSize(width: number): number {
  return Math.round(Math.min(CELL * 0.66, Math.max(CELL * 0.44, width)))
}

function CellPicture({ title, pic }: MockTile) {
  switch (pic.kind) {
    case "icon":
      return (
        <span className={cn(cellPicClass, "bg-muted")}>
          <img
            src={`assets/icons/${pic.file}`}
            alt=""
            width={insetSize(pic.width)}
            height={insetSize(pic.width)}
            loading="lazy"
            decoding="async"
          />
        </span>
      )
    case "letter":
      return (
        <span className={cn(cellPicClass, "bg-muted text-[35px] leading-none font-semibold text-foreground")}>
          {title[0]}
        </span>
      )
    case "folder":
      return (
        <span className={cn(cellPicClass, "bg-muted text-muted-foreground")}>
          <FolderIcon className="size-[26px]" />
        </span>
      )
  }
}

function MockBoard() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-[34px] rounded-xl border bg-background p-5 sm:p-8">
      {BOARD.map((group) => (
        <div key={group.title} className="flex min-w-0 flex-col gap-[11px]">
          <p className="m-0 truncate text-[11px] leading-3.5 tracking-[0.05em] text-muted-foreground uppercase">
            {group.title}
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] items-start gap-x-3 gap-y-[18px]">
            {group.tiles.map((tile) => (
              <div key={tile.title} className="grid min-w-0 content-start gap-[7px]">
                <CellPicture {...tile} />
                <span className={cellNameClass}>{tile.title}</span>
              </div>
            ))}
            <span className="grid size-[72px] place-items-center rounded-sm border border-dashed border-border text-[#ff6600]">
              <PlusIcon className="size-5" />
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

/* ---------- features ---------- */

function Feature({
  id,
  label,
  title,
  caption,
  picture,
  children,
}: {
  id?: string
  label: string
  title: string
  caption: string
  picture: ReactNode
  children: ReactNode
}) {
  return (
    <section id={id} className="grid scroll-mt-6 gap-4 border-t py-12 md:grid-cols-[140px_minmax(0,1fr)] md:gap-8 md:py-16">
      <p className={cn(kicker, "md:pt-2.5")}>{label}</p>
      <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col gap-3">
          <h2 className="text-[clamp(26px,3.2vw,34px)] leading-[1.15] font-medium tracking-tight text-balance">
            {title}
          </h2>
          {children}
        </div>
        <figure className="m-0">
          <figcaption className="sr-only">{caption}</figcaption>
          <div aria-hidden="true">{picture}</div>
        </figure>
      </div>
    </section>
  )
}

function Features() {
  return (
    <div id="features" className="scroll-mt-6">
      <Feature
        label="Search"
        title="Search before you finish typing"
        caption="The palette with the query lin: the Linear tile, a DuckDuckGo search and the Add link command."
        picture={<MockPalette />}
      >
        <p className={lede}>
          Type any letter and the palette opens with your tiles, a web search, and the commands.
          Press Enter to run the highlighted line.
        </p>
        <p className={lede}>
          The board stays where it is. ⌘&nbsp;K opens the same palette when you want the list
          first.
        </p>
      </Feature>
      <Feature
        label="Folders"
        title="Four links behind one tile"
        caption="The Dev tools folder open with four links and an Add link button."
        picture={<MockFolder />}
      >
        <p className={lede}>
          A folder opens as a popover. Use it for the tools you reach for once a week.
        </p>
        <p className={lede}>
          Groups and folders reorder by dragging the handle, or from the keyboard: Space, arrows,
          Space.
        </p>
      </Feature>
      <FeedSection />
      <Feature
        label="Storage"
        title="Everything stays in the browser"
        caption="Where the board lives: localStorage, a Markdown backup, no accounts, an offline app shell."
        picture={<MockSettings />}
      >
        <p className={lede}>
          The board is one JSON value in localStorage. Export it as Markdown, import it on another
          machine, or start over.
        </p>
        <p className={lede}>
          Icons come from the sites you add. No resolver service and no analytics. The only other
          requests load the Hacker News and GitHub streams.
        </p>
      </Feature>
    </div>
  )
}

/* ---------- the feed, drawn with the real stream row classes ---------- */

interface MockRow {
  title: string
  meta: string[]
  pic: { icon: string } | { letter: string }
  read?: boolean
}

const HN_ROWS: MockRow[] = [
  {
    title: "A small database that fits in one file",
    meta: ["example.com", "312 points", "88 comments"],
    pic: { icon: "news_ycombinator_com.png" },
  },
  {
    title: "Notes on building a text editor over a weekend",
    meta: ["example.org", "190 points", "41 comments"],
    pic: { letter: "E" },
    read: true,
  },
  {
    title: "Why we moved our build to a single binary",
    meta: ["example.net", "144 points", "62 comments"],
    pic: { icon: "github_com.png" },
  },
  {
    title: "Show: a tiny typeface for terminals",
    meta: ["example.dev", "97 points", "discuss"],
    pic: { icon: "lobste_rs.png" },
  },
]

const GITHUB_ROWS: MockRow[] = [
  { title: "acme/widgets", meta: ["v2.4.0", "3 hours ago", "★ 1.2k"], pic: { letter: "A" } },
  { title: "acme/router", meta: ["v0.9.1", "yesterday", "★ 480"], pic: { letter: "A" }, read: true },
  { title: "sample/parser", meta: ["v5.0.0", "2 days ago", "★ 8.4k"], pic: { letter: "S" } },
  { title: "sample/cli", meta: ["v1.12.3", "4 days ago", "★ 260"], pic: { letter: "S" } },
]

function MockFeedPicture({ pic }: { pic: MockRow["pic"] }) {
  return (
    <span className={cn(rowPicClass, "grid place-items-center")}>
      {"icon" in pic ? (
        <img src={`assets/icons/${pic.icon}`} alt="" width={40} height={40} loading="lazy" decoding="async" />
      ) : (
        <span className="text-[35px] leading-none font-semibold text-foreground">{pic.letter}</span>
      )}
    </span>
  )
}

function MockFeedRow({ row }: { row: MockRow }) {
  return (
    <li className={rowClass}>
      <div className="min-w-0">
        <span className={cn(rowTitleClass, "block", row.read && "text-muted-foreground")}>{row.title}</span>
        <p className={rowMetaClass}>
          {row.meta.map((part, index) => (
            <span key={part} className="inline-flex items-baseline gap-1">
              {index > 0 ? <span className="text-xs">·</span> : null}
              <span className="truncate">{part}</span>
            </span>
          ))}
          <span className="inline-flex items-baseline gap-1">
            <span className="inline-flex items-center gap-[3px] text-foreground">
              <SparklesIcon className="size-3" />
              TL;DR
            </span>
          </span>
        </p>
      </div>
      <MockFeedPicture pic={row.pic} />
    </li>
  )
}

function MockStream({ label, rows }: { label: string; rows: MockRow[] }) {
  return (
    <div className="min-w-0">
      <div className={streamHeadClass}>
        <p className={streamLabelClass}>{label}</p>
        <span className="grid size-5 place-items-center">
          <RefreshCwIcon className="size-[13px] opacity-50" />
        </span>
      </div>
      <ul className={rowsClass}>
        {rows.map((row) => (
          <MockFeedRow key={row.title} row={row} />
        ))}
      </ul>
    </div>
  )
}

function FeedSection() {
  return (
    <section className="grid scroll-mt-6 gap-4 border-t py-12 md:grid-cols-[140px_minmax(0,1fr)] md:gap-8 md:py-16">
      <p className={cn(kicker, "md:pt-2.5")}>Feed</p>
      <div className="flex min-w-0 flex-col gap-8">
        <div className="flex flex-col gap-3">
          <h2 className="max-w-[24ch] text-[clamp(26px,3.2vw,34px)] leading-[1.15] font-medium tracking-tight text-balance">
            Two thirds of the page
            <br />
            is what is new
          </h2>
          <p className={lede}>
            The board takes one third. The other two thirds hold the Hacker News front page and
            GitHub releases from the owners you pick, next to your links.
          </p>
          <p className={lede}>
            Both columns refresh in the background and mark what you have read. Each story has a
            TL;DR link to the AI chat you choose in Settings.
          </p>
        </div>
        <figure className="m-0">
          <figcaption className="sr-only">
            Two feed columns: Hacker News stories with host, points and comments, and GitHub
            releases with version, age and stars. Each row has a TL;DR link, and one row in each
            column is shown as read.
          </figcaption>
          <div aria-hidden="true" className="grid gap-7 rounded-xl border bg-background p-5 sm:p-8 md:grid-cols-2">
            <MockStream label="Hacker News" rows={HN_ROWS} />
            <MockStream label="GitHub" rows={GITHUB_ROWS} />
          </div>
        </figure>
      </div>
    </section>
  )
}

const popupClass = "rounded-xl bg-popover text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10"

function PaletteGroup({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <div className="p-1">
      <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">{heading}</p>
      {children}
    </div>
  )
}

function PaletteRow({ icon, label, meta, selected }: { icon: ReactNode; label: string; meta?: string; selected?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2 rounded-sm px-2 py-1.5", selected && "bg-muted")}>
      <span className="grid w-4 flex-none place-items-center text-muted-foreground [&_svg]:size-4">{icon}</span>
      <span className="truncate">{label}</span>
      {meta ? <span className="ml-auto truncate font-mono text-xs text-muted-foreground">{meta}</span> : null}
    </div>
  )
}

function MockPalette() {
  return (
    <div className={cn(popupClass, "overflow-hidden")}>
      <div className="flex items-center gap-2.5 border-b px-4 py-3">
        <SearchIcon className="size-4 flex-none text-muted-foreground" />
        <span className="flex-1 text-sm">lin</span>
        <Kbd>esc</Kbd>
      </div>
      <div className="p-1.5">
        <PaletteGroup heading="Tiles">
          <PaletteRow icon={<LinkIcon />} label="Linear" meta="linear.app" selected />
        </PaletteGroup>
        <Separator className="-mx-1 w-auto" />
        <PaletteGroup heading="Web">
          <PaletteRow icon={<SearchIcon />} label="Search DuckDuckGo for “lin”" />
        </PaletteGroup>
        <Separator className="-mx-1 w-auto" />
        <PaletteGroup heading="Actions">
          <PaletteRow icon={<PlusIcon />} label="Add link" />
        </PaletteGroup>
      </div>
    </div>
  )
}

const FOLDER = [
  ["MDN", "developer.mozilla.org"],
  ["Can I use", "caniuse.com"],
  ["regex101", "regex101.com"],
  ["Excalidraw", "excalidraw.com"],
] as const

function MockFolder() {
  return (
    <div className={cn(popupClass, "flex max-w-[360px] flex-col gap-2 rounded-lg p-3")}>
      <div className="flex items-center gap-2 px-0.5 pt-0.5 pb-1.5">
        <span className="text-base font-medium">Dev tools</span>
        <span className="font-mono text-[11px] whitespace-nowrap text-muted-foreground">4 links</span>
        <span className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "ms-auto")}>
          <XIcon />
        </span>
      </div>
      <div className="flex flex-col gap-0.5">
        {FOLDER.map(([title, host]) => (
          <div key={title} className="flex min-h-8 min-w-0 items-center gap-2 rounded-sm py-[7px] ps-[7px] pe-2">
            <span className="grid size-[18px] flex-none place-items-center rounded-sm bg-muted text-[9px] leading-none font-semibold">
              {title[0].toUpperCase()}
            </span>
            <span className="truncate">{title}</span>
            <span className="ms-auto truncate font-mono text-[11px] text-muted-foreground">{host}</span>
          </div>
        ))}
      </div>
      <div className="flex border-t pt-1.5">
        <span className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <PlusIcon />
          Add link
        </span>
      </div>
    </div>
  )
}

const STORAGE = [
  ["Board", "localStorage key tiles:v1", "JSON"],
  ["Backup", "Export and import from the palette", "tiles-2026-12-08.md"],
  ["Accounts", "Nothing to sign in to", "0"],
  ["App shell", "Precached, updates install quietly", "Offline"],
] as const

function MockSettings() {
  return (
    <div className="divide-y divide-border rounded-lg bg-muted px-4">
      {STORAGE.map(([label, description, value]) => (
        <div key={label} className="flex items-center justify-between gap-4 py-3.5">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-medium">{label}</span>
            <span className="text-xs leading-snug text-muted-foreground">{description}</span>
          </span>
          <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">{value}</span>
        </div>
      ))}
    </div>
  )
}

/* ---------- FAQ and footer ---------- */

const FAQ = [
  [
    "Does tiles collect any data?",
    "The app has no analytics and no accounts. The board lives in localStorage, and icons load from the sites you add rather than from a resolver service.",
  ],
  [
    "Does it work offline?",
    "Yes. A service worker precaches the app shell, and the board loads from local storage, so the page opens without a network. Updates install in the background and reload the tab once no unsaved edit is open.",
  ],
  [
    "How do I move my board to another browser?",
    "Use Settings and Data, or Export board from the palette. Import the file on the other browser, check the preview, then confirm.",
  ],
  [
    "Is there a mobile app?",
    "No. The board is a web page and the layout adapts to narrow screens.",
  ],
  [
    "Is tiles open source?",
    "Yes, under the MIT license. The source is on GitHub, and the app is a static React build you can host yourself.",
  ],
] as const

function Faq() {
  return (
    <section id="faq" className="grid scroll-mt-6 gap-4 border-t py-12 md:grid-cols-[140px_minmax(0,1fr)] md:gap-8 md:py-16">
      <p className={cn(kicker, "md:pt-2.5")}>FAQ</p>
      <div>
        <h2 className="text-[clamp(26px,3.2vw,34px)] leading-[1.15] font-medium tracking-tight text-balance">
          More about how tiles works
        </h2>
        <div className="mt-6 divide-y border-y">
          {FAQ.map(([question, answer]) => (
            <details key={question} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                {question}
                <ChevronDownIcon aria-hidden="true" className="size-4 flex-none text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="max-w-[64ch] pb-4 text-sm leading-relaxed text-muted-foreground">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

function Footer() {
  const link = "rounded-sm font-mono text-xs text-muted-foreground uppercase outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
  return (
    <footer className="flex flex-wrap items-center justify-between gap-5 border-t py-8">
      <a className={cn(link, "normal-case")} href={APP}>t128n.github.io/tiles/app</a>
      <nav aria-label="Footer" className="flex gap-5">
        <a className={link} href={SOURCE}>GitHub</a>
        <a className={link} href={`${APP}#/help/browser-setup`}>Browser setup</a>
        <a className={link} href={`${APP}#/help/getting-started`}>Help</a>
      </nav>
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-tight text-muted-foreground">
        <TilesMark size={14} className="opacity-60" />
        tiles
      </span>
    </footer>
  )
}
