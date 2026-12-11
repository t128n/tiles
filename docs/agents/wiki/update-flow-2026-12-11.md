# Update flow: passive checks and a deterministic activation

On 2026-12-11, `feat/update-polish` (commit `a71cd36`, plus review fixes before
`t3/polish-update-process` was pushed) replaced the manual-only update path.

## What it does

- `src/lib/updates.svelte.ts` holds the state machine
  `idle → checking → current | available | error`. Production only.
  Passive checks run 3s after launch, on `visibilitychange` to visible, and on
  reconnect. Launch/visibility are throttled to one per 30 minutes; a manual
  press and a reconnect force a check.
- `available` is true when the remote `version.json` build differs, or when the
  PWA runtime already reports a waiting worker (`needRefresh`). Reading
  `needRefresh` inside the getter keeps the dock pill live without another check.
- The dock shows an ink **Update** pill only while an update is available, and
  the palette has **Check for updates…**, which opens Settings → About with a
  forced check (`SettingsRequest.forceCheck`).
- Settings → About shows local version/build/build date, the check status, the
  remote build when known, and one primary action whose label follows the state.
  After the reload the dialog reopens and reports `didUpdateTake`.

## The gotcha that shaped `pwa.update()`

`updateServiceWorker(true)` from `vite-plugin-pwa` only posts `SKIP_WAITING`;
it does not reload, and the workbox-window `controlling` handler that would
reload is only attached through the `onNeedRefresh` path. Reloading right after
awaiting it can therefore land on the old cached shell again — the old
"Reloaded. This build has not changed yet." behaviour.

The fix: wait up to 5s for `registration.waiting`, then post `SKIP_WAITING`
directly and wait for `controllerchange` (3s cap), then reload once. If no
waiting worker appears, unregister the app-scoped workers and reload so the
navigation goes to the network. `localStorage` is never touched.

The generated service worker does include the `SKIP_WAITING` message listener
(verified in `dist/app/sw.js` on 2026-12-11), but it has no `clientsClaim`.

## Verification state

- Unit tests: `src/lib/updates.test.ts` (state machine, throttle, launch and
  visibility timings, `available`) and `src/lib/pwa.test.ts` (activation,
  timeout, scope-filtered unregister).
- `bun run check`, `bun run test`, `bun run build` green on 2026-12-11.
- Still unverified end to end: two successive deployments with a real service
  worker in a browser. The logic around activation is unit-tested against fakes,
  not against Chrome's worker state.
