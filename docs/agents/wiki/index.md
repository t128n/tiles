# Tiles Agent Wiki

Index of architecture notes, decisions, and learnings for `t128n/tiles`.

## Architecture & Polish
- [2026-12-11 Update flow: passive checks, deterministic activation](update-flow-2026-12-11.md) — Production-only background checks, dock update pill, About row redesign; why reloading straight after `updateServiceWorker(true)` keeps the old build (`t3/polish-update-process`, base `594b674`).
- [2026-12-11 claude.dev taste, split feed, Orbit removed](taste-2026-12-11.md) — Taste canvas from claude.dev applied app-wide; board | HN | GitHub three columns; Orbit and experiments removed; `/tiles/` landing + `/tiles/app/` app (`redesign/taste@41d88b2`).
- [2026-12-04 v1.0.3 Polish & Bug-Fix Pass](v1-polish-2026-12-04.md) — Findings, interaction/snappiness fixes, and code-review catches on `feat/polish-v1` (`t128n/tiles@6d9ae46`, building on `6fd0398`, released as `1.0.4` at `1d30108`).

## Site & Deployment
- [2026-12-08 Site split: landing at /, app at /app](site-split-2026-12-08.md) — Layout, Vite base, one-release self-destruct service worker and verification on `feat/landing-and-app-path`.

## Specs & Roadmap
- [2026-12-04 Feature Specs (#1–#3)](specs-2026-12-04.md) — GitHub spec issues `#1` (Reorderable groups), `#2` (GitHub owners UI), and `#3` (`orbit.so` sidebar experiment) published on 2026-12-04.
