# Implementation Plan: Visual Gothic Tracking (Spec C)

## Overview

Language: TypeScript (Three.js 0.187, Vitest, fast-check). The work follows Forest's priority order, with the P1 bone saving first (approved): the cheaper bone, then real-time soft shadows, then castle heights, roofs, see-through fade and hidden-Actor outlines, then facade detail, then tracking spotlights, then colour grade, then D1 (Drac). The simulation, planner, MCP server, controls and Renderer_2D are not changed.

### Order: P1 bone saving first (approved by Forest)

Forest approved moving the P1 bone change (bone 288 to 48 triangles, bloom proxy 36 to 12) ahead of shadows, because it frees about 125,000 triangles at High and Medium. It is task 12.1 and runs first, before task 2.1. It keeps its number, so the groups are not in numeric order in the file. The old Drac and bloom-check tasks 12.2 and 12.3 are now 15.1 and 15.2.

- Spec B left High at 245,689 triangles and 74 calls. The cheapest shadow caster set alone (19,035 triangles in 3 calls) takes High to about 264,724, over the 250,000 cap. Task 12.1 removes that problem.
- The vignette fold and the pass-through grade pass of the design's original Stage 0 are not part of task 12.1. They arrive later in task 11.1. Until then High reaches exactly 80 calls at Stage 2 (the design counts 79 with the fold). That is at the cap, not over it, so it passes, but it leaves no margin.
- Stage reporting: after each stage (tasks 12.1, 2.5, 6.4, 8.3, 9.2, 11.2, 15.2 and 13.1) the implementer reports the triangle and draw-call totals per tier (High, Medium, Low). If a cap (80 calls or 250,000 triangles) would be exceeded, the agent stops and reports (Requirements 1.8 and 16.3). It never raises a cap and never drops a requirement silently.

### Rules for every task

- Every task ends with `npm test` and `npx tsc --noEmit` both passing. A task is not done until they pass.
- Browser Frame_Checks (FC1 to FC5, F4, ablations, frame time) are Claude's gate. The agent records in its report that the CPU tests pass and the browser run is pending (Requirement 10.8).
- The Frame_Budget caps are 80 draw calls and 250,000 triangles at every tier. They are never raised. Over the cap: stop and report.
- No network fetch. Do not start or stop the dev server on port 5173. Do not edit `docs/kiro-usage-log.md`.
- Shell is Windows PowerShell. No `&&`. No `Math.random()` and no wall-clock time in new code; use `hash32` from `prng.ts`.
- No dependency changes are planned. If one becomes necessary, pin the exact version and run a clean `npm ci` in Docker before committing.
- Keep each new file under about 300 lines. Property tests use `propConfig` from `tests/support/prop-config.ts`, at least 100 runs, and the tag `Feature: visual-gothic-tracking, Property N: <text>`.
- Tests are part of each task. Property tests sit inside the task of the code they check, so no task is optional.
- Each removed or changed assertion in an existing test is listed in the task report (Requirement 3.9).
- After every build task, run `npm run build` and then `npm run check:bundle`, and report the exact total gzip size printed.

## Tasks

- [x] 1. Bundle report (no byte cap)
  - [x] 1.1 Turn `check:bundle` into a report
    - In `scripts/check-bundle.ts`, delete the gzip-sum comparison, its exported constant and its message. Keep `FORBIDDEN_IN_ENTRY`, `entryNames`, `readDist`.
    - `checkBundle(files)` returns `BundleReport { ok, totalGzipBytes, files: { name, gzipBytes, entry }[], problems }`. `ok` is false only when an entry chunk contains the text `WebGLRenderer`.
    - `main()` prints one line per chunk, then `total: <KB> gzip (<n> chunks)`, then any problems. It exits 1 only when `ok` is false or `dist` is unreadable; otherwise 0, whatever the sizes.
    - Rewrite `tests/scripts/check-bundle.test.ts`: keep the `entryNames` examples, drop every byte-cap assertion (list them in the report), add examples for a very large chunk set with exit 0 and for `WebGLRenderer` in an entry chunk with a non-zero exit.
    - Run `npm run build`, then `npm run check:bundle`. Report the exact total gzip size.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [x] 1.2 Add property tests for the bundle report
    - **Property 1: Bundle report never fails on size** (any chunk sizes, no `WebGLRenderer` in entry chunks: `ok` true, total equals the sum, one entry per chunk, exit 0)
    - **Property 2: Entry chunk with WebGLRenderer fails** (text inserted at any position: `ok` false, problem names the chunk, exit non-zero)
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4**
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 12. Treats (P1) first: cheaper bone (approved to run before shadows)
  - [x] 12.1 Cheaper bone and lower treat bloom
    - This task is independent of the shadow tasks and runs before task 2.1. It frees the triangle budget that the shadow pass and the roofs need.
    - `buildBoneGeometry`: 8-segment open-ended shaft (16 triangles) plus four `SphereGeometry(0.55, 4, 2)` lobes (32 triangles), 48 in total, x extent 4.6 m. Bloom proxy becomes the 12-triangle `buildBoneAoBoxGeometry`; `TREAT_BLOOM_INTENSITY` 0.5 to 0.25. Eaten, hidden and respawn logic and `visibleTreatIndices` unchanged; treats never cast shadows. Power-up unchanged.
    - Update the bone geometry and budget tests; the budget test must show the saving (about 114,000 triangles from the bones and 11,400 from the proxy at High and Medium).
    - Stage report: record triangles and draw calls per tier (High, Medium, Low) after this task. If a cap would be exceeded, stop and report; do not raise it.
    - Frame time before and after is a browser measurement for Claude's gate; record "pending" in the report.
    - Run `npm run build`, then `npm run check:bundle`, and report the exact total gzip size.
    - **Property 26: Bone geometry and treat visibility**
    - **Validates: Requirements 13.1, 13.2, 13.3, 13.4, 13.5, 13.7, 13.8**
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8_

- [x] 2. Real-time soft shadows (Forest's priority 1)
  - [x] 2.1 Spike S1 and shadow configuration
    - Spike S1 (code and unit-level checks only, no network): confirm the plan that `renderer.shadowMap.autoUpdate = false` plus one `needsUpdate = true` per frame draws the map once, and that three's shadow chunks can be merged into the wall `ShaderMaterial` (`lights: true`, `UniformsLib.lights`, the `shadowmap_*` includes). Record the finding. If the chunks cannot be used, use the design's fallback: own PCF with `uShadowMap` and `uShadowMatrix` uniforms.
    - Create `game/render3d/shadow/shadow-config.ts`: pure `shadowConfig(slab, maxHeight, tier)` returning `enabled`, `mapSize` (4096 High, 2048 Medium, 0 Low), light-space frustum fitted to the slab box extruded to `MAX_TOTAL_HEIGHT` (59 m) and padded one texel, `lightPosition`, `target`, `bias` -0.0005, `normalBias` 1.5 texels, `radius` 2 texels.
    - Create `game/render3d/shadow/shadow-rig.ts`: `applyShadowTier(gl, light, config)` (sets `shadowMap.enabled`, `type = PCFShadowMap`, `autoUpdate = false`, `castShadow`, map size, ortho bounds, biases; disposes the map only when the size changes; never touches geometry) and `markShadowDirty(gl)`.
    - Tests: example test prints the texel size on the Gaslamp slab (record it in Measured results). 
    - **Property 4: Shadow configuration follows the tier and is fixed**
    - **Property 6: Tier changes do not touch geometry** (flags only; geometry identity and vertex counts unchanged across any tier sequence)
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.7, 2.10, 2.12**
    - _Requirements: 2.1, 2.2, 2.3, 2.7, 2.10, 2.12_

  - [x] 2.2 Caster and receiver flags, moon light, wall shader receive
    - Set `castShadow = true` on the Moon_Key_Light in `game/render3d/lighting.ts` (the renderer ignores it while shadows are disabled).
    - Set mesh flags at build time per the design table: `walls`, `trees` cast and receive; `asphalt`, `sidewalk`, `streetDetail`, `deck` receive only; pickups, contact blobs, ground discs and lamp pools neither. The coarse `roofs` / `roofDetail` flags are added in task 5.3.
    - In the wall shader (split `wall-shader.ts` out of `window-texture.ts`), add shadow receive with the shadow term scaling only the key-light share of the wall shade (`0.75 + 0.25 * key`).
    - Update `tests/game/render3d/lighting.test.ts` (castShadow true) and `environment-band.test.ts` (the ambient-only value stays inside the Value band).
    - **Property 5: Casters and receivers are exactly the specified meshes** (for the meshes that exist at this task; extend the table in 5.3 and 6.3)
    - **Validates: Requirements 2.4, 2.5, 2.8, 2.9, 13.8**
    - _Requirements: 2.4, 2.5, 2.8, 2.9, 13.8_

  - [x] 2.3 Wire shadows into the pipeline and Low handle
    - In `pipeline/pipeline.ts` and `gl-renderer.ts`, stop forcing `shadowMap.enabled = false`; call `applyShadowTier` for the current tier and call `markShadowDirty` once per frame before `composer.render` at High and Medium. The Low handle never calls it.
    - Shadow allocation or first-draw failure falls back to the existing low handle with one warning through the `warn` hook.
    - Tests: stub renderer shows `needsUpdate` set once per frame at High and Medium and never at Low; tier switching changes flags only; failure path falls back to Low.
    - _Requirements: 2.1, 2.7, 2.10, 15.8_

  - [x] 2.4 Spike S2 and merged Actor silhouette mesh (shadow use)
    - Spike S2: check that a custom depth material on one merged mesh with a five-matrix uniform array works as a shadow caster. If not, use the design's fallback (`castShadow` on the five rig bodies, 9 more calls) and stop and report if that breaks the 80-call cap.
    - Create `game/render3d/actor-silhouettes.ts`: one geometry with the five Actor bodies (at most 1,200 triangles each, static pose), per-vertex actor index, five model matrices, five colours; `buildSilhouettes(rigs)`. `castShadow = true` with the custom depth material; layers `MAIN` only. In this task it is drawn in the shadow pass only (the colour-pass x-ray draw is task 6.3).
    - Report the real triangle count of the merged bodies.
    - Tests: five matrices follow the Actors each frame, geometry is deterministic, triangle count per Actor is at most 1,200.
    - _Requirements: 2.4, 6.4, 15.2_

  - [x] 2.5 Shadow budget model and budget gate
    - Extend `city/budget-model.ts` with `shadow`, `silhouette`, `spotlight` rows and `Counts` fields `roofAllowance` and `shadowCasters`; add caster-detail levers to `leverLadder` (trees out of the shadow pass, roof coarse share 40% to 25%, Actor shadow off) before any map-size lever. Add `countShadow(root, layerMask)` to `scene-stats.ts`.
    - Update `triangle-split.test.ts`, `scene-budget.test.ts` and `pass-cost.ts` to show the shadow pass as its own column at every tier. Keep the cap constants `Object.freeze`d with a test on their values.
    - Run the budget tests. Record per-pass triangles and calls per tier in Measured results.
    - Gate: if High or Medium exceeds 80 calls or 250,000 triangles, stop and report with the numbers. Do not raise a cap.
    - Run `npm run build`, then `npm run check:bundle`, and report the exact total gzip size.
    - **Property 3: Every tier fits the Frame_Budget** (shadow rows included)
    - **Validates: Requirements 1.7, 1.9, 2.11, 2.13**
    - _Requirements: 1.7, 1.8, 1.9, 2.11, 2.13, 16.3_

- [x] 3. Checkpoint - Shadows
  - Ensure all tests pass (`npm test`, `npx tsc --noEmit`), ask the user if questions arise.

- [x] 4. Heights and camera fit (Forest's priority 2)
  - [x] 4.1 New height rule
    - Set `MAX_HEIGHT = 45`, `SPIRE_MAX_RISE_M = 14`, `MAX_TOTAL_HEIGHT = 59` in `city/max-height.ts`. Add `clampHeight(raw)`.
    - In `city/loader.ts`, keep the order (height tag, levels × 3.5, seeded) and change the seeded range to 12 to 36 m inclusive (`UNKNOWN_HEIGHT_MIN_M = 12`, `UNKNOWN_HEIGHT_SPAN = 25`).
    - Rewrite `city/heights.ts`: remove `buildingCaps`, `capPosesFor`, `capPoses`, `scaledHeights`, `CAP_VIEWPORTS` and `BuildingSpec.cap`; keep `streetTargets` and `TARGET_SPACING_M`. In `scene-city.ts` use `clampHeight(b.height)`.
    - Replace `tests/game/render3d/city/heights.test.ts` with the new height rules and list each removed assertion in the report.
    - **Property 7: Building heights follow the tag, the seed and the limit**
    - **Property 8: Height order is kept below the limit**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.9**
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.9_

  - [x] 4.2 Slab camera fit with roof-fit fallback
    - Add `mode: "slab" | "roofs"` to `framePoints` in `city/frame-points.ts` and a `CAMERA_FIT_MODE` constant defaulting to `"slab"` (slab bottom and ground points only). `"roofs"` keeps the old behaviour with roofs at `MAX_HEIGHT`.
    - Run the readability tests with `"slab"`. If any fails, set `CAMERA_FIT_MODE = "roofs"` and report the failing test (Requirement 3.8). Note in the report that browser FC3 decides whether tall northern buildings cross the 2% border.
    - Update `frame-points.test.ts` (MAX_HEIGHT 45, new mode) and `scene-city.test.ts` (slab fill threshold).
    - **Property 28: Camera fit covers the slab**
    - **Validates: Requirements 3.7, 3.8**
    - _Requirements: 3.7, 3.8_

  - [x] 4.3 Update occlusion and readability tests to the new rule
    - Update `tests/game/render3d/readability-occlusion.prop.test.ts` and `tests/support/occlusion.ts`: "no hidden street point" becomes "every hiding building is in the occluder set" (the occluder function arrives in task 6.1; until then keep the test compiling with a stub that task 6.1 replaces, and record this in the report).
    - List every removed assertion in the report.
    - _Requirements: 3.5, 3.9_

- [x] 5. Gothic castle rooflines (Forest's priority 2)
  - [x] 5.1 Roof plan and style rules
    - Create `city/roof-style.ts` with `planRoofs(buildings, seed)` and the constants: base style parapet 35%, gable 30%, hip 35% by `hash32(seed ^ ROOF_SALT, id)`; non-convex rings (convexity under 0.85) or area under 40 m² fall back to parapet; `TURRET_MIN_AREA_M2 = 400`, `TURRET_TWO_AREA_M2 = 1200`; tallest `TOWER_POOL = 20%` by height (ties by id), `ceil(0.5 × pool)` get a tower, 60% spire and 40% bell by hash rank.
    - **Property 9: Roof plans are deterministic, non-flat and follow the rules**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.13**
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.13_

  - [x] 5.2 Roof geometry
    - Create `city/roof-gothic.ts` (parapet with coping strip and merlons, gable, hip) and `city/roof-towers.ts` (8-sided turret with conical cap, spire, bell tower). Pure buffers with `aBid`, `aEdge` and `uv` (metres divided by 2). Eave ring equals the clipped footprint ring; features overhang by at most `ROOF_OVERHANG_M = 0.6`.
    - Original designs only; no real landmark.
    - Tests: triangle counts per style within the design estimates, determinism.
    - **Property 10: Roof geometry stays inside its footprint** (convex rings; Gaslamp rings stay out of street corridors and inside the slab outline)
    - **Validates: Requirements 4.6, 4.8, 4.11, 4.12**
    - _Requirements: 4.6, 4.8, 4.11, 4.12_

  - [x] 5.3 Roof trim, coarse and detail meshes, scene wiring
    - Create `city/roof-trim.ts`: fit the plan set to `ROOF_ALLOWANCE` (High 60,000, Medium 36,000, Low 12,000) with the deterministic trim order from the design; every building keeps the minimum non-flat style at every tier.
    - Rewrite `city/roof.ts` to return `coarse` (base caps plus coarse volumes, 40% of the allowance) and `detail` (finials, merlons, trim) buffers. In `scene-city.ts` build `roofs` (`castShadow` true) and `roofDetail` (`castShadow` false), both `receiveShadow` true, both merged draws. Extend the Property 5 table to these meshes.
    - A tier change after build rebuilds only the two roof buffers; shadow on/off never does.
    - Report the measured roof triangles per tier and the CPU build time.
    - **Property 11: Roof triangles obey the tier allowance**
    - **Property 27: Scene builders are deterministic** (walls, roofs, roofDetail byte-equal on repeated builds; no `Math.random()` in new modules)
    - **Validates: Requirements 2.6, 4.9, 4.10, 4.14, 15.2, 15.3**
    - _Requirements: 2.6, 4.9, 4.10, 4.14, 15.2, 15.3_

  - [x] 5.4 Arched lit windows
    - In `wall-shader.ts`, draw the window cell as a rectangle in the lower 55% and a half-ellipse in the upper 45% in the fragment shader. No triangles added. The lit-window table is unchanged, so the lit-window count and Bloom_Set area do not change.
    - Tests: shader string contains the arch term; lit-window table byte-equal to before.
    - _Requirements: 4.7, 7.7_

  - [x] 5.5 Castle silhouette, window density and height report
    - Source: browser gate 1, `docs/planning/2026.11.15/kiroween26_spec-c-browser-gate_2026.11.15.0135.md` (C1, C2, C3). This task runs after task 6.4 (it depends on the Stage 2 numbers) and before checkpoint 7. High is at 79 of 80 calls, so every change here must add no draw call.
    - **C1 stronger castle silhouettes** (`roof-style.ts`, `roof-gothic.ts`, `roof-towers.ts`, `roof-trim.ts`): pitched (gable and hip) roofs at least 50° steep; merlons at least 1.2 m tall and 1.5 m wide; turrets on footprints over about 300 m² (`TURRET_MIN_AREA_M2` 400 to 300) with tall conical caps (cap height at least 1.5 × (turret radius × 2)); spires or bell towers at least 8 m above the roofline on the tallest buildings; a slightly lighter roof-edge trim so silhouettes separate from the walls (baked vertex colour only, mean roof value stays in the existing band).
    - Spend the roof allowance (High 60,000, Medium 36,000, Low 12,000) on big shapes first: change the trim order in `roof-trim.ts` so merlon and small detail levels are trimmed before turret, cap, spire and pitch volumes. Every building keeps its minimum non-flat style at every tier. Before the change, record the baseline: turret threshold 400 m² and roof features total 42,998 triangles at High.
    - Update the tests of `roof-style`, `roof-gothic`, `roof-towers` and `roof-trim`, plus any pinned roof triangle numbers. List every changed or removed assertion in the report (old value, new value).
    - **C2 windows** (`windows.ts`, `wall-shader.ts`): about half the current window density at about 2× the size, arched (keep the task 5.4 arch term), 25 to 35% lit, and per-window brightness variation from `hash32` (no `Math.random()`). Keep the lit-window table rules and the Bloom_Set area rules (share at most 0.02 at every tier). Update the pinned lit-window count and Bloom_Set area test numbers and list each old and new value.
    - **C3 height report**: add a test or script-free example test that prints the minimum, median and maximum building height in scene metres for the Gaslamp city after the cap removal. Confirm the seeded 12 to 36 m range and `MAX_HEIGHT` 45 apply (heights tagged by OSM may differ; report how many buildings use each source). Confirm the slab camera fit did not shrink the scene: compare the camera distance and slab fill ratio under `CAMERA_FIT_MODE` `"slab"` against `"roofs"` at the test viewports. If the slab fit is smaller, report the numbers. Do not change heights or the fit mode in this task. Record the result in the `design.md` Measured results section.
    - Budget gate: totals must stay within 80 calls and 250,000 triangles at every tier (never raise a cap). If over, use the lever ladder from task 2.5 (trees out of the shadow pass, roof coarse share 40% to 25%, Actor shadow off, then the roof allowance); if still impossible, stop and report with the numbers. Report triangle and draw-call totals per tier (High, Medium, Low).
    - Definition of done: `npm test` and `npx tsc --noEmit` both pass. The browser check is pending for Claude; record that in the report. Run `npm run build`, then `npm run check:bundle`, and report the exact total gzip size.
    - **Property 9** (updated roof-plan rules) and **Property 11** (roof triangles obey the tier allowance) must still pass with the new numbers; add examples for the new minimums (50° pitch, 1.2 m by 1.5 m merlons, cap ratio, 8 m spire rise).
    - **Validates: Requirements 3.7, 3.8, 4.1, 4.2, 4.3, 4.4, 4.5, 4.9, 4.10, 7.7, 12.4**
    - _Requirements: 3.1, 3.2, 3.7, 3.8, 4.1, 4.2, 4.3, 4.4, 4.5, 4.7, 4.9, 4.10, 7.7, 12.4, 16.3_

- [x] 6. See-through fade and hidden-Actor outlines (Forest's priority 2)
  - [x] 6.1 Occluder index and sight-line query
    - Create `city/occlusion.ts` with the edge grid and `walkCells` moved from `heights.ts`, `buildOccluderIndex(rings, heights)` and `findOccluders(index, { pose, targets })` returning one byte per building. Targets: each Actor at y = 3 m plus `streetTargets` samples within 15 m at y = 0 (about 55 points). A building occludes when the sight line crosses a ring edge below `height + roof rise`. The function reads only camera position, targets and footprints, and returns no occluders when the camera is at or below ground.
    - Replace the task 4.3 stub in the occlusion test support with this function.
    - **Property 12: Occluder set equals the exact sight-line test**
    - **Property 15: Fade and spotlight code leave inputs unchanged** (the `findOccluders` part; `stepFade` in 6.2, `spotlightFor` in 9.1)
    - **Validates: Requirements 5.1, 5.6, 5.7, 5.10**
    - _Requirements: 5.1, 5.6, 5.7_

  - [x] 6.2 Fade state, shader chunks and per-frame upload
    - Create `city/fade-state.ts` with `stepFade(prev, target, dtS, reduceMotion)` and constants `FADE_MAX_REMOVED = 0.85`, `FADE_IN_S = 0.25`, `FADE_OUT_S = 0.4`, `FADE_HOLD_S = 0.3`. Reduce_Motion returns the target at once.
    - Create `fade-material.ts` with the vertex read of the R8 fade table (`aBid`, `uFadeTable`, flat `vFade`) and the fragment 4×4 Bayer discard that keeps edge pixels (`vEdge`) in a brightened building colour. Apply to walls (custom shader) and both roof meshes (`onBeforeCompile`). Shadow depth materials stay unpatched, so a faded building keeps its full shadow. Add `aBid` and `aEdge` to wall buffers.
    - Per frame: run `findOccluders`, step the per-building `Float32Array`, write changed bytes into a 256-wide R8 `DataTexture`, set `needsUpdate` only when a byte changed. Fade table creation failure disables fade with one warning. Fade applies at every tier and adds no draw call.
    - **Property 13: Fade state is bounded, monotone and immediate under Reduce_Motion**
    - **Property 14: Dither mask keeps the outline**
    - **Property 15** (the `stepFade` part)
    - **Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.7, 5.8, 5.9, 5.11**
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.7, 5.8, 5.9, 5.11_

  - [x] 6.3 Through-wall Actor outlines (Spike S3)
    - Spike S3: check that `GreaterDepth` with the composer's MSAA depth buffer shows the silhouette only behind walls. Fallback: render the silhouette in a pass after RenderPass with the depth texture bound.
    - Draw `actorSilhouettes` in the colour pass with `depthFunc: GreaterDepth`, `depthWrite: false`, `transparent: true`, `renderOrder = ACTOR_RENDER_ORDER + 1`, layers `MAIN` only (never `BLOOM`). Alpha `0.35 + 0.6 × rim`. One call for all five outlines, drawn at every tier. Existing front outline hulls unchanged.
    - Add `silhouetteColour(actor, form, own)` returning the Signature_Colour, or `FRIGHTENED_DISC_COLOUR` for frightened forms.
    - Extend the Property 5 table with `actorSilhouettes`.
    - **Property 16: Silhouette colour follows the Actor and the form** (including 3:1 contrast against the darkest and lightest Environment colours in the Value band)
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8**
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8_

  - [x] 6.4 Stage 2 budget gate
    - Update the budget model and tests for roofs, `roofDetail`, fade and silhouettes at every tier. Record per-pass triangles and calls per tier in Measured results.
    - Gate: if any tier exceeds 80 calls or 250,000 triangles, stop and report. The lever order is the ladder from task 2.5 (trees out of the shadow pass, coarse share, Actor shadow, then roof allowance). Do not raise a cap.
    - Run `npm run build`, then `npm run check:bundle`, and report the exact total gzip size.
    - **Validates: Requirements 1.7, 1.9, 4.9, 16.3**
    - _Requirements: 1.7, 1.8, 1.9, 16.2, 16.3_

- [x] 7. Checkpoint - Castle, fade and outlines
  - Ensure all tests pass (`npm test`, `npx tsc --noEmit`), ask the user if questions arise.

- [x] 8. Procedural facade and roof detail (Forest's priority 3)
  - [x] 8.1 Facade material choice and roof texture data
    - Create `city/facade-detail.ts`: material per building (brick 40%, stucco 35%, stone 25%) by `hash32`; `patternMultiplier(kind, u, v)` in [0.82, 1.12] with mean within 1% of 1; window tint from `hash32(seed, windowIndex)` within ±8% red and green, ±12% blue, kept warm (`r ≥ g ≥ b`).
    - Create `city/roof-texture.ts`: 64×64 slate `DataTexture` bytes from the Seed, mean luminance 0.92, ±8% tile jitter, darker joints.
    - **Property 25: Facade detail is deterministic and keeps the mean**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.5, 7.6**
    - _Requirements: 7.1, 7.2, 7.3, 7.5, 7.6_

  - [x] 8.2 Wall and roof shader detail
    - In `wall-shader.ts`, draw running-bond brick (0.9 m by 0.45 m), stucco noise (two octaves, amplitude 0.05) and ashlar (1.5 m by 0.75 m) from the TS constants, and the per-window tint. Give the roof Lambert material the slate `map` with repeat wrapping and divide the vertex colour factor by 0.92 so the mean roof value stays in the existing band.
    - No new triangles, draw calls or render targets. Facade code and texture data stay in the lazily loaded render3d chunk.
    - Tests: shader strings contain each pattern; lit-window count and Bloom_Set area unchanged; budget unchanged.
    - _Requirements: 7.1, 7.4, 7.7, 7.8, 7.9_

  - [x] 8.3 Stage 3 gate and entry-chunk rule
    - Run the budget tests (must equal the Stage 2 numbers). Confirm the entry chunk has no `WebGLRenderer` and no facade code.
    - Run `npm run build`, then `npm run check:bundle`, and report the exact total gzip size.
    - **Validates: Requirements 7.8, 7.9, 7.10**
    - _Requirements: 7.8, 7.9, 7.10_

- [x] 9. Tracking spotlights (Forest's priority 4)
  - [x] 9.1 Spotlight model
    - Create `spotlight-model.ts`: `spotlightFor(input, slabDistance)` returning colour (Signature_Colour, `FRIGHTENED_DISC_COLOUR` when frightened), intensity (1.0, times `DEN_DIM = 0.4` in the den, `discPulse` exactly 1 under Reduce_Motion) and diameter `POOL_SCALE (1.35) × disc diameter`, limited so the circle stays at least 6 m inside the slab edge.
    - **Property 17: Spotlight model**
    - **Property 15** (the `spotlightFor` part)
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.12, 8.13**
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.12, 8.13_

  - [x] 9.2 Spotlight drawing in the ground-disc mesh
    - Grow the ground-disc `InstancedMesh` from 5 to 10 instances: 0 to 4 stay the discs, 5 to 9 are the pools. Patch the shared material with a per-instance `aPool` attribute: pool alpha `0.55 × (1 − r)²` from the disc edge to the pool edge, 0 inside the disc edge, normal alpha blending. Add `spotlights.ts` to write the instances each frame. Layers `MAIN` only, no `castShadow`, no light object (light count stays 2). No light cone (default off).
    - Add the `spotlight` budget row (0 calls, +120 triangles) and update the budget tests.
    - **Property 18: Spotlight pool is visible** (estimated pool area outside the disc at least `minDetailPixels` at each test viewport)
    - **Validates: Requirements 8.6, 8.8, 8.10, 8.11**
    - _Requirements: 8.6, 8.8, 8.10, 8.11_

- [x] 10. Frame-check hook and street-detail (F4) preparation
  - [x] 10.1 New classes and ID frame changes
    - In `frame-check/`, add classes `spotlightWoody`, `spotlightWolfy`, `spotlightDrac`, `spotlightMummie`, `spotlightFranky` before `other`. `ringExcluded(actor)` returns the base list plus that Actor's own pool class only.
    - `id-render.ts`: ground-disc instance class by index through `instanceColor` (restored afterwards); `idMaterial` copies `depthFunc`; `actorSilhouettes` per-vertex class so hidden pixels count as the Actor; `mergeFadeIds(apply, solid)` for faded building pixels; `run()` settles fades first.
    - **Property 21: Frame-check classes are counted as specified**
    - **Validates: Requirements 10.4, 10.5, 10.6, 10.7**
    - _Requirements: 10.4, 10.5, 10.6, 10.7_

  - [x] 10.2 Report fields and ablation support
    - Add `fc1.wallPixels`, `fc1.roofPixels`, each Actor's visible pixel count (silhouette pixels included), and `run({ ablate })` with `"pools" | "pickups" | "discs" | "lift"` returning `f4.ablations: { name, laneMarkingPixels, crosswalkPixels }[]`. The hook stays DEV-only and absent from production builds.
    - Update `docs/frame-checks.md` with the new fields and ablation usage (documentation of the hook, not usage-log).
    - **Property 22: Detail classes are counted and scaled**
    - **Validates: Requirements 10.1, 10.2, 10.3, 11.1, 11.7, 12.6**
    - _Requirements: 10.1, 10.2, 10.3, 11.1, 11.7, 12.6_

  - [x] 10.3 F4 CPU checks (H1 to H5)
    - Add `projectedDetail(viewport, pose)` (pure; clean pixels `max(0, w − 2) × max(0, h − 2)` per projected quad) and tests A to D from the design: class array length equals vertex count with both MARKING and CROSSWALK present (H5); projected clean pixels at each test viewport (H2); dash arc length not covered by treats at least 0.35 (H3); lamp-pool coverage of crosswalk quads (H1).
    - Apply a fix only where a CPU test proves the cause (for example H2: `DASH_WIDTH_M` 0.6 to 2.0). Otherwise record "cause pending the browser ablation (Claude)" in the report and make no fix.
    - Test walls: estimated south-facing wall area is at least 5 × `MIN_CLASS_PIXELS`, and estimated Bloom_Set share is at most 0.02 at every tier.
    - **Property 23: Street detail is large enough and not buried by treats**
    - **Property 24: Walls are visible with a margin**
    - **Validates: Requirements 7.7, 11.2, 11.3, 11.4, 11.6, 12.4, 12.5**
    - _Requirements: 7.7, 11.2, 11.3, 11.4, 11.6, 12.4, 12.5_

- [x] 11. Colour grade (Forest's priority 5)
  - [x] 11.1 Grade maths and pass
    - Create `pipeline/grade.ts` with `GRADE_SHADOW_GAINS`, `GRADE_LIGHT_GAINS`, `GRADE_W_LOW`, `GRADE_W_HIGH` and pure `gradeColour(rgb, strength)` (luminance-preserving split tone, deterministic).
    - Create `pipeline/grade-pass.ts` (`GradeOutputPass`): tone mapping and sRGB as in `OutputPass`, then the grade, then the vignette, with GLSL built from the same constants. It replaces `OutputPass` and the separate vignette at High and Medium (one full-screen draw instead of two). A compile failure falls back to `OutputPass` with one warning. Low keeps its direct render and vignette quad, with no grade. No render target added.
    - Update the pass-list tests (GTAO stays in High; the pass list ends with the grade pass at High and Medium).
    - **Property 19: Colour grade preserves luminance and shifts hue as specified**
    - **Property 20: Colour grade keeps contrast ratios**
    - **Validates: Requirements 1.6, 9.1, 9.2, 9.3, 9.5, 9.6, 9.7, 9.8**
    - _Requirements: 1.6, 9.1, 9.2, 9.3, 9.5, 9.6, 9.7, 9.8_

  - [x] 11.2 Stage 5 gate
    - Confirm the HUD is not graded (HTML over the canvas) with a test on the DOM structure. Run the budget tests and record per-pass numbers per tier.
    - Run `npm run build`, then `npm run check:bundle`, and report the exact total gzip size.
    - _Requirements: 9.4, 9.6, 1.7_

- [ ] 15. Drac (D1) (Forest's priority 6)
  - [ ] 15.1 Drac readability
    - In `characters/drac.ts`: deeper violet bell (hue 255° to 285°, saturation at least 0.65, albedo relative luminance at least the current bell's), `DRAC_BELL_RADIUS_SCALE = 1.4`, a larger cape flare, and an outline hull built from a mesh that includes the bell. Estimated clean pixels at 1920×1080 at least 260; footprint stays within `ACTOR_FOOTPRINT_CAP_M` (28 m).
    - Compare the other four rigs by geometry hash against the previous values: they must not change.
    - Update the footprint table test if the Drac footprint changes and report the change.
    - **Validates: Requirements 14.1, 14.2, 14.3, 14.4, 14.5, 14.6**
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_

  - [ ] 15.2 Bloom tuning check
    - Add a CPU estimate that the Bloom_Set share (lit windows, treat proxies, lamp heads, spotlights) is at most 0.02 at every tier, and that treat bloom intensity is not above `0.25`.
    - Run the budget tests and report triangles and draw calls per tier. If a cap would be exceeded, stop and report; do not raise it.
    - _Requirements: 12.4, 13.3_

- [ ] 13. Final budget and measured results
  - [ ] 13.1 Final Frame_Budget run and report
    - Run the full budget tests at every tier and fill the Measured results table in `design.md` for the rows that need no browser (bundle total after each stage, per-pass triangles and calls per tier and stage, real Actor body triangles, shadow texel size). Mark browser rows (F4 ablations, FC1 to FC5 and F4 at both viewports, frame time) as "pending, Claude".
    - Confirm the caps are still 80 and 250,000, the light count is 2, and `package.json` and `package-lock.json` are unchanged (or, if a dependency changed, a clean `npm ci` passed in Docker).
    - Run `npm run build`, then `npm run check:bundle`, and report the exact total gzip size.
    - Report that the CPU tests pass and that the browser Frame_Checks are pending.
    - _Requirements: 1.5, 1.7, 1.9, 10.8, 15.4, 15.5, 15.7_

- [ ] 14. Final checkpoint
  - Ensure all tests pass (`npm test`, `npx tsc --noEmit`), ask the user if questions arise.

## Notes

- Forest approved the P1-first order: task 12.1 runs before task 2.1.
- Forest approved all design defaults for questions 1 to 15 (resolved in requirements.md and design.md). The camera tilt follows the code: 35° from vertical, a 55° pitch.
- After each stage the implementer reports triangle and draw-call totals per tier. If a cap would be exceeded, stop and report; never raise it.
- Renumbering: the old tasks 12.2 and 12.3 are now 15.1 and 15.2. All other numbers are unchanged.
- Browser Frame_Checks, F4 ablations and frame-time measurements are Claude's gate.
- Property 3 (budget) is extended in tasks 12.1, 2.5, 6.4, 9.2, 11.2 and 15.2 as each feature lands.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "12.1"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["2.2", "4.1"] },
    { "id": 4, "tasks": ["2.3", "4.2"] },
    { "id": 5, "tasks": ["2.4", "4.3"] },
    { "id": 6, "tasks": ["2.5"] },
    { "id": 7, "tasks": ["5.1"] },
    { "id": 8, "tasks": ["5.2"] },
    { "id": 9, "tasks": ["5.3"] },
    { "id": 10, "tasks": ["5.4", "6.1"] },
    { "id": 11, "tasks": ["6.2"] },
    { "id": 12, "tasks": ["6.3"] },
    { "id": 13, "tasks": ["6.4"] },
    { "id": 14, "tasks": ["5.5"] },
    { "id": 15, "tasks": ["8.1"] },
    { "id": 16, "tasks": ["8.2", "9.1"] },
    { "id": 17, "tasks": ["8.3", "9.2"] },
    { "id": 18, "tasks": ["10.1"] },
    { "id": 19, "tasks": ["10.2"] },
    { "id": 20, "tasks": ["10.3", "11.1"] },
    { "id": 21, "tasks": ["11.2"] },
    { "id": 22, "tasks": ["15.1"] },
    { "id": 23, "tasks": ["15.2"] },
    { "id": 24, "tasks": ["13.1"] }
  ]
}
```
