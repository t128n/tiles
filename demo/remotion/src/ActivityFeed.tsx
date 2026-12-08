import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion"

const background = "#f4f2ef"
const surface = "#ffffff"
const text = "#16150f"
const muted = "#6f6d63"
const border = "#e3e0d8"
const accent = "#2f6f4f"

const font =
  'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'

function fade(frame: number, start: number, end: number): number {
  return interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  })
}

function TitleScene() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const rise = spring({ frame, fps, config: { damping: 200 } })
  const line = fade(frame, 18, 48)
  const sub = fade(frame, 30, 60)

  return (
    <AbsoluteFill
      style={{
        background,
        color: text,
        fontFamily: font,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div style={{ transform: `translateY(${(1 - rise) * 28}px)`, opacity: rise }}>
        <div style={{ fontSize: 92, fontWeight: 650, letterSpacing: "-0.04em" }}>
          tiles
        </div>
        <div
          style={{
            width: 132,
            height: 5,
            marginTop: 22,
            marginBottom: 34,
            borderRadius: 99,
            background: accent,
            transform: `scaleX(${line})`,
            transformOrigin: "left",
          }}
        />
        <div style={{ fontSize: 54, fontWeight: 600, letterSpacing: "-0.03em" }}>
          One activity feed
        </div>
        <div style={{ marginTop: 18, fontSize: 28, color: muted, opacity: sub }}>
          Hacker News and GitHub, merged newest first.
        </div>
      </div>
    </AbsoluteFill>
  )
}

function ScreenshotScene({
  src,
  caption,
  detail,
  width,
  from,
  to,
}: {
  src: string
  caption: string
  detail: string
  width: number
  from: number
  to: number
}) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame, fps, config: { damping: 200 } })
  const zoom = interpolate(frame, [0, to - from], [1.015, 1.06], {
    extrapolateRight: "clamp",
    easing: Easing.linear,
  })
  const copy = fade(frame, 18, 44)

  return (
    <AbsoluteFill
      style={{
        background,
        fontFamily: font,
        color: text,
        alignItems: "center",
        justifyContent: "center",
        gap: 30,
        padding: "56px 96px 48px",
      }}
    >
      <div
        style={{
          width,
          maxHeight: 780,
          borderRadius: 18,
          overflow: "hidden",
          border: `1px solid ${border}`,
          background: surface,
          boxShadow: "0 30px 80px rgba(30, 28, 20, 0.16)",
          transform: `translateY(${(1 - enter) * 70}px) scale(${zoom})`,
          opacity: enter,
        }}
      >
        <Img src={staticFile(src)} style={{ width: "100%", display: "block" }} />
      </div>
      <div
        style={{
          opacity: copy,
          transform: `translateY(${(1 - copy) * 20}px)`,
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: 36, fontWeight: 620, letterSpacing: "-0.02em" }}>
          {caption}
        </div>
        <div style={{ marginTop: 8, fontSize: 23, color: muted }}>{detail}</div>
      </div>
    </AbsoluteFill>
  )
}

function EndScene() {
  const frame = useCurrentFrame()
  const show = spring({
    frame,
    fps: 30,
    config: { damping: 200 },
  })
  const pieces = fade(frame, 14, 44)

  return (
    <AbsoluteFill
      style={{
        background: text,
        color: background,
        fontFamily: font,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div style={{ textAlign: "center", opacity: show }}>
        <div style={{ fontSize: 76, fontWeight: 640, letterSpacing: "-0.035em" }}>
          Two thirds feed.
        </div>
        <div
          style={{
            marginTop: 16,
            fontSize: 76,
            fontWeight: 640,
            letterSpacing: "-0.035em",
            color: "#d8d3c6",
          }}
        >
          One third tiles.
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 72,
          fontSize: 22,
          letterSpacing: "0.16em",
          textTransform: "uppercase",
          color: "#8b877b",
          opacity: pieces,
        }}
      >
        Activity feed · Beta
      </div>
    </AbsoluteFill>
  )
}

export const ActivityFeed = () => {
  return (
    <AbsoluteFill>
      <Sequence durationInFrames={90}>
        <TitleScene />
      </Sequence>
      <Sequence from={75} durationInFrames={175}>
        <ScreenshotScene
          src="desktop.png"
          caption="The feed takes two thirds."
          detail="Stories and releases share one column, newest first. The tiles keep one third."
          width={1200}
          from={75}
          to={250}
        />
      </Sequence>
      <Sequence from={235} durationInFrames={105}>
        <ScreenshotScene
          src="settings.png"
          caption="One switch, not two."
          detail="The Hacker News and GitHub experiments became the Activity feed. Old flags migrate."
          width={980}
          from={235}
          to={340}
        />
      </Sequence>
      <Sequence from={320} durationInFrames={95}>
        <ScreenshotScene
          src="mobile-feed.png"
          caption="Narrow screens stack the feed."
          detail="The tiles come first; the same merged feed follows."
          width={330}
          from={320}
          to={410}
        />
      </Sequence>
      <Sequence from={400} durationInFrames={80}>
        <EndScene />
      </Sequence>
    </AbsoluteFill>
  )
}
