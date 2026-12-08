# 2026-12-08 Site split: landing at `/tiles/`, app at `/tiles/app/`

On 2026-12-08, `t128n/tiles` moved the app from `https://t128n.github.io/tiles/` to `https://t128n.github.io/tiles/app/` and put a static marketing page at the site root. Implemented on branch `feat/landing-and-app-path`.

## Layout

- `landing/index.html` is plain HTML and CSS, no build step. It is served at `/tiles/`.
- `media/tiles-promo.mp4` (32s, 1.8 MB) and `media/tiles-promo.jpg` are copied to `/tiles/media/`.
- `scripts/build-site.mjs` copies the landing page, the landing assets and `media/` into `dist/` after `vite build`.
- Vite writes the app to `dist/app/`; the deploy workflow still uploads `dist/` unchanged.

## Config

As of this branch:

- `vite.config.ts` defines `base = '/tiles/app/'` and `appOutDir = 'dist/app'`, and derives the manifest `start_url`, `scope`, `navigateFallback`, the version denylist and the `version.json` path from them.
- `package.json` runs `vite build && node scripts/build-site.mjs`.
- `docs/user/browser-setup.md` points at `/tiles/app/`, which is compiled into Help at build time.
- The landing page styles itself after the app: square tiles, hairline borders, mono hosts, no accent colour.

## Service worker migration

The pre-split app registered `/tiles/sw.js` with scope `/tiles/` and precached the old shell. A visitor with that worker keeps seeing the old app until the worker is replaced. `landing/sw.js` is copied to `/tiles/sw.js` for one release: it takes over the old URL, skips waiting, deletes every cache and unregisters itself, then reloads the open clients. Nothing registers it; only the old app's own registration can load it.

Installed PWAs created from the old manifest keep `start_url: '/tiles/'`, so they open the landing page and have to be reinstalled.

The denylist regex matches `version.json` with a query string; the previous pattern was anchored with `$` and never matched the `?t=` fetch.

## Verification

On 2026-12-08 the built site was served at `http://127.0.0.1:8099/tiles/` with `dist` mounted at `tiles`:

- `/tiles/` returned the landing page; every icon and the film link resolved.
- `/tiles/app/` rendered the board, opened the palette with Cmd+K, and registered a service worker with scope `/tiles/app/`.
- `/tiles/app` redirected to `/tiles/app/`.
- `/tiles/app/manifest.webmanifest` had `start_url` and `scope` `/tiles/app/`.
- `/tiles/app/sw.js` used `createHandlerBoundToURL("/tiles/app/index.html")`.
- `/tiles/sw.js` served the self-destruct worker.
- No 4xx/5xx responses and no page errors.
- `bun run check` reported 0 errors and 0 warnings; `bun run test` passed 181 tests in 19 files.
