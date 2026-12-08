# Demo recordings

Preview recordings of the activity feed, kept next to the app code but outside
the build.

The recordings read a seeded board: `demo/seed-demo.html` sets the board and
settings in `localStorage`, then redirects to the app. Copy it to `public/`
while the dev server runs, so it is served at
`http://localhost:5173/tiles/seed-demo.html`. Delete it afterwards; it is not
part of the app.

## webreel

```bash
cd demo/webreel
bun install
FFMPEG_PATH=$(which ffmpeg) npx webreel record
```

`FFMPEG_PATH` is needed on Apple Silicon when webreel's downloaded ffmpeg is an
Intel build. The output is written to `docs/preview/activity-feed.mp4`.

## Remotion

```bash
cd demo/remotion
bun install
bunx remotion studio   # preview
bunx remotion render ActivityFeed out/activity-feed.mp4
```

The composition shows the desktop layout, the single settings switch and the
narrow-screen stack. It reads the screenshots in `demo/remotion/public/`; copy
them from `docs/preview/` after recapturing.
