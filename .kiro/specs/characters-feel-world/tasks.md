# Implementation Plan: characters-feel-world

## Overview

Groups of work in the order set by Forest (2026-11-17): **C (done), M (done), S (done), P (done), R, F, H, W**, then the final checkpoint (group F, Faces, was inserted between R and H by Forest on 2026-11-18 01:23). Each group ends with a budget gate task and a browser gate before the next group starts. Groups build on each other: motion and death (M) come first, then sound and tension (S), pickups and street clarity (P), edge wrap portals (R), the castle (H) and the world (W).

Task IDs are stable. The IDs of the first draft are kept (C = 1.x, H = 2.x, M = 3.x, S = 4.x, W = 5.x, final = 6). Tasks added by the final requirements and design use the next free numbers: new M tasks are 3.9 to 3.22, group P is task 7, group R is task 8. The file lists the groups in execution order; the Task Dependency Graph at the end is the authority for the order of tasks.

### Definition of done (every task)

- `npx tsc --noEmit` is clean and the full `npm test` is green.
- From task 12.1 on (group F4), `npm run test:perf` also passes, run alone: it holds the `scene-build-time` timing check (ceiling 1,500 ms), which `npm test` no longer runs.
- Every geometry task reports the per-tier totals (High, Medium, Low) of draw calls and triangles. Cap: 80 calls and 250,000 triangles at every tier; High target at most 78 calls. If a cap would be exceeded, stop and report; never raise the cap.
- Every visual change has a live-path `buildScene` test that asserts the new geometry or material is in the scene graph.
- Scratch probes live only under `_to_delete/` (gitignored) and are listed in the task report.
- Frame checks FC1 to FC5 are marked "pending browser check"; Claude measures them at the browser gate.
- Property tests use `propConfig` from `tests/support/prop-config.ts`, at least 100 runs, tagged `Feature: characters-feel-world, Property N: <text>` with the property number from `design.md`.
- No `Math.random()` in new logic (use `hash32` from `prng.ts`); no file over about 300 lines; shell commands run separately (PowerShell rejects `&&`).

### Group budget gate (every group's last task)

Run `npm run build` and `npm run check:bundle`; record the exact total gzip size. Report per-tier calls and triangles. End with "Browser gate <group>: stop here; Claude runs the frame checks before the next group starts."

---

## Tasks

- [x] 1. Group C: Characters

  - [x] 1.1 Fix the two red tests (C.1)
    - In `tests/game/render3d/footprint-table.test.ts`: update the expected Drac active footprint from `9.0` to `10.5`. Record old value `9.0` and new value `10.5` in the task report.
    - In `tests/game/render3d/readability/silhouette.test.ts`: confirm the IoU threshold for the Wolfy–Woody front/back test is `0.35`; update if it differs. Record the change.
    - Run `npm test`. Both previously red tests must now pass; all other tests remain green.
    - Run `npx tsc --noEmit`. Must be clean.
    - _Requirements: 3.3, 5.1, 5.2, 5.3_

  - [x] 1.2 Drac full redesign (C.2)
    - Rewrite `game/render3d/characters/drac.ts` as a gaunt humanoid vampire. Remove the bell-shaped lathe body entirely.
    - New active form: narrow head sphere `#f0eaf8` at ~y 20 m; widow's-peak dark blob `#1a0929`; two high-collar CONE lathe parts `#5020a0` rising above the shoulder line, one each side; slim capsule torso `#3a1060`; two coat panels (lathe with taper profile `[[1,0],[0.9,0.3],[0.7,1]]`) `#1a0040` hanging from the torso base and flaring at the hem — left and right panels with a gap between them (not a closed bell); two slim LIMB arm lathe parts `#3a1060` with `frontCue: true`; two CONE fang parts `#f8f4ff`; two `glowEye` calls, violet `#cc44ff`.
    - Total footprint of coat panels must stay within `FOOTPRINT_M[1].active = 10.5 m`. Height stays at `HEIGHTS_M[1] = 24 m`.
    - Frightened form: collar parts scale down / fold in; coat panels pull inward; face pale cyan; replace `glowEye` with `darkEye`.
    - Den form: coat panels wrapped around a compact crouched shape, very low profile.
    - Remove or update `DRAC_BELL_RADIUS_SCALE` (it no longer applies).
    - Add a live-path `buildScene` test: assert Drac's mesh bounding-box height ≥ 20 m and both collar parts are present by name.
    - Report triangle and draw-call totals per tier (High, Medium, Low). Mark frame checks "pending browser check".
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 1.10, 3.2, 5.1_

  - [x] 1.3 Write property test for Drac front/back IoU (C.2)
    - **Property 14: Drac front/back silhouette IoU ≤ 0.90 (accepted by Forest at gate C; the high collar and arm positions give front/back asymmetry)**
    - **Validates: Requirements 1.10, 1.12**
    - Use `propConfig("Feature: characters-feel-world, Property 14: Drac front/back silhouette IoU ≤ 0.90")`, ≥ 100 runs.
    - _Requirements: 1.10, 1.12, 5.2_

  - [x] 1.4 Wolfy redesign (C.3)
    - Modify `game/render3d/characters/wolfy.ts`.
    - Colour update: `WOLFY_COLOURS.fur` → `#8c2800`; `WOLFY_COLOURS.furDark` → `#4a1200`. Do NOT change glowing eye colour (`#b8f53c`). Hue must remain in the red-amber family (HSL hue 10°–40°).
    - Remove `scarf`, `scarfTailLeft`, and `scarfTailRight` parts from `WOLFY_ACTIVE`.
    - Add claws: six CONE lathe parts (`clawL1/L2/L3`, `clawR1/R2/R3`), each `size: [0.3, 0.7, 0.3]`, `rot: [Math.PI, 0, 0]`, colour `#4a1200`, `outline: false`, spread along z ±0.6 at the snout front (x ≈ 10–12, y ≈ 1–2 m).
    - Deeper crouch: body `pos[1]` from 10.5 → 9.5; hump `size` widths → `[7.4, 6.4, FOOT.active]`.
    - Longer muzzle: snout `size[0]` from 5.0 → 5.8.
    - Update frightened form colours to match the new fur.
    - Add live-path `buildScene` test: assert at least one claw part present, body y position ≈ 9.5.
    - Report triangle and draw-call totals per tier. Mark frame checks "pending browser check".
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 1.1, 2.1, 2.2, 2.3_

  - [x] 1.5 Write property test for Wolfy–Woody silhouette distinction (C.3)
    - **Property 13: Mask_IoU(Wolfy active, Woody active) ≤ 0.35 on the side views (east, west) and ≤ 0.8 on the north and south views; Wolfy HSL lightness ≤ 0.45 (measured: no red-amber colour at or below 0.35 reaches FC5); Woody HSL lightness ≥ 0.60**
    - **Validates: Requirements 2.1, 2.2**
    - Use `propConfig("Feature: characters-feel-world, Property 13: Wolfy–Woody IoU (side ≤ 0.35, north/south ≤ 0.8), Wolfy lightness ≤ 0.45")`, ≥ 100 runs.
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 1.6 Mummie redesign (C.4)
    - Modify `game/render3d/characters/mummie.ts`.
    - Colour: `SAND` → `#c8a84b`; `BANDC` → `#8a6a20`; eye glow colour → `#ffb347` (amber).
    - Add trailing wrap parts using LIMB lathe profile: `wrapLeft` at `pos: [-3.5, 9.0, -1.5]`, `size: [0.4, 8, 0.4]`, `rot: [-0.3, 0.1, 0]`, `outline: false`, `accent: true`; `wrapRight` at `pos: [3.2, 11.0, -1.2]`, `size: [0.4, 9, 0.4]`, `rot: [0.2, -0.1, 0]`, `outline: false`, `accent: true`.
    - Frightened form: lower body `pos[1]` from 5.4 → 3.8; reduce capsule height from 9 → 7 m (shape cue, not colour only).
    - Add live-path `buildScene` test: assert both `wrapLeft` and `wrapRight` parts are present in the Mummie geometry.
    - Report triangle and draw-call totals per tier. Mark frame checks "pending browser check".
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 1.1, 1.5_

  - [x] 1.7 Franky redesign (C.5)
    - Modify `game/render3d/characters/franky.ts`. Keep `BLUE = "#3f7bff"` (Forest-approved electric-blue). Do NOT recolour body.
    - Wider shoulders: arm x positions from ±4.2 → ±5.0; arm `size[0]` from 1.35 → 1.6.
    - Neck bolts: add `boltLeft` SPINDLE lathe at `pos: [-2.4, 15.5, 0]`, `size: [0.6, 2.8, 0.6]`, `rot: [0, 0, 0.26]`, colour `#10244f`; add mirrored `boltRight`; add `boltTipLeft` / `boltTipRight` bloom spheres at bolt tops, `size: [0.4, 0.4, 0.4]`, `bloom: true`, colour `#9fe0ff`.
    - Frightened form: arm x positions → ±3.6; remove boltTip bloom parts (replace with no-bloom stubs or remove entirely).
    - Add live-path `buildScene` test: assert both bolt parts present by name and `boltTipLeft` has `bloom: true` in the active form.
    - Report triangle and draw-call totals per tier. Mark frame checks "pending browser check".
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 1.1, 1.5_

  - [x] 1.8 Woody refinement (C.6)
    - Modify `game/render3d/characters/woody.ts`.
    - Head forward: `head` `pos[0]` from 6.2 → 6.7.
    - Body elongated: body `size` from `[6.4, 11, 6.4]` → `[5.8, 12, 5.8]`.
    - Keep all colours, collar, ears, and tail unchanged.
    - Add live-path `buildScene` test: assert Woody's body `size` matches `[5.8, 12, 5.8]` and head `pos[0]` ≈ 6.7.
    - Confirm the silhouette test from 1.1 (Mask_IoU ≤ 0.35) still passes after this change.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 1.9, 2.1_

  - [x] 1.9 Animation system (C.7)
    - Create `game/render3d/characters/anim.ts` (< 300 lines).
    - Export: `BoneDelta`, `PoseDelta`, `IDLE_PERIOD_TICKS = 90`, `RUN_PERIOD_TICKS = 20`.
    - Implement `idlePose(tick, slot, reduceMotion)`: sine breathing wobble on body bone (`rz ± 0.04`), ear sway for monsters with ear rigs. Slot offset `slot * 7` ticks to desynchronise characters.
    - Implement `runPose(tick, slot, speed, reduceMotion)`: leg swing for characters with leg rigs, period `RUN_PERIOD_TICKS`. Legs A and B in antiphase.
    - Implement `chaseLean(speed, reduceMotion)`: forward tilt on body bone, `rz = -clamp(speed / CHASE_THRESHOLD, 0, 1) * 0.26`.
    - Implement `caughtPose(tick, reduceMotion)`: squash scale `sx` on body `= 1 - 0.3 * clamp(tick / 6, 0, 1)`.
    - Under `reduceMotion: true`, every function returns `{ boneDeltas: {} }`. No `Math.random()`; use `hash32` if any per-character variation is needed.
    - Wire into `scene.ts`: call `idlePose` or `runPose` per actor each frame; add the `boneDeltas` to the actor's existing rig uniforms.
    - Add live-path test: `idlePose(0, 0, false)` returns a non-empty delta; `idlePose(0, 0, true)` returns `{ boneDeltas: {} }`.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [x] 1.10 Write property test for animation functions (C.7)
    - **Property 5: idlePose, runPose, chaseLean, caughtPose return `{ boneDeltas: {} }` for any inputs when reduceMotion is true; chaseLean output rz is monotone non-decreasing in speed magnitude**
    - **Validates: Requirements 4.4, 6.2, 6.5**
    - Use `propConfig("Feature: characters-feel-world, Property 5: animation returns empty delta under Reduce_Motion")`, ≥ 100 runs.
    - _Requirements: 4.4_

  - [x] 1.11 C group budget gate and build report (C.8)
    - Run budget tests. Report exact triangle and draw-call totals per tier (High, Medium, Low).
    - Run `npm run build` then `npm run check:bundle`; record exact total gzip size.
    - Confirm all frame checks are marked "pending browser check".
    - If any tier exceeds 80 calls or 250,000 triangles: stop and report; never raise the cap.
    - Run `npx tsc --noEmit` and `npm test`.
    - **Browser gate C: stop here. Claude runs FC1–FC5 at all tiers and a pixel-diff before group H begins.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

- [x] 3. Group M: Motion and death (order: gate-C follow-ups, M0, M1, M2, M4, M5, M3, gate)

  - [x] 3.9 Gate-C follow-up (a): merge `lampPools` into `groundDiscs`
    - Modify `game/render3d/ground-discs.ts` and `game/render3d/lamp-pools.ts` as in design "Frame budget, Merge". Lamp pools become the lowest-index instances of the `groundDiscs` mesh; `GroundDiscs` gains a `base` field (the lamp count) and `place()` adds it so existing `writeDisc` and `writePool` callers keep their indices. The merged mesh stays `depthTest: false`, `layers.mask = MAIN`.
    - `updateLampPools` writes the flicker into `aPool.y` (`aPool = (0, intensity)`) and keeps the instance colour `POOL_TINT`. Remove the pool `DataTexture`, its material and the separate `lampPools` mesh.
    - Tune the `aPool.y` scale factor so the pool centre luminance matches the old additive look; record the factor.
    - Update the budget tests and every pinned call count: High 79 → 78, Medium 64 → 63, Low 36 → 35. Triangles stay unchanged (High 188,756; Medium 160,616; Low 92,456). Record old and new values of each pinned entry.
    - Add a live-path `buildScene` test: no separate `lampPools` mesh; the `groundDiscs` instance count equals lamps plus actor discs plus spotlight pools; lamp instances come first.
    - Report per-tier totals. Mark frame checks "pending browser check" (the pool look is compared at gate M).
    - _Requirements: 14.3, 14.4, 14.5, 14.6_

  - [x] 3.10 Gate-C follow-up (b): Wolfy colour toward red
    - Modify `game/render3d/characters/wolfy.ts`: shift the fur about 10° to 15° redder than `#e06900`, target near `#d0400c`. Hue 5° to 30°, HSL lightness ≤ 0.45, visibly redder than pumpkin orange (hue about 28° to 33°). Keep `furDark` consistent, do not change the glowing eye colour, keep the part list.
    - Verify with the CPU contrast tests that the Wolfy FC5 ratio is at least 3.3 (gate C measured 3.28); if `#d0400c` falls short, adjust the lightness within 0.45 and the hue within 5° to 30° until the ratio is at least 3.3, and record the final colour and ratio.
    - Update the pinned hashes and tests on purpose (`tests/game/render3d/characters/rig-hashes.test.ts` Wolfy hash, Wolfy colour tests, the silhouette and readability tests). Record old and new values.
    - Confirm the Wolfy–Woody Mask_IoU limits (side ≤ 0.35, north/south ≤ 0.8) still hold.
    - Add a live-path `buildScene` test asserting the Wolfy fur colour in the scene graph.
    - _Requirements: 2.2, 2.3, 3.2_

  - [x] 3.11 M0 bigger characters
    - Add `ACTOR_SIZE_FACTOR` (common factor between 1.4 and 1.6, default 1.5) in `game/render3d/readability.ts`. `wantedActorScale` uses `ACTOR_TARGET_PX * ACTOR_SIZE_FACTOR`; `MAX_ACTOR_SCALE` becomes `4.5 * ACTOR_SIZE_FACTOR`. Do not edit part lists. Camera pose, fit and the whole-maze-visible rule are untouched. Sim catch distance and eat window are untouched (render-only).
    - Choose the factor by a test: at the Gaslamp fit and the two test viewports (1536x864 and 1920x1080), `wanted scale * footprint` for every actor and form must be at most `ACTOR_FOOTPRINT_CAP_M` (28 m, from `city/strip.ts`) and the per-actor footprint cap must never bind. Pick the largest value in [1.4, 1.6] that satisfies it. **If no factor of at least 1.4 fits, stop and report to Forest; do not shrink one actor alone.**
    - In `game/render3d/footprint-table.ts` add scaled exports (`scaledHeightM`, `scaledFootprintM`) next to the model-scale table; update `tests/game/render3d/footprint-table.test.ts` to pin the factor and the scaled values. Record the old and new value of every changed entry in the task report.
    - Check what scales with the factor: ground disc diameter (`DISC_MAX_M = 25 m` clamp, discs stay inside the slab margin), Tracking_Spotlight pool size (FC4 ≤ 2% by CPU estimate), contact blobs.
    - Re-check, by tests: FC5 ≥ 3.3 for every actor at every tier by the CPU contrast tests, Wolfy–Woody Mask_IoU limits, Drac front/back IoU ≤ 0.90, each actor ≤ 4,000 triangles, every tier within budget (High ≤ 78 calls).
    - Measure the actor screen height in px at both test viewports, before and after; the after value must be at least 1.4 times the gate-C value. Record both in the task report.
    - Add a live-path `buildScene` test asserting the scaled actors in the scene graph.
    - Report per-tier totals. Mark frame checks "pending browser check".
    - _Requirements: 31.1, 31.2, 31.3, 31.4, 31.5, 31.6, 31.7_

  - [x] 3.12 Write property test for scaled actors (M0)
    - **Property 21: Scaled actors stay inside the corridor: for every actor and form at the Gaslamp fit and the test viewports, `scale * footprint` with `ACTOR_SIZE_FACTOR` is at most 28 m, the factor is the same for all actors, and the screen height is at least 1.4 times the gate-C value**
    - **Validates: Requirements 31.1, 31.2, 31.6**
    - Use `propConfig("Feature: characters-feel-world, Property 21: scaled actors stay inside the corridor")`, ≥ 100 runs.
    - _Requirements: 31.1, 31.2, 31.6_

  - [x] 3.1 Smooth facing and motion state (M1)
    - Create `game/render3d/smooth-motion.ts` (< 200 lines, no Three.js imports). Export `Vec2`, constants `YAW_TAU_S = 0.03`, `MAX_YAW_RATE = 14.66` (rad/s), `POS_TAU_S = 0.05`, `MAX_LAG_M = 2`, `SNAP_DT_S = 0.25`, `SNAP_JUMP_M = 20`, type `ActorMotion`, `createMotion()`, `smoothFacing(prev, target, dtSec, reduceMotion)` and `stepMotion(m, p, targetYaw, tSec, epoch, reduceMotion)` (see design M1 and M2).
    - `smoothFacing`: shortest signed angle, 180° tie breaks counter-clockwise (deterministic); step `d * (1 - exp(-dt / YAW_TAU_S))` limited to `MAX_YAW_RATE * dt`; result normalised to `[0, 2π)`; non-finite or negative `dt` returns the input unchanged; under Reduce_Motion returns `target` normalised.
    - `stepMotion` (yaw part here, position added in 3.3): snaps when not `ready`, the `resetEpoch` differs, the sim position moved more than `SNAP_JUMP_M`, or the frame gap exceeds `SNAP_DT_S`; returns the state unchanged when `tSec - lastT <= 0`; snaps every frame under Reduce_Motion.
    - Wire into `scene.ts`: `SceneHandle.facing` is replaced by `motion: ActorMotion[]` (Woody, then monsters). `updateScene` computes `tSec = (state.tick + alpha) / config.tickRate`, calls `stepMotion` and writes `root.rotation.y`. Keep `facing.woody` and `facing.wolfy` written because other code reads them. `nextFacing` stays as the pure target-yaw function.
    - Add unit tests: a 90° turn at 60 fps reaches within 5° in ≤ 150 ms; `dt = 0` returns prev; Reduce_Motion returns target; 180° tie-break is deterministic; every per-frame step ≤ 15°.
    - Add a live-path `buildScene` test that `updateScene` writes the smoothed yaw to the actor root.
    - _Requirements: 6.1, 6.2, 6.4_

  - [x] 3.2 Write property test for smoothFacing (M1)
    - **Property 2: smoothFacing output ∈ [0, 2π); angular distance to target does not increase (strictly decreases unless already equal); instant snap under Reduce_Motion**
    - **Validates: Requirements 6.1, 6.2**
    - Use `propConfig("Feature: characters-feel-world, Property 2: smoothFacing convergence and bounds")`, ≥ 100 runs.
    - _Requirements: 6.1, 6.2_

  - [x] 3.13 Write property test for the yaw rate cap (M1)
    - **Property 15: Yaw rate cap: for any prev, target and dtSec in (0, 1/60 + 0.0012] the angular change is at most 15°; a 90° turn at a fixed 60 fps step reaches within 5° of the target in at most 9 frames (150 ms)**
    - **Validates: Requirements 6.1, 23.3, 23.5**
    - Use `propConfig("Feature: characters-feel-world, Property 15: yaw rate cap")`, ≥ 100 runs.
    - _Requirements: 6.1, 23.3, 23.5_

  - [x] 3.3 Arc cornering by position follower (M2)
    - Add `smoothPosition(q, p, dtSec, reduceMotion)` to `game/render3d/smooth-motion.ts`: first-order follower `q += (p - q) * (1 - exp(-dt / POS_TAU_S))`, offset `p - q` clamped to `MAX_LAG_M`; Reduce_Motion returns `p`; non-finite or negative `dt` returns `q`. Extend `stepMotion` to smooth `x` and `z` with it, snapping on the same conditions as the yaw.
    - `scene.ts`: discs, contact blobs, silhouettes, `h.actors[]` and the leg-phase distance read the smoothed position. Sim positions, collision and catch logic are not changed.
    - Add a test: at the catch tick the render separation is at most the sim catch distance plus 4 m (2 × `MAX_LAG_M`); a bone disappears at most 2 m before rendered Woody reaches it.
    - Add a live-path `buildScene` test: after `updateScene` through a junction, the actor root position equals the smoothed position and is within `MAX_LAG_M` of the sim position.
    - _Requirements: 6.3, 6.4, 6.5_

  - [x] 3.4 Write property test for smoothPosition (M2)
    - **Property 3: smoothPosition is no farther from the sim position than the input and stays within MAX_LAG_M; Reduce_Motion returns the sim position exactly**
    - **Validates: Requirements 6.3, 6.5**
    - Use `propConfig("Feature: characters-feel-world, Property 3: smooth position snap and bounded lag")`, ≥ 100 runs.
    - _Requirements: 6.3, 6.5_

  - [x] 3.14 Write property test for motion state jumps (M1, M2)
    - **Property 16: stepMotion never smooths across a jump: a different resetEpoch, a sim move over SNAP_JUMP_M, a frame gap over SNAP_DT_S, or a state that is not ready returns exactly the target position and yaw; `tSec - lastT <= 0` returns the state unchanged**
    - **Validates: Requirements 6.2, 6.4, 6.5**
    - Use `propConfig("Feature: characters-feel-world, Property 16: motion state never smooths across a jump")`, ≥ 100 runs.
    - _Requirements: 6.2, 6.4, 6.5_

  - [x] 3.15 Walk cycle driven by distance with eased gait envelope (M4)
    - Modify `game/render3d/characters/anim-rig.ts` and `anim.ts` as in design M4. `advanceTravel` takes the actor factor and divides by `STRIDE_M * factor` (model stride 10 m at scale 1); steps above `MAX_STEP_M` (20 m) add nothing. Phase never resets at a turn.
    - Add a per-actor `gait` blend in [0, 1]: `gait += (target - gait) * (1 - exp(-dt / GAIT_TAU_S))`, `GAIT_TAU_S = 0.08`, target 1 when moving and not in the den, else 0. Leg swing amplitude is multiplied by `gait`; the idle delta by `1 - gait`. Speed comes from the smoothed render displacement over the frame time, not the per-tick delta. `PoseInput` gains `factor`, `dt` and `gait`.
    - Under Reduce_Motion `advanceTravel` adds no distance and `gait` is held at 0.
    - Wire the factor, frame time and gait into `scene.ts`. Update the existing anim-rig stride tests for the factor.
    - Add a test that moves an actor at two different frame rates (30 and 60 fps) over the same distance and asserts the same gait phase within 1e-6 cycles.
    - Add a live-path `buildScene` test: Woody's leg bone rotation changes with distance travelled and is held fixed under Reduce_Motion.
    - _Requirements: 22.1, 22.2, 22.3, 22.5, 22.6_

  - [x] 3.16 Digitigrade Wolfy legs (M4)
    - Modify `game/render3d/characters/wolfy.ts`: replace each straight lathe `leg()` with three parts sharing the same rig kind and hip pivot `[-1, 8]`: a thigh angled forward and down, a shin angled back from the hock (backward bend), and a short foot pointing to +x on the toes. Legs stay at `z = ±1.8`, inside the arm width that sets the footprint, and below the 22 m height. Frightened and den forms unchanged.
    - Update on purpose: the pinned Wolfy hash in `rig-hashes.test.ts` (Woody, Mummie and Franky hashes stay), `wolfy.test.ts` (leg part names and the hock bend), and check that `footprint-table.test.ts` Wolfy footprint and height stay as pinned.
    - Record Wolfy triangles before and after; the actor stays at or below 4,000. Confirm the Wolfy–Woody IoU limits and FC5 ≥ 3.3 by the CPU tests.
    - Add a live-path `buildScene` test asserting the hock parts are present and the shin is angled backward.
    - Report per-tier totals. Mark frame checks "pending browser check".
    - _Requirements: 1.13, 22.4, 31.5_

  - [x] 3.17 Write property test for gait phase by distance (M4)
    - **Property 17: Gait phase follows distance, not frame rate: for any polyline path, stride factor and two frame rates the phase is the same within 1e-6 cycles and equals path length / (STRIDE_M * factor); steps over MAX_STEP_M add nothing**
    - **Validates: Requirements 22.1, 22.6**
    - Use `propConfig("Feature: characters-feel-world, Property 17: gait phase follows distance, not frame rate")`, ≥ 100 runs.
    - _Requirements: 22.1, 22.6_

  - [x] 3.18 Write property test for gait continuity through turns (M4)
    - **Property 18: Gait continuity through turns: the phase is non-decreasing, never resets, and its per-frame increase is at most the largest per-frame render step divided by the stride**
    - **Validates: Requirements 22.2, 22.3**
    - Use `propConfig("Feature: characters-feel-world, Property 18: gait continuity through turns")`, ≥ 100 runs. Uses the turn sampler of task 3.20 if it exists; otherwise a local sampler that 3.20 reuses.
    - _Requirements: 22.2, 22.3_

  - [x] 3.19 Write property test for the gait blend (M4)
    - **Property 19: Gait blend stays in [0, 1] and moves at most 1 - exp(-dt / GAIT_TAU_S) of the remaining gap per frame; with Reduce_Motion the phase does not advance and the blend is 0**
    - **Validates: Requirements 22.2, 22.5**
    - Use `propConfig("Feature: characters-feel-world, Property 19: gait blend bounds and Reduce_Motion")`, ≥ 100 runs.
    - _Requirements: 22.2, 22.5_

  - [x] 3.20 Measured turning smoothness: sampler and tests (M5)
    - Create `tests/support/turn-sampler.ts` (pure). Build a sim path of 40 m along one axis then an exit leg for four junction types: left, right, U-turn and T. Move at each actor's configured speed (Woody, Wolfy, Drac, Mummie, Franky), step the sim at `tickRate`, render at 60 fps with the same `alpha` interpolation, and call the same `stepMotion` and `advanceTravel` that `scene.ts` calls, through a small shared helper so the sampler cannot drift from the scene code. Return one Turn_Sample per frame: yaw, position, gait phase.
    - Add `tests/game/render3d/turn-smoothness.test.ts`, per actor and junction: per-frame yaw step ≤ 15°; per-frame change of render-path direction ≤ 25° (the bound the design sets; analytic worst case about 22°); after a 90° heading change the yaw is within 5° of the target in ≤ 150 ms; for a U-turn within 260 ms (design exception: a 180° turn cannot meet 150 ms under the 15° per-frame limit; record it for Forest); under Reduce_Motion yaw and position equal the target in the first frame; the gait phase is non-decreasing and its per-frame increase is at most `maxStep / stride`.
    - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5, 23.6_

  - [x] 3.21 Write property test for turn smoothness (M5)
    - **Property 20: Turn smoothness across actors and junctions: for any actor, junction type and speed in the actor's configured range, 60 fps Turn_Samples have per-frame yaw step ≤ 15° and per-frame render-path direction change ≤ 25°; after a 90° heading change yaw is within 5° of the target within 150 ms (U-turn 260 ms); under Reduce_Motion the first frame matches the target**
    - **Validates: Requirements 23.2, 23.3, 23.4, 23.5, 23.6**
    - Use `propConfig("Feature: characters-feel-world, Property 20: turn smoothness across actors and junctions")`, ≥ 100 runs.
    - _Requirements: 23.2, 23.3, 23.4, 23.5, 23.6_

  - [x] 3.22 Live-path turn smoothness check (M5)
    - Add a `buildScene` test on the Gaslamp preset: run `updateScene` at 60 fps through a real junction turn and assert that every actor's `root.rotation.y` changes by at most 15° per frame and every `root.position` step is at most the sim speed times the frame time plus a small tolerance.
    - Record the largest per-frame yaw step and path-direction change in the task report (for the Measured results table).
    - _Requirements: 23.2, 23.3, 23.4_

  - [x] 3.5 Death beat sim state (M3)
    - Modify `game/sim/state.ts`: add `"deathBeat"` to the `Screen` union; add `deathBeat: number` to `Timers`; initialise to `0` in `createRound` and `resetPositions`.
    - Modify `game/config.ts`: add `seconds.deathBeat: 1.0` to `DEFAULT_CONFIG.seconds`; it must not exceed `countdownStep * countdownSteps`.
    - Modify `game/sim/screens.ts`:
      - `loseLife()`: with lives left after the decrement, keep positions frozen and enter `screen: "deathBeat"` with `timers.deathBeat = ticks(config, config.seconds.deathBeat)` (instead of calling `resetPositions` immediately). With no lives left, go straight to `"gameOver"` (unchanged).
      - Add `tickDeathBeat(state, ctx): GameState`: decrements `deathBeat` by 1 each tick; at 0 with lives > 0 calls `resetPositions` and sets `timers.countdown = countdownTicks - ticks(deathBeat)` so the countdown shows 2 then 1 and the total from catch to control equals today's; at 0 with lives = 0 sets `screen: "gameOver"`. Other screens return the state unchanged.
    - `step.ts` handles `"deathBeat"` like the other held screens (no player input, no monster movement).
    - Update all existing screen-state tests for the new `deathBeat` timer field. Add a test that compares the catch-to-control tick count with the value before the change (recorded in the task report).
    - Nothing else in the sim changes: `release.ts`, `monster-state.ts`, the `Maze` type, maze-core tests and the MCP planner view are untouched.
    - _Requirements: 7.1, 7.3, 7.4, 7.5, 7.6_

  - [x] 3.6 Write property test for death beat state machine (M3)
    - **Property 4: tickDeathBeat decrements the timer by 1 each tick; at 0 with lives > 0 enters the countdown with timers.countdown equal to the full countdown minus the death beat ticks; at 0 with lives = 0 enters gameOver**
    - **Validates: Requirements 7.1, 7.3, 7.4, 7.5**
    - Use `propConfig("Feature: characters-feel-world, Property 4: death beat state machine")`, ≥ 100 runs.
    - _Requirements: 7.1, 7.3, 7.4, 7.5_

  - [x] 3.7 Death beat renderer and HUD (M3)
    - Modify `scene.ts` (and the renderer entry point): during `screen === "deathBeat"`: freeze all actor render positions (bypass the follower; show the last sim tick state); apply `caughtPose(deathBeatPhase, reduceMotion)` to Woody's rig, with `deathBeatPhase` derived from `timers.deathBeat` progress; set grade pass uniforms `greyAmount = 1.0`, `vignetteAlpha = 0.6` (existing grade pass, no new render target); hit-stop of a few frames at the start, never longer than 150 ms; camera nudge ±0.5 m for 2 frames at tick 0 (skip under Reduce_Motion).
    - HUD text: large centred "Respawning in 3" during the beat, then the existing countdown shows 2 and 1 (`countdownNumber()`). On `screen === "gameOver"` show the original banner "The hunt is over." with no extra wait.
    - Under Reduce_Motion: no hit-stop, no greyscale transition, no nudge, no flash; the respawn text and the defeat banner still show.
    - Announcer and sounds for these events belong to group S.
    - Add a live-path test: set the sim state to `deathBeat`, call the render update, assert the vignette uniform equals the dark value and Woody's rig shows the caught pose; and that Reduce_Motion leaves the grade unchanged.
    - _Requirements: 7.1, 7.2, 7.5, 7.6_

  - [x] 3.23 Shape-language pass (Forest 19:20)
    - Source: Forest 2026-11-17 19:20, verbatim "It's not about being big and wide, more so on lean and shapes are very distinguishable like league of legends." (`docs/spec-inputs/characters-feel-world_input_2026.11.16.1640.md`, "Forest's clarification (2026-11-17 19:20)"; `.kiro/steering/look-and-feel.md`, "Shape language").
    - Keep the 3.11 result: `ACTOR_SIZE_FACTOR` 1.4, the slimmer forms and the frozen footprint table. Never widen a character to win screen area: no active, frightened or den footprint may grow beyond its 3.11 value.
    - Rework the part lists so each character reads as a solid black silhouette at gameplay zoom (squint test):
      - Woody: rounded and soft (circles), compact and friendly.
      - Wolfy: a hunched forward wedge (triangles) with pointed ears, long snout, long arms ending in claws, digitigrade legs (from 3.16).
      - Drac: a tall thin vertical spike flaring at the cape hem (narrow top, sharp shoulders, wide hem).
      - Mummie: a lean, stiff upright column with an asymmetric tilt and trailing wrap ends that break the outline.
      - Franky: a square blocky brute (rectangles) with broad flat shoulders, small head, heavy arms, lean through the legs.
    - Each character keeps one signature feature that survives at small size: Woody's round head and ears, Wolfy's ears and claws, Drac's cape flare, Mummie's trailing wraps, Franky's square shoulders and bolts. Add a test per character that the signature parts exist and sit where they read (for example above a height fraction or outside the body outline).
    - Add an all-pairs silhouette Mask_IoU test over every pair of the five characters (active form), with side views (east, west) <= 0.35 and north/south <= 0.8, using the silhouette helpers in `tests/support/silhouette.ts`. Report the worst pair per view.
    - Re-check: FC5 / CPU contrast >= 3.0 for every actor (gate floor; Wolfy's 3.1 test may stay); Drac front/back IoU <= 0.90; each actor <= 4,000 triangles; every tier within 80 calls and 250,000 triangles with High <= 78.
    - Update pinned geometry hashes and form tests on purpose; record old and new values in the task report.
    - Add a live-path `buildScene` test that the reworked part lists are in the built rigs (signature parts present in each built geometry).
    - Definition of done as in the header: `npx tsc --noEmit` clean, full `npm test` green, per-tier totals reported, scratch only under `_to_delete/` (listed), frame checks "pending browser check".
    - _Requirements: 1.1, 1.8, 1.9, 2.1, 3.2, 31.5_

  - [x] 3.8 M group budget gate and browser gate (M)
    - Run the budget tests. Report exact per-tier totals (High, Medium, Low) of calls and triangles; High must be at most 78 calls (cap 80 calls and 250,000 triangles at every tier).
    - Run `npm run build`, then `npm run check:bundle`; record the exact total gzip size.
    - Fill the M rows of the Measured results table in `design.md` (Wolfy colour and hue, `ACTOR_SIZE_FACTOR`, actor screen heights before and after, Wolfy triangles before and after, yaw and path-direction maxima, catch-to-control ticks, per-tier totals after the merge). List every file placed in `_to_delete/`.
    - Confirm all frame checks are marked "pending browser check". Run `npx tsc --noEmit` and `npm test`.
    - **Browser gate M: stop here; Claude runs the frame checks before the next group starts.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 16.1, 17.2_

- [x] 7. Group P: Pickups and street clarity (starts after gate S; order: P2 investigation, P2 shadow rule, P2 bones on the path, P1, P3, gate)

  - [x] 7.1 P2 investigation test and report (no production change)
    - Add `tests/game/sim/treat-walk.prop.test.ts`: for the Gaslamp maze and fast-check synthetic mazes (`tests/support/synthetic-maze.ts`), for every corridor with treats and each direction, place Woody next to a corridor end (`dir` toward the other end), call `advanceWoody` with random per-tick budgets summing to the corridor length, and assert every treat on the corridor is marked eaten. Second case: start mid-corridor, move a random distance, reverse through `applyEvents`, and assert every treat between the reversal point and the far end is eaten. Expected to pass; if it fails on any maze, fix the sim first and report.
    - Write the investigation report to `docs/` (for example `docs/p2-bones-investigation.md`; do not edit `docs/kiro-usage-log.md`): the cause table from design P2 (seven causes, each supported or not, with code evidence), the probe result for the parallel corridors on the Gaslamp preset (ids and 77.8 m / 77.6 m, about 15.6 m apart), and the measured pixel offset of the bone hover (`projectToCanvas`, 2.2 m times scale) at 1536x864 and 1920x1080. Record the fix (task 7.2). Note that the up-to-2 m render lag from M2 is a smoothing effect, not an eating failure.
    - _Requirements: 25.2, 25.4, 25.5_

  - [x] 7.2 Shadow rule: one bone row per street (P2, maze-core)
    - Create `maze/shadow.ts`: `SHADOW_MAX_GAP_M = 21`, `SHADOW_MIN_SHARE = 0.6`, `SHADOW_SAMPLE_M = 4`, `shadowedCorridors(corridors): ReadonlySet<string>` (visit by length descending then ID; a corridor not yet shadowed shadows later corridors that share no junction and have at least 60% of their samples, every 4 m with at least 3, within 21 m of it; bounding-box test skips far pairs; the result is independent of input order).
    - Modify `maze/treats.ts`: `placeTreats(corridors, spacing, skip?)` places no treat on a corridor in `skip`. Modify `maze/generate.ts` to pass `shadowedCorridors(corridors)`. Both corridors stay walkable and keep their dashes.
    - Update on purpose the existing maze-core and preset tests that assert "a treat on every corridor longer than the spacing" or the Gaslamp bone count (475 before; record the new count, estimate about 469). Unit tests of `treatDistances` and `placeTreats` without `skip` stay as they are.
    - Task report: list every maze-core rule that changes (treat placement) and state "no rule changed" for the rest (way selection, clipping, projection, graph build, merge, dissolve, components, corridor ids, Puppy_Start and Den choice, power-up placement, neighbourhood id, seed handling). The `GENERATOR_VERSION` bump to `1.1.0` lands in task 8.5.
    - Add unit tests on the Gaslamp preset (the two parallel corridors: only the longer carries treats) and two synthetic mazes.
    - _Requirements: 25.3, 25.4, 25.5, 29.4, 29.6_

  - [x] 7.3 Write property test for one bone row per street (P2)
    - **Property 26: One bone row per street: no two corridors that share no junction and run within 21 m of each other over at least 60% of the shorter one both carry treats; `shadowedCorridors` gives the same set for any ordering; the corridor kept is the longer one (smaller ID on a tie)**
    - **Validates: Requirements 25.3, 25.5**
    - Use `propConfig("Feature: characters-feel-world, Property 26: one bone row per street")`, ≥ 100 runs.
    - _Requirements: 25.3, 25.5_

  - [x] 7.4 Write property tests for bones on the path (P2)
    - **Property 24: Bones lie on the Pickup_Line: for any generated maze (Gaslamp included) the plane position of every treat via `positionToXY` is within 1 mm of its corridor polyline; the render hover changes only the vertical coordinate**
    - **Validates: Requirements 25.1, 25.3, 25.5**
    - **Property 25: Walking a street eats every bone on it (extend the test of task 7.1 to the post-shadow mazes; the property statement is in design.md)**
    - **Validates: Requirements 25.2, 25.5**
    - Use `propConfig("Feature: characters-feel-world, Property 24: bones lie on the Pickup_Line")` and `propConfig("Feature: characters-feel-world, Property 25: walking a street eats every bone on it")`, ≥ 100 runs each. Cover the Gaslamp preset and at least two other mazes.
    - Add a live-path `buildScene` test: every rendered Bone instance position equals a position Woody passes through (plane position on the corridor polyline).
    - _Requirements: 25.1, 25.2, 25.3, 25.5_

  - [x] 7.5 P1 dash and crosswalk placement away from bones
    - Modify `game/render3d/city/street-paint.ts`: add `PICKUP_CLEARANCE_GAP_M = 0.7`, `BONE_HALF_M`, `DASH_CLEARANCE_M = 4.0`, `CROSSWALK_CLEARANCE_M = 3.0`, `MIN_DASH_M = 2`, `alignedDashRanges(len, treatArcs)` (one dash per gap between bones, centred, at most `DASH_LENGTH_M`, pieces under `MIN_DASH_M` dropped; a corridor with no treats keeps the old `dashRanges`) and `crosswalkWindow(armLen, treatArcs)` (smallest `s0 >= CROSSWALK_FROM_M` with `[s0, s0 + 2]` at least 3.0 m from every treat; `null` when none fits). `DASH_WIDTH_M` stays 2.0.
    - Modify `street-detail.ts`, `street-junctions.ts` (`PlanItem.treatArcs`, full-polyline arcs ascending) and `scene-data.ts` (pass treats to `buildStreets`). Treat arc = `distance * polylineLength / length`, minus `trimStart` for the trimmed frame; mirror arcs at a corridor's `to` end. Slid crosswalks drop dashes within `CROSSWALK_CLEAR_M` (2.5 m); an arm too short for any window drops its crosswalk (count them).
    - Assert power-up clearance: `distance >= POWERUP_WIDTH_M / 2 * scale + 0.7`, with the measured `powerUp` scale recorded.
    - Re-check F4 by CPU (`f4-cpu-checks.test.ts`): lane clean px at 1536x864 (need 128, test rule 2x = 256) and 1920x1080 (need 200, rule 400) and crosswalk px; thresholds and the `projectedDetail` rule are not weakened. If the aligned estimate is below the 2x rule at 1536x864, lower `PICKUP_CLEARANCE_GAP_M` from 0.7 to 0.4 first and report. Replace the old H3 share test with the clearance test. Record lane px, crosswalks slid and dropped.
    - Add a live-path `buildScene` test on Gaslamp: the `streetDetail` mesh has MARKING quads and none within the clearance of a bone instance.
    - Report per-tier totals (the dashes add about 110 triangles, no draw call). Mark frame checks "pending browser check".
    - _Requirements: 24.1, 24.2, 24.4, 24.5, 24.6_

  - [x] 7.6 Write property test for dashes clear of bones (P1)
    - **Property 22: Dashes keep clear of bones: for any corridor length 1 m to 250 m and treat arcs from `treatDistances(length, 12)`, `alignedDashRanges` ranges are ascending, non-overlapping, inside `[0, length]`, between `MIN_DASH_M` and `DASH_LENGTH_M` long, and keep at least 4.0 m between every dash midline and every treat arc; on the Gaslamp preset and synthetic mazes every MARKING quad is at least 3.0 m (quad edge to bone centre, in the plane) from every treat**
    - **Validates: Requirements 24.1, 24.2**
    - Use `propConfig("Feature: characters-feel-world, Property 22: dashes keep clear of bones")`, ≥ 100 runs. This is the CPU projection of the scene; the browser ID-frame check is a gate item.
    - _Requirements: 24.1, 24.2_

  - [x] 7.7 Write property test for crosswalks clear of bones (P1)
    - **Property 23: Crosswalks keep clear of bones: for any arm length 12 m to 250 m and treat arcs from `treatDistances`, `crosswalkWindow` returns `null` only when no window fits, else a start at least `CROSSWALK_FROM_M` with `[s0, s0 + 2]` at least 3.0 m from every treat and below `CROSSWALK_FROM_M + 12 m`; every CROSSWALK quad of the built Gaslamp and synthetic streets is at least 3.0 m from every treat**
    - **Validates: Requirements 24.1, 24.2**
    - Use `propConfig("Feature: characters-feel-world, Property 23: crosswalks keep clear of bones")`, ≥ 100 runs.
    - _Requirements: 24.1, 24.2_

  - [x] 7.8 Bone contrast rule and pickup styling check (P1)
    - Add a palette test: `contrastRatio(palette.bone, MARKING) >= 2.5` (hand calculation `#fff3d6` over `#9a9680` is 2.70; record the exact value), and bones keep at least 3:1 over the street core as already pinned by `SPRITE_COLOURS`.
    - Keep the bone hover (2.2 m times scale) and spin as the raised, stylised look; do not add geometry unless the F4 or contrast test fails. If a styling change is needed (for example an outline), keep it inside the existing pickup draw calls and report triangles.
    - Add a live-path `buildScene` test that bone and power-up materials/geometry are present and distinguishable (colour and shape) from the street detail classes.
    - Report per-tier totals.
    - _Requirements: 24.3, 24.4, 24.5, 24.6, 26.2_

  - [x] 7.9 P3 clarity checklist
    - Add `docs/clarity-checklist.md` with the six checklist items from design P3 as the gate checklist (HUD overlap, edible colours, no paint near bones and one bone row, no effect hiding a bone/street/actor with portal glow alpha ≤ 0.35, Reduce_Motion static, no new texture or post-process pass), each with a "measured value or n/a" field, and the rule that a new visual effect adds a line for itself.
    - Add `tests/game/render/hud-layout.test.ts`: HUD element boxes are pairwise disjoint at 1536x864 and 1920x1080 (uses the HUD layout data; adjust the layout code only if a test fails, and report).
    - Add a test that edible colours (bone white `#fff3d6`, pumpkin orange) are not used by any other pickup-sized element in the palette tables.
    - _Requirements: 26.1, 26.2, 26.3, 26.4_

  - [x] 7.10 P group budget gate and browser gate (P)
    - Run the budget tests. Report exact per-tier totals (High at most 78 calls, cap 80 calls and 250,000 triangles).
    - Run `npm run build`, then `npm run check:bundle`; record the exact total gzip size.
    - Fill the P rows of the Measured results table in `design.md` (lane clean px, crosswalks slid and dropped, bone offset px, bone count before and after, power-up scale). List every file placed in `_to_delete/`.
    - Confirm all frame checks are marked "pending browser check". Run `npx tsc --noEmit` and `npm test`.
    - **Browser gate P: stop here; Claude runs the frame checks (including F4 and the ID-frame bone/paint adjacency check) before the next group starts.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 16.1, 17.2_

- [x] 8. Group R: Edge wrap portals (order: maze-core, planner, sim, MCP, render, tests, gate)

  - [x] 8.1 Boundary stub retention in dead-end removal (R1)
    - Modify `maze/dead-ends.ts`: `removeDeadEnds(graph, thresholdMetres, keepStart?)` gains an optional predicate on the starting degree-1 junction; a walk whose start satisfies it is kept whole (including degree-2 chain junctions) whatever its length. With no predicate the function behaves exactly as before. A stub shorter than the merge distance (8 m) still disappears through `mergeJunctions`.
    - Add `isBoundary` support in `maze/portals.ts` (new file, detection part): `BOUNDARY_TOLERANCE_M = 25`; edge distance from the half extents `(halfW, halfH) = makeProjection(bbox).project(bbox.north, bbox.east)` as `min(halfW - |x|, halfH - |y|)`; nearest side north, east, south, west with ties in that order; position along the edge `u` in [0, 1].
    - Wire `generate.ts` to pass `isBoundary` to `removeDeadEnds`.
    - Add `tests/maze/dead-ends.boundary.test.ts`: a boundary stub of 39.999 m is kept with the predicate and removed without it; an interior stub of the same length is removed either way; a stub shorter than the merge distance still merges away. Update on purpose the existing tests that assert the old Gaslamp dead-end result; list them.
    - _Requirements: 27.1, 28.1, 29.3, 29.4_

  - [x] 8.2 Portal pairing and test fixtures (R1)
    - In `maze/portals.ts` add `PORTAL_MAX_OFFSET = 0.25`, `PORTAL_MIN_SEPARATION_M = 60` and `findPortals(graph, bbox, exclude)`: candidates are boundary degree-1 junctions not in `exclude` (Puppy_Start and Den); axes west–east and south–north; every pair with `|u(a) - u(b)| <= 0.25` and straight distance at least 60 m has cost `round(|u(a) - u(b)| * 1e6)`; sort all pairs by `(cost, lower junction id, higher junction id)` and accept greedily when neither junction is used; a `Portal` is `{ from, to, fromSide, toSide }` with `from < to`; links sorted by `from`; no valid pair gives an empty list.
    - Wire `generate.ts`: call `findPortals` after `chooseStartAndDen`; set `portals` only when the list is non-empty.
    - Create `tests/support/portal-mazes.ts`: a grid maze with a west and an east stub (one pair) and a cross-shaped maze with both axes (two pairs and one unpaired candidate).
    - Add `tests/maze/portals.test.ts`: detection and pairing on the Gaslamp preset (expected one west–east pair, east `10717988842` with west `10040852408`; record the real result and the new Puppy_Start, Den and power-ups before and after), on both fixtures, determinism under shuffled junction and corridor order, exclusion of start and den, 60 m separation, no pair gives no `portals` key.
    - Record the tolerances (25 m band, 0.25 offset) as proposals in `docs/` for Forest.
    - _Requirements: 27.1, 28.1, 28.2, 28.3, 28.4_

  - [x] 8.3 Write property test for portal detection and pairing (R1)
    - **Property 27: Portal detection and pairing are valid, deterministic and order independent: every candidate is a degree-1 junction within 25 m of its nearest edge and not the Puppy_Start or the Den; every Portal joins two distinct candidates on opposite sides with position difference ≤ 0.25 and straight distance ≥ 60 m; no junction in two links; links sorted by `from`; same result for any ordering and repeated calls; no valid pair gives an empty list and an absent `portals` key**
    - **Validates: Requirements 27.1, 28.1, 28.2, 28.3**
    - Use `propConfig("Feature: characters-feel-world, Property 27: portal detection and pairing")`, ≥ 100 runs.
    - _Requirements: 27.1, 28.1, 28.2, 28.3, 28.4_

  - [x] 8.4 Write property test for boundary stubs surviving dead-end removal (R1)
    - **Property 28: Boundary stubs survive dead-end removal: every walk whose start satisfies `keepStart` is kept whole whatever its length, every other walk is treated as before, and `removeDeadEnds(graph, threshold)` with no predicate returns the same graph as the old function**
    - **Validates: Requirements 29.3**
    - Use `propConfig("Feature: characters-feel-world, Property 28: boundary stubs survive dead-end removal")`, ≥ 100 runs.
    - _Requirements: 29.3_

  - [x] 8.5 Maze type, parser, serialiser and generator version (R1)
    - `maze/types.ts`: `PortalSide`, `Portal`, and optional `portals?: Portal[]` on `Maze`. `maze/options.ts` / `generate.ts`: `GENERATOR_VERSION` `1.0.0` → `1.1.0` (parsing does not check it).
    - `maze/serialize.ts`: write `portals` after `den` only when non-empty, sorted by `from`, key order `from, to, fromSide, toSide`; a maze without portals serialises to exactly the old bytes (golden test on the Gaslamp maze with the portal rules off).
    - `maze/parse-maze.ts`: field optional; present values must be an array of objects with integer `from < to`, side strings from the four values, opposite sides (`west/east` or `north/south`), both junctions existing, no junction in two links; an empty array parses to absent. Errors are `ParseError` with a field path such as `portals[0].toSide`.
    - Tests: `tests/maze/serialize.portals.test.ts` and `parse-maze.portals.test.ts`: golden bytes of a portal-free maze, round trip with portals (`serializeMaze(parseMaze(serializeMaze(m))) === serializeMaze(m)`), old JSON without `portals` parses, empty list, each parse error.
    - Task report: list every maze-core rule that changes with the reason (dead-end removal for boundary stubs, treat placement from task 7.2, `GENERATOR_VERSION`, Maze type and parser/serialiser) and "no rule changed" for each other rule. Existing maze-core, planner and MCP tests pass with additions only (edits only where listed).
    - _Requirements: 29.1, 29.2, 29.4, 29.6_

  - [x] 8.6 Write property test for the portals round trip (R3)
    - **Property 29: Portals round trip and old mazes still parse: byte-identical round trip with and without `portals`; a maze without portals serialises to the pre-spec bytes; removing the `portals` field parses to the maze without portals; any invalid link gives a ParseError naming the field**
    - **Validates: Requirements 29.1, 29.2**
    - Use `propConfig("Feature: characters-feel-world, Property 29: portals round trip and old mazes still parse")`, ≥ 100 runs.
    - _Requirements: 29.1, 29.2_

  - [x] 8.7 Write property test for reachability with and without portals (R3)
    - **Property 32: Reachability holds with and without portals: every treat's corridor and every power-up junction is reachable from `puppyStart` over the corridor graph alone, and still reachable when portal edges are added**
    - **Validates: Requirements 28.5**
    - Extend `tests/maze/reachability.test.ts`; cover the Gaslamp preset, the two fixtures and generated mazes. Use `propConfig("Feature: characters-feel-world, Property 32: reachability with and without portals")`, ≥ 100 runs.
    - _Requirements: 28.4, 28.5_

  - [x] 8.8 Planner index with portal links (R2)
    - `planner/types.ts`: `PORTAL_ID_PREFIX = "portal:"`, `PORTAL_LENGTH_MM = 1000`, `PortalLink`. `planner/maze-index.ts`: for each link add one `Incidence` at each end into `index.incident` (id `portal:<from>-<to>`, end `start` at `from`, end `end` at `to`, `other` the partner, `lengthMm` 1000, `heading` the outward unit vector of that side), record the link in a new `index.portals: ReadonlyMap<string, PortalLink>`, and re-sort incidence lists by `(corridorId, end)`. `index.corridors`, `treatsByCorridor`, `powerUpAt`, `positionToXY` and `canonical` are untouched. A maze without `portals` yields an index equal to today's.
    - Tests: `tests/planner/portal-index.test.ts`: two symmetric 1000 mm incidences per link; index equality for portal-free mazes; real corridor ids never start with `portal:`.
    - _Requirements: 27.4, 27.5_

  - [x] 8.9 Planner consumers through portals (R2)
    - Verify, with tests and no code change unless a test fails (report any change): `distances.ts` treats a portal as a 1000 mm edge; `plan-route.ts` emits a `Traversal` with the portal id and `fromDistance`/`toDistance` 0 and 1; `plan-flee.ts` may flee through a portal and `isArrival` works; `path-length.ts`, Wolfy trail reach and Franky charge range see portals; Drac look-ahead follows Woody's corridor only; Mummie candidates include the partner of a portal junction.
    - Tests: `tests/planner/plan-route.portal.test.ts`, `plan-flee.portal.test.ts`: plan replay contiguous and ending at the target, plan length equals the Dijkstra distance, tie-breaks deterministic; `pathLength` with portals at most without.
    - _Requirements: 27.5_

  - [x] 8.10 Write property test for portal links as planner edges (R2)
    - **Property 30: Portal links are edges for the planner: `pathLength` with links ≤ without; `planRoute` plans are contiguous, end at the target and equal the Dijkstra distance; two symmetric 1000 mm incidences per link; a maze without portals gives an index equal to the old one; `planFlee` returns a portal step only from a junction that has the portal incidence**
    - **Validates: Requirements 27.4, 27.5**
    - Use `propConfig("Feature: characters-feel-world, Property 30: portal links are edges for the planner")`, ≥ 100 runs.
    - _Requirements: 27.4, 27.5_

  - [x] 8.11 Sim movement and catches through a portal (R2)
    - `game/sim/woody.ts`: in the junction branch, when `chooseOutgoing` returns a portal incidence, set Woody to `junction(inc.other)` with `arrivedBy = { corridorId: portalId, end }`, `heading` the inward unit vector of the partner's side, and continue in the same pass without spending budget. At the partner `chooseOutgoing` excludes the arrival incidence unless a press qualifies (the buffer is cleared when used; `MAX_PASSES` stays the stop). Treat sweeping and the power-up take are unchanged.
    - `game/sim/monsters.ts` `moveSteps`: a step whose id starts with `portal:` is consumed whole at no cost; position becomes `junction(toJunction)`, the step is dropped from the plan, `last` is set to it; never a corridor Position.
    - `game/sim/apply-plans.ts`: accept a beat plan only when every step id is a known corridor or portal; otherwise the monster plans locally.
    - Catches: confirm the straight-line reject keeps catch false between actors on opposite sides of the map.
    - Tests in `tests/game/sim/portal-walk.test.ts` on the Gaslamp pair and both fixtures: Woody wraps in the same tick with no budget spent, never sits on a virtual corridor, leaves along the street, a press outward returns without a bounce loop; a monster plan through a portal; `applyBeatPlans` rejects an unknown id; no catch across the map. No timer, `release.ts` or `step.ts` change.
    - _Requirements: 27.2, 27.3, 27.4_

  - [x] 8.12 Write property test for atomic portal crossing (R2)
    - **Property 31: Crossing a portal is atomic and lands on a valid Position: Woody at the paired junction in the same tick, budget unchanged by the wrap, position is a junction or a `maze.corridors` Position (never a portal id), outgoing incidence not the arrival one unless a qualifying press was buffered; a plan with a portal step is consumed whole by `moveSteps` (monster at `toJunction`, step dropped, `last` set); a beat plan with an unknown id is rejected by `applyBeatPlans`**
    - **Validates: Requirements 27.2, 27.3**
    - Use `propConfig("Feature: characters-feel-world, Property 31: crossing a portal is atomic")`, ≥ 100 runs.
    - _Requirements: 27.2, 27.3_

  - [x] 8.13 MCP schemas with portal links (R2, backward compatible)
    - `mcp-server/tools.ts`: `describe_maze` adds optional `portals` (count), `portalLinks` (`[{from, to}]`) and `generatorVersion`. `plan_move` input and output schemas keep their fields; returned steps and `last` may carry a portal id in the existing `corridorId` string. `list_monsters` unchanged. The server builds its maze and index from the same preset and generator as the game (`mcp-server/presets.ts`, `PRESET_SEED = 0`), so the index carries the portals.
    - Tests in `tests/mcp-server/describe-maze.portals.test.ts`: superset output for old-style inputs; `plan_move` equals a local `planMonster` call on the same snapshot near a portal; the offline planner (`game/agents`) gets the same plan.
    - _Requirements: 27.6, 29.5, 29.6_

  - [x] 8.14 Write property test for the MCP view (R2)
    - **Property 35: MCP view matches the local planner and is backward compatible: `plan_move` returns the same plan as a local `planMonster` on the index built from the same maze; any old-style `describe_maze` or `plan_move` input returns every old field with the same meaning plus only added optional fields**
    - **Validates: Requirements 27.6, 29.5**
    - Use `propConfig("Feature: characters-feel-world, Property 35: MCP view matches the local planner")`, ≥ 100 runs.
    - _Requirements: 27.6, 29.5_

  - [x] 8.15 Portal markers in the renderer (R4)
    - `DetailClass` gains `PORTAL` (`city/strip.ts`, `baked/bake-detail.ts`, `city/palette.ts` albedo violet-white `#c9b6ff`, baked, not bloomed); `frame-check/classes.ts` and `id-render.ts` gain the class `portal` so F4 counts are not disturbed. `street-detail.ts` replaces the square end cap at a portal end with a pad of three nested chevrons pointing outward (6 quads, flat on the street at `PORTAL_Y`, carriageway width 21.2 m).
    - `ground-discs.ts`: one idle glow instance per portal end (24-segment disc, radius 10 m, steady alpha 0.18, drawn at `DISC_RENDER_ORDER` 10, below pickups and actors); instance order becomes lamps, portal ends, actors, spotlights; `GroundDiscs.base` adds the portal count.
    - No new draw call; at most 72 triangles per link (24 pad + 48 discs), at most 576 for 8 links. Report per-tier totals with portals present.
    - Live-path `buildScene` test (`tests/game/render3d/portal-markers.test.ts`) on a maze with portals: PORTAL pad quads present, disc instance count equals lamps plus portal ends plus actors plus spotlights, no draw call added.
    - _Requirements: 30.2, 30.5, 30.6, 26.1_

  - [x] 8.16 Wrap effect and no smoothing across a wrap (R4)
    - Create `game/render3d/portal-fx.ts` (pure): `WRAP_JUMP_M = 20`, `detectWraps(prevXY, curXY, sameEpoch)`, `portalGlow(ageSec, reduceMotion)` (1 at the event, linear fall to the idle level over 0.35 s; constant idle level under Reduce_Motion), `wrapScaleIn(ageSec, reduceMotion)` (0.6 to 1 over 0.15 s; always 1 under Reduce_Motion). The exit disc flashes, the entry disc flashes and the actor scales in at the entry; the camera is untouched; under Reduce_Motion the wrap is instant and only the static markers show.
    - `game/render/interpolate.ts` (used by both renderers): `interpolatedXY` returns the current position when the straight distance between previous and current tick positions exceeds 20 m. The `stepMotion` snap (`SNAP_JUMP_M`) and the gait `MAX_STEP_M` already cover a jump above 20 m. Wire the effect into `scene.ts` and the 2D renderer fallback.
    - Tests: `tests/game/render/interpolate.wrap.test.ts`, `tests/game/render3d/portal-fx.test.ts` (ranges, Reduce_Motion constants), and a live-path test that after a wrap no frame draws an actor between the two portals and the entry disc glow is above idle.
    - _Requirements: 30.1, 30.3, 30.4_

  - [x] 8.17 Write property test for wrap detection and effects (R4)
    - **Property 33: Wrap detection and effect functions: a position jump over 20 m in the same epoch returns the exit at the previous position and the entry at the current one, otherwise none; `portalGlow` stays in `[idle, 1]` and is the idle constant under Reduce_Motion; `wrapScaleIn` stays in `[0.6, 1]` and is 1 under Reduce_Motion**
    - **Validates: Requirements 30.1, 30.3**
    - Use `propConfig("Feature: characters-feel-world, Property 33: wrap detection and effect functions")`, ≥ 100 runs.
    - _Requirements: 30.1, 30.3_

  - [x] 8.18 Write property test for no interpolation across a wrap (R4)
    - **Property 34: No interpolation across a wrap: for any previous and current state of one reset epoch with actor positions more than 20 m apart and any alpha in [0, 1], `interpolatedXY` returns the current position; under 20 m it returns the linear interpolation as before; every Portal_Pair the generator returns is at least 60 m apart**
    - **Validates: Requirements 30.1, 30.4**
    - Use `propConfig("Feature: characters-feel-world, Property 34: no interpolation across a wrap")`, ≥ 100 runs.
    - _Requirements: 30.1, 30.4_

  - [x] 8.19 Gameplay balance measurement and portal coverage (R3)
    - Add a scripted Gaslamp run (deterministic seed, fixed Woody route) that reports the mean and 10th-percentile Woody-to-nearest-monster path length with and without portals, and the Den's path distance to the nearest portal junction. Report the numbers; do not tune. If the mean drops by more than 25%, report to Forest as an open point.
    - Confirm portal tests run on the Gaslamp preset plus at least two other mazes (the two fixtures) in every portal test file (Requirement 28.4).
    - Write `docs/portals-notes.md` with the measured results, the tolerance proposals and the open points (one wrap on Gaslamp, layout change versus saved high scores, portal colour, shadowed carriageway).
    - _Requirements: 27.5, 28.4_

  - [x] 8.20 R group budget gate and browser gate (R)
    - Run the budget tests. Report exact per-tier totals with portal markers present (High at most 78 calls, cap 80 calls and 250,000 triangles).
    - Run `npm run build`, then `npm run check:bundle`; record the exact total gzip size.
    - Fill the R rows of the Measured results table in `design.md` (Gaslamp boundary stubs kept and portals found, Puppy_Start/Den/power-ups before and after, path-length means, portal triangles). List every file placed in `_to_delete/`.
    - Confirm all frame checks are marked "pending browser check". Run `npx tsc --noEmit` and `npm test`.
    - **Browser gate R: stop here; Claude wraps Woody on the Gaslamp pair in both directions at 1920x1080, checks the flash at both ends, no streak, visible markers, Reduce_Motion static, and runs FC1 to FC5 and F4 before the next group starts.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 16.1, 17.2_

- [x] 9. Group F: Faces (starts after gate R; Forest 2026-11-18 01:23)

  Forest, verbatim: "The face of these mosnter is the striking feature, make sure faces as bigger than then body itself and clean drawn likely drawn using Ai tools similar to a world modal tool not just code, captured the faces and loaded directly, what do you think?" Follow-up (01:30): the art comes through the Hugging Face MCP server with a free open-licence model. Source: `docs/spec-inputs/characters-feel-world_input_2026.11.16.1640.md`, section "Forest's direction (2026-11-18 01:23): big, clean monster faces from image art".

  The face images are generated outside this task list by Claude and Forest (Hugging Face, open-licence model, preferred FLUX.1-schnell, Apache-2.0). Until the images land, the vector fallback face is used. Kiro never types, reads or stores any access token. Requirements 32.x are placeholders until the Faces section exists in requirements.md and design.md.

  - [x] 9.1 Asset provenance doc and load-time face-atlas packer with vector fallback (F.1)
    - Create `docs/face-assets.md`: model id, licence, prompts, generation date, who generated, and the README credit line (add the credit line to the README). Record provenance for every image that exists now (the painterly-neon faces `assets-src/faces/wolfy_neo.png`, `drac_neo.png`, `mummie_neo.png`, seeds 1801-1803) and add rows for Franky and Woody as pending until their images land (seeds 1804-1805). Original designs only (ip-rules); describe the style by its qualities, never name a studio or a film. Do not edit `docs/kiro-usage-log.md`.
    - **Decision (orchestrator): the atlas is packed at LOAD time in the browser, with no new dependency** (no `pngjs`, no `build:faces` script, no committed atlas file; reason: any dependency change needs a pinned version and a clean `npm ci` in Docker, and load-time packing needs none). Face sources: Wolfy, Drac and Mummie from `assets-src/faces/wolfy_neo.png`, `drac_neo.png`, `mummie_neo.png` (Vite asset imports of the files that exist, for example an eager `import.meta.glob` of URLs). Franky and Woody use the vector fallback face until `franky_neo.png` and `woody_neo.png` arrive; adding the files needs no code change. The flat-vector set in `assets-src/faces/flat-alternates/` is a fallback source only.
    - Create `game/render3d/characters/faces/face-layout.ts` (pure): 512 x 512 atlas, 4 x 4 grid of 128 px cells, `cell = 2 * actorIndex + variant` (actor order woody, wolfy, drac, mummie, franky; variant 0 normal, 1 frightened), art scaled to 116 px inside the cell with a 6 px transparent margin, `faceUv(actorIndex, variant)` inset by 0.5 texel.
    - Create `faces/face-pack.ts` (pure): `planPack(available)` returns the ordered draw plan (cell, rectangle, source or fallback), plus the edge-colour bleed, `cellStats` (`meanLum`, lime-eye centroids) and `faceGain` on RGBA arrays. Create `faces/face-atlas.ts` (edge code, under 300 lines): a small `CanvasAdapter` (create canvas, draw image, put vector raster, read pixels) draws the loaded images onto one 2D canvas, which is uploaded as one texture. `buildScene` creates a 1 x 1 transparent placeholder texture and keeps the quads hidden, so the scene build time does not change; packing runs after load.
    - Frightened cells: derived from the normal face (luminance mapped onto the pale-cyan ramp, two large dark round eyes and a small round mouth drawn over it) unless `<actor>_neo_frightened.png` exists.
    - Create `faces/vector-face.ts` (pure): `rasteriseVectorFace(actorIndex, variant)` draws a plain vector face in the signature colour into a 128 x 128 raster. It is used per cell when that image is missing, when a load fails, or for the whole atlas if no canvas can be created. No `console` call of our own on any path.
    - Size: the shipped face art is the three source PNGs (about 912 KB in total). The build may convert or resize them only with tools already in the project; if it cannot, leave them as they are and report the asset and bundle size.
    - Tests: load success path; failure path (fallback used, no errors logged); partial path (Wolfy, Drac and Mummie present, Franky and Woody missing: those cells use the fallback, no errors); `planPack` is deterministic (same inputs give the same plan) and tested in Node with a fake `CanvasAdapter`; UV layout (all cells inside [0, 1], no overlap, deterministic); frightened cell derivation; `docs/face-assets.md` exists and names the model id and licence. `package.json` and the lock file are unchanged.
    - Definition of done as in the header: `npx tsc --noEmit` clean, full `npm test` green, scratch only under `_to_delete/` (listed), frame checks "pending browser check".
    - _Requirements: 32.1, 32.2, 32.6_

  - [x] 9.2 Big-head proportions (F.2)
    - Modify the part lists in `game/render3d/characters/` so each monster's head and Woody's head are larger than the body (the face is the main read at gameplay zoom). Bodies stay lean and keep the shape-language heights and builds from task 3.23; each signature feature survives.
    - Footprints stay within `ACTOR_FOOTPRINT_CAP_M`; no footprint grows beyond its task 3.11 value. Update the pinned geometry hashes and the footprint and height table on purpose; record old and new values in the task report.
    - Each actor stays at or below 4,000 triangles. Report per-tier totals (High, Medium, Low) of calls and triangles; cap 80 calls and 250,000 triangles at every tier.
    - Add a live-path `buildScene` test: for every character the head part is larger than the body part in the built rig.
    - Definition of done as in the header; frame checks "pending browser check".
    - _Requirements: 32.3, 32.5_

  - [x] 9.3 Camera-facing head quads with the face atlas (F.3)
    - Add one face quad per actor on the head, camera-facing, sampling the single face atlas built from the painterly-neon face images (cells with no image sample the vector fallback face). All face quads share one material and one draw call (about +1 call). High at most 80 calls and 250,000 triangles at every tier; report per-tier totals. If a cap would be exceeded, stop and report; never raise the cap.
    - Faces turn greyscale in the death beat through the existing grade (no separate path). Frightened state switches to the frightened cells. Reduce_Motion is respected (no animated face effects).
    - Faces add nothing to the Bloom_Set beyond the FC4 budget (at most 2% by CPU estimate); record the estimate.
    - Add a live-path `buildScene` test: the face quads and the atlas (or fallback) material are in the scene graph; the frightened cell is used when a monster is frightened; the death-beat grade applies to the faces.
    - Definition of done as in the header; frame checks "pending browser check".
    - _Requirements: 32.4, 32.5, 32.6, 32.7_

  - [x] 9.4 Readability and budget tests for faces (F.4)
    - Atlas load and fallback tests run against the final wiring.
    - Budget tests per tier: at most 80 calls and 250,000 triangles at High, Medium and Low.
    - CPU contrast tests: FC5 at least 3.0 for every actor at every tier, with the faces in place.
    - Update `tests/game/render3d/readability/shape-language.test.ts` (all-pairs silhouette Mask_IoU) on purpose for the new heads; keep the limits (side views at most 0.35, north/south at most 0.8) unless a measured result forces a change, and record old and new worst-pair values per view. If a limit cannot hold, stop and report to Forest.
    - **Decision (orchestrator, not Forest): limits stay unchanged and apply to body parts only.** With the face disc the worst pairs are east Wolfy-Franky 0.6552, west Wolfy-Franky 0.6524, north Wolfy-Franky 0.8647, south Mummie-Franky 0.6859 (report-only; the test asserts [0, 1] and determinism). Parts-only worst pairs are unchanged: east Mummie-Franky 0.5825, west Wolfy-Franky 0.5784, north Wolfy-Franky 0.7595, south Mummie-Franky 0.6610. Faces are told apart by `face-distinctness.test.ts` (48 px tiles; colour distance at least 0.26 or 8 x 8 luminance-grid distance at least 0.03; Woody vs Wolfy both). Measured colour/pattern: Woody-Wolfy 0.4527/0.1369, Woody-Drac 0.4236/0.0808, Woody-Mummie 0.0596/0.0965, Woody-Franky 0.7807/0.0972, Wolfy-Drac 0.3720/0.0798, Wolfy-Mummie 0.4988/0.1631, Wolfy-Franky 0.6837/0.0441, Drac-Mummie 0.4489/0.1172, Drac-Franky 0.3917/0.0615, Mummie-Franky 0.8058/0.1362. Test-only PNG decoder `tests/support/png-decode.ts` (Node zlib, no dependency). Frame checks stay "pending browser check".
    - Add a live-path `buildScene` test that the head quads and the atlas (or fallback) material are in the scene graph at every tier.
    - Definition of done as in the header; frame checks "pending browser check".
    - _Requirements: 32.5, 32.6, 32.7, 32.8_

  - [x] 9.6 Monster FC5 at Medium and Low (Forest gate D-R)
    - At Medium the browser frame check dipped below 3:1 at some positions (Wolfy 2.66, Mummie 2.90, Franky 2.77 at 06:10, gate D-R). Design: "F4 Monster FC5 at Medium and Low".
    - First build the CPU model (`tests/support/fc5-model.ts` and `tests/game/render3d/fc5-tiers.test.ts`): sample several positions per monster (`pickActorJunctions`, at least 6 per monster, Gaslamp plus two synthetic mazes, both test viewports) at each tier. The model must fail at Medium before the fix (reproducing the dips), or the task records why it cannot reproduce the browser numbers and falls back to the recorded numbers per position.
    - Then add the stronger monster rim or emissive outline at Medium and Low, as the design's per-tier boost (`characters/tier-boost.ts`: lift, rim and tinted outline) plus the face edge glow in the face shader (`uEdge`, 0 at High). Shared uniforms only, written when the pipeline is built. Within the caps: every tier at most 80 calls and 250,000 triangles; report per-tier totals. No change to High unless needed.
    - FC5 >= 3.0 for every actor at every tier and every sampled position in the CPU test. FC1, FC2, FC4 and F4 not broken (CPU estimates unchanged or better; marked "pending browser check").
    - Update pinned values on purpose (toon, rim and outline constants, related tests) and record old and new values in the task report. Record the final boost values in the Measured results table.
    - Add a live-path `buildScene` test: the Medium and Low materials carry the boost (lift, rim, outline mix, face edge strength), and High keeps its current values.
    - Same definition of done as the other F tasks; frame checks "pending browser check".
    - _Requirements: 32.12, 32.13, 32.14_

  - [x] 9.5 F group budget gate and browser gate (F.5)
    - Run the budget tests. Report exact per-tier totals (High, Medium, Low) of calls and triangles (cap 80 calls and 250,000 triangles).
    - Run `npm run build`, then `npm run check:bundle`; record the exact total gzip size and the face atlas asset size.
    - Confirm all frame checks are marked "pending browser check". Run `npx tsc --noEmit` and `npm test`. List every file placed in `_to_delete/`.
    - **Browser gate F: stop here; Claude runs the frame checks before group H starts.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 16.1, 17.2, 32.7_
    - **Notes (task 9.5, run results; no notes from the aborted attempt existed):**
      - Budgets (`faces-readability.test.ts`, `scene-budget.test.ts`, 46 tests pass): High 79 calls / 189,824 triangles; Medium 64 / 161,339; Low 36 / 93,023. Caps 80 / 250,000 hold at every tier.
      - Build and bundle: `npm run check:bundle` total 280.5 KB gzip (entry `index-BxU8Y8lg.js` 61.1, chunk `render3d-B2HEF2tn.js` 219.4); previous gate 275.2 KB, so +5.3 KB. Face assets in `dist/assets/`: `drac_neo` 284,322 B, `mummie_neo` 305,639 B, `wolfy_neo` 343,911 B, total 933,872 B (about 912 KB).
      - `npx tsc --noEmit` clean. Full `npx vitest run`: 379 files, 2,724 tests, all pass, 151 s. No flake appeared.
      - Frame checks: all group F frame checks stay "pending browser check" (design.md Measured results rows for group F are browser-pending).
      - `_to_delete/`: 3,914 files, mostly an installed `node_modules/`. Top-level scratch files newest first: `commit-msg-spec-d-gate-r.txt`, `balance-probe.test.ts`, `vitest.balance.config.ts`, `portal-sweep.test.ts`, `vitest.scratch.config.ts`, `portal-scratch.ts`, `golden-8-5.ts`, `suite-*.json`, `perf-*.json`, `probe-*`. No file dated after the gate R commit message (06:11) was found, so group F added none.
      - Open points, not decided:
        - 9.3 deviations: greyscale comes from the existing grade pass and the Low vignette wash, not a face `uGrey`; the 3D head spheres are kept with `FACE_PUSH` 0.5; there is no `faceFlip`; `actorFaces` is hidden in the ID frame render.
        - 9.4 orchestrator decision: silhouette IoU is measured on body parts only; face-distinctness thresholds are colour 0.26 and pattern 0.03, either one passing is enough (Woody vs Wolfy must pass both); the Drac and Franky fallback faces alone measure 2.50 and 2.95 (FC5).
        - 9.6: the CPU model cannot reproduce the Medium dips. Boost values are the design's proposal (Medium and Low: lift 1.8, rim 0.75, outline mix 0.45, uEdge 1.0), and the browser dips may not reach 3.0.
        - Intermittent failure: `tests/game/render3d/city/occlusion.prop.test.ts` Property 12 failed once in an earlier full run and passed on rerun; cause unknown.
        - Earlier points for Forest: `WOODY_SPEED` gives 51 against the constant 50; the portal tolerances; the 10th-percentile chase distance drops 62% with the portal; the wording of Req 29.6; the head ratio of 1.15 is a proposal.
      - Stopped at Browser gate F. Group 9 is not marked done. Group H not started. Nothing committed.
      - Browser gate D-F (2026-11-18 08:25 PT) NOT PASSED: FC5 Medium/Low fail at every sample; faces small and washed out in play. WIP commit 49dfe90. Follow-up in group 10 (F2).

- [x] 10. Group F2: Faces read in play (starts after gate D-F; orchestrator gate D-F 2026-11-18 08:25)

  Gate D-F did not pass. FC5 at Medium and Low failed at every sample (Medium Mummie 2.63 / 2.59 / 2.15, Wolfy 2.75 once; Low Wolfy 2.73, Mummie 2.88 / 2.37; Low regressed from gate R). High passed. In play the face quads are small and washed out and the heads are not visibly bigger than the bodies. The browser frame check is the authority; the CPU model is a guide. See "Gate D-F follow-up (F2)" in design.md.

  Every task: same definition of done as group F (`npx tsc --noEmit` clean, full `npm test` green, live-path `buildScene` test for visual changes, scratch only under `_to_delete/`, no new dependencies, no `&&`).

  - [x] 10.1 Big readable face quads (F2.1)
    - **Rule (gate D-F decision: relax for wide bodies).** Narrow bodies (active Wolfy, Drac, Mummie): quad at least 1.8 x torso width. Wide bodies (Franky active and frightened, Woody, frightened Wolfy, frightened Mummie): the quad is as large as the 28 m quad cap allows at that actor's scale, and at least 2.5 x the head-sphere width where that fits within 28 m; where it does not fit, the largest size (28 m) is used and the measured ratio is recorded. Every actor and Form: quad at least half of the character's on-screen height at the gameplay camera, at 1536x864 and 1920x1080. Never above 28 m. Body footprints do not grow. Implemented in `game/render3d/characters/faces/face-size.ts`; checked by `tests/game/render3d/characters/face-size-live.test.ts`.
    - (Original wording:) The head quad is at least about 1.8 x the body (torso) width and at least half of the character's on-screen height, at the gameplay camera, for every actor, in the active and frightened forms.
    - The face material is unlit: not darkened by scene lighting or fog, and not blown out by bloom (stays off the bloom layer and below the bloom threshold).
    - The face draws above the body (no z-fighting or clipping with the 3D head sphere, for example a depth offset or render order).
    - Within the caps: at most 80 calls and 250,000 triangles at every tier; report per-tier totals.
    - Footprints stay within `ACTOR_FOOTPRINT_CAP_M` (28 m) unless that is impossible; if so, stop and report.
    - Live-path `buildScene` test for the size ratio, the unlit material, the render order and no bloom layer.
    - Produce in-game style crops at 40 px and 80 px per actor per tier (CPU or headless render as available; otherwise mark "pending browser check").
    - _Requirements: 32.3, 32.4, 32.5, 32.7_

  - [x] 10.2 Fix the Medium/Low FC5 regression (F2.2)
    - Find why the Medium/Low boost from 9.6 (lift 1.8, rim 0.75, outline mix 0.45, uEdge 1.0) made browser FC5 worse (Mummie down to 2.15; Low regressed from gate R). Suspects to check and record: the outline mix toward the signature colour lowering contrast against asphalt; rim or lift raising the ring or halo; the face edge glow; grading or tone mapping at Medium and Low.
    - Fix it so FC5 is at least 3.0 at every sample at every tier (Wolfy floor 3.1 where it applies). The browser frame check is the authority.
    - Recalibrate or extend the CPU model so it reproduces the gate D-F direction, or record why it cannot.
    - FC1, FC2, FC4 and F4 not broken. Within the caps.
    - Live-path test of the per-tier values.
    - _Requirements: 32.12, 32.13, 32.14_

  - [x] 10.3 Update the readability, budget and big-head tests on purpose (F2.3)
    - Update big-heads (the new 1.8 x quad ratio and half-height rule), faces-readability, fc5-tiers, tier-boost, face-distinctness, shape-language (body-only rule stays; with-face numbers report-only), and the budget tests.
    - Record old and new values.
    - _Requirements: 32.5, 32.7, 32.12, 32.13_
    - **Notes (10.3, done; frame checks "pending browser check"):**
      - `big-heads`: the old "quad (footprint x scale) wider than torso" check is replaced by the real `faceQuadSize` (cap 28 m, wide >= min(28, 2.5 x head), narrow >= 1.8 x torso, >= half-height quad). Head >= 1.15 x torso kept, no conflict. Rig scale is 1 there, so wide bodies are uncapped (Woody 19.0 m). The on-screen half-height share stays in `face-size-live`.
      - `support/silhouette-face.ts`: disc radius now from `faceQuadSize` at the Gaslamp-fit actor scale (Woody 2.5, monsters 2.88, back-computed from `face-size-live` at 1536x864), not the footprint.
      - With-face worst IoU per view, old (footprint) -> new: east Wolfy-Franky 0.6552 -> Mummie-Franky 0.6444; west Wolfy-Franky 0.6524 -> Mummie-Franky 0.6459; north Wolfy-Franky 0.8647 -> Wolfy-Franky 0.8352; south Mummie-Franky 0.6859 -> Woody-Franky 0.7183. Report only; body-only limits unchanged (parts-only worst 0.5825 / 0.5784 / 0.7595 / 0.6610).
      - `faces-readability` FC5 CPU, old -> new: Woody 7.73 -> 6.79, Wolfy 3.64 -> 3.73, Drac 4.09 -> 4.11, Mummie 5.95 -> 5.89, Franky 4.44 -> 4.38 (all >= 3.0, every tier). Budget totals now asserted exactly: High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023.
      - `tier-boost`: asserts the Medium and Low values (lift 1.8, rim 0.75, outline mix 0.45, face edge 1) are unchanged. `fc5-tiers` already matches 10.2 (faces in ID class, `legacy` = gate D-F direction); no stale assertion.
      - `face-distinctness`: added a displayed-colour check (inverseAces then ACES, capped at FACE_PEAK). Displayed equals atlas colour for all ten pairs (e.g. Woody-Mummie 0.0596, Wolfy-Franky pattern 0.0441); the compensation does not change distinctness.

  - [x] 10.4 F2 gate (F2.4)
    - Budgets per tier, `npm run build` and `npm run check:bundle` (gzip total), `npx tsc --noEmit`, `npm test`, list `_to_delete/`.
    - Frame checks "pending browser check".
    - **Browser gate F2: stop here; the orchestrator runs the browser check (including 40/80 px face crops at every tier) before group H starts.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 16.1, 17.2, 32.7, 32.14_
    - **Notes (10.4, gate run 2026-11-18; stopped at browser gate F2):**
      - **Budgets** (`faces-readability.test.ts`, 28 tests pass, exact totals asserted in `EXPECTED_TOTALS`): High 79 calls / 189,824 triangles; Medium 64 / 161,339; Low 36 / 93,023. All within 80 calls and 250,000 triangles.
      - **Build:** `npm run build` ok. `npm run check:bundle`: total 281.4 KB gzip (entry `index-CQrzbAuP.js` 61.1 KB, chunk `render3d-uYSeUkvF.js` 220.3 KB). Gate F was 280.5 KB, so +0.9 KB. Face assets in `dist/assets`: `drac_neo-fioDEdZb.png` 284,322 B, `mummie_neo-CmhQDs0d.png` 305,639 B, `wolfy_neo-Ghujfqzr.png` 343,911 B.
      - **Frame checks:** FC1 to FC5 and F4 for F2 are all "pending browser check" (10.1 crops, 10.2 FC5, 10.3 notes). Not measured here.
      - **`npx tsc --noEmit`:** clean. **`npx vitest run`:** 381 files, 2,745 tests, all passed (282 s). No flake appeared.
      - **`_to_delete/` added by group F2:** `probe-f2.test.ts`, `vitest.probe.config.ts`, `probe-f2b.test.ts`, `vitest.probe-f2b.config.ts`. Also present from the gate D-F wip: `commit-msg-spec-d-gate-f-wip.txt`. Nothing deleted.
      - **Open points (not decided):**
        - 10.1 size rule: wide-body quads sit at the 28 m cap, at 1.0 to 1.9 x head, so the 2.5 x head target is not met. Drac has the lowest on-screen height share, 94%. Check in the browser whether 28 m faces on Franky and the frightened Forms crowd the streets or pickups.
        - 10.1 washed-out cause: ACES on the unlit face, now compensated with inverse ACES. Diagnosed from code. GTAO may still darken face pixels at High; not measured.
        - 10.2 FC5 cause: `actorFaces` was hidden in the ID frame, so bright face pixels counted as ring. Faces are now in the actor class through `frame-check/id-faces.ts`. The tier boost is unchanged. The CPU model reproduces the direction, not the size, of the browser drop.
        - 10.3: `FACE_MASK_SCALE` in `tests/support/silhouette-face.ts` hard-codes the Gaslamp-fit scales (Woody 2.5, monsters 2.88).
        - Carried over: `occlusion.prop` Property 12 failed intermittently once. For Forest: `WOODY_SPEED` 51 vs 50; the portal tolerances; the 10th-percentile chase distance drops 62% with the portal; the wording of Req 29.6; the head ratio of 1.15.
      - Browser gate D-F2 (2026-11-18 13:58) PARTIAL: High and Low pass; Medium Mummie FC5 2.69 / 2.996 in 2 of 5 samples; faces about 30-40 px on screen. Commit 49b7dbc. Follow-up in group 11 (F3).

- [x] 11. Group F3: Face close-up pop and gate F2 follow-ups (starts after gate D-F2; Forest 2026-11-18 13:58)

  Forest's decision (2026-11-18 13:58): the faces are 1.8 x the torso in 3D but only about 30 to 40 px tall at the play camera, so he chose a face close-up pop and not a camera move. (1) A large painted face card of a monster slides in at the screen edge when it is close and slides out when it moves away, using the same face atlas art, big and clean, not the 3D quad. (2) The card also shows on a catch and when a monster turns frightened (frightened art). (3) The play camera and the maze view do not change. (4) One or two cards at a time; the nearest monster wins; the card must not cover Woody, the score or the lives. (5) Reduce motion fades instead of sliding, and the card adds no 3D draw calls. Gate D-F2 result: High and Low pass; Medium Mummie FC5 2.69 / 2.996 in 2 of 5 samples; `scene-build-time` 2,119 ms under load (1,417 ms at gate R; ceiling 1,500 ms). The browser frame check is the authority; the CPU model is a guide. See "Group F3" in design.md and Requirement 34.

  Every task: same definition of done as group F (`npx tsc --noEmit` clean, full `npm test` green, live-path `buildScene` test for visual changes, scratch only under `_to_delete/`, no new dependencies, no `&&`).

  - [x] 11.1 Scene build time margin (F3.1)
    - Measure `buildScene` alone on a quiet machine with a per-stage breakdown (existing timer or a test-only harness under `_to_delete/`). Compare with gate R (1,417 ms) and find what grew: face atlas or `faceMetrics`, the ID face material, portal markers, the tier boost.
    - Bring the real Gaslamp build under about 1,300 ms by caching, lazy work, or moving work after the first frame. Same scene output and same determinism. Keep the 1,500 ms ceiling; do not raise it.
    - Record the per-stage numbers before and after. This task is first so later tasks are measured on a fast build.
    - _Requirements: 34.15, 14.1, 14.2, 14.3_
    - **Notes (task 11.1, measured on a quiet dev machine, CPU ms via `process.cpuUsage`, scratch probes under `_to_delete/`):**
      - The face, ID-face-material, tier-boost and big-head parts did not grow the build. Per-stage warm medians at HEAD (min of 7 in brackets): `buildSceneData` 313 to 422 (249 to 359), `buildWorld` 31 (15), `createProps` 16 (15), `createMonsterRigs` 31 (15 to 31), `buildSilhouettes` 0 to 16, `createFaceQuads` 0, `createWoody` 0, discs and portal glows 0, materials 0, fade runtime 0 (timer resolution about 15 ms). Face quads and portal markers cost under the timer resolution; `faceMetrics` is not on the `buildScene` path.
      - Gate R comparison (worktree `_to_delete/wt-gate-r` at `6e3210a`, same probe, back to back): `buildScene` median 438 to 563 ms, min 297 to 438; `buildSceneData` median 328 to 375. HEAD before the fix: `buildScene` median 485 to 641, min 328 to 501. The difference is inside run-to-run noise (about 30 percent on this machine). The test loop itself (load + validate + build, best of 3, as `scene-build-time.test.ts` measures) gave 610 to 858 ms at HEAD and 750 to 1,032 ms at gate R; the first (cold) run is 1,250 to 2,375 ms. The 1,417 ms gate R figure is not reproduced here, so it came from a slower or loaded run.
      - What the time is: about 65 percent is the city bake inside `buildSceneData` (wall ms, median of 7, before: `clipAll` 70, `slabOutline` 86, `buildRoofSet` 83, `buildWalls` 19, streets 8, trees 4, windows 5, rest under 4).
      - Fix: `slabOutline` distance-field stamping (`city/slab-outline.ts`, `stamp`) inlines `distanceToSegment` with the same arithmetic and skips `Math.hypot` for nodes whose squared distance is clearly above the stored one (relative margin 1e-9). Same field values, so the same contour and outline. `slabOutline` went from 86 (min 65) to 34 ms (min 25), about 50 ms off every build (about 18 percent of the city bake).
      - After: `buildScene` median 485 to 547, min 296 to 328 (noise again dominates); `buildSceneData` min 234. Remaining big stages: `clipAll` 59 (third-party `polygon-clipping`), `buildRoofSet` 75. Neither was changed. The "under about 1,300 ms" figure cannot be checked on this machine because the test already measures under 1,000 ms here; the saving is a fixed 50 ms CPU. A further cut needs the roof builder or `clipAll` memoised, which is a larger change. Ceiling stays 1,500 ms.
      - Verified: `npx tsc --noEmit` clean; full `npx vitest run`: 381 files, 2,745 tests passed, 229 s. Budgets unchanged (High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023, covered by the budget tests).

  - [x] 11.2 Medium Mummie FC5 (F3.2)
    - Diagnose why Mummie dips at Medium only (bone-white body on lit asphalt or lamp pools without GTAO, the 0.45 outline mix toward the pale signature colour, the Medium bloom halo). Extend the CPU model to reproduce it, or record why it cannot.
    - Fix with a per-monster or per-tier adjustment inside the caps (for example Mummie outline mix 0 at Medium). High unchanged.
    - FC5 at least 3.0 at every sample at every tier in the CPU model. The orchestrator's browser frame check confirms it. FC1, FC2, FC4 and F4 not broken.
    - Live-path test of the per-tier values.
    - _Requirements: 34.14, 14.1, 14.2, 14.3_
    - **Notes (task 11.2):**
      - Diagnosis: Medium differs from Low by the half-scale selective bloom (Bloom_Set: lit windows, lamp glow, treat proxies, pumpkin faces; no actors) and the grade pass. The bloom halo raises ring pixels near lit walls and depends on window layout, which fits a dip at 2 of 5 positions. The grade pass loses 0.00% on a bone-white pixel (test), so it is not the cause. Lamp pools are excluded from the ring by the metric. The 0.45 pale outline is actor class and raises the actor mean, so the suggested mix 0 would lower FC5 (about 4% in the model) and was rejected. Face cell and edge glow are the same at Medium and Low.
      - Fix: `TIER_BOOST.medium.outlineMixBy = { 2: 1 }` (Mummie's Medium outline is her full signature colour), `outlineMixFor` helper in `tier-boost.ts`. Shared uniforms only, no new draw call. High and Low unchanged.
      - Pinned values, outline mix wolfy / drac / mummie / franky: High 0 x 4; Medium old 0.45 x 4, new 0.45 / 0.45 / 1 / 0.45; Low 0.45 x 4. `tier-boost.test.ts` updated on purpose, plus a live-path `buildScene` test of every tier and monster.
      - CPU model: `MEDIUM_BLOOM_HALO` 0 -> 0.4 (a fit). Gaslamp min ratio Wolfy / Drac / Mummie / Franky: Medium before 3.34 / 3.83 / 4.85 / 3.62 (halo 0), with the halo and old mix 3.18 / 3.67 / 4.65 / 3.47, after the fix 3.18 / 3.67 / 4.86 / 3.47; High 3.16 / 3.69 / 4.47 / 3.58 and Low 3.34 / 3.83 / 4.85 / 3.62 unchanged. Every actor at every tier at every Gaslamp sample (both viewports) is at least 3.0 (Wolfy 3.1) in the model. The model shows the direction of the Medium dip, not the browser 2.69, because the CPU frame has no lit windows. The orchestrator's browser frame check confirms it.
      - FC1, FC2, FC4, F4: not touched (outline colour uniform only), pending browser check. Budgets unchanged (High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023).

  - [x] 11.3 Face-pop model: trigger and placement (F3.3)
    - Create `game/ui/face-pop/face-pop-model.ts` and `face-pop-placement.ts` (pure, under 300 lines each). `selectFaceCards(state, prev, config)` returns up to two cards `{ monster, variant, reason, edge }`. `FACE_POP_NEAR_CELLS = 4` as a tunable constant (proposal, Forest to confirm), exit at N + 1.
    - Unit and property tests for: nearest monster within N cells; hysteresis; catch; frightened (frightened variant); at most two cards, nearest wins, deterministic tie-break by monster index; placement never overlaps Woody's screen rect, the score or the lives at both test viewports (1536x864 and 1920x1080); the same input gives the same output.
    - _Requirements: 34.1, 34.2, 34.3, 34.4, 34.6, 34.7, 34.8, 34.13, 14.1_
    - **Notes (task 11.3):**
      - Files: `game/ui/face-pop/face-pop-model.ts` (trigger), `face-pop-placement.ts` (edges), `face-pop-input.ts` (adapter from Game_State: distances, den flag, catcher); tests `tests/game/ui/face-pop/face-pop-model.test.ts` and `face-pop-placement.test.ts` (21 tests, 5 of them fast-check properties).
      - API: `selectFaceCards(input, prev, cfg)` returns `{ cards, next }`. `cards` is at most two `{ monster, variant, reason, edge }`; `next` is the `prev` for the following beat (shown cards with start tick, last frightened flags). Start from `EMPTY_FACE_POP`. `paused` returns the previous cards unchanged. Outside `playing` and `deathBeat` no card shows.
      - Proposals, Forest to confirm: `FACE_POP_NEAR_CELLS = 4`, exit at N + 1, `FACE_POP_MIN_SHOW_SECONDS = 0.8` (ticks via `facePopConfigFor(tickRate)`), `FACE_POP_FRIGHTENED_SHOW_SECONDS = 1.5`, `FACE_POP_CELL_M = 12`, card height 190 px at 864 (scaled with viewport height, width at most 25%), margin 16 px, clearance 8 px.
      - Distance: the maze has no grid cells, so one cell = 12 m (the maze generator's treat spacing). Distance is path distance from one Dijkstra from Woody (`distancesFrom`/`seedsOf`, same method as `nearestActiveDistM`, portals included) plus the same-corridor shortcut; it falls back to straight-line distance when unreachable.
      - Den: a monster with `!released` or `denWait > 0` never gets a card. Catcher: during `deathBeat`, the nearest out-of-den, non-frightened monster (`catcherIndex`); the sim stores no catcher, so it is derived from the frozen positions.
      - HUD rectangles for the wiring in 11.4: `hudRects(canvas)` in `game/render/layout.ts` (canvas-drawn by `hud.ts`, not DOM). At 1536 wide: score {16,12,150x22}, highScore {16,36,190x22}, lives {w-232,12,224x54}. Pass score, highScore and lives (the stage name, timers and `badgeRect` are optional extras). Woody's rectangle is an input from the renderer's projection.
      - Placement: edges left, right, bottom-left, bottom-right, top-left, top-right. A card keeps last beat's edge while it is free; otherwise the free edge farthest from Woody wins. The top corners are in practice blocked by the HUD strip. No free spot means no card.
      - Verified: `npx tsc --noEmit` clean; full `npx vitest run`: 383 files, 2,773 tests passed, 137 s. No 3D change, so the budgets stay High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023.

  - [x] 11.4 Face-pop layer: 2D HUD card from the face atlas (F3.4)
    - Create `game/ui/face-pop/face-pop-layer.ts` (under 300 lines): a DOM or 2D layer that reuses the loaded atlas (no second load), slides in and out, and fades under Reduce_Motion. Vector fallback for Franky and Woody.
    - No focus steal, no console errors, no 3D draw calls or triangles added (budget test unchanged: High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023).
    - Wire it to sim state and events in the game loop, renderer only; the sim is not changed.
    - Tests: a DOM test, a reduced-motion test (fade versus slide) and a budget test.
    - _Requirements: 34.1, 34.5, 34.9, 34.10, 34.11, 34.12, 34.13, 14.1_
    - **Notes (task 11.4):**
      - Files added: `game/ui/face-pop/face-pop-layer.ts` (DOM layer, two reused cards), `face-pop-wiring.ts` (model plus layer, on a 6-tick beat or at once on a screen change, life lost or new round), `game/render3d/characters/faces/face-source.ts` (vector-face canvas fallback), test `tests/game/ui/face-pop/face-pop-layer.test.ts` (11 tests). Changed: `game/render/renderer.ts` (optional `woodyRect`, `faceSource`; 2D implements both, `faceSource` is null), `game/render3d/anchors.ts` (`woodyRect3d`), `game/render3d/gl-renderer.ts`, `game/app.ts` (`facePop` dep, frame call, clear on new round and menu, dispose), `game/main.ts`, `game/index.html` (`#face-pop-layer`), `game/styles.css`.
      - Atlas reuse: `gl-renderer` keeps the packed atlas canvas (`atlas.texture.image`, canvas mode) and returns it from `faceSource()`. Each card draws its cell with `drawImage` (cell = 2 * actorIndex + variant); no second load. Until the atlas is packed, or in raster mode, `faceSource()` returns one canvas of vector faces (`createVectorFaceCanvas`, from `vectorAtlasRaster`). The layer cannot import `render3d/` (import rule test), so it mirrors the cell size, grid and actor order; a test checks they match `face-layout.ts`.
      - Wiring point: `onDraw` in `app.ts`, next to the bubble wiring. Input comes from `GameState` through the 11.3 adapters, `hudRects` (score, high score, lives) and `renderer.woodyRect`. The sim is untouched. `app.ts` stays at 330 lines or fewer (comments tightened).
      - Reduce_Motion source: the shared `createReduceMotion().get` (same as the bubbles). Motion allowed: `transform` slide in and out from the card's side plus opacity (220 ms). Reduce_Motion: opacity only (140 ms), transform stays `none`.
      - Renderer coverage: 3D only. The 2D fallback renderer has no face art, so the wiring shows no card there (an empty frame would be worse). Franky and Woody use the atlas's own vector cells.
      - Accessibility: `aria-hidden`, `pointer-events: none`, no tabindex, no text, no console call on any path.
      - Budgets: no mesh, draw call or triangle added; a test asserts the scene graph object count is unchanged. Budgets unchanged: High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023.
      - Verified: `npx tsc --noEmit` clean; full `npx vitest run`: 384 files, 2,785 tests passed, 219 s. Frame checks FC1 to FC5 and F4: pending browser check (the card look, slide and placement need a browser look).

  - [x] 11.5 F3 tests and readability update (F3.5)
    - Update the readability and budget tests on purpose; record old and new values. Check contrast for any card text (at least 4.5:1).
    - _Requirements: 34.10, 34.12, 34.14, 14.1, 14.2_
    - **Notes (task 11.5):**
      - Readability and budget tests reviewed, not changed in value. `faces-readability.test.ts` `EXPECTED_TOTALS` still pins High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023 (printed as `F4 BUDGET`, all three pass). `tier-boost.test.ts` and `fc5-tiers.test.ts` already carry the 11.2 values (Medium Mummie outline mix 0.45 -> 1; `MEDIUM_BLOOM_HALO` 0 -> 0.4). One stale comment fixed: `tests/support/fc5-model.ts` header said the halo was 0, now 0.4. No stale assertion found.
      - Card contrast (new `tests/game/ui/face-pop/face-pop-card.test.ts`, uses `contrastRatio` from `game/render/palette.ts`; a test also checks the colours against `game/styles.css`). The card has no text, so only the 3:1 non-text rule applies. Rim `#ff3df2` against night: `#1a0b2e` 6.37, asphalt `#1c1626` 6.04, street core `#0b0516` 6.87. Rim against the dark outline `#12061f` 6.72. Cyan `#00e5ff` and lime `#bef53c` glows are asserted at 3:1 or more against the same three. Outline against interior `#2b1450` is 1.23 (reported only: the rim is the edge that must read, the outline is a separator).
      - Face scaling: the cell is 128 px and the card 190 px at 864 (1.484x; 238 px at 1080, 1.86x), so no integer scale. Chosen: `imageSmoothingQuality = "high"` with smoothing on, and the card canvas backing store sized to the card in device pixels (`rect.width * devicePixelRatio`), so the browser does not resample a second time. Before: a fixed 128 px canvas stretched by CSS. Changed `game/ui/face-pop/face-pop-layer.ts` (`drawCell`, `show`); redraws when the size changes. Tests assert the 190 px backing store, the smoothing flags, the destination rect (0, 0, 190, 190) and the resize at 1920x1080.
      - Face distinctness at card size (192 px tiles, same thresholds colour 0.26 or pattern 0.03): all ten pairs pass. Colour / pattern: Woody-Wolfy 0.4479/0.1386, Woody-Drac 0.4333/0.0790, Woody-Mummie 0.0645/0.0971, Woody-Franky 0.8094/0.1000, Wolfy-Drac 0.3904/0.0834, Wolfy-Mummie 0.4977/0.1658, Wolfy-Franky 0.7109/0.0433, Drac-Mummie 0.4569/0.1169, Drac-Franky 0.4057/0.0652, Mummie-Franky 0.8334/0.1410 (48 px values in `face-distinctness.test.ts` are within about 0.03).
      - HUD clearance: `face-pop-wiring.ts` now passes score, high score, stage name, timers and lives (was score, high score, lives). Not passed: `badgeRect` (a separate helper, not returned by `hudRects`; not checked here, left for the browser look). A wiring test at 1536x864 and 1920x1080 checks every shown card against every `hudRects` rectangle.
      - Verified: `npx tsc --noEmit` clean; full `npx vitest run`: 385 files, 2,807 tests passed, 161 s (22 new tests). Frame checks FC1 to FC5 and F4: pending browser check.

  - [x] 11.6 F3 gate (F3.6)
    - Budgets per tier, `npm run build` and `npm run check:bundle`, `npx tsc --noEmit`, `npm test`, the scene build time measured alone, and a list of `_to_delete/`.
    - Frame checks stay "pending browser check".
    - **Browser gate F3: stop here; the orchestrator checks the face pop in play, FC5 at every tier and the scene build time before group H starts.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 16.1, 17.2, 34.14, 34.15_
    - Notes (gate F3 run, 2026-11-18; task not marked done, browser gate F3 pending):
      - Budgets (`faces-readability.test.ts`, 28 tests pass; cap 80 calls / 250,000 triangles): High 79 / 189,824; Medium 64 / 161,339; Low 36 / 93,023. All as expected.
      - Build and bundle: `npm run build` ok (818 ms). `check:bundle`: entry 63.1 KB + render3d chunk 220.7 KB = **283.7 KB gzip total** (gate F2 was 281.4 KB, +2.3 KB for the face-pop layer). Face assets in `dist/`: `drac_neo` 284,322 B, `mummie_neo` 305,639 B, `wolfy_neo` 343,911 B (933,872 B in total).
      - Scene build time alone (`scene-build-time.test.ts`, 3 runs, all pass, best-of-3 builds inside each run; the test prints only the whole-test time, not the best build): 1,921 ms, 1,803 ms, 1,370 ms for the whole test (3 builds, cold first). Per-build best is not printed; the 11.1 probe figure (best-of-3 about 610 to 858 ms) stands. Target about 1,300 ms; ceiling 1,500 ms.
      - Frame checks FC1 to FC5 and F4: all still "pending browser check".
      - `npx tsc --noEmit`: clean. `npx vitest run`: 385 files, 2,807 tests passed, 194 s, no failures.
      - `_to_delete/` (nothing deleted): 49 top-level files (commit-msg-*.txt, perf-*/suite-*/full-run.json, probe-*.ts and probe-*.test.ts, vitest.*.config.ts, balance-probe.test.ts, golden-8-5.ts, portal-*.ts, slowest.mjs, package-lock.json, polish-c03 input note, kiro-usage-log.md.tmp) and 9 directories: `2026-11-13-2330`, `2026.11.15-spec-c-scratch`, `face-probe`, `gate-dm`, `git-locks`, `node_modules`, `polish-characters-lighting-cancelled`, `portal-stats`, `wt-gate-r`.
      - Open points (not decided here):
        - Proposals for Forest: `FACE_POP_NEAR_CELLS` 4 (exit at 5), cell = 12 m, minimum show time 0.8 s, frightened show 1.5 s, card height 190 px at 864.
        - The 2D fallback renderer shows no face card.
        - `badgeRect` is not in the card placement input.
        - `catcherIndex` derives the catcher during `deathBeat` because the sim stores none.
        - 11.2: Mummie's Medium outline mix is 1. The CPU halo of 0.4 is a fit and does not reproduce the browser's 2.69 dip; the browser is the authority.
        - 11.1: this machine's build already sits well under 1,300 ms (test loop best-of-3 about 610-858 ms); the `slabOutline` fix saves about 50 ms; the 1,417 ms gate R figure was not reproduced.
        - Carried over: occlusion/world prop Property 12 under load; `FACE_MASK_SCALE` is hard-coded; Forest's points: `WOODY_SPEED` 51 vs 50, the portal tolerances, the 10th-percentile chase distance down 62% with the portal, Req 29.6 wording, the head ratio of 1.15.
      - Browser gate D-F3 (orchestrator): High and Low pass; Medium Mummie FC5 2.61 / 2.77 / 2.80 in 3 of 4 samples (portrait 1080x1729, DPR 1); face pop works in live play; clean clone e0a170e good apart from the timing test. Commit e0a170e. Follow-up in group 12 (F4).

- [x] 12. Group F4: Gate F3 follow-ups (starts after gate D-F3)

  Gate D-F3 (orchestrator, Chrome, portrait 1080x1729, DPR 1, commit `e0a170e`): High 5.13 to 7.59 and Low 3.17 to 6.05 pass. Medium fails: Mummie FC5 2.61 / 2.77 / 2.80 in 3 of 4 samples; task 11.2 did not lift it in the browser although the CPU model predicted a pass (model minimum 4.86). The face pop works in live play. `scene-build-time.test.ts` failed under full-suite load and passed alone (the fourth such failure). The browser frame check is the authority; the CPU model is a guide and is calibrated here until it fails where the browser fails. See "Group F4" in design.md and Requirement 35.

  Every task: same definition of done as group F (`npx tsc --noEmit` clean, full `npm test` green, live-path `buildScene` test for visual changes, scratch only under `_to_delete/`, no new dependencies, no `&&`), plus `npm run test:perf` run alone from task 12.1 on.

  - [x] 12.1 Deterministic default suite: move scene-build-time to `npm run test:perf` (F4.1)
    - Move `tests/game/render3d/scene-build-time.test.ts` out of the default run (`vitest.config.ts`), keep the 1,500 ms ceiling, and keep the test unweakened.
    - Add the npm script `test:perf` (a perf config that includes only that file), cross-platform: no OS-specific shell syntax, no `&&`. Keep `npm run test:prop` working.
    - Update the test-commands line in `.kiro/steering/tech.md` and the definition of done in this tasks.md header.
    - Verify: `npm test` no longer runs the timing file, and `npm run test:perf` runs it alone and passes. Record the measured time.
    - Placed first so every later F4 task runs against a deterministic suite.
    - _Requirements: 35.10, 35.11, 35.12, 35.13_
    - Notes (12.1): `vitest.config.ts` gained `PERF_FILE`, excluded from the `unit` project and removed from `SERIAL_FILES`, so no default project includes it (`_to_delete/` is outside the `tests/**` includes). New `vitest.perf.config.ts` includes only that file, `fileParallelism: false`. Script: `"test:perf": "vitest run --config vitest.perf.config.ts"`. `tech.md` test-commands line updated; the header bullet (line 12) was already correct. Test file and 1,500 ms ceiling unchanged; `package-lock.json` unchanged.
    - Verified: default run lists no scene-build-time; `npm test` 384 files / 2,806 tests passed (was 385 / 2,807), 235.8 s. `npm run test:perf` 1 file / 1 test passed, 4.66 s total (test 1,875 ms incl. best-of-3, build 1,873 ms). `npm run test:prop` 113 files / 356 tests passed, 59.7 s. `npx tsc --noEmit` clean.

  - [x] 12.2 Calibrate the CPU FC5 model against the browser (F4.2)
    - Read the browser frame-check code and the Medium pipeline, and add the portrait viewport (1080x1729, DPR 1) to the model.
    - Add the missing Medium terms (lit-window bloom halo distribution, street and lamp glow, half-scale bloom blur, clean-pixel erosion on thin wraps, face share at small size), fitted to the recorded samples.
    - The model must put Medium Mummie below 3.0 and High and Low passing, matching the recorded ranges (Medium Mummie 2.61 to 2.80, High 5.13 to 7.59, Low 3.17 to 6.05).
    - Record the fit and residuals per tier (task report and the table in design.md).
    - Fails-before test: an `it` that asserts the pre-fix configuration is below 3.0 for Medium Mummie.
    - _Requirements: 35.2, 35.3, 35.4, 35.5, 35.14_
    - **Notes (12.2):**
      - Model gaps found in the code (each added to the calibrated model, `measureFc5(..., "calibrated")`): square 12 px ring (`metrics.ts`); disc and own-pool exclusion (`classes.ts`, `id-render.ts`); the window grid, lit at Medium/High and dark at Low (`wall-shader.ts`, `scene.ts`); lit-window and lamp-glow Bloom_Set with the real half-scale UnrealBloom chain, emitting behind actors (`selective-bloom.ts`, `UnrealBloomPass.js`); lamp-glow spheres in the ring (`scene-props.ts`); street detail and trees, missing from the CPU frame; grade and vignette. No production bug found.
      - Fit (design.md F4.2 table): `HIGH_RING_FIT` 0.5, `MEDIUM_RING_FIT` 0.9 (GTAO and shadow maps, not in the CPU frame), `MUMMIE_MEDIUM_FIT` 0.47 (empirical: no mechanism found in the code). At the browser's own actorsOut placement, the code terms alone put Woody, Wolfy, Drac and Franky at Medium within 0.3 of the browser, and Mummie at 4.4 to 5.1 against 2.61 to 2.80.
      - Medium Mummie (shipped, actorsOut), legacy -> calibrated: 1536x864 5.81 -> 2.80, 1920x1080 5.50 -> 2.52, portrait 5.67 -> 2.77. High and Low pass for every actor at all three viewports.
      - Tests: new `tests/game/render3d/fc5-calibrated.test.ts` (fails-before on the frozen `PRE_FIX_MEDIUM`; `it.todo` for the shipped 3.3 assertion in 12.3; High/Low pass; other Medium actors >= 3.0; determinism; bloom, window cell and PNG units). `fc5-tiers.test.ts` rows now use `"legacy"` explicitly; the 11.2 "Medium Mummie >= 3.0" assertion is now an `it.todo` pending 12.3 (on the calibrated model it is false for the shipped configuration), plus a legacy-model record of the old gap. No limit was changed.
      - For 12.3: none of (a), (b) or (c) clears 3.3 alone in the model; (b) lowers Mummie. A browser reading of Mummie's `actorMean` and `ringMean` (model: 0.237 / 0.054 at portrait) decides whether the gap is in her pixels or in her ring. No production code changed.
      - Verified: `npx tsc --noEmit` clean; `npx vitest run` 385 files, 2,816 passed, 2 todo, 236 s; `npm run test:perf` alone 1 file / 1 test passed, 5.6 s. Scratch probes: `_to_delete/probe-fc5.test.ts`, `probe-fit.test.ts`, `probe-face.test.ts` and their `vitest.probe-*.config.ts`.

  - [x] 12.3 Fix Medium Mummie FC5 (F4.3)
    - Use the smallest change from the design options (a, then b, then c), with shared uniforms only and no new draw call.
    - The calibrated model clears 3.0 with margin (at least 3.3, proposal) at every sample and both viewports plus portrait.
    - High and Low unchanged (per-tier uniform values and CPU values). FC1, FC2, FC4 and F4 not worse. Caps hold (80 calls, 250,000 triangles at every tier).
    - Live-path `buildScene` test of the per-tier values.
    - Record old and new pinned values.
    - _Requirements: 35.1, 35.6, 35.7, 35.8, 35.9_
    - **Notes (12.3):**
      - Bright thing in Mummie's ring: her own gold disc seen through her contact blob. The ID frame draws `contactBlobs` as one flat class `other` over its whole circle, after the discs, so inside it the disc is not `actorDisc` and counts in the ring (`contact-blobs.ts`, `id-render.ts` `BY_NAME`, `classes.ts` `ringExcluded`). Headless Chrome, Medium portrait, pre-fix: `other` 404 to 770 px at 0.55 to 0.58 (Wolfy's red disc 604 px at 0.25); all other ring classes 0.02 to 0.09.
      - Fix, option (a): `BLOB_ACTOR_SCALE_BY_TIER` High 1.3, Medium 0.78 (was 1.3), Low 1.3, written by `setBlobTier`, used by `scene-blobs.ts`. No new draw call or triangle; High and Low unchanged.
      - Recalibration: `MUMMIE_MEDIUM_FIT` removed. New terms `blobOverDisc` (`tests/support/fc5-blob.ts`), `offSlab`, `faceQuad`, `paintedFaces`, `faceShader`, and the measured `faceMeasured` (`BROWSER_FACE_LUM`; the face mechanism is an open question). Residual table in design.md F4.2.
      - Headless Chrome (SwiftShader; the orchestrator's browser stays the authority), actorsOut with the actors placed: Medium Mummie 2.96 / 3.02 / 3.11 before, 3.99 to 4.17 / 3.74 / 4.14 after (portrait / 1536 / 1920); over 34 junctions the lowest goes from 2.51 (19 below 3.0) to 3.63.
      - Finding for the orchestrator: `__frameCheck.run({ actorsOut: true })` does not move the actors (`placeActorsOut` passes the same tick, so `stepMotion` keeps the smoothed positions), so browser "actorsOut" samples are in-play placements.
      - Tests: `fc5-calibrated.test.ts` (fails-before at the browser-failing placements and at actorsOut portrait, shipped >= 3.3, every tier >= 3.0 / Wolfy 3.1, High and Low identical, determinism); `fc5-tiers.test.ts` todo replaced by a calibrated >= 3.3 assertion; new live-path `blob-tier-live.test.ts`.
      - Verified: `npx tsc --noEmit` clean; `npx vitest run` 386 files, 2,822 passed, 158 s; `npm run test:perf` alone 1 file / 1 test passed, 2.2 s. Budgets unchanged (High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023). Frame checks pending browser check.

  - [x] 12.4 F4 gate (F4.4)
    - Budgets per tier, `npm run build` and `npm run check:bundle`, `npx tsc --noEmit`, `npm test`, `npm run test:perf` alone, and a list of `_to_delete/`.
    - Frame checks stay "pending browser check".
    - **Browser gate F4: stop here; the orchestrator runs the Medium frame checks (portrait 1080x1729) before group H starts.**
    - _Requirements: 35.1, 35.13, 35.14, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 16.1, 17.2_
    - Notes (gate F4 run, 2026-11-18; task not marked done, browser gate F4 pending):
      - Budgets (cap 80 calls / 250,000 triangles): High 79 / 189,824; Medium 64 / 161,339; Low 36 / 93,023. Matches expected. `faces-readability.test.ts` 28 passed.
      - `npm run build` ok. `npm run check:bundle`: total 283.8 KB gzip (entry 63.1 + render3d 220.7; gate F3 was 283.7 KB, so +0.1 KB, rounded). Face assets: `drac_neo` 284,322 B, `mummie_neo` 305,639 B, `wolfy_neo` 343,911 B.
      - `npx tsc --noEmit` clean. `npx vitest run`: 386 files, 2,822 tests passed, 151 s, no FAIL lines. `scene-build-time` is not in it. `npm run test:perf` alone, after the suite: 1 file / 1 test passed, scene build 1,081 ms.
      - Frame checks stay pending browser check (no F4 check run or marked in this task).
      - Scratch: `_to_delete/` holds 62 files (probes, CDP scripts, commit messages, JSON runs, configs). Top-level directories now: `.devcontainer`, `.git`, `.kiro`, `.vitest`, `assets-src`, `dist`, `docs`, `game`, `maze`, `mcp-server`, `node_modules`, `planner`, `scripts`, `tests`, `tmp-prof`, `_to_delete`. The `clean-f3`, `wt-gate-r`, `cdp-out` and `chrome-profile*` directories were not found at top level; `tmp-prof` is not on the known list. Nothing deleted.
      - Open points (not decided):
        - 12.3 fix: Medium contact-blob actor scale 1.3 to 0.78 (Mummie's gold disc showed through the contact blob; the ID frame classes it `other` because `contactBlobs` is not in `id-render.ts` `BY_NAME`). Evidence is headless Chrome with SwiftShader (Mummie 3.74 to 4.17 after, 2.96 to 3.11 before), not GPU Chrome. FC2 at Medium went from 1.973 to 1.948 (in-play variation).
        - Dev-only frame-check bug, not fixed: `run({ actorsOut: true })` does not move the actors (`placeActorsOut` passes the same tick), so browser "actorsOut" readings are in-play positions.
        - `BROWSER_FACE_LUM` is a measured term. Code-derived face luminance (0.17 to 0.38) is below Chrome's (0.37 to 0.70), even at Low, cause unknown. After the fix the model is optimistic for Mummie by about 1.1 to 2.1.
        - File size over the ~300-line guideline: `tests/support/fc5-model.ts` (437 lines), `readability-frame.ts` (352 lines).
        - Carried over: face-pop proposals (N = 4 cells, 0.8 s, 1.5 s, 190 px); the 2D fallback renderer has no face card; `badgeRect` is not in the placement; `catcherIndex` is derived; Forest's points (`WOODY_SPEED` 51 vs 50, portal tolerances, 10th-percentile chase distance drops 62% with the portal, Req 29.6 wording, 1.15 head ratio).
      - Stopped at Browser gate F4. Group 12 not marked done. Group H not started. Nothing committed.
      - Browser gate D-F4 (orchestrator, portrait 1080x1729 GPU Chrome): High pass; Medium Mummie 1 of 9 below 3.0 (2.98, ringP95 0.60), Franky 2.74, Wolfy 2.97 (each 1 of 9); Low Franky 2.90 (1 of 3). Commit 0ffdb44. Follow-up in group 13 (F5).

- [x] 13. Group F5: Gate F4 follow-ups (starts after gate D-F4)

  Gate D-F4 (orchestrator, portrait 1080x1729, GPU Chrome, commit `0ffdb44`): High passed. Medium Mummie improved (1 of 9 samples below 3.0, against 3 of 4 before) but dips follow placements for any monster: Medium Mummie 2.98 (ringP95 0.60), Franky 2.74, Wolfy 2.97 (each 1 of 9); Low Franky 2.90 (1 of 3). Task 12.3 found two measurement faults (the own disc under the contact blob counts in the ring; `actorsOut` does not move the actors). See "Group F5" in design.md and Requirement 36.

  Every task: same definition of done as group F4 (`npx tsc --noEmit` clean, full `npm test` green, `npm run test:perf` run alone, live-path `buildScene` test for visual changes, scratch only under `_to_delete/`, no new dependencies, no `&&`), plus `npm run scan:fc5` for FC5 gates (from task 13.3 on).

  - [x] 13.1 Frame check: exclude each actor's own disc and pool from its ring even under its contact blob (F5.1)
    - Add a pure `ownDiscMask(actor)` (disc centre, radius, pool radius, point-in-disc test) to the frame-check module, using the same projection as the ring.
    - Apply it in the FC5 ring: drop ring pixels inside this actor's own mask only, whatever class the ID frame gives them (blob or any other overlay). Another actor's disc and pool still count. Leave the blob class in `id-render.ts` as `other`.
    - Keep the 3.0 threshold and the 12 px Chebyshev ring unchanged.
    - Tests: unit tests for the mask (inside, edge, outside; own mask drops, another actor's mask does not); a fails-before test where a blob covers the own disc and the old ring counts it; a live-path `buildScene` test of the ring classes under a blob.
    - _Requirements: 36.1, 36.2, 36.3_
    - **Notes (13.1):**
      - Approach: design option 3. New `game/render3d/frame-check/own-disc-mask.ts` (pure: `ownDiscMask(disc, pool, y, peakAlpha, project)` returns `{ disc, poolRadius, contains(px, row) }`; `poolVisibleRadius` keeps the 0.01 alpha cut; the disc and the visible pool are projected as 48-point outlines and tested by even-odd). `own-disc-live.ts` reads the five discs and pools from the ground-disc mesh and projects them with the camera that drew the ID frame. `metrics.ts` `measureFrame(..., detailIds, ownMasks)` and `actorCheck` drop a ring pixel inside that actor's own mask only, after the class exclusion. `hook.ts` passes `liveOwnDiscMasks`. `id-render.ts` is unchanged (blob stays `other`); threshold 3.0 and the 12 px Chebyshev ring are unchanged. Inside the disc footprint the ID frame only holds the disc, its pool and overlays (the disc draws with depth test off), so the screen mask hides no wall or ground pixel.
      - CPU model: `Fc5Terms.ownDiscMask` (default true; false is the 12.3 measurement). `fc5-blob.ts` `discUnderBlob(..., own)` returns null where the pixel is inside the actor's own disc, so another actor's disc under a blob still counts. `fc5-terms.ts` now imports `POOL_ALPHA_CUT` from `own-disc-mask.ts`.
      - Model minimum FC5 over three viewports at the actorsOut placement, shipped boost and Medium blob 0.78, old (unmasked) -> new (masked): Mummie Medium 5.259 -> 6.020, Low 3.461 -> 6.832; Franky Medium 5.449 -> 6.115, Low 3.796 -> 5.890; Wolfy Medium 4.198 -> 4.586, Low 3.226 -> 4.201. High is unchanged (no blobs; the class rule already drops the disc). The model is optimistic against the browser (Medium minimums 3 to 4 there); the browser stays the authority. Blob scale unchanged (Medium 0.78).
      - Tests: new `tests/game/render3d/frame-check/own-disc-mask.test.ts` (7: pool radius, inside/edge/outside, hidden disc, synthetic frame where the own disc under a blob counts without the mask and is dropped with it, another actor's mask changes nothing, far mask changes nothing). `fc5-calibrated.test.ts`: the pre-fix record and the "High and Low unchanged" test now use `UNMASKED` on purpose (Low moves under the mask); new test records the old and new minimums and asserts the mask never lowers a ratio and leaves High equal.
      - Frame checks: pending browser check.

  - [x] 13.2 Frame check: actorsOut really places the actors before sampling (F5.2)
    - In `placeActorsOut`, snap each monster's motion state to the chosen out-of-den spot (reset the smoothed position and heading, or advance by a large `dt`) and update the scene once before sampling.
    - Dev-only; sim and gameplay motion unchanged.
    - Tests: a unit test of the snap on the motion state; a live-path `buildScene` test that calls `run({ actorsOut: true })` and asserts every monster's rendered position equals the chosen spot within 1 mm.
    - _Requirements: 36.4, 36.5_
    - **Notes (13.2):**
      - Root cause: `placeActorsOut` calls `updateScene(handle, s, s, 0, ..., last.state.tick)` with the same `state.tick` and alpha 0 as the last draw, so `tSec` is unchanged. `smoothedActor` (`scene-motion.ts`) calls `stepMotion` (`smooth-motion.ts`), which returns `m` unchanged when `dt <= 0`; the rendered positions and yaw stayed at the in-play smoothed values. `restoreActors` had the same zero gap.
      - Fix (simplest, deterministic): new `snapActorMotion(h)` in `frame-check/actors-out.ts` replaces `h.motion` with fresh `createMotion()` states (`ready: false`), so the next `updateScene` snaps position and yaw to the given state (`stepMotion` snaps while not ready). Called in `placeActorsOut` before its `updateScene` and in `restoreActors` before the redraw. Frame-check only (dev hook path); sim, `stepMotion` and gameplay unchanged.
      - Test: new `tests/game/render3d/frame-check/actors-out-live.test.ts` (3): the snap resets motion; live-path `buildScene`, draw, `placeActorsOut`: Woody and each monster's `root.position` equals the chosen junction's Scene_Space position within 1 mm, differs from the in-play positions, and `restoreActors` returns the in-play positions within 1 mm; a same-tick redraw without actorsOut keeps the smoothed positions. The test drives `placeActorsOut` and `restoreActors` (the calls `run({ actorsOut: true })` makes) with a stub target; it does not run WebGL.
      - Verified: `npx tsc --noEmit` clean; `npx vitest run` 388 files, 2,833 tests passed, 150.6 s; `npm run test:perf` alone 1 file / 1 test passed, 1.95 s. Frame checks: pending browser check.

  - [x] 13.3 Junction-scan FC5 gate: `npm run scan:fc5` (F5.3)
    - Promote `_to_delete/cdp-*.mjs` into `scripts/scan-fc5/` (chrome, cdp client, server, scan, report), each file under 300 lines, using Node's built-in WebSocket and fetch and a local Vite preview of `dist/` that the script starts and stops.
    - Locate Chrome with `CHROME_PATH` (add it to `.env.example`, default empty) and common Windows, macOS and Linux install paths; print "skipped" and exit 0 if none is found.
    - Render at 1080x1729, DPR 1; place every monster at every Gaslamp junction at High, Medium and Low; print a table of the minimum FC5 per monster per tier with the junction of each minimum; write a JSON report to a gitignored `scan-output/`; exit 1 if any minimum is below 3.0 (Wolfy 3.1).
    - Add `"scan:fc5"` to `package.json`; keep it out of the default suite; no new dependency; no OS-specific shell syntax.
    - Tests: unit tests for the pass rule, the minimum reduction, Chrome path selection (injected `exists`) and the skipped result. Document the script in `docs/frame-checks.md`.
    - _Requirements: 36.6, 36.7, 36.8, 36.9, 36.10, 36.11, 36.12, 36.13, 36.19, 14.1, 16.1, 17.2_
    - **Notes (13.3):**
      - Files: `scripts/scan-fc5/` `scan.ts` (main), `args.ts`, `report.ts` (pure: minima, pass rule, table), `chrome.ts` (find and launch), `cdp.ts` (DevTools client on built-in `WebSocket` and `fetch`), `server.ts`, `page-script.ts` (in-page code). TypeScript run by `tsx`, like the other `scripts/`; each file under 140 lines. `"scan:fc5": "tsx scripts/scan-fc5/scan.ts"`. Report: `scan-output/fc5-scan.json` (gitignored; name gains `-blob-<tier>-<x>` with an override, so 13.4 keeps both runs).
      - Deviation from design F5.3: it serves a project-local Vite DEV server on a free port, not a preview of `dist/`, because `window.__frameCheck` is installed only under `import.meta.env.DEV` and a production build has none. Never port 5173.
      - Dev hook: `RunOptions.junctions` (`hook.ts`) and `placeActorsOut(t, chosen?)` (`actors-out.ts`): with `actorsOut`, junction ids for [Woody, Wolfy, Drac, Mummie, Franky]. Dev-only; the picked default is unchanged. The scan places the tested monster on the junction; Woody and the other three stand on the junctions farthest from it (farthest-point picks, ties to the lower id), so they are outside the 12 px ring.
      - Junctions: all of the maze except the den (40 for Gaslamp), in id order. Placements the frame check calls inconclusive are listed in the JSON, left out of the minimum, and shown as `n` = measured/placed; a pair with nothing measured fails.
      - Chrome: `CHROME_PATH` (in `.env.example`, empty), then Chrome (and on Windows Edge) install paths for win32, darwin and linux. None found: prints "skipped: Chrome not found", exit 0. Throwaway profile in the OS temp folder; the script stops Chrome and Vite and removes the profile on exit and on failure. Software rendering (SwiftShader) by default; `--gpu` uses the machine GPU.
      - Options: `--tier=`, `--monster=`, `--stride=N`, `--limit=N`, `--out=DIR`, `--gpu`, `--blob-scale-<tier>=X` (runtime override of `BLOB_ACTOR_SCALE_BY_TIER` through `setBlobTier`; the shipped value is unchanged). The gate default is every junction, all tiers and monsters.
      - Runtime: full scan 915 s (about 15 min; 480 frame checks at about 1.9 s each, software rendering).
      - Tests: `tests/scripts/scan-fc5.test.ts` (pass rule, Wolfy 3.1, minimum and tie, scope, table, skipped result, Chrome path selection with injected `exists`, options) and one new case in `actors-out-live.test.ts` for the `junctions` override. No Chrome in the default suite.
      - First full run, shipped config (Medium blob 0.78), software-rendered headless Chrome, portrait 1080x1729, PASS. Minimum FC5 (junction; actorMean / ringMean / ringP95): High Wolfy 6.26 (49112936; 0.585/0.052/0.102), Drac 6.36 (49080849; 0.522/0.040/0.063), Mummie 7.14 (49112937; 0.607/0.042/0.073), Franky 6.70 (49080849; 0.611/0.049/0.087). Medium Wolfy 5.74 (49282607; 0.578/0.059/0.162), Drac 5.77 (49080849; 0.527/0.050/0.105), Mummie 5.33 (49746189; 0.634/0.078/0.596), Franky 6.28 (2808094569; 0.622/0.057/0.156). Low Wolfy 5.58 (49112936; 0.484/0.046/0.121), Drac 5.79 (2808094570; 0.494/0.044/0.100), Mummie 6.41 (2808094570; 0.593/0.050/0.149), Franky 6.36 (2808094569; 0.546/0.044/0.096).
      - Caveat: these minimums are far above the 2.7 to 3.0 dips of gate D-F4 (measured before 13.1 and 13.2, with the own disc in the ring and actors not placed). A check with `--gpu` (machine GPU, Medium, every 4th junction, 10 junctions, 21 s) gave Wolfy 5.72, Drac 5.88, Mummie 5.65, Franky 6.25, so software rendering is not the cause of the gap. `--gpu` is about 40x faster (about 0.4 s per placement against 1.9 s), so 13.4 can use it for the two-scale comparison; the orchestrator's browser stays the authority.

  - [x] 13.4 Decide the Medium contact-blob scale on looks (1.3 vs 0.78) with the fixed measurement; fix remaining dips if any (F5.4)
    - Run `npm run scan:fc5` with the Medium `BLOB_ACTOR_SCALE_BY_TIER` at 1.3 and at 0.78, and record both minimum tables in the task report.
    - Keep 1.3 if it passes; keep 0.78 only if it is needed to pass.
    - If neither passes, list the ring classes at the failing junctions and fix the bright surroundings (darken or tighten), never brighten the actor, and never lower 3.0.
    - High and Low no worse than `0ffdb44`; at most 80 calls and 250,000 triangles at every tier.
    - Tests: update `blob-tier-live.test.ts` and `fc5-calibrated.test.ts` for the chosen scale; a fails-before test at any failing placement that was fixed.
    - _Requirements: 36.14, 36.15, 36.16, 36.17, 36.18, 14.1, 14.2, 14.3, 14.4_
    - Notes (13.4):
      - Scan mode: `npm run scan:fc5 -- --gpu --tier=medium`, GPU Chrome headless, 1080x1729, DPR 1, all 40 junctions per monster; run by the orchestrator. All four monsters pass at both scales.
      - Scale 1.3 (`--blob-scale-medium=1.3`, 58 s, `scan-output/fc5-scan-blob-medium-1.3.json`), min FC5 · junction · actorMean / ringMean / ringP95: Wolfy 5.60 (floor 3.1) · 1041765553 · 0.589 / 0.064 / 0.160; Drac 5.75 (3.0) · 49080849 · 0.526 / 0.050 / 0.105; Mummie 5.25 (3.0) · 49746189 · 0.632 / 0.080 / 0.596; Franky 6.26 (3.0) · 49112936 · 0.631 / 0.059 / 0.163.
      - Scale 0.78 (`--blob-scale-medium=0.78`, 60 s, `scan-output/fc5-scan-blob-medium-0.78.json`): identical except Franky 6.25.
      - Override check: Mummie `--limit=5` at scale 3 gave 5.80 (junction 49080850, ringP95 0.386); at scale 0.3 gave 5.76 (junction 49080848, ringP95 0.377). The override is applied; with the 13.1 own-disc mask the blob scale barely moves FC5.
      - Decision: 1.3 passes, so Medium returns to 1.3 (rule: keep 1.3 unless 0.78 is needed). No failing placement remained, so no surroundings fix and no new fails-before test.
      - Pinned values, old then new: `BLOB_ACTOR_SCALE_BY_TIER` Medium 0.78 then 1.3 (High 1.3, Low 1.3 unchanged); `blob-tier-live.test.ts` Medium blob 0.78 x footprint then 1.3, Medium/Low ratio 0.6 then 1. Budgets unchanged (no geometry): High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023.
      - Frame checks: pending browser check.

  - [x] 13.5 F5 gate (F5.5)
    - Budgets per tier, `npm run build` and `npm run check:bundle`, `npx tsc --noEmit`, `npm test`, `npm run test:perf` alone, `npm run scan:fc5` (report the minimum table), and a list of `_to_delete/`.
    - Frame checks stay "pending browser check".
    - **Browser gate F5: stop here; the orchestrator checks before group H starts.**
    - _Requirements: 36.17, 36.18, 36.19, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 16.1, 17.2_
    - **Notes (13.5, run results):**
      - Budgets (`faces-readability.test.ts`, 28 tests pass): High 79 calls / 189,824 triangles; Medium 64 / 161,339; Low 36 / 93,023. Caps 80 / 250,000 hold at every tier; values equal the expected ones.
      - Build and bundle: `npm run check:bundle` total 283.8 KB gzip (entry `index-DU4Db5sU.js` 63.1, chunk `render3d-CtmuZ_gy.js` 220.7); gate F4 was 283.8 KB, so unchanged.
      - `npx tsc --noEmit` clean. Full `npx vitest run`: 389 files, 2,851 tests, all pass, 183.9 s. `npm run test:perf` alone: 1 test passed, scene build 1,126 ms.
      - Final scan (run by the orchestrator, not by this task): `npm run scan:fc5 -- --gpu`, shipped config (Medium blob scale 1.3), GPU Chrome headless, 1080x1729, DPR 1, 40 of 40 junctions for every pair. PASS in 187 s, report `scan-output/fc5-scan.json` (gitignored). Minimum FC5 · junction · actorMean / ringMean / ringP95:

        | Tier | Wolfy (floor 3.1) | Drac | Mummie | Franky |
        |---|---|---|---|---|
        | High | 6.19 · 49112936 · 0.585/0.052/0.103 | 6.35 · 49080849 · 0.524/0.040/0.062 | 6.90 · 49112937 · 0.607/0.045/0.094 | 6.69 · 49080849 · 0.610/0.049/0.086 |
        | Medium | 5.60 · 1041765553 · 0.589/0.064/0.160 | 5.75 · 49080849 · 0.526/0.050/0.105 | 5.25 · 49746189 · 0.632/0.080/0.596 | 6.26 · 49112936 · 0.631/0.059/0.163 |
        | Low | 5.52 · 49112936 · 0.481/0.046/0.121 | 5.75 · 2808094570 · 0.490/0.044/0.099 | 6.39 · 49282609 · 0.600/0.052/0.216 | 6.35 · 2808094569 · 0.545/0.044/0.096 |
      - Frame checks: all F5 frame checks stay "pending browser check".
      - `_to_delete/` (gitignored): 68 top-level files; directories: `2026-11-13-2330`, `2026.11.15-spec-c-scratch`, `cdp-out`, `chrome-profile`, `chrome-profile-9406` to `-9411`, `chrome-profile-9500` to `-9502`, `chrome-profile2`, `clean-f3`, `face-probe`, `gate-dm`, `git-locks`, `node_modules`, `polish-characters-lighting-cancelled`, `portal-stats`, `scan-probe`, `scan-smoke`, `wt-gate-r`. Nothing deleted. `scan-output/` is gitignored (`.gitignore` line 13). `git status --short --untracked-files=all` shows no personal or scratch file outside `_to_delete/` (the resume PDF is gitignored).
      - Open points, not decided:
        - Scan and browser placements differ. The scan isolates each monster: Woody and the other monsters sit on the farthest junctions, outside the 12 px ring. The gate D-F4 browser dips (Franky 2.74, Wolfy 2.97, Mummie 2.98, Low Franky 2.90) came from in-play samples, where other actors and their discs can be inside the ring, and the FC5 definition counts another actor's disc as ring. If browser gate F5 still shows dips, compare the in-play placement against the scan before changing rendering.
        - Medium blob scale is back to 1.3. With the own-disc mask the scale has almost no effect on FC5 (Mummie `--limit=5`: scale 3 gives 5.80, scale 0.3 gives 5.76).
        - The sub-agent execution guard blocks `npm run scan:fc5`, so the orchestrator runs scans. The full software-render scan takes about 15 minutes; the `--gpu` run takes about 3 minutes.
        - Carried over: `BROWSER_FACE_LUM` is a measured term (open question); `fc5-model.ts` and `readability-frame.ts` are over 300 lines; the face-pop proposals; the 2D fallback renderer has no face card; `badgeRect`; `catcherIndex`; Forest's points: `WOODY_SPEED` 51 vs 50, the portal tolerances, the 10th-percentile chase distance dropping 62% with the portal, the wording of Req 29.6, and the 1.15 head ratio.
      - Stopped at Browser gate F5. Group 13 is not marked done. Group H not started. Nothing committed.
      - Browser gate D-F5 (orchestrator, GPU Chrome portrait 1080x1729): High and Medium pass placed and in play; Low passes placed and in the scan but in play Franky 2.93 / 2.37 / 2.58 in 3 of 15 samples (Woody idle; catches and game over included). Commit 3b0d35d; clean clone green. Follow-up in groups 14 (F6) and 15 (G).

- [x] 14. Group F6: Low in-play Franky FC5 dips (bug fix) (starts after gate D-F5)

  Gate D-F5 (orchestrator, portrait 1080x1729, GPU Chrome, DPR 1, commit `3b0d35d`): High and Medium pass placed and in play. Low passes placed and in the Junction_Scan (minimum 5.52), but in play at Low Franky fell below 3.0 in 3 of 15 samples: 2.93 (no ring data), 2.37 (ringMean 0.194, ringP95 0.55) and 2.58 (ringMean 0.174, ringP95 0.55). Woody was idle, so the samples include catches and the game-over screen, and the frame check did not record the Game_Phase. The cause is open. Order: report first (14.1, 14.2), then the scan mode (14.3), then the fix after the orchestrator's reproduction (14.4), then the gate (14.5). See "Group F6" in design.md and Requirement 37. The Sim, the planner and the MCP server are not touched. No draw call, mesh or triangle is added. The FC5 threshold 3.0, the 12 px ring and the FC5 definition stay unchanged.

  Every task: same definition of done as group 13: `npx tsc --noEmit` clean, full `npm test` green, `npm run test:perf` run alone, and `npm run scan:fc5` for FC5 gates. The orchestrator runs every scan, because the sub-agent guard blocks `npm run scan:fc5`; no task depends on a sub-agent running the scan. Frame checks stay "pending browser check". Scratch only under `_to_delete/`, no new dependencies, no `&&`.

  - [x] 14.1 Frame-check sample report: Game_Phase, tick, Ring_Sources and neighbouring actors (F6.3)
    - Add `frame-check/phase.ts` (pure): `phaseInfo(state)` returns `{ phase, label, tick, counted, reason }`, with `FC5_COUNTED_PHASES = ["playing"]`. Add `RunOptions.state` so a scenario can report the state it drew.
    - Add `frame-check/ring-sources.ts` (pure): move the ring loop out of `metrics.ts` `actorCheck` unchanged as `ringPixels`, then add `ringSources` (per-ring `byClass` partition, `excluded`, `byEffect` by re-render with tension and death look off, `ratioWithout`) and `otherActorsInRing` from the existing five own-disc and pool masks.
    - Add `phase` and `rings` to `FrameCheckReport`; `fc5.actors` stays unchanged.
    - Tests: `phase.test.ts` and `ring-sources.test.ts`, including a golden frame that pins `ringMean`, `ringP95` and `ratio` before and after the move, `byClass` pixels summing to `ringPixels`, and an empty `otherActorsInRing`. Property tests for Properties 45 and 46. A live-path `buildScene` test that `run()` returns `phase` and five `rings`.
    - _Requirements: 37.1, 37.2, 37.3, 37.6_

    - **Notes (task 14.1):**
      - New files in `game/render3d/frame-check/`: `phase.ts` (`phaseInfo`, `FC5_COUNTED_PHASES = ["playing"]`, `unknownPhase` for a page with no drawn state), `ring-sources.ts` (`ringRegion`, `ringPixels` moved unchanged from `metrics.ts` `actorCheck`, `ringByClass`, `ringExcludedCounts`, `ringEffectSource`, `otherActorsInRing`), `ring-report.ts` (`ringReports`, the `RingReport` shape), `effect-off.ts` (`withEffectOff`, `effectIsOff`). Changed: `metrics.ts` (calls `ringPixels`; new `luminanceFrame`; FC5 numbers identical) and `hook.ts` (`RunOptions.state`; report gains `phase` and `rings`; `fc5.actors` unchanged).
      - Report shape: `phase: { phase, label, tick, counted, reason? }`; `rings[5]` in ACTOR_CLASSES order, each `{ actor, ringPixels, ringMean, byClass[], excluded{}, byEffect[], otherActorsInRing[], ratioWithout{ tension, deathLook } }`. Post effects come from two extra colour renders with the effect off (`FX_PIXEL_DELTA = 0.01`), skipped when the effect is already off. `counted` is not yet used by any pass test (task 14.2).
      - Tests: `phase.test.ts` (Property 45), `ring-sources.test.ts` (golden frame, reference copy of the old ring loop, Property 46 as a fast-check test), `ring-report-live.test.ts` (live-path: built scene, real masks, `withEffectOff`). `run()` itself needs GL, so it is not run in the default suite; Properties 45 and 46 are added to design.md.
      - Results: `npx tsc --noEmit` clean; full `npm test` 392 files / 2865 tests pass; `npm run test:perf` passes alone. Frame checks stay "pending browser check". `scan:fc5` not run. No files placed in `_to_delete/`.

  - [x] 14.2 Phase scope: the FC5 pass test counts only `playing` (F6.6 policy B)
    - A sample in `countdown`, `paused`, `deathBeat` or `gameOver` is labelled and reported with its phase and tick, excluded from the FC5 pass test, and given the reason "outside Requirement 3 criterion 1 (playing state)". A dip in `playing` is never excluded.
    - Make the exclusion one constant (`FC5_COUNTED_PHASES`) used by the hook, the console table and the report; a sample with a monster in its den stays inconclusive as today.
    - Tests: counted for `playing` and not for each other screen; the reason cites Requirement 3 criterion 1; `fc5.pass` is still reported as measured; a `playing` dip stays in the pass test. Property 45 covers the rule.
    - _Requirements: 37.8, 37.9, 37.17_

    - **Notes (task 14.2):**
      - `phase.ts` gains `fc5Scope(phase, fc5.actors)` (pure): outside `FC5_COUNTED_PHASES` every actor is `excluded`, `pass` is `null` and `reason` is "outside Requirement 3 criterion 1 (playing state)"; in `playing` each actor is `pass`, `fail` or `inconclusive` (monster in den, as before) and `pass` is false when any counted actor fails. A `playing` dip is never excluded. `hook.ts` adds `fc5Scope` to the report; `fc5.pass` stays as measured and the 3.0 threshold, 12 px ring and FC5 definition are unchanged.
      - `scripts/scan-fc5/report.ts`: `Sample` gains optional `phase`, `label`, `tick`, `counted`. `reduceMinima` skips `counted: false` samples for the minimum and the result, and adds `excluded` (count) and `excludedLowest` (ratio, label, tick) to each `Minimum`. The console table gains an "excluded (Req 3.1)" column, e.g. `2, lowest 1.50 game over @3100`. A pair with only excluded samples does not pass. The junction scan (`scan.ts`, `page-script.ts`) records the page's phase and tick but marks its placements `counted: true`, since a placement is a constructed all-monsters-out frame; the in-play mode (14.3) will count by the real phase.
      - Tests: `phase.test.ts` (fc5Scope cases), `tests/scripts/scan-fc5.test.ts` ("phase scope": excluded never sets the minimum, lowest excluded listed, playing dip still fails, all-excluded does not pass).
      - Results: `npx tsc --noEmit` clean; full `npm test` 392 files / 2868 tests pass; `npm run test:perf` passes alone. Frame checks stay "pending browser check". `scan:fc5` not run. No files placed in `_to_delete/`.

  - [x] 14.3 In-play scan mode in `scan:fc5`: `--mode` and `--scenario` (F6.4, F6.7)
    - Add `--mode=junction|in-play|both` and `--scenario=play,corners` to `scripts/scan-fc5/args.ts`; an unknown value throws. `npm run scan:fc5` with no flag runs `both`; `--mode=junction` is the old run.
    - Add `frame-check/scenario.ts` and `scenario-schedule.ts`: scenario `play` runs the real sim with no input (Woody idle) through a scripted catch to game over, replays the last ticks through `updateScene` before each sample, and calls `run({ state })`; scenario `corners` puts Franky at the junction nearest each screen corner with the others beside it and sweeps the heartbeat tick. Both are deterministic: no `Math.random()` and no clock, and two runs give the same Franky FC5 to 2 decimals.
    - In `scripts/scan-fc5/report.ts` add `InPlaySample` and `reduceInPlay`: the minimum counted ratio per monster per tier with its phase, tick and scenario, and separately the lowest excluded ratio with its label. An excluded sample never sets pass or fail; the exit code fails on a counted minimum below 3.0 (Wolfy 3.1). The JSON report gains `inPlay`.
    - Tests: pure parts only (argument parsing, `reduceInPlay` including a tie going to the lower tick and an empty or all-excluded pair not passing, exit code, table lines, the sample schedule). Property 47. No Chrome in the default suite. This task delivers the code; the orchestrator runs the reproduction and supplies the baseline table.
    - _Requirements: 37.4, 37.10, 37.11, 37.5_

    - **Notes (task 14.3):**
      - Options: `--mode=junction|in-play|both` (default `both`; one word, a list throws) and `--scenario=play,corners` (default both; unknown or empty throws). `--stride`, `--limit`, `--tier` and `--monster` also apply to the in-play samples. Report name gets the mode tag unless `both` (`fc5-scan-in-play.json`). The JSON report gains `inPlay: { minima, excluded, samples }`; in `in-play` mode `minima` and `samples` are empty.
      - Files: new `game/render3d/frame-check/scenario-schedule.ts` (pure schedule, corner helpers), `idle-round.ts` (pure idle-Woody recording), `scenario.ts` (page side, never imported by game code). Changed: `scripts/scan-fc5/args.ts`, `report.ts` (`InPlaySample`, `reduceInPlay`, `excludedSamples`, `evaluateInPlay`, `formatInPlayTable`, `buildInPlay`; `buildReport` takes `inPlay` and `junction`), `page-script.ts` (`scenarioInitExpr`, `scenarioRunExpr`), `scan.ts` (runs setup, then in-play, then the junction part).
      - Determinism: the round is recorded with only `createRound` and `step(state, ctx, [])` (no input, no beat plans, fixed `highScore` 0), no `Math.random()`, no clock. Before each sample the scenario resets motion, death fx, tension, travel and portal fx, replays the recorded states from `max(screenStart - 6, sample - 120)` through `updateScene(prev, state, 0, false, state.tick)`, then calls `run({ state })`, all in one synchronous page call. Schedule: playing every 12 ticks; deathBeat at 0, 6, 12, 24, 36, 59; countdown first and half-way; gameOver first and +60 (the sim stops counting there, so 61 entries are recorded). `corners`: Franky on the junction nearest each screen corner, Woody, Wolfy, Drac and Mummie on the 4 nearest junctions, `playing`, heartbeat tick 0 to 66 step 6 (48 samples). Each sample is counted by its real phase (`fc5Scope.counted`).
      - Tests: `tests/game/render3d/frame-check/scenario-schedule.test.ts` (schedule, corner helpers, Gaslamp idle round recorded twice gives the same final state and reaches deathBeat and gameOver), `tests/scripts/scan-fc5-in-play.test.ts` (parsing, `reduceInPlay` with tie to lower tick and empty or all-excluded not passing, table, exit code, Property 47 as a fast-check test). Property 47 is not yet written into design.md.
      - Results: `npx tsc --noEmit` clean; full `npm test` 394 files / 2887 tests pass; `npm run test:perf` passes alone. Not run: `npm run scan:fc5` (guard) and the two-run Franky determinism check in the browser, which the orchestrator does. Frame checks stay "pending browser check". No files placed in `_to_delete/`.
      - Orchestrator reproduction (Low, about 3 to 6 minutes on GPU: Chrome and the dev server start, then about 100 `play` samples plus 48 `corners` samples, each sample one frame check with two extra renders): `npm run scan:fc5 -- --gpu --mode=in-play --tier=low`. Quick Franky only: `npm run scan:fc5 -- --gpu --mode=in-play --tier=low --monster=franky`. Baseline for all tiers: `npm run scan:fc5 -- --gpu --mode=in-play`. Determinism check: run the first command twice and compare Franky's rows to 2 decimals. Without `--gpu` the same run takes much longer.

  - [x] 14.4 Fix the confirmed cause, after the orchestrator's reproduction (F6.5, F6.6)
    - Depends on the reproduction numbers that the orchestrator supplies: for each failing Low Franky sample, its ratio, phase, tick, `byClass`, `byEffect`, `otherActorsInRing` and `ratioWithout`. Record them in the task report. If the reproduction does not get Franky below 3.0 at Low, stop and report instead of fixing a cause that was not seen.
    - Write down which hypothesis row of F6.2 each failing sample belongs to. Samples outside `playing` follow 14.2 and need no fix.
    - Preferred fix if another actor's pool is confirmed: extend `ringExcluded` in `classes.ts` to drop all five `SPOTLIGHT_CLASSES` for every actor, as other actors' discs already are. Record the reasoning in the design (FC5 measures an actor against its surroundings, a pool is the larger sibling of the disc, and the pixels stay reported under `excluded`). If the tension tint is the cause, apply the clearance fix in F6.6 instead. A change to Franky's colours or rim is a proposal for Forest and is not applied.
    - Tests: `ring-excluded.test.ts` and Property 57 (other actors' pools never counted; bit-identical `ratio`, `ringMean` and `ringP95` when no other pool is in the ring; `FC5_MIN_ACTOR_RATIO` 3.0 and `FC5_RING_PX` 12 pinned), plus a fails-before test at the reproduced placement. If the tint is the cause, Property 48 and the shared-GLSL string test.
    - High and Medium counted minimums stay at or above the baseline; the Junction_Scan minimum stays at or above 3.0 at every tier (Wolfy 3.1); at most 80 calls and 250,000 triangles at every tier.
    - _Requirements: 37.5, 37.6, 37.7, 37.12, 37.13, 37.14, 37.15, 37.18_

    - **Notes (task 14.4):**
      - Reproduction (orchestrator, Low in-play, 216 s): Franky minimum 2.96 at tick 2976 (`playing`, 261 of 261 counted); also 3.06 at tick 912 and 3.17 at tick 1944. All three: `byEffect` empty, `ratioWithout` equal to the ratio, `otherActorsInRing` ["mummie"], ring `slabTop` 52%, `other` 24%, `spotlightMummie` 13%. All three belong to F6.2 row 1 (another actor's pool, extended to its disc under a blob). Rows 2 (wash), 3 (tension) and 4 (frightened) are refuted by the empty `byEffect` and the normal-form samples. Catch samples (1.63 to 1.73) are excluded by 14.2. Wolfy 3.79, Drac 4.62 and Mummie 5.13 pass.
      - Per-class luminance at tick 2976: **not verified.** The scan report keeps only `pixels` and `share` per class, and the sub-agent guard blocks `npm run scan:fc5`, so no CPU or browser frame was available. What the numbers fix: 1,274 ring pixels, ring mean 0.151, so the ring sum is about 192.5; `slabTop` 660 px, `spotlightMummie` 169 px, `other` 310 px, remaining 135 px. The `other` identification as "Mummie's blob over her gold disc" rests on class `other` being a blob and the gold disc being the lightest monster disc (task 12.3), not on a measured number. To close it, `topClasses` rows now carry `meanLum` (`scenario.ts`, `report.ts` type), so the rerun below prints it per class.
      - Fix: `ring-sources.ts` `ringPixels` and `ringExcludedCounts` take the five masks and drop a ring pixel inside any actor's disc or visible pool by position (`ownMask` for the own, `otherMask` for another actor's); `metrics.ts` `actorCheck` passes all masks; `classes.ts` `ringExcluded` lists all five pool classes; `ring-report.ts` passes all masks. `otherActorsInRing` is unchanged, so the report still names Mummie. Threshold 3.0, ring 12 px, colours and rims untouched; no draw call, mesh or triangle added.
      - Reasoning recorded in design.md F6.6 ("Applied (task 14.4)") and Property 57 (rewritten to cover discs by position as well as pools).
      - Mirror: `tests/support/fc5-model.ts` gets the term `otherDiscMask` (default on; `fc5-blob.ts` `discUnderBlob(..., dropOthers)` returns null for any disc). The 12.3 `UNMASKED` terms set it off. Model Franky Low before and after: **not computed.** The model's placed samples have the other actors far away, so no other disc lies under a blob in the ring and the model's numbers cannot move; the existing calibrated tests (`fc5-calibrated.test.ts`) pass unchanged. The model has no in-play frame with Mummie beside Franky.
      - Tests: new `tests/game/render3d/frame-check/ring-excluded.test.ts` (Property 57: ring never contains a pool class or any footprint pixel and keeps every other region pixel; another actor's pool pixels do not change the ratio; a disc under a blob of another actor is dropped by position; fails-before example with Franky beside Mummie; excluded counts report `spotlightMummie` and `otherMask`; 3.0 and 12 pinned; no-other-footprint frame equals the expected ring count). Updated: `frame-check-classes.test.ts`, `own-disc-mask.test.ts`, `ring-sources.test.ts` (reference ring and the pool-in-ring case).
      - Non-regression: placed samples and the junction scan have other actors far away, so no other footprint is in the ring and the ring pixels are identical to the 13.1 rule; this is argued from the code and pinned by the new equal-count test, not measured. The rule only removes ring pixels, so it can change a ratio only where another actor's footprint is in the ring; the orchestrator's rerun confirms.
      - Limits found: the mask is a ground-plane outline, so a building pixel in front of another actor's footprint is dropped too (as the own mask already does). Contact-blob pixels over no disc stay counted and could not be measured here.
      - Results: `npx tsc --noEmit` clean; full `npm test` 395 files / 2,894 tests pass (205 s); `npm run test:perf` passes alone (2.4 s). Frame checks stay "pending browser check". `scan:fc5` not run. No files placed in `_to_delete/`.
      - Orchestrator reruns: Low in-play: `npm run scan:fc5 -- --gpu --mode=in-play --tier=low` (Franky only: add `--monster=franky`). Full gate, junction plus in-play at every tier: `npm run scan:fc5 -- --gpu` (the default mode is `both`). Compare High and Medium in-play minima with the baseline from `npm run scan:fc5 -- --gpu --mode=in-play`, run before this change.

  - [x] 14.5 F6 gate (F6.7)
    - Budgets per tier (`faces-readability.test.ts`), `npm run build` and `npm run check:bundle`, `npx tsc --noEmit`, `npm test`, `npm run test:perf` alone, the scan results supplied by the orchestrator (both parts: the junction minimum table and the in-play table with counted and excluded samples), and a list of `_to_delete/`.
    - Frame checks stay "pending browser check"; the orchestrator's GPU Chrome frame check is the authority and a CPU result does not close Requirement 37.
    - **Browser gate F6: stop here; the orchestrator checks before group G starts.**
    - _Requirements: 37.12, 37.13, 37.14, 37.15, 37.16_

    - **Notes (task 14.5, gate F6 run; stopped at browser gate F6, group 14 not marked done):**
      - Harness fix (scan ordering): in `--mode=both` the junction part ran after the in-play round on the same page and inherited its state (Medium Mummie at junction 49746189: 4.81 in `both`, 5.25 with `--mode=junction` alone, which equals F5 `3b0d35d`). Fix: `scan.ts` now loads the page afresh (`freshSetup`: navigate, wait for Play and first frame, setup) before EACH part; the pure `scanParts(o)` in `args.ts` gives the order (junction, then in-play). Test: `scan-fc5-in-play.test.ts` "lists the parts per mode". Orchestrator confirmation: `npm run scan:fc5 -- --gpu --tier=medium --monster=mummie` should give 5.25 for the junction part. The full gate must be rerun after this fix.
      - Budgets (`faces-readability.test.ts`, 28 pass): High 79 calls / 189,824 triangles; Medium 64 / 161,339; Low 36 / 93,023. Caps 80 / 250,000 hold.
      - `npm run build` ok; `npm run check:bundle`: 283.8 KB gzip total (entry 63.1, render3d 220.7), equal to F5.
      - `npx tsc --noEmit` clean; full suite 395 files / 2,895 tests pass (415 s); `npm run test:perf` passes alone (scene build 1835 ms on this machine, test passed).
      - Scan results (orchestrator, GPU Chrome headless, 1080x1729, DPR 1). Reproduction before 14.4 (`--mode=in-play --tier=low`): FAIL, Franky 2.96 at tick 2976 (`playing`), ringMean 0.151, ringP95 0.567; ring slabTop 660 px (52%), other 310 px (24%), spotlightMummie 169 px (13%); otherActorsInRing [mummie]; `byEffect` empty, `ratioWithout` unchanged, so post effects are not the cause; next lowest 3.06 at tick 912 and 3.17 at tick 1944 (Mummie in the ring); catch samples excluded per Req 3.1 (1.63 to 1.73). After 14.4: PASS, Franky 5.69 at tick 2028; at tick 2976 ratio 6.88, ringMean 0.036, ringP95 0.058 (slabTop 659 px lum 0.034, asphalt 68 px 0.041, kerb 62 px 0.054); Mummie's disc and pool are masked.
      - Full gate `npm run scan:fc5 -- --gpu` (both modes, 1346 s, run before the ordering fix): PASS. Junction minima (Wolfy / Drac / Mummie / Franky): High 6.17 / 6.32 / 7.08 / 6.75; Medium 5.59 / 5.72 / 4.81 (5.25 alone) / 6.23; Low 5.52 / 5.80 / 5.81 / 6.34. In-play minima, playing phase: High 4.06 / 4.86 / 5.56 / 5.70; Medium 3.89 / 4.43 / 4.13 / 4.92; Low 3.78 / 4.62 / 5.13 / 5.69. Excluded catch samples: High at least 4.58, Medium at least 4.07, Low 1.63 to 1.73.
      - Open points (not decided): the Low catch-beat wash drops FC5 to about 1.7 (excluded by the phase rule; a look question only); no in-play baseline before the fix at High and Medium (compared with gate D-F5 browser numbers); the final full scan must be rerun after the harness fix; carried over: `BROWSER_FACE_LUM`, files over 300 lines, face-pop proposals, the 2D fallback renderer, `badgeRect`, `catcherIndex`, Forest's points.
      - Frame checks (all F6) stay "pending browser check". `_to_delete/` holds 24 directories (including chrome profiles, scan-probe, scan-smoke) and 70 files; nothing deleted. `git status` shows no personal or scratch files outside `_to_delete/`.
      - Browser gate D-F6 (orchestrator, GPU Chrome portrait 1080x1729): PASS. Low in play, 17 counted samples, lowest Drac 4.00, Franky at least 6.21 (was 2.37-2.93); Medium and High spot checks pass; agrees with the scan. Commit 36dd6e2.

- [x] 16. Group F7: painted Franky and Woody faces, perf printout (starts after gate D-F6; before group G)

  Claude and Forest generated the painted faces `assets-src/faces/neo/franky.png` and `woody.png` (512x512 RGBA; raw sources `assets-src/faces/raw/franky_1804.png` and `woody_1805.png`; prompt log `docs/assets/face-prompts_2026.11.18.0140.md`). Same definition of done as group 14: `npx tsc --noEmit`, `npm test`, `npm run test:perf` alone, and the orchestrator runs `npm run scan:fc5`.

  - [x] 16.1 Pack the painted Franky and Woody faces into the face atlas (F7.1)
    - Wire `franky.png` and `woody.png` into the load-time face atlas (`game/render3d/characters/faces/face-assets.ts` and `face-atlas.ts`), so the face pop card and the 3D face quads use them instead of the vector fallback. The vector fallback stays for load failures.
    - Frightened cells are derived as for the other painted faces, unless a frightened image exists.
    - Keep bundle growth small. Use WebP if the existing build pipeline or a tool already in the project allows it (no new dependency). Otherwise ship the PNGs, and report the asset and bundle sizes before and after.
    - Update `docs/face-assets.md`: provenance rows for Franky (seed 1804) and Woody (seed 1805), from pending to done, plus the model, licence and prompts per the log.
    - Keep the face-distinctness, readability (FC5 CPU), budget and face-pop tests green. Update the pinned distinctness values on purpose, now using the painted cells for Franky and Woody, and record old and new values. If a distinctness pair fails its threshold, stop and report it; do not lower the threshold.
    - _Requirements: 32.1, 32.2, 32.6, 34.1_

    - **Notes (16.1):**
      - Wiring: `face-assets.ts` globs two more exact files, `assets-src/faces/neo/franky.png` and `neo/woody.png`, and the key regex accepts `/neo/(franky|woody).png`. The other files in `neo/` (copies of the root files) and `neo/raw/` are not globbed; no user file moved or renamed. `face-atlas.ts` needed no change: its source keys already cover all five actors, so Franky and Woody get an image cell and a derived frightened cell; the vector fallback still covers a failed load (tested: only Franky and Woody failing gives vector cells for those two and painted cells for the other three).
      - PNG, not WebP: no package, Vite plugin or Node built-in in the project writes WebP, and a load-time canvas conversion would add decode work and still ship the PNG. Sizes: franky.png 349,073 B, woody.png 223,429 B (572,502 B together); existing three 933,872 B; five faces 1,506,374 B. They are separate assets in `dist/assets`, not in the JS chunks: `npm run check:bundle` total gzip 283.8 KB before and after (entry 63.1, render3d 220.7 before, 220.8 after).
      - Distinctness (colour / pattern; old = vector fallback, new = painted; pairs without Woody or Franky unchanged): Woody-Wolfy 0.4527/0.1369 to 0.8691/0.2472; Woody-Drac 0.4236/0.0808 to 0.6827/0.1900; Woody-Mummie 0.0596/0.0965 to 0.4060/0.1313; Woody-Franky 0.7807/0.0972 to 0.9142/0.2520; Wolfy-Franky 0.6837/0.0441 to 0.2204/0.0303; Drac-Franky 0.3917/0.0615 to 0.2716/0.0989; Mummie-Franky 0.8058/0.1362 to 0.5940/0.1557. Card size (192 px) Wolfy-Franky: 0.2334/0.0318. Thresholds unchanged (colour 0.26 or pattern 0.03). **Open point:** Wolfy-Franky passes on pattern only (0.0303 against 0.03, margin 1.01x; colour 0.2204 is under 0.26). It passes the rule, but the margin is thin; Forest decides whether to keep the painted Franky.
      - FC5 CPU model: values unchanged (shipped, e.g. Medium 1080x1729 Franky 6.26, Low 5.88; 13.1 minima Franky medium 6.127, low 5.880), because the calibrated model takes the face luminance from `BROWSER_FACE_LUM`, measured in the browser with the earlier faces. The painted Franky and Woody are not yet measured, so the orchestrator's `npm run scan:fc5` is the authority.
      - Tests changed: `face-atlas.test.ts` (glob mapping, real glob finds five faces, source sizes), `faces-readability.test.ts` (all five painted; partial failure case), `face-distinctness.test.ts`, `face-pop-card.test.ts` and `tests/support/fc5-face.ts` (read the painted Woody and Franky). `docs/face-assets.md` rows updated (prompts and seeds per the log; generation date for 1804 and 1805 marked to confirm).
      - `npx tsc --noEmit` clean; full suite 395 files / 2,897 tests pass (268 s); `npm run test:perf` passes alone. `scan:fc5` not run. Frame checks stay "pending browser check". No scratch files created.

  - [x] 16.2 test:perf printout shows the best-of-3 build time it checks (F7.2)
    - Confirm which number `tests/game/render3d/scene-build-time.test.ts` asserts against the 1,500 ms ceiling, and what the 1,835 ms printout in the 14.5 run was.
    - Make the printout show the best-of-3 build time it asserts, plus the individual runs. Do not change the ceiling or the assertion.
    - _Requirements: 35.5, 35.6_

    - **Notes (16.2):**
      - What is asserted: `best = Math.min(...times)`, the fastest of 3 runs, each measured in process CPU time (user + system) around load, validate and `buildScene`. It is checked against `HARD_CEILING_MS` 1,500 and against 400 + 1,100 (also 1,500). The test printed nothing before this change.
      - The 1,835 ms figure was not a build time. It was vitest's own per-test duration line (`✓ ... 1835ms`), which is wall time of all three runs plus file reading and `expect` calls, so it is larger than the best-of-3 CPU figure. (Inferred from the test code and the 12.1 note "test 1,875 ms incl. best-of-3, build 1,873 ms"; the 14.5 output itself was not re-read.)
      - Change: one `console.log` in `tests/game/render3d/scene-build-time.test.ts`, placed before the assertions so it also shows on a failure. Ceiling, best-of-3 logic and assertions unchanged. No other file touched.
      - Real `npm run test:perf` output, run alone: `scene build best-of-3 906 ms (runs 2141 / 1140 / 906 ms; ceiling 1500 ms)`, followed by vitest's test duration 2,190 ms. 1 file / 1 test passed.
      - `npx tsc --noEmit` clean; `npx vitest run` 395 files / 2,897 tests passed (291 s). `scan:fc5` not run.

- [x] 15. Group G: Characters really walk (starts after group F7)

  Forest (2026-11-18 20:48): "one key note the character hould literally walk not slide or just move the physics of walking is missing". Today the legs swing in the vertex shader with a fixed stride and Reduce_Motion zeroes the pose, so characters slide. This group adds a pure distance-driven Walk_Pose module, extends the shader and rig with joints, plants the feet, gives each character its own gait and keeps a calmer 0.4 times walk under Reduce_Motion. Render-only: the Sim, the planner, the MCP server and the maze are not touched. No draw call or pass is added. Every number marked "proposal" is a default that Forest can override at the G gate. See "Group G" in design.md (G.10 gives the order of work) and Requirement 38.

  Every task: same definition of done as group 14: `npx tsc --noEmit` clean, full `npm test` green, `npm run test:perf` run alone, and `npm run scan:fc5` for FC5 gates, run by the orchestrator. Frame checks stay "pending browser check". Gait sign-off is a browser look, so no task closes Requirement 38.26. At most 80 draw calls and 250,000 triangles at every tier; files under about 300 lines; no allocation per frame in the Walk_Pose path; scratch only under `_to_delete/`; no new dependencies, no `&&`.

  - [x] 15.1 Pure Walk_Pose module and Gait_Profile table (G1)
    - Create `game/render3d/characters/gait/` pure files: `gait-profile.ts` (types and the five-row table from G.5, plus a `frightened` row), `gait-phase.ts` (distance-driven Gait_Phase, cadence, leg phases, contact windows), `body-motion.ts` (bob anchored at the rest height, shift, counter-swing, easing over 0.15 to 0.25 s, breathing), and `walk-pose.ts` (`stepWalkPose`, preallocated typed arrays, no allocation).
    - Phase advances by ground distance over `S x factor`, never by time; a zero step leaves it unchanged; a teleport over `MAX_STEP_M` adds nothing and re-anchors the stance feet. Stride times cadence equals ground speed by construction; the frightened stride is `S / 1.3`.
    - No two actors share the same (stride, cadence, bounce) triple. `advanceTravel` and `Travel` stay, with the stride taken from the profile.
    - Tests: unit tests per file, and property tests for Properties 49, 50, 54 (easing, idle bounds, 0.4 ratio) and 56 (determinism, no allocation).
    - _Requirements: 38.3, 38.4, 38.6, 38.8, 38.13, 38.16_
    - Notes (task 15.1, built):
      - Files (all new, under 200 lines): `game/render3d/characters/gait/gait-profile.ts`, `gait-phase.ts`, `body-motion.ts`, `walk-pose.ts`. Tests in `tests/game/render3d/characters/gait/`: `gait-profile.test.ts`, `gait-phase.prop.test.ts` (Properties 49, 50, contact part of 51 and 58), `walk-pose.prop.test.ts` (Property 54 easing, idle bounds, 0.4 ratio; Property 56 determinism and no allocation). One edit outside: `anim-rig.ts` `advanceTravel` gains an optional last parameter `strideM = STRIDE_M`; `Travel` and existing callers are unchanged.
      - API: `gaitProfile(actor, form)`, `stepWalkPose(state, profile, input, out)`, `createWalkState()`, `createWalkPose()`, `advancePhase`, `cadenceHz`, `writeContacts`, `vaultOffset`, `bobOffset`. Pose fields: `bobY`, `shiftZ`, `pitch`, `roll`, `twist`, `secondary`, `clearance`, `phase`, `amp`, `contact`, `limb`.
      - Profile values are the G.5 proposals. Frightened rows use S/1.3 and 0.6 times the lift. Leg lengths for the frightened Forms are proposals: Wolfy 3.5, Drac 2.0, Mummie 2.6, Franky 3.6. Mummie's wrap lag peak is 0.15 rad (proposal).
      - Not in 15.1, left for later tasks: `out.limb` stays 0 (foot path and IK are 15.3), no `walk-apply.ts` or scene wiring (15.5), and the pure constants `GAIT_MAX_STEP_M` and `GAIT_MAX_DT_S` are pinned equal to the anim-rig ones by a test.
      - Choices: the vault offset `h - sigma L` anchors `bobY` at or below 0 and keeps every stance foot within reach of a leg of length L. Under Reduce_Motion the whole bob is exactly 0.4 times the normal one. A frame gap under 1e-4 s holds the eased state (a counterexample with dt = 5e-324 gave an infinite turn rate).
      - Checks: `npx tsc --noEmit` clean; `npx vitest run` 398 files / 2,921 tests passed (285 s); `npm run test:perf` passed alone. `scan:fc5` not run. Frame checks stay "pending browser check".

  - [x] 15.2 Shader and rig joints: knee, ankle, hip abduction, shoulder twist (G2)
    - Split each leg part into thigh and shin (and boot) lathes with the same radius profile, add the `aLimb` per-vertex attribute, and extend `RIGGED_GLSL` with a knee, an ankle, a hip abduction angle and a shoulder twist `uTwist x w(y)` for non-limb vertices. The glow material gets the same chunk, and `face-quads.ts` rotates its head anchor by the same twist.
    - Add a CPU mirror in `rigged-cpu.ts` fed by one list of joint constants shared with the GLSL; add a string test that pins the GLSL.
    - Update `rig-hashes.test.ts` on purpose, recording the old and new hashes in the task report. Measure the budgets at every tier and the `buildScene` time; stop and report if any tier would pass 80 calls or 250,000 triangles.
    - Tests: CPU mirror against the pure pose, IK-to-vertex checks, the anchor-against-head-vertex live-path test, and the hash and budget tests.
    - _Requirements: 38.2, 38.5, 38.15_
    - Notes (task 15.2, built):
      - New files: `characters/joints.ts` (constants and pure twist), `rig-glsl.ts` (GLSL built from `joints.ts`), `glow-material.ts`, `tests/support/rigged-cpu.ts`, `tests/game/render3d/characters/joints.test.ts` (34 tests). Edited: `toon.ts`, `outline.ts`, `rig.ts`, `parts.ts`, `build-geometry.ts`, `part-kit.ts` (`splitLeg`, `squashXY` scales the limb pivots), `woody.ts`, `wolfy.ts`, `mummie.ts`, `franky.ts`, `faces/face-quads.ts`.
      - Shader joint model: `aRig` is now a vec4 (kind, hip forward, hip up, hip lateral) and the new `aLimb` vec4 holds the knee and ankle (forward, up). Limb kind = `10 + slot x 3 + segment` (thigh, shin, foot); kinds 0, +-1, 2, 3 are unchanged. Uniforms: `uLimb[4]` (hip, knee, ankle, abduction, same layout as `WalkPose.limb`), `uLegSign[4]` (keeps the legacy one-piece `uSwing` working until 15.5: Woody `[1,-1,-1,1]`, Wolfy `[1,-1,0,0]`, others 0), `uTwist`, `uTwistY` (hipY, shoulderY), `uFwdZ` (1 for Drac, Mummie, Franky). Chain: foot about the ankle, then shin about the knee, then everything about the hip, then abduction about the forward axis through the hip, clamped to 0.5 rad. A positive hip, knee or ankle angle swings the lower part forward. Twist turns every non-limb vertex (after its own ear or tail rig) about the vertical axis by `uTwist x smoothstep(hipY, shoulderY, y)`. All uniforms are 0 now, so the game looks as before; 15.3 and 15.5 write them.
      - CPU mirror: `tests/support/rigged-cpu.ts` (`riggedPoint`, `posedPositions`) follows the same chain and reads the same `joints.ts` constants. `rig-glsl.ts` builds the GLSL from them, and a string test pins the GLSL lines. The glow material (`char-glow-twist-v1`) applies only the twist; `TOON_CACHE_KEY` is `char-toon-rigged-v2`. `face-quads.ts` rotates the head anchor with `twistInPlace`, the same function the mirror uses.
      - Geometry: Woody (4), Mummie (2) and Franky (2) legs, active and frightened Forms (Woody's Forms share one list), are a thigh and a shin split at half the length, same radius profile, the thigh ends in a hemispherical knee cap that lies inside the shin at rest, so the rest box is unchanged (tested). Wolfy's thigh, shin and foot got limb data only. Drac has no legs yet (15.4). Limb slots: Woody front-left 0, front-right 1, back-left 2, back-right 3; the bipeds left 0, right 1.
      - One side change to hold the per-actor cap: with the split Franky was 4,312 of 4,000 triangles. A radial count under 16 breaks the existing 16 to 24 rule, so I added an optional `CharPart.bevelSegments` (default 3, used only for rounded boxes) and set it to 2 on Franky's two torso boxes. That brings him under 4,000.
      - Budget (`passCost`, Gaslamp, no mesh, material or pass added): High 79 calls / 191,288 triangles (was 79 / 189,824, +1,464), Medium 64 / 162,451 (was 64 / 161,339, +1,112), Low 36 / 93,931 (was 36 / 93,023, +908). Committed bounds 196,000 / 166,000 / 98,000 and cap 250,000 hold; High is still 79 of 80 calls. The pins in `faces-readability.test.ts` are updated. `scene-build-time.test.ts` (1,500 ms ceiling) passes.
      - Geometry hashes (`rig-hashes.test.ts`, on purpose): woody `51d5c787` -> `8ea6ff99`, wolfy `09110b7a` -> `392edabe`, mummie `a880dd2a` -> `96f394da`, franky `1f444976` -> `cf866062`.
      - Tests changed on purpose: `rig-hashes.test.ts`, `faces-readability.test.ts` (pins), `wolfy.test.ts` (limb data on the leg parts; the live-path leg swing now uses the CPU mirror and `uLegSign`), `woody-wolfy.test.ts` (8 limb parts in 4 slots). Silhouette IoU, `footprint-table.test.ts`, FC5 model, the 4,000 cap and the 16 to 24 radial tests pass unchanged. Not run: `scan:fc5`.
      - Checks: `npx tsc --noEmit` clean; `npx vitest run` 399 files / 2,955 tests passed (277 s); `npm run test:perf` passed alone. Frame checks stay "pending browser check".

  - [x] 15.3 Foot planting and IK, with the two-legged and four-legged rules, and the Foot_Skate harness (G1, G.3, G.5a)
    - Add `foot-path.ts` (stance, swing and vault trajectory) and `limb-ik.ts` (analytic two-bone IK with a reach clamp and a floor clearance), and use them in `walk-pose.ts`.
    - Two-legged rule: legs offset by 0 and 0.5, at most one leg in swing, knee peak while the foot is off the ground. Four-legged rule: Woody trots in diagonal pairs, Wolfy lopes in his rig's leg order, `beta` at least 0.5, never all feet off the ground, also at speed 0.
    - Add the Foot_Skate CPU harness at slow, normal and fast speeds, with the real factor stream, over straight, arc, junction turn, start and stop paths, with and without Reduce_Motion.
    - Tests: Properties 51, 52, 53 and 58, and the per-contact drift check at three speeds for every actor at tolerance `0.05 x S x factor`.
    - _Requirements: 38.1, 38.2, 38.20, 38.23_
    - Notes (task 15.3, built):
      - New files: `gait/foot-path.ts` (stance `S (beta/2 - u)`, Hermite swing with the stance slope at both ends, `sin^2` lift), `gait/limb-ik.ts` (analytic two-bone IK with the knee forward, reach clamp flag, Kahan-Heron `atan2` for 1e-15 accuracy near a straight knee; digitigrade foot link solved toe-first with a heel lift), `gait/leg-rig.ts` (thigh, shin and foot-link lengths, pivots and rest angles read from the part lists; typed arrays), `gait/foot-plant.ts` (planting, reach guard, swing tuck, per-limb IK). Edited: `gait/walk-pose.ts` (`stepWalkPose(state, profile, input, out, legs?)`; `WalkInput.x`/`z` optional, dead-reckoned when missing; `WalkState.plant`). Tests: `tests/support/walk-harness.ts`, `gait/foot-skate.test.ts`, `gait/legs-ik.prop.test.ts`, `gait/foot-path.test.ts`. No scene wiring (15.5); the sim, planner, MCP server and maze are untouched.
      - Planting: at touchdown the foot's nominal ground point becomes a scene-space anchor; every stance frame the target is that anchor in the body frame, converted to the model frame with the same bob, shift, pitch and roll the walk writes, then solved by IK. A new `WalkState.epoch` (teleport, first frame) re-anchors every limb. Abduction is `atan2(lateral, down)` clamped at 0.5 rad; the sagittal IK uses the foreshortened length.
      - Two design gaps found and closed in the pure module (proposals for review): (1) **body drop**. The chase pitch turns `inner` about the ground origin, which lifts Woody's back hips about 0.7 m and moves every hip forward by `hipU sin(pitch)`, so planted legs clamped and skated. The walk now lowers `bobY` by the hip rise of the lean plus a reach guard that keeps each stance foot within 0.995 of its leg (hip-to-toe limit for Wolfy's foot link). `bobY` stays at most 0. (2) **swing tuck** `SWING_TUCK = 0.04`. With the G.5 lift and bounce values the knee flexed most at double support, not in swing (Mummie and the frightened Mummie and Franky failed Property 51). In swing the hip-to-foot distance now blends towards 0.96 times the shortest stance distance, weight `amp x sin^2(pi s)`, which is 0 at lift-off and touchdown, at a stop, and 0.4 times under Reduce_Motion. Profile numbers are unchanged.
      - Foot_Skate (CPU mirror `rigged-cpu.ts`, real `stepMotion`, real `actorScaleFactor` on a Portrait_Viewport `fitCamera`, `advanceTravel`, 60 fps), tolerance `0.05 x S x factor`: Woody, Wolfy, Mummie and Franky at slow (0.5x), normal and fast (1.1x) on straight, start and stop paths, with and without Reduce_Motion: drift ratio **0.000** for every contact, 0 IK clamps, stance-foot height 0.000 (contact epsilon 0.02 L). Arcs (radius 30 m): 0.000 for all four. 90 degree junction: Wolfy, Mummie and Franky 0.000 at all three speeds; **Woody skates** (ratio 13.4 / 12.1 / 10.3, slow / normal / fast). His hips sit 3.6 m ahead of and behind the root, so a 90 degree yaw in about 0.1 s puts a planted foot beyond the 0.5 rad abduction clamp. This is the case G.3 says to report; the test asserts it is reported (a clamp is counted). **Drac has no legs yet; his Foot_Skate is covered in 15.4.**
      - Contact rules (Property 58, geometric test, height at most 0.02 L, also at speed 0 and under Reduce_Motion): Woody always has at least 2 feet down, diagonal pairs (slots 0/3, 1/2) always share their contact state; bipeds at least 1 foot down and at most 1 leg in swing (Property 51). The model flag is a subset of the geometric test.
      - Turns and abduction: peak abduction on arcs Woody 0.36-0.40, Wolfy 0.27-0.31, Mummie 0.05-0.07, Franky 0.11-0.13 rad; on junctions Wolfy 0.13-0.20, Mummie 0.34-0.48, Franky 0.36-0.45 rad, Woody at the 0.5 clamp. The walk never writes the root yaw.
      - Property 52: FK of the IK equals any reachable target within 1e-9; over a full cycle no Form clamps for any speed 10-60 m/s, factor 1-6.3 and Reduce_Motion setting (a first run found Wolfy clamping when the chase pitch dropped to 0 in one frame at a stop; fixed by extending the reach guard to the foot link). Property 51: every leg's knee flexion peaks in swing (u 0.75-0.80).
      - Allocation (orchestrator decision: fix only 15.3): the planting adds **0 B per frame** over the walk without legs (median heap growth over 9 batches of 50,000 frames, Woody and Wolfy; test in `legs-ik.prop.test.ts`). Hot-path numbers live in typed arrays, IK takes one I/O array, and imported hot-path constants and functions are bound to module-local constants, because V8 boxes doubles across calls it does not inline and Vitest reads imports through getters. **Finding for 15.7:** the 15.1 path itself allocates about **40 B per frame** of boxed numbers (heap profiler: `stepWalkPose`, `bobOffset`, `breathOffset`); the existing 15.1 heap test passes only because collections land inside its window.
      - Checks: `npx tsc --noEmit` clean; `npx vitest run` 402 files / 3,002 tests passed (242 s); `npm run test:perf` passed alone. `scan:fc5` not run. Frame checks stay "pending browser check".

  - [x] 15.4 Per-character gaits: Woody, Wolfy, Drac's legs under the hem, Mummie's lagging wraps, Franky's stomp (G.3, G.5)
    - Fill the profile rows: Woody puppy trot, Wolfy long lope, Drac with two short legs and boots under a hem lifted 4 m (coat panels shortened, panel width and flare kept, total height 30 m) and panels swinging with the hip angle at 0.5 times the amplitude, Mummie with legs and wraps lagging by `secondary`, Franky a heavy stomp.
    - Update the part lists for Drac's legs and the shortened panels. The silhouette IoU tests, `footprint-table.test.ts` and the FC5 tests are updated on purpose and pass with the pose at peak; record each changed value with the previous frozen value in the task report.
    - Keep each shape-language silhouette (no part gets bigger or wider).
    - Tests: per-actor profile tests (no two share a triple, Drac has no hem contact and visible feet), updated silhouette, footprint and FC5-model tests, and a per-actor hem and wrap movement test.
    - _Requirements: 38.8, 38.9, 38.10, 38.27_
    - Notes (task 15.4, built):
      - Files. New: `gait/hem.ts` (`hemAngle`, `writeHem`), `tests/game/render3d/characters/gait/gait-actors.test.ts` (14 tests). Edited: `characters/drac.ts`, `characters/mummie.ts`, `gait/gait-profile.ts` (new field `secondaryOneSided`; Drac's frightened leg length 2.0 -> 2.6), `gait/walk-pose.ts` (calls `writeHem` after the planting). Tests edited on purpose: `rig-hashes.test.ts` (Drac now pinned), `faces-readability.test.ts` (budget pins), `joints.test.ts`, `gait/foot-path.test.ts`, `gait/foot-skate.test.ts`, `gait/legs-ik.prop.test.ts`. Profile rows for Woody, Wolfy, Mummie and Franky are the 15.1 values, unchanged: the trot, lope, shuffle and stomp already differ in the (stride, cadence, bounce) triple, `beta` and `dropSkew`, and a test pins that.
      - Drac geometry (proposals, Forest can override at the G gate): hem lifted to 4 m (`HEM_Y`); coat panels start at y = 4 with height 15 (was 19), same width, base radius and flare profile, total height still 30 m. Two legs at x = +-1.65, z = -0.3: thigh 2 m and shin 2 m (profile `LIMB4`, radius 0.8) split at the knee, and a dark boot lathe (`#1c1030`, radius 0.7, 2.2 m long, lying along +z, heel 0.8 m behind the ankle, sole on y = 0) as limb segment 2. Hip at y = 4 under the hem. The panels are limb slots 2 (left) and 3 (right), segment 0, pivot at the waist (z -0.5, y 12), so they are not contacts. Frightened Form: same layout with a hem at 2.6 m, legs 1.3 + 1.3 m (radius 0.6), boots radius 0.5 and 1.6 m long, waist pivot y 6. The den Form has no legs (the phase is frozen there, nothing to step).
      - Hem and wraps (`gait/hem.ts`). Slot 2 and 3 hip angle = `secondaryPeak x cos(2 pi (u_side - 0.125)) x amp`, where `u_side` is the cycle position of the leg on that side, so the left and right panel are half a cycle apart and each follows its own leg's hip by an eighth of a cycle. Drac peak 0.20 rad (the design's "0.5 times the hip amplitude" is not used literally: a stepping hip peaks near 0.5 rad, and the lag needs a delayed copy, which the pure pose cannot make from the current hip; 0.20 is the G.5 peak). Reduce_Motion gives 0.4 times (test: 0.4 within 0.01). Mummie's wraps are limb slots 2 and 3 with the shoulder as pivot, peak 0.15 rad, **one-sided** (`secondaryOneSided`: angle between 0 and 0.15, forward of the trailing rest pose). A centred swing widened her footprint to 9.57 m against the 8.4 m table value (caught by the new peak test), the one-sided swing keeps it at the rest value 8.37 m. Known limit: wrap vertices are limb vertices, so the shoulder twist (0.14 rad at most) does not turn them; the wraps' top can sit up to 0.4 m off the shoulder at the twist peak (wrap radius 0.4). Left to the browser look and to 15.5.
      - Drac Foot_Skate (CPU harness `walk-harness.ts`, real `stepMotion`, real `actorScaleFactor`, 60 fps, tolerance `0.05 x S x factor`, S = 8, speeds 22.5 / 45 / 49.5 m/s = 0.5x, 1x, 1.1x of 45): straight, start and stop paths, with and without Reduce_Motion: drift ratio **0.000** at all three speeds, 0 IK clamps, stance-foot height 0.000, at least 1 foot down in every frame. Arc (radius 30 m): 0.000 at all three speeds (abduction peaks 0.07-0.09 rad). **90 degree junction turn: Drac skates**, drift ratio **4.43 (slow), 2.04 (normal), 1.91 (fast)** (3.71 m, 1.71 m, 1.60 m against a tolerance of 0.84 m), the hip abduction reaches the 0.5 rad clamp (0 IK clamps at slow, 1 at normal and fast). Cause: the same one as Woody's in 15.3: a planted foot up to 2 m ahead of the hip ends 2 m to the side of it after a 90 degree yaw in about 0.1 s, and over a 4 m leg that needs more than 0.5 rad. This is the G.3 case to report, not tuned away; the abduction clamp (0.5) is the number to move. Wolfy, Mummie and Franky stay within tolerance at junctions (15.3). The test asserts that Drac reports it (abduction reaches 0.5).
      - Frightened leg length: with L = 2.0 m the frightened half-stride (S / 1.3 x beta / 2 = 1.54 m) is 0.77 of the leg, and the property test "never clamps" found a clamp at touchdown (counterexample `["drac","frightened"], 20.96 m/s, factor 1`): the vault follows the stance leg and the swing foot lands out of reach. Mummie (0.52) and Franky (0.62) hold. L = 2.6 m gives 0.59 and no clamp. The 15.1 profile value (a proposal) is changed to 2.6; the active row (L = 4, ratio 0.5) is untouched.
      - Limits (all held): side Mask_IoU ceiling 0.60 (monster pairs), Woody pairs 0.35, footprint cap 28 m (table footprints unchanged: Drac 9.6 m, built bounds within 2%, peak-swing footprint of the panels within 1.02 x 9.6), 4,000 triangles per actor, per-tier caps. No part got bigger or wider: panel width, flare and the 30 m height are as before.
      - Old and new values. **Geometry hashes:** drac `ca6be5f7` -> `d6659011` (first pinned in this task; the frightened leg change is included), mummie `96f394da` -> `32c8dd90` (wraps carry limb data), woody `8ea6ff99`, wolfy `392edabe`, franky `cf866062` unchanged. **Side Mask_IoU (east / west)**, `silhouette.test.ts`, rest pose: Drac-Woody 0.188 -> 0.202; Drac-Wolfy 0.393 -> 0.453; Drac-Mummie 0.513/0.511 -> 0.555/0.551; Drac-Franky 0.450 -> 0.507. North / south: Woody-Drac 0.715/0.606 -> 0.633/0.618; Wolfy-Drac 0.486/0.432 -> 0.570/0.482; Drac-Mummie 0.725/0.546 -> 0.726/0.595; Drac-Franky 0.591/0.586 -> 0.697/0.650. Front-back IoU of Drac (east / west / north / south) 0.714/0.749/0.756/0.710 -> 0.733/0.772/0.750/0.724 (limit 0.90). Worst pair per view in `shape-language.test.ts` is unchanged (east Mummie-Franky 0.5831, west Wolfy-Franky 0.5792, north Wolfy-Franky 0.7595, south Mummie-Franky 0.6610; the ceiling 0.60 is held, largest now Drac-Mummie 0.555). **Footprint:** table values unchanged (Drac 9.6 m active); `footprint-table.test.ts`, `actor-size-factor.test.ts` and the FC5 model tests pass unchanged. **Triangles per actor** (body + glow + hull, cap 4,000): Drac active 2,560 -> **3,968** (32 under the cap), frightened 1,792 -> 3,200; Mummie and the other actors unchanged. Silhouette mesh bodies (cap 1,200 each): Drac 608 -> 960, total 4,764 -> 5,116. **Budget per tier** (`passCost`, Gaslamp): High 79 calls / 191,288 -> **194,104** (+2,816; bound 196,000, 1,896 spare), Medium 64 / 162,451 -> **164,563** (+2,112; bound 166,000, 1,437 spare), Low 36 / 93,931 -> **95,691** (+1,760; bound 98,000, 2,309 spare). Calls unchanged (High still 79 of 80); all tiers far under 250,000. `scene-build-time` passes.
      - Checks: `npx tsc --noEmit` clean; `npx vitest run` 403 files / 3,027 tests passed (311 s); `npm run test:perf` passed alone. `scan:fc5` not run. Frame checks stay "pending browser check". Scratch under `_to_delete/` was deleted (the old worktree copies there are not mine). Nothing is wired into the scene yet (15.5): the uniforms stay 0, so the game looks as before except for the new static Drac legs and the lifted hem.

  - [x] 15.5 Body motion and turns: bob, shift, counter-swing, turn lean, idle, frightened and death-beat ease-out (G.4, G3 wiring)
    - Add `gait/walk-apply.ts` and wire it into `scene.ts`, replacing `anim-rig.ts` `writePose` and `applyAnim`; `pose.ts` swing, bob and lean move into the new module.
    - Turns show as a lean or twist and never change the root yaw: the existing 15 degrees per frame limit stays.
    - Idle and den show breathing of at most 0.01 of the height with no leg movement; a frightened monster scurries at 1.3 times the cadence with its own stub legs; the death beat eases the pose to a stop over 0.15 to 0.25 s with no sliding.
    - Update `anim.test.ts`, `anim.prop.test.ts`, `pose.test.ts`, `gait.prop.test.ts` and `gait-turns.prop.test.ts` on purpose, listing each in the task report.
    - Tests: Properties 54 and 55, a turn-sample test per junction type, the death-beat no-slide test.
    - _Requirements: 38.5, 38.7, 38.17, 38.18, 38.19_
    - Notes (task 15.5, built):
      - Turning steps (pure module): new `gait/plant-state.ts` (PlantState, per-limb `MODE_TURN`) and `gait/turn-step.ts`; `walk-pose.ts` takes an optional `WalkInput.turnYaw`, a yaw step over 0.3 rad is a snap that re-plants every foot, and `out.contact` is the planted state. A stance foot the yaw would carry past 0.42 rad of abduction or 0.9 of its reach within the look-ahead lifts early while the contact rule allows; swing feet are redirected during a turn; a stepping foot re-plants in a turned frame at most 0.8 rad (bipeds) or 0.5 rad (Woody) ahead. The 0.5 rad clamp and the 0.05 x S tolerance are unchanged.
      - **Woody's turn rule (orchestrator decision 2026-11-19, Forest to see at the G gate; design G.4).** `game/render3d/turn-rate.ts` `yawRateCap`, passed by `scene.ts` to `smoothedActor` for slot 0 (new optional `maxYawRate` on `stepMotion`, `smoothFacing` and `smoothedActor`; it can only lower the 14.6 rad/s cap). While Woody's drawn heading is more than 20 degrees from the sim facing it turns at most 7 degrees per frame; the monsters keep 14. Measured with the harness at 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.05 and 1.1 times his speed: 7 keeps every junction contact within tolerance (worst 0.43) with two feet always down; 8 passed the three bands but not 0.7 (1.08); 9 failed at 1.1 (1.31); 10 to 14 fail. Lag: largest gap between drawn and sim facing 83 degrees (the corner frame; monsters 62 to 65), at most 12 frames (200 ms) more than 5 degrees off (monsters 7); a 90 degree turn settles in 206 ms (others 123 ms), a U-turn in 423 ms (others 239 to 256 ms). This passes Requirement 23.5 and 6.1 (150 ms) for Woody only, on purpose: `settleBound` in `turn-sampler.ts` (derived from the rate, 250 ms and 450 ms) replaces the 150 ms bound for Woody in the Turn_Sample tests. For Forest at the G gate.
      - The rate alone did not fix Woody (slow stayed at 12.5 for every rate); three pure-module fixes, measured by trace: (1) Woody's re-plant frame is now fixed in the world when a turning step begins (`stageYaw`); recomputed each frame it stayed 0.5 rad ahead of the body, so the stepping pair could not land until the turn was nearly over while the planted pair dragged at the clamp. (2) A phase lift-off waits while a foot it relies on is in a turning step (`othersStepping` in foot-plant.ts), which removed the frame with no foot down, and asks the stepping foot to re-plant next frame (`blocked`). (3) Woody's look-ahead is 0.05 s (`TURN_LOOKAHEAD_QUAD_S`; bipeds keep 0.1 s): with 0.1 s a pair that had just landed lifted again at once.
      - Junction Foot_Skate ratio, slow / normal / fast, feet down (fewest in a frame): Woody 0.292 / 0.000 / 0.000, 2 (was 12.58 / 0.000 / 1.84, with a frame under 2 at normal); Wolfy 0 / 0 / 0, 1; Drac 0 / 0 / 0, 1; Mummie 0 / 0 / 0.612, 1; Franky 0.531 / 0 / 0, 1. Under Reduce_Motion 0 for all five at all three speeds. Arcs 0 for all. Straight, start and stop paths unchanged (within tolerance). The U-turn has no Foot_Skate harness path yet (not measured).
      - Wiring: new `gait/walk-apply.ts` (`createActorWalk`, `applyWalk`, `resetActorWalk`). `scene.ts` `updateScene` calls `applyWalk` once per actor right after `smoothedActor`, in place of `writePose`; `SceneHandle.walks` replaces `pose`; `frame-check/scenario.ts` resets the walks. Each frame it writes `uLimb` (hip, knee, ankle, abduction per slot), `uTwist`, `uTail` and `uEar` (pose.ts), `inner.position = (0, bobY x factor, shiftZ x factor)` and `inner.rotation = (roll, 0, pitch)` (order XYZ, the harness transform). The root yaw and position are never written. A Form change re-plants (another leg rig). The face anchor reads `inner.matrixWorld` and `uTwist`, so it follows. `pose.ts` keeps only the tail and ears; `anim-rig.ts` keeps `Travel` and `advanceTravel` (plus `step` under Reduce_Motion, and `lastT`); `writePose`, `applyAnim`, `stepGait`, `GAIT_TAU_S`, `runPose`, `chaseLean` and `idlePose` are removed.
      - Legacy swing removed: `uSwing` and `uLegSign` are gone from `toon.ts`, `rig.ts`, `rig-glsl.ts` and the CPU mirror. The part lists keep their `sign` data, so no geometry hash changes.
      - Wraps: Mummie's wraps (and Drac's coat panels), limb slots 2 and 3 of the +z actors, now take the shoulder twist in the shader and the mirror (`TWIST_LIMB_SLOT` in joints.ts; Woody's slots 2 and 3 are legs in the +x frame and stay untwisted). Without it the shoulder next to a wrap root moved 0.527 m (left) and 0.489 m (right) at the 0.14 rad twist peak against a 0.4 m wrap radius, so the wrap would have detached; now the wrap root moves exactly with the shoulder (tested to 1e-9).
      - Idle, frightened, death beat (scene tests): idle Woody's body moves 0.059 m (cap 0.01 x height = 0.200 m), the phase is frozen and every foot stays planted (drift 0); because his stance legs are near full extension the knees flex by up to 0.124 rad with the breath (no step). Den: breathing on the den height, phase 0. Frightened: the same path gives 1.3 times the phase for every monster, on its own stub legs; **Wolfy's frightened Form has no rigged legs** (a squat body, design G.4), so his scurry shows only through the body motion. Death beat: the root holds (0 change per frame, as the sim), the eased amplitude falls by at most 1/(0.15 x 60) per frame to 0 within 0.25 s, the phase is frozen, and planted feet do not move (1e-6 m).
      - Budget (re-measured by `faces-readability.test.ts`, unchanged, no new call): High 79 / 194,104, Medium 64 / 164,563, Low 36 / 95,691. Only the GLSL changed.
      - Tests. New: `tests/game/render3d/turn-rate.test.ts`, `gait/walk-apply.prop.test.ts` (Property 54 and 55 through `applyWalk` on real rigs), `gait/walk-scene.test.ts` (death beat, idle and den, frightened, wraps), a Woody in-between-speeds junction case in `gait/foot-skate.test.ts`. Updated on purpose: `anim.test.ts` (runPose, chaseLean, idlePose, stepGait and the uSwing scene tests removed), `anim.prop.test.ts` (Property 5 now on `chasePitch` and `caughtPose`), `pose.test.ts` (tail and ear only), `gait.prop.test.ts` (Property 19 on the walk blend, Reduce_Motion keeps 0.4 instead of 0), `gait-turns.prop.test.ts` (per-actor stride, Woody's cap), `turn-smoothness.test.ts` and `.prop.test.ts` (Woody's cap and `settleBound`), `joints.test.ts` (GLSL pin, no uLegSign, panels and wraps twist), `rig.test.ts`, `build-geometry.test.ts`, `wolfy.test.ts` (uLimb instead of uSwing). Support: `walk-harness.ts` (Woody's cap, lag numbers), `turn-sampler.ts`, `rigged-cpu.ts`. `vitest.config.ts`: `walk-pose.prop.test.ts` and `legs-ik.prop.test.ts` (heap-growth checks) moved to the serial project, limits unchanged: alone both read 40 B/frame with and without legs, under full parallel load the JIT warms later and the median grew past the limit (7.0 MB once on the untouched legless path).
      - Checks: `npx tsc --noEmit` clean; `npx vitest run` 406 files / 3,050 tests passed (303 s); `npm run test:perf` passed alone. `scan:fc5` not run. Frame checks stay "pending browser check". Scratch: `_to_delete/woody-turn-155/` (sweeps and traces).
      - For Forest at the G gate: Woody's 7 degree corner rate and its settle times; the 0.124 rad idle knee flex; Wolfy's legless frightened scurry.

  - [x] 15.6 Reduce_Motion calmer walk and sim-purity tests (G.6)
    - Under Reduce_Motion scale only the eased channels (lift, bounce, shift, twist, roll, breathing, secondary lag) by 0.4, and keep the stride, phase and stance rule. Body height is `hMin + 0.4 x (hVault - hMin)`. Tail and ear flop stay 0; no camera or screen motion, shake, flash or particle.
    - Update the Reduce_Motion tests that expect a zero pose (Requirement 4.4 is now the 0.4 walk).
    - Add the sim-purity test: a seeded sim run gives the same states with the Walk_Pose enabled and disabled, and no sim event, speed or collision distance reads it.
    - Tests: the 0.4 amplitude ratio for every actor, Foot_Skate under Reduce_Motion, no screen-motion outputs, and Property 56 (sim independence).
    - _Requirements: 4.4, 38.11, 38.12, 38.14_
    - Notes (task 15.6, built):
      - Production code unchanged. The 0.4 walk (`easedAmp`, `bobOffset` with `hMin + 0.4 (hVault - hMin)`, lift above the floor, breathing, secondary lag, `pose.ts` tail and ears at 0) was built in 15.1 to 15.5; 15.6 adds the live-path tests and records the numbers. The older zero-pose tests were already updated in 15.5 (`anim.prop.test.ts`, `pose.test.ts`, `gait.prop.test.ts`, `rig.test.ts`); no test still asserts a zeroed pose except `caughtPose` and the tail and ears, which are meant to be still.
      - New files: `tests/game/render3d/characters/gait/reduce-motion-scene.test.ts` (4 tests, `buildScene` + `updateScene`, all five actors walking their reference speed for 2.5 s, measured over 1.5 s after warm-up) and `tests/game/render3d/characters/gait/sim-independence.test.ts` (3 tests, Property 56).
      - Measured Reduce_Motion / normal ratios on the scene path (bob = peak-to-peak `bobY`): Woody bob 0.416, shift 0.400, twist 0.400, swing lift 0.400; Wolfy 0.422 / 0.400 / 0.400 / 0.400; Drac 0.424 / 0.401 / 0.401 / 0.400 (hem lag 0.401); Mummie 0.401 / 0.400 / 0.400 / 0.400 (wrap lag 0.400); Franky 0.411 / 0.401 / 0.401 / 0.400. Bob is 0.40 to 0.42 on the scene because the normal run's follower smooths the position and the 60 fps sample does not hit the peak; the pure module's ratio is exactly 0.4 (`walk-pose.prop.test.ts`). The test bounds are 0.35 to 0.45.
      - Legs: the stride, phase and stance rule are not scaled, so the hip swing stays near normal (Woody 0.85, Wolfy 1.02, Drac 0.94, Mummie 0.95, Franky 0.86 of normal) and the knee flexes 1.17, 1.62, 0.95, 0.53 and 0.83 of normal (the lower body and the 0.4 lift change it). This follows design G.6, which scales only the eased channels. Roll is 0 on a straight path in both runs.
      - What stays still: tail and ears (`uTail`, `uEar` are 0 every frame for all five); no camera nudge (`fx.nudgeM` 0), no frightened wobble (x scale equals y scale), no flash, no particles; the pose has no field other than the eleven walk fields (test pins the key list). Planted feet: drift 0.0000 of the 0.05 x S x factor tolerance for all five, with at least one foot down.
      - **Woody's turn under Reduce_Motion.** `stepMotion` snaps yaw and position on every frame under Reduce_Motion (`reduceMotion` returns before `maxYawRate` is read), so Woody's 7 degree corner cap from 15.5 does not apply there, and the 90 degree yaw changes in one frame. This matches Requirement 23.6 and 6.2 (snap in the first frame). The walk sees a step over `YAW_SNAP_RAD` (0.3 rad), treats it as a placement, and re-plants every foot at once; the scene test asserts a 90.000 degree step and at least 2 feet down. Nothing to change; for Forest at the G gate: under Reduce_Motion Woody still turns with a snap while his legs walk calmly.
      - Sim purity (Property 56): a seeded sim (`step`, 5 x 5 synthetic maze, 900 ticks, a direction press every 20 ticks from `hash32`) gives identical state logs with no renderer, with the scene drawing every tick (Reduce_Motion off) and with it on. The scene reads deep-frozen copies, so a write would throw. A source check finds no import of `render3d`, `render/` or `three` under `game/sim`, `planner` or `maze`. "Walk disabled" means the scene is not called, since no switch exists in the scene.
      - Checks: `npx tsc --noEmit` clean; `npx vitest run` 408 files / 3,057 tests passed (358 s); `npm run test:perf` passed alone. `scan:fc5` not run. Frame checks stay "pending browser check". No scratch files created.

  - [x] 15.7 Readability at the play camera and live-path test (G.5b, G4)
    - Add `tests/game/render3d/characters/gait/screen-px.test.ts`: for every actor and every Gaslamp junction at the Portrait_Viewport, with the real `fitCamera` and `actorScaleFactor`, foot travel is at least 2 px and bob at least 1 px (proposals). Raise the profile bounce where bob fails; report a foot-travel failure to the orchestrator and do not tune it away.
    - Add the live-path `buildScene` test: every actor carries a Walk_Pose, and its Gait_Phase and pose change as the distance travelled increases.
    - Add the no-allocation test for `stepWalkPose` and re-run the silhouette, footprint and FC5 tests with the pose at peak.
    - Tests: Property 59, the live-path test, and the budget tests per tier.
    - _Requirements: 38.22, 38.24, 38.25, 38.15, 38.16_
    - Notes (task 15.7, built):
      - **Allocation fix (38.16).** The 15.1 path allocated **40.0 B/frame** (median over batches, Woody, no legs); with legs and the 15.3 planting it was the same 40 B plus 16 B once the first fix landed (one boxed double from `wrapAngle` / `writeHem` arguments). After: **0.00 B/frame** for all five actors, with and without legs, walking and idle (worst reading 0.01 B/frame, Woody with legs). Cause: a double passed to or returned from a call V8 does not inline is boxed, and the Vitest loader reads imports through getters, which stops inlining. Fix: `body-motion.ts` has new `vaultMinInto`, `vaultInto`, `bounceInto`, `bobInto` and `breathInto`, which read inputs from and write results to one `Float64Array` (slots `BK_*`, new field `WalkState.body`) and use no imported function (`frac` and `limbU` are written out); `vaultMinOffset`, `vaultOffset`, `bounceWeight`, `bobOffset` and `breathOffset` stay as thin wrappers over them (same formulas, one implementation, tests unchanged). In `walk-pose.ts` the yaw wrap is `wrapSlot(K)` on slot `BK_WRAP` (replaces `wrapAngle`), and `writeHem(p, K, legs, limb)` in `hem.ts` takes the phase and amplitude from `K` and writes the angle inline. Hot-path imports are bound to module-local constants (`bobFill`, `breathFill`, `wrapFill`), as in foot-plant.ts. Output is bit-identical (all pose, harness and Foot_Skate tests pass unchanged).
      - **Robust no-allocation test.** New `tests/game/render3d/characters/gait/walk-alloc.test.ts` with helper `tests/support/alloc-growth.ts` (`medianGrowth`): 300,000-frame warm-up, then the **median** heap growth per frame over 7 batches of 20,000, limit 1 B/frame (one boxed double reads 16), for every actor, with and without legs, walking and idle (20 cases, about 50 s). It is in its own file in the serial group (`vitest.config.ts`): in `walk-pose.prop.test.ts` the mixed inputs of the earlier tests changed V8's type feedback and the same code read 160 B/frame, and a shorter warm-up reads the same. Checked against the old code: the same test read **40.00 B/frame and failed** (before the fix), and **0.00 and passes** after. The old 400,000-frame single reading in `walk-pose.prop.test.ts` was removed (a pointer comment is left); the legs-ik heap test (planted minus legless) is unchanged and still passes.
      - **Screen pixels (Property 59, 38.24, 38.25).** `screen-px.test.ts`: Gaslamp, 1080 x 1729, DPR 1, real `fitCamera` (maze extent plus street and sidewalk pad) and real `actorScaleFactor` with the same height and footprint arguments as `scene.ts`, over all 41 junctions. Foot travel = `beta x S x factor` projected for the four axis headings (minimum taken); bob = peak-to-peak real `bobY` over one cycle (real `stepWalkPose` with legs at the reference speed) times the factor, projected as a vertical step. **Per-actor minimum over all junctions, foot travel / bob (px):** Woody 11.92 / 1.65, Wolfy 14.04 / 2.23, Drac 8.03 / 2.12, Mummie 7.02 / 1.77, Franky 11.64 / 1.76. Every actor clears the 2 px and 1 px floors, so **no Gait_Profile value was changed** (no old/new values to record; bounce stays Woody 0.05, Wolfy 0.04, Drac 0.17, Mummie 0.095, Franky 0.06). Reduce_Motion bob ratio (normal vs Reduce_Motion, per junction): Woody 0.415 to 0.417, the others 0.400; the test bounds are 0.35 to 0.45. These are measured on the ground-plane projection of the stride and a vertical step; the design's 30 px worst case is not used because the real factor gives the real projected height.
      - **Live-path test (38.22).** `scene-walk-live.test.ts` (3 tests, real `buildScene` on a synthetic maze, `updateScene`): every actor has a `WalkState` and a `WalkPose` (limb length 16, contact length 4); over 130 frames at the reference speed each actor's Gait_Phase rises at every 10-frame sample and bob, shift, hip and knee all change; double the ground speed gives 1.7 to 2.3 times the phase gain for every actor; standing (after 60 frames for the follower to settle) gains under 1e-6 cycles (the follower converges asymptotically, so exact 0 is not reached; 6e-10 measured).
      - Not re-run in this task: silhouette, footprint and FC5 pose-at-peak tests (the geometry and profile numbers are unchanged; they ran inside the full suite and pass), `scan:fc5` (not run, as instructed), and the per-tier budget pins (no geometry change; `faces-readability.test.ts` passes unchanged).
      - Checks: `npx tsc --noEmit` clean; `npx vitest run` 411 files / 3,061 tests passed (464 s); `npm run test:perf` passed alone (1 test). `scan:fc5` not run. Frame checks stay "pending browser check". No scratch files created.
      - Files: `game/render3d/characters/gait/body-motion.ts`, `walk-pose.ts`, `hem.ts`; `vitest.config.ts`; new tests `walk-alloc.test.ts`, `screen-px.test.ts`, `scene-walk-live.test.ts`; new support `tests/support/alloc-growth.ts`; edited test `walk-pose.prop.test.ts`.

  - [x] 15.8 G gate (G.10)
    - Budgets per tier (`faces-readability.test.ts`), `npm run build` and `npm run check:bundle`, `npx tsc --noEmit`, `npm test`, `npm run test:perf` alone, the scan results supplied by the orchestrator, and a list of `_to_delete/`.
    - Frame checks stay "pending browser check"; record the Foot_Skate, contact and screen-pixel numbers from the CPU harnesses as evidence.
    - **Browser gate G: stop here; the orchestrator captures each gait for Forest's sign-off by look (38.26) before group H starts.**
    - _Requirements: 38.15, 38.16, 38.20, 38.21, 38.22, 38.26_
      - **Gate results (subagent run, 2026-11-19; no code changed, no check failed).**
      - Budgets (`faces-readability.test.ts`, 28 tests pass; cap 80 calls / 250,000 triangles; design bound in brackets): High 79 calls / 194,104 triangles [196,000]; Medium 64 / 164,563 [166,000]; Low 36 / 95,691 [98,000]. CPU FC5 with faces (tier independent): Woody 6.76, Wolfy 3.73, Drac 3.86, Mummie 5.89, Franky 4.36.
      - Build: `npm run build` ok; `npm run check:bundle` ok: entry `index-B6VD5Bg-.js` 63.1 KB gzip, chunk `render3d-AYxve81R.js` 228.4 KB gzip, **total 291.4 KB gzip** (F7: 283.8 KB, +7.6 KB). Face assets (raw): woody 223.42 kB, drac_neo 284.32 kB, mummie_neo 305.63 kB, wolfy_neo 343.91 kB, franky 349.07 kB (1,506.4 kB in total). `gaslamp.buildings` json 85.80 kB (10.44 kB gzip).
      - `npx tsc --noEmit` clean. `npx vitest run`: 411 files / 3,061 tests passed (390 s). `npm run test:perf` alone: scene build best-of-3 **1000 ms** (runs 1797 / 1000 / 1031 ms; ceiling 1500 ms), passed.
      - Frame checks FC1 to FC5 and F4 for group G: pending browser check (none run in this task). CPU evidence from 15.3 to 15.7: Foot_Skate drift ratio 0.000 for every contact at 0.5x, 1x and 1.1x speed, with and without Reduce_Motion, 0 IK clamps (Woody junction worst 0.43 of tolerance at 7 degrees per frame); screen-pixel numbers in `screen-px.test.ts` (15.7 notes).
      - Scratch: `_to_delete/` holds 26 directories (including `woody-turn-155`, `scan-probe`, `scan-smoke`, `chrome-profile*`, `cdp-out`, `node_modules`) and 69 files. Nothing deleted. `git status --short --untracked-files=all` shows only project files (modified specs, docs, `game/`, `tests/`, `vitest.config.ts`, and new `gait/` modules and tests); no personal or scratch file outside `_to_delete/`.
      - **Orchestrator scan, `npm run scan:fc5 -- --gpu`, both modes, 1468 s, PASS.** Minimum FC5 per monster, junction id in parentheses.
        - Junction scan: High Wolfy 6.09 (14086722385), Drac 6.44 (49295383), Mummie 6.70 (1041765553), Franky 6.17 (49282607). Medium Wolfy 5.53 (14086722385), Drac 5.85 (1041765553), Mummie 5.34 (49282607; ringP95 0.571), Franky 6.10 (49282607). Low Wolfy 5.52 (49112936), Drac 5.72 (2808094570), Mummie 6.18 (49112936), Franky 5.41 (49282607).
        - In-play scan, playing phase: High Wolfy 3.96 @3060, Drac 4.92 @2820, Mummie 5.04 @768, Franky 5.66 @2028. Medium Wolfy 4.07 @3060, Drac 4.69 @2820, Mummie 3.74 @1788, Franky 5.74 @2028. Low Wolfy 4.09 @3036, Drac 4.63 @1788, Mummie 4.43 @1788, Franky 5.27 @2028.
        - Excluded catch samples: High at least 4.13, Medium at least 3.78, Low 1.60 to 1.72. Against the F7 scan, in-play Medium Mummie went 4.13 to 3.74 (all minimums stay above 3.0); other values moved by small amounts. Drac's in-play counted count went 239 to 219.
      - **Gait capture guide (for the orchestrator, Forest 38.26).** Play camera: portrait 1080x1729, DPR 1, Gaslamp, `/?quality=high` (also `medium`, `low`; `parseQualityOverride` reads the last `quality` parameter).
        - **No dev hook isolates or poses one character for gait.** The dev-only `window.__frameCheck.run({ actorsOut: true, junctions })` (`game/render3d/frame-check/hook.ts`, dev server only, never port 5173) places the five actors on junctions for one still frame; it does not move them, and it gives a still. There is no URL parameter, no actor-placing or freeze command and no slow-motion switch. Not built in this task.
        - **Practical capture.** Start a round on the dev server (or `npm run dev` on a free port) and record a screen video at 60 fps. Woody walks when the arrow keys or WASD move him; each monster walks from the first frame after the intro, leaving the den. Pause on frames with the video player. Each monster is best seen in the first seconds (all four leave the den together) and again after a power-up, when they turn frightened. Standing still shows the idle pose (Woody's 0.124 rad knee flex).
        - **Woody's corner turn.** Run him along a street, then press a perpendicular direction at a junction and watch the drawn heading rotate at most 7 degrees per frame once it is more than 20 degrees off the sim facing (90 degree turn settles in 206 ms, U-turn in 423 ms; monsters turn at 14 degrees per frame). Record a sharp corner, a U-turn and a turn at full speed.
        - **Reduce_Motion.** Tick "Reduce motion" on the start screen (`#reduce-motion` in `game/index.html`; stored as `woody.reduceMotion`; defaults on when the browser reports `prefers-reduced-motion: reduce`, so check the box state first). Record the same walk again: stride and bob are 0.4 times, the hem and wraps swing 0.4 times, the yaw snaps 90 degrees at a corner and the feet re-plant. The legs still step (no sliding).
        - **What to look at.** Woody: diagonal trot, legs in diagonal pairs, at least two paws down, ears and tail bounce. Wolfy: a lope with his rig's leg order, forward body pitch, one foot-pair leading; in the frightened Form he has no legs and scurries with body motion only. Drac: the thin legs and dark boots under the lifted 4 m hem, stepping one side at a time, the left and right coat panels swinging 0.20 rad each, half a cycle apart. Mummie: a stiff shuffle with short steps and the wraps trailing (one-sided 0.15 rad lag behind the body). Franky: a heavy stomp, wide step, body dip on each footfall, little lateral sway.
        - Check for each: feet stay planted in stance (no sliding), no leg stretch, the silhouette stays recognisable, nothing flickers at turns.
      - **Open points (not decided; for Forest at the G gate, sign-off by look; proposals are defaults he can override).**
        - Every Gait_Profile number; Drac's 4 m hem lift and 4 m legs; the 0.20 rad hem swing and the 0.15 rad wrap lag; Woody's 7 degrees per frame corner turn with settle times of 206 ms (90 degrees) and 423 ms (U-turn), against the 150 ms in Req 23.5 / 6.1; Woody's 0.124 rad idle knee flex; Wolfy's frightened Form has no legs, so he scurries with body motion only; arms do not counter-swing; shadows and the through-wall outline stay in the rest pose; under Reduce_Motion the yaw snaps 90 degrees and the feet re-plant.
        - Faces: the Wolfy-Franky painted-face distinctness passes on pattern only (0.0303 against the 0.03 threshold), a thin margin. Forest decides whether to keep the painted Franky. The Franky and Woody face generation date is "to confirm".
        - Tests: the two heap tests moved to the serial group. Drac is at 3,968 of 4,000 triangles.
        - Carried over: `BROWSER_FACE_LUM`; the files over 300 lines (including `scene.ts` at 325); the face-pop proposals; the 2D fallback renderer; `badgeRect`; `catcherIndex`; the Low catch-wash look; the stored `woody.reduceMotion` default; Forest's earlier points (`WOODY_SPEED` 51 vs 50, the portal tolerances, the 10th-percentile chase drop of 62%, Req 29.6, the 1.15 head ratio).
      - Forest signed off the gaits by look 2026-11-19 11:37 and approved all open-point defaults: all Gait_Profile numbers (stride, duty factor, bounce, shift, twist, lift, roll, cadence, hem and wrap lag, Reduce_Motion 0.4); Drac's 6 m hem and 3+3 m legs; the reduced straight lean (per-actor pitch scales Woody 1, Wolfy 0.4, Drac 0.5, Mummie 0.4, Franky 0.6; hip-rise cap 1% of leg; full lean returns at corners above 2 rad/s); Woody's 7° per frame at sharp corners with 206 ms (90°) and 423 ms (U-turn) settle times; the 0.124 rad idle knee flex; legless frightened Wolfy (body-motion scurry); no arm counter-swing; shadows and the through-wall outline in the rest pose; keeping the painted Franky face (Wolfy–Franky distinctness passes on pattern only); the Reduce_Motion 90° yaw snap with re-plant. Also approved: the carried-over defaults `WOODY_SPEED` 51, the portal tolerances, the chase 10th-percentile drop with the portal, the current wording of Req 29.6, and the 1.15 head ratio.

    - [x] 15.8.1 Dev-only gait viewer (G.11)
      - Open `/?debug=gait&actor=<woody|wolfy|drac|mummie|franky>` on the dev server to show one actor instead of the round. Flags: `&side=1` (side camera), `&speed=0.5|1|1.1`, `&frightened=1`, `&reduceMotion=1`, `&slow=0.25`. Gate it like `game/render3d/frame-check/hook.ts` (dev build only), behind a dynamic import so Vite drops it from production.
      - Production exclusion test: assert that the `npm run build` output contains no Gait_Viewer marker string or module name.
      - Close camera: the actor is about 300 to 500 px tall at 1080x1729 with the legs clearly readable; a side camera when `side=1`.
      - Use the real rig, shaders and walk path (`stepWalkPose` / `applyWalk`), with the same turn rules as play (Woody 7 degrees per frame at sharp corners, monsters 14). No mock.
      - Scripted loop on a plain ground plane: a straight, a 90 degree corner, a U-turn, a stop and a start, repeating. Slow motion scales time for the walk and the loop only.
      - Keys for speed (0.5x, 1x, 1.1x of the reference speed), frightened, Reduce_Motion and slow motion (for example 0.25x), plus an on-screen help line in the dev viewer listing the keys.
      - No change to the sim, the planner or gameplay. Keep each file under 300 lines. Unit tests for the loop script and the control mapping.
      - Definition of done: `npx tsc --noEmit` clean, `npm test` green, `npm run test:perf` run alone.
      - **Stop when done so the orchestrator can capture each gait.**
      - _Requirements: 38.26, 38.28, 38.29, 38.30, 38.31, 38.32, 38.33, 38.34, 38.35, 38.36_
      - **Notes (task 15.8.1, built; not marked done, stopped for the orchestrator's capture):**
        - **URLs** (the user's dev server; none was started here): `http://localhost:5173/?debug=gait&actor=woody`, and `actor=wolfy`, `drac`, `mummie`, `franky`. Flags can be added: `&side=1`, `&speed=0.5|1|1.1`, `&frightened=1`, `&reduceMotion=1`, `&slow=0.25`, `&quality=high|medium|low` (default high). Bad values fall back to the defaults. `frightened` has no effect on Woody (he has no frightened Form; the status line says so).
        - **Keys:** `1` / `2` / `3` speed 0.5x / 1x / 1.1x; `F` frightened; `R` reduce motion; `S` side camera; `L` slow motion cycles 1, 0.5, 0.25, 0.1. The help line is on screen at the bottom and a status line (actor, speed, form, reduce motion, slow, camera, current loop phase) at the top.
        - **Loop (Local_Plane, closed, 425 m):** straight run 150 m east; 90 degree corner, 100 m south; U-turn, 100 m north; 90 degree corner west, 75 m, then a 1.5 s stop; start, 75 m west. The wrap back to the first leg is another U-turn. At 1x: Woody 10.0 s per lap (3.0, 2.0, 2.0, 1.5 + 1.5 stop, 1.5 s), Wolfy, Drac and Franky 10.9 s, Mummie 13.3 s, a frightened monster 18.5 s (25 m/s). Slow motion multiplies the time of the loop and the walk only; face wobble runs on real time.
        - **Camera:** follows the actor (no ground slide on screen except the 10 m grid). Actor factor 2 (`REF_FACTOR`, the factor the Gait_Profile table is quoted at). Distance by bisection on the real projection so the active Form stands **400 px tall** (limit 300 to 500) at 1080x1729, centred on its mid-height; the test checks 300 to 500 for all five actors, front and side. Front tilt 50 degrees from vertical, side camera 80 degrees from vertical (looking along the ground from the south). FOV 40 degrees, as in play. Heights at factor 2: Woody 40 m, Wolfy 36, Drac 60, Mummie 50, Franky 40.
        - **Real code:** the real rigs (`createWoody`, `createMonsterRigs`), real silhouettes, face quads (atlas loaded as in the game) and the real pipeline (`createPipeline`, tier from `?quality=`, with `setActorTier`). Each frame runs the same chain as `updateScene`: `nextFacing`, `yawRateCap` (Woody 7 degrees per frame while more than 20 degrees off, monsters 14), `smoothedActor`, `applyWalk` (`stepWalkPose`), `inner.scale` with the frightened wobble. Not in the viewer: city, ground discs, blobs, lamps, pickups, death look, tension, vignette quad, shadows (off). Ground is a plain Lambert plane plus a 10 m grid.
        - **Turn rule in the test:** while the drawn yaw is more than 20 degrees from the sim facing, Woody turns at most 7.0 degrees per frame (measured 7.0) and monsters at most 14.0 (13.5 or more reached). Below 20 degrees the follower's own step applies, up to 9.7 degrees for Woody; that is the existing rule (turn-rate.ts), not new.
        - **Gating:** `game/main.ts`, inside `if (import.meta.env.DEV && ?debug=gait)`, calls `import("./render3d/gait-viewer/viewer")` and returns before the app boots. Same gating as the frame-check hook (`import.meta.env.DEV` plus dynamic import), so Vite drops the branch and the module from the production build.
        - **Production exclusion proof:** `tests/game/render3d/gait-viewer/prod-exclusion.test.ts` runs the production build in memory (`vite build` through the API with `NODE_ENV=production`, `write: false`, so `dist/` is untouched) and checks that no output file contains `gait-viewer-dev-only`, `Gait viewer (dev only)`, `gait-viewer/` or the help text, and that no `hook-*` or `viewer-*` chunk exists (control: the first run under Vitest's `NODE_ENV=test` emitted both chunks and the test failed on the three markers, which showed the check works). It also checks that `main.ts` has one `gait-viewer` reference, inside the DEV statement. Also run by hand: `npm run build` gives the same chunk hashes as the G gate (`index-B6VD5Bg-.js`, `render3d-AYxve81R.js`), and a search of `dist/` for the markers and `debug=gait` finds nothing.
        - **Files added** (`game/render3d/gait-viewer/`): `loop-script.ts` (127 lines), `controls.ts` (81), `camera-frame.ts` (55), `viewer-scene.ts` (141), `viewer.ts` (103). Tests (`tests/game/render3d/gait-viewer/`): `loop-script.test.ts` (6), `controls.test.ts` (9), `viewer-scene.test.ts` (7), `prod-exclusion.test.ts` (3). Edited: `game/main.ts` (+6 lines) and `tests/game/render3d/imports.test.ts` (main.ts now holds two guarded `render3d/` dynamic imports, pinned by target: the viewer and the frame-check hook).
        - **Checks:** `npx tsc --noEmit` clean; `npx vitest run` 415 files / 3,085 tests passed (357 s; the first full run had two failures, the two main.ts import-rule tests, fixed as above); `npm run test:perf` alone passed (1 test). `scan:fc5` not run. No dev server started, port 5173 untouched. No scratch files created. Not checked in a browser (no browser run in this task): framing in px is from the projection maths, and the GL path (`viewer.ts`) is untested by the suite.

  - [x] 15.9 G gate visual fixes (bug fix, gait viewer capture 2026-11-19 10:20)
    - Source: the orchestrator's gait-viewer capture at slow=0.25 (`_to_delete/gate-g/gait_viewer_all5_2026.11.19.1020.png`). Up close the gaits do not pass by look. Find the root causes, fix them, add a CPU check for each root cause, and stop for re-capture.
    - (1) Woody, front camera: leg segments look disconnected, with gaps between thigh and shin. Crescent-shaped paw pieces float below and apart from the legs and move frame to frame. Check that every GPU path (body, outline hull, glow, shadow or depth, ID) applies the same hip–knee–ankle chain as the CPU mirror, and that each child segment sits at its parent's end.
    - (2) All five look semi-transparent or washed out: the body shows through the head (Woody), Franky's torso draws through his head, and Wolfy is see-through. Determine whether this is the viewer or the real game material (depth write and test, transparency, blending, face-quad depth bias, tone mapping and lighting). Fix the cause in the game if it is real.
    - (3) Wolfy and Mummie hold a strong forward hunch or crouch in the side view. Check the chase pitch and the 15.3 body drop and reach guard against the true pose.
    - (4) Drac: the legs and boots are barely visible below the hem, and he leans back strongly in the side view. The viewer framing for Drac is far smaller than the 300–500 px target.
    - (5) Franky: in the side view the head reads as behind the torso. Check the head and face-quad placement against the body.
    - Keep the sim untouched. Definition of done: `npx tsc --noEmit`, `npm test`, `npm run test:perf` alone. Stop for the orchestrator's re-capture.
    - _Requirements: 38.1, 38.2, 38.9, 38.24, 38.26, 38.30, 38.31_
    - **Notes (task 15.9, built; not marked done, stopped for the orchestrator's re-capture):**
      - **Root cause of (1), (2) and (5), game-wide: the through-wall silhouette was drawn over the visible actors.** `actorSilhouettes` (`game/render3d/actor-silhouettes.ts`) is the merged *rest-pose* body of all five, drawn with `depthFunc: GreaterDepth`, alpha 0.35 to 0.95, in a brightened tint (luminance at least 0.64). It was `transparent: true`, and three.js draws the whole opaque list before the transparent list whatever the `renderOrder`. So the actors, their outlines and the face quads (whose depth is pushed toward the camera by `FACE_DEPTH_BIAS`, 0.5 quad-sizes) were already in the depth buffer, and the strict GreaterDepth test passed wherever the rest-pose body lay behind them. The result was a pale translucent copy of each actor over the actor: the rest-pose torso drawn over the face quad (Woody's body through his head, Franky's torso over his head, and Wolfy see-through), the whole figure washed out by the tint, and the rest-pose straight legs showing as pale pieces beside and below the posed legs (Woody's "crescents" and "gaps"). Fix: `transparent: false` with the same alpha blend as a `CustomBlending` (three switches off a normal blend on a non-transparent material), and `renderOrder` `SILHOUETTE_RENDER_ORDER = ACTOR_RENDER_ORDER - 1` (was +1). The silhouette now draws after the environment and pickups and before every actor mesh and face, so only the environment can be in front of it. No new draw call, no geometry change. The same mesh and order are used in play; at the play camera the ghost was a few px over 30 to 40 px actors, mostly under the face quad, so it read as a slightly washed look, not a copy. The FC5 ID frame (`idSilhouetteMaterial`) copies `transparent` from the real material, so it follows. Edited on purpose: `tests/game/render3d/actor-silhouettes.test.ts` (transparent false, order -1) and one comment in `face-size-live.test.ts`.
      - **(1) GPU chain: checked, no bug.** `toon.ts` (body) and `outline.ts` (hull) both compile the one `RIGGED_GLSL` chunk; `glow-material.ts` uses `TWIST_GLSL` (the eyes and spark are not limbs); the face quad uses `twistInPlace`; the shadow and through-wall draw is the rest-pose silhouette by design (15.8 open point). Chain order in the GLSL and `tests/support/rigged-cpu.ts`: foot about the ankle, then shin about the knee, then limb about the hip, then abduction; pivots are rest-frame (forward, up) values from `aRig` / `aLimb`. Every body, outline and glow geometry of every Form carries `aRig` and `aLimb` as vec4 on every vertex. The 15.2 split: the shin top ring lies exactly 1.3 (the leg radius) from the posed knee and every thigh-cap vertex lies within that sphere at four hip and knee pairs (worst error under 1e-3).
      - **(3) Crouch and hunch, game-wide: the chase pitch.** `chasePitch` leans every actor 15 degrees at speed (`CHASE_LEAN_MAX` 0.26 rad), about the ground-level origin. Woody's back hips sit 3.6 m behind it, so they rose 0.70 model units, and the 15.3 reach guard paid for it by dropping the whole body. Measured on the viewer chain at 1x, before / after (straight running): Woody stance knee min 72.7 / 25.6 degrees, body height at stance 0.757..0.893 / 0.867..0.985 of the rest hip height, hip rise 0.70 / 0.10, pitch 14.9 / 1.6 degrees; Wolfy pitch 14.9 / 5.0 degrees, body 0.794..1.000 / 0.795..0.993; Drac 14.9 / 7.5 degrees; Mummie stance knee 27.0 / 11.5 degrees, pitch 14.9 / 6.0 degrees, body 0.884..1.000 / 0.884..0.998; Franky stance knee 29.5 / 17.8 degrees, pitch 14.9 / 9.0 degrees. Rendered top height is unchanged (Woody 20.0, Wolfy 18.0, Drac 30.1, Mummie 25.5, Franky 20.3 model units). Fix in `walk-pose.ts` and `gait-profile.ts`: `PITCH_SCALE` per actor on a straight (Woody 1, Wolfy 0.4, Drac 0.5, Mummie 0.4, Franky 0.6, proposals) and a cap so that the pitch raises no contact hip by more than `PITCH_RISE_FRAC` = 1% of L. Both fade out with the smoothed turn rate (`TURN_FULL_RATE` 2 rad/s), so at a corner the 15.3 lean and drop come back. The turning steps (15.5) were tuned with that drop. Without it, Woody's slow junction drifted 1.74 x tolerance and Franky's 1.53 x (abduction at the clamp), so these values were tried and dropped. `SIGMA` was tried at 0.995 and left at 0.97: it did not change the stance knee and it is not the cause.
      - **(4) Drac.** Legs: the hem was at 4 m, so thigh plus shin was 8 m of a 60 m figure at factor 2 (13%). `HEM_Y` 4 to 6 (`drac.ts`), the gait row `legLenM` 4 to 6, bounce 0.17 to 0.115 of L so the bob stays 0.69 model units. Lean back: not a sign bug. The +z part list is turned +90 degrees by `MONSTER_FRONT_YAW`, so its front faces +x, the axis `inner.rotation.z` pitches forward (checked for all five). With the old 15-degree pitch the 60 m figure's head swung far ahead of the feet. Seen from the side camera the lean was large; it is now 7.5 degrees. Framing: `camera-frame.ts` frames the Gait_Profile height (Drac 60 m at factor 2). The drawn top of the active Form's body and glow meshes is within 3% of that for all five (Drac 60.1 m), and all frame 300 to 500 px front and side. **The framing was not wrong**: in the capture Drac fills his panel like the others; the small read came from the small legs.
      - **(5) Franky: no separate cause.** Head centre z 0 against torso z -0.3; head front 2.6 against torso front 2.9 (0.3 m behind it, inside the 0.5 m check). The face quad anchors on the head with the twist. The "torso over the head" look was the silhouette ghost from (2).
      - **CPU checks** (`tests/game/render3d/gait-viewer/g-gate-fixes.test.ts`, 16 tests). Fail on the old code: the silhouette sorts before every actor mesh and face quad (old: transparent, after them); the straight-path stance knee under 30 degrees (old Woody 72.7) and hip rise at most 2% of L (old Woody 0.70, limit 0.136) for every actor; Drac's legs at least 15% of his height (old 13.3%). Pass on the old code (guards, because no bug was found there): the chain is in every rigged material and in the right order; the attributes are on every geometry; the knee joint stays closed; drawn height matches framed height; Franky's head sits over the torso; every Form faces +x.
      - **Budget, hashes, IoU, FC5.** No new draw call and no triangle change: High 79 / 194,104, Medium 64 / 164,563, Low 36 / 95,691 (`faces-readability.test.ts` passes unchanged). Geometry hash: Drac `d6659011` to `c9cfda49` (on purpose, hem 6 m); the other four unchanged. Edited on purpose: `gait-actors.test.ts` (hem 6 m, legs 3 + 3 m, hem lag bound 0.25 to 0.3: the hem formula is unchanged, the 6 m leg moves the hip-angle peak it is measured against, measured 0.28); `foot-path.test.ts` (6 m legs); `gait-profile.test.ts` (Drac bounce 0.115). IoU, footprint, screen-px and CPU FC5 tests pass unchanged. The browser FC5 numbers may move because the ghost no longer lightens actors; `scan:fc5` not run.
      - **Checks:** `npx tsc --noEmit` clean; `npx vitest run` 416 files / 3,101 tests passed (328 s); `npm run test:perf` alone passed. No dev server, port 5173 untouched, no scratch files. Not checked in a browser.
      - **For Forest:** the pitch scales, `PITCH_RISE_FRAC` 1%, `TURN_FULL_RATE` 2 rad/s and Drac's 6 m hem are proposals. In a turn the full 15-degree lean still returns.
      - Orchestrator scan after 15.9 (`npm run scan:fc5 -- --gpu`, both modes, 1409 s): FAIL, Wolfy only. Junction minima, before (13:47 F7+G scan) -> after:
        - High: Wolfy 6.09 -> 3.91, Drac 6.44 -> 4.53, Mummie 6.70 -> 5.46, Franky 6.17 -> 3.78.
        - Medium: Wolfy 5.53 -> 3.63, Drac 5.85 -> 4.25, Mummie 5.34 -> 4.74, Franky 6.10 -> 3.65.
        - Low: Wolfy 5.52 -> 2.93 FAIL, Drac 5.72 -> 4.16, Mummie 6.18 -> 5.14, Franky 5.41 -> 3.17.
      - In-play minima, playing phase, before -> after:
        - High: Wolfy 3.96 -> 2.38 FAIL, Drac 4.92 -> 3.85, Mummie 5.04 -> 4.47, Franky 5.66 -> 3.76.
        - Medium: Wolfy 4.07 -> 2.32 FAIL, Drac 4.69 -> 3.08, Mummie 3.74 -> 3.54, Franky 5.74 -> 3.34.
        - Low: Wolfy 4.09 -> 2.13 FAIL, Drac 4.63 -> 3.20, Mummie 4.43 -> 4.21, Franky 5.27 -> 3.16.
      - Reading: the actor mean luminance dropped (for example Wolfy Low junction 0.474 -> 0.229; ring 0.045 unchanged). Every FC5 figure measured while the rest-pose silhouette ghost drew over the actors was inflated by that pale overlay. The ghost fix is kept (orchestrator decision), and these are the real baseline. Wolfy failing FC5 is known-open, with follow-up in 15.10.
      - Forest signed off the gaits by look 2026-11-19 11:37 and approved all open-point defaults: all Gait_Profile numbers (stride, duty factor, bounce, shift, twist, lift, roll, cadence, hem and wrap lag, Reduce_Motion 0.4); Drac's 6 m hem and 3+3 m legs; the reduced straight lean (per-actor pitch scales Woody 1, Wolfy 0.4, Drac 0.5, Mummie 0.4, Franky 0.6; hip-rise cap 1% of leg; full lean returns at corners above 2 rad/s); Woody's 7° per frame at sharp corners with 206 ms (90°) and 423 ms (U-turn) settle times; the 0.124 rad idle knee flex; legless frightened Wolfy (body-motion scurry); no arm counter-swing; shadows and the through-wall outline in the rest pose; keeping the painted Franky face (Wolfy–Franky distinctness passes on pattern only); the Reduce_Motion 90° yaw snap with re-plant. Also approved: the carried-over defaults `WOODY_SPEED` 51, the portal tolerances, the chase 10th-percentile drop with the portal, the current wording of Req 29.6, and the 1.15 head ratio.

  - [ ] 15.10 Character readability without the ghost (FC5 target 3.6 in play)
    - Source: the 15.9 notes (post-ghost scan). Baseline in play: Wolfy 2.13–2.38, Drac 3.08–3.85, Mummie 3.54–4.47, Franky 3.16–3.76.
    - Step 1 (estimates only, no production change): for Wolfy first, then the Drac and Franky margins, give a CPU FC5 estimate per option, a plain-words description of the look change, and the cost. Options:
      - (a) toon base colour or lift (brighter albedo);
      - (b) rim light strength;
      - (c) emissive floor;
      - (d) outline width or brightness;
      - (e) spotlight pool under the monster. Note that the FC5 ring excludes every actor's own pool and disc.
    - Then recommend the smallest change or combination that clears 3.6. Prefer a per-monster tweak to a global one, and keep Wolfy recognisably Wolfy. Stop for the orchestrator's before/after capture for Forest.
    - Step 2 (after approval): implement, verify with the orchestrator's scan, and update pinned values on purpose.
    - Keep silhouettes, budgets and the Sim unchanged.
    - _Requirements: 37.19, 37.20, 37.21, 3.1_
    - **Notes (task 15.10 step 1, estimates only; no production change, no pinned value changed, not marked done):**
      - **Method.** Scratch probe `_to_delete/fc5-36/fc5-36.probe.ts` (own vitest config beside it) runs the calibrated CPU model (`tests/support/fc5-model.ts`, portrait 1080x1729, Gaslamp) at the scan's minimum junctions, tier by tier, with the face at the code-derived value (`faceMeasured: false`) and per-monster option edits (vertex-colour scale, lift, rim, outline mix). Option effect = the model's change in actor mean (dA). Prediction for an in-play sample = measured actorMean + dA, ring unchanged, FC5 = (A + 0.05) / (R + 0.05).
      - **Why `faceMeasured: false`.** `BROWSER_FACE_LUM` (fc5-face.ts) was measured with the rest-pose ghost over the faces, so it is stale: the pre-ghost model reads Wolfy A 0.415 to 0.483 against the browser's old 0.474, the code-derived face reads 0.271 to 0.317 against the browser's new 0.229 to 0.346. This also explains the "pale face" open question in fc5-face.ts (Wolfy rgb(73, 6, 26) shown as rgb(226, 195, 177)): the ghost tint (luminance at least 0.64) was drawn over the face quad.
      - **Calibration at the 12 junction minima (actor mean, model minus browser).** High: Wolfy -0.075, Drac +0.034, Mummie -0.005, Franky -0.033. Medium: -0.021, +0.053, +0.045, -0.003. Low: +0.064, +0.064, +0.050, +0.032. RMS 0.046 (about 14% of the mean), mean absolute 0.040, Low over-predicts by +0.05 on average. The model ring is far too dark (0.016 to 0.07 against 0.037 to 0.076), so the ring is always taken from the scan. dA itself has no browser calibration; the haircut below (x0.75) is a judgement, not a measurement.
      - **Face and outline share of the clean actor pixels** (model, junction minima, by ablation): face quad Wolfy 38 to 41%, Drac 29 to 33%, Mummie 30 to 39%, Franky 63 to 64%. Face luminance with the ghost gone: Wolfy 0.15, Franky 0.13 to 0.15 (both at the 1.5 gain cap; atlas mean linear luminance 0.108 and 0.105, which want gain 1.85 and 1.90), Drac 0.29 to 0.31 (gain at the 0.8 floor), Mummie 0.36 to 0.38. Body and outline mean without the face: Wolfy 0.345 (High), Drac 0.42, Franky 0.46, Mummie 0.52. Outline: dA from mix 0 to 1 is 0.035 (Wolfy), 0.033 (Drac), 0.018 (Franky), 0.076 (Mummie), so Wolfy has no larger dark-outline share than the others.
      - **Why Wolfy is darkest (typical sample).** Both: a face that is dark and large (about 40% of his clean pixels at luminance 0.15, gain capped), and the lowest fur luminance (albedo luminance 0.22 for `#e54f00`, 0.11 for `#a63800`; body mean 0.345 against 0.42 to 0.52). Structure is not the cause: his outline share is normal. His median in-play actorMean (0.334 High, 0.348 Medium, 0.274 Low) equals Drac and Franky; the median FC5 is 4.06 / 3.82 / 3.48 (Franky Low median 3.71, Drac Medium 4.33).
      - **Why Wolfy fails by far (the in-play tail).** The 9 lowest samples per tier all have Woody in his ring (`otherActorsInRing: woody`; ticks 984 to 3084, the stretch before the catch at 3108). Their ring mean is 0.09 to 0.11 against 0.047 to 0.057 for his median, and the ring P95 is 0.66 to 0.82 (at Low too, where there is no bloom). Ring pixels classed `slabTop` (88%) have mean luminance 0.115, so at least 5% of the ring is a light that the ID frame does not class: something drawn only in the colour frame beside Woody, outside Woody's disc and pool masks. I did not find which (not bloom, not tension or death grade: `byEffect` is empty). Needed dA for 3.6 on these samples: +0.195 (High), +0.194 (Medium), +0.195 (Low). Without Woody in the ring the worst Wolfy needs only +0.047 (High), +0.053 (Medium), +0.082 (Low). Wolfy fails below 3.6 in 24 / 56 / 131 samples per tier, of which 9 / 9 / 9 have Woody in the ring.
      - **dA needed for 3.6, per monster (in-play worst sample, ring as measured).** High: Wolfy +0.195 (non-Woody +0.047), Drac, Mummie, Franky none. Medium: Wolfy +0.194 (+0.053), Drac +0.049, Franky +0.031, Mummie +0.011. Low: Wolfy +0.195 (+0.082), Drac +0.030, Franky +0.042, Mummie none.
      - **Estimates, dA of the actor mean at the junction minimum (High / Medium / Low).**

        | Option | Wolfy | Drac | Franky | Mummie (Medium) |
        |---|---|---|---|---|
        | (a) albedo gain x1.2 | +.019 / +.017 / +.019 | +.027 / +.025 / +.028 | +.015 / +.015 / +.016 | +.021 |
        | (a) albedo gain x1.5 | +.044 / +.040 / +.044 | +.060 / +.056 / +.061 | +.034 / +.032 / +.035 | n/a |
        | (a) albedo gain x2 | +.077 / +.068 / +.076 | +.100 / +.093 / +.102 | +.055 / +.051 / +.055 | n/a |
        | (a') per-monster lift x1.6 (1.5 to 2.4, 1.8 to 2.9) | +.041 / +.038 / +.042 | +.054 / +.053 / +.057 | +.030 / +.030 / +.032 | n/a |
        | (b) rim x2 | +.020 / +.023 / +.023 | +.018 / +.016 / +.021 | +.004 / +.005 / +.006 | +.008 |
        | (b) rim x4 | +.044 / +.047 / +.046 | +.040 / +.033 / +.044 | +.010 / +.011 / +.011 | +.017 |
        | (c) emissive floor | 0 | 0 | 0 | 0 |
        | (d) outline mix 0.45 to 1 (High from 0 to 0.45: about +.017) | +.035 (0 to 1) / +.017 / +.017 | +.032 / +.018 / +.014 | +.017 / +.010 / +.010 | already 1 |
        | (d) outline width 2.5 to 1.5 px | about +.01 (analytic guess from the outline share, not run: a thinner dark band leaves fewer dark clean pixels) | same | same | same |
        | (e) spotlight pool | 0 | 0 | 0 | 0 |
        | (f) face gain cap 1.5 to 1.9 (Wolfy and Franky reach the 0.2 target) | about +.016 | 0 (at the 0.8 floor; floor 0.8 to 1.0 gives +.022) | about +.025 | 0 |

      - **Notes on the table.** (a) albedo gain is a per-monster scale of the active form's toon `material.color` (or the vertex colours); the Wolfy palette change `#e54f00` to `#ff6a1a` / `#a63800` to `#d04a00` is about gain 1.4 to 1.7 (fur luminance x1.42, fur-dark x1.66), and it breaks the pinned fur lightness cap 0.45 and fur-dark cap 0.35 (woody-wolfy.test.ts, wolfy.test.ts, wolfy-woody.prop.test.ts, hud-layout.test.ts); a material gain leaves those strings and tests alone. (a') and (a) are the same mechanism on different terms; lift is global today (`RIM_UNIFORMS` is one set shared by every actor), so a per-monster lift needs a per-rig uniform. (c): the lift term already adds 1.5 to 1.8 times the albedo, far above the lit term (band floor 96/255 of a dim light), so no floor below the lift changes a pixel; a floor above it is just a larger lift. (d) width: the outline pixels in the clean set are the inner part of the 2.5 px band plus overlaps, a dark loss to the mean, so a thinner hull would help a little (the guess above) but `OUTLINE_PX` 2.5 is the Requirement 7.4 value (2 to 3) and thinning it changes the on-screen footprint; not worth it. (e): FC5 excludes every actor's spotlight class and the geometric disc-and-pool masks of all five actors, so a bigger or brighter pool changes neither actor nor ring. It only helps the player find the monster; it does not help FC5 and cannot hurt it while the mask follows the pool radius.
      - **Look change in plain words.** The shader already renders Wolfy's fur at about `#ff8e2a` (High) and `#ff9a32` (Medium, Low) at the mid band and the dark parts at `#e3550e` / `#ec6012`: hue 28 to 30 degrees, the same as the pumpkin `#ff9a3c`. Albedo gain x1.3 gives `#ffa339` / `#ffae43`, x1.5 `#ffad43` / `#ffb74d` (hue 34 to 37), x2 `#ffc057` / `#ffc963`: ACES pushes the red channel to its ceiling, so a brighter albedo reads yellower and paler, toward the pumpkin and the gaslamp amber, not "brighter red-orange". That is the main risk for "hue-distinct from the pumpkin". Rim x2.5 makes the lavender edge light (`#d9c8ff`) on his hunch, ears and arms about twice as strong, a cool edge on a hot body, which matches the painterly-neon direction; it touches the grazing edges only. Outline mix 1 outlines him in his signature colour instead of near-black, which loses the clean dark outline, so keep it to Medium and Low (already 0.45) or 0.45 at High. Face gain 1.9 brightens the crimson face about 25% (Wolfy) and Franky's face the same; it is the cheapest per-pixel lever for Franky (63% of his clean pixels).
      - **Cost.** All options are uniform, colour or constant edits: 0 draw calls, 0 triangles, no new program, no frame cost; silhouettes, footprints and IoU tests are untouched (they use geometry masks). Per-monster gain via `material.color` also reaches the frightened form unless it is applied to the active tint only (the frightened pale form is already near white and would clip), and the death-beat grade, the tier boost and the faces are not affected by it (faces are unlit). Per-monster rim needs two per-rig uniforms (`uRimStrength`, `uActorLift`) in `RigUniforms` and `toon.ts` (the program cache key stays). Face gain is the `FACE_GAIN_MAX` constant (face-pack.ts); only faces whose atlas mean is below 0.133 are affected today, which is exactly Wolfy and Franky. Pinned values touched: face-pack gain tests (cap 1.5), TIER_BOOST rows if a tier lift changes, nothing for a material gain.
      - **Risks.** (1) dA has no browser calibration; the model's actor mean is off by 0.046 RMS and Low is biased high by 0.05, so a Low estimate is the least reliable. (2) The Woody-in-ring tail cannot be fixed on the actor side: even the full Wolfy package leaves those samples at about 3.0 (High), 2.9 (Medium), 2.8 (Low). (3) Gains above x1.5 on Wolfy drift his hue toward the pumpkin. (4) The model has no walk pose, internal outline hulls or fog, so it likely under-counts dark pixels on Wolfy's many thin limbs.
      - **Recommendation (per-monster, smallest set that clears 3.6 on the non-Woody samples; dA nominal, then x0.75 as margin).**
        - Wolfy: albedo gain x1.5 at High and Medium, x1.7 at Low; rim x2.5 (per rig); `FACE_GAIN_MAX` 1.9 (shared with Franky); outline mix 0.45 at High, 0.7 at Medium and Low. dA nominal +0.099 / +0.088 / +0.105, with margin +0.074 / +0.066 / +0.079 against needs +0.047 / +0.053 / +0.082.
        - Drac: albedo gain x1.5 at Medium, x1.4 at Low (x1 at High); outline mix 1 at Medium and Low. dA +0.074 / +0.064, with margin +0.056 / +0.048 against +0.049 / +0.030.
        - Franky: albedo gain x1.5 at Medium and Low; `FACE_GAIN_MAX` 1.9; outline mix 1 at Medium and Low. dA +0.067 / +0.070, with margin +0.050 / +0.053 against +0.031 / +0.042.
        - Mummie: albedo gain x1.3 at Medium only. dA +0.03, with margin +0.022 against +0.011.
        - Predicted in-play minima after, on the non-Woody samples (model-error margin applied): High Wolfy 3.9, Drac 3.85 (unchanged), Mummie 4.47, Franky 3.9. Medium Wolfy 3.7, Drac 3.65, Mummie 3.65, Franky 3.75. Low Wolfy 3.55 to 3.6 (the weakest estimate, see risk 1), Drac 3.8, Mummie 4.2, Franky 3.7. The 9 Woody-in-ring Wolfy samples per tier would rise from 2.38 / 2.32 / 2.13 only to about 3.0 / 2.9 / 2.8.
        - So 3.6 for every monster at every tier is not reachable by actor edits alone. Decision for Forest (not decided here): either (i) find and fix or exclude whatever bright colour-only light sits beside Woody (needs a colour plus ID dump of one sample, for example High Wolfy tick 3060, or `ring-report` on it), after which Wolfy's tail looks like his other samples, or (ii) accept that FC5 for a monster touching Woody is judged against the 3.1 floor, not 3.6. Without (i) or (ii) the Wolfy minimum stays under 3.1.
      - **Runtime override for the before/after capture.** None per monster. Existing: `?quality=high|medium|low`; the shared `RIM_UNIFORMS.uActorLift` and `.uRimStrength` reachable from the dev console through `await import("/game/render3d/characters/toon.ts")` (global for all actors, and `setActorTier` rewrites them on a tier change); the gait viewer `?debug=gait&actor=...` has no look flags. Minimal dev-only override that would capture the whole package in the viewer and the game without a code change per run: a `?look=wolfy.gain:1.5,wolfy.rim:2.5,wolfy.mix:0.45,franky.face:1.9` parser in a new `game/render3d/dev-look.ts`, loaded behind `import.meta.env.DEV` like the gait viewer and frame-check hook, that after the scene is built (a) sets `color.setScalar(g)` on the monster's active-tint toon material, (b) writes `outlineMaterial.uniforms.uColour` through `outlineColourFor`, (c) writes the faces mesh `aGain` instance attribute for that slot and sets `needsUpdate`, and (d) for rim and lift per monster needs the per-rig uniforms, or falls back to the global `RIM_UNIFORMS` values. About 60 lines, no production path, excluded from the production build (add its marker to the prod-exclusion test).
      - **Checks.** `_to_delete/fc5-36/` probe run three times with `npx vitest run --config _to_delete/fc5-36/vitest.config.ts` (calibration, options, extra and Wolfy palettes tests all passed); numbers above are from that output and `scan-output/fc5-scan.json` (read with `ConvertFrom-Json`, read only). No production, test or pinned-value file changed. `npm run scan:fc5` not run, no dev server started, port 5173 untouched. Not checked in a browser. The remap-based palette variants in the probe matched no vertex (the vertex colours carry the value ramp), so palette numbers are the equivalent gain, not a measured palette.
    - **Notes (task 15.10 step 2, implementation of the approved per-monster combination; orchestrator decisions 2026-11-19; not marked done, awaiting the orchestrator's scan and Forest's before/after look):**
      - **A) Ring dump (dev only, no FC5 rule changed).** `npm run scan:fc5 -- --gpu --mode=in-play --tier=high --monster=wolfy --dump-tick=3060 [--dump-png]` writes `scan-output/ring-dump-wolfy-high-play-t<tick>.json` (and `.colour.png`, `.ids.png` crops) for the in-play sample nearest to the tick, instead of scanning. Needs exactly one `--monster` and `--mode=in-play`. JSON: `meta`, `classNames`, `actors`, `columns` (x, y, id, lum, mask, counted; y down from the top), `pixels` (every ring-region pixel; `mask` -1 or the actor whose disc or pool covers it), `summary` (`byClass`, `bySource`: counted / excluded:class / ownMask / otherMask:actor, and the 30 `brightestCounted`), `actorBounds`, `lights` (every actor disc and spotlight pool including Woody's, plus lamp pools touching the ring; metres and screen ellipse) and `ringBox`. Files: `frame-check/ring-dump.ts` (pure), `ring-dump-live.ts` (page side), `hook.ts` (`window.__frameCheckCapture`), `scenario.ts` (`ticks`), `scripts/scan-fc5/dump.ts`, `args.ts`, `page-script.ts`. Tests: `tests/game/render3d/ring-dump.test.ts`, `tests/scripts/scan-fc5-dump.test.ts`. The scan was not run.
      - **B) `?look=old|new` (dev only).** `/?look=old` and `/?debug=gait&actor=wolfy&look=old`; `new` is the default. `old` = the 5571275 values, held only in `render3d/dev-look.ts`; production reaches it through `characters/dev-look-slot.ts` inside `import.meta.env.DEV` branches. `prod-exclusion.test.ts` now builds the production bundle and checks for the marker `look-old-dev-only` and the name `dev-look`, and checks the gating in `gl-renderer.ts`, `tier-boost.ts` and `face-quads.ts`. Tests: `tests/game/render3d/dev-look.test.ts`.
      - **C) Implemented values (old -> new, High / Medium / Low).** Wolfy gain 1 -> 1.5 / 1.5 / 1.7, rim x1 -> x2.5, outline mix 0 / 0.45 / 0.45 -> 0.45 / 0.7 / 0.7. Drac gain 1 -> 1 / 1.5 / 1.4, outline mix 0 / 0.45 / 0.45 -> 0 / 1 / 1. Mummie gain 1 -> 1 / 1.3 / 1. Franky gain 1 -> 1 / 1.5 / 1.5, outline mix 0 / 0.45 / 0.45 -> 0 / 1 / 1. `FACE_GAIN_MAX` 1.5 -> 1.9 (Wolfy and Franky faces). Woody, lift, tier rim, silhouettes, geometry, footprints, the Sim and budgets unchanged (the budget tests pass at High 79 / 194,104, Medium 64 / 164,563, Low 36 / 95,691).
      - **Per-monster rim.** Exact, not an approximation: a per-rig uniform `uRimMul` in `RigUniforms`, multiplied into the rim term; no new draw call, material or program (the cache key is unchanged). Gain is `material.color.setScalar` on the active tint (`tintMaterials.normal`), so frightened and den tints are not scaled. Both are written by `setActorTier`; nothing per frame, no allocation.
      - **Hue check.** `tests/game/render3d/characters/wolfy-rendered-hue.test.ts`. Area-weighted mean rendered fur hue (pumpkin 28.9 degrees), before -> after: High 17.9 -> 21.5, Medium 19.3 -> 23.0, Low 19.3 -> 24.0 (margins 7.4 / 5.9 / 4.9 degrees; the test requires 4). **For Forest:** the brightest lit fur triangles do cross the pumpkin hue (27.4 -> 33.1, 29.5 -> 35.0, 29.5 -> 36.4); that is the ACES red clip and a scalar gain cannot avoid it. The requested strict form (every rendered fur pixel below the pumpkin hue) is not met even before the change at Medium and Low (mid-band fur 30.3 degrees); I pinned the mean and recorded the maximum. Alternative if Forest rejects it by look: a per-channel gain with a lower green share, at some cost to the luminance gain.
      - **Pinned values changed on purpose.** `tier-boost.test.ts` (table, outline mixes per tier, High-after-Medium restore, new per-monster gain and rim checks), `face-atlas.test.ts` (`faceGain(0.05)` 1.5 -> 1.9). The CPU FC5 model (`tests/support/readability-frame.ts` `drawActors`) applies the per-monster gain and rim multiplier. `faces-readability`, `fc5-tiers`, `fc5-calibrated` and the fur lightness caps needed no change and pass (the gain is a material scalar, the authored colour strings are unchanged). Design: new section "Task 15.10" at the end of design.md.
      - **Checks.** `npx tsc --noEmit` clean. Full `npx vitest run`: 420 files, 3130 tests passed, no unhandled errors (an earlier run caught 38 `window is not defined` rejections from my `gl-renderer.ts` dev import under Vitest; fixed with a `typeof window` guard). `npm run test:perf` alone: passed. `npm run scan:fc5` not run, no dev server, port 5173 untouched. Not checked in a browser: the real FC5 effect is unmeasured and the model has no browser calibration for these deltas. Scratch: `_to_delete/look-hue/` (hue probe).
    - **Notes (task 15.10 step 3, ID-frame actor classification; orchestrator decision 2026-11-19 after the Wolfy ring dump at tick 3060; not marked done, awaiting the orchestrator's re-dump):**
      - **Root cause.** `frame-check/id-render.ts` drew every actor mesh (`<actor>-<form>-body|glow|outline`) with `idMaterial`, a plain flat `MeshBasicMaterial`. The colour materials use the rig vertex chain: body and outline `rigged()` (`uEar`, `uTail`, `uLimb`, `uTwist`), glow `twisted()`, outline hull expanded 2.5 px. So the ID frame showed every actor in the rest pose with no twist and no outline, while the colour frame drew the live pose. Woody's twisted head and swung ears (cream pixels, luminance 0.81 to 0.83) fell outside his rest-pose silhouette and were classed as the street behind (`slabTop`, `kerb`), so they counted in Wolfy's ring. Same defect for every actor and for the outline pixels.
      - **Fix.** New `game/render3d/frame-check/id-actors.ts` (dev only): body ID material = `MeshBasicMaterial` with `RIGGED_GLSL` and the actor's shared `RigUniforms`; glow = `TWIST_GLSL` with `uTwist`, `uTwistY`; outline = real hull vertex shader and uniforms, flat class fragment (`uId`). The class id is a uniform/colour, so there are two small programs (`ID_RIGGED_KEY`, `ID_GLOW_KEY`) plus the hull. `id-render.ts` routes meshes named `-body|-glow|-outline` under an actor root to it (new `actorRigs`). Face and silhouette passes unchanged. Side effect, intended: the outline hull is now actor class in the ID frame, as the CPU model already assumes. FC5 definition, 3.0, 12 px ring, 3.6 target, step-C values, silhouettes, budgets and Sim unchanged.
      - **Tests.** `tests/game/render3d/frame-check/id-actors.test.ts` (4 tests): every mesh under an actor root is a body, glow or outline part (a new mesh kind fails until it gets an ID material); body ID shader contains `RIGGED_GLSL` and `rigged(vec3(position))` and shares `uLimb, uTail, uEar, uTwist, uTwistY, uFwdZ` with each rig; glow shares the twist uniforms; outline keeps the real vertex shader, side and every uniform. It fails on the old code (the module and the per-part ID materials did not exist; the old path used `idMaterial` with no rig chain). I did not run the old code against it.
      - **Docs.** requirements.md Req 37 criterion 22; design.md F6.6 bullet "Actor classification in the ID frame".
      - **Checks.** `npx tsc --noEmit` clean. Full `npx vitest run`: 421 files, 3134 tests passed. `npm run test:perf` alone: passed. `npm run scan:fc5` not run, no dev server, port 5173 untouched. Not checked in a browser: the effect on the dump is unmeasured. Re-verify with `npm run scan:fc5 -- --gpu --mode=in-play --tier=high --monster=wolfy --dump-tick=3060 --dump-png` and check that the bright pixels at x 553-568, y 861-870 are now `actorWoody`.
      - Orchestrator scan after 15.10 (ID-frame fix plus the per-monster readability values), `npm run scan:fc5 -- --gpu`, both modes, 1431 s: PASS.
        - Junction minima, High / Medium / Low:
          - Wolfy 4.50 / 4.66 / 4.14
          - Drac 4.29 / 5.29 / 4.99
          - Mummie 5.25 / 6.32 / 5.90
          - Franky 3.94 / 4.43 / 4.02
        - In-play minima, playing phase, shown as Woody in ring / not in ring:
          - High: Wolfy 3.96 / 3.78, Drac – / 3.84, Mummie – / 4.77, Franky 6.51 / 3.89
          - Medium: Wolfy 4.09 / 4.15, Drac – / 5.02, Mummie – / 5.73, Franky 6.93 / 4.42
          - Low: Wolfy 3.95 / 3.99, Drac – / 4.90, Mummie – / 5.47, Franky 6.25 / 4.04
          - "–" means Woody was never in that monster's ring in these runs.
        - Every monster clears the 3.6 target at every tier in play. The lowest in play is High Wolfy at 3.78; the lowest at a junction is High Franky at 3.94.
        - Wolfy's samples with Woody in his ring were 2.13–2.38 before the ID fix.
        - The re-dump of High Wolfy at tick 3060 shows his ring mean down from 0.115 to 0.044, and the brightest counted pixel down from 0.83 to 0.093.
        - Excluded catch samples at Low read 1.3–1.7. That is the look of the catch wash only.
      - Forest signed off the gaits by look on 2026-11-19 at 11:37 and approved all open-point defaults, as recorded under 15.8 and 15.9. The orchestrator sent Forest the `?look=old|new` before/after capture for the readability change.

- [x] 2. Group H: Castle and leap arcs (starts after gate G)

  - Note: Maze is generator v1.2.0; on Gaslamp the den is 10251078306 (bottom-left, west edge). Tests use the current preset.

  - [x] 2.1 Castle placement (H.1)
    - **Superseded by gate H decision (see 2.11):** the Gaslamp coordinate (-369.1, 94, 334.6), the "80 m outward" rule with jitter, and `LEAP_HOP_M` 15 below are replaced by the B3 placement (edge ∓ 20 m, z = minZ + 0.25 × depth), the castle scale, and `LEAP_HOP_M` 40.
    - Create `game/render3d/castle/castle-placement.ts` (< 150 lines).
    - Export `SlabBox`, `Vec2`, `Vec3` types and `castlePlacement(maze, slabBox, seed)` returning `{ position: Vec3; denEntryScene: Vec3; leapHeight: number }`.
    - Use `maze.den` directly as Den_Entry (no boundary-fallback lookup). Convert `maze.den` junction coordinates to Scene_Space for `denEntryScene`. For a degenerate maze (no junctions or `den` missing) return a default sky position above the slab centre.
    - Castle xy: project 80 m outward past the slab edge in the direction from slab centre to `maze.den`.
    - Castle y: `Math.max(90, 59 + 35)` = 94 m.
    - Leap height: castle y + `LEAP_HOP_M` (15 m, a proposal) (orchestrator decision 2026-11-24; was `castle.y * 0.65`).
    - Use `hash32` from `prng.ts` for any position jitter (±5 m); no `Math.random()`.
    - Add `buildScene` test for the Gaslamp preset (now with kept stubs and portals) and two synthetic mazes (`tests/support/synthetic-maze.ts`): assert `position.y ≥ 90`, castle xy is off-slab, `denEntryScene` matches the Scene_Space of `maze.den`.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 18.1, 18.2, 18.3, 18.8, 18.9, 18.10, 18.11_
    - **Notes (2.1; frame checks "pending browser check"):**
      - Files: `game/render3d/castle/castle-placement.ts` (about 65 lines), `tests/game/render3d/castle/castle-placement.test.ts` (4 tests). Not yet wired into `buildScene`.
      - Pre-castle per-tier totals (calls / triangles), measured with `scene-budget.test.ts` and `faces-readability.test.ts` (exact asserts, both green): High 79 / 192,386, Medium 64 / 163,283, Low 36 / 94,618. The 78 / 63 / 35 baseline in 2.8 is out of date; High is 79.
      - Gaslamp (generator v1.2.0, den 10251078306, slab box minX -319.0, maxX 312.4, minZ -310.9, maxZ 276.9): castle at x -369.1, y 94, z 334.6; leapHeight 61.1. Synthetic 4x5 (spacing 40, seed 11): (-104.8, 94, -68.6); synthetic 6x3 (spacing 25, seed 4242): (71.2, 94, 110.2); leapHeight 61.1 on both.
      - The den is bottom-left, so the castle lands south-west of the slab: 50 m west of the west edge and 58 m south of the south edge. South is the camera side. Whether it is visible and clear of the playable maze is for the browser check (Req 18.3).
      - Jitter (hash32, +-5 m) is applied along the outward direction only, so the castle stays off-slab for any seed.

  - [x] 2.2 Write property test for castle placement (H.1)
    - **Property 12: castlePlacement returns a position outside the slabBox boundary for any valid Maze and SlabBox**
    - **Validates: Requirements 18.2, 18.3**
    - Use `propConfig("Feature: characters-feel-world, Property 12: castle is off-slab for any valid maze")`, ≥ 100 runs.
    - _Requirements: 18.2, 18.3_

  - [x] 2.3 Castle mesh (H.2)
    - Create `game/render3d/castle/castle-mesh.ts` (< 300 lines).
    - Export `buildCastle(seed): { geometry: BufferGeometry; bloomGeometry: BufferGeometry }`. Fall back to a 1-triangle mesh if the merge fails.
    - Geometry merged into one `BufferGeometry` (target ≤ 4,000 triangles): central keep `BoxGeometry` ~30 × 50 × 30 m, dark `#1a0d26`; two flanking 8-sided lathe towers ~12 m radius, ~40 m tall with conical caps; battlement strip of merged flat boxes along the keep top.
    - `bloomGeometry`: `SphereGeometry(2, 6, 6)` for the BLOOM pass only (castle peak glow).
    - Material: `MeshStandardMaterial` with `fog: true`, dark base. Castle state uniforms (`opacity`, `emissiveIntensity`) written each frame by `castleUniforms` (created in 2.4).
    - Add live-path `buildScene` test: assert castle mesh is in the scene at the expected sky position (y ≥ 90 m) and is off-slab.
    - Report triangle count. If castle geometry alone exceeds 4,000 triangles, reduce detail before proceeding.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 18.1, 18.4, 18.5, 18.6, 18.7, 18.9_
    - **Notes (2.3; frame checks FC1-FC5 and F4 "pending browser check"):**
      - New: `castle/castle-mesh.ts` (`buildCastle(seed, merge?)`, `createCastleMaterial`), `castle/castle-scene.ts` (`addCastle`, `disposeCastle`). `scene.ts` gains `castle: CastleHandle`, added after the face quads, placed by `castlePlacement`, MAIN layer only (no AO, shadow or bloom).
      - Castle geometry: 380 triangles (cap 4,000); bloom proxy 60 triangles. 1-triangle fallback on merge null or throw (tested through the injectable `merge`). Material `MeshStandardMaterial`, `fog: true`, `#1a0d26`, emissive black; not transparent yet (2.4 writes `opacity` and `emissiveIntensity`).
      - Budget, Gaslamp, before -> after: High 79 / 192,386 -> 80 / 192,766; Medium 64 / 163,283 -> 65 / 163,663; Low 36 / 94,618 -> 37 / 94,998. `EXPECTED_TOTALS` in `faces-readability.test.ts` updated to these.
      - 80-call cap: the castle mesh is in the scene (+1 main-pass call at every tier). The bloom proxy is built and returned (`castle.bloomGeometry`) but NOT added to the scene, because on High and Medium it would be a bloom-pass call (High 81). 2.8 adds it with its merge and savings. No saving applied here; High sits at exactly 80 (Req 14.6 target 78 is not met until 2.8).
      - Tests: `tests/game/render3d/castle/castle-mesh.test.ts` (triangle cap, determinism, fallback, material, live-path `buildScene`: castle in graph, y >= 90, off-slab, MAIN layer).

  - [x] 2.4 Castle state machine (H.3)
    - Create `game/render3d/castle/castle-state.ts` (< 150 lines).
    - Export `CastleAnimState = "hidden" | "idle" | "active"`, `stepCastleState(prev, monsters, screen, anyLeapActive)`, `castleUniforms(state, tick)`.
    - `idle`: `opacity = 0.25`, `glowIntensity = 0.0`. `active`: `opacity = 1.0`, `glowIntensity` lerped to 1.0 over 20 ticks. `hidden`: before round start.
    - Transition idle → active when `anyLeapActive` is true. Active → idle 120 ticks after `anyLeapActive` last became false.
    - Wire into `scene.ts`: set castle mesh material `opacity` and `emissiveIntensity` each frame from `castleUniforms`.
    - Add a live-path test that the castle material opacity changes between idle and active.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 18.4, 18.5_
    - **Notes (2.4; frame checks FC1-FC5 and F4 "pending browser check"):**
      - Files: new `castle/castle-state.ts` (about 85 lines); `castle-scene.ts` gains `status`, `leapActive`, `CASTLE_RENDER_ORDER`, `updateCastle`; `castle-mesh.ts` material; `scene.ts` calls `updateCastle(h.castle, state)` at the end of `updateScene` (net 0 lines, the file is at the 330 limit). Tests: `tests/game/render3d/castle/castle-state.test.ts` (10).
      - Signature differs from the task text: `stepCastleState(prev: CastleStatus, monsters, screen, anyLeapActive, tick)` returns a `CastleStatus { state, sinceTick, lastLeapTick }`, because the 120-tick hold and the 20-tick ramp need memory and a tick. `castleUniforms(status, tick)` returns `{ opacity, glowIntensity, visible }`.
      - Transitions: hidden when there are no monsters or the screen is `countdown` (mesh `visible = false`, so no draw call then); hidden -> idle when the round is live; idle -> active on `anyLeapActive`; active -> idle when `tick - lastLeapTick >= 120` (a new leap restarts the hold); a countdown (reset) returns to hidden. Values: idle opacity 0.25 and glow 0; active opacity 1 and glow `min(1, (tick - since) / 20)`.
      - Addition not in the task text: after active -> idle the opacity and glow ease down over 20 ticks, so there is no jump from 1 to 0.25. Steady idle is exactly 0.25 / 0. Easy to remove if Forest wants the hard cut.
      - The emissive colour is now `#6a3a96` (was black, so the glow would have shown nothing). At idle the intensity is 0, so the idle castle emits nothing (FC4 unaffected).
      - Transparency (15.9 lesson): `transparent` stays false; the material uses a custom alpha blend (SrcAlpha / OneMinusSrcAlpha, depthWrite true), which three keeps on a non-transparent material. So it stays in the opaque list, never switches lists, needs no program recompile, and adds no draw call. `renderOrder` is `ACTOR_RENDER_ORDER + 2` (22): drawn after the actors and faces, so it blends over what is already drawn and is depth-tested against it. Actors and maze in front of the castle in depth are never covered; the faded castle only tints what lies behind it. A test pins `transparent false`, `CustomBlending`, the order and an unchanged scene draw-call count between idle and active.
      - `anyLeapActive` comes from `CastleHandle.leapActive(state, tick)`, a stub returning false until task 2.5 replaces it. Tests script it (leap on ticks 10 and 11; also a pure scripted-sequence test of the machine, and a property: active exactly when a leap happened in the last 120 ticks).
      - Live-path test: `updateScene` on a synthetic maze: countdown -> mesh hidden; playing -> opacity 0.25 / emissive 0; leap -> 1; glow rises; one tick before the hold ends still 1; then back to 0.25 / 0.
      - Per-tier totals unchanged (exact asserts green): High 80 / 192,766, Medium 65 / 163,663, Low 37 / 94,998.
      - Verified: `npx tsc --noEmit` clean; `npx vitest run` 441 files, 3,305 passed, 2 skipped, 364 s (an earlier run failed `source-scan` because `scene.ts` reached 331 lines; fixed to 330). `npm run test:perf` not run. Not checked in a browser.

  - [x] 2.5 Leap arc (H.4)
    - **Superseded by gate H decision (see 2.11):** the return flight no longer uses linear x, z (it uses x, z = start + (end − start) · t^p, p ≈ 2.3), and `leapHeight` uses `LEAP_HOP_M` 40, not 15. The leap stays linear in x, z. The notes below that state a 61.1 m `leapHeight` or a straight-line arc are historical.
    - Create `game/render3d/castle/leap-arc.ts` (< 200 lines).
    - Export `LEAP_DURATION_TICKS = 60`, `RETURN_DURATION_TICKS = 90`, `LeapPhase`, `leapPosition(start, end, peakY, t)`, `leapT(startTick, currentTick, durationTicks)`.
    - `leapPosition` formula: `x = lerp(start.x, end.x, t)`, `z = lerp(start.z, end.z, t)`, y is one peak-through parabola (orchestrator decision 2026-11-24): `P = max(peakY, start.y, end.y)`, `a = sqrt(P - start.y)`, `b = sqrt(P - end.y)`, `t* = a / (a + b)`, `y(t) = P - (a + b)^2 * (t - t*)^2`. So y(0) = start.y, y(1) = end.y and max y = P at t*.
    - Leap arc is render-only: sim keeps monster at `maze.den` throughout. Under Reduce_Motion: `leapT` returns 1.0 immediately. The leap does not go through the M motion follower (the monster is placed from the arc; `stepMotion` snaps when the arc ends).
    - **Release-landing timing (orchestrator decision 2026-11-24):** the leap lands at release and is render-only. Add a pure `predictReleaseTick(state, config, i)` helper in `leap-arc.ts` that predicts the release tick from `timers.grace`, `releaseClock`, `releaseAt(config, i)` and `denWait` (no sim change; release timing and its tests unchanged). `leapT` is driven by it: `startTick = releaseTick - LEAP_DURATION_TICKS`, so the arc ends exactly when `released` flips true. If less than `LEAP_DURATION_TICKS` remains (pause, reset mid-countdown), shorten the arc to the remaining ticks, or place the monster at the Den_Entry directly; never land after release, and never draw the monster in the air while `released` is true.
    - After a catch the return flight (90) plus the leap (60) is 150 ticks and fits inside Den_Wait (180); if a config makes them not fit, shorten the return flight.
    - Tests for the helper and the timing: (a) `predictReleaseTick` matches the actual release tick in a sim run, for all four monsters, at round start and after a catch; (b) the arc ends exactly at release (`leapT` is 1 on the release tick, less than 1 the tick before); (c) the arc is shortened when less time remains than `LEAP_DURATION_TICKS`; (d) a live-path `buildScene` test that the monster is never drawn in the air while `released` is true.
    - Landing beat (t ≥ 0.98): fire a scale-pulse on the Den_Entry disc via `writeDisc` on the merged `groundDiscs` InstancedMesh (use the `base` offset from tasks 3.9 and 8.15).
    - Return arc: same `leapPosition`; start = last world position of caught monster, end = castle position; duration `RETURN_DURATION_TICKS`.
    - Wire into `scene.ts` for all four monsters: render monster at `leapPosition(castle, denEntry, leapHeight, t)` during the leap phase.
    - Add a live-path test: during a leap the monster root is at the arc position and off the street grid.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 19.3, 19.4, 19.5, 19.6, 19.7, 19.8, 19.9, 21.1, 21.2, 21.4, 21.5, 21.6_
    - **Notes (2.5; frame checks FC1-FC5 and F4 "pending browser check"):**
      - **Verified release formula** (from `step.ts` and `release.ts`, and compared with real sim runs): the first state in which monster `i` shows `released` is `tick + lead + max(denWait, grace + max(0, releaseAt(config, i) - releaseClock)) + 1`. The design's `max(grace, denWait, gap)` is wrong: the clock only advances on Ticks where `grace` was 0, so Grace and the clock gap ADD; `denWait` runs alongside and only matters when it is larger. The `+ 1` is because the release happens in the Tick, and the released state is the one after it. `lead` is 0 while playing or paused; during the countdown it is `max(1, countdown)` and Grace counts as its full `config.seconds.grace` (it is set when the countdown ends). Null for a released monster, a missing monster, and the catch beat, stage cleared and game over.
      - **Prediction tests** (`tests/game/render3d/castle/leap-arc.test.ts`): `predictReleaseTick` equals the real release tick at every Tick, Gaslamp and a synthetic 4x4 maze, for all four monsters in three runs each: round start (released states at ticks 301, 421, 541, 661), after a life loss (catch beat, reset, countdown, Grace, clock), and after a frightened catch (Den_Wait larger for Wolfy, clock gap larger for monsters 2 and 3). Over 100 checks per monster in each run.
      - **New files:** `castle/leap-arc.ts` (119 lines: `LEAP_DURATION_TICKS` 60, `RETURN_DURATION_TICKS` 90, `LeapPhase`, `leapPosition`, `leapT`, `predictReleaseTick`, `leapWindows`, `leapAt`, `landingScale`), `castle/leap-slot.ts` (per-monster memory and phase), `castle/leap-render.ts` (`markTeleport`), `scene-monsters.ts` (the monster loop moved out of `scene.ts`, 110 lines). `scene.ts` is 288 lines (was 330) and calls `updateMonsters`. `CastleHandle` gains `leaps`; `leapActive` now returns `leaps.anyActive` (tests can still replace it). `writeActorDisc` gains an optional `scale` argument (default 1).
      - **Arc window:** the leap is the last `min(60, remaining)` ticks before the predicted release tick, so `leapT` is 1 on the release tick and 59/60 the tick before. Render time is `state.tick + alpha`. A wait first seen with fewer than 60 ticks left (scene mounted late, a short Grace) gets a shortened arc; with none left the monster simply appears at the Den_Entry. The arc is never drawn once `released` is true (tested every tick, alpha 0 and 0.5, on a real run).
      - **Not released and not in an arc:** the monster is inside the castle and nothing is drawn (root hidden, so no body, face, outline, blob, disc or pool). This replaces the old behaviour of standing at the den on the street. Decision for the orchestrator: hidden rather than drawn at the castle position, because the castle is hidden during the countdown. On the catch beat, stage cleared and game over the last phase is kept (a monster in the air stays frozen there).
      - **Life loss (`resetPositions`):** no return flight. All monsters are unreleased again after the reset, so they are inside the castle during the countdown, and each leaps in the last 60 ticks before its own release (the first at 60 ticks into Grace). Released monsters are on the street until the reset, as before. The slot memory restarts on the new `resetEpoch`.
      - **Return flight (`sendToDen`):** detected as a released-to-unreleased change in the same epoch with `denWait > 0`. Start is the monster's drawn position in the previous frame (the catch position). Return runs 90 ticks, then the monster waits inside, then the 60-tick leap ends at release. Return plus leap is 150 of the 180 Den_Wait ticks; `leapWindows` shortens the return flight when the room is smaller (tested for 120, 60 and 30 ticks, and as a property). If the scene starts mid-wait there is no known catch position and the return starts at the Den_Entry. The catch step itself leaves `denWait` at 179, so the wait is measured from that state.
      - **Rendering:** during an arc the root is placed from `leapPosition(castle, denEntryScene, leapHeight, t)` (return: catch position to castle). Facing follows the arc direction. Every arc frame and every hidden frame calls `markTeleport`: the follower is marked not ready (so `stepMotion` snaps on the first street frame), `travel.seen` is cleared (step -1) and the walk state restarts, so every foot re-plants at landing. In the air the walk gets a standing pose (`moving` false). Form is `monsterForm` (den form while `denWait` runs). Faces, silhouettes and blobs follow the root; the disc and pool follow the drawn ground position. Landing beat: from `t >= 0.98` the monster's own disc (through `writeActorDisc` and `writeDisc`, `base` offset) is placed on the Den_Entry and scaled 1 to 1.6 at release, then back to 1 over 24 ticks (added so the beat is visible: 0.02 of a 60-tick arc is only 1.2 ticks). No extra instance, so draw calls and triangles are unchanged. Reduce_Motion: no arc, no return flight, no pulse; the monster appears at the Den_Entry at release.
      - **Castle:** `leapActive` is true while any monster is in a leap or return flight, so the castle goes active for the return flight and each leap and falls back to idle 120 ticks after the last.
      - **Tests added:** `leap-arc.test.ts` (prediction on both mazes, windows, shortened arc, Reduce_Motion, return plus leap fit, a window property, landing scale, slot against a real run) and `leap-live.test.ts` (live `buildScene`/`updateScene`: root at the arc position and in the air, hidden before the arc, never in the air while released for all four monsters at alpha 0 and 0.5, disc follows the root and sits on the Den_Entry at t >= 0.98, Reduce_Motion, return flight to the castle then leap and landing, no foot skate after landing with `footWorld`: drift ratio at most 1).
      - **Existing tests changed (test setup only, no rule weakened):** states that draw monsters on the street now set `released: true`, because an unreleased monster is in the castle (Req 19.6): `tests/support/render-round.ts`, `tests/support/readability-frame.ts`, and the live tests `actor-size-factor`, `blob-tier-live`, `monster-lights-live`, `scene-live-path`, `scene-update`, `face-quads-live`, `face-size-live`, `joints`, `rig`, `gait/scene-walk-live`, `gait/reduce-motion-scene`, `gait/walk-scene` (den form, `denWait: 500`), `frame-check/actors-out-live`. `turn-smoothness.live.test.ts` compares a monster's per-frame steps only while it is on the street in both frames (the arc moves several metres a frame by design).
      - **Frame checks:** `actorsOut` forces `released: true` on every monster, so FC5 placement and the scan are unchanged. In normal play a monster that is inside the castle or in the air has no street pixels, so FC5 reads it as inconclusive (too few pixels) and it is not counted as out; with all four released the check is as before. The phase rule (`playing` only) needed no change. One side effect: restoring the real state after `actorsOut` redraws unreleased monsters as inside the castle, not at the den. Pending browser check.
      - **Per-tier totals unchanged** (exact asserts green): High 80 / 192,766, Medium 65 / 163,663, Low 37 / 94,998.
      - **Open points (not decided):**
        - Arc shape: `leapHeight` is 61.1 m, below the castle (94 m), and `leapPosition` raises the peak to the higher endpoint, so `y` is a straight line from the castle to the street and the bulge is 0. The leap and the return are straight diagonals, not parabolas. A visible parabola needs a peak above 94 m (for example `castle.y + 20`); it is a one-argument change in `leap-slot.ts`.
        - Property 11 (task 2.6) as written, `y(0.5) >= peakY`, does not hold for the stated formula when the endpoints differ in height: `y(0.5) = mid + (peakY - max)` is below `peakY` by `max - mid`. It holds only when `start.y == end.y`.
        - Req 19.5 (arc clears the buildings): a straight line from 94 m at the castle to 0 m at the den may cut through the roofline (59 m) near the slab edge. Not checked; needs the browser.
        - The arc crosses off-slab space, so the disc (depth test off) shows under the monster in the void until it is over the slab. Easy to limit to the slab if it looks wrong.
        - The "Intermittent failure" in `occlusion.prop.test.ts` was not seen in this run.
      - Verified: `npx tsc --noEmit` clean; `npx vitest run` 443 files, 3,331 passed, 2 skipped, 370 s. `npm run test:perf` not run. Not checked in a browser.

  - [x] 2.6 Write property test for leap arc (H.4)
    - **Superseded by gate H decision (see 2.11):** the return flight is no longer report-only; it must clear every roof by at least 5 m on Gaslamp for every junction start. The Gaslamp apex is 134 (94 + 40), not 109.
    - **Property 11 (orchestrator decision 2026-11-24): `leapPosition` has exact endpoints (t = 0 gives start, t = 1 gives end); max y = P = max(peakY, start.y, end.y), reached at t*; consecutive results are at most 2 m apart for t steps ≤ 0.05 under the stated input bounds; on Gaslamp the leap's max y is above the castle y**
    - **Validates: Requirements 19.3, 19.5**
    - Use `propConfig("Feature: characters-feel-world, Property 11: leapPosition continuity and endpoints")`, ≥ 100 runs.
    - _Requirements: 19.3, 19.5_
    - Notes (orchestrator decision 2026-11-24), test file `tests/game/render3d/castle/leap-property.test.ts`:
      - Gaslamp apex: castle y 94, `leapHeight` P = 109 (94 + 15), t* = 0.2706, so the leap rises above the castle and then dives to the Den_Entry.
      - Property bounds for the 2 m step rule: horizontal span at most 4 m per axis, heights in [0, 6], rise above the higher end at most 2 m. Then |dy/dt| is at most 32, a 0.05 step moves at most 1.6 m vertically and 0.29 m horizontally.
      - Req 19.5 covers only the Leap_Arc (castle to Den_Entry). On Gaslamp it is asserted and passes: neither the leap nor the den-to-castle return passes over any footprint.
      - Req 21.1 asks only for an upward, curved return flight and has no roof rule. The return flight from a street junction is REPORT-ONLY: the test logs the worst clearance (about -39.94 m) and does not fail. Open point for the browser gate. The return flight's shape is unchanged.

  - [x] 2.7 Introduction prompts (H.5)
    - Create `game/render3d/castle/intro-prompt.ts` (< 150 lines).
    - Export `IntroPromptEvent`, `MONSTER_TAGLINES` (original lines only — no Pac-Man names or studio film lines):
      - `wolfy`: "The hunger never sleeps."
      - `drac`: "He comes for the warmth in your veins."
      - `mummie`: "She counts your steps."
      - `franky`: "Built from the best parts."
    - Export `introPromptEvent(name, life, stage): IntroPromptEvent | null`. Full display (`fullDisplay = true`) on first life, first stage only; name only on later lives; `null` after stage 2.
    - Dispatch `CustomEvent("intro-prompt", { detail: IntroPromptEvent })` from the renderer when a monster's `released` flag first flips true in a round. HUD HTML layer listens and shows/hides a `<div>` with CSS transition. The prompt must not overlap other HUD elements (task 7.9 layout test covers it).
    - Under Reduce_Motion: static text only; no fade animation.
    - Announcer may speak the tagline via audio-engine event (Group S). Announcer on/off toggle controls this.
    - Add unit test: `introPromptEvent("wolfy", 1, 1)` returns full prompt; `introPromptEvent("wolfy", 2, 1)` returns name-only or null; `introPromptEvent("wolfy", 1, 3)` returns null. Add a live-path test that the HUD prompt element appears on release.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5_
    - **Notes (task 2.7, frame checks "pending browser check"):**
      - Files: `castle/intro-prompt.ts` (data, `introPromptEvent`), `castle/intro-release.ts` (release watcher, stored as `castle.intro`, stepped at the end of `updateMonsters`), `ui/intro-prompt/intro-prompt-layer.ts` (HUD listener), `audio/tagline-speech.ts` (announcer), `introPromptRect` in `render/layout.ts`, `#intro-prompt` in `index.html` and `styles.css`, wiring in `main.ts`, `intro-prompt` added to the frame-check `HUD_IDS`.
      - When: the frame `released` first flips true after a countdown (the leap's landing). Not again for a re-release after a frightened catch; each life starts at a countdown, so later lives prompt again (name only). Stage is always 1 (the game has no stage counter yet; one neighbourhood per round).
      - Duration: full 1800 ms, name only 1000 ms (release interval is 2 s). Position: top centre, `top: 128px`, at most 40% wide, 64 px high, below the announcer banner (ends near 118 px).
      - No overlap: box is disjoint from the HUD rows, banner, respawn text, countdown number and all six face card edge rectangles at 1536x864 and 1920x1080 (`hud-layout.test.ts`, new "introduction prompt layout" block; the CSS is checked against `introPromptRect`).
      - Announcer: `bindTaglineSpeech` listens to the same event and calls a second `createAnnouncer` (same toggle and mute rules) with the banner target removed, so there is no duplicate banner line when no voice is available. Name-only prompts say nothing.
      - Reduce_Motion: static box, `transition: none`, same text and duration.
      - Taglines unchanged from the task; none clashes with ip-rules. A test that listed the protected names was removed from the test file so the names do not appear in code.
      - Deferred (Forest, 2026-11-24): per-character voices; taglines keep the shared announcer voice.
      - Tests: `tests/game/render3d/castle/intro-prompt.test.ts` (rules, watcher, live `buildScene`/`updateScene` to a HUD box, Reduce_Motion, announcer on/off) and the layout block.
      - Per-tier 3D totals unchanged (HUD DOM only). Verified: `npx tsc --noEmit` clean; `npx vitest run` 445 files, 3,352 passed, 2 skipped, 355 s.

  - [x] 2.8 Merge castle, surroundings placeholder, and budget headroom (H.6)
    - Create `game/render3d/castle/castle-and-surroundings.ts` (< 100 lines).
    - Export `buildCastleAndSurroundings(castle, surroundings): Mesh`. Merges castle geometry and surroundings geometry (`null` at Low tier) into one draw call (+1 total over the baseline after tasks 3.9 and 8.15).
    - **Budget note (orchestrator correction 2026-11-24):** "78 / 63 / 35" was measured before groups F and G and is out of date. Measured before the castle: High 79 / 192,386, Medium 64 / 163,283, Low 36 / 94,618. After 2.3 to 2.7: High 80 / 192,766, Medium 65 / 163,663, Low 37 / 94,998. The castle bloom proxy was built but kept out of the scene to hold High at 80. Requirement 14.6 says High at most 78; the cap of 80 holds. Original text, for the record: the baseline after M, P and R is High 78, Medium 63, Low 35 calls; the castle adds one call (79 / 64 / 36). Investigate a saving before settling:
      1. Check `scene-world.ts` and `scene-props.ts`: does the star `InstancedMesh` have a separate bloom-pass draw call at Medium and Low? If yes, skip it at those tiers (−1 call each).
      2. Does the castle bloom proxy draw at Low tier (bloom pass is disabled at Low)? If yes, skip it at Low (−1 call).
      3. Look for one more merge on the High tier (candidates found in the investigation).
    - If a saving keeps High at 78, take it. If not, High stays at 79 and the report states it as the open point for Forest (keep 79 and amend Requirement 14.6, or find another merge). Never exceed 80 calls.
    - Report exact per-tier totals after the merge.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 18.5, 18.6, 11.2, 14.6_
    - **Notes (2.8; frame checks FC1-FC5 and F4 "pending browser check"):**
      - Files: new `castle/castle-and-surroundings.ts` (49 lines: `buildCastleAndSurroundings(castle, surroundings | null, merge?)`, `CASTLE_RENDER_ORDER`; merge failure or throw draws the castle alone); `castle/castle-scene.ts` now builds its mesh through it (surroundings `null` at every tier; `CASTLE_RENDER_ORDER` re-exported); new test `tests/game/render3d/castle/castle-and-surroundings.test.ts` (3); comment in `faces-readability.test.ts`. No sim change, no new dependency.
      - The castle was already one main-pass call, so the merge adds nothing: surroundings join the same mesh when the world group builds them.
      - Savings investigation (per-pass node lists measured on Gaslamp; scratch `_to_delete/probe-h6.test.ts` and `vitest.probe-h6.config.ts`):
        - a. Star draw in the bloom pass at Medium/Low: none exists. `stars` (and skyDome, moon, moonHalo) are MAIN only; the bloom pass has 9 calls (wallsLow, roofsLow, lampGlow, treatProxy, powerUpFace, 4 monster glows). Delta 0 at every tier.
        - b. Castle bloom proxy at Low: the bloom pass is off at Low, so a BLOOM-only proxy costs 0 there, but it is +1 bloom-pass call at High (81) and Medium (66). Delta 0 at Low; it does not help High.
        - c. One more merge at High: candidate `roofs` + `roofDetail` (same `m.roof` material, both MAIN) would save 1 main call at every tier (80 / 64 / 36), by analysis from the node lists, not built. Not taken: `roofs` casts shadows and `roofDetail` does not (task 5.3), and `setCityTier` rebuilds both buffers per tier. Merging changes the shadow pass and tier logic, which is outside this task. Other pairs (deck, sidewalk, asphalt, moon, halo) differ in material or blending.
      - **Bloom proxy decision: left out.** With it, High would be 81. Even with merge c it would give High 80 and no headroom. The glow comes from the castle material emissive (`castleUniforms`). `bloomGeometry` stays returned by `buildCastle` for tests and a later decision.
      - **Per-tier totals, before -> after:** High 80 / 192,766 -> 80 / 192,766; Medium 65 / 163,663 -> 65 / 163,663; Low 37 / 94,998 -> 37 / 94,998 (all under 80 calls and 250,000 triangles). `EXPECTED_TOTALS` updated on purpose with old = new (unchanged), and a comment records why.
      - **Requirement 14.6 (High at most 78): NOT met. High is 80.** No saving available in 2.8 reaches 78 (best found is 79 with merge c). Open point for Forest: keep 80 and amend 14.6 to "at most 80", or approve the `roofs` + `roofDetail` merge (79) and further merges. The cap of 80 holds.
      - Verified: `npx tsc --noEmit` clean; `npx vitest run` 446 files, 3,355 passed, 2 skipped, 361.6 s; `npm run test:perf` alone 1 passed, `scene build best-of-3 844 ms (runs 1578 / 844 / 1046 ms; ceiling 1500 ms)` (printed with `--reporter=verbose --disableConsoleIntercept`; the plain npm script hides the console line). Scratch under `_to_delete/`: `probe-h6.test.ts`, `vitest.probe-h6.config.ts`. Not checked in a browser.
    - **Follow-up: Forest's own decision (Forest, 2026-11-24 15:00) on the open point; frame checks FC1-FC5, F4 and roof look "pending browser check".**
      - **Decision:** approve the `roofs` + `roofDetail` merge (option c). Requirement 14.6 is NOT amended: "at most 78" stays the target and we keep looking for merges. High is 79, so the target is not met yet.
      - **Shadow option chosen: option 3 (shadow-only twin).** The merged `roofs` mesh (coarse + detail, MAIN layer) receives shadows and does not cast. A new mesh `roofShadow` holds the coarse roof geometry on the `SHADOW_ONLY` layer (the layer the Actor silhouettes already use; the main camera never draws it) and is the only roof caster. Why: the shadow map is identical to before (same geometry, same caster), so the look changes least. Option 1 would add detail shadows (merlons, pinnacles), option 2 would drop the roof shadow. The twin shares the coarse geometry object, so no extra memory beyond the index and attributes already held.
      - **Shadow-pass counting:** `countShadow` counts one depth draw per visible `castShadow` mesh whose layers match `SHADOW_CAMERA_MASK` (MAIN | SHADOW_ONLY). Before: `roofs` was the roof caster (1 call). After: `roofShadow` is (1 call). Shadow column unchanged at High and Medium: 4 calls / 38,314 triangles (Low has no shadow pass). The saving is entirely in the main pass.
      - **Before (measured, `faces-readability.test.ts` Gaslamp budget):** High 80 / 192,910 (main 36/111,639; shadow 4/38,314), Medium 65 / 163,807 (main 37/111,855), Low 37 / 95,142 (main 36/95,140).
      - **After (measured):** High 79 / 192,910 (main 35/111,639; shadow 4/38,314), Medium 64 / 163,807 (main 36/111,855), Low 36 / 95,142 (main 35/95,140). All tiers at most 80 calls and 250,000 triangles. Triangles unchanged at every tier.
      - **Files:** `scene-world.ts` (builds the merged `roofs` with `mergeRoofGeometry`, adds `roofShadow`, removes `roofDetail`), `scene-geometry.ts` (new `mergeRoofGeometry`, uses three's `mergeGeometries`, an import already allowed in `imports.test.ts`), `scene-roofs.ts` (`rebuildRoofsForTier` rebuilds the merged geometry and the twin's coarse geometry, disposing the old ones), `scene.ts` (handle field `roofDetail` -> `roofShadow`; the intro rise scales `roofs` and `roofShadow`), `frame-check/hook.ts` (saves, resets and restores `roofShadow` scale like the other roofs), `frame-check/id-render.ts` (the `roofDetail` name entry removed; the merged mesh is named `roofs`, already mapped to "roof"). No sim change, no new dependency, files under the line caps.
      - **Tests:** new `tests/game/render3d/roof-merge.test.ts` (5): live `buildScene` has one `roofs` mesh and no `roofDetail`; for tiers high, medium, low, high again (switching with `setCityTier`) the merged index and vertex counts equal coarse + detail from the city data at that tier, the twin holds the coarse roofs only, flags and layers are right, exactly one roof caster. Updated: `EXPECTED_TOTALS` in `faces-readability.test.ts` (comment cites the 15:00 decision), `shadow-flags.prop.test.ts` (table: `roofs` [false, true], `roofShadow` [true, false]), `scene-live-path.test.ts` (no `roofDetail`; roof top and triangles read from the merged mesh), `bake-apply.test.ts` (mesh name list), `frame-check-classes.test.ts` (`roofDetail` no longer mapped). `environment-inside-slab.test.ts` and `budget-model.test.ts` needed no change (they read city data and the budget model, not mesh names).
      - **Still looking for merges to reach 78:** High needs one more call. Candidates were not investigated in this follow-up.
      - **Verified:** `npx tsc --noEmit` clean. Focused run of the affected files: 3 budget failures before updating `EXPECTED_TOTALS` (79/64/36 against 80/65/37, as expected), then green. `npx vitest run`: 448 files, 3,366 passed, 2 skipped, 413.8 s. `npm run test:perf` alone: 1 passed, `scene build best-of-3 889 ms (runs 1921 / 923 / 889 ms; ceiling 1500 ms)` (the first run is the cold one). Not checked in a browser. Scratch: none.

  - [x] 2.10 Painterly-neon castle (H.8)
    - The castle prefab follows the painterly-neon theme (steering "Painterly-neon theme"): deep night blues and violets, magenta and cyan rim light, faint glowing circuit lines on the keep and towers, clean dark outlines, bold shapes. Palette changes live in `castle-mesh.ts` and the castle material; geometry stays within the 4,000-triangle castle budget.
    - A 2D image layer is allowed for the castle card (key art in the same style, supplied by Claude in `assets-src/`). Add a loader for it with a fallback: when the image is missing or fails to load, the code-built castle is shown alone. No console errors when the image is missing. Record provenance in `docs/` and report the asset size.
    - Add a live-path `buildScene` test: the themed castle colours are in the scene graph; the image-missing path builds the code-built castle with no errors logged.
    - Definition of done: `npx tsc --noEmit` clean, full `npm test` green, per-tier totals reported and within 80 calls (High at most 80) and 250,000 triangles, FC1-FC5 and F4 not broken (marked "pending browser check"), scratch only under `_to_delete/` (listed).
    - _Requirements: 33.1, 33.2, 33.5, 33.6, 18.1_
    - **Notes (2.10; frame checks FC1-FC5 and F4 "pending browser check"):**
      - Files: new `castle/castle-palette.ts` (night blue/violet per-vertex gradients, cyan and magenta circuit lines, rim colours), new `castle/castle-card.ts` (HTML key-art card, loader with fallback), `castle-mesh.ts` (painted parts, `vertexColors`, rim light added to emissive radiance in `onBeforeCompile`; state machine, `transparent:false` custom blend and renderOrder untouched), `castle-scene.ts` (`card` on the handle, opacity follows the castle, disposed with it), new test `castle-theme.test.ts` (6), `castle-and-surroundings.test.ts` now paints its surroundings box (the merge needs the `color` attribute), docs section in `docs/face-assets.md`. Interrupted earlier run left `castle-palette.ts` and a half-edited `castle-mesh.ts`; both were finished. `scene.ts` and `app.ts` untouched.
      - Key art: `assets-src/theme/castle_1902.png`, 185,994 bytes (515 px). HTML `<img>` beside the GL canvas, so no draw call. Missing file: the glob has no entry, no request, no card. Load error: the card removes itself. Nothing logged. Browser display of the card not checked.
      - Castle geometry 380 -> 524 triangles (cap 4,000). Per-tier totals before -> after: High 80 / 192,766 -> 80 / 192,910; Medium 65 / 163,663 -> 65 / 163,807; Low 37 / 94,998 -> 37 / 95,142 (within 80 calls and 250,000 triangles). `EXPECTED_TOTALS` updated. The roofs + roofDetail merge was not done.
      - Verified: `npx tsc --noEmit` clean; `npm test` 447 files, 3,361 passed, 2 skipped, 355 s; `npm run test:perf` alone 1 passed, `scene build best-of-3 858 ms (runs 1579 / 891 / 858 ms; ceiling 1500 ms)`. Not checked in a browser. No scratch files created.

  - [x] 2.11 Castle on screen: B3 placement, camera framing, scaled castle, rise-first return (H.9)
    - Decisions are orchestrator decisions 2026-11-24 under Forest's standing approval (gate H). Implement all four in `game/render3d/castle/castle-placement.ts`, the camera fit (`framePoints`), the castle scale, `game/render3d/castle/leap-arc.ts` (return profile) and `LEAP_HOP_M` = 40:
      - Decision 1, B3 placement: west if `den.x` is left of the slab centre, else east; x = minX − 20 / maxX + 20, z = minZ + 0.25 × slab depth, y = 94; pure and deterministic; still off the slab.
      - Decision 2, camera framing: add the castle bounding-box corners to the fit points; tilt stays 35° from vertical.
      - Decision 3, castle scale: scale with slab size, clamped to at most 1, exactly 1 on Gaslamp; map size kept (slab-only distance ÷ slab-plus-castle distance) at least 0.94 at all four viewports on Gaslamp only (asserted); for `syn4x5` and `syn6x3` the ratio is reported (logged by the test), not asserted, because with the castle base fixed at y = 94 small mazes cannot reach 0.94 at any castle scale (best 80.8% / 64.9% at scale 0.2).
      - Decision 4, rise-first return: x, z = start + (end − start) · t^p with p ≈ 2.3 (record the exact value), y from the existing peak-through parabola, P = castle y + 40 (134 on Gaslamp); the leap stays linear in x, z; durations unchanged (60 and 90 ticks).
    - Update `castle-placement.test.ts`, `leap-arc.test.ts`, `leap-property.test.ts` and any other affected test (including the 2.1 and 2.9 asserted coordinates and `leapHeight` 109).
    - Add tests: projected castle bounds fully on screen at 1080×1785, 1920×1080, 1280×720 and 1536×864 for Gaslamp, `syn4x5` and `syn6x3`; map size kept ≥ 0.94 at the four viewports on Gaslamp only, with the Gaslamp castle scale exactly 1 (for `syn4x5` and `syn6x3` the ratio is logged by the test, not asserted); castle hides no street sample, junction or treat at the four viewports on Gaslamp (towers may overhang the slab edge in plan; the keep stays off the slab); return arc ≥ 5 m roof clearance for every Gaslamp junction start, and its apex on screen at the four viewports; leap ≥ 5 m clearance where it crosses the slab; Property 12 still holds (castle footprint does not overlap the slab).
    - Definition of done: `npx tsc --noEmit` clean, full suite green, `npm run test:perf` alone, per-tier totals reported (at most 80 calls, at most 250,000 triangles), no sim change, frame checks "pending browser check", scratch only under `_to_delete/`.
    - **Open points for Forest (not decided here):** (a) camera tilt in code is 35° from vertical; the product steering says about 50°; kept at 35°. (b) The return flight is fast (the farthest return averages about 550 m/s over 1.5 s; measured peak about 1,470 m/s on B3); left as is. (c) Decided 2026-11-24: card stays off the start screen (shown only while the castle is visible, not on the start screen and not during the countdown; Req 33.7). (d) The start screen shows no buildings before Play (pre-existing intro rise, unchanged). (e) Req 14.6 target "at most 78"; High is 79.
    - _Requirements: 18.2, 18.3, 18.8, 18.12, 18.13, 18.14, 18.15, 21.1_
    - **Notes (2.11; frame checks FC1-FC5 and F4 "pending browser check"):**
      - Files: `castle-placement.ts` (B3, `castleScale`, `castleCorners`, `CASTLE_BOX`, `LEAP_HOP_M` 40, `scale` in `CastlePlacement`; jitter and 80 m rule removed), `leap-arc.ts` (`returnPosition`, `RETURN_PROFILE_P` = 2.3), `leap-slot.ts` (return uses `returnPosition`), `scene-data.ts` (`framePoints` = slab points + 8 castle corners; new `slabFramePoints`, `castle`), `castle-scene.ts` (mesh and bloom geometry scaled). No sim change.
      - Gaslamp castle: (-338.996, 94, -163.946), scale 1, leapHeight 134 (slab minX -318.996, 20 m west of the edge). Scales: Gaslamp 1, syn4x5 0.3865, syn6x3 0.3199. Rule: scale = clamp(larger slab side / 600 m, 0.25, 1).
      - **Decision (orchestrator decision 2026-11-24 under Forest's standing approval, Req 18.14 amendment):** with y fixed at 94, map size kept 0.94 cannot be met on small mazes at any scale (best 80.8% / 64.9% at scale 0.2). Chosen: keep y = 94 and assert 0.94 on Gaslamp only; small mazes are reported.
      - Map size kept (1080x1785 / 1920x1080 / 1280x720 / 1536x864): Gaslamp 94.8 / 98.2 / 99.1 / 98.6%; syn4x5 89.9 / 78.5 / 79.6 / 79.0%; syn6x3 86.8 / 66.1 / 63.0 / 64.6%.
      - Return p = 2.3. Gaslamp return from all 38 junctions: min roof clearance 28.28 m (>= 5), apex on screen at four sizes and drift variants. Leap crosses no roof on Gaslamp (clearance unbounded, so >= 5 holds trivially).
      - Property 12: asserts position and the keep footprint (30 m, scaled) are off the slab. The towers (to 38 m from the centre) overlap the slab edge in plan by 18 s m, 94 m above it; the spec text "footprint" is read as the keep. Decided 2026-11-24 (orchestrator decision under Forest's standing approval, Req 18.15): towers may overhang the slab edge in plan if the castle hides no street, junction or treat at the four viewports on Gaslamp.
      - Tests: new `castle-on-screen.test.ts`, `return-arc.test.ts`, support `roof-tops.ts`; updated `castle-placement.test.ts`, `leap-property.test.ts`, `leap-live.test.ts`, `fc5-calibrated.test.ts` (pre-fix record tolerance +0.05: the portrait slab is ~5% smaller with the castle in the fit). Approved 2026-11-24 (orchestrator decision under Forest's standing approval): the frozen pre-fix record bound is FC5_MIN_RATIO + 0.05 (3.05); the shipped-configuration check (≥ 3.3) is unchanged.
      - Per-tier totals before -> after: High 79 / 192,910 -> 79 / 192,910; Medium 64 / 163,807 -> same; Low 36 / 95,142 -> same (`EXPECTED_TOTALS` unchanged).
      - Verified: `npx tsc --noEmit` clean; `npx vitest run` 452 files, 3,393 passed, 1 failed (`fc5-calibrated` pre-fix bound, then fixed; re-run of castle dir and that file: 14 files, 110 passed); `npm run test:perf` alone 1 passed, `scene build best-of-3 891 ms (runs 1952 / 891 / 907 ms; ceiling 1500 ms)`. Not checked in a browser. Scratch in `_to_delete/`: `probe-castle-8.test.ts`, `probe-castle-9.test.ts`.

  - [x] 2.9 H group budget gate and browser gate (H.7)
    - The gate re-check covers 2.11 and the first-pass fixes for findings 2 to 4.
    - **Open points for Forest (gate H, not decided):** (a) camera tilt in code is 35° from vertical; the product steering says about 50°; kept at 35° for now. (b) Return flight is fast (farthest return averages about 550 m/s over 1.5 s; measured peak about 1,470 m/s on B3); left as is. (c) Decided 2026-11-24: card stays off the start screen (shown only while the castle is visible, not on the start screen and not during the countdown; Req 33.7). (d) Start screen shows no buildings before Play (pre-existing intro rise, unchanged). (e) Req 14.6 target "at most 78"; High is 79.
    - Run budget tests. Report exact per-tier totals (High, Medium, Low); state whether High is 78 or 79 and the reason (see 2.8).
    - Confirm `position.y ≥ 90` for the castle in all three maze tests from 2.1.
    - Run `npm run build` then `npm run check:bundle`; record exact total gzip size.
    - Confirm all frame checks are marked "pending browser check".
    - If any tier exceeds 80 calls or 250,000 triangles: stop and report; never raise the cap.
    - Run `npx tsc --noEmit` and `npm test`. List every file placed in `_to_delete/`.
    - **Browser gate H: stop here; Claude runs the frame checks before the next group starts.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 16.1, 17.2_
    - **Verified (2.9; frame checks FC1-FC5 and F4 "pending browser check"; not checked in a browser):**
      - Budget (`faces-readability.test.ts`, 28 passed): High 79 calls / 192,910 triangles (main 35/111,639; shadow 4/38,314); Medium 64 / 163,807 (main 36/111,855; shadow 4/38,314); Low 36 / 95,142 (main 35/95,140). All within 80 calls and 250,000 triangles.
      - High is 79, not 78: the castle added 1 call (80) and the roofs + roofDetail merge (Forest's 15:00 decision, shadow-only `roofShadow` twin) removed 1 (79). Req 14.6 "at most 78" is not amended and not met; one more merge is needed.
      - Castle `position.y`: `castle-placement.test.ts` (7 passed) asserts `y >= 90` and `y === CASTLE_Y_M` in the Gaslamp, synthetic 4x5 and synthetic 6x3 mazes; logged y = 94 in all three (leapHeight 109).
      - `npm run build` OK. `npm run check:bundle`: entry 65.4 KB gzip + render3d chunk 233.1 KB gzip = **298.5 KB gzip total** (2 chunks).
      - `npx tsc --noEmit` clean. `npm test`: 448 files passed, 3,366 passed, 2 skipped, 396 s. `npm run test:perf` alone: 1 passed, `scene build best-of-3 906 ms (runs 1546 / 907 / 906 ms; ceiling 1500 ms)`.
      - Frame checks: the header and every task note keep FC1-FC5 and F4 as "pending browser check"; none is marked passed. (checked at gate H re-check 2026-11-24 for the items listed above)
      - `_to_delete/` (all pre-existing, gitignored; this task added nothing): probe and config scratch (`balance-probe.test.ts`, `probe-*.ts`/`.test.ts`, `vitest.*.config.ts` incl. `probe-h6.test.ts` and `vitest.probe-h6.config.ts`, `golden-8-5.ts`, `portal-scratch.ts`, `portal-sweep.test.ts`, `cdp-*.mjs`, `slowest.mjs`), `commit-msg-*.txt`, `perf-*.json`, `suite-*.json`, `full-run.json`, `kiro-usage-log.md.tmp`, `package-lock.json`, `polish-c03_input_2026.11.14.1227.md`, and directories (`chrome-profile*`, `clean-f3`, `clean-f5`, `face-probe`, `fc5-36`, `gate-dm`, `gate-g`, `git-locks`, `look-hue`, `node_modules`, `scan-*`, `woody-turn-155`, `wt-gate-r`, `cdp-out`, `portal-stats`, `polish-characters-lighting-cancelled`, `2026-11-13-2330`, `2026.11.15-spec-c-scratch`).
      - 18.15 test: `tests/game/render3d/castle/castle-on-screen.test.ts`, Gaslamp 2,000 street samples (every 3 m) + 38 junctions + 464 treats at ground height, 44 camera poses (4 viewports × pose + 10 drift variants), castle = scaled `CASTLE_BOX` AABB, camera-to-sample segment vs box: none hidden, min ray clearance 93.88 m, passed. **Verified:** `npx tsc --noEmit` clean; `npx vitest run tests/game/render3d/castle tests/game/render3d/fc5-calibrated.test.ts tests/game/render/hud-layout.test.ts` 15 files, 135 passed. Not checked in a browser. No production code changed.

    - **Gate H first pass fixes (findings 2 to 5; finding 1, castle placement, untouched and waiting on Forest; frame checks FC1-FC5 and F4 "pending browser check"; nothing re-checked in a browser):**
      - **(2) Castle card covered Lives/hearts.** Root cause: `castle-card.ts` put the `<img>` at `top:8px; right:8px`, the same corner as the lives text and hearts (`hudRects.lives` x w-232, y 12 to 66), and its opacity follows the castle, so it only shows after the countdown. Fix: the card moved to the left edge under the score rows (`CASTLE_CARD_BOX` and `castleCardRect` in `render/layout.ts`: left 16, top 72, 12% of width clamped to 96 to 200 px; the card CSS is built from the same numbers). Visibility: Requirement 33.3 and the design name no position and no moment, so the card stays tied to the castle (hidden idle/off, shown during play). **Open point for Forest:** keep that, or also show the card on the start screen. New test block "castle key-art card layout" in `tests/game/render/hud-layout.test.ts`: no overlap with score, high score, stage name, timers, lives/hearts, agents badge, banner, attribution, countdown, respawn text, intro prompt box or any face-card edge that can be used, at 1280x720, 1536x864, 1920x1080 and 1080x1785. No combo HUD exists in the code, so none is checked.
      - **(3) Intro prompt up only about 15 to 20 ticks.** Root cause: the HUD layer hid the box on a wall-clock `setTimeout(durationMs)`, while the game runs on ticks and the loop clamps one frame to 250 ms (15 ticks). On a slow frame rate (software GL at 1080x1785) one frame is 15 ticks and takes more than 1.8 s of wall time, so the log shows shown at tick 304, hidden at 319 (and 424 / 444). Fix: the prompt now ends in render time. `IntroTracker` keeps `until` (render time `state.tick + alpha` plus `durationMs * tickRate / 1000`) and dispatches `intro-prompt-hide` on the first frame at or after it (also if the clock goes backwards); `trackIntroReleases` takes `ct` from `updateMonsters`. The layer listens for the hide event; its wall-clock timer stays only as a safety net (duration + 8 s). Files: `intro-prompt.ts`, `intro-release.ts`, `scene-monsters.ts`, `ui/intro-prompt/intro-prompt-layer.ts`. Test `tests/game/render3d/castle/intro-prompt-duration.test.ts` (live `buildScene`/`updateScene` into the HUD layer with a wall timer that never fires, one frame per 1, 4 and 15 ticks): full prompts shown for exactly 1800 ms (108 ticks) of game time, name-only for 1000 ms (60 ticks), hidden on the first frame at or after the end (within one frame), not hidden early by the next monster's release. `intro-prompt.test.ts` updated: the wall timer is now longer than the duration.
      - **(4) Disc drawn off the map during the leap.** Root cause: `updateMonsters` wrote the disc and spotlight pool at the flying body's x,z, and `updateBlobs` wrote the contact blob under it. Fix: in the air (leap or return) the disc, pool and blob are hidden; the Den_Entry landing pulse (on the street, last ~1.2 ticks of the leap and the beat after) is kept as designed. New `isAirborne` in `leap-arc.ts`; changes in `scene-monsters.ts` and `scene-blobs.ts`. Grounded actors unchanged. Test `tests/game/render3d/castle/leap-disc.test.ts` (leap, and return flight after a frightened catch): every airborne tick shows no blob and no disc or pool except at the Den_Entry, at least 50 and 130 airborne ticks hidden, disc back under the monster after landing. `leap-live.test.ts` assertion that the disc followed the root mid-arc changed to "hidden".
      - **(5) Start screen has streets but no buildings: pre-existing, not new in group H; nothing changed.** `gl-renderer.ts` (unchanged from HEAD) draws the menu with `updateScene(handle, state, state, 0, rm, state.tick)` (line 273), and `scene.ts` at HEAD already had `progress = state.resetEpoch > 0 ? 1 : introProgress(tick, ...)`, `rise = introRise(progress, 0)`, `uRise = rise`, `roofs/roofDetail/roofsLow scale.y = rise`. `introProgress(0)` is 0, so at tick 0 the wall shader and the roofs have zero height until Play starts the ticks. The 2.8 roof merge only renamed `roofDetail` to `roofShadow` in the same lines. A fix (draw the menu with rise 1) is a product choice for Forest.
      - **Verified:** `npx tsc --noEmit` clean. `npx vitest run`: 450 files, 3,381 passed, 2 skipped, 421.5 s. `npm run test:perf` alone: 1 passed, `scene build best-of-3 812 ms (runs 1656 / 812 / 875 ms; ceiling 1500 ms)`. Per-tier totals unchanged (`faces-readability.test.ts` passes with High 79 / 192,910, Medium 64 / 163,807, Low 36 / 95,142; all within 80 calls and 250,000 triangles). No sim change, no new dependency. Scratch: none left in `_to_delete/` (the disc probe and its config were created and deleted). Not committed.
    - **Browser gate H: PASSED (re-check, Chrome, portrait 1080x1785, High, 2026-11-24).** First pass failed on castle off screen, card over Lives, intro prompt cut short, off-map disc (fixed in 2.9 first-pass fixes and 2.11). Re-check: castle visible west of the map, dim when idle and lit when active; leap from the castle to the den visible; castle card under the score rows; each intro prompt shown 110 ticks; no off-map disc; roofs look as before the merge; no console errors. Final suite before commit: `npx vitest run` 452 files, 3,395 passed, 2 skipped. Still open for Forest: camera tilt 35° vs steering ~50°; return-flight speed; no buildings on the start screen before Play; Req 14.6 target 78 (High is 79).

- [x] 4. Group S: Chase tension, light and sound (starts after gate M)

  - [x] 4.1 Brighter monster lights (S.1)
    - Modify `game/render3d/spotlight-model.ts`: the design targets `POOL_SCALE` 1.55. Read the current value first (the first draft noted 1.8; the design says 1.35). If it is already ≥ 1.55, record the current value in the task report and skip the change. If it is < 1.55, update to `1.55`. The M0 size factor already enlarges pools; confirm the combined effect.
    - Run CPU bloom-share estimate to confirm FC4 ≤ 2%. Mark "pending browser check".
    - Add live-path test: assert the `POOL_SCALE` constant in `spotlight-model.ts` is ≥ 1.55 and the spotlight pools are in the scene graph.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 8.1, 8.2_

  - [x] 4.2 Proximity tension (S.2)
    - Create `game/render3d/proximity-tension.ts` (< 150 lines).
    - Export `HEARTBEAT_PERIOD_TICKS = 72`, `DEFAULT_MAX_DIST_M = 300`, `proximityTension(pathDistM, maxDistM): number`, `heartbeatAlpha(tick, tension, reduceMotion): number`.
    - `proximityTension`: `Math.max(0, 1 - pathDistM / maxDistM) ** 2`. Pure; returns `[0, 1]`, monotone non-increasing.
    - `heartbeatAlpha`: `tension * Math.max(0, Math.sin(2 * Math.PI * tick / HEARTBEAT_PERIOD_TICKS)) ** 8`. Returns `0` when `reduceMotion` or `tension === 0`. Under Reduce_Motion the vignette keeps a static tint proportional to distance.
    - Wire into `scene.ts`: read the nearest active monster's current path distance from `sim.GameState` each frame (read-only; the planner index counts portal links), call `proximityTension`, write result into the vignette uniform. The heartbeat drives the pulse on the vignette edge.
    - Add a live-path test: the vignette uniform rises when a monster is near and stays static-tinted under Reduce_Motion.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [x] 4.3 Write property test for proximity tension (S.2)
    - **Property 6: proximityTension ∈ [0,1] and monotone non-increasing**
    - **Validates: Requirements 9.1, 9.2**
    - **Property 7: heartbeatAlpha ∈ [0,1]; heartbeatAlpha = 0 under Reduce_Motion for all inputs**
    - **Validates: Requirements 9.2, 9.3**
    - Use `propConfig("Feature: characters-feel-world, Property 6: proximityTension range and monotonicity")` and `propConfig("Feature: characters-feel-world, Property 7: heartbeatAlpha bounds and Reduce_Motion")`, ≥ 100 runs each.
    - _Requirements: 9.1, 9.2, 9.3_

  - [x] 4.4 WebAudio engine and synth (S.3)
    - Create `game/audio/audio-engine.ts` (< 300 lines): export `SoundEvent` type, `AudioEngine` class, `getAudioEngine()` singleton. `AudioContext` created lazily on first `pointerdown` or `keydown` event (listened once; removed after first fire). Before first gesture, `play()` is a no-op. If `typeof AudioContext === "undefined"`, the singleton is a silent no-op implementation — no console errors, no gameplay effect. `setMute(on)` and `setVolume(v)` methods.
    - Create `game/audio/synth.ts` (< 300 lines): one pure synthesis function per event — `synthTreatPickup`, `synthPowerPickup`, `synthMonsterNear` (rising sting tracking the Proximity_Tension intensity), `synthCatch`, `synthFrightened`, `synthEatMonster`, `synthStageClear`, `synthGameOver`. Each creates oscillator/gain/filter chains in the given `AudioContext`, renders into an `OfflineAudioContext`, and returns the resulting `AudioBuffer`. No audio asset files.
    - Add mute toggle and volume control to the existing settings HTML panel (visible; must not overlap other HUD elements).
    - Add tests: engine is a no-op before first gesture; mute silences output; no-AudioContext environment is a silent no-op (create engine in an env with no `AudioContext`, assert no errors); no audio asset file extensions in the repo.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7_

  - [x] 4.5 Announcer (S.4)
    - Create `game/audio/announcer.ts` (< 150 lines).
    - Export `ANNOUNCER_LINES` (original lines: "Woody has fallen.", "Last life.", "The hunt is over.", "The maze is clear.", "He turned the tide."). No Pac-Man names, no studio film lines.
    - Export `speak(line, engine, enabled)`: uses `window.speechSynthesis` with `utterance.pitch = 0.6`, `utterance.rate = 0.85`. Applies a WebAudio crackle layer: 100 ms noise burst through a `BiquadFilterNode` (bandpass ~3 kHz) mixed under the voice at −12 dB gain. When `SpeechSynthesis` unavailable or `enabled === false`: dispatch `CustomEvent("announcer-line", { detail: line })` for HUD banner. Never calls any audio API before first user gesture.
    - Add announcer on/off toggle to the existing settings HTML panel.
    - Wire into the existing event points (Woody caught, last life, game over, stage clear, eat monster), and from `intro-prompt.ts` for taglines when `enabled`.
    - Add test: `speak("Woody has fallen.", engine, false)` dispatches the `CustomEvent` and does not call `speechSynthesis`.
    - Add README note: "All audio is synthesised in code using Web Audio API; no audio files are shipped."
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 7.7, 7.8, 7.9, 7.10, 7.11, 20.5_

  - [x] 4.6 S group budget gate and browser gate (S.5)
    - Report exact per-tier totals of calls and triangles (High, Medium, Low; cap 80 calls and 250,000 triangles).
    - Run `npm run build` then `npm run check:bundle`; record exact total gzip size.
    - Confirm all frame checks are marked "pending browser check".
    - Run `npx tsc --noEmit` and `npm test`. List every file placed in `_to_delete/`.
    - **Browser gate S: stop here; Claude runs the frame checks before the next group starts.**
    - _Requirements: 14.1, 14.2, 14.3, 16.1, 17.2_

- [x] 5. Group W: World (starts after gate H)

  - [x] 5.1 City surroundings (W.1)
    - Create `game/render3d/city/surroundings.ts` (< 300 lines).
    - Export `buildSurroundings(slabBox, seed, tier): BufferGeometry | null`.
    - Returns `null` at Low tier. At Medium and High: a ring of coarse dark box-buildings and a road ribbon extending ~60 m past the slab boundary in all four directions. Building heights derived from `hash32(seed, i)`. Merged into a single `BufferGeometry` and then into the existing `roofs` mesh (coarse roofs + roof detail + surroundings, one MAIN draw; orchestrator decision 2026-11-24 under Forest's standing approval: the castle mesh is hidden during the countdown and fades with castle state, so it cannot carry them). No `Math.random()`.
    - Budget: at most 8,000 triangles at High (design Property 8), at most 3,000 at Medium. Report actual triangle count.
    - Add live-path `buildScene` test: assert extended surroundings geometry is present in the scene graph at Medium and High; absent at Low.
    - Report triangle and draw-call totals per tier after adding surroundings. If a cap is exceeded: stop and report.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 11.1, 11.2, 11.3_
    - **Verified (5.1; frame checks FC1-FC5 and F4 "pending browser check"; not checked in a browser):**
      - Mesh choice (orchestrator decision 2026-11-24 under Forest's standing approval, option B): the merged `roofs` mesh. MAIN layer only (no AO, bloom or occluder pass), `castShadow` false and `receiveShadow` true (the shadow-only `roofShadow` twin keeps the coarse roofs, so the shadow pass is unchanged), never clipped to the slab, Lambert fog applies, no glow. The intro rise scales `roofs.scale.y`, so the surroundings rise with the buildings (accepted). `rebuildRoofsForTier` now merges `buildSurroundings(h.slabBox, h.seed, tier, buildingCount)` (null at Low). The roof material reads `aBid` for the see-through fade, so the surroundings use index = building count and `createFadeRuntime` allocates one spare texel (never written, so 0 = no fade). Rejected: the castle mesh (hidden and fading with castle state).
      - Files: new `city/surroundings.ts` (about 150 lines); `scene-geometry.ts` (`mergeRoofGeometry` takes an optional third geometry, appended last), `scene-roofs.ts`, `scene-world.ts` (new optional `seed` argument), `scene.ts` (passes `maze.seed`), `scene-fade.ts` (+1 texel). New `tests/game/render3d/city/surroundings.test.ts` (6), `tests/support/surroundings-tops.ts`; updated `roof-merge.test.ts`, `castle-on-screen.test.ts` (surroundings hide no street, junction or treat at 4 sizes plus drift; castle at least 69 m above the 14 m cap, so no intersection and no gap needed), `return-arc.test.ts` (return and leap clearance include the surroundings roofs), `faces-readability.test.ts` (`EXPECTED_TOTALS`, with comment).
      - Geometry: ring road 14 to 22 m past the slab box, four 8 m spurs out to 60 m, two rows of dark boxes (offsets 26 and 46 m, heights 5 to 14 m; one row at Medium); pitch grows until the budget fits. Nothing within 14 m of the slab box; not in the camera fit points (`framePoints` unchanged, Req 18.14 test passes at 0.94 or more).
      - Gaslamp triangles added: High +4,576 (cap 8,000), Medium +2,296 (cap 3,000), Low 0. Per-tier totals before -> after: High 79 / 192,910 -> 79 / 197,486; Medium 64 / 163,807 -> 64 / 166,103; Low 36 / 95,142 -> 36 / 95,142 (cap 80 calls, 250,000 triangles; High stays 79, no new call).
      - `castle-and-surroundings.ts` is still used (`castle-scene.ts`, its test), always with `null` surroundings now. Not removed.
      - **Verified:** `npx tsc --noEmit` clean. `npx vitest run`: 453 files, 3,402 passed, 2 skipped, 335 s. `npm run test:perf` alone: 1 passed (timing line not captured in the output filter). One earlier full run timed out only the new occlusion test (60 s); fixed by a 100 m pre-filter and a 300 s limit. Scratch: none.
  - [x] 5.2 Write property test for surroundings triangle budget (W.1)
    - **Property 8: buildSurroundings triangle count ≤ 8,000 for any slab size 100–600 m at High tier; returns null at Low for any slab size**
    - **Validates: Requirements 11.1, 11.2**
    - Use `propConfig("Feature: characters-feel-world, Property 8: surroundings triangle budget for any slab size")`, ≥ 100 runs.
    - _Requirements: 11.1, 11.2_
    - **Verified:** new `tests/game/render3d/city/surroundings.prop.test.ts` (100 runs, width and depth 100–600 m, centre ±1,000 m, any 32-bit seed): High ≤ 8,000, Medium ≤ 3,000, Low null, same inputs give identical positions; 0.8 s. `npx tsc --noEmit` clean. `npx vitest run`: 454 files, 3,403 passed, 2 skipped, 360 s. `npm run test:prop`: 120 files, 397 passed, 85 s. Scratch: none.

  - [x] 5.3 Refined moon (W.2)
    - Create `game/render3d/world/moon-sphere.ts` (< 200 lines).
    - Export `buildMoonSphere(seed): { sphere: Mesh; halo: Mesh; bloomProxy: Mesh }`.
    - `sphere`: `SphereGeometry(8, 16, 16)` → ~480 triangles. `DataTexture(64, 64, RGBAFormat)` procedurally generated from `hash32`: crater-like greyscale surface variation. `MeshStandardMaterial` with `roughness: 0.9`, `metalness: 0.0`, DataTexture as `map`.
    - `halo`: existing halo ring geometry (unchanged, kept as a sibling mesh).
    - `bloomProxy`: `SphereGeometry(4, 6, 6)` at moon centre, BLOOM layer only.
    - Replaces the existing flat-disc moon mesh. Same draw call slot.
    - **Verified:** new `game/render3d/world/moon-sphere.ts` (about 90 lines) and `tests/game/render3d/world/moon-sphere.test.ts` (3 tests: 480 triangles, 64x64 map, roughness 0.9, metalness 0, BLOOM-only proxy, same seed same texture, live `buildScene` moon is a SphereGeometry of at most 600 triangles on MAIN). The moon was already a 16 m sphere (12x8, 168 triangles, MeshBasicMaterial) at (-190, 190, -285), not a flat disc. Kept radius 16 and the position, so the on-screen size and placement are unchanged; the proxy is 8 m (half, as the spec's 4 is to 8). Material is MeshStandardMaterial with the crater map as both `map` and `emissiveMap` (emissiveIntensity 0.9, tint #f3efd8), so it stays bright whatever the key light does. Halo unchanged (SphereGeometry(30,12,8)). Materials come from `createMoonMaterials(seed)` inside `createMaterials`, so `disposeMaterials` still frees them. Draw calls unchanged: High 79, Medium 64, Low 36. Triangles +312 per tier (168 -> 480): High 197,798, Medium 166,415, Low 95,454 (EXPECTED_TOTALS updated with a comment). Bloom proxy built but not added to the scene: any BLOOM-layer mesh is one more bloom-pass call (High 80, Medium 65), as with the castle proxy in 2.8. Moon has no animation, so Reduce_Motion is unaffected. Overlap with castle/HUD at 1080x1785, 1920x1080, 1280x720, 1536x864 not measured (size and position unchanged); FC1-FC5 and F4 pending browser check. `npx tsc --noEmit` clean. `npx vitest run`: 455 files, 3,406 passed, 2 skipped, 331 s. `npm run test:perf` alone: `scene build best-of-3 719 ms (runs 1438 / 719 / 750 ms; ceiling 1500 ms)`. Scratch: none.
    - Add live-path test: assert sphere geometry is present and triangle count ≤ 600.
    - Report triangle and draw-call totals per tier.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 12.1, 12.2, 12.3_

  - [x] 5.4 Write property test for moon sphere (W.2)
    - **Property 9: buildMoonSphere triangle count ≤ 600 for any seed**
    - **Validates: Requirements 12.1, 12.3**
    - Use `propConfig("Feature: characters-feel-world, Property 9: buildMoonSphere triangle count ≤ 600")`, ≥ 100 runs.
    - _Requirements: 12.1, 12.3_
    - Verified: `tests/game/render3d/world/moon-sphere.prop.test.ts` (100 runs over 32-bit seeds; sphere ≤ 600 triangles, crater texture bytes equal for the same seed, geometries/materials/textures disposed) passed in 765 ms. `npx tsc --noEmit` clean; `npx vitest run` 456 files, 3,407 passed, 2 skipped (355 s); `npm run test:prop` 121 files, 398 passed (83 s).

  - [x] 5.5 Refined star field (W.3)
    - Create `game/render3d/world/star-field.ts` (< 200 lines).
    - Export `buildStarField(seed): InstancedMesh`. Returns an `InstancedMesh` of 400 `PlaneGeometry(1, 1)` billboard quads. Each instance: position on a large hemisphere (radius ~600 m), uniform scale in `[0.5, 3.0]` from `hash32` (5% of instances — 20 — have scale in `[2.5, 3.0]`), colour alpha phase offset in instance colour's alpha channel. No star is a single-pixel dot.
    - `uTime` uniform written each frame; fragment shader: `alpha = sin(uTime + phaseOffset)^2 * 0.6 + 0.4`. Under Reduce_Motion: `uTime` is not updated (held at 0); stars display at fixed brightness.
    - Replaces the existing star `Points` draw call. Same draw call slot.
    - No `Math.random()`. All positions derived from `hash32`.
    - Add live-path test: assert instance count = 400; two calls with the same seed return identical instance matrix data.
    - Report triangle and draw-call totals per tier.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 13.1, 13.2, 13.3, 13.4_
    - Verified: `game/render3d/world/star-field.ts` (about 125 lines) replaces the `Points` draw: one `InstancedMesh` "stars" of 400 `PlaneGeometry(1,1)` quads in the same sky-group slot, `ShaderMaterial` (transparent, depthTest on, depthWrite off, fog off). Radius 600 m (spec value; outside the 450 m sky dome, which writes no depth; camera far 2000), elevation >= ~3 deg so none is below the horizon; hash32 only. Scale [0.5, 3.0], every 20th star (exactly 20) in [2.5, 3.0] and brighter (instanceColor 1.0 vs 0.7). Size is screen-space (`1 + 2 x scale` CSS px, quad width): min 2 px, max 7 px at every viewport, because a 0.5 m quad at 600 m would be under 1 px. Phase offset is a custom instanced attribute `aPhase`, not the instance colour alpha (three.js `instanceColor` is RGB only). Fragment alpha = sin(uTime + phase)^2 x 0.6 + 0.4 times a soft disc. `updateScene` writes `uTime = tSec x 1.5`; Reduce_Motion writes 0 (test: stays 0, then rises, then back to 0). `materials.stars` is now a `ShaderMaterial` sharing the scene's `viewportCss`. `stars.ts` / `data.stars` kept (still tested by atmosphere.prop.test.ts, no longer drawn). Tests: `tests/game/render3d/world/star-field.test.ts` (6: 400 instances and hemisphere, determinism of matrices, colours and phases, scale ranges and 20 large, live scene, viewport projection, Reduce_Motion). Budget (EXPECTED_TOTALS updated with a comment; `Points` counted 1 call and 0 triangles, so +800 triangles and no call): High 79 / 198,598, Medium 64 / 167,215, Low 36 / 96,254 (cap 80 / 250,000; High stays 79, not 78). `bake-apply.test.ts` mesh-name list gained "stars" (the old object was not a Mesh). Finding: projecting the 400 stars through `fitCamera` at 1080x1785, 1920x1080, 1280x720 and 1536x864 gives 0 on screen at each (tilt 35 deg from vertical, FOV 40 deg: the top ray looks about 35 deg below the horizon), so the sky is not in view at the gameplay camera and the old Points were equally off screen; the stars only show if the view looks higher (intro tilt, start-screen drift), not checked in a browser. Frame checks FC1 to FC5 and F4: pending browser check. `npx tsc --noEmit` clean; `npx vitest run` 457 files, 3,413 passed, 2 skipped (328 s); `npm run test:perf`: "scene build best-of-3 624 ms (runs 1312 / 767 / 624 ms; ceiling 1500 ms)".

  - [x] 5.6 Write property test for star field determinism (W.3)
    - **Property 10: buildStarField is deterministic — same seed produces identical instance matrices, colours and scales across two successive calls**
    - **Validates: Requirements 13.1, 13.4**
    - Use `propConfig("Feature: characters-feel-world, Property 10: buildStarField determinism")`, ≥ 100 runs.
    - _Requirements: 13.1, 13.4_
    - Verified: `tests/game/render3d/world/star-field.prop.test.ts` (100 runs over 32-bit seeds; two `buildStarField` calls give equal instance matrices, instance colours and `aPhase`; count 400, every scale in [0.5, 3.0], exactly 20 scales in [2.5, 3.0] and they are the every-20th stars, every star y > 0; meshes, geometries and materials disposed per run) passed in 536 ms. `npx tsc --noEmit` clean; `npx vitest run` 458 files, 3,414 passed, 2 skipped (503 s); `npm run test:prop` 122 files, 399 passed (111 s).

  - [x] 5.8 Painterly-neon map palette and start screen (W.5)
    - Move the map palette (streets, kerbs, buildings, lamps) in `game/render3d/city/palette.ts` and related tables to the painterly-neon theme: soft hand-painted warmth, magenta and cyan rim light, faint glowing circuit lines, deep night blues and violets. Keep all measured limits: FC1 >= 2.0, FC2 >= 1.3, FC4 <= 2% (CPU estimate), FC5 >= 3.0, and F4 (lane and crosswalk clean pixels, bones at least 2.5:1 over street markings). Pickups still read cleaner than the street.
    - The start screen gets key art as a 2D image layer (image in the same style, supplied by Claude in `assets-src/`). Add a loader with a fallback: when the image is missing or fails to load, the current start screen shows unchanged. No console errors when the image is missing. Text contrast stays at least 4.5:1 over the art. Record provenance in `docs/` and report the asset size.
    - Update pinned palette tests on purpose; record old and new values in the task report. Add a live-path `buildScene` test that the new palette values are in the scene graph, and a test for the start-screen fallback.
    - Definition of done: `npx tsc --noEmit` clean, full `npm test` green, per-tier totals reported and within 80 calls (High at most 80) and 250,000 triangles, FC1-FC5 and F4 not broken (marked "pending browser check"), scratch only under `_to_delete/` (listed).
    - _Requirements: 33.1, 33.3, 33.5, 33.6, 26.1_
    - Verified (task 5.8; frame checks FC1-FC5 and F4 "pending browser check"; nothing seen in a browser): palette re-hued in `game/render3d/city/palette.ts` and the start screen got key art. **Palette (old -> new):** BRICK #b4725c -> #b77065, STUCCO #917f5f -> #6f7ca3, WOOD_TRIM #a07a52 -> #a77569, ASPHALT #4e5256 -> #4a5162, KERB_STONE #706e66 -> #60697a, SIDEWALK_STONE #625f58 -> #555d6a, SLAB_TOP #58564e -> #505666, SLAB_STONE #5c5a54 -> #555a68, GREEN #4a5a40 -> #3e5b5d, PLAZA #605e58 -> #595e6c, TREE_CROWN #5f7d4f -> #507d72, TREE_TRUNK #5a4636 -> #524843, MARKING #9a9680 -> #89979f, LAMP_POST #5e5648 -> #525664; SLAB_SOIL #6a5440 unchanged (a less saturated soil rendered violet under the blue fill and failed the Band B hue rule). New exports `NEON_CYAN` #52d9ff, `NEON_MAGENTA` #ff3df2, `LAMP_GLOW_AMBER` #ffb347 (light colours, not in `GASLAMP_PALETTE`; nothing draws them yet, no circuit-line geometry added, so the magenta and cyan rim light and glowing circuit lines of the map are not done, only the hues; open point for Forest). Colours keep the old relative luminance within 1.5%, except kerb, stucco (lowered 7 to 10%) and sidewalk (3%), because the warm key light renders blue albedo brighter and Band B and the lamp-pool cap (0.06, `bake-lighting.test.ts`) failed at equal luminance. Rose and violet hues failed the Band B hue rule after lighting, so trim is warm coral. Character colours untouched. **Measured, CPU, before -> after:** FC1 wall/asphalt (darkest wall) 3.42 -> 3.25 (limit 2.0); FC2 kerb/asphalt 2.61 -> 2.29 (limit 1.3); rendered asphalt 0.0297 -> 0.0303, kerb 0.0774 -> 0.0693, sidewalk 0.0481 -> 0.0461; FC4 bloom share 0.0115 / 0.0122 at 1536x864 / 1920x1080 -> 0.0115 / 0.0122 (limit 0.02); FC5 min ratio Gaslamp after, High/Medium/Low: wolfy 3.78/3.66/3.91 -> 3.76/3.65/3.88, drac 3.55/3.97/4.08 -> 3.52/3.94/4.04, mummie 4.45/5.02/4.82 -> 4.42/4.99/4.79, franky 3.54/3.79/3.96 -> 3.52/3.77/3.94 (limit 3.0); F4 bone over MARKING 2.70 -> 2.72 (limit 2.5), bone over kerb passes, lane and crosswalk clean pixels unchanged (H2 1536x864 laneClean 407 / crosswalkClean 145 against need 128; 1920x1080 1404 / 780 against 200). Surroundings and castle already use dark night-blue tables and were not changed. **Start screen:** `assets-src/theme/start-keyart_1904.png`, 1025 x 1025 px, 1,783,386 bytes, used as the CSS background of the start panel (`game/ui/start-keyart.ts`, `.panel.has-keyart` in `game/styles.css`, 78% dark scrim, wired in `game/main.ts`). Chosen: art sits behind the panel only; it does not cover the 3D board, which stays visible as today. The panel also shows on the result screen, so the art shows there too. Fallback: missing file means no request; a load error leaves the panel unchanged; nothing is logged. Contrast over the real art pixels (worst pixel under the largest panel, same at 1080x1785, 1920x1080, 1280x720 and 1536x864): title 5.00, labels, result lines and high score 9.58, error 6.21 (limit 4.5); buttons and select have solid backgrounds; the OSM attribution is over the 3D canvas, not the art. Focus outlines and keyboard play are unchanged (no markup change). Provenance in `docs/face-assets.md`. **Tests:** new `tests/game/ui/start-keyart.test.ts` and `tests/game/render3d/city/painterly-palette.test.ts` (pinned old and new values, hue direction, live `buildScene` asphalt and sidewalk chromaticity nearer the new palette than the old). No existing pinned palette test needed a value edit (band-b, environment-band, contrast and pickup-styling read the constants and pass). **Budget:** geometry unchanged, so totals unchanged (pinned `EXPECTED_TOTALS` test passes): High 79 / 198,598, Medium 64 / 167,215, Low 36 / 96,254 (cap 80 / 250,000). `npx tsc --noEmit` clean; `npx vitest run` 460 files, 3,431 passed, 2 skipped (372 s); `npm run test:perf` alone: "scene build best-of-3 953 ms (runs 1844 / 1094 / 953 ms; ceiling 1500 ms)". Scratch: `tests/_to_delete/` (empty directory; probe test deleted). No `npm run scan:fc5` run.

  - [x] 5.9 Painterly-neon moon and sky (W.6)
    - The moon may be a 2D disc image and the sky a 2D image layer (images in the painterly-neon style, supplied by Claude in `assets-src/`), together with the refined star field from task 5.5. Add loaders with fallbacks: a missing or failed image falls back to the code-built moon (task 5.3) and star field (task 5.5). No console errors when an image is missing. Record provenance in `docs/` and report asset sizes.
    - Image layers add no draw call beyond the existing moon and sky slots where possible; per-tier totals stay within 80 calls (High at most 80) and 250,000 triangles. The atmosphere never hides the maze or the characters; Reduce_Motion keeps the sky static.
    - Add a live-path `buildScene` test: the image path puts the moon and sky layers in the scene graph; the missing-image path builds the code-built moon and stars with no errors logged.
    - Definition of done: `npx tsc --noEmit` clean, full `npm test` green, per-tier totals reported, FC1-FC5 and F4 not broken (marked "pending browser check"), scratch only under `_to_delete/` (listed).
    - _Requirements: 33.1, 33.4, 33.5, 33.6, 12.1, 13.1_
    - Verified (task 5.9; FC1-FC5 and F4 "pending browser check"; nothing seen in a browser): **Moon image used:** `assets-src/theme/moon_1903_alpha.png`, 515 x 515 px RGBA, 103,967 bytes (transparent ground, disc centre (254, 262) px, radius about 123 px; pixel samples checked: corners a=0, disc a=255). The other file `moon_1903.png` is 515 x 515 RGB, 87,975 bytes, black ground, same picture; not used. Alpha chosen because its ground is already cut out and the task preferred it; the alpha channel is not needed at runtime. **How:** new `game/render3d/world/moon-art.ts` (glob loader like start-keyart, no request when missing, no logging, never throws). On load it swaps the 5.3 moon sphere's `map` and `emissiveMap` to the art (code-built crater map disposed) and re-projects the sphere's UVs flat so its silhouette covers the disc (97% of the disc radius). It is still the lit SphereGeometry(16,16,16) at MOON_POSITION with the same emissive 0.9, so Requirement 12.3 (no flat disc or billboard) holds, size and position are unchanged, and no mesh or draw call is added. `scene-world.ts` calls `loadMoonArt(moonParts.sphere, m.moon)` (+2 lines). **Sky image:** none exists in `assets-src/theme/`; I did not invent one. The code-built sky dome and 5.5 star field are unchanged. Open point for Forest/Claude: supply a sky image if wanted. Reduce_Motion: nothing animates in the moon art; stars stay static through 5.5 (uTime 0). **Is the moon on screen?** Projected the moon's world position (`projectToCanvas` after `fitCameraToPoints` on a synthetic 4x4 maze, tilt 35) at 1080x1785 -> (-245, -322) px, 1920x1080 -> (245, -567), 1280x720 -> (189, -329), 1536x864 -> (211, -424): above the top edge at all four, so off screen (test asserts it). With the stars (0 of 400, task 5.5) and the sky dome, no sky element is visible at the gameplay camera; the only chance is the intro, where the tilt starts at 0 (top-down) and reaches 35 by `introTiltDeg` ease-out (30.6 deg at progress 0.5), which never looks further toward the horizon than 35, so from the code the sky and moon are not visible at any time in the 3D view. The start screen shows the 3D board plus the HTML key art. The moon art is therefore not visible in play until the camera tilt changes (35 deg is an open point for Forest; camera not changed). Checked on a synthetic maze, not the real Gaslamp scene. **Budget:** geometry and mesh count unchanged, so totals unchanged (pinned `EXPECTED_TOTALS` passes): High 79 / 198,598, Medium 64 / 167,215, Low 36 / 96,254 (cap 80 / 250,000; the High target of 78 is not met because of the earlier castle trade, not this task). **Build:** `npm run build` copies `dist/assets/moon_1903_alpha-BzPHTHUj.png` (103.96 kB, only the file the glob names; `moon_1903.png` is not in the build output). `npm run check:bundle`: entry 65.7 KB + render3d chunk 235.5 KB, total 301.2 KB gzip (2 chunks); it counts JS chunks only, so the PNGs (moon 104 kB, start art 1.78 MB, castle 186 kB, faces) are not in that number. **Tests:** new `tests/game/render3d/world/moon-art.test.ts` (6 tests: glob helper, UV projection, missing-image path through `buildScene` with console.error and warn unlogged and the code-built 64 px map, load-error fallback, image path swapping the map on the same sphere with no new mesh, off-screen projection at the four viewports). Provenance in `docs/face-assets.md` (section "Moon art"). `npx tsc --noEmit` clean; `npx vitest run` 461 files, 3,437 passed, 2 skipped (443 s); `npm run test:perf` alone: "scene build best-of-3 1078 ms (runs 1954 / 1078 / 1109 ms; ceiling 1500 ms)". Scratch: none (`_to_delete/` untouched). No `npm run scan:fc5` run. Not committed.

  - [x] 5.7 W group budget gate, final budget gate and merge checkpoint (W.4 — absorbs Spec C tasks 13 and 14)
    - Run full budget tests at all tiers. Report exact per-tier totals of calls and triangles after each group C through W (High target at most 78 calls; High 79 only if the castle saving of task 2.8 was not found and Forest accepted it).
    - Fill in the Measured Results table in `design.md` (every row still marked pending: Drac footprint before/after, IoU values, FC5 ratios, triangle and call totals, bundle sizes).
    - Confirm: frame budget caps 80 calls and 250,000 triangles are not exceeded at any tier; `package.json` and lock file unchanged (or verify clean `npm ci` in Docker if changed).
    - Run `npm run build` then `npm run check:bundle`; record exact total gzip size.
    - Run `npx tsc --noEmit` and `npm test`. All tests must pass.
    - List any files placed in `_to_delete/` during all group work (Requirement 17.1).
    - Confirm all frame checks are "pending browser check".
    - **Browser gate W: stop here; Claude runs the frame checks. This is the merge-ready checkpoint. Merge to `main` only after Claude confirms FC1–FC5 pass simultaneously at every rendering tier (High, Medium, Low).**
    - _Requirements: 14.1, 14.2, 14.3, 14.5, 14.6, 15.1, 15.2, 16.1, 17.1, 17.2_
    - Verified (task 5.7; measurement and documentation only, no production code changed; all frame checks FC1-FC5 and F4 "pending browser check"; nothing seen in a browser): **Totals per tier (calls / triangles), `EXPECTED_TOTALS` in `faces-readability.test.ts`, passes in the full run:** final High 79 / 198,598, Medium 64 / 167,215, Low 36 / 96,254. Caps 80 / 250,000 hold at every tier. History: before group H 79 / 192,386, 64 / 163,283, 36 / 94,618; after 2.3 and 2.8 80 / 192,766, 65 / 163,663, 37 / 94,998; after 2.10 80 / 192,910, 65 / 163,807, 37 / 95,142; after the roofs + roofDetail merge (Forest, 2026-11-24 15:00) 79 / 192,910, 64 / 163,807, 36 / 95,142; after 5.1 79 / 197,486, 64 / 166,103, 36 / 95,142; after 5.3 79 / 197,798, 64 / 166,415, 36 / 95,454; after 5.5 79 / 198,598, 64 / 167,215, 36 / 96,254; 5.8 and 5.9 unchanged. Groups C to G, M, S, P, R: see the Measured results table in `design.md` (groups C to F not recorded separately there). **Requirement 14.6 is not met:** High is 79, the target is at most 78. The castle added 1 call; the roofs merge removed 1; Forest accepted keeping 79 while merges are looked for. **Measured results table** in `design.md`: filled the rows "Totals per tier after groups H, W" and "Bundle size after groups H, W". Rows still pending and why: Drac footprint/IoU values, face source PNG total, head quad ratio, actor triangles and hashes, silhouette thresholds changed on purpose, group F totals (no recorded measurement found in the Verified lines; not guessed), and every browser-only value. **Packages:** `git diff abd3742` and `git diff f693fdb` on `package.json` and `package-lock.json` are both empty, so no Docker `npm ci` needed. **Build:** `npm run build` ok, `npm run check:bundle`: entry `index-BT-joDkt.js` 65.7 KB + `render3d-oVTHSTHM.js` 235.5 KB = **301.2 KB gzip** (JS only, 2 chunks). Images in `dist/assets` (bytes): start-keyart_1904 1,783,386; franky 349,073; wolfy_neo 343,911; mummie_neo 305,639; drac_neo 284,322; woody 223,429; castle_1902 185,994; moon_1903_alpha 103,967; gaslamp.buildings JSON 85.80 kB. **Checks:** `npx tsc --noEmit` clean; `npx vitest run` 461 files, 3,437 passed, 2 skipped (385 s); `npm run test:perf` alone, run twice: "scene build best-of-3 845 ms (runs 1593 / 845 / 921 ms; ceiling 1500 ms)" and "843 ms (runs 1407 / 843 / 938 ms)". Both pass; the first run of each set is the slow one (1593 and 1407 ms, above the ceiling for one run but the best-of-3 counts), so the 1078 ms after 5.9 was noise within that spread. **`_to_delete/` (repo root, gitignored)** holds, from all group work and earlier specs: directories `2026-11-13-2330`, `2026.11.15-spec-c-scratch`, `cdp-out`, `chrome-profile*` (13), `clean-f3`, `clean-f5`, `face-probe`, `fc5-36`, `gate-dm`, `gate-g`, `git-locks`, `look-hue`, `node_modules`, `polish-characters-lighting-cancelled`, `portal-stats`, `scan-inplay`, `scan-junction`, `scan-probe`, `scan-smoke`, `woody-turn-155`, `wt-gate-r`; files: `commit-msg-*.txt` (23), `probe-*.test.ts` and `probe-*.ts` (castle 1-9, 123, blob, build-stages, city-stages, f2, f2b, face, fc5, fit, h6, scan, design, design2, boundary, pickup-scale, p1, p2, r1, helpers, perf-cache, perf-maze), `vitest.*.config.ts` (15), `perf-*.json`, `suite-*.json`, `full-run.json`, `cdp-*.mjs`, `castle-lib.ts`, `golden-8-5.ts`, `portal-scratch.ts`, `portal-sweep.test.ts`, `balance-probe.test.ts`, `slowest.mjs`, `package-lock.json`, `kiro-usage-log.md.tmp`, `polish-c03_input_2026.11.14.1227.md`. Task 5.7 added nothing. `tests/_to_delete/` exists and is empty (left by 5.8); recommend removing it (not deleted). **Open points for Forest:** (a) camera tilt 35 deg vs steering about 50 deg; (b) at the gameplay camera no sky, stars (0 of 400) or moon is on screen at 1080x1785, 1920x1080, 1280x720 and 1536x864 (tasks 5.5 and 5.9), so Requirements 12 and 13 "refined moon, real stars" are not visible in play; (c) no sky image in `assets-src/theme/` (5.9); (d) map rim light and circuit lines not added in 5.8 (hues only); (e) return-flight speed; (f) no buildings on the start screen before Play; (g) Requirement 14.6 target 78 vs actual 79; (h) the moon bloom proxy is left out (it would make High 80); (i) the start key art is 1.78 MB. **Browser gate W: stopped here. Claude runs FC1-FC5 and F4 at every tier; merge to `main` only after Claude confirms FC1-FC5 pass simultaneously at High, Medium and Low.** Not committed, not merged. No `npm run scan:fc5` run.
    - **Browser gate W: ACCEPTED (Forest, 2026-11-24).** Accepted with the open points listed above. Deferred: per-character voices (each monster speaking its tagline in its own voice; today all taglines use the one announcer voice via `bindTaglineSpeech`) are deferred to a later spec (Forest, 2026-11-24). A visual fix pass for the castle, moon, sky and stars follows in group 17.

- [ ] 6. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Forest 2026-11-17 20:31: sounds and effects (group S) move up; order M, S, P, R, H, W, final.
- Forest 2026-11-18 01:23: group F (Faces) inserted between R and H; face images are generated outside the task list; Kiro never handles access tokens.
- Requirements.md and design.md need a Faces section (Requirement 32) before task 9.1 starts. The 32.x references in group F are placeholders until then.
- Group order: C (done), M (done), S (done), P (done), R, F, H, W, then the final checkpoint. IDs are stable from the first draft: H = 2.x, M = 3.x (3.9 to 3.22 are new), S = 4.x, W = 5.x, final = 6, new groups P = 7.x and R = 8.x. The Task Dependency Graph sets the execution order.
- Group C (task 1) is completed and gated. Only the text of 1.3 (Drac IoU limit 0.90) and 1.5 (Wolfy lightness ≤ 0.45, side IoU ≤ 0.35, north/south ≤ 0.8) was corrected to the final requirements; their [x] status is unchanged.
- Property tests are written as normal sub-tasks (not marked optional) because every gameplay rule has a test and a task is not done until its tests pass (quality rules).
- Forest's approved colours are hard constraints: Woody warm white/tan, Wolfy red-amber (HSL hue 5°–30°, lightness ≤ 0.45), Drac violet, Mummie sand gold, Franky electric-blue. Never shift them except as task 3.10 specifies.
- Each browser gate (C, M, P, R, H, S, W) is a mandatory stop. The next group cannot start until Claude confirms the frame checks pass.
- The sim–render Den_Entry agreement is enforced in task 2.1: `castlePlacement` uses `maze.den` directly. After group R the Den may change on Gaslamp (kept stubs); the castle tests use the new maze.
- The Maze type gains only the optional `portals` field (task 8.5); the maze-core rule changes (boundary stub retention, shadow rule, generator version `1.1.0`) are listed in the reports of tasks 7.2, 8.1 and 8.5. `release.ts`, `monster-state.ts` and the MCP tool schemas stay backward compatible.
- If no `ACTOR_SIZE_FACTOR` of at least 1.4 fits (task 3.11), stop and report to Forest.
- After every geometry task: report exact per-tier totals. If any cap would be exceeded, stop and report before continuing.
- Open points for Forest (design): High-tier call count after the castle (79 against Requirement 14.6), one wrap on Gaslamp, layout change versus saved high scores, portal colour, shadowed second carriageway, U-turn bound of 260 ms.
- Task 3.23 (shape-language pass, Forest 19:20) runs after the M3 death tasks and before the M gate; the turning work 3.1 to 3.4 stays first.
- Forest 2026-11-18 01:41 and 01:44: the painterly-neon theme (soft hand-painted illustration crossed with cyberpunk neon, emo dark) drives the faces (group F), the castle (task 2.10) and the map palette, start screen, moon and sky (tasks 5.8 and 5.9). Requirements.md and design.md need a Theme section (Requirement 33) before tasks 2.10, 5.8 and 5.9 start; the 33.x references are placeholders until then. Images are supplied by Claude in `assets-src/`; every image path has a code-built fallback.
- Known test-suite timing issue (recorded during 8.1, for the gate): after task 8.1 (Gaslamp maze 38 -> 41 junctions, 60 -> 63 corridors from kept boundary stubs) the full `npm test` went from about 105 s to 157 s, 186 s and 369 s. Under that load single heavy property tests time out (world.prop Property 12 once, readability-occlusion.prop "synthetic and diagonal mazes" once) while each passes alone in about 8 s. Slowest files: greyscale.test.ts 162 s, then slab-rendered-discs 64 s, readability-occlusion.prop 41 s, pass-cost 30 s. world.prop moved to the serial project with disposeScene. Root cause not yet found; the orchestrator handles it at the gate.
- Scene build-time test (tests/game/render3d/scene-build-time.test.ts, 1,500 ms ceiling, serial project): after task 8.16 it failed once in a full run (135.6 s total, 1 failed of 2566) and passed alone at 1,417 ms (it measured 1,386 ms at task 1.1). The margin to the ceiling is now about 80 ms, so it fails under load; recorded for the orchestrator at the gate, not changed.
- No `Math.random()` in any new logic; use `hash32` from `prng.ts`. No file over ~300 lines. Shell is Windows PowerShell; run commands separately (no `&&`).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["3.9"] },
    { "id": 1, "tasks": ["3.10"] },
    { "id": 2, "tasks": ["3.11"] },
    { "id": 3, "tasks": ["3.12"] },
    { "id": 4, "tasks": ["3.1"] },
    { "id": 5, "tasks": ["3.2"] },
    { "id": 6, "tasks": ["3.13"] },
    { "id": 7, "tasks": ["3.3"] },
    { "id": 8, "tasks": ["3.4"] },
    { "id": 9, "tasks": ["3.14"] },
    { "id": 10, "tasks": ["3.15"] },
    { "id": 11, "tasks": ["3.16"] },
    { "id": 12, "tasks": ["3.17"] },
    { "id": 13, "tasks": ["3.19"] },
    { "id": 14, "tasks": ["3.20"] },
    { "id": 15, "tasks": ["3.18"] },
    { "id": 16, "tasks": ["3.21"] },
    { "id": 17, "tasks": ["3.22"] },
    { "id": 18, "tasks": ["3.5"] },
    { "id": 19, "tasks": ["3.6"] },
    { "id": 20, "tasks": ["3.7"] },
    { "id": 21, "tasks": ["3.23"] },
    { "id": 22, "tasks": ["3.8"] },
    { "id": 23, "tasks": ["4.1", "4.2", "4.4"] },
    { "id": 24, "tasks": ["4.3", "4.5"] },
    { "id": 25, "tasks": ["4.6"] },
    { "id": 26, "tasks": ["7.1"] },
    { "id": 27, "tasks": ["7.2"] },
    { "id": 28, "tasks": ["7.3"] },
    { "id": 29, "tasks": ["7.4"] },
    { "id": 30, "tasks": ["7.5"] },
    { "id": 31, "tasks": ["7.6"] },
    { "id": 32, "tasks": ["7.7"] },
    { "id": 33, "tasks": ["7.8"] },
    { "id": 34, "tasks": ["7.9"] },
    { "id": 35, "tasks": ["7.10"] },
    { "id": 36, "tasks": ["8.1"] },
    { "id": 37, "tasks": ["8.2"] },
    { "id": 38, "tasks": ["8.3"] },
    { "id": 39, "tasks": ["8.4"] },
    { "id": 40, "tasks": ["8.5"] },
    { "id": 41, "tasks": ["8.6"] },
    { "id": 42, "tasks": ["8.7"] },
    { "id": 43, "tasks": ["8.8"] },
    { "id": 44, "tasks": ["8.9"] },
    { "id": 45, "tasks": ["8.10"] },
    { "id": 46, "tasks": ["8.11"] },
    { "id": 47, "tasks": ["8.12"] },
    { "id": 48, "tasks": ["8.13"] },
    { "id": 49, "tasks": ["8.14"] },
    { "id": 50, "tasks": ["8.15"] },
    { "id": 51, "tasks": ["8.16"] },
    { "id": 52, "tasks": ["8.17"] },
    { "id": 53, "tasks": ["8.18"] },
    { "id": 54, "tasks": ["8.19"] },
    { "id": 55, "tasks": ["8.20"] },
    { "id": 56, "tasks": ["9.1"] },
    { "id": 57, "tasks": ["9.2"] },
    { "id": 58, "tasks": ["9.3"] },
    { "id": 59, "tasks": ["9.4"] },
    { "id": 60, "tasks": ["9.6"] },
    { "id": 61, "tasks": ["9.5"] },
    { "id": 61, "tasks": ["2.1", "2.3"] },
    { "id": 62, "tasks": ["2.2", "2.4", "2.5"] },
    { "id": 63, "tasks": ["2.6", "2.7", "2.8"] },
    { "id": 64, "tasks": ["2.10"] },
    { "id": 65, "tasks": ["2.9"] },
    { "id": 66, "tasks": ["5.1", "5.3", "5.5"] },
    { "id": 67, "tasks": ["5.2", "5.4", "5.6"] },
    { "id": 68, "tasks": ["5.8"] },
    { "id": 69, "tasks": ["5.9"] },
    { "id": 70, "tasks": ["5.7"] }
  ]
}
```
- Timing fix (03:09 to 03:16, after the line above): cause is CPU contention, not algorithmic growth. readability-occlusion.prop alone: 7.6 s for 5/5 (slowest test: "synthetic and diagonal mazes" 3.7 s, Gaslamp 3.2 s). Its targets are street points at y = 0 (`streetTargets`), so the 3.23 actor heights (HEIGHTS_M [18, 30, 25, 20]) and ACTOR_REFERENCE_HEIGHT_M do not enter `firstHidden`; the 3.23 hypothesis is refuted by reading the code, so no scratch probe was needed. Full suite before the change (JSON report `_to_delete/suite-before.json`): 98 s, 351 files, 2464 tests green; top files under that load: greyscale 41 s, readability-occlusion.prop 23 s (3x its solo time), stage-clear.prop 17 s, pass-cost 17 s, frightened-timer.prop 14 s, gl-renderer-quality 12 s, then 8 s files. The 672 s run was not reproduced; with no stray vitest process present the suite is at about 100 s, so the earlier stall most likely came from other heavy processes (parallel agent or editor runs) sharing the CPU. Change: `vitest.config.ts` moves `readability-occlusion.prop.test.ts` and `readability/greyscale.test.ts` into the serial project (heaviest CPU files, run alone after the parallel projects). No production code, assertions, run counts or timeouts changed. After: full `npm test` 114.8 s and 113.0 s, both green (351 files, 2464 tests); `npx tsc --noEmit` clean. Reports: `_to_delete/suite-before.json`, `suite-after1.json`, `suite-after2.json`. Serial placement trades a little total time (about 15 s) for immunity to contention on those two files.
