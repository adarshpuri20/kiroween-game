# Implementation Plan: characters-feel-world

## Overview

Five groups of work (C → H → M → S → W) each ending in a browser gate before the next group starts. Groups build on each other; the castle assumes the character redesigns are merged, the motion system assumes the castle exists, and so on. Every task ends with `npx tsc --noEmit` clean and `npm test` green. Every visual change includes at least one live-path `buildScene` test. Triangle and draw-call totals are reported after every geometry task.

Property tests use `propConfig` from `tests/support/prop-config.ts`, ≥ 100 runs, tagged `Feature: characters-feel-world, Property N: <text>`.

---

## Tasks

- [ ] 1. Group C: Characters

  - [x] 1.1 Fix the two red tests (C.1)
    - In `tests/game/render3d/footprint-table.test.ts`: update the expected Drac active footprint from `9.0` to `10.5`. Record old value `9.0` and new value `10.5` in the task report.
    - In `tests/game/render3d/readability/silhouette.test.ts`: confirm the IoU threshold for the Wolfy–Woody front/back test is `0.35`; update if it differs. Record the change.
    - Run `npm test`. Both previously red tests must now pass; all other tests remain green.
    - Run `npx tsc --noEmit`. Must be clean.
    - _Requirements: 3.3, 5.1, 5.2, 5.3_

  - [-] 1.2 Drac full redesign (C.2)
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

  - [~] 1.3 Write property test for Drac front/back IoU (C.2)
    - **Property 14: Drac front/back silhouette IoU ≤ 0.35 (the high collar and arm positions enforce front/back asymmetry)**
    - **Validates: Requirements 1.1, 5.2**
    - Use `propConfig("Feature: characters-feel-world, Property 14: Drac front/back silhouette IoU ≤ 0.35")`, ≥ 100 runs.
    - _Requirements: 1.10, 5.2_

  - [-] 1.4 Wolfy redesign (C.3)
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

  - [~] 1.5 Write property test for Wolfy–Woody silhouette distinction (C.3)
    - **Property 13: Mask_IoU(Wolfy active, Woody active) ≤ 0.35; Wolfy HSL lightness ≤ 0.35; Woody HSL lightness ≥ 0.60**
    - **Validates: Requirements 2.1, 2.2**
    - Use `propConfig("Feature: characters-feel-world, Property 13: Wolfy–Woody IoU ≤ 0.35, lightness separation")`, ≥ 100 runs.
    - _Requirements: 2.1, 2.2, 2.3_

  - [-] 1.6 Mummie redesign (C.4)
    - Modify `game/render3d/characters/mummie.ts`.
    - Colour: `SAND` → `#c8a84b`; `BANDC` → `#8a6a20`; eye glow colour → `#ffb347` (amber).
    - Add trailing wrap parts using LIMB lathe profile: `wrapLeft` at `pos: [-3.5, 9.0, -1.5]`, `size: [0.4, 8, 0.4]`, `rot: [-0.3, 0.1, 0]`, `outline: false`, `accent: true`; `wrapRight` at `pos: [3.2, 11.0, -1.2]`, `size: [0.4, 9, 0.4]`, `rot: [0.2, -0.1, 0]`, `outline: false`, `accent: true`.
    - Frightened form: lower body `pos[1]` from 5.4 → 3.8; reduce capsule height from 9 → 7 m (shape cue, not colour only).
    - Add live-path `buildScene` test: assert both `wrapLeft` and `wrapRight` parts are present in the Mummie geometry.
    - Report triangle and draw-call totals per tier. Mark frame checks "pending browser check".
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 1.1, 1.5_

  - [-] 1.7 Franky redesign (C.5)
    - Modify `game/render3d/characters/franky.ts`. Keep `BLUE = "#3f7bff"` (Forest-approved electric-blue). Do NOT recolour body.
    - Wider shoulders: arm x positions from ±4.2 → ±5.0; arm `size[0]` from 1.35 → 1.6.
    - Neck bolts: add `boltLeft` SPINDLE lathe at `pos: [-2.4, 15.5, 0]`, `size: [0.6, 2.8, 0.6]`, `rot: [0, 0, 0.26]`, colour `#10244f`; add mirrored `boltRight`; add `boltTipLeft` / `boltTipRight` bloom spheres at bolt tops, `size: [0.4, 0.4, 0.4]`, `bloom: true`, colour `#9fe0ff`.
    - Frightened form: arm x positions → ±3.6; remove boltTip bloom parts (replace with no-bloom stubs or remove entirely).
    - Add live-path `buildScene` test: assert both bolt parts present by name and `boltTipLeft` has `bloom: true` in the active form.
    - Report triangle and draw-call totals per tier. Mark frame checks "pending browser check".
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 1.1, 1.5_

  - [ ] 1.8 Woody refinement (C.6)
    - Modify `game/render3d/characters/woody.ts`.
    - Head forward: `head` `pos[0]` from 6.2 → 6.7.
    - Body elongated: body `size` from `[6.4, 11, 6.4]` → `[5.8, 12, 5.8]`.
    - Keep all colours, collar, ears, and tail unchanged.
    - Add live-path `buildScene` test: assert Woody's body `size` matches `[5.8, 12, 5.8]` and head `pos[0]` ≈ 6.7.
    - Confirm the silhouette test from 1.1 (Mask_IoU ≤ 0.35) still passes after this change.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 1.9, 2.1_

  - [~] 1.9 Animation system (C.7)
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

  - [~] 1.10 Write property test for animation functions (C.7)
    - **Property 5: idlePose, runPose, chaseLean, caughtPose return `{ boneDeltas: {} }` for any inputs when reduceMotion is true; chaseLean output rz is monotone non-decreasing in speed magnitude**
    - **Validates: Requirements 4.4, 6.2, 6.5**
    - Use `propConfig("Feature: characters-feel-world, Property 5: animation returns empty delta under Reduce_Motion")`, ≥ 100 runs.
    - _Requirements: 4.4_

  - [~] 1.11 C group budget gate and build report (C.8)
    - Run budget tests. Report exact triangle and draw-call totals per tier (High, Medium, Low).
    - Run `npm run build` then `npm run check:bundle`; record exact total gzip size.
    - Confirm all frame checks are marked "pending browser check".
    - If any tier exceeds 80 calls or 250,000 triangles: stop and report; never raise the cap.
    - Run `npx tsc --noEmit` and `npm test`.
    - **Browser gate C: stop here. Claude runs FC1–FC5 at all tiers and a pixel-diff before group H begins.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

- [ ] 2. Group H: Castle and leap arcs

  - [~] 2.1 Castle placement (H.1)
    - Create `game/render3d/castle/castle-placement.ts` (< 150 lines).
    - Export `SlabBox`, `Vec2`, `Vec3` types and `castlePlacement(maze, slabBox, seed)` returning `{ position: Vec3; denEntryScene: Vec3; leapHeight: number }`.
    - Use `maze.den` directly as Den_Entry (no boundary-fallback lookup). Convert `maze.den` junction coordinates to Scene_Space for `denEntryScene`.
    - Castle xy: project 80 m outward past the slab edge in the direction from slab centre to `maze.den`.
    - Castle y: `Math.max(90, 59 + 35)` = 94 m.
    - Leap height: `castle.y * 0.65`.
    - Use `hash32` from `prng.ts` for any position jitter (±5 m); no `Math.random()`.
    - Add `buildScene` test for the Gaslamp preset and two synthetic mazes (`tests/support/synthetic-maze.ts`): assert `position.y ≥ 90`, castle xy is off-slab, `denEntryScene` matches the Scene_Space of `maze.den`.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 18.1, 18.2, 18.3, 18.8, 18.9, 18.10, 18.11_

  - [~] 2.2 Write property test for castle placement (H.1)
    - **Property 12: castlePlacement returns a position outside the slabBox boundary for any valid Maze and SlabBox**
    - **Validates: Requirements 18.2, 18.3**
    - Use `propConfig("Feature: characters-feel-world, Property 12: castle is off-slab for any valid maze")`, ≥ 100 runs.
    - _Requirements: 18.2, 18.3_

  - [~] 2.3 Castle mesh (H.2)
    - Create `game/render3d/castle/castle-mesh.ts` (< 300 lines).
    - Export `buildCastle(seed): { geometry: BufferGeometry; bloomGeometry: BufferGeometry }`.
    - Geometry merged into one `BufferGeometry` (target ≤ 4,000 triangles): central keep `BoxGeometry` ~30 × 50 × 30 m, dark `#1a0d26`; two flanking 8-sided lathe towers ~12 m radius, ~40 m tall with conical caps; battlement strip of merged flat boxes along the keep top.
    - `bloomGeometry`: `SphereGeometry(2, 6, 6)` for the BLOOM pass only (castle peak glow).
    - Material: `MeshStandardMaterial` with `fog: true`, dark base. Castle state uniforms (`opacity`, `emissiveIntensity`) written each frame by `castleUniforms` (created in 2.4).
    - Add live-path `buildScene` test: assert castle mesh is in the scene at the expected sky position (y ≥ 90 m) and is off-slab.
    - Report triangle count. If castle geometry alone exceeds 4,000 triangles, reduce detail before proceeding.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 18.1, 18.4, 18.5, 18.6, 18.7, 18.9_

  - [~] 2.4 Castle state machine (H.3)
    - Create `game/render3d/castle/castle-state.ts` (< 150 lines).
    - Export `CastleAnimState = "hidden" | "idle" | "active"`, `stepCastleState(prev, monsters, screen, anyLeapActive)`, `castleUniforms(state, tick)`.
    - `idle`: `opacity = 0.25`, `glowIntensity = 0.0`. `active`: `opacity = 1.0`, `glowIntensity` lerped to 1.0 over 20 ticks. `hidden`: before round start.
    - Transition idle → active when `anyLeapActive` is true. Active → idle 120 ticks after `anyLeapActive` last became false.
    - Wire into `scene.ts`: set castle mesh material `opacity` and `emissiveIntensity` each frame from `castleUniforms`.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 18.4, 18.5_

  - [~] 2.5 Leap arc (H.4)
    - Create `game/render3d/castle/leap-arc.ts` (< 200 lines).
    - Export `LEAP_DURATION_TICKS = 60`, `RETURN_DURATION_TICKS = 90`, `LeapPhase`, `leapPosition(start, end, peakY, t)`, `leapT(startTick, currentTick, durationTicks)`.
    - `leapPosition` formula: `x = lerp(start.x, end.x, t)`, `z = lerp(start.z, end.z, t)`, `y = start.y + (end.y - start.y) * t + (peakY - max(start.y, end.y)) * 4 * t * (1 - t)`. Clamp `peakY` up to `max(start.y, end.y)` if below.
    - Leap arc is render-only: sim keeps monster at `maze.den` throughout. Under Reduce_Motion: `leapT` returns 1.0 immediately.
    - Landing beat (t ≥ 0.98): fire a scale-pulse on the Den_Entry disc via `writeDisc` on the existing ground-disc InstancedMesh.
    - Return arc: same `leapPosition`; start = last world position of caught monster, end = castle position; duration `RETURN_DURATION_TICKS`.
    - Wire into `scene.ts` for all four monsters: render monster at `leapPosition(castle, denEntry, leapHeight, t)` during the leap phase.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 19.3, 19.4, 19.5, 19.6, 19.7, 19.8, 21.1, 21.2, 21.4, 21.5, 21.6_

  - [~] 2.6 Write property test for leap arc (H.4)
    - **Property 11: leapPosition output is a continuous path; y(0.5) ≥ peakY; y(0) = start.y; y(1) = end.y; no teleport between consecutive t steps ≤ 0.05**
    - **Validates: Requirements 19.3, 19.5**
    - Use `propConfig("Feature: characters-feel-world, Property 11: leapPosition continuity and endpoints")`, ≥ 100 runs.
    - _Requirements: 19.3, 19.5_

  - [~] 2.7 Introduction prompts (H.5)
    - Create `game/render3d/castle/intro-prompt.ts` (< 150 lines).
    - Export `IntroPromptEvent`, `MONSTER_TAGLINES` (original lines only — no Pac-Man names or studio film lines):
      - `wolfy`: "The hunger never sleeps."
      - `drac`: "He comes for the warmth in your veins."
      - `mummie`: "She counts your steps."
      - `franky`: "Built from the best parts."
    - Export `introPromptEvent(name, life, stage): IntroPromptEvent | null`. Full display (`fullDisplay = true`) on first life, first stage only; name only on later lives; `null` after stage 2.
    - Dispatch `CustomEvent("intro-prompt", { detail: IntroPromptEvent })` from the renderer when a monster's `released` flag first flips true in a round. HUD HTML layer listens and shows/hides a `<div>` with CSS transition.
    - Under Reduce_Motion: static text only; no fade animation.
    - Announcer may speak the tagline via audio-engine event (Group S). Announcer on/off toggle controls this.
    - Add unit test: `introPromptEvent("wolfy", 1, 1)` returns full prompt; `introPromptEvent("wolfy", 2, 1)` returns name-only or null; `introPromptEvent("wolfy", 1, 3)` returns null.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5_

  - [~] 2.8 Merge castle, surroundings placeholder, and budget headroom (H.6)
    - Create `game/render3d/castle/castle-and-surroundings.ts` (< 100 lines).
    - Export `buildCastleAndSurroundings(castle, surroundings): Mesh`. Merges castle geometry and surroundings geometry (`null` at Low tier) into one draw call (+1 total over pre-spec baseline).
    - **Budget headroom investigation (required before this task is done):**
      1. Check `scene-world.ts` and `scene-props.ts`: does the star `InstancedMesh` have a separate bloom-pass draw call at Medium and Low? If yes, skip it at those tiers (save −1 call each).
      2. Does the castle bloom proxy draw at Low tier (bloom pass is disabled at Low)? If yes, skip it at Low (save −1 call).
      3. Report exact per-tier totals after the merge.
    - Target: High ≤ 80 calls, Medium ≤ 78 calls, Low ≤ 78 calls.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 18.5, 18.6, 11.2_

  - [~] 2.9 H group budget gate and browser gate (H.7)
    - Run budget tests. Report exact per-tier totals (High, Medium, Low).
    - Confirm `position.y ≥ 90` for the castle in all three maze tests from 2.1.
    - Run `npm run build` then `npm run check:bundle`; record exact total gzip size.
    - Confirm all frame checks are marked "pending browser check".
    - If any tier exceeds 80 calls or 250,000 triangles: stop and report; never raise the cap.
    - Run `npx tsc --noEmit` and `npm test`.
    - **Browser gate H: stop here. Claude runs frame checks before group M begins.**
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

- [ ] 3. Group M: Motion and death

  - [~] 3.1 Smooth facing (M.1)
    - Create `game/render3d/smooth-motion.ts` (< 200 lines).
    - Export `FACING_TURN_MS = 100` and `smoothFacing(prev, target, dtMs, reduceMotion): number`.
    - Exponential decay: `prev + clampAngle(target - prev) * (1 - exp(-dtMs / FACING_TURN_MS))`. Output normalised to `[0, 2π)`. `clampAngle(d)` wraps to `(-π, π]`. Under Reduce_Motion: return `target` normalised.
    - Wire into `scene.ts` for all five actors: replace the existing `nextFacing` call.
    - Add unit test: a 90° turn at dtMs = 100 converges; at dtMs = 0 returns prev; under Reduce_Motion returns target.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 6.1, 6.2_

  - [~] 3.2 Write property test for smoothFacing (M.1)
    - **Property 2: smoothFacing output ∈ [0, 2π); angular distance to target strictly decreases unless already equal; instant snap under Reduce_Motion**
    - **Validates: Requirements 6.1, 6.2**
    - Use `propConfig("Feature: characters-feel-world, Property 2: smoothFacing convergence and bounds")`, ≥ 100 runs.
    - _Requirements: 6.1, 6.2_

  - [~] 3.3 Arc cornering (M.2)
    - Add `smoothPosition(prev, target, prevDir, dtMs, reduceMotion): Vec3` to `game/render3d/smooth-motion.ts`.
    - When the dot product of `prevDir` and the new direction is below `cos(45°)` (direction change ≥ 45°): interpolate the render position along a quarter-circle arc of radius 4 m; arc pivot is computed from the junction centre. Otherwise: linear interpolation.
    - Sim positions unchanged; collision detection unchanged. Under Reduce_Motion: return `target` directly.
    - Wire into `scene.ts` for all five actors.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 6.3, 6.4, 6.5_

  - [~] 3.4 Write property test for smoothPosition (M.2)
    - **Property 3: smoothPosition under Reduce_Motion returns target exactly; arc does not move sim grid positions**
    - **Validates: Requirements 6.3, 6.5**
    - Use `propConfig("Feature: characters-feel-world, Property 3: smoothPosition Reduce_Motion snap")`, ≥ 100 runs.
    - _Requirements: 6.3, 6.5_

  - [~] 3.5 Death beat sim state (M.3)
    - Modify `game/sim/state.ts`: add `"deathBeat"` to the `Screen` union; add `deathBeat: number` to `Timers`; initialise to `0` in `createRound` and `resetPositions`.
    - Modify `game/config.ts`: add `seconds.deathBeat: 1.0` to `DEFAULT_CONFIG.seconds`.
    - Modify `game/sim/screens.ts`:
      - `loseLife()`: on lives > 0 after decrement, enter `screen: "deathBeat"` with `timers.deathBeat = ticks(config, config.seconds.deathBeat)` (instead of calling `resetPositions` immediately). On lives = 0, bypass deathBeat and go directly to `"gameOver"` (unchanged).
      - Add `tickDeathBeat(state, ctx): GameState`: decrements `deathBeat` by 1 each tick; at 0 with lives > 0 calls `resetPositions`; at 0 with lives = 0 sets `screen: "gameOver"`.
    - To keep total catch-to-control time ≤ baseline: reduce `countdownSteps` by 1 when entering countdown from `deathBeat`, or introduce a `config.seconds.postDeathCountdownSteps` field. Record the approach in the task report.
    - Update all existing screen-state tests to include the new `deathBeat` timer field.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 7.1, 7.3, 7.4, 7.5, 7.6_

  - [~] 3.6 Write property test for death beat state machine (M.3)
    - **Property 4: tickDeathBeat decrements timer by 1 each tick; at 0 with lives > 0 enters countdown; at 0 with lives = 0 enters gameOver; total catch-to-control ≤ baseline**
    - **Validates: Requirements 7.1, 7.3, 7.4, 7.5**
    - Use `propConfig("Feature: characters-feel-world, Property 4: tickDeathBeat state machine correctness")`, ≥ 100 runs.
    - _Requirements: 7.1, 7.3, 7.4, 7.5_

  - [~] 3.7 Death beat renderer and HUD (M.4)
    - Modify `scene.ts` (and/or the renderer entry point): during `screen === "deathBeat"`:
      - Freeze all actor render positions (no interpolation; show the last sim tick state).
      - Apply `caughtPose(deathBeatPhase, reduceMotion)` to Woody's rig, where `deathBeatPhase` is derived from `timers.deathBeat` progress.
      - Set grade pass uniforms: `greyAmount = 1.0`, `vignetteAlpha = 0.6` (uniform change on existing grade pass; no new render target).
      - Camera nudge: ±0.5 m x, 2 frames at tick 0 of the deathBeat; skip under Reduce_Motion.
    - Add HUD text: show "Respawning in 3 … 2 … 1" large centred during `deathBeat`; use existing `countdownNumber()`.
    - On `screen === "gameOver"`: show original defeat banner text "The hunt is over." in the HUD HTML layer.
    - Add live-path test: set sim state to `deathBeat`, call the render update, assert the vignette uniform equals the dark value.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 7.1, 7.2, 7.5, 7.6_

  - [~] 3.8 M group budget gate and browser gate (M.5)
    - Report exact triangle and draw-call totals per tier (High, Medium, Low).
    - Run `npm run build` then `npm run check:bundle`; record exact total gzip size.
    - Confirm all frame checks are marked "pending browser check".
    - Run `npx tsc --noEmit` and `npm test`.
    - **Browser gate M: stop here. Claude runs frame checks before group S begins.**
    - _Requirements: 14.1, 14.2, 14.3_

- [ ] 4. Group S: Chase tension, light and sound

  - [~] 4.1 Brighter monster lights (S.1)
    - Modify `game/render3d/spotlight-model.ts`: note the current `POOL_SCALE` value is already `1.8`. Check the value and determine if it already exceeds the target of `1.55`. If `POOL_SCALE` is already ≥ 1.55, record the current value in the task report and skip the change. If it is < 1.55, update to `1.55`.
    - Run CPU bloom-share estimate to confirm FC4 ≤ 2%. Mark "pending browser check".
    - Add live-path test: assert the `POOL_SCALE` constant in `spotlight-model.ts` is ≥ 1.55.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 8.1, 8.2_

  - [~] 4.2 Proximity tension (S.2)
    - Create `game/render3d/proximity-tension.ts` (< 150 lines).
    - Export `HEARTBEAT_PERIOD_TICKS = 72`, `DEFAULT_MAX_DIST_M = 300`, `proximityTension(pathDistM, maxDistM): number`, `heartbeatAlpha(tick, tension, reduceMotion): number`.
    - `proximityTension`: `Math.max(0, 1 - pathDistM / maxDistM) ** 2`. Pure; returns `[0, 1]`, monotone non-increasing.
    - `heartbeatAlpha`: `tension * Math.max(0, Math.sin(2 * Math.PI * tick / HEARTBEAT_PERIOD_TICKS)) ** 8`. Returns `0` when `reduceMotion` or `tension === 0`.
    - Wire into `scene.ts`: read the nearest active monster's current path distance from `sim.GameState` each frame (read-only), call `proximityTension`, write result into the vignette uniform. The heartbeat drives the pulse on the vignette edge.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [~] 4.3 Write property test for proximity tension (S.2)
    - **Property 6: proximityTension ∈ [0,1] and monotone non-increasing; heartbeatAlpha ∈ [0,1]; heartbeatAlpha = 0 under Reduce_Motion for all inputs**
    - **Validates: Requirements 9.1, 9.2, 9.3**
    - Use `propConfig("Feature: characters-feel-world, Property 6: proximityTension range and monotonicity")` and `propConfig("Feature: characters-feel-world, Property 7: heartbeatAlpha bounds and Reduce_Motion")`, ≥ 100 runs each.
    - _Requirements: 9.1, 9.2, 9.3_

  - [~] 4.4 WebAudio engine and synth (S.3)
    - Create `game/audio/audio-engine.ts` (< 300 lines): export `SoundEvent` type, `AudioEngine` class, `getAudioEngine()` singleton. `AudioContext` created lazily on first `pointerdown` or `keydown` event (listened once; removed after first fire). Before first gesture, `play()` is a no-op. If `typeof AudioContext === "undefined"`, the singleton is a silent no-op implementation — no console errors, no gameplay effect. `setMute(on)` and `setVolume(v)` methods.
    - Create `game/audio/synth.ts` (< 300 lines): one pure synthesis function per event — `synthTreatPickup`, `synthPowerPickup`, `synthMonsterNear`, `synthCatch`, `synthFrightened`, `synthEatMonster`, `synthStageClear`, `synthGameOver`. Each creates oscillator/gain/filter chains in the given `AudioContext`, renders into an `OfflineAudioContext`, and returns the resulting `AudioBuffer`. No audio asset files.
    - Add mute toggle and volume control to the existing settings HTML panel.
    - Add tests: engine is a no-op before first gesture; mute silences output; no-AudioContext environment is a silent no-op (create engine in an env with no `AudioContext`, assert no errors).
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7_

  - [~] 4.5 Announcer (S.4)
    - Create `game/audio/announcer.ts` (< 150 lines).
    - Export `ANNOUNCER_LINES` (original lines: "Woody has fallen.", "Last life.", "The hunt is over.", "The maze is clear.", "He turned the tide."). No Pac-Man names, no studio film lines.
    - Export `speak(line, engine, enabled)`: uses `window.speechSynthesis` with `utterance.pitch = 0.6`, `utterance.rate = 0.85`. Applies a WebAudio crackle layer: 100 ms noise burst through a `BiquadFilterNode` (bandpass ~3 kHz) mixed under the voice at −12 dB gain. When `SpeechSynthesis` unavailable or `enabled === false`: dispatch `CustomEvent("announcer-line", { detail: line })` for HUD banner. Never calls any audio API before first user gesture.
    - Add announcer on/off toggle to the existing settings HTML panel.
    - Wire into the existing event points (Woody caught, last life, game over, stage clear, eat monster), and from `intro-prompt.ts` for taglines when `enabled`.
    - Add test: `speak("Woody has fallen.", engine, false)` dispatches the `CustomEvent` and does not call `speechSynthesis`.
    - Add README note: "All audio is synthesised in code using Web Audio API; no audio files are shipped."
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 7.7, 7.8, 7.9, 7.10, 7.11, 20.5_

  - [~] 4.6 S group budget gate and browser gate (S.5)
    - Report exact triangle and draw-call totals per tier (High, Medium, Low).
    - Run `npm run build` then `npm run check:bundle`; record exact total gzip size.
    - Confirm all frame checks are marked "pending browser check".
    - Run `npx tsc --noEmit` and `npm test`.
    - **Browser gate S: stop here. Claude runs frame checks before group W begins.**
    - _Requirements: 14.1, 14.2, 14.3_

- [ ] 5. Group W: World

  - [~] 5.1 City surroundings (W.1)
    - Create `game/render3d/city/surroundings.ts` (< 300 lines).
    - Export `buildSurroundings(slabBox, seed, tier): BufferGeometry | null`.
    - Returns `null` at Low tier. At Medium and High: a ring of coarse dark box-buildings and a road ribbon extending ~60 m past the slab boundary in all four directions. Building heights derived from `hash32(seed, i)`. Merged into a single `BufferGeometry` (combined with the castle via `castle-and-surroundings.ts` from task 2.8). No `Math.random()`.
    - Budget: ≤ 6,000 triangles at High, ≤ 3,000 at Medium. Report actual triangle count.
    - Add live-path `buildScene` test: assert extended surroundings geometry is present in the scene graph at Medium and High; absent at Low.
    - Report triangle and draw-call totals per tier after adding surroundings. If a cap is exceeded: stop and report.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 11.1, 11.2, 11.3_

  - [~] 5.2 Write property test for surroundings triangle budget (W.1)
    - **Property 8: buildSurroundings triangle count ≤ 6,000 for any slab size 100–600 m at High tier; returns null at Low for any slab size**
    - **Validates: Requirements 11.1, 11.2**
    - Use `propConfig("Feature: characters-feel-world, Property 8: surroundings triangle budget for any slab size")`, ≥ 100 runs.
    - _Requirements: 11.1, 11.2_

  - [~] 5.3 Refined moon (W.2)
    - Create `game/render3d/world/moon-sphere.ts` (< 200 lines).
    - Export `buildMoonSphere(seed): { sphere: Mesh; halo: Mesh; bloomProxy: Mesh }`.
    - `sphere`: `SphereGeometry(8, 16, 16)` → ~480 triangles. `DataTexture(64, 64, RGBAFormat)` procedurally generated from `hash32`: crater-like greyscale surface variation. `MeshStandardMaterial` with `roughness: 0.9`, `metalness: 0.0`, DataTexture as `map`.
    - `halo`: existing halo ring geometry (unchanged, kept as a sibling mesh).
    - `bloomProxy`: `SphereGeometry(4, 6, 6)` at moon centre, BLOOM layer only.
    - Replaces the existing flat-disc moon mesh. Same draw call slot.
    - Add live-path test: assert sphere geometry is present and triangle count ≤ 600.
    - Report triangle and draw-call totals per tier.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 12.1, 12.2, 12.3_

  - [~] 5.4 Write property test for moon sphere (W.2)
    - **Property 9: buildMoonSphere triangle count ≤ 600 for any seed**
    - **Validates: Requirements 12.1, 12.3**
    - Use `propConfig("Feature: characters-feel-world, Property 9: buildMoonSphere triangle count ≤ 600")`, ≥ 100 runs.
    - _Requirements: 12.1, 12.3_

  - [~] 5.5 Refined star field (W.3)
    - Create `game/render3d/world/star-field.ts` (< 200 lines).
    - Export `buildStarField(seed): InstancedMesh`. Returns an `InstancedMesh` of 400 `PlaneGeometry(1, 1)` billboard quads. Each instance: position on a large hemisphere (radius ~600 m), uniform scale in `[0.5, 3.0]` from `hash32` (5% of instances — 20 — have scale in `[2.5, 3.0]`), colour alpha phase offset in instance colour's alpha channel.
    - `uTime` uniform written each frame; fragment shader: `alpha = sin(uTime + phaseOffset)^2 * 0.6 + 0.4`. Under Reduce_Motion: `uTime` is not updated (held at 0); stars display at fixed brightness.
    - Replaces the existing star `Points` draw call. Same draw call slot.
    - No `Math.random()`. All positions derived from `hash32`.
    - Add live-path test: assert instance count = 400; two calls with the same seed return identical instance matrix data.
    - Report triangle and draw-call totals per tier.
    - Run `npx tsc --noEmit` and `npm test`.
    - _Requirements: 13.1, 13.2, 13.3, 13.4_

  - [~] 5.6 Write property test for star field determinism (W.3)
    - **Property 10: buildStarField is deterministic — same seed produces identical positions, sizes, and phase offsets across two successive calls**
    - **Validates: Requirements 13.1, 13.4**
    - Use `propConfig("Feature: characters-feel-world, Property 10: buildStarField determinism")`, ≥ 100 runs.
    - _Requirements: 13.1, 13.4_

  - [~] 5.7 Final budget gate and merge checkpoint (W.4 — absorbs Spec C tasks 13 and 14)
    - Run full budget tests at all tiers. Report exact per-tier totals for every tier (High, Medium, Low) for each group C through W.
    - Fill in the Measured Results table in `design.md` (Drac footprint before/after, IoU values, FC5 ratios, triangle and call totals, bundle sizes).
    - Confirm: frame budget caps 80 calls and 250,000 triangles are not exceeded at any tier; `package.json` and lock file unchanged (or verify clean `npm ci` in Docker if changed).
    - Run `npm run build` then `npm run check:bundle`; record exact total gzip size.
    - Run `npx tsc --noEmit` and `npm test`. All tests must pass.
    - List any files placed in `_to_delete/` during all group work (Requirement 17.1).
    - Confirm all frame checks are "pending browser check".
    - **This is the merge-ready checkpoint. Merge to `main` only after Claude confirms all FC1–FC5 pass simultaneously at every rendering tier (High, Medium, Low).**
    - _Requirements: 14.1, 14.2, 14.3, 15.1, 15.2, 16.1, 17.1, 17.2_

- [~] 6. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP, but the property they cover will be unvalidated.
- Forest's approved colours are hard constraints: Woody warm white/tan, Wolfy red-amber (HSL hue 10°–40°, lightness ≤ 0.35), Drac violet, Mummie sand gold, Franky electric-blue. Never shift these.
- Task 1.1 (red tests) must be complete before any character geometry changes (1.2–1.8) can pass `npm test`.
- Each browser gate (C.8, H.7, M.5, S.5) is a mandatory stop. The next group cannot start until Claude confirms the frame checks pass.
- The sim–render Den_Entry agreement is enforced in task 2.1: `castlePlacement` uses `maze.den` directly; no boundary-fallback lookup. The `Maze` type, maze-core generator, `release.ts`, and `monster-state.ts` are not changed by this spec.
- Budget headroom investigation in task 2.8 is a required deliverable, not optional.
- After every geometry task: report exact triangle and draw-call totals per tier. If any cap would be exceeded, stop and report before continuing.
- No `Math.random()` in any new logic; use `hash32` from `prng.ts`.
- No file over ~300 lines.
- Shell is Windows PowerShell; run commands separately (no `&&`).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.4", "1.6", "1.7", "1.8"] },
    { "id": 2, "tasks": ["1.3", "1.5", "1.9"] },
    { "id": 3, "tasks": ["1.10", "1.11"] },
    { "id": 4, "tasks": ["2.1", "2.3"] },
    { "id": 5, "tasks": ["2.2", "2.4", "2.5"] },
    { "id": 6, "tasks": ["2.6", "2.7", "2.8"] },
    { "id": 7, "tasks": ["2.9"] },
    { "id": 8, "tasks": ["3.1", "3.5"] },
    { "id": 9, "tasks": ["3.2", "3.3", "3.6", "3.7"] },
    { "id": 10, "tasks": ["3.4", "3.8"] },
    { "id": 11, "tasks": ["4.1", "4.2", "4.4"] },
    { "id": 12, "tasks": ["4.3", "4.5"] },
    { "id": 13, "tasks": ["4.6"] },
    { "id": 14, "tasks": ["5.1", "5.3", "5.5"] },
    { "id": 15, "tasks": ["5.2", "5.4", "5.6"] },
    { "id": 16, "tasks": ["5.7"] }
  ]
}
```
