# Plumb

Design software for landscape, residential and product work: Drawings (2D, AutoCAD-style),
Models (3D, SketchUp-style) and Sheets (layout, LayOut-style), with takeoffs and estimates.

## Layout

- `src/` — the app (plain ES modules, bundled with esbuild). `src/main.js` is the entry.
- `electron/` — the thin Mac shell (`main.js`, `preload.js`). It lives inside
  `Plumb.app/Contents/Resources/app/` on the Mac and loads `<Plumb folder>/app/plumb.html`.
- `build.mjs` — builds `dist/plumb.html` (web, three.js from CDN), `dist/app/plumb.html`
  (Mac app, everything inlined), `dist/viewer/index.html` (hosted viewer for share links) and
  `test/index.html` (local test page).
- `docs/` — sharing setup (`sharing-setup.md`) and the Supabase script (`supabase-setup.sql`).
- `src/onboarding.js`, `src/tour.js` — first-run welcome, tutorial project and guided tours (Plumb and the share-link viewer).
- `tools/video/record.mjs` — records the intro video (`plumb-intro.mp4`) by driving the app; `node tools/video/record.mjs <out dir>`. Needs ffmpeg.
- `test/unit/` — fast geometry and data tests in plain Node.
- `test/e2e/` — browser tests (Playwright + Chromium) against the built test page.
- `test/sql/` — checks the Supabase script in a throwaway Postgres (run by the unit tests when Postgres is installed).
- `test/legacy/` — the original one-off check scripts, kept for reference; not part of the suite.

## Commands

    npm run build        # build all three pages
    npm test             # build, then run every unit and browser test
    npm run test:unit    # only the fast Node tests
    npm run test:e2e     # only the browser tests (builds first)

## Deploying to the Mac app

Copy `dist/app/plumb.html` to `<Plumb folder>/app/plumb.html`; the app reloads itself when
that file changes. Changes to `electron/` need the app to be quit and reopened.
The intro video goes next to it as `<Plumb folder>/app/plumb-intro.mp4` (Help → Intro video plays it).
