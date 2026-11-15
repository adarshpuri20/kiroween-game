# Implementation Plan: visual-city-shape

## Overview

This plan replaces the synthetic grid city with real OpenStreetMap buildings, a slab that follows the neighbourhood outline, streets drawn as streets, and Environment_Value_Band_B. The language is TypeScript. Work goes in the order below: measure first, then data, then geometry, then wiring, then frame checks.

## Rules for every task

- **Definition of done (Requirement 20):** a task is done only when both `npm test` and `npx tsc --noEmit` pass, with no new TypeScript error in any file. Run both after every task and record the result. Run `npm run test:prop` too for tasks that add property tests.
- **No network fetch (Requirement 1.10):** the agent must not run `npm run fetch:buildings`, `npm run fetch:preset` or any Overpass call. Tests use the recorded fixture and fail if `globalThis.fetch` is called. Claude runs the fetch once and commits `maze/presets/gaslamp.buildings.json`.
- **Real-data tasks wait for Claude's committed file.** Tasks marked **[BLOCKED ON CLAUDE'S FILE]** must not start until `maze/presets/gaslamp.buildings.json` is committed. Before that, real-data tests use `it.skipIf` with the visible reason `[skipped: gaslamp buildings not fetched]`.
- **Shell is Windows PowerShell:** it rejects `&&`. Run commands one at a time or chain with `;`. Use no OS-specific paths or shell syntax in code or npm scripts.
- **Dev server:** never start or stop the dev server on port 5173.
- **Dependencies (Requirement 20.5):** any dependency change pins an exact version (no `^` or `~`), commits the lock file, and needs a clean `npm ci` followed by `npm test` in Docker. If Docker is not available to the agent, leave that check to Claude: say so in the report, and do not guess a result. Claude runs it after the task.
- **Budget stops:** never raise the caps (80 draw calls, 250,000 triangles, 250 KB gzip bundle). If a cap cannot be met, follow the stop-and-report steps in tasks 2.3, 14.2 and 5.2.
- **Scope guard (Requirement 19):** change no simulation, planner, MCP server, controls, Renderer_2D, Actor model or Actor colour (Wolfy stays `#bd7f40`), and no file under `/.kiro` other than this spec's documents. Do not edit `docs/kiro-usage-log.md`.
- **Keep the build green between tasks:** every task must leave `npx tsc --noEmit` clean. Do not remove old code (synthetic buildings and footprints, `MAX_BUILDING_HEIGHT`, footprint rectangles in the bake, Spec A's `ENV_*` constants) in the task that adds its replacement. Removals happen in 13.2 (Band B constants) and 14.1 (synthetic city code). Earlier tasks add the new code beside the old and keep a thin adapter where needed.
- **Determinism:** no `Math.random` in any new file under `game/render3d` or `maze`; use `mulberry32` and `hash32` from `game/render3d/prng.ts`.

## Tasks

- [x] 1. Baseline and shared test support
  - [x] 1.1 Record the baseline and add the fifth test viewport
    - Run `npm test` and `npx tsc --noEmit` before any change and record both results (pass counts, any pre-existing failure) in the Measured results section of `design.md`.
    - Add 1920×1080 to `TEST_VIEWPORTS` as the fifth entry, keeping 1536×864, and fix any test that hard-codes the viewport count.
    - _Requirements: 18.1, 20.1, 20.2_

  - [x] 1.2 Add the real-data test support module
    - Create `tests/support/gaslamp-buildings.ts`, mirroring `tests/support/gaslamp.ts`: export `gaslampBuildings` (parsed file or `null`) and a skip helper whose test titles carry `[skipped: gaslamp buildings not fetched]`.
    - Make it compile before `maze/buildings-file.ts` exists by importing the type lazily, or create it in task 3.1 if that is simpler. The loading code reads the file from disk and never uses the network.
    - _Requirements: 1.9, 1.11, 3.6_

- [x] 2. Early measurement: real triangle split and the budget model
  - [x] 2.1 Measure the real Triangle_Split of the current scene
    - Using the Spec A `pass-cost.ts` support, build the real Gaslamp scene (Woody, four Monsters, all pickups, Actor_Discs) at `high`, `medium` and `low`, and count triangles and draw calls per category (buildings, streets including kerb-like strips, slab or ground, trees, actors, other) for each pass, including the GTAO second render.
    - Write the measuring code as a Vitest test or a `tsx` script run through an npm script (no shell-specific syntax). It must change no Actor geometry.
    - Record the numbers in the Triangle split table under Measured results in `design.md`. Mark the building, slab and tree rows as "old city" or "not built yet" so they are not read as the new city.
    - Compare the measured `other` and `actors` rows with the design's estimates (196.7k and 9.3k in High). If `other` plus `actors` already leaves less than the estimated room for the new city, record it in the design and flag it in the final report.
    - _Requirements: 15.1, 15.2, 15.3, 14.5_

  - [x] 2.2 Implement `budget-model.ts` and `FRAME_BUDGET`
    - Create `game/render3d/city/budget-model.ts` with `FRAME_BUDGET = Object.freeze({ calls: 80, triangles: 250_000 })`, `modelCost(tier, counts, detail)`, `chooseLevers(counts)` and the `Detail`, `Counts`, `TierCost` types, reading the pass lists from `quality/pass-list.ts`.
    - Calibrate the per-category rules against the measurements from task 2.1 so the model reproduces the measured `other` and `actors` rows within 1%.
    - `chooseLevers` walks the Triangle_Lever_Order: facade F0, F1, F2; then `treeScale` 1.0, 0.5, 0.25, 0; then `footprintKeep` 1.0 down to 0.5 in steps of 0.1 (drop smallest clipped area first, then by id). It returns `{ ok: true, detail }` or `{ ok: false, reason, best, cost }`.
    - Add a test that asserts the frozen cap values.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 15.1_

  - [ ]* 2.3 Write property tests for the budget model
    - **Property 23: The lever ladder is ordered and the caps are fixed**
    - **Property 8: Draw calls do not grow with content**
    - Add a unit test: with counts far above the estimate, `chooseLevers` returns `ok: false` and the caps are unchanged.
    - **Validates: Requirements 4.6, 12.5, 14.1, 14.2, 14.3, 14.6, 15.1**

  - [x] 2.4 Stop-and-report check on the estimated ladder
    - Run `chooseLevers` with the design's assumed counts (220 footprints, 1,650 segments, 360 trees) and with the real street counts from the Gaslamp maze. Record the result in the Measured results section.
    - If `ok` is false even for the estimate, STOP. Do not continue to tasks 3 onward. Report to Forest with the `best` setting, its cost per category, and the margin over each cap. Do not raise any cap.
    - _Requirements: 14.2, 14.3_

- [x] 3. Checkpoint - measurement
  - Ensure `npm test` and `npx tsc --noEmit` pass, and that the measurement results are recorded. Ask the user if questions arise.

- [x] 4. Buildings data: file format and fetch script
  - [x] 4.1 Create the Buildings_File module and the fixture
    - Create `maze/buildings-file.ts` with `Ring`, `BuildingEntry`, `AreaEntry`, `BuildingsFile`, `buildBuildingsJson` and `parseBuildingsFile` (never throws, returns a `Result`).
    - Follow the design's rules: keep closed ways with at least 4 points, classify building then park or grass then plaza, project with `makeProjection(bbox).project`, drop the repeated last point and consecutive duplicates, orient counter-clockwise, drop ways whose bbox centre is outside the Stage bbox, parse `height` and `building:levels`, sort each list by `id`, and carry attribution, licence text and `osmBase` (no `fetchTime`).
    - Create `tests/fixtures/overpass-buildings-gaslamp.json`: a hand-written response in the real Overpass shape with about 12 ways covering every case in the design (closed building, height tag, levels tag, both, park, grass, plaza, open way, way under 4 points, centre outside bbox, non-numeric height). It is not real data and must say so in a comment field or the test name.
    - _Requirements: 1.4, 1.5, 1.6, 1.9_

  - [x] 4.2 Create the fetch script and the `--only` flag
    - Create `maze/scripts/fetch-buildings.ts` with `buildBuildingsQuery(bbox)` and `runFetchBuildings` with injected deps. Reuse `requestOverpass`, `resolveEndpoint`, `OVERPASS_ENDPOINT`, the user agent and the timeout from the street fetch.
    - Change `maze/scripts/fetch-preset.ts` and `fetch-args.ts` to accept `--only streets|buildings|both` (default `both`). In `buildings` mode only `maze/presets/<id>.buildings.json` is written, through `.tmp` then `rename`. Add the npm script `fetch:buildings` as `tsx maze/scripts/fetch-preset.ts --only buildings`.
    - On any failure print one stderr line, write and rename nothing, and return a non-zero code.
    - Do NOT run either fetch script. Tests inject a fake `fetch` that serves the fixture.
    - _Requirements: 1.1, 1.2, 1.3, 1.7, 1.8, 1.9, 1.10_

  - [ ]* 4.3 Write property tests for the fetch and file format
    - **Property 1: Building query selectors**
    - **Property 2: Buildings file is stable, projected and written alone**
    - **Property 3: A failed fetch changes nothing**
    - Add example tests: flow order in `both` mode, the `--only` parser, fixture counts, and a guard that fails if `globalThis.fetch` is called.
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.9**

- [x] 5. Clipping dependency and ring helpers
  - [x] 5.1 Add `polygon-clipping` at an exact version
    - Install `polygon-clipping` with an exact pinned version (no `^` or `~`) using a project-local npm command. Commit `package.json` and `package-lock.json` changes together.
    - Confirm the lock file contains no Windows-only optional package and that the package is pure JavaScript.
    - Forest accepted this dependency. Run a clean `npm ci` followed by `npm test` in Docker if Docker is available. If the agent cannot run Docker, leave that check to Claude, who runs it afterwards, and list it in the report as Claude's item. The task is done when `npm test` and `npx tsc --noEmit` pass locally.
    - _Requirements: 20.5, 16.3_

  - [x] 5.2 Measure the bundle cost and stop if over budget
    - Run `npm run build` and `npm run check:bundle`. Record the size (before: 229.7 KB) in Measured results.
    - If the sum exceeds 250 KB gzip, STOP and report to Forest. Do not raise the budget.
    - _Requirements: 16.1, 16.2, 16.3_

  - [x] 5.3 Create the ring helpers
    - Create `game/render3d/city/ring.ts` with pure helpers: signed area, orientation, point in polygon, segment intersection, self-intersection test, simplification (Douglas-Peucker), distinct vertex count.
    - _Requirements: 2.3, 3.3, 6.6_

- [x] 6. Loader and validation
  - [x] 6.1 Implement `validateCity` and `loadCityFile`
    - Create `game/render3d/city/loader.ts`: `validateCity(file, maze)` returns `CityInput | null` (null on bbox mismatch), drops footprints with fewer than 3 distinct vertices, zero or self-intersecting area, or area under 12 m².
    - Raw height: `height` tag, else `levels × 3.5`, else `8 + hash32(seed, index) % 11`.
    - `loadCityFile(shortName)` does a same-origin `fetch` of the static asset URL and returns `null` on any failure with no console output.
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_

  - [x] 6.2 Serve the building files as static assets
    - In `game/stages.ts` add `import.meta.glob("../maze/presets/*.buildings.json", { query: "?url", import: "default" })`. Keep the street preset's `?raw` glob unchanged.
    - Wire `app.ts` (or the render-select edge, after reading the current call site) to await `loadCityFile` before the 3D renderer is created. Hold the result and pass it to the scene build; the parameter itself is added to `buildSceneData` in task 14.1, so until then the value is loaded and unused. The scene build never receives a promise.
    - Add a source scan test: no Overpass URL under `game/`, and the building glob uses `?url`.
    - _Requirements: 1.11, 2.1, 2.2, 19.4_

  - [ ]* 6.3 Write property tests for the loader
    - **Property 4: Loader keeps only valid footprints and falls back silently**
    - **Property 5: Heights follow the tag rules**
    - **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 2.7, 12.8, 13.1, 13.5**

- [x] 7. Footprint clipping and occlusion heights
  - [x] 7.1 Implement footprint clipping
    - Create `game/render3d/city/clip.ts`: `CORRIDOR_REACH_M`, `corridorShapes(maze)`, `clipToOutsideCorridors`, `clipAll`. Use `polygon-clipping` `difference` against nearby corridor shapes only (32 m bucket grid). Drop results with holes, results under 12 m², and results under 40% of the original area. Keep ids and give split parts distinct sub-indices. Apply the same function to parks and plazas.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [ ]* 7.2 Write property tests for clipping
    - **Property 6: Clipped footprints stay out of the streets**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.5**

  - [x] 7.3 Implement heights and the view-direction occlusion cap
    - In `camera.ts` export `driftVariants(pose)` (the ten idle-drift variants `fitsWithDrift` already uses: yaw samples within ±`DRIFT_YAW_DEG`, scale 1 and 1 + `DRIFT_SCALE`) and make `fitsWithDrift` use it, so the fit and the cap share one drift range. This is a refactor with no behaviour change; the existing camera tests must stay green.
    - **Run this task after 10.1**, although it is numbered earlier: it needs `fitCameraToPoints`, `frame-points.ts` and `max-height.ts` from 10.1 (see the dependency graph).
    - Create `game/render3d/city/heights.ts`, importing `MAX_HEIGHT` from `city/max-height.ts`, with `CAP_POSES` (the fitted pose at each of the five Test_Viewports, each with its ten drift variants, 50 poses; the frame points use roofs at `MAX_HEIGHT`, so no circularity). Sample corridor centrelines every 3 m plus junctions at y = 0.
    - For each (target P, pose with camera position C, horizontal distance H) walk the horizontal direction from P toward C over an 8 m bucket grid of ring edges, up to `s ≤ MAX_HEIGHT × H / C.y`. At the first ring crossing at distance `s`, the candidate cap for that building is `s × C.y / H`. `cap_i` is the smallest candidate, or infinity when no sight line crosses the ring. Set `h_i = min(raw_i, cap_i, MAX_HEIGHT)`.
    - Do not use `OCCLUSION_TAN`, a fixed 60° angle or an azimuth cone anywhere in the new code. A building whose occlusion shadow falls on no centreline sample or junction keeps `min(raw, MAX_HEIGHT)`.
    - Export the per-building cap and the scaled height. Add example tests: a building flush against a sidewalk on the camera side of a street is capped near the value the formula gives; a building on the far side of the same street, and a building with no street behind it along the view direction, keep `min(raw, MAX_HEIGHT)`.
    - _Requirements: 4.2_

  - [ ]* 7.4 Write property tests for heights
    - **Property 9: No street point is hidden and order is kept where uncapped**
    - Use the exact segment-versus-prism test from each target to the camera position, for the fitted camera at all five Test_Viewports and every drift variant, and for random viewports from 960×540 to 2560×1440, on synthetic footprints. Add the property that a building whose shadow at `MAX_HEIGHT` contains no target keeps `min(raw, MAX_HEIGHT)`. If a random viewport finds a hidden target, add that aspect to `CAP_POSES` and record it in the report. Do not fall back to a worst-case angle. The real-footprint version is task 17.1.
    - **Validates: Requirements 4.2, 4.3**

- [x] 8. Facades, roofs, windows, palette and Band B constants
  - [x] 8.1 Create the palette and Environment_Value_Band_B module
    - Create `game/render3d/city/palette.ts` (Gaslamp_Palette starting values from the design) and `game/render3d/city/environment-band.ts` (`BAND_B` as named constants in one module). The wall band is 0.08 to 0.16 (not 0.06), asphalt 0.02 to 0.04, kerb and sidewalk 0.04 to 0.08, roof 0.08 to 0.18. Add a test that `BAND_B.wall.min` is at least 2 times `BAND_B.asphalt.max`.
    - Make `visibility.ts` re-export Band B. Keep Spec A's `ENV_VALUE_MIN`, `ENV_VALUE_MAX` and `ENV_SAT_MAX` for now so existing tests still compile; task 13.2 removes them.
    - _Requirements: 10.1, 10.3, 10.4, 10.5, 10.10_

  - [x] 8.2 Implement wall and roof geometry at three facade levels
    - Create `game/render3d/city/facade.ts` and `roof.ts`: F0, F1, F2 wall profiles (at most 12 triangles per segment, 10, 6 and 2 as in the design), smooth normals with a chamfer on convex corners over 30°, flat roof caps with a lighter edge ring at F0, one merged buffer per material, and the `wallsLow` and `roofsLow` shapes (F2 and cap only).
    - Write palette colour and a top-to-bottom vertex-colour gradient (lighter at the roof). Colour choice uses `hash32(seed, id) % 3` with a jitter of at most ±6%.
    - _Requirements: 4.1, 4.4, 4.5, 4.6, 4.7, 4.8, 5.1, 5.6_

  - [x] 8.3 Implement the window table and wall shader changes
    - Create `game/render3d/city/windows.ts`: `BAY_WIDTH = 2`, `FLOOR_HEIGHT = 3`, `buildWindowTable` (R8 data texture, lit share in `[0.15, 0.45)` per building, none under 40 m², cap of 1M windows). Add the `aWin` attribute and `texelFetch` lookup to the wall shader in `materials.ts` and `window-texture.ts`, with `WINDOW_BLOOM_GAIN = 0.5` in the bloom-only render.
    - At the Low tier create no window table and draw all windows dark.
    - _Requirements: 5.2, 5.3, 5.4, 5.7, 11.2_

  - [ ]* 8.4 Write property tests for facades and windows
    - **Property 7: Wall segments are bounded and well formed**
    - **Property 11: Facades are palette-coloured, deterministic and sparsely lit**
    - Property 10 (baked walls lighter at the roof) needs the polygon bake, so it is written in task 13.3.
    - **Validates: Requirements 4.1, 4.4, 4.5, 4.7, 5.1, 5.2, 5.3, 5.4, 10.5**

- [x] 9. Slab, mist and fog
  - [x] 9.1 Implement the slab outline
    - Create `game/render3d/city/slab-outline.ts`: `SLAB_MARGIN_M = 20`, `SLAB_GRID_M = 2`, `slabOutline(points, segments)` using a distance field, marching squares at the margin level, the largest outer contour, Douglas-Peucker at 1.2 m with the halving fallback, and the deterministic bridge for several components. It works with no footprints.
    - _Requirements: 6.1, 6.5, 6.6, 6.8, 6.10_

  - [x] 9.2 Implement the deck mesh and the mist ring
    - Create `slab-mesh.ts` (top inset 0.8 m at y = -0.06, bevel to y = -0.86, side to y = -4.06 with a stone-to-soil gradient, parks and plazas at y = -0.04, one vertex-coloured mesh) and `mist.ts` (ring 40 m outward at y = -3.5, alpha 0.6 to 0, transparent, no depth write).
    - Delete the old ground plane that reaches `2 × SKY_RADIUS` in `scene-world.ts`. No rectangular plate may remain.
    - The slab, bevel and side are drawn on every tier.
    - _Requirements: 6.2, 6.3, 6.4, 6.9, 7.1, 7.4, 7.5, 12.1_

  - [ ]* 9.3 Write property tests for the slab
    - **Property 12: The slab outline contains the city and is simple**
    - **Property 13: The deck covers the outline and nothing lies beyond it**
    - **Property 14: Mist and fog never hide the play area**
    - **Validates: Requirements 6.1, 6.2, 6.5, 6.6, 6.10, 7.1, 7.4, 7.5**

- [x] 10. Camera framing
  - [x] 10.1 Implement `fitCameraToPoints` and the frame points
    - In `camera.ts` add `fitCameraToPoints` and `slabFitMargins` (side = max(16, ceil(0.02 × width) + 2), top = 84, bottom = max(32, ceil(0.02 × height) + 2)). Keep `fitCamera(extent, ...)` as a wrapper. Keep `TILT_DEG = 35`.
    - Create `game/render3d/city/frame-points.ts` (convex hull of the outline at y = 0 and y = -4.06 and of every roof vertex). Create `game/render3d/city/max-height.ts` exporting `MAX_HEIGHT = 30` (Open Question 16, tunable by Forest) and put every roof vertex into the frame points at `MAX_HEIGHT`, so the pose does not depend on the occlusion caps. Replace `MAX_BUILDING_HEIGHT` in `camera.ts` accordingly (keep it until 14.1 if old code still reads it). Make `gl-renderer.ts` refit on Stage or canvas change.
    - Re-derive the fill thresholds in `camera.prop.test.ts` (0.83 and 0.8) for the new framing.
    - _Requirements: 7.3, 8.1, 8.2, 8.3, 8.4_

  - [ ]* 10.2 Write property tests for the camera
    - **Property 15: The camera frames the slab and every street**
    - Run at all five Test_Viewports, with idle-drift variants.
    - **Validates: Requirements 7.3, 8.1, 8.2, 8.4**

- [x] 11. Checkpoint - data, geometry and camera
  - Ensure `npm test` and `npx tsc --noEmit` pass. Ask the user if questions arise.

- [x] 12. Streets drawn as streets
  - [x] 12.1 Implement kerbs, sidewalks, corners, markings and crosswalks
    - Create `game/render3d/city/street-detail.ts` and change `streets.ts`: generalise `appendStrip` to `appendSlopedStrip`, build asphalt, kerb (top 10.6 to 11.0 at 0.2 m, face at 10.6) and sidewalk (11.0 to 14.0 at 0.2 m) on both sides, junction trim at `JUNCTION_CLEAR_M = 10` with kerb return arcs and sidewalk wedges for degree 3 or more, square end caps at dead ends, dashed lane markings (3 m every 8 m, 0.25 m wide, only on stretches over 12 m), and crosswalks (6 stripes at 10 to 12 m from the junction on arms of 12 m or more).
    - Put kerbs, markings and crosswalks into one `streetDetail` mesh with vertex colours. Keep `STREET_REACH`, gaslamp positions and Lamp_Pools unchanged.
    - Delete `streets.glow`, the `glow` material, `edgeGlow` and `EDGE_GLOW_3D`.
    - Kerbs, sidewalks, crosswalks, buildings and the slab edge stay on every tier.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.9, 9.10_

  - [ ]* 12.2 Write property tests for street detail
    - **Property 16: Streets have the full cross-section on both sides**
    - **Property 17: Markings and crosswalks follow their length rules**
    - Add a source scan test: no `EDGE_GLOW_3D`, `edgeGlow` anywhere.
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.5, 9.7**

- [x] 13. Light, Band B and trees
  - [x] 13.1 Move the key light and tune against Band B
    - In `lighting.ts` set `KEY_DIR = normalize([-0.35, 0.72, 0.60])` and keep the visible moon where it is. Change `HEMI_SKY_COLOUR` from violet `#4a3a82` to a blue-grey near hue 217°. Re-tune `MOON_INTENSITY` and `HEMI_INTENSITY`.
    - In `shading-model.ts` replace the fixed moon cosine with the cosine for a given surface normal (up-facing 0.72, south-facing 0.60), and return linear RGB so tests can compute rendered hue.
    - Tune the palette so every class lands in its Band B range (walls 0.08 to 0.16 including the ±6% jitter, so every wall is at least 2 times the asphalt upper bound of 0.04), with saturation at most 0.40 and hue outside 240° to 300°. Keep the light count at most 2.
    - _Requirements: 5.5, 10.2, 10.3, 10.4, 10.6, 10.7_

  - [x] 13.2 Update Spec A tests to Band B
    - Change `contrast.test.ts`, the Greyscale_Test, `bake-apply.test.ts`, `lighting.test.ts` and `world-pipeline.test.ts` to use Band B instead of bypassing it. Remove Spec A's `ENV_VALUE_MIN`, `ENV_VALUE_MAX` and `ENV_SAT_MAX` once no test imports them. Update `bake-apply.ts` and `createBakeField` so the nearest-footprint distance uses polygon edges (0 inside) instead of rectangles; keep the 8 m bucket grid and an adapter that turns the old rectangles into rings until task 14.1 removes them.
    - Run the Greyscale_Test at 1536×864 and 1920×1080 on synthetic footprints. The real-footprint version is task 17.3.
    - _Requirements: 10.1, 10.8, 10.9, 4.8, 9.7_

  - [ ]* 13.3 Write property tests for Band B and Actor contrast
    - **Property 18: The environment stays inside Band B** (wall luminance in 0.08 to 0.16 for every seed and index, and `BAND_B.wall.min >= 2 * BAND_B.asphalt.max`)
    - **Property 19: Actors stay brightest**
    - **Property 10: Baked walls are lighter at the roof**
    - **Validates: Requirements 4.8, 5.5, 9.6, 10.3, 10.4, 10.6, 10.7, 10.8**

  - [x] 13.4 Implement trees and sway
    - Create `game/render3d/city/trees.ts`: `placeTrees(maze, footprints, deck, seed)` (24 m spacing, alternating sides at 12.7 m, none within 14 m of a junction or inside a footprint, plus a seeded lattice inside parks), the `treeScale` subset rule, one merged 26-triangle tree geometry, one `InstancedMesh` on the `MAIN` layer, and `treeSway(tick, index, reduceMotion)` returning 0 under Reduce_Motion. Apply sway in the vertex shader through a shared uniform pair. Low tier draws no trees. With no city, trees still line the streets.
    - Make lamp flicker and any new animation static under Reduce_Motion.
    - _Requirements: 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 17.3_

  - [ ]* 13.5 Write property tests for trees and motion
    - **Property 21: Trees are placed deterministically and clear of streets and buildings**
    - **Property 22: Reduce_Motion freezes the new animation**
    - **Validates: Requirements 12.3, 12.4, 12.6, 12.8, 17.3**

- [x] 14. Scene wiring, budget levers and removal of synthetic code
  - [x] 14.1 Wire the new scene data and meshes
    - Change `scene-data.ts` so `buildSceneData(maze, city)` follows the design's `SceneData` shape and runs clip, heights, facades, windows, slab, streets, trees and the bake in order. With `city = null` it builds streets, slab and trees only.
    - Change `scene-world.ts`, `scene.ts` and `materials.ts` to create the meshes with the layers in the design's draw-call table (`deck` `MAIN|AO`, `asphalt` and `sidewalk` `MAIN|AO`, `streetDetail` `MAIN`, `walls` `MAIN`, `wallsLow` `AO|OCCLUDER`, `roofs` `MAIN`, `roofsLow` `OCCLUDER`, `trees` `MAIN`, `mist` `MAIN`). Set `userData.fcClass` on every mesh. Only the lit-window path reaches the Bloom_Set.
    - Rewrite `game/render3d/buildings.ts` and `footprints.ts` to remove the synthetic grid code, and remove `setbackMask`, `groupFootprints`, the synthetic `MAX_HEIGHT = 9` and `OCCLUSION_TAN` in `footprints.ts`, and `MAX_BUILDING_HEIGHT` in `camera.ts`. Remove or rewrite the tests that assert on synthetic footprints. Move `readability-occlusion.prop.test.ts` to the new modules.
    - _Requirements: 4.6, 11.1, 13.1, 13.2, 13.3, 13.4, 13.5, 14.6_

  - [ ]* 14.2 Write property tests for the Bloom_Set and determinism
    - **Property 20: Only windows glow**
    - **Property 24: The same inputs give the same city**
    - Add scene audits per tier: deck, kerbs, sidewalks, crosswalks and walls present on all three; trees and window table absent on Low. Extend the texture audit to the new materials. Assert Wolfy `#bd7f40` and the Actor triangle totals are unchanged. Confirm the no-random scan covers the new files.
    - **Validates: Requirements 2.8, 3.4, 6.8, 9.10, 11.1, 11.2, 11.4, 17.1, 17.2, 17.4, 19.1**

  - [x] 14.3 Apply the lever ladder and check the budget (stop-and-report step)
    - Run `chooseLevers` on the real counts of the built scene (the real Gaslamp street counts, and the real footprint counts once the real file exists; until then use the fixture-based and estimated counts and mark the result PROVISIONAL). Check in the result as `game/render3d/city/detail-config.ts` (`DETAIL = { facade, treeScale, footprintKeep }`) and apply it in the scene build.
    - Update `scene-budget.test.ts` to run on the Gaslamp Stage with Woody, four Monsters, all pickups and the Actor_Discs at every tier, counting every pass including GTAO, against the fixed caps (80 calls, 250,000 triangles).
    - If the full ladder cannot fit the caps (`ok: false`, or the measured scene still exceeds a cap), STOP. Do not raise any cap and do not continue to tasks 15 and 16. Report to Forest: the final setting tried, triangles and calls per category and tier, the margin over each cap, and the options (for example fewer footprints, lower Actor cost, a tier change).
    - Record the chosen `DETAIL` and the new Triangle_Split in Measured results.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 15.1, 15.2, 15.3_

  - [x] 14.4 Measure the bundle and scene build time
    - Run `npm run build` and `npm run check:bundle`. Record the size in Measured results (this is the size before the frame-check hook exists; task 16.4 measures again). If the sum exceeds 250 KB gzip, STOP and report to Forest; do not raise the budget.
    - Time the Gaslamp scene build (clip, heights, outline, bake) with the available data and record it against the 400 ms target.
    - _Requirements: 16.1, 16.2, 16.3_

- [x] 15. 15A. Browser gate 1 fixes, then checkpoint
  - Source: `docs/planning/2026.11.14/kiroween26_spec-b-browser-gate_2026.11.14.1905.md` (Claude's browser gate after task 14.1). These four sub-tasks come before the frame checks (task 16). The existing task numbers are unchanged.
  - **Bundle headroom is only 30 bytes** (`npm run check:bundle` reports 255,970 of 256,000). Every sub-task that adds production code MUST keep `npm run check:bundle` passing. If it cannot, STOP and report to Forest. Do not use a lazy chunk or dynamic import to get around the budget, and do not raise the budget.
  - Each of 15.1 to 15.4 is done only when its own test passes AND both `npm test` and `npx tsc --noEmit` pass. Record the results.

  - [x] 15.1 F1: keep street, kerb, sidewalk and lane-marking geometry inside the slab top
    - A grey strip leaves the east end of the middle east-west street and runs from the slab's east edge into the sky. Find the cause (a corridor that leaves the bounding box, or a mesh that is not clipped to the Slab_Outline) and fix it. Clip every street, kerb, sidewalk, lane-marking and crosswalk mesh to the Slab_Outline, and drop any corridor piece that lies fully outside.
    - Add a test, on the real Gaslamp scene (`maze/presets/gaslamp.buildings.json` now exists) and on synthetic data, that every street, kerb, sidewalk, marking and crosswalk vertex lies inside the Slab_Outline (point-in-polygon, with a tolerance of at most 1 cm).
    - _Requirements: 6.2, 9.1, 9.2, 9.3, 20.1_

  - [x] 15.2 F2: make the slab hull contain every Actor_Disc, den and pickup
    - The monster den disc at the west end of the bottom east-west street hangs over the void. Add every Actor_Disc position, the den position and every pickup position to the points the Slab_Outline hull is built from, then grow by the Slab_Margin as before (Requirement 6.1 keeps its single margin of 20 m). Keep the outline deterministic (Requirement 6.8).
    - Add a test with the real Gaslamp maze: every Actor_Disc, den and pickup position, converted to world coordinates, lies inside the Slab_Outline with a distance to the outline edge of at least `SLAB_MARGIN_M` minus the grid allowance (one grid cell, stated as a named constant in the test).
    - _Requirements: 6.1, 6.2, 6.8_

  - [x] 15.3 F3: clip parks, plazas and trees to the slab top
    - A dark green quad floats in the void below and left of the den. Clip Green_Areas and Plaza_Areas to the Slab_Outline, and drop any Tree whose base lies outside the outline.
    - Add a test, on the real Gaslamp scene and on synthetic data, that for every mesh in the scene, no environment mesh vertex lies outside the Slab_Outline grown by the bevel width and the Slab_Side width. Meshes that are the slab itself are excluded by name, and the test fails if the exclusion list is empty of the slab or contains anything else.
    - _Requirements: 6.2, 12.1, 12.2, 12.3_

  - [x] 15.4 F4: make kerbs, lane markings and crosswalks visible at play zoom
    - At play zoom the kerbs and sidewalks are faint and no lane markings or crosswalks can be seen. Raise the kerb, marking and crosswalk contrast within the Environment_Value_Band_B limits, and widen the kerb, dash and crosswalk stripe where needed. Stay inside the street triangle budget. Keep every one of these meshes out of the Bloom_Set (Requirement 11.1).
    - Add a test that uses the fitted camera to project the geometry at 1920×1080 and 1536×864 and checks, in CSS pixels at both viewports, that the kerb width, the dash length and the crosswalk stripe width are each at least a named minimum constant (state the values in `thresholds` for the test and justify them in a comment). Add a luminance-ratio check that the kerb colour is at least 1.3 times the asphalt luminance (Requirement 9.8 criterion for the kerb), and that markings and crosswalks have at least the stated contrast to asphalt.
    - State in the test file header that this is a CPU model. The true rendered-frame measurement is done by the frame checks in task 16 and by Claude in the browser, and that measurement is the gate for F4.
    - Run `npm run check:bundle` and record the size. If it fails, STOP and report.
    - _Requirements: 9.8, 11.1, 14.1, 18.2_

  - [x] 15.5 Checkpoint - scene complete
    - Ensure `npm test` and `npx tsc --noEmit` pass, that `npm run check:bundle` passes, and that task 14.3 did not stop on the budget. Ask the user if questions arise.

  - [x] 15.6 F2 (still a miss in the browser): make the slab contain the den disc as drawn
    - Source: `docs/planning/2026.11.14/kiroween26_spec-b-browser-gate_2026.11.14.1905.md`, section "Re-check, 2026-11-14 20:23 PT". The den disc at the west end of the bottom east-west street still hangs half off the slab in the browser, although the 15.2 test passes.
    - Step 1, find why the 15.2 test and the renderer disagree. Check, and record in Measured results, each of: the den disc centre and radius as drawn; the scene-space conversion; the `DISC_MAX_M` cap against the actual drawn scale; and whether the slab outline is built before, or without, the den position.
    - Step 2, fix: build the slab hull from the same den, Actor_Disc and pickup positions and radii that the renderer draws. Use one shared source (one function or table that both the renderer and the slab code read), not a parallel calculation. The hull extends at least 6 m beyond each disc radius. Keep the outline deterministic (Requirement 6.8) and keep the single 20 m Slab_Margin (Requirement 6.1).
    - Step 3, test against the rendered scene objects: build the real Gaslamp scene through the production renderer path (scene handle, `updateScene` at round start). Read each disc, den and pickup mesh's world position and drawn radius from the scene, and assert that every point of each disc circle (sampled around the full circumference) lies inside the slab outline by at least 6 m. Keep the 15.2 test only if it is still valid; otherwise replace it.
    - Bundle: the headroom is 26 bytes. Offset any growth by simplifying this spec's own code. If that is impossible, STOP and report the exact bytes. No lazy chunk and no budget raise.
    - Done only when `npm test` AND `npx tsc --noEmit` pass, and `npm run build` and `npm run check:bundle` pass. Record all four results.
    - _Requirements: 6.1, 6.2, 6.8, 20.1_

  - [x] 15.7 L1: find and fix the page main-thread block after a reload (about 20 s against the 400 ms scene build target)
    - Source: the same "Re-check, 2026-11-14 20:23 PT" section. The scene build target is the 400 ms from task 14.4.
    - Do not start or stop the dev server on port 5173. Measure in Node/Vitest with the frame-check hook loaded where it applies. Time every stage of the browser load path on the real Gaslamp file: `loadCityFile` parse, `validateCity`, `clipAll`, `scaledHeights` (including `capPoses` and `buildingCaps`), the slab outline distance field, facades, windows, trees, bake, `buildWorld`, and the DEV hook import and its install. If the dev server is already running, Claude may confirm in the browser.
    - Find the long task and fix it. Prefer an algorithmic fix (bucket grids, early exits). Do not use a Web Worker or lazy chunk unless it adds no production bytes. Also re-check that the removal of the trees `inAny` prefilter in task 15.4 is not the cause.
    - Add a test that builds the full Gaslamp scene from the real file and stays under 400 ms, with a stated allowance for CI noise (a named constant), plus a looser hard ceiling (for example 1,500 ms) so the test is not flaky.
    - Record the per-stage timings, before and after the fix, in `design.md` Measured results.
    - Bundle: the headroom is 26 bytes. Offset any growth by simplifying this spec's own code. If that is impossible, STOP and report the exact bytes. No lazy chunk and no budget raise.
    - Done only when `npm test` AND `npx tsc --noEmit` pass, and `npm run build` and `npm run check:bundle` pass. Record all four results.
    - _Requirements: 14.4, 20.1_

- [x] 16. Frame checks
  - [x] 16.1 Extract `renderEmitters` and implement the pure metrics
    - In `pipeline/selective-bloom.ts` extract `renderEmitters` so the hook can reuse it. Create `game/render3d/frame-check/classes.ts`, `thresholds.ts` (`MIN_CLASS_PIXELS = 200`, `RING_FRACTION = 0.02`, and the check thresholds) and `metrics.ts` with the pure `measureFrame(rgba, ids, emitters, width, height)` for FC1 to FC5, ignoring pixels whose 3×3 neighbourhood mixes classes and failing any check whose class has under 200 pixels.
    - _Requirements: 18.2, 18.3_

  - [x] 16.2 Implement the in-page hook and the procedure document
    - Create `game/render3d/frame-check/id-render.ts`, `hook.ts` and `target.ts`. `target.ts` is a few lines (`registerFrameCheckTarget`, `getFrameCheckTarget`) and is the only frame-check module the render code imports; `gl-renderer.ts` registers the renderer, scene and camera through it. `hook.ts`, `metrics.ts`, `thresholds.ts`, `classes.ts` and `id-render.ts` are imported by nothing except the hook.
    - Load the hook from the entry code only (`game/main.ts`), as a dynamic `import()` behind `if (import.meta.env.DEV)` only. There is no `?framecheck=1` production path (Forest, 2026-11-14, after the bundle stop in task 14.4): a production build drops the branch, so no hook chunk is emitted. The hook must not be statically imported anywhere, and nothing under `game/render3d` outside `frame-check/` may import `hook.ts`, `metrics.ts` or `id-render.ts`. Loading the hook changes nothing visible; `run()` hides the HUD and forces intro progress to 1 while it measures, and restores both afterwards. It installs `window.__frameCheck = { run, classNames }` as in the design.
    - Add a source scan test for the import rule above and a test that the guard text (`import.meta.env.DEV`, with no `framecheck` query parameter) is the only way `main.ts` reaches the hook.
    - Create `docs/frame-checks.md` stating how each Frame_Check is measured, which pixels count as asphalt, wall, kerb and Bloom_Set, and the steps for Claude (use the dev server that is already running on 5173; the agent does not start or stop it; set viewport 1536×864 or 1920×1080; load `/?quality=high`, then `medium`, then `low`; the dev server loads the hook by itself; call `window.__frameCheck.run()`).
    - The agent does not run the browser gate. Claude does.
    - _Requirements: 7.2, 7.3, 9.8, 10.2, 11.3, 18.2, 18.3, 18.5_

  - [ ]* 16.3 Write property tests for frame metrics
    - **Property 25: Frame metrics are exact**
    - **Validates: Requirements 18.2**

  - [x] 16.4 Check the hook is out of the production chunks and re-measure the bundle (stop-and-report step)
    - Run `npm run build` and `npm run check:bundle`. Record in Measured results the total and the margin to 250 KB. The hook is development-only, so the production build has no hook chunk and the hook adds 0 bytes to the sum; only `target.ts`, the `userData.fcClass` tags, the `uIdMode` uniform and `renderEmitters` remain in the production chunks, and their cost is the change from the task 14.4 figure.
    - Search the built files under `dist/assets` (use the search tool, not a shell script) for strings only the frame-check modules contain (`__frameCheck`, `measureFrame`, `MIN_CLASS_PIXELS`). They must appear in NO built chunk. Record the result. If hook code is in the entry or `render3d` chunk, fix the import structure (task 16.2 rules) and re-run.
    - If the sum of all JavaScript is still over 250 KB gzip, STOP and report to Forest with the per-chunk sizes. Do not raise the budget, and do not remove the hook or the clipping library without Forest's decision.
    - _Requirements: 16.1, 16.2, 16.3_

- [x] 17. Real-data tests **[BLOCKED ON CLAUDE'S FILE]**
  - Do not start this group until `maze/presets/gaslamp.buildings.json` is committed by Claude. Claude's gate: run `npm run fetch:buildings` once, commit the file, confirm `git diff` shows `maze/presets/gaslamp.json` unchanged, and confirm no real-data test is skipped.
  - [x] 17.1 Real-footprint clipping, occlusion and outline tests
    - Using `tests/support/gaslamp-buildings.ts`: assert no clipped footprint intersects a Street_Corridor (3.6); run the occlusion test with the real footprints and the real fitted camera at all five Test_Viewports (4.3); assert the Gaslamp outline area is at most 92% of the outline's own bounding rectangle (6.7). If 6.7 fails, STOP and report; do not loosen the rule.
    - _Requirements: 3.6, 4.3, 6.7_

  - [x] 17.2 Re-measure the Triangle_Split with the real city and re-run the levers
    - **Note: this task was cancelled mid-run once. Before doing anything else, run `git diff` (and `git status`) and review any partial edits left by that run; keep, finish or revert them deliberately, and record what you found.**
    - Repeat tasks 2.1 and 14.3 on the real footprints. Replace every PROVISIONAL entry in Measured results with real numbers (footprints after clipping, wall segments, trees, windows, median capped height, outline area), and update `detail-config.ts` if the ladder lands on a different setting.
    - If the full ladder cannot fit the caps with the real data, STOP and report to Forest as in task 14.3. Do not raise any cap.
    - _Requirements: 14.2, 14.3, 15.1, 15.2_

  - [x] 17.3 Real-footprint greyscale test and budget test
    - Run the Greyscale_Test with real buildings present at 1536×864 and 1920×1080 (Luminance_Ratio at least 3:1 per Actor). Run the budget test with the real city at every tier. Re-run `npm run build` and `npm run check:bundle` and record the size.
    - _Requirements: 10.8, 10.9, 14.1, 14.5, 16.1, 16.2_

- [x] 18. Attribution, README and final gate
  - [x] 18.1 Attribution and README
    - Confirm "© OpenStreetMap contributors" shows in the game (add it if the new city or camera framing hides it) and in the README. Add to the README that the building data is ODbL-derived and cached under `maze/presets/`. Add a test that scans the README and the attribution label.
    - _Requirements: 19.2, 19.3_

  - [x] 18.2 Final gate
    - Run `npm test`, `npm run test:prop` and `npx tsc --noEmit`, all passing. Confirm a clean `npm ci` in Docker passes if any dependency changed. Confirm the Measured results section is filled for everything the agent can measure, and list what waits for Claude (fetch, FC1 to FC5 in the browser at both viewports and all tiers, screenshots, frame-time p95).
    - _Requirements: 16.2, 20.1, 20.2, 20.3, 20.4, 20.5_

- [x] 19. Final checkpoint
  - Ensure all tests pass and `npx tsc --noEmit` is clean. Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional test sub-tasks, but a task is only done when `npm test` and `npx tsc --noEmit` both pass. Every gameplay or rendering rule needs a test (Requirement 20.3), so skip an optional test only if an equivalent test exists elsewhere.
- Stop-and-report points: 2.4 (estimate does not fit), 5.2, 14.4 and 16.4 (bundle over 250 KB), 14.3 and 17.2 (lever ladder cannot fit the caps), 17.1 (outline over 92%). At each, report and wait for Forest. Never raise a cap.
- Items for Claude, outside the agent's work: run `npm run fetch:buildings` and commit the file; run the Frame_Checks in the browser; the Docker `npm ci` if the agent cannot run Docker; the usage log.
- Open questions 1 to 15 in `design.md` were closed by Forest on 2026-11-14. Do not change their resolutions without his approval. Question 16 (`MAX_HEIGHT`, proposed 30 m) is open and Forest may tune it.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1", "4.1", "5.1", "5.3", "8.1"] },
    { "id": 2, "tasks": ["1.2", "2.2", "4.2", "5.2", "6.1", "8.2"] },
    { "id": 3, "tasks": ["2.3", "2.4", "4.3", "6.2", "7.1", "8.3", "9.1"] },
    { "id": 4, "tasks": ["6.3", "7.2", "8.4", "9.2", "13.1"] },
    { "id": 5, "tasks": ["9.3", "10.1", "12.1", "13.4"] },
    { "id": 6, "tasks": ["7.3", "10.2", "12.2", "13.2", "13.5"] },
    { "id": 7, "tasks": ["7.4", "13.3", "14.1"] },
    { "id": 8, "tasks": ["14.2", "14.3"] },
    { "id": 9, "tasks": ["14.4", "15.1"] },
    { "id": 10, "tasks": ["15.2"] },
    { "id": 11, "tasks": ["15.3"] },
    { "id": 12, "tasks": ["15.4"] },
    { "id": 13, "tasks": ["16.1"] },
    { "id": 14, "tasks": ["16.2", "16.3"] },
    { "id": 15, "tasks": ["15.6", "16.4", "17.1"] },
    { "id": 16, "tasks": ["15.7"] },
    { "id": 17, "tasks": ["17.2"] },
    { "id": 18, "tasks": ["17.3", "18.1"] },
    { "id": 19, "tasks": ["18.2"] }
  ]
}
```
