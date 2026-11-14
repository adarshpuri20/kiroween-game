# Implementation Plan: render-3d-readability

## Overview

This plan applies the `render-3d-readability` design as a delta on `render-3d`. The language is TypeScript, tested with Vitest and fast-check. Every task is required. Each task includes its own tests, updates any existing test that its own change breaks (a superseded tilt, width, height or pixel value), and ends by running `npm test` from the repository root, which must pass before the next task starts. Run commands one at a time in Windows PowerShell (no `&&`). Do not start or stop the dev server on port 5173.

Do not touch `game/sim`, `game/input` (the keyboard controls), `game/render` (Renderer_2D), the camera drift (`idleDrift` and its constants), `game/render3d/context-loss.ts`, or `docs/kiro-usage-log.md`.

All open questions are resolved (see `requirements.md`, Open Questions). Disc colours: Woody `#fff1d6`, frightened `palette.frightenedWolfy` (`#7fe0d0`).

## Tasks

- [x] 1. Camera tilt, fit box and fit fill
  - [x] 1.1 Change camera constants and add `fitFill`
    - Before editing, run `git rev-parse HEAD` and record the commit hash in the task report. Task 10 uses it as the baseline.
    - In `game/render3d/camera.ts`: set `TILT_DEG = 35` and `MAX_BUILDING_HEIGHT = 9`; add `RENDER3D_MARGIN = { side: 16, top: 84, bottom: 32 }`; add `fitFill(pose, canvas, extent)` per the design (0 when a corner is behind the camera). Leave `fitCamera`'s fit loop, `idleDrift` and the drift constants unchanged.
    - In `game/render3d/gl-renderer.ts`: pass `RENDER3D_MARGIN` to `fitCamera`. Do not edit `game/render/extent.ts` or `intro.ts`.
    - Update `camera.prop.test.ts` and `intro.prop.test.ts` (tilt 35, `RENDER3D_MARGIN`, 9 m fit box, intro end tilt equals `TILT_DEG`, `introTiltDeg(0)` is 0, Reduce_Motion gives the final tilt).
    - Update every other existing test that the tilt, margin or fit box changes, so `npm test` stays green: `actors.prop.test.ts` (new tilt and fit box; keep its existing 16 px floor, which task 5 raises to 28), `pickups.prop.test.ts`, `scene-update.test.ts`, `gl-renderer.test.ts` and any test with a literal tilt of 50 or a 30 m box height. Find them with a search for `50`, `TILT_DEG`, `MAX_BUILDING_HEIGHT` and `RENDER_MARGIN` under `tests/game/render3d`.
    - Add example tests at 1280×720, 1920×1080, 1080×1729, 9:16 and 21:9: tilt 35° within 1°, the 16 px side margin, the HUD-band margin and the 32 px bottom margin held, and `fitFill` at least 0.83 at the three Test_Viewports and at least 0.80 at 9:16 and 21:9, or else the reported margin-limited value. Each test reports the achieved `fitFill`. Refit at a new size keeps the tilt.
    - **Property 1: Camera tilt and fit**; **Property 2: Intro ends at the Play_Tilt**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 9.8**
    - Run `npm test` and fix failures.

- [x] 2. Street widths and contrast materials
  - [x] 2.1 Widen streets and add the readability materials
    - In `game/render3d/streets.ts`: `STREET_WIDTH = 22`, `SIDEWALK_WIDTH = 3`, `GLOW_WIDTH = 1.6`.
    - In `game/render3d/materials.ts`: add `ASPHALT_3D #9a88b8`, `WALL_3D #1c1430` (shader `uWall`), `ROOF_3D #120c20`, `EDGE_GLOW_3D #b98cff`, `NIGHT_GROUND_COLOUR #0e0620`, and use them. Do not edit the shared `palette`.
    - Update `streets.prop.test.ts` (widths 22 and 3 from the constants plus one literal check, 28 m sidewalk strip, centreline within 1e-6 m, identical buffers on two builds).
    - Update every other existing test that reads the street widths or the scene extent pad (for example `actors.prop.test.ts`, `scene-data` and `scene-budget.test.ts`), so `npm test` stays green. Keep the actor 16 px floor until task 5.
    - Add `contrast.test.ts`: asphalt to wall and asphalt to roof at least 4.5:1 using `contrastRatio`; roof luminance below wall luminance; edge-glow luminance at least 1.5 times that of `#8e5fd1`. If a colour fails, change the colour, not the test.
    - **Property 3: Street ribbons have the new widths and stay on the centreline**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.9, 9.9**
    - Run `npm test` and fix failures.

- [x] 3. Footprint distance field, setback and building heights
  - [x] 3.1 Implement `streetDistanceField`, the setback rule and 3 to 9 m heights
    - In `game/render3d/footprints.ts`: `STREET_REACH = STREET_WIDTH / 2 + SIDEWALK_WIDTH` (14 m); add `CELL_HALF_DIAGONAL`, `MIN_HEIGHT = 3`, `MAX_HEIGHT = 9`, `OCCLUSION_ANGLE_DEG = TILT_DEG + FOV_DEG / 2 + 5`, `OCCLUSION_TAN`, `MAX_CLEARANCE_QUERY = 30`; replace `streetMask` with `streetDistanceField(grid, corridors)`; apply the keep rule (distance above `STREET_REACH` and clearance at least `MIN_HEIGHT * OCCLUSION_TAN`) before `groupFootprints`.
    - In `game/render3d/buildings.ts`: `buildingHeight(seed, id)` returns an integer 3 to 9; cap each footprint at `floor(footprintClearance / OCCLUSION_TAN - 1e-9)`; add `clearance` to `BuildingSpec`. Keep the empty-maze path returning `[]`. Keep window and lit-share logic and merged geometry unchanged.
    - Update any other existing test that the removal of `streetMask` or the new heights breaks (for example `scene-budget.test.ts` and scene-data tests).
    - Update `footprints.prop.test.ts` (14 m reach, brute-force distance check against `streetDistanceField`) and `buildings.prop.test.ts` (heights 3 to 9, determinism, lit share 15% to 45%, empty maze, no random calls, cells inside the bounding box).
    - Add the setback property: real rectangle-to-polyline distance is at least `height × tan(OCCLUSION_ANGLE)` (tolerance 1e-9), and `height × tan(Play_Tilt)` is at most that distance.
    - **Property 4: Street_Cells and footprint cells never overlap**; **Property 5: Building heights and setback**; **Property 6: Scene data is deterministic and random-free**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.10, 3.11, 7.1, 7.5, 9.3, 9.4**
    - Run `npm test` and fix failures.

- [x] 4. Occlusion guard
  - [x] 4.1 Add the no-building-hides-a-street property test
    - Create `tests/game/render3d/readability-occlusion.prop.test.ts` per the design: synthetic Mazes (seeds, grid sizes, diagonal corridors) plus Gaslamp when available; for each Test_Viewport plus 9:16 and 21:9, fit with `RENDER3D_MARGIN`; sample corridor points every 5 m at lateral offsets −11, 0 and +11 m; slab-test the camera-to-sample segment against every Building_Box, using a bucket grid. Add the parallel-ray check at exactly `TILT_DEG` as a second assertion.
    - If it fails, raise `OCCLUSION_ANGLE_DEG` or the removal threshold; do not loosen the test.
    - **Property 7: No building hides any part of any street**
    - **Validates: Requirements 9.2, 3.4**
    - Run `npm test` and fix failures.

- [x] 5. Readability module: actor and pickup scale
  - [x] 5.1 Create `game/render3d/readability.ts` and size actors and pickups from the fitted camera
    - Add the constants listed in the design (`ACTOR_TARGET_PX`, `MAX_ACTOR_SCALE`, `ACTOR_FOOTPRINT_CAP_M` = 28, `ACTOR_MIN_PX` = 28, `ACTOR_MIN_PX_CAPPED` = 24, pickup targets and widths, `MAX_PICKUP_SCALE`, `DISC_SCALE`, render orders), plus `pixelsPerMetre`, `farthestDepth`, `pickupScale`, `footprintCapScale` and the allocation-free `actorScaleFactor(pose, canvas, x, z, modelHeight, footprintWidthM)` that clamps by the 28 m footprint cap (add a scalar `forwardUp` variant that writes into module-level scratch values; export `basisOf` from `camera.ts` only if needed). Keep the file under 300 lines.
    - In `game/render3d/actors.ts`: `MIN_ACTOR_PX = 28`; add `footprintDiameter(form)`.
    - Update `actors.prop.test.ts` (floor raised from 16 to 28 px, or 24 px at a Test_Viewport where the cap binds; extent pad from the new widths; the three Test_Viewports) and `pickups.prop.test.ts`.
    - Add `readability-scale.test.ts`: Actor_Height_Px of Woody and Wolfy over a grid of positions on Gaslamp at each Test_Viewport (exact projection), at least 28 px, or at least 24 px at a Test_Viewport where the footprint cap binds (`footprintCapScale` below the wanted scale at any sampled position); the test reports the achieved minimum per viewport and asserts the model footprint width after scaling is at most 28 m; repeat-call identity; Treat_Size_Px at least 6 and Powerup_Size_Px at least 14 at 1280×720; treat and power-up materials are emissive (unlit basic material or a non-zero emissive intensity); `powerUpPulseScale(tick, true)` is exactly 1 and, over 200 ticks with Reduce_Motion off, takes at least two values within 1 to 1.12.
    - **Property 8: Actor scale is pure and reaches the pixel target**; **Property 10: Pickup size is pure and reaches the pixel target**; **Property 11: Power-up pulse**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.13, 5.1, 5.2, 5.3, 5.4, 5.5, 5.7, 7.1, 8.5, 9.5, 9.6, 9.7, 9.11, 9.15**
    - Run `npm test` and fix failures.

- [x] 6. Ground discs
  - [x] 6.1 Create `game/render3d/ground-discs.ts`
    - One `InstancedMesh` of a 24-segment `CircleGeometry`, `MeshBasicMaterial` with `depthTest: false`, `depthWrite: false`, `fog: false`, not transparent, at `y = 0.08`, `renderOrder = DISC_RENDER_ORDER`. Define in `readability.ts` `WOODY_DISC_COLOUR = "#fff1d6"`, `FRIGHTENED_DISC_COLOUR = palette.frightenedWolfy` (`#7fe0d0`, imported, not edited) and `WOLFY_DISC_COLOUR = "#ff4040"`. Add `discDiameter`, `discColour` (Woody warm white, Wolfy red, a frightened monster the frightened colour, every other monster its existing colour) and `discPulse` (1 under Reduce_Motion, else `1 + 0.05 * sin(tick / 10)`). Do not write per-frame allocations.
    - In `actor-meshes.ts` set `renderOrder = ACTOR_RENDER_ORDER` on actor meshes; in `scene-props.ts` set `PICKUP_RENDER_ORDER` on pickups.
    - Add tests: diameter equals `DISC_SCALE × footprintDiameter(form) × modelScale × actorScale`; depth-test off; render order disc 10, pickups 15, actors 20, buildings 0; `discColour` depends only on the current form (leaving frightened returns the normal colour on the next call); Woody's disc is `#fff1d6`, a frightened monster's disc equals `palette.frightenedWolfy`, Wolfy's is `#ff4040`; no disc colour constant is `undefined`; `discPulse` is exactly 1 under Reduce_Motion; the existing frightened shape cue is unchanged; the disc diameter scales with the model (capped actor gives a capped disc).
    - **Property 9: Ground discs**
    - **Validates: Requirements 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 9.10**
    - Run `npm test` and fix failures.

- [x] 7. Scene wiring
  - [x] 7.1 Wire scale, discs and pickups into the scene
    - In `gl-renderer.ts`: after each refit call `applyView(handle, pose, size)` to store the view, compute `treat` and `powerUp` scales with `pickupScale`, and mark the pickup buffers dirty.
    - In `scene.ts`: per frame, for each actor compute `actorScaleFactor` from the stored view (factor 1 before the first refit), set `inner.scale = AUTHORED_SCALE × factor` (passing the model height and footprint width, `footprintDiameter(form) × modelScale`, so the 28 m footprint cap applies) (wobble and tail wag multiply this), and write the disc instance. `updatePickups` takes both scales, scales base heights with them (treat centre `1.6 × scale`, power-up `2.4 × scale`), and rewrites matrices only when the eaten set or a scale changes. Use the final fitted pose during the intro. Do not allocate per frame, and do not touch `context-loss.ts`.
    - Update `scene-update.test.ts` and `gl-renderer.test.ts` (disc written for each actor, actor scale applied, pickup rewrite on refit, 35° tilt after refit, no Simulation or Game_State writes).
    - **Validates: Requirements 4.4, 4.5, 5.6, 7.2, 7.3, 7.4, 8.5**
    - Run `npm test` and fix failures.

- [x] 8. Sky and ground
  - [x] 8.1 Replace the sky underside and ground
    - In `scene-world.ts`: `skyGeometry()` builds an upper hemisphere (`SphereGeometry(SKY_RADIUS, 16, 8, 0, 2π, 0, π/2)`), `scene.background = new Color(NIGHT_GROUND_COLOUR)`, and the ground becomes an unlit `MeshBasicMaterial` of `NIGHT_GROUND_COLOUR` with `fog: false` and a margin of `2 × SKY_RADIUS` per axis. Keep the moon, stars and dome in the scene.
    - Update `world.prop.test.ts`: no sky vertex with `y < 0`; background equals ground colour; for aspect ratios 9:16, 16:9 and 21:9, rays through the canvas edges and corners from the fitted camera point below the horizon; moon, stars and dome still present.
    - **Property 12: No sky underside**
    - **Validates: Requirements 6.1, 6.2, 6.3, 9.12**
    - Run `npm test` and fix failures.

- [x] 9. Budgets
  - [x] 9.1 Update the scene budget test
    - In `scene-budget.test.ts`: keep the limits (at most 40 draw calls, at most 120,000 triangles) on the Gaslamp scene and count the disc mesh. The test fails the run when a limit is exceeded.
    - **Validates: Requirements 8.1, 8.2**
    - Run `npm test` and fix failures.

- [x] 10. Final verification
  - [x] 10.1 Run the full checks
    - Run each command separately in the repository root, with no `&&`: `npm test`, then `npm run typecheck`, then `npm run build`, then `npm run check:bundle`. All four must pass with no warnings, and the gzip total of all JavaScript must be at most 250 KB.
    - Fix any failure and rerun the failing command and all later ones. Do not start or stop the dev server on port 5173.
    - **Validates: Requirements 8.3, 9.1, 9.13**
  - [x] 10.2 Confirm the protected files are unchanged
    - This is a documented manual check, not an npm script, so it stays free of shell-specific syntax. Run each command separately in PowerShell, with `<baseline>` the commit hash recorded in task 1.1: `git diff --name-only <baseline> -- game/sim game/input game/render game/render3d/context-loss.ts`, then `git status --short -- game/sim game/input game/render game/render3d/context-loss.ts`.
    - Both commands must print nothing. Record the baseline hash and both (empty) outputs in the task report. If any path is listed, revert that change and rerun task 10.1.
    - **Validates: Requirements 7.3, 7.4, 9.16**

## Notes

- Every task is required. Each task's tests are part of it, and `npm test` must pass after each task.
- Frame time (Requirement 8.4) and the Chrome play-through (Requirement 9.14) are manual checks recorded by Claude and are not tasks here.
- Property tests use fast-check through `propConfig` with at least 100 runs and the tag `Feature: render-3d-readability, Property N: ...`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["4.1"] },
    { "id": 4, "tasks": ["5.1"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["7.1"] },
    { "id": 7, "tasks": ["8.1"] },
    { "id": 8, "tasks": ["9.1"] },
    { "id": 9, "tasks": ["10.1"] },
    { "id": 10, "tasks": ["10.2"] }
  ]
}
```
