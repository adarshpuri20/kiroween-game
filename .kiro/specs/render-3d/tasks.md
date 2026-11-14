# Implementation Plan: render-3d

## Overview

MVP scope: a Three.js tilted night diorama (streets, merged buildings, gaslamps, pickups, Woody and Wolfy, sky, fog, vignette, intro shot, bats) behind the existing `Renderer` contract, loaded as a lazy chunk, with Renderer_2D kept as the fallback. Language is TypeScript, as in the design. Tests are required, not optional: every task includes its tests, and a task is not done until `npm test` and `npm run typecheck` pass. Simulation files are never edited.

Resolved working assumptions (recorded in design.md): the start screen gets a small idle draw loop for the camera drift; `@types/three` is an allowed type-only devDependency pinned exactly; the bundle is built and measured first, and if the gzip sum exceeds 250 KB it is reported as a blocker, never fixed by changing the budget.

Rules for every task:
- Do not start or stop the dev server on port 5173. Use `vitest run`, `npm run typecheck` and `npm run build` only.
- No `Math.random` under `game/render3d/`. Pin exact versions. Edit files with editor tools, not shell scripts.
- Property tests carry the tag `Feature: render-3d, Property N: <text>` and run at least 100 cases.
- Out of scope for the coding agent: the manual 60 s frame-time measurement and the two Chrome rounds (requirements 13.6, 13.9, 15.9, 15.10). Those stay with Claude and Forest, using the `?fps=1` p95 meter and the procedure in design.md.

## Tasks

- [x] 1. Add the Three.js dependency safely
  - [x] 1.1 Add `three` and `@types/three` as exact-pinned devDependencies
    - Run `npm install --save-exact --save-dev three@0.187.0` and `@types/three` at the exact matching version (record the chosen version in the Notes if it differs). No `^` or `~`. No other 3D package.
    - Confirm the lock file still lists the Linux and macOS optional packages.
    - Extend `tests/dev-env/lockfile.test.ts` (or add a sibling test) to assert `three` and `@types/three` are exact versions and that no other package name starts with `three`.
    - Run `npm test` and `npm run typecheck`.
    - _Requirements: 2.9, 15.8_
  - [x] 1.2 Verify a clean `npm ci` and `npm test` in Docker
    - Build the Docker reference image and run `npm ci` then `npm test` inside it (separate commands, no `&&`). Record the result in the Notes of this file.
    - If `npm ci` fails on Linux because optional packages were dropped from the lock file, repair the lock file and re-run before moving on. Do not commit a lock file that fails.
    - _Requirements: 15.8_

- [x] 2. Shared 2D-side foundations
  - [x] 2.1 Create the shared Reduce_Motion setting
    - Create `game/settings/reduce-motion.ts` with `createReduceMotion({ getStorage, prefersReduced })`, `get`, `set`, `subscribe`, key `woody.reduceMotion`. Invalid saved text counts as absent. Storage that throws keeps the in-memory value and raises nothing.
    - Write `tests/game/settings/reduce-motion.test.ts` (default from media query, saved value wins, invalid text ignored, throwing storage) and the property test for Property 16.
    - **Property 16: Reduce_Motion setting round trip**
    - **Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6, 12.8**
  - [x] 2.2 Extract shared interpolation, extent and HUD layer
    - Create `game/render/interpolate.ts` (`interpolatedXY`, current position when `resetEpoch` differs, alpha clamped), `game/render/extent.ts` (export `mazeExtent` and `RENDER_MARGIN` from the current code), and `game/render/hud-layer.ts` (`drawHudLayer` calling `drawHud` then `drawOverlay`; the semi-opaque top-band strip from the design is drawn only when an `overlayStrip` flag is true, which only Renderer_3D sets, so Renderer_2D output stays exactly as before).
    - Edit `game/render/renderer.ts` to use them, add the `reduceMotion` option (default `() => false`) and the `FrameRenderer` alias. Edit `game/render/sprites.ts` so the power-up pulse is 0 when Reduce_Motion is on. Keep every existing Renderer_2D test green.
    - Write `tests/game/render/interpolate.test.ts` including the property for Property 6 (2D half), `tests/game/render/hud-layer.test.ts` (recording context shows one set of HUD `fillText` calls per frame, same sequence as before), and a test that the 2D pickup pulse is static when Reduce_Motion is on.
    - **Property 6: Shared interpolated position**
    - **Validates: Requirements 1.6, 4.9, 4.10, 11.1, 11.2, 11.3, 12.10, 12.11**
  - [x] 2.3 Wire the Reduce_Motion checkbox into the start panel
    - Add the labelled checkbox to `game/index.html`. Add `checked?: boolean` to `ElementLike` and wire the checkbox in `game/app.ts` and `game/main.ts` (creates the setting with `localStorage` and `matchMedia`, toggles a `reduce-motion` class on the root element, passes `reduceMotion` to Renderer_2D). Do not change `shell.ts` or any sim file.
    - Extend `tests/game/app.test.ts` with: checkbox initial state follows the setting, change saves and applies to the next frame, keyboard toggle (Space on the input element dispatches a change), and Game_State sequences are identical with the setting on and off.
    - _Requirements: 12.1, 12.4, 12.5, 12.8, 12.9, 12.11, 14.2_

- [x] 3. Pure camera, world and intro modules
  - [x] 3.1 Create the PRNG and world mapping
    - Create `game/render3d/prng.ts` (`mulberry32`, `hash32`) and `game/render3d/world.ts` (`toScene`, `toLocal`).
    - Write `tests/game/render3d/world.prop.test.ts` for Property 2, and unit tests that `mulberry32` and `hash32` return fixed known values and are deterministic.
    - **Property 2: World mapping round trip**
    - **Validates: Requirements 4.1, 4.2, 14.3**
  - [x] 3.2 Create the camera fit, projection, drift and pixel-ratio cap
    - Create `game/render3d/camera.ts` with `fitCamera`, `projectToCanvas`, `idleDrift` and `bufferRatio(dpr)` (`min(dpr, 2)`), per the design. Degenerate extents give a finite pose with a minimum distance of 50 m. Margins are clamped so the usable area is at least 1 px.
    - Write `tests/game/render3d/camera.prop.test.ts` for Properties 3, 4 and 5, plus unit tests for the degenerate extent and a tiny canvas (no NaN).
    - **Property 3: Camera fits the maze**
    - **Property 4: Camera pose is constant outside the idle drift**
    - **Property 5: Pixel ratio cap**
    - **Validates: Requirements 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 12.7**
  - [x] 3.3 Create the Intro_Shot progress functions
    - Create `game/render3d/intro.ts` (`INTRO_SECONDS`, `introProgress`, `easeOutCubic`, `introTiltDeg`, `introRise`). Progress comes from the tick only and is 1 when Reduce_Motion is on.
    - Write `tests/game/render3d/intro.prop.test.ts` for Property 15, including that the full extent projects inside the canvas once the tilt is within 10° of final (uses `fitCamera` and `projectToCanvas`), and a unit test that a catch (`resetEpoch` greater than 0, tick past 1.5 s) shows no intro.
    - **Property 15: Intro progress**
    - **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7**

- [x] 4. Checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 5. Streets and buildings builders
  - [x] 5.1 Create the street ribbon builder
    - Create `game/render3d/streets.ts` (`buildStreets`, `STREET_WIDTH` 9, `SIDEWALK_WIDTH` 2): asphalt, sidewalk and edge-glow strips with clamped mitres, skipping zero-length segments and polylines under two points.
    - Write `tests/game/render3d/streets.prop.test.ts` for Property 7 (left/right midpoint within 1e-6 m of every polyline point, no geometry for short polylines, identical buffers on repeat) and unit tests for a sharp corner (finite vertices) and an empty list.
    - **Property 7: Street ribbons follow corridor polylines**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6**
  - [x] 5.2 Create the footprint grid and grouping
    - Create `game/render3d/footprints.ts` (`CELL` 4, `buildGrid`, `streetMask` with segment bucketing and the 6.5 m rule, `groupFootprints` by 4-neighbour flood fill, split into blocks of at most 8×8 cells, cells beyond 48 m of any street dropped, stable ids in row-major order).
    - Write `tests/game/render3d/footprints.prop.test.ts` for Property 8 (cells inside the bounding box, none on a Street_Cell, no shared cells, cell size 4 m) and a unit test that an empty maze gives zero footprints and no error.
    - **Property 8: Footprint rules**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.11, 6.12**
  - [x] 5.3 Create building heights, lit windows and merged geometry
    - Create `game/render3d/buildings.ts` (`buildBuildings`, `mergeBuildingGeometry`, `litWindowSet`; height `8 + hash32 % 23`; lit share in [0.15, 0.45); one wall buffer and one roof buffer with greedy roof rectangles) and `game/render3d/window-texture.ts` (GLSL strings plus the TS hash that mirrors the shader).
    - Write `tests/game/render3d/buildings.prop.test.ts` for Property 9 and unit tests that the TS window hash matches known values, merged buffer counts do not depend on building count, and the asphalt versus wall colour contrast is at least 3:1 using `contrastRatio` (add the pair to the palette contrast test).
    - **Property 9: Heights and windows are deterministic and in range**
    - **Validates: Requirements 5.7, 6.6, 6.7, 6.8, 6.9, 6.10, 14.3, 14.6**

- [x] 6. Atmosphere, pickups and actor logic
  - [x] 6.1 Create lamps, stars and bats
    - Create `game/render3d/lamps.ts` (`lampPositions`, `lampIntensity` in [0.7, 1.0], constant when Reduce_Motion is on), `stars.ts` (`starPoints`) and `bats.ts` (`batAt`, `batCount` 6 or 0, height 45 m, wingspan at most 3 m, `batAvoidsActors`).
    - Write `tests/game/render3d/atmosphere.prop.test.ts` for Property 10, plus unit tests for one lamp per junction (Gaslamp preset) and star determinism.
    - **Property 10: Lamp and bat motion**
    - **Validates: Requirements 7.2, 7.6, 7.9, 7.10, 7.11, 7.12, 7.13, 14.3**
  - [x] 6.2 Create pickup visibility
    - Create `game/render3d/pickups.ts` (`visibleTreatIndices`, `applyVisibility`, the power-up pulse scale function that is 1 when Reduce_Motion is on).
    - Write `tests/game/render3d/pickups.prop.test.ts` for Property 11, and unit tests for a fresh round (all visible) and the pulse scale.
    - **Property 11: Pickup visibility**
    - **Validates: Requirements 8.1, 8.2, 8.4, 8.5, 8.6, 8.7**
  - [x] 6.3 Create actor logic (facing, forms, wobble, flash, screen height)
    - Create `game/render3d/actors.ts` with `nextFacing`, `wolfyForm`, `wobble`, `flashOn`, `actorScreenHeightPx`, the model height constants, and the primitive part lists for Woody and Wolfy (pure descriptions, no GL). Wolfy uses the frightened silhouette (squashed, drooping ears) and a distinct den form. With Reduce_Motion on, the flash form is a steady tint.
    - Write `tests/game/render3d/actors.prop.test.ts` for Properties 12, 13 and 14 (1920×1080, 1080×1729, 1280×720 on the Gaslamp preset) and a unit test that no external model or texture path appears in the parts.
    - **Property 12: Facing**
    - **Property 13: Wolfy form selection**
    - **Property 14: Character screen height**
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11**

- [x] 7. Scene data and Three scene assembly
  - [x] 7.1 Create `buildSceneData`
    - Create `game/render3d/scene-data.ts` returning `SceneData` (streets, buildings, lamps, stars, treats, powerUps, extent including ribbon half-width and sidewalk) from the Maze and `maze.seed` only.
    - Write `tests/game/render3d/scene-data.prop.test.ts` for Property 18 and extend `tests/source-scan.test.ts` to fail on `Math.random` under `game/render3d/`.
    - **Property 18: Scene data determinism**
    - **Validates: Requirements 14.3, 14.6, 6.11**
  - [x] 7.2 Create the scene, materials, stats and budget test
    - Create `game/render3d/materials.ts` (shared materials, `fog: false` for actors and pickups), `scene.ts` (`buildScene`, `updateScene(scene, prev, state, alpha, reduceMotion, tick)` writing into existing objects only, lights: one directional moonlight plus one hemisphere light, fog, sky dome, moon, instanced lamps, glow sprites, treats, pumpkins, bats, Woody, Wolfy, `uRise` uniform for buildings) and `scene-stats.ts` (`countScene`). No GL context is needed.
    - Write `tests/game/render3d/scene-budget.test.ts` (Gaslamp preset: draw calls at most 40, triangles at most 120,000, and also at most 80 and 250,000; at most 4 lights; instanced treats and power-ups; wall and roof draw calls identical for two mazes with different building counts) and `scene-update.test.ts` (updateScene on a deep-frozen state does not throw or write, Reduce_Motion off and on).
    - In `scene-update.test.ts` also assert that the 3D actor Local_Plane position equals `interpolatedXY` for the same inputs (the 3D half of Property 6).
    - If the triangle count exceeds 120,000, reduce geometry in the builders before touching the budget.
    - **Validates: Requirements 6.10, 7.1, 7.3, 7.4, 7.7, 7.8, 8.3, 13.1, 13.2, 13.3, 13.4, 13.5, 14.1**

- [x] 8. Checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 9. WebGL renderer and the lazy chunk entry
  - [x] 9.1 Create context-loss watching
    - Create `game/render3d/context-loss.ts` (`watchContext` calls `preventDefault` on `webglcontextlost`, calls the lost and restored callbacks, returns an unsubscribe function).
    - Write `tests/game/render3d/context-loss-watch.test.ts` with happy-dom: `preventDefault` called, callbacks fire, unsubscribe stops them.
    - _Requirements: 3.5, 3.8_
  - [x] 9.2 Create `gl-renderer.ts`, `vignette.ts` and `index.ts`
    - Create `game/render3d/vignette.ts`, `gl-renderer.ts` (WebGLRenderer, `resize` with `bufferRatio`, camera refit, overlay buffer sizing, `draw` renders the WebGL frame then `clearRect` and `drawHudLayer`, `stats` from `renderer.info`, `dispose` releasing geometries, materials, textures and the renderer) and `index.ts` exporting `createRenderer3D`. Use named Three imports only. No per-frame allocation in the draw path.
    - Write `tests/game/render3d/gl-renderer.test.ts` with a stubbed WebGL renderer module (via `vi.mock`) covering the Renderer contract (`draw`, `resize`, `size`, `dpr`), dpr cap, `dispose` once, and Property 17 (the simulation sequence is identical with either renderer installed and across a mid-sequence swap, and drawing never mutates a frozen state).
    - **Property 17: Renderers never write state**
    - **Validates: Requirements 1.5, 3.3, 4.5, 4.6, 11.2, 13.3, 14.1, 14.2**

- [x] 10. Selector, loader and app wiring
  - [x] 10.1 Create the selector and lazy loader
    - Create `game/render-select.ts` (`wantsForced2D`, `chooseRenderer`, `detectWebgl`, `createRendererFactory` with try/catch fallback to 2D and GL canvas unmount) and `game/render3d-loader.ts` (the only dynamic `import()`, cached, cache cleared on rejection). Set `build.chunkSizeWarningLimit` to 600 in `game/vite.config.ts`.
    - Write `tests/game/render-select.prop.test.ts` for Property 1 and `tests/game/render-select.test.ts` with happy-dom stubbed `getContext` (available, null, throws, `?renderer=2d`), checking `load3d` is not called in the 2D cases, and that a rejecting import and a throwing `createRenderer3D` both return a 2D renderer with no error text.
    - **Property 1: Renderer choice**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 2.2, 2.3, 2.8, 2.1**
  - [x] 10.2 Wire the factory and context-loss swap into `app.ts` and `main.ts`
    - Make `AppDeps.makeRenderer` a `RendererFactory` that may return a Promise. Add the `starting` flag so a second start request is ignored while the chunk loads and `finishStart` discards a stale renderer. Make `round.renderer` mutable and read it in `onDraw`. Implement `swapTo2D` per the design (fallback created and resized, loop untouched, old renderer disposed, GL canvas unmounted, `.is-3d` class removed, no message). Ignore `webglcontextrestored` for the rest of the round. Add the `.is-3d` class and the GL canvas mount in `main.ts`, and prefetch `load3d()` at boot when the choice is 3D.
    - Write `tests/game/context-loss.test.ts` per the design (preventDefault, loop still running, tick, score, lives, timers and Screen unchanged, next frame drawn by 2D, `dispose` once, canvas unmounted, error area empty, restore ignored, next `startRound` runs selection again) and extend `tests/game/app.test.ts` for the async start path (double Enter ignored while loading, dispose during load discards the renderer, start panel stays keyboard-responsive). All existing app tests stay green.
    - **Validates: Requirements 1.4, 1.5, 2.7, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 11.11, 14.2**
  - [x] 10.3 Add the start-screen idle draw loop
    - In `game/app.ts` add a small idle loop that, while the Screen is `start` and Reduce_Motion is off, draws the start frame each animation frame with a local drift tick passed to the renderer, and stops when a round starts, Reduce_Motion turns on, the tab is hidden, or on dispose. It never touches Game_State. Renderer_2D ignores the drift tick.
    - Write tests with a fake scheduler: loop runs only on start with Reduce_Motion off, stops on round start and on toggle, sim state is untouched, and no leaked callbacks after dispose.
    - **Validates: Requirements 4.8, 12.5, 12.7, 14.1**

- [x] 11. Panel styling and attribution
  - [x] 11.1 Style the panels in Halloween palette and keep text accessible
    - Edit `game/styles.css` and `game/index.html`: bold system display font stack, orange title glow, pumpkin-orange buttons, bone-white text, `:focus-visible` outline, `.stage.is-3d #game { background: transparent }`, z-index order GL canvas 0, `#game` 1, panels and attribution 2, `reduce-motion` class disables panel transitions. No `@font-face`, no font file, no external font link. The attribution paragraph stays visible on every Screen.
    - Write `tests/game/styles.test.ts` (no `@font-face`, no `url(` font reference, no external font links, attribution element present, focus rule present) and add the title, button, bone-white text and HUD-strip colour pairs at 4.5:1 to the palette contrast test.
    - **Validates: Requirements 7.14, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9, 11.10**

- [x] 12. Dev-only p95 frame meter
  - [x] 12.1 Extend the existing FPS meter with p95
    - Extend `FrameStats` in `game/loop/game-loop.ts` with `p95Ms` (sorted copy of the last `METER_WINDOW` frame times, computed every 30 frames, only inside the `meterOn` path). Update the `game/main.ts` title text to show p95, average, worst and, when the active renderer exposes `stats`, draw calls and triangles. Nothing runs without `?fps=1`.
    - Write tests in `tests/game/loop/` for p95 on known frame-time sequences (including a short window), that no meter code runs without `?fps=1` (callback never invoked, no title change), and that the loop's simulation output is unchanged with the meter on.
    - **Validates: Requirements 13.6, 13.7, 13.8**

- [x] 13. Bundle and import guards
  - [x] 13.1 Create the bundle check script and import-rule tests
    - Create `scripts/check-bundle.ts` exporting a pure `checkBundle(files)` (gzip each with `node:zlib`, fail when the sum exceeds 250 × 1024 bytes or when the entry chunk contains `WebGLRenderer`) and a CLI entry. Add `"check:bundle": "tsx scripts/check-bundle.ts"` to `package.json` and call it from `scripts/verify.ts`.
    - Write `tests/scripts/check-bundle.test.ts` against fixture byte arrays (under budget, over budget, `WebGLRenderer` in entry) and `tests/game/render3d/imports.test.ts` (`from "three"` only under `game/render3d/`; `render-select.ts` and `app.ts` have no static import of `render3d/`; only `render3d-loader.ts` holds the dynamic import).
    - **Validates: Requirements 2.4, 2.5, 2.6, 15.6**
  - [x] 13.2 Build, measure the bundle and report
    - Run `npm run build` and `npm run check:bundle`. Confirm there are no build warnings and that the Three chunk is a separate file. Record the per-chunk and summed gzip sizes in the Notes of this file.
    - If the sum exceeds 250 KB, apply the design's fallback plan once (named imports only, drop unused material types, plain `ShaderMaterial` code) and re-measure. If it is still over 250 KB, stop and report the measured numbers as a blocker for Forest. Do not change the 250 KB limit in code, tests or docs.
    - Run `npm test`, `npm run typecheck` and the existing `browser-graph` test.
    - **Validates: Requirements 2.1, 2.4, 2.6, 14.5, 15.7**

- [x] 14. Final Docker verification
  - [x] 14.1 Clean `npm ci`, tests and build in Docker
    - In the Docker reference image run, as separate commands, `npm ci`, `npm test`, `npm run typecheck`, `npm run build`, then `npm run check:bundle`. Record results in the Notes of this file. Fix any lock-file or platform issue found.
    - _Requirements: 15.7, 15.8_

- [x] 15. Final checkpoint - Ensure all tests pass
  - Run `npm test`, `npm run test:prop`, `npm run typecheck` and `npm run build`. Ensure all tests pass, ask the user if questions arise. Hand off to Claude for the independent check, the two Chrome rounds, the `?renderer=2d` round, and the 60 s p95 measurement recorded in design.md.

## Notes

- Tests are required in every task group. No optional (`*`) tasks are used.
- Each property test references its property number and the requirement clauses it validates.
- The dev server on port 5173 is never started or stopped by these tasks.
- Task 13.2 may end in a blocker report. A bundle over 250 KB gzip after the one fallback pass is Forest's decision.
- Manual checks (60 s p95 frame time, two Chrome rounds, `?renderer=2d` round) are not coding tasks and stay with Claude and Forest.
- Task 1.2 result (Docker 29.1.3, Linux engine, image `woody-ref` from `Dockerfile`, base `node:24.11.1-slim`): `docker build -t woody-ref .` passed, including its own `RUN npm ci` layer. `docker run --rm woody-ref npm ci` then passed ("added 65 packages", 0 vulnerabilities). `docker run --rm woody-ref npm test` then passed (133 test files, 780 tests). No lock file repair was needed, so `package-lock.json` is unchanged.
- Task 13.2 result (Windows, `npm run build` then `npm run check:bundle`; no build warnings; Three code is the separate `render3d` chunk): `index-juGgxI8d.js` 45.4 KB gzip (Vite reports 46.08 kB); `render3d-HA_Z1mwa.js` 139.7 KB gzip (Vite reports 144.10 kB); CSS and HTML are not counted. Summed JavaScript: 185.2 KB gzip against the 250 KB budget, which is unchanged. The fallback plan was not needed. Entry chunk contains no `WebGLRenderer`. Gaslamp scene stats from `countScene(buildScene(gaslampMaze).scene)`: 24 draw calls, 93,984 triangles (budgets 40 and 120,000). `npm test` (159 files, 924 tests, including one temporary stats test since removed) and `npm run typecheck` passed.
- Task 14.1 result (Docker Linux engine, image `woody-ref` rebuilt with `docker build -t woody-ref .`, base `node:24.11.1-slim`; the build's own `RUN npm ci` layer passed). Each command ran as its own `docker run --rm woody-ref ...`: `npm ci --no-audit` passed ("added 65 packages"; the `--no-audit` flag was added only to shorten the output); `npm test` passed (159 files, 924 tests); `npm run typecheck` passed (no errors); `npm run build` passed, no warnings (`index-juGgxI8d.js` 46.08 kB gzip as reported by Vite, `render3d-HA_Z1mwa.js` 144.10 kB); `npm run check:bundle` passed (entry 45.4 KB, render3d 139.7 KB, total 185.2 KB gzip against the 250 KB budget). Because each `docker run` starts a fresh container, `check:bundle` was run in the same container right after a build (`sh -c "npm run build ...; npm run check:bundle"`). No lock-file or platform issue found; `package-lock.json` unchanged. Sizes match the Windows measurement in 13.2.
- Task 15 result (Windows): `npm test` passed (159 files, 924 tests); `npm run typecheck` passed; `npm run build` passed, no warnings (`index-juGgxI8d.js` 46.08 kB gzip, `render3d-HA_Z1mwa.js` 144.10 kB); `npm run check:bundle` passed (45.4 KB + 139.7 KB = 185.2 KB gzip, budget 250 KB). Searches: largest file under `game/render3d` is `buildings.ts` at 219 lines; no `Math.random` call under `game/render3d` (two comment mentions only, in `lamps.ts` and `prng.ts`); no forbidden IP names in `game/` or `README.md`. The names appear in three `docs/planning/2026.11.13/` files, only where they state the rule not to use them.
- Hand-off, human-run checks that remain (Claude and Forest):
  1. Chrome round 1: full round on the 3D renderer (start, eat treats, power-up, catch, lose all lives, game over), no console errors.
  2. Chrome round 2: second full round on a different stage or after a restart, including Reduce_Motion on, no console errors.
  3. `?renderer=2d` round: full round on Renderer_2D, no console errors.
  4. 60 s p95 frame time with `?fps=1` on Forest's laptop at 1920x1080, 1080x1729 and 1280x720, recorded in design.md (requirements 13.6, 13.9).
- Implementer records here: the `@types/three` version used, Docker results (1.2, 14.1), and bundle sizes (13.2).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1", "3.1", "13.1"] },
    { "id": 3, "tasks": ["2.2", "5.1"] },
    { "id": 4, "tasks": ["2.3", "3.2", "5.2"] },
    { "id": 5, "tasks": ["3.3", "5.3", "6.1", "6.2"] },
    { "id": 6, "tasks": ["6.3", "12.1"] },
    { "id": 7, "tasks": ["7.1"] },
    { "id": 8, "tasks": ["7.2"] },
    { "id": 9, "tasks": ["9.1", "11.1"] },
    { "id": 10, "tasks": ["9.2"] },
    { "id": 11, "tasks": ["10.1"] },
    { "id": 12, "tasks": ["10.2"] },
    { "id": 13, "tasks": ["10.3"] },
    { "id": 14, "tasks": ["13.2"] },
    { "id": 15, "tasks": ["14.1"] }
  ]
}
```
