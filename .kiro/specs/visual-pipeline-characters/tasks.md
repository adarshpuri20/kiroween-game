# Implementation Plan: Visual Pipeline and Characters (Spec A)

## Overview

Language: TypeScript (Three.js 0.187, Vitest, fast-check). The work changes how Renderer_3D draws and leaves the simulation, planner, MCP server, controls and Renderer_2D alone. Order: frozen baselines and pure quality logic first, then the pipeline pieces, lighting and the baked environment, characters (with rim light and value gradient), pickups, lamp pools and contact blobs as small modules, then the wiring in `scene-world.ts`, `scene.ts` and `gl-renderer.ts`, then the CPU-rendered Greyscale_Test and silhouette test, then the budget and cross-cutting tests.

Rules for every task:

- Each task carries its own tests. No task is optional. A task is done only when `npm test` passes (property tests also with `npm run test:prop`).
- Shell is Windows PowerShell. Run commands one at a time or chain with `;`. Never use `&&`.
- Do not start or stop the dev server on port 5173.
- Dependencies must not change. No `npm install`, so no Docker `npm ci` check is needed. Task 7.2 confirms that `package.json` and `package-lock.json` are unchanged. The CPU rasteriser in tasks 6.4 to 6.6 is plain TypeScript test support code, not a new package.
- No `Math.random` and no wall-clock time in new code. Animation phase comes from `state.tick`. Only the Tier_Probe uses an injected clock.
- Keep every new file under about 300 lines. Property tests use fast-check with at least 100 runs and the tag `Feature: visual-pipeline-characters, Property N: <text>`.
- Do not edit `docs/kiro-usage-log.md`. Manual checks listed in the design are recorded by Claude, not by these tasks.
- Task numbers match the references in `design.md`: 1.1 (frozen table), 2.3 (GTAO tuning), 2.4 (lighting and environment desaturation), 2.5 (bake), 3.7 (rim, lift and ramp tuning), 6.1 (wall brightness), 6.6 (silhouette review), 7.2 (measured results).

## Tasks

- [x] 1. Baselines and quality logic
  - [x] 1.1 Capture the frozen footprint and height table
    - Before changing any actor code, write a snapshot test in `tests/game/render3d/footprint-table.test.ts` that records the current `MONSTER_HEIGHTS`, `monsterFootprint(slot, form)` for every monster and form, and Woody's height and footprint, plus the monster anchors at the five Test_Viewports (the three existing ones, 1536×864 and 1920×1080).
    - Create `game/render3d/footprint-table.ts` with the frozen `HEIGHTS_M` and `FOOTPRINT_M` (active, frightened, den) from those numbers.
    - Switch `monsterFootprint` and `MONSTER_HEIGHTS` to read the table, keeping the old part-list derivation until task 3.6 removes it. The snapshot test must stay green.
    - Confirm in `game-loop.ts` and `app.ts` that `state.resetEpoch` is the round-start signal the renderer already uses to skip the intro, and add a small test that pins this.
    - _Requirements: 16.2, 16.5, 7.9_

  - [x] 1.2 Implement the Tier_Selector and Quality_Override parser
    - Create `game/render3d/quality/tier-selector.ts` with `TIER_HIGH_MAX_MS = 14`, `TIER_MEDIUM_MAX_MS = 22`, `MIN_PROBE_FRAMES = 10`, `percentile95` (nearest rank on a sorted copy) and `selectTier`. Do not modify the input list.
    - Create `game/render3d/quality/quality-override.ts` with `parseQualityOverride(search)`: last `quality` parameter wins, only `high`, `medium`, `low` accepted, otherwise `null`.
    - Tests: unit tests for the thresholds at 14 and 22 ms, empty list, 9 and 10 samples, and query strings such as `?quality=high`, `?a=1&quality=low`, `?quality=ultra`, `?quality=`.
    - **Property 1: Tier selection follows the 95th percentile** (Validates: Requirements 3.3, 3.4)
    - **Property 2: Tier selection is pure and order-independent** (Validates: Requirements 3.5, 14.3)
    - **Property 4: Quality override parsing** (Validates: Requirements 3.7, 3.8)
    - _Requirements: 3.3, 3.4, 3.5, 3.7, 3.8, 14.3_

  - [x] 1.3 Implement the TierController (Tier_Probe state machine)
    - Create `game/render3d/quality/tier-controller.ts` with `createTierController({ override, nowMs })`, `onRoundStart`, `onFrame`, `tier`, `probing`. Preallocated `Float64Array(512)` sample buffer. With an override: tier fixed from the first frame, `probing` always false. Without: tier `high` while probing, `selectTier` once `nowMs() - start >= 2000`, then fixed until the next `onRoundStart`.
    - Tests: unit tests with a fake clock (probe ends at exactly 2000 ms, fewer than 10 frames gives `medium`, 512-sample cap, second round restarts the probe, override skips the probe).
    - **Property 3: The tier is fixed from the probe end to the next round** (Validates: Requirements 3.1, 3.2, 3.6, 3.7)
    - _Requirements: 3.1, 3.2, 3.6, 3.7, 3.10_

  - [x] 1.4 Implement the per-tier pass list and renderer config
    - Create `game/render3d/quality/pass-list.ts` with `passList(tier)` (high: render, gtao, bloom, output; medium: render, bloom, output with half-resolution bloom; low: empty; SMAAPass was removed in the task 7.2 corrections) and a config function returning `bloomScale`, `usesComposer` and `msaa` per tier (`msaa` is true in every tier: 4-sample composer targets in high and medium, the canvas `antialias: true` in low). Export `bufferRatio(dpr)` here if it is not already exported elsewhere, keeping the current behaviour (min(dpr, 2), 1 for non-finite or below 1).
    - Tests: exact pass list and order per tier, no SMAA pass and output last after bloom in high and medium, GTAO only in high, no composer and hardware MSAA flag in low, `bufferRatio` cap and the NaN, 0, negative and above-2 cases.
    - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3_

- [x] 2. Pipeline modules, lighting and baked environment
  - [x] 2.1 Add layer constants and the layered pass wrapper
    - Create `game/render3d/pipeline/layers.ts` (bits `MAIN`, `AO`, `BLOOM`, `OCCLUDER`, `PROXY`, and a `setLayers(object, mask)` helper that enables the given bits on the object and its children) and `layered-pass.ts` (wraps a pass, sets the camera `layers.mask` for the pass and restores it, also when the pass throws; no allocation).
    - Tests: the wrapper sets and restores the mask (including on throw), `setLayers` on nested groups, a layer audit helper that later tasks reuse.
    - _Requirements: 4.1, 4.2, 4.6, 5.1_

  - [x] 2.2 Implement the material swap and Selective_Bloom pass
    - Create `pipeline/material-swap.ts` (`apply` and `restore` over preallocated arrays, one shared black `MeshBasicMaterial`, sets and clears the wall `uBloomOnly` uniform) and `pipeline/selective-bloom.ts` (a `Pass` subclass: layer mask `BLOOM | OCCLUDER`, background and fog nulled, render to a half-float bloom target at scale 1 or 0.5, `UnrealBloomPass` with threshold 0, additive blend onto the read buffer, everything restored in `finally`, `setSize`, `dispose`). Constants `BLOOM_STRENGTH` and `BLOOM_RADIUS` start at the design values.
    - Import only the named example modules by path (`three/examples/jsm/postprocessing/UnrealBloomPass.js`, `Pass.js`, and the `CopyShader` path), not a barrel.
    - Tests with a stub renderer: apply then restore leaves every original material, `uBloomOnly` is 0, and background, fog and camera mask are restored; a throwing render step still restores; `dispose` disposes the target and the inner pass; a CPU model check that the additive blend clamps to the disc colour.
    - **Property 10: Bloom restores every material it changed** (Validates: Requirements 4.3)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

  - [x] 2.3 Implement the Pipeline builder with resize and dispose
    - Create `pipeline/pipeline.ts`: build the `EffectComposer` from `passList(tier)` (RenderPass, GTAOPass wrapped with the `AO` mask, `SelectiveBloomPass`, OutputPass; half-float render targets with `samples: 4` for hardware MSAA, no SMAAPass), `render()`, `resize(w, h, ratio)` calling `setPixelRatio` then `setSize`, `dispose()` for the composer, every pass and every target. GTAO radius 3 (at most 4 m), `blendIntensity` 0.85, no shadow maps. Tune `distanceExponent`, `thickness` and `scale` and record the values in the file header. In low, return a direct-render handle with no composer.
    - Catch construction errors and a non-WebGL2 renderer: one `console.warn`, return a low-tier handle (no `console.error`). A pass that throws skips the frame and counts a failure; after 3 consecutive failures request the low tier.
    - Tests with stubbed passes and renderer: pass order per tier, every pass resized to the CSS size and `bufferRatio(dpr)`, dispose called exactly once on every pass and target, construction failure falls back to low with one warning, three consecutive failures drop to low, GTAO radius at most 4, shadow map disabled, no light casts shadows.
    - **Property 9: Every pass is resized to the same buffer size** (Validates: Requirements 1.5, 2.1, 2.5)
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.6, 2.1, 2.2, 2.5, 5.1, 5.2, 5.3_

  - [x] 2.4 Implement the lighting set-up, the CPU shading model and the visibility rules
    - Create `game/render3d/lighting.ts` (one `DirectionalLight` "moonlight" `#9fb4ff` along (-190, 190, -285), one `HemisphereLight` "hemisphere" `#4a3a82` / `#1c1236` at (0, 1, 0), `MOON_INTENSITY` and `HEMI_INTENSITY` constants, `castShadow = false`) and `pipeline/shading-model.ts` (Lambert radiance `albedo / π × intensity × cosθ`, `acesFilmic`, sRGB transfer, WCAG luminance, `ASPHALT_RENDERED_MAX_LUM = 0.035`, and `renderedValue(albedoLinear, ao, poolAdd)`).
    - Create `game/render3d/visibility.ts` with `ENV_VALUE_MIN = 0.01`, `ENV_VALUE_MAX = 0.12`, `ENV_SAT_MAX = 0.45`, `ACTOR_SAT_MIN = 0.45`, `hslSaturation(hex)` and `relativeLuminance(linear)`.
    - Tune the two light intensities with the model so the rendered asphalt luminance is at most 0.035 and at least 0.01, and record the chosen values in the file header comment.
    - Check every environment base colour (ground, sidewalk, asphalt, wall, roof, lamp post) for HSL saturation at most 0.45. Desaturate any colour above it (the night-purple ground may be), record the new hex values in a comment next to each constant, and update the hex expectations in `contrast.test.ts` in the same task so it stays green.
    - Tests: exactly two lights (one directional, one hemisphere), none casting shadows, moon direction and `cosθ = 190 / 391`, asphalt luminance inside [0.01, 0.035], `acesFilmic` anchors, every environment base colour rendered inside the Environment_Value_Band at the AO minimum and at the pool peak, saturation at most 0.45, `hslSaturation` of known colours (`#bd7f40` is about 0.49, `#9a8570` about 0.17).
    - **Property 13: Tone mapping is monotone and bounded** (Validates: Requirements 8.6, 9.10)
    - _Requirements: 6.1, 6.3, 6.6, 8.6, 9.10, 17.2, 17.3, 17.9_

  - [x] 2.5 Implement the Baked_Lighting maths, the environment geometry helpers and the bake
    - Create `game/render3d/baked/bake-lighting.ts` with the `BAKE` constants and the pure `aoFactorGround`, `aoFactorWall`, `poolFalloff` and `bakeVertexColour` (colour = albedo × ao + tint × `POOL_GAIN` × falloff). Tune `POOL_GAIN` with `shading-model.ts` so the ground at a lamp base renders at `BAKE_POOL_PEAK_LUM = 0.06` or below, and record it in the file header.
    - Create `game/render3d/baked/env-geometry.ts` with the pure `subdivideForBake(positions, indices, maxEdgeM, zones)` (splits triangles longer than `CELL_M` only within `POOL_RADIUS_M + AO_RADIUS_M` of a lamp or `AO_RADIUS_M` of a footprint) and `bevelFootprint(polygon, bevelM)` (0.8 m chamfer of each vertical corner and the roof edge, smooth averaged normals, an extra edge loop on each wall at `WALL_AO_HEIGHT_M`).
    - Create `game/render3d/baked/bake-apply.ts`: runs once at scene build, uses an 8 m uniform grid built in a fixed order for the nearest-footprint and nearest-lamp distances, and writes the linear `color` attribute of the ground, sidewalk, asphalt, wall, roof and lamp-post geometries. It adds no mesh. With no lamps it bakes AO only, with no buildings pool light only, and it never throws. Call it from the scene build in `scene-world.ts` (the wall shader and `vertexColors` wiring comes in task 6.1). Measure the bake time on the Gaslamp Stage and record it in the file header (target 150 ms or less).
    - Tests: unit tests for each pure function at its anchor points (1 at the lamp, 0 at and beyond 14 m, `AO_MIN` at a footprint edge, `WALL_AO_MIN` at the base); `subdivideForBake` keeps far triangles coarse, never leaves an edge above `CELL_M` inside a zone, and adds at most `ENV_EXTRA_TRIANGLES_MAX = 8000` triangles on the Gaslamp Stage; `bevelFootprint` on a square and an L shape; vertex colours near a gaslamp are brighter than vertex colours at the far side of the same block (Requirement 21.8); every baked vertex renders inside the Environment_Value_Band through `shading-model.ts`; building the Gaslamp Stage scene twice gives identical vertex colours; a scene with no lamps and a scene with no buildings both build; no mesh is added.
    - **Property 17: Environment stays inside the value band and the saturation limit** (the baked vertex-colour part; the actor saturation part is added in tasks 3.4 and 3.5) (Validates: Requirements 17.2, 17.3, 21.7)
    - **Property 18: Baked_Lighting is deterministic and runs only at build** (Validates: Requirements 21.1, 21.3, 21.4)
    - **Property 19: Baked lamp light falls with distance and ambient occlusion is bounded** (Validates: Requirements 6.7, 21.1, 21.2, 21.8)
    - **Property 20: The bake adds no mesh and no draw call** (the mesh-count and extra-triangle part; the per-tier draw-call part is added in task 7.1) (Validates: Requirements 13.10, 21.9)
    - **Property 24: Bevelled footprints stay smooth and valid** (the bevel part; the no-image texture part is added in task 6.1) (Validates: Requirements 20.4, 20.5)
    - _Requirements: 5.1, 6.7, 13.10, 17.2, 17.3, 20.4, 20.5, 21.1, 21.2, 21.3, 21.4, 21.6, 21.7, 21.8, 21.9_

- [x] 3. Characters
  - [x] 3.1 Build the character primitives: parts, geometry, toon material and outline
    - Create `game/render3d/characters/parts.ts` (`CharPart` with the `accent` and `frontCue` flags, `CharForm`, `CharSet` with `heightM` and `footprintM` per form, `RigKind`), `build-geometry.ts` (capsule, sphere, lathe and rounded-box parts merged per form with vertex colours, smooth unit normals and the `aRig` attribute; `bloom` parts go to a second geometry; parts with `outline: false` are left out of the hull), `toon.ts` (4-band `NearestFilter` gradient `DataTexture`, `MeshToonMaterial` factory with `vertexColors`, `fog: false`, the shared `rigged()` shader chunk through `onBeforeCompile` with a fixed `customProgramCacheKey`, and the `RigUniforms` object) and `outline.ts` (hull material with `BackSide`, `OUTLINE_PX = 2.5`, colour `#0b0616`, `uViewportCss`, and the pure `outlineClipOffset(px, viewportCss)`).
    - Use `RoundedBoxGeometry` from its module path only. Primitives are bevelled or round, with no hard-edged box or cone.
    - Tests: merged geometry has one draw group per form body, vertex normals are unit length, `aRig` values per rig kind, the gradient has 4 bands, one shader program key for all tint variants, the outline offset converts back to `OUTLINE_PX` CSS pixels at each Test_Viewport and at any buffer ratio, and `OUTLINE_PX` is in [2, 3].
    - **Property 7: Outline width is 2 to 3 CSS pixels at any viewport** (Validates: Requirements 7.4)
    - **Property 8: Curved parts are smooth and detailed** (Validates: Requirements 2.4, 7.1)
    - _Requirements: 2.4, 7.1, 7.2, 7.3, 7.4, 7.7, 7.8, 20.5_

  - [x] 3.2 Implement the pure actor pose
    - Create `game/render3d/characters/pose.ts` with `actorPose(out, kind, tick, moving, reduceMotion, form)` writing `swing`, `bob`, `tail`, `ear`, `lean` into `out` (per-actor amplitude and frequency, Mummie slowest, Woody tail wag `0.5 × sin(tick / 4)`, standing idle bob `0.3 × sin(tick / 12)`). All fields are exactly 0 when `reduceMotion` is true. Phase comes from `tick` only.
    - Tests: moving and standing cases per actor, `|swing|` and `|tail|` within the per-actor maxima, swing at most 0.5 rad, zero under Reduce_Motion, no allocation (the same `out` object is returned), source contains no `Math.random` or `Date`.
    - **Property 5: Motion is zero under Reduce_Motion and bounded otherwise** (the `actorPose` part; the pickup, pool and rim parts are added in tasks 4.1, 4.4 and 3.3) (Validates: Requirements 8.2, 8.3, 8.4, 10.1, 10.2, 10.3)
    - _Requirements: 8.2, 8.3, 8.4, 10.1, 10.2, 10.3, 10.5_

  - [x] 3.3 Implement the Rim_Light and the Vertex_Colour_Gradient
    - Create `game/render3d/characters/rim.ts` with `RIM_COLOUR = "#d9c8ff"`, `RIM_POWER = 2.5`, `RIM_STRENGTH = 0.45`, `RIM_STEP = [0.25, 0.6]`, the pure `rimTerm(cosViewNormal)` and the GLSL chunk (Fresnel from the view direction and the toon normal, added to `outgoingLight` before `#include <opaque_fragment>`). Patch the chunk and the shared `uRimColour`, `uRimPower`, `uRimStrength`, `uRimStep` uniforms into the toon material in `toon.ts` (same `onBeforeCompile` and cache key as the rig). The outline material gets no rim. No light and no mesh is added.
    - Create `game/render3d/characters/value-gradient.ts` with `RAMP_FOOT = 0.72`, `RAMP_HEAD = 1.0`, `SAT_FOOT = 0.85`, the pure `valueRamp(t)` (smoothstep, non-decreasing) and `gradientColour(base, t)`. Apply it in `build-geometry.ts` using each vertex's normalised height `y / heightM`. Add `ACTOR_LIFT = 0.25` (a constant fraction of the vertex colour added to the lit result) to the toon shader as a shared uniform. These numbers are starting values; task 3.7 tunes them.
    - Tests: `rimTerm` at the anchor values (0 at cosine 1, `RIM_STRENGTH` scale at grazing), the toon shader source contains the rim chunk and the lift, rim uniforms are shared constants that nothing writes per frame, the outline shader source has no rim, `valueRamp(0) = RAMP_FOOT` and `valueRamp(1) = RAMP_HEAD`, a built test geometry has a higher mean vertex value in its upper third than its lower third.
    - **Property 15: Rim_Light is bounded, monotone and constant in time** (Validates: Requirements 17.5, 17.7, 17.8)
    - **Property 5: Motion is zero under Reduce_Motion and bounded otherwise** (the rim part: the rim uniforms are identical with Reduce_Motion on and off) (Validates: Requirements 17.8)
    - **Property 23: The value gradient is lighter at the head and accents stay high** (the ramp part; the per-Form part is added in tasks 3.4 and 3.5) (Validates: Requirements 20.1)
    - _Requirements: 17.5, 17.7, 17.8, 20.1, 20.4_

  - [x] 3.4 Author the Woody and Wolfy part lists
    - Create `characters/woody.ts` (tan body `#f2c27b`, belly and legs `#d9a25c`, collar `#3fc1c9`, eyes `#1a0b2e`, two lathe floppy ears with `ear` rig, curved tail with `tail` rig, four legs with leg rigs, a short snout marked `frontCue`) and `characters/wolfy.ts` (active: hunched forward-leaning capsule torso, shoulder hump, long head with a snout marked `frontCue`, pointed lathe ears, thin legs, fur `#bd7f40`, dark fur `#8a5a2c`, scarf `#e04848`, glowing eyes `#b8f53c` as `bloom` parts; frightened: squat, wide, drooping ears, big non-glowing eyes, near-white colours; den: low, flat, no `bloom` parts). Mark eyes, collar, scarf and face parts `accent: true`. Each form has `heightM` and `footprintM` matching `footprint-table.ts`.
    - Tests per actor and form: built geometry bounds within 2% of the table, triangles including the outline at or below `ACTOR_TRIANGLE_CAP = 4000`, 16 to 24 radial segments on curved parts, Woody body colour `#f2c27b` and HUD colour `#fff1d6` unchanged, Wolfy scarf colour, glowing eyes only in the active form, the frightened silhouette height and width differ from the active form, body-colour contrast against `ASPHALT_RENDERED_MAX_LUM` is at least 3:1 using `shading-model.ts`, HSL saturation of the active main body colour at least `ACTOR_SAT_MIN` (Woody about 0.82, Wolfy about 0.49), frightened and den body Value above `ENV_VALUE_MAX`, every accent part sits at or above one third of `heightM`, at least one `frontCue` part lies on the front side of the form centre, the mean vertex-colour Value of the upper third exceeds that of the lower third in every form.
    - **Property 17: Environment stays inside the value band and the saturation limit** (the actor saturation part for Woody and Wolfy) (Validates: Requirements 17.4)
    - **Property 23: The value gradient is lighter at the head and accents stay high** (the per-Form part for Woody and Wolfy) (Validates: Requirements 20.2, 20.3)
    - _Requirements: 7.1, 7.5, 7.7, 8.1, 8.5, 8.6, 9.1, 9.5, 9.6, 9.7, 9.10, 9.11, 17.4, 19.1, 19.2, 20.2, 20.3_

  - [x] 3.5 Author the Drac, Mummie and Franky part lists
    - Create `characters/drac.ts` (violet `#a35cff`, hooded bell-shaped lathe cape, pale round face `#efe7f5` marked `frontCue`, small fangs, lining `#d94f7a`), `characters/mummie.ts` (sand `#e8c547`, bands `#b8962e` as proud lathe rings, stooped, arms forward marked `frontCue`, one bare glowing eye gap), `characters/franky.ts` (blue `#3f7bff`, broad rounded-box torso with panels `#2f5fd0`, `#6f9bff`, `#9db8ff`, seams `#10244f`, round head with a hair tuft and a face marked `frontCue`, mismatched round ears, chest spark `#9fe0ff` as a `bloom` part, eyes `#b8f53c`). Each has active, frightened and den forms as in the design, with `heightM` and `footprintM` from the table. Mark eyes, face, seams and spark `accent: true`.
    - Tests: the same per-form checks as task 3.4 (bounds, triangle cap, segments, contrast, saturation, accent height, front cue, gradient), plus the part-name audit (no part named `bolt`, `standCollar`, `widowsPeak`, `flatTop` or `skirt`), Franky colours outside the green hue band, no wavy-hem parts, the den form has no glowing parts, and a table that maps each actor to its HUD colour and asserts those colours are unchanged.
    - **Property 17: Environment stays inside the value band and the saturation limit** (the actor saturation part for Drac, Mummie and Franky) (Validates: Requirements 17.4)
    - **Property 23: The value gradient is lighter at the head and accents stay high** (the per-Form part for Drac, Mummie and Franky) (Validates: Requirements 20.2, 20.3)
    - _Requirements: 7.1, 7.5, 7.7, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12, 17.4, 19.1, 19.2, 20.2, 20.3_

  - [x] 3.6 Build the actor rig and replace the old box and cone actors
    - Create `characters/rig.ts` (`ActorRig`: `root`, `inner`, three form groups each with body, glow and outline meshes, tint materials for the `wolfyMaterial` variants, shared `RigUniforms`; built once). Replace the old part lists and rigs in `actors.ts`, `actor-meshes.ts`, `monster-rigs.ts`, `monster-drac.ts`, `monster-franky.ts`, `monster-mummie.ts`, `monster-parts.ts` and `mesh-parts.ts`, keeping the pure logic (`nextFacing`, `wolfyForm`, `wobble`, `flashOn`, `wolfyMaterial`, `actorScreenHeightPx`). Remove the old footprint derivation so `footprint-table.ts` is the only source. Update `scene.ts` to write `actorPose` into the rig uniforms, `inner.position.y` and `inner.rotation.z`, compute `moving` from the previous and current tick positions, and keep `applyWolfyForm` and facing.
    - Put actor body meshes on `MAIN | AO`, glow meshes on `MAIN | BLOOM`, outline meshes on `MAIN` only (use `setLayers`). Outlines are kept in every tier.
    - Update the old tests that depend on the removed parts (`monster-drac.test.ts`, `monster-mummie.test.ts`, `monster-franky.test.ts`, `monster-form.test.ts`, `actor-size.test.ts`, `actor-disc.test.ts`) to the new part lists, the table numbers and Actor_Triangle_Cap.
    - Tests: each actor has one outline mesh per form and at most 3 draw calls per visible form, the five actors cost at most 14 draw calls with one form each, actor meshes are built once and the same objects are reused across 100 updates, every form's toon material carries the rim chunk and the shared rim uniforms are equal across forms and ticks, the five rig uniform objects change with the tick and are zero under Reduce_Motion, a moving monster keeps turning to its direction (`nextFacing`), anchors are unchanged within 1 CSS pixel at all five Test_Viewports.
    - **Property 15: Rim_Light is bounded, monotone and constant in time** (the every-Form part on the built rigs) (Validates: Requirements 17.5, 17.7, 17.8)
    - _Requirements: 7.2, 7.3, 7.5, 7.6, 7.7, 7.8, 7.9, 9.5, 10.1, 10.2, 10.4, 10.5, 16.1, 16.2, 17.5_

  - [x] 3.7 Tune and verify the Rim_Light, the actor lift and the value ramp
    - Using `shading-model.ts` and the built actor geometry, tune `RIM_STRENGTH`, `ACTOR_LIFT`, `RAMP_FOOT` and the toon band values together so that: the mean rendered Value of each Actor is at least 0.30, the edge luminance of Drac and of Franky against the reference asphalt is at least 3:1 at every view-normal cosine in [0, 0.35], and the body colours still pass the 3:1 contrast against `ASPHALT_RENDERED_MAX_LUM`. Record the final numbers in the header comments of `rim.ts`, `value-gradient.ts` and `toon.ts`.
    - Create `tests/game/render3d/characters/contrast-actors.test.ts` with the contrast loop over Woody and each monster form (area-weighted vertex-colour average) and the rim-edge loop for Drac and Franky in each Quality_Tier (the tiers share one shader, so the numbers match; the loop guards against a tier-specific material path).
    - Task 6.5 re-checks these numbers on the rendered frame; if it forces a change, repeat this task's tests.
    - **Property 16: The rim separates Drac and Franky from the asphalt at every edge angle** (Validates: Requirements 17.6, 17.9)
    - _Requirements: 8.6, 9.10, 17.4, 17.6, 17.9_

- [x] 4. Pickups, lamp pools and contact blobs
  - [x] 4.1 Implement the bone geometry and pickup motion
    - Create `game/render3d/pickup-geometry.ts` with the bone (cylinder shaft with 16 radial segments plus four lobe spheres, 288 triangles, x extent 4.6 m equal to `TREAT_WIDTH_M`, smooth normals) and the 36-triangle bone proxy and the 12-triangle AO box proxy, exported as separate builders. Create `game/render3d/pickup-motion.ts` with `BOB_AMPLITUDE_M = 0.3`, `TREAT_HOVER_M = 2.2`, `PUMPKIN_HOVER_M = 3.0`, `bobOffset` and `spinYaw` (phase `tick / 20 + hash32(index) × 2π / 2³²` using the existing `prng.ts` hash; both 0 under Reduce_Motion).
    - Tests: bone triangle count at most `BONE_TRIANGLES_MAX = 300`, extent equals `TREAT_WIDTH_M`, at least 16 radial segments, proxy triangle counts, `bobOffset` within ±0.3 (peak to peak at most 0.6), zero under Reduce_Motion, same inputs give the same outputs, no `Math.random` in the source.
    - **Property 5: Motion is zero under Reduce_Motion and bounded otherwise** (the pickup part) (Validates: Requirements 11.4, 11.5, 12.4, 12.5, 10.3)
    - _Requirements: 2.4, 11.1, 11.4, 11.5, 11.6, 11.9_

  - [x] 4.2 Implement the pumpkin geometry
    - Extend `pickup-geometry.ts` (kept under about 300 lines; split into `pumpkin-geometry.ts` if needed) with the ribbed pumpkin body (`SphereGeometry(2.4, 32, 16)` squashed to 0.82 in y, rib displacement `1 + 0.07 × cos(8θ)`, smooth normals recomputed, orange `#ff9a3c`), the curved stem (`#6b8a2a`, merged into the body geometry) and the separate carved-face geometry (two eyes, a nose, a jagged mouth, 0.05 m in front of the body on +z, `#ffd24a`).
    - Tests: body diameter 4.8 m equals `POWERUP_WIDTH_M`, at least 16 radial segments, unit normals, body plus stem is one geometry and the face is a second, two draw calls in total, the pumpkin is wider than a bone (Requirement 12.8) and `POWERUP_TARGET_PX > TREAT_TARGET_PX`, pumpkin body colour contrast at least 3:1 against `ASPHALT_RENDERED_MAX_LUM`.
    - _Requirements: 2.4, 12.1, 12.2, 12.3, 12.7, 12.8_

  - [x] 4.3 Wire bones and pumpkins into the scene
    - Update `scene-props.ts` and `pickups.ts`: treats become one `InstancedMesh` of the bone (`MeshLambertMaterial` `#fff3d6`, warm emissive `#6b6250`, `fog: false`, `PICKUP_RENDER_ORDER`) on `MAIN`; `treatProxy` shares `instanceMatrix` with it and carries layers `AO | BLOOM | PROXY` only (never `MAIN`); power-ups become a body-plus-stem `InstancedMesh` on `MAIN | AO` and a face `InstancedMesh` on `MAIN | BLOOM`. Keep `visibleTreatIndices`, `visiblePowerUpIndices` and `powerUpPulseScale`. With Reduce_Motion off, rewrite instance matrices every frame with `bobOffset` and `spinYaw` (hover `TREAT_HOVER_M × scale`, `PUMPKIN_HOVER_M × scale`); with it on, write only when the eaten set or the scale changes, at fixed hover, scale 1 for pumpkins. Add a `pumpkinGlow` pure function returning a constant under Reduce_Motion. No allocation in the update path.
    - Tests: update `pickups.prop.test.ts` for the proxy and face meshes, one draw call for all bones, at most 2 for all pumpkins, no flat dot treat remains, the proxy is not on `MAIN`, the proxy and bone share one instance buffer and equal counts, the bone and pumpkin visibility at the five Test_Viewports does not hide a street, an actor or an actor disc (reuse the readability helpers), eaten treats removed in order.
    - **Property 6: Pickup instances match what is not eaten** (Validates: Requirements 11.7, 12.6)
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 12.2, 12.3, 12.4, 12.5, 12.6, 12.8_

  - [x] 4.4 Add Lamp_Pools and contact blobs
    - Create `game/render3d/lamp-pools.ts` (one `InstancedMesh` of `CircleGeometry(1, 24)` radius about 14 m at each `data.lamps`, `MeshBasicMaterial` with a radial-gradient `DataTexture`, additive blending, `depthWrite: false`, `polygonOffset`, layers `MAIN` only (was `MAIN | BLOOM` before the task 7.2 corrections), and the pure `poolIntensity(tick, index, seed, reduceMotion)` derived from `lampIntensity`, range [0.9, 1.0], constant `POOL_BASE = 0.95` under Reduce_Motion) and `game/render3d/contact-blobs.ts` (one instanced mesh of 9 soft dark blobs, 64×64 `DataTexture` alpha gradient, `depthWrite: false`, hidden when the tier is high, positioned under each actor and each pumpkin).
    - Tests: one pool per lamp at the lamp positions, no `PointLight` and no shadows, `poolIntensity` range and Reduce_Motion constant, blob count 9 and visibility per tier, blobs sit above the asphalt render order and do not use `Math.random`.
    - **Property 5: Motion is zero under Reduce_Motion and bounded otherwise** (the pool part) (Validates: Requirements 4.5, 6.4, 6.5)
    - _Requirements: 4.5, 5.4, 6.2, 6.3, 6.4, 6.5_

- [x] 5. Checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run test:prop`. Ensure all tests pass, ask the user if questions arise.

- [x] 6. Wire the pipeline into the renderer and add the readability tests
  - [x] 6.1 Update the world materials, shaders, baked colours and layers
    - In `materials.ts`, `window-texture.ts` and `scene-world.ts`: add `#include <tonemapping_fragment>` and `#include <colorspace_fragment>` at the end of the wall and outline fragment shaders, add the `uBloomOnly` uniform to the wall shader (lit windows only when it is 1), declare `attribute vec3 color;` in the wall shader and multiply the base colour by it, set `vertexColors: true` on the ground, sidewalk, asphalt, roof and lamp-post materials so the baked colours from task 2.5 are used, replace the old lights with `lighting.ts`, add the pools and blobs to the scene, set layers per the design table (ground, sidewalk, asphalt, walls and lamp posts on `AO`; **roofs not on `AO`**; walls and roofs on `OCCLUDER`; lamp glow, pools, discs on `BLOOM`; `edgeGlow` on `MAIN` only), build the occluder list for `material-swap`. Re-tune the wall and window constants after the brightness change and check them against the contrast tests and the Environment_Value_Band. If the Neon_Lane_Strip makes the 8.6 or 9.10 contrast test fail, dim `EDGE_GLOW_3D` until it passes and record the new value in a comment next to the constant.
    - Update the ground, street, wall and lamp-post geometry tests for the extra vertices and the `color` attribute.
    - Tests: the layer audit (every Bloom_Set object on `BLOOM`; Actor_Discs and Lamp_Pools on `MAIN` only, `edgeGlow` on `MAIN` only, proxies not on `MAIN`, sky objects not on `AO`, roofs not on `AO`), the wall shader source contains both includes, `uBloomOnly` and the `color` attribute, environment materials use `vertexColors`, scene has exactly 2 lights and only actors and pickups are lit by them in real time, the existing `contrast.test.ts` and readability tests stay green, new asphalt-versus-actor contrast loop for Woody, each monster form, treat and pumpkin colours (area-weighted vertex-colour average) at least 3:1, a material walk requiring that every Actor and building texture is generated in code with no image source.
    - **Property 24: Bevelled footprints stay smooth and valid** (the no-image texture part) (Validates: Requirements 20.6, 20.7)
    - _Requirements: 1.4, 4.1, 4.2, 4.6, 6.1, 6.6, 8.6, 9.10, 11.8, 12.7, 15.1, 15.2, 15.3, 20.6, 20.7, 21.5, 21.9_

  - [x] 6.2 Integrate the pipeline, tier control and stats in `gl-renderer.ts` and `scene.ts`
    - In `gl-renderer.ts`: create the context once with `antialias: true`, set `gl.toneMapping = ACESFilmicToneMapping`, `gl.outputColorSpace = SRGBColorSpace` and `gl.shadowMap.enabled = false`; accept `search` and `nowMs` options; create the `TierController` from `parseQualityOverride(search)`; start the probe on the first `draw` and when `state.resetEpoch` changes; during the probe time each `draw` and call `gl.getContext().finish()`; build the pipeline for the active tier and rebuild it only on a tier change, disposing unused passes; per frame call `updateScene`, `gl.info.reset()`, the pipeline (or the direct render in low), the vignette, then copy `gl.info.render.calls` and `.triangles` into `stats`; expose `quality`; `resize` also updates `uViewportCss` and calls `pipeline.resize`; `dispose` disposes the pipeline, controller state and the scene; keep `watchContext` so a lost context still calls `onContextLost` once; keep the overlay HUD canvas at `css × dpr`. In `app-helpers.ts`, add the tier name to the `?fps=1` meter text.
    - Tests: update `gl-renderer.test.ts` with pipeline stubs: tier from override skips the probe, invalid override runs the probe, tier is fixed after the probe, `quality` reflects the tier, the probe uses the difference of two clock reads around the draw and the GPU finish and calls `finish()` only while probing (`quality/probe-measure.test.ts`), resize reaches every pass, dispose disposes everything once, a lost context calls `onContextLost` once, a pipeline failure drops to low with one `console.warn` and no `console.error`, the fps meter text contains the tier, Renderer_2D is still chosen when WebGL is unavailable (`render-select` test).
    - **Property 11: Render_Stats are the sum of all passes** (Validates: Requirements 13.2, 13.3)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2.5, 3.1, 3.2, 3.6, 3.7, 3.8, 3.9, 3.10, 13.2, 13.3, 16.1, 16.3_

  - [x] 6.3 Verify anchors and readability sizes at the five Test_Viewports
    - Extend `actor-size.test.ts`, `actor-disc.test.ts`, `readability-scale.test.ts` and `anchors.test.ts` to run at 1536×864 and 1920×1080 in addition to the existing three. Add the monster anchor comparison against the frozen numbers from task 1.1 (within 1 CSS pixel). Make sure the readability helpers read the footprint from `footprint-table.ts`.
    - Tests: actor projected height at least `ACTOR_MIN_PX` (`ACTOR_MIN_PX_CAPPED` where the footprint cap binds), pickup scales reach `TREAT_TARGET_PX` and `POWERUP_TARGET_PX` at the farthest ground depth, bubble and badge anchors within 1 CSS pixel of the frozen values.
    - **Property 14: Actor and pickup sizes still reach the readability targets** (Validates: Requirements 7.9, 11.6, 16.5)
    - _Requirements: 7.9, 11.6, 16.2, 16.5_

  - [x] 6.4 Build the CPU rasteriser and the readability frame helpers
    - Create `tests/support/cpu-raster.ts` (triangle rasteriser with a z-buffer, a colour buffer and an id buffer; ids `ENV`, `WOODY`, `WOLFY`, `DRAC`, `MUMMIE`, `FRANKY`, `PICKUP`, `POOL`, `OUTLINE`, `SKY`; orthographic and perspective projection from `camera.ts` matrices; no GL context, no new package) and `tests/support/readability-frame.ts` (builds the Gaslamp scene with `createScene` and the real camera at a given size, shades environment triangles with `shading-model.ts` times the baked vertex colour, shades actor triangles with the toon bands, `ACTOR_LIFT` and `rimTerm`, applies ACES and sRGB, converts to relative luminance; `luminanceRatio(actor, ring)`; `groundRing(idBuffer, actorId)`; the three pure tier functions `gtaoContactFactor(distance)` for High and the contact-blob darkening for Medium and Low; deterministic placement of an Actor on a junction and on a straight street from the Maze and the seed).
    - Tests: the rasteriser fills a known triangle exactly, the z-buffer keeps the nearer triangle, the id buffer matches the colour buffer coverage, a frame at 1536×864 builds in well under a few seconds, `groundRing` returns only pixels between 1.2 and 2.0 times the on-screen radius that carry the `ENV` id, `luminanceRatio` equals `(a + 0.05) / (r + 0.05)`, each tier function has its own unit test (`gtaoContactFactor` is 1 beyond the 4 m radius and non-decreasing with distance), junction and straight cells are chosen deterministically.
    - **Property 21: The ground ring and the luminance ratio are well formed** (the ring and ratio maths; the per-Actor frame check is added in task 6.5) (Validates: Requirements 18.1, 18.4, 18.5)
    - _Requirements: 18.1, 18.4, 18.5, 16.4_

  - [x] 6.5 Add the Greyscale_Test at 1536×864 for all three tiers
    - Create `tests/game/render3d/readability/greyscale.test.ts`: render the Gaslamp Stage at 1536×864 with Woody and four Monsters through the helpers of task 6.4, at the High, Medium and Low tiers, with each of the five Actors placed on a junction and on a straight street (30 samples, plus a second seeded pair of cells per Actor for the property run). Require `luminanceRatio >= 3` and the Actor lighter than its Ground_Ring for every sample, and require the mean Actor luminance to be at least 0.30. The failure message names the Actor, the cell kind, the tier and the ratio, for example `Drac at junction, tier medium: ratio 2.71 < 3`. Include a deliberately dim Actor in a helper test to prove the check can fail.
    - Pickups, other Actors and Lamp_Pool pixels are excluded from every ring. The baked pool light stays in the ring, so a junction beside a lamp is the strict case.
    - If a sample fails, adjust `ACTOR_LIFT`, `RIM_STRENGTH`, the toon band values or (last) the environment pool cap, and rerun the task 3.7 tests so both stay green. Never lower the 3:1 threshold. Record the final numbers in the file header.
    - **Property 21: The ground ring and the luminance ratio are well formed** (the per-Actor ratio part: five Actors, junction and straight street, three tiers) (Validates: Requirements 18.2, 18.3, 18.6)
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 17.4_

  - [x] 6.6 Add the silhouette distinctness test
    - Create `tests/support/silhouette.ts` (Silhouette_Mask of one Actor alone in its active form, body and outline hull only, at 4 px per metre in a 160×160 buffer, orthographic along the play camera direction about 50° from vertical, centred on the Actor; `maskIoU(a, b)` with centroid centring; the front-half against reflected back-half comparison; a pure top-down mask for the report only, with no threshold) and `tests/game/render3d/readability/silhouette.test.ts`.
    - Render each Actor facing east, west, north and south with `nextFacing`. Require `maskIoU <= 0.8` for all 10 pairs in every facing (both Actors in the same facing), and require the front-half against reflected-back-half IoU to be at most 0.9 for each Actor and facing. Require at least one `frontCue` part on the front side of each Actor's form centre along the forward axis. Failure messages name the pair, the facing and the value, for example `Drac vs Mummie, facing north: IoU 0.84 > 0.8`.
    - Review step: print the measured IoU table and the front-back values once in the test output. If the largest front-back value leaves room, tighten the 0.9 threshold to just above it and record the new value. If a pair is above 0.8, change the part proportions (cape flare, shoulder width, arm length) in the part lists, never the threshold, and rerun the part-list tests of tasks 3.4 and 3.5.
    - Tests: `maskIoU` is symmetric, 1 for identical masks, 0 for disjoint masks, unchanged under translation inside the buffer, in [0, 1]; reflecting a mirror-symmetric mask gives IoU 1; the mask of a known rectangle has the expected area.
    - **Property 22: Mask_IoU behaves as an overlap measure and the silhouettes are distinct** (Validates: Requirements 19.1, 19.2, 19.3, 19.4, 19.5, 19.6)
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 16.4_

- [x] 7. Budgets and cross-cutting tests
  - [x] 7.1 Update the budget tests and add the pass-cost model
    - Add `tests/game/render3d/pipeline/pass-cost.ts` (a test helper that counts the scene graph with `countScene` for each pass layer mask, then adds the fixed full-screen costs from the design, with the roofs left out of the `AO` pass and the Baked_Lighting extra triangles included) and `pass-cost.test.ts`. Update `scene-budget.test.ts` and `scene-update.test.ts` to 80 draw calls and 250,000 triangles per tier on the Gaslamp Stage with Woody, four Monsters, all pickups and the Actor_Discs, replace the 4-mesh and 1,500-triangle per-form limit with Actor_Triangle_Cap, and set the light limit to 2. Keep the one-monster baseline test with updated constants. Update the readability spec's Requirement 8.1 and its Glossary entry Frame_Budget in `.kiro/specs/render-3d-readability/requirements.md` to the new limits.
    - Tests: the budget fails when a tier exceeds either limit (use a deliberately oversized scene to prove the test can fail), per-tier totals are listed in the failure message, the bone triangle count stays at or below 300 per bone, the draw-call total with and without `bake-apply` is the same in every tier, and the Medium and Low margins are at least as wide as the High margin.
    - **Property 20: The bake adds no mesh and no draw call** (the per-tier draw-call and budget part) (Validates: Requirements 13.1, 13.5, 13.10, 21.9)
    - _Requirements: 13.1, 13.4, 13.5, 13.10, 7.5, 21.9_

  - [x] 7.2 Add the determinism, allocation, randomness and console tests and check imports and the bundle
    - Add `determinism.prop.test.ts` (two scenes from the same maze and states give identical instance matrices for bones, pumpkins and pools, identical rig uniforms and identical actor transforms), `no-alloc.test.ts` (constructor spies for geometry, material, texture, render target and vector classes across 100 `updateScene` calls, with a check that no bake function runs during them), `no-random.test.ts` (source scan of every new and changed render3d, baked, characters and quality file for `Math.random`, `Date.now` and `performance.now` except in the injected-clock default in `gl-renderer.ts`) and `no-console-error.test.ts` (a scripted round per tier with a console spy; only `console.warn` allowed and only on the fallback path).
    - Extend `imports.test.ts` to allow only the listed `three/examples/jsm` module paths (`EffectComposer`, `RenderPass`, `GTAOPass`, `UnrealBloomPass`, `OutputPass`, `Pass`, `CopyShader`, `RoundedBoxGeometry`) and still forbid static imports of `render3d/` outside the loader.
    - Run `npm run build` and `npm run check:bundle`, then record the measured gzip size (the starting size is 198.3 KB) in a new "Measured results" section at the end of `design.md`, together with the measured per-tier draw calls and triangles from the pass-cost model, the bake build time and the extra bake triangles. If the size is above 250 KB, stop and report the measured number as an open question for Forest; do not raise the budget.
    - Run `git diff --stat -- package.json package-lock.json` as a separate PowerShell command and confirm that both files are unchanged. Because dependencies do not change, no Docker `npm ci` check is needed.
    - **Property 12: Rendering is deterministic** (Validates: Requirements 14.1)
    - _Requirements: 10.5, 13.6, 13.7, 13.8, 13.9, 14.1, 14.2, 14.5, 16.4, 16.6, 16.7, 21.3, 21.4_

- [x] 8. Final checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run test:prop`. Ensure all tests pass, ask the user if questions arise.

## Notes

- Every sub-task includes its own tests. No task is optional.
- Each property is annotated with its number from the design. Properties 5, 15, 17, 20, 21, 23 and 24 are split across several tasks, each testing its own functions; the annotation says which part. Every one of Properties 1 to 24 appears in at least one task.
- Task numbers match the design references: 2.3 (GTAO tuning), 2.4 (lighting, environment desaturation), 2.5 (bake), 3.7 (rim, lift and ramp tuning), 6.1 (wall brightness), 6.5 (Greyscale_Test), 6.6 (silhouette review), 7.2 (measured results). The old placeholders 3.4 and 4.5 in `design.md` now point to 3.7 and 6.6.
- Manual checks (sampled eye colour after bloom, visual halo, AO banding and hard-edge checks, real 1536×864 screenshot ratios per tier, p95 frame time on the Reference_Machine, `npm ci` in Docker for the final commit) are recorded by Claude in the usage log and are not coding tasks.
- Open questions 1 to 6 in `design.md` stay with Forest. Task 2.4 and task 6.1 flag the dark-asphalt and wall-brightness results when they are measured.
- Task 1.1 must run before any actor change so the frozen numbers come from the old code.
- No task starts or stops the dev server on port 5173, and none changes a dependency.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.4", "2.1", "2.4", "3.1", "4.1"] },
    { "id": 1, "tasks": ["1.3", "2.2", "2.5", "3.2", "3.3", "4.2", "4.4"] },
    { "id": 2, "tasks": ["2.3", "3.4", "3.5"] },
    { "id": 3, "tasks": ["3.6", "4.3"] },
    { "id": 4, "tasks": ["3.7", "6.1", "6.3"] },
    { "id": 5, "tasks": ["6.2", "6.4"] },
    { "id": 6, "tasks": ["6.5", "6.6"] },
    { "id": 7, "tasks": ["7.1", "7.2"] }
  ]
}
```
