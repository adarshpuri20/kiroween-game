# Design Document

## Introduction

This document covers the architecture and implementation plan for the `characters-feel-world` spec. This is part 1 of 2: status, frame budget, and group M (motion and death). Groups P and R are placeholders for the next run. Groups H, S and W are carried over from the earlier draft in shortened form and are not revisited here.

Order of work (Forest, 2026-11-17): **C, M, P, R, H, S, W**. Each group ends with a green `npm test` and a browser gate before the next starts.

| Group | Content | Status |
|---|---|---|
| C | Character redesigns and the two red tests | Done, passed gate C |
| M | M0 bigger characters, M1 smooth facing, M2 arc cornering, M4 walk cycle by distance, M5 measured smoothness, M3 death beat | Designed here |
| P | Pickups and street clarity | Designed in part 2 |
| R | Edge wrap portals | Designed in part 2 |
| H | Castle, leap arcs, intro prompts, return arcs | Carried over (below) |
| S | Monster lighting, proximity tension, sound | Carried over (below) |
| W | City surroundings, moon, stars | Carried over (below) |

## Status

### Gate C (High tier, all monsters out)

| Check | Result | Target |
|---|---|---|
| FC5 Woody | 3.54 | >= 3.3 |
| FC5 Wolfy | 3.28 | >= 3.3 (below target, see correction 4) |
| FC5 Drac | 3.53 | >= 3.3 |
| FC5 Mummie | 6.43 | >= 3.3 |
| FC5 Franky | 5.55 | >= 3.3 |
| FC1 | 2.41 | >= 2.0 |
| FC2 | 1.97 | >= 1.3 |
| FC4 | 0.10% | <= 2% |

### Group C as built

- **Drac:** a gaunt humanoid replaces the bell body. Head, neck, shoulders, torso, arms, a divided coat below, and raised collar parts named `collar*`. No widow's peak or hairline part (an IP rule: `tests/ip-monsters.test.ts` rejects `widow*` and `hairline*` and allows `collar*`). Active footprint 10.5 m, height 24 m.
- **Wolfy:** upright, hunched werewolf with a long muzzle, pointed ears, long forelimbs and claws. Glowing eyes in the active form. Arms set the footprint width.
- **Mummie:** stooped bandaged figure with pale wraps and trailing wrap geometry.
- **Franky:** wide shoulders held to the frozen footprint, stitched panels, neck bolts.
- **Woody:** refined puppy proportions (longer body, forward head); floppy ears and tail unchanged.
- **Frightened and den forms:** no glowing parts, different silhouette cue (not colour alone).
- **Animation:** `characters/anim.ts` and `characters/anim-rig.ts` feed idle, run and chase-lean deltas into the existing rig uniforms. Reduce_Motion returns empty deltas.

### Corrections to the earlier group C text

These replace the earlier draft values and match the current requirements.

1. Drac front/back Mask_IoU is at most **0.90** (Requirement 1.12). The earlier 0.35 target is dropped.
2. Wolfy fur lightness is at most **0.45** (Requirement 2.2), not 0.35.
3. Wolfy and Woody Mask_IoU is at most **0.35** on the east and west views and at most **0.8** on the north and south views (Requirement 2.1).
4. Wolfy fur hue is in 5 to 30 degrees, about 10 to 15 degrees redder than `#e06900` (target near `#d0400c`), with Wolfy FC5 at least 3.3 (Requirements 2.3 and 3.2). `wolfy.ts` still has `fur: "#e06900"`, so this change is open. It lands in M0, because M0 re-measures FC5 for every actor.
5. Drac footprint history: 4.78 m, then 9.0 m, then 10.5 m (in `footprint-table.ts`).

## Overview

The spec touches three layers. The **simulation** changes only for the death beat (one screen, one timer, one config field). The **3D render layer** gets bigger actors, smooth motion, the walk-cycle changes, and the later castle and world work. A new **audio layer** comes with group S.

New geometry and maths functions are pure. Three.js scene mutation stays in `scene.ts`. No existing module is renamed or deleted. Same input and seed give the same output; no `Math.random()`.

## Frame budget

The cap stays at **80 draw calls and 250,000 triangles** at every tier. Requirement 14.6 sets the High-tier target at **78 or fewer** calls, reached by merging `lampPools` into `groundDiscs`.

### Merge: `lampPools` into `groundDiscs`

Both are `InstancedMesh` objects over a 24-segment `CircleGeometry`. Today they are separate draws (`lamp-pools.ts`, `ground-discs.ts`).

| | `groundDiscs` today | `lampPools` today |
|---|---|---|
| Depth test | off (`depthTest: false`), so a disc shows through buildings | on, with `polygonOffset` (-2, -2), so pools sit on the asphalt |
| Blending | custom alpha-over, `transparent: false`, render order 10 | additive, `transparent: true`, render order 1 |
| Layer | MAIN | MAIN |

Merged design:

- Lamp pools become extra instances of the `groundDiscs` mesh. They use the existing `aPool` path: `aPool = (0, intensity)` gives alpha `POOL_PEAK_ALPHA * intensity * (1 - r)^2`, the same radial shape as the current pool texture `(1 - d)^2`. The pool `DataTexture` and its material are removed.
- **Instance order:** lamp instances take the lowest indices, then the actor discs, then the spotlight pools. With depth test off, later instances draw over earlier ones, so actor discs and spotlights still draw over the lamp pools. `GroundDiscs` gains a `base` field (the lamp count) and `place()` adds it, so `writeDisc` and `writePool` callers keep their indices.
- `updateLampPools` writes the flicker (`poolIntensity`) into `aPool.y` instead of the instance colour. The instance colour stays `POOL_TINT`.
- **Depth test:** the merged mesh draws with `depthTest: false`, so a pool is no longer hidden by a building wall or prop in front of it.
- **Accepted visual changes:** (a) a pool near a wall can tint the wall's base. A pool has radius 14 m and fades to zero at its rim, and a crossroads is 28 m wide, so the overlap is small and faint. (b) Alpha-over amber replaces additive amber. A scale factor on `aPool.y` is tuned so the pool centre luminance matches the old look; the browser gate for M compares it. (c) `polygonOffset` is no longer used for pools.
- **Triangles:** unchanged (same circle per lamp). The merged mesh keeps `layers.mask = MAIN`.

### Totals

| Tier | Before (calls / triangles) | After merge | After M | After P and R | After H | After S | After W |
|---|---|---|---|---|---|---|---|
| High | 79 / 188,756 | 78 / 188,756 | 78 / see note | 78 / M + at most 700 (estimate) | 79 | 79 | 79 |
| Medium | 64 / 160,616 | 63 / 160,616 | 63 / see note | 63 / M + at most 700 (estimate) | 64 | 64 | 64 |
| Low | 36 / 92,456 | 35 / 92,456 | 35 / see note | 35 / M + at most 700 (estimate) | 36 | 36 | 36 |

Notes:

- Group M adds no draw calls. Its triangle change is only the digitigrade Wolfy legs (a few hundred triangles, estimate; measured in the task and bounded by the 4,000 per-actor cap).
- Groups P and R add no draw call (part 2). Portal pads join the `streetDetail` buffer and portal glows are extra `groundDiscs` instances (at most 576 triangles for 8 links: 72 per link). The aligned dashes add about 55 quads on Gaslamp (about 110 triangles, estimate). The column shows the bound "M + at most 700", so High stays at 78 calls and every tier stays far below 250,000 triangles. The task measures the real figures.
- Group H adds one call (`castle-and-surroundings`), so the High tier goes from 78 to 79. Requirement 14.6 says 78 or fewer on High. This conflicts after H and needs Forest's decision or an offsetting saving; part 2 lists it as an open point. The hard cap of 80 holds.
- Triangle totals after each group are measured and recorded in the Measured results table. If any tier would pass 80 calls or 250,000 triangles, stop and report; never raise the cap.

## Group M: motion and death

Order: M0, M1, M2, M4, M5, M3.

### M0 Bigger characters (Requirement 31)

**Current code.** `scene.ts` sets each actor's scale with `actorScaleFactor(pose, canvas, x, z, height, footprintM)` from `readability.ts`. It solves for a screen height of `ACTOR_TARGET_PX = 32`, clamped to `[1, MAX_ACTOR_SCALE = 4.5]`, then limited by the footprint cap `footprintCapScale = max(1, ACTOR_FOOTPRINT_CAP_M / footprint)`. `ACTOR_FOOTPRINT_CAP_M = STREET_WIDTH + 2 * SIDEWALK_WIDTH = 28 m` (from `city/strip.ts`).

**Change.** One common factor `ACTOR_SIZE_FACTOR` in `[1.4, 1.6]`, default 1.5, applied through the existing path:

- `wantedActorScale` uses `ACTOR_TARGET_PX * ACTOR_SIZE_FACTOR` (48 px at 1.5). `MAX_ACTOR_SCALE` becomes `4.5 * ACTOR_SIZE_FACTOR` so the clamp does not change meaning. The part lists, `HEIGHTS_M` and `FOOTPRINT_M` (model scale 1) are not edited.
- The camera pose, fit and the whole-maze-visible rule are untouched. The sim's catch distance and eat window are untouched (render-only).

**Corridor width measure.** The maze corridors carry no width. The street mesh draws every corridor at one width, `ACTOR_FOOTPRINT_CAP_M = 28 m` (street plus both sidewalks). Junctions are 28 m squares. The measure is therefore that constant, applied to the larger of an actor's X and Z extents (`footprintOf` in the test helpers), because the model turns with its yaw.

**Choosing the factor.** A test computes, at the Gaslamp fit and the two test viewports, `wanted scale * ACTOR_SIZE_FACTOR * footprint` for every actor and every form. The factor is the largest value in `[1.4, 1.6]` for which no value exceeds 28 m and the per-actor cap never binds at those viewports. The same factor applies to all actors, so no per-street or per-actor size change appears. If even 1.4 does not fit, the task stops and reports to Forest (open point); it does not shrink one actor alone.

**Table and heights.** `FOOTPRINT_M` and `HEIGHTS_M` stay at model scale 1, because the scene scale applies the factor. Requirement 31.4 asks for the table to be updated on purpose. Design choice: add `ACTOR_SIZE_FACTOR` and scaled exports next to the table (`scaledHeightM`, `scaledFootprintM`), and update `footprint-table.test.ts` to pin the factor and the scaled values. The task report lists old and new value for each entry. Part of the requirement text may read as editing the table itself; that reading would cancel out through `wantedActorScale`, so it is not used.

**Things that scale with it.**

- Ground disc diameter is `DISC_SCALE * footprint * actorFactor` (`discDiameter`), clamped at `DISC_MAX_M = 25 m` in `spotlights.ts`. A larger factor makes the clamp bind more often; the task checks that discs stay inside the slab margin.
- The Tracking_Spotlight pool size (`spotlight-model.ts`) derives from the disc diameter, so it grows with the factor and is checked against FC4 (bloom at most 2%).
- Contact blobs use `footprint * inner.scale * BLOB_ACTOR_SCALE`, so they grow too.

**Re-checks.** FC5 at least 3.3 for every actor at every tier (including the Wolfy colour change above). Wolfy and Woody Mask_IoU limits and the Drac limit from the corrections. At most 4,000 triangles per actor. High tier at most 78 calls. Screen height at the test viewports at least 1.4 times the gate-C value, recorded in px before and after. A live-path `buildScene` test asserts the scaled actors.

### M1 Smooth facing and M2 arc cornering (top complaint: choppy turning)

**Diagnosis from the code.**

1. `scene.ts` sets `rotation.y = nextFacing(prev, heading)` every frame. `nextFacing` is `atan2(y, x)` of the heading, so the yaw jumps by the full turn angle on the frame the heading changes. Woody uses `state.woody.heading`; monsters use the position delta of the current sim tick.
2. `interpolatedXY` lerps linearly between the previous and current tick positions (each from `positionToXY`). Positions follow corridor polylines, so the render path has hard corners at polyline vertices and junctions. Nothing rounds them.
3. `updateScene` receives `alpha` and `tick` but no frame time. Smoothing needs a time step.

**Module: `game/render3d/smooth-motion.ts` (new, under 200 lines).** No Three.js imports.

```typescript
export type Vec2 = { x: number; z: number }

export const YAW_TAU_S = 0.03         // exponential time constant for the angle
export const MAX_YAW_RATE = 14.6      // rad/s (836 deg/s): 14.0 deg per frame at 1/60 s, 14.97 deg at dt = 1/60 + 0.0012 s
export const POS_TAU_S = 0.05         // follower time constant for the render position
export const MAX_LAG_M = 2            // render position never trails the sim position by more
export const SNAP_DT_S = 0.25         // a longer gap is a pause or tab switch: snap
export const SNAP_JUMP_M = 20         // same as MAX_STEP_M in anim-rig.ts: a jump is a teleport: snap

export type ActorMotion = {
  yaw: number; x: number; z: number      // rendered yaw (radians, [0, 2pi)) and position
  lastT: number                          // render time in seconds, (state.tick + alpha) / tickRate
  lastPx: number; lastPz: number         // last sim (interpolated) position
  epoch: number                          // last resetEpoch
  ready: boolean
}

export function createMotion(): ActorMotion
export function smoothFacing(prev: number, target: number, dtSec: number, reduceMotion: boolean): number
export function smoothPosition(q: Vec2, p: Vec2, dtSec: number, reduceMotion: boolean): Vec2
export function stepMotion(m: ActorMotion, p: Vec2, targetYaw: number, tSec: number, epoch: number, reduceMotion: boolean): ActorMotion
```

**Yaw.** `smoothFacing` takes the shortest signed angle `d` from `prev` to `target`. For exactly 180 degrees the turn goes counter-clockwise (fixed tie-break, so it is deterministic). The step is `d * (1 - exp(-dt / YAW_TAU_S))`, limited to `MAX_YAW_RATE * dt`. The result is normalised to `[0, 2pi)`. The cap keeps a single frame at 60 fps at or under 15 degrees (14.0 degrees at 16.7 ms). Timeline of a 90 degree turn: the cap holds until the remaining angle is below about 25 degrees (about 77 ms), then the exponential closes to within 5 degrees (about 49 ms more): about 126 ms in total, inside the 80 to 150 ms range of Requirement 6.1. A 180 degree turn takes about 233 ms (the 15 degree per-frame limit makes 150 ms impossible for it; see the note in M5).

**Position (corner rounding).** `smoothPosition` is a first-order follower: `q += (p - q) * (1 - exp(-dt / POS_TAU_S))`, then the offset `p - q` is clamped to `MAX_LAG_M`. It is frame-rate independent and has no look-ahead. At speed `v` the steady lag behind the sim position is `v * POS_TAU_S` (1.5 m at 30 m/s, the chase threshold). At a 90 degree junction the direction of the render velocity turns over about 100 to 150 ms, with a largest single-frame change of about 22 degrees at 60 fps (analytic: the lag vector rotates from the old to the new direction). The corner is cut by about 0.4 `v` `POS_TAU_S`, roughly 0.6 m; the yaw smoothing does most of the visual work and the position smoothing removes the hard kink.

**Why catches still read right.** The sim decides catches and pickups from its own positions and is unchanged. The same follower runs for every actor, so the render separation of two actors differs from the sim separation by at most `2 * MAX_LAG_M = 4 m`, along the direction of travel. Actor footprints are 8.9 to 14 m at model scale 1 and larger after M0, so the bodies overlap at the catch frame. A test asserts that at the catch tick the render separation is at most the sim catch distance plus 4 m. The lag is limited to 2 m on pickups: a bone disappears when the sim eats it, at most 2 m before Woody reaches it on screen.

**No smoothing across jumps.** `stepMotion` snaps (`x, z = p`, `yaw = target`) when: `resetEpoch` differs from `m.epoch` (respawn), the sim position moved more than `SNAP_JUMP_M` since the last frame (teleport; a wrap in group R uses the same rule), `tSec - lastT` is above `SNAP_DT_S`, or `ready` is false (first frame). When `tSec - lastT <= 0` (the idle redraw `updateScene(state, state, 0)`) the state is returned unchanged. Under Reduce_Motion it snaps every frame: yaw and position equal the target (Requirements 6.2 and 6.5).

**Wire-in (`scene.ts`).** `SceneHandle.facing` is replaced by `motion: ActorMotion[]` (Woody, then the monsters). `updateScene` computes `tSec = (state.tick + alpha) / config.tickRate` (it already has `state` and `alpha`), calls `interpolatedXY`, `toScene` and `stepMotion`, then writes `root.position` and `root.rotation.y` from the result. `facing.woody` and `facing.wolfy` are still written, because other code reads them. Discs, contact blobs, silhouettes, `h.actors[]` and the leg-phase distance all read the smoothed position. `nextFacing` stays as the pure target-yaw function.

### M4 Walk cycle by distance (Requirement 22)

**Current code.** `anim-rig.ts` accumulates the rendered distance per actor (`Travel`, `advanceTravel`) and uses `phase = metres / STRIDE_M` with `STRIDE_M = 10`. The step is ignored when it exceeds `MAX_STEP_M = 20`. So the phase already follows distance, not ticks. What is missing:

1. The stride does not follow the actor scale. After M0 the legs are larger, so the stride must grow: `advanceTravel` takes the actor factor and divides by `STRIDE_M * factor` (the model stride is 10 m at scale 1).
2. Idle and run flip on a boolean (`moving`), and the leg amplitude uses the per-tick sim speed. This pops. Add a per-actor `gait` blend in `[0, 1]`: `gait += (target - gait) * (1 - exp(-dt / GAIT_TAU_S))`, `GAIT_TAU_S = 0.08`, target 1 when moving and not in the den, else 0. Leg swing amplitude is multiplied by `gait`; the idle delta by `1 - gait`. Speed comes from the smoothed render displacement over the frame time, not from the per-tick delta. Through a 90 degree turn the render speed dips by up to about 30% and recovers, so the phase rate slows and speeds up without a jump. The phase is never reset at a turn.
3. Under Reduce_Motion `advanceTravel` adds no distance (Requirement 22.5), and `gait` is held at 0.

`anim.ts` keeps `idlePose`, `runPose`, `chaseLean` and `caughtPose` with their current signatures. `anim-rig.ts` gets the new `factor`, `dt` and `gait` inputs, and `PoseInput` gains them. The existing 10 m cycle test is updated for the factor.

**Digitigrade Wolfy legs (Requirement 1.13).** `wolfy.ts` has one straight lathe leg per side (`leg()`, 8 m long, rig kind +1 or -1, pivot at the hip `[-1, 8]`). Replace each with three parts that share the same rig kind and pivot, so they swing together: a thigh angled forward and down, a shin angled back from the hock (the backward bend), and a short foot pointing to +x on the toes. The leg stays at `z = +-1.8`, inside the arm width that sets the footprint, and below the 22 m height. Added triangles are bounded by the 4,000 per-actor cap, and the task reports the before and after count. The frightened and den forms are unchanged.

**Tests and hashes to update on purpose.**

- `tests/game/render3d/characters/rig-hashes.test.ts`: the pinned Wolfy hash changes (new legs). Woody, Mummie and Franky hashes stay.
- `tests/game/render3d/characters/wolfy.test.ts`: leg part names and the hock bend.
- `tests/game/render3d/footprint-table.test.ts`: the Wolfy footprint and height must stay as pinned (a check that the legs did not change them), plus the M0 factor entries.
- The anim-rig tests for `STRIDE_M`, plus new tests listed under properties 17 to 19.

### M5 Measured smoothness (Requirement 23)

**Sampler: `tests/support/turn-sampler.ts` (pure).** It builds a sim path of 40 m along one axis then an exit leg along the new direction, for four junction types: left, right, U-turn and T (a 90 degree turn out of a stem). It moves at the actor's speed from `config` (each of Woody, Wolfy, Drac, Mummie, Franky), steps the sim at `tickRate`, renders at 60 fps with the same `alpha` interpolation, and calls the same `stepMotion` and `advanceTravel` that `scene.ts` calls (shared through a small helper, so the sampler cannot drift from the scene code). It returns one Turn_Sample per frame: yaw, position, phase.

**Assertions per actor and junction.**

- Per-frame yaw step at most 15 degrees.
- Per-frame change in the direction of the render path at most 25 degrees (the analytic worst case with `POS_TAU_S = 0.05` is about 22 degrees at 60 fps). This is the bound Requirement 23.4 asks the design to state.
- After a 90 degree heading change the rendered yaw is within 5 degrees of the new heading in at most 150 ms. For a U-turn the limit is 260 ms. Requirement 23.5 says 150 ms for any heading change; a 180 degree turn cannot meet it under the 15 degree per-frame limit (at least 12 frames), so this design applies 150 ms to 90 degree turns and records the U-turn exception for Forest.
- Under Reduce_Motion, yaw and position equal the target on the first frame.
- The gait phase is non-decreasing and its per-frame increase is at most `maxStep / stride`.

**Live-path check.** A `buildScene` test on the Gaslamp preset runs `updateScene` at 60 fps through a real junction turn and asserts that every actor's `root.rotation.y` changes by at most 15 degrees per frame and that every `root.position` step is at most the sim speed times the frame time plus a small tolerance.

### M3 Death beat and respawn (last in M)

The earlier design stands, with one correction for Requirement 7.4. Adding a 1.0 s beat before the existing 3 s countdown would lengthen the time from catch to control. The beat is taken out of the countdown instead.

**Sim changes (`state.ts`, `screens.ts`, `config.ts`).**

- `Screen` gains `"deathBeat"`; `Timers` gains `deathBeat: number`; `config.seconds.deathBeat` defaults to `1.0` and must not exceed `countdownStep * countdownSteps`.
- `loseLife()` with lives left: positions stay frozen at the catch, `screen: "deathBeat"`, `timers.deathBeat = ticks(deathBeat)`. With no lives left it goes straight to `"gameOver"`, as today.
- `tickDeathBeat(state, ctx)` decrements the timer. At 0 it calls `resetPositions` and sets `timers.countdown = countdownTicks - ticks(deathBeat)`, so the countdown shows 2 then 1 and the total from catch to control equals today's. A test compares the tick count with the value before the change.
- `step.ts` handles `"deathBeat"` like the other held screens (no player input, no monster movement). `apply-events.ts` already ignores direction input outside `playing` and `countdown`.
- Nothing else in the sim changes: `release.ts`, `monster-state.ts`, the `Maze` type, maze-core tests and the MCP planner view are untouched.

**Renderer.**

- While `screen === "deathBeat"`: actor positions are frozen (the follower is bypassed), Woody plays `caughtPose`, the grade uniform goes to greyscale (`greyAmount = 1`, `vignetteAlpha = 0.6`) on the existing grade and vignette pass, and the camera nudges 0.5 m for 2 frames at the start. A hit-stop of a few frames (at most 150 ms) comes first.
- The HUD shows "Respawning in 3" during the beat and the existing countdown shows 2 and 1 afterwards. On the last life the HUD shows the original banner "The hunt is over." with no extra wait.
- Under Reduce_Motion: no hit-stop, no greyscale transition, no nudge, no flash. The respawn text and the defeat banner still show.
- The announcer and sounds for these events belong to group S.

## Group P: pickups and street clarity

Order: P2 investigation test first, then P1, then P3 in every browser gate. The facts below come from the code and from three read-only probes run for this design (a scratch test and two `tsx` scripts under `_to_delete/`, plus the existing `tests/game/render3d/f4-cpu-checks.test.ts`). Numbers marked "estimate" are recomputed by the task.

### P1 Lane paint away from bones (Requirement 24)

**Facts.**

| Fact | Value | Source |
|---|---|---|
| Dash | 2.0 m wide, 8 m long, 14 m pitch, centred on each corridor's trimmed polyline, no knowledge of treats | `street-paint.ts` (`DASH_WIDTH_M`, `DASH_LENGTH_M`, `DASH_PITCH_M`, `dashRanges`), `street-detail.ts` |
| Treat row | every 12 m on the corridor centreline, first at `(L - (n - 1) * 12) / 2`, same polyline as the dash | `maze/treats.ts`, `scene-data.ts` (`positionToXY`) |
| Bone | 4.6 m wide (`TREAT_WIDTH_M`), spins, hovers 2.2 m times the pickup scale | `pickup-geometry.ts`, `pickup-meshes.ts` |
| Pickup scale | **1.0** at 1536x864 and 1920x1080 (the clamp floor; probe), so a bone covers 2.3 m each side of its centre | `pickupScale` in `readability.ts` |
| Crosswalk | 6 stripes, 2 m long, 10 to 12 m from a junction of degree 3 or more, across the 21.2 m carriageway, so it crosses the centreline where bones sit | `street-paint.ts` |
| Dash share not within 2.3 m of a bone | 0.64 (test H3, existing) | `f4-cpu-checks.test.ts` |
| F4 estimate today (CPU, test H2) | lane clean px 1176 at 1536x864 (need 128) and 3734 at 1920x1080 (need 200); crosswalk 158 (need 128) and 824 (need 200) | `f4-cpu-checks.test.ts` |
| F4 threshold in code | `F4_MIN_DETAIL_PIXELS_1080 = 200`. The brief quoted 175; code and `docs/frame-checks.md` say 200, so 200 is used | `frame-check/thresholds.ts` |

Because bones are 12 m apart and dashes ignore them, about 36% of the dash length lies under a bone footprint, and every crosswalk that falls on a bone gap is crossed by the bone row.

**Options.**

| Option | Result |
|---|---|
| A. Clip each dash at a clearance from every bone | Measured (scratch probe, Gaslamp, 335 dash quads, 2,384 m): clearance 3.3 m keeps 43% of dash length; 4.0 m keeps 32.5%; 5.0 m keeps 9%. Leaves ragged 2 to 5 m fragments. |
| B. Place dashes in the gaps between bones | One dash per 12 m gap, same clearance, no fragments. Keeps about 58% of today's dash length at clearance 4.0 m (4 m of every 12 m, against 8 m of every 14 m). |
| C. Dimmer dash colour | Does not remove the overlap, and lowers F4 contrast. Rejected. |
| D. Raised, outlined bone | Adds geometry to 475 instances and still leaves paint under the bone. Rejected. |

**Chosen: B for dashes, plus a crosswalk slide.** Reasons: it removes the overlap by construction instead of by contrast, adds no draw call, keeps the dash colour and width (`DASH_WIDTH_M` stays 2.0, which test H1 pins), and F4 keeps a margin (below).

Constants in `street-paint.ts`:

```typescript
export const PICKUP_CLEARANCE_GAP_M = 0.7;            // visible gap between bone edge and paint edge
export const BONE_HALF_M = TREAT_WIDTH_M / 2;         // 2.3, scale 1
export const DASH_CLEARANCE_M = BONE_HALF_M + DASH_WIDTH_M / 2 + PICKUP_CLEARANCE_GAP_M;   // 4.0 from bone centre to dash midline
export const CROSSWALK_CLEARANCE_M = BONE_HALF_M + PICKUP_CLEARANCE_GAP_M;                  // 3.0 from bone centre to stripe edge
export const MIN_DASH_M = 2;                          // a shorter piece is dropped

/** Dash ranges (arc metres on the trimmed polyline) between consecutive treats. `treatArcs` ascending, in the same arc frame. */
export function alignedDashRanges(len: number, treatArcs: readonly number[]): [number, number][];
/** Crosswalk start arc: the smallest s0 >= CROSSWALK_FROM_M with [s0, s0 + 2] at least CROSSWALK_CLEARANCE_M from every treat; null when none fits on the arm. */
export function crosswalkWindow(armLen: number, treatArcs: readonly number[]): number | null;
```

- `alignedDashRanges`: the free intervals are `[0, t0 - C]`, `[t(k) + C, t(k+1) - C]` and `[t(last) + C, len]`, clipped to the trimmed range and the crosswalk pads. Each interval of at least `MIN_DASH_M` becomes one dash, centred, at most `DASH_LENGTH_M` long. A corridor with no treats (L at most 12 m) keeps the old `dashRanges(len)`.
- Treat arcs come from the full polyline: `arc = distance * polylineLength / length` (the `scale` of `IndexedCorridor`), minus `trimStart` for the trimmed frame. `buildStreets(corridors)` gains the `treats` argument; `PlanItem` gains `treatArcs?: number[]` (full-polyline arcs, ascending). `scene-data.ts` passes them.
- `appendCrosswalk` takes the window start. At a corridor's `from` end the arc runs from the corridor start; at the `to` end the arcs are mirrored (`total - arc`). The crosswalk slides away from the junction by less than one bone period (12 m) because a bone-free window of `12 - 2 * 3.0 = 6.0 m` exists in every period, and the stripe needs 2 m. If the arm is too short for any window, that crosswalk is dropped. A dash within `CROSSWALK_CLEAR_M` (2.5 m) of a slid crosswalk is dropped.
- Power-ups sit on junctions. Dashes already start at least `JUNCTION_CLEAR_M = 10 m` from a junction of degree 3 or more, which exceeds the pumpkin radius at the gate viewports (the task records the measured `powerUp` scale and asserts `distance >= POWERUP_WIDTH_M / 2 * scale + 0.7`).
- Bones are not moved and the maze is unchanged by P1. For a pickup scale above 1 (viewports below about 1400 px wide) the bone is wider than the clearance; the guarantee and the test apply at the two gate viewports.

**F4 stays valid.** The measured clipping probe gives the lower bound for the new layout (same clearance, more fragments):

| Clearance to dash midline | Dash length kept | Lane clean px 1536x864 (need 128, test rule 2x = 256) | 1920x1080 (need 200, rule 400) | 1280x720 (need 89) |
|---|---|---|---|---|
| none (today) | 0.99 | 1,176 | 3,731 | 230 |
| 3.3 m | 0.43 | 398 | 1,362 | 71 |
| **4.0 m (chosen), clipped** | 0.325 | **256** | **921** | 44 |
| 5.0 m | 0.09 | 36 | 169 | 4 |

The aligned layout keeps roughly 1.8 times the clipped dash length (about 1,400 m against 775 m on Gaslamp, estimate), so its lane estimate should land well above the clipped values: about 550 px at 1536x864 and 1,700 px at 1920x1080 (estimate; the task measures it). The clipped 4.0 m row is the floor: it equals the test rule at 1536x864 and passes with margin at 1920x1080. 1280x720 is not a gate viewport and falls below the pixel minimum even at 3.3 m clipping; that is recorded, not hidden. F4 is not weakened: thresholds, the `projectedDetail` rule and the 2x test rule stay. If the aligned estimate is below the 2x rule at 1536x864, the task lowers `PICKUP_CLEARANCE_GAP_M` from 0.7 to 0.4 (clearance 3.7 m) before touching anything else, and reports it. Crosswalks move but keep their stripe count, so the crosswalk estimate (824 and 158) is unchanged except for the few dropped arms (the task counts them).

**Contrast rule.** `contrastRatio(palette.bone, MARKING)` is at least **2.5:1**. The pair `#fff3d6` against `#9a9680` computes to 2.70 (hand calculation; the test records the exact value). The rule is on palette albedo, so a later palette edit cannot silently erase the separation. The spatial rule (no paint within the clearance) does the main work; contrast is the second line.

**Tests (Requirement 24).**

- Property (pure): `alignedDashRanges` and `crosswalkWindow` over random lengths (1 to 250 m) and treat arcs from `treatDistances` (Property 22 and 23).
- CPU on the built geometry: for the Gaslamp preset and two synthetic mazes, the distance from every `MARKING` and `CROSSWALK` quad to every treat point is at least 3.0 m (quad edge to bone centre) in the plane. Power-up distance uses the measured scale. This is the CPU projection of bone and dash quads; the browser ID frame (no bone pixel adjacent to a lane-paint pixel) stays a Claude gate item.
- Example: contrast rule above; `projectedDetail` at 1536x864 and 1920x1080 keeps the existing H2 thresholds; H3 is replaced by the clearance test (its 0.35 share rule no longer describes the layout).
- Live path: `buildScene` on Gaslamp asserts the `streetDetail` mesh has MARKING quads and none within the clearance of a bone instance.

### P2 Bones on Woody's path (Requirement 25)

**Investigation: "bones on a two-way street are not eatable on a one-way".** What the code shows, cause by cause:

| # | Plausible cause | Code evidence | Supported? |
|---|---|---|---|
| 1 | Eating depends on travel direction | `woody.ts` `sweep()` marks every treat whose distance lies in the closed interval between the old and new distance, either order. Reversal (`apply-events.ts` `tryReverse`) only flips `dir`. | No |
| 2 | The eat window is narrower than the drawn bone | There is no window. A bone is eaten when the sweep crosses its centre distance; the step is at most 0.75 m per tick, and the whole step is swept, so a bone cannot be skipped. | No |
| 3 | One-way streets block movement | `graph-build.ts` never reads `oneway` (maze-core Requirement 5.4). Every corridor is walkable both ways. | No |
| 4 | Bones are drawn off the path (second lane, offset) | `scene-data.ts` places a bone with `positionToXY(index, corridor, distance)`, the function that places Woody. There is no lateral term. The only offset is vertical: the hover of 2.2 m times scale 1. | Partly, see below |
| 5 | Two parallel corridors drawn as one wide street | `graph-build.ts` keeps parallel chains as separate corridors (maze-core 5.9) and each gets its own bone row. The street renderer draws a 28 m ribbon around every polyline. Probe on the Gaslamp preset: corridors `1041765553-10040862974-10281361616` and `49112938-10040862975-10281361617` run 77.8 m and 77.6 m, about 15.6 m apart, to the west edge, so the ribbons overlap and the player sees one wide street with two bone rows. Woody can eat only the row he runs on. | **Yes** |
| 6 | Duplicate corridors between the same two junctions (`~2` ids) | Probe: no such pair on Gaslamp. Possible on other neighbourhoods. | Not on Gaslamp |
| 7 | A bone sits at a corridor end or past the polyline | Treats are strictly inside `(0, L)` (maze-core 8.x test). | No |

Cause 5 matches a report of a two-way street drawn as two one-way carriageways: the OSM data has two ways, the game shows one street. Cause 4 is a small cosmetic effect: a point 2.2 m above the street moves on screen by roughly the hover divided by the tangent of the camera's pitch (`TILT_DEG` is 35), about 2 to 3 m up-screen, near a third of the 7 px bone width at the gate viewports. The task measures it with `projectToCanvas` and records the pixels. Separately, the M2 position follower makes rendered Woody trail the sim by up to 2 m, so a bone can vanish up to 2 m before rendered Woody reaches it. That is a smoothing effect (M design, "Why catches still read right"), not an eating failure; it is recorded here so the gate reviewer does not log it as a bug.

**Fix.**

1. **Confirm first (task P2.1, no production change).** Add the sim-level property below. It is expected to pass, which confirms causes 1 to 3 and 7 are not present. If it fails on any maze, fix the sim before anything else.
2. **One row per street (maze-core rule change).** New pure module `maze/shadow.ts`:

   ```typescript
   export const SHADOW_MAX_GAP_M = 21;      // two carriageway half-widths (2 x 10.6): each row lies inside the other's carriageway
   export const SHADOW_MIN_SHARE = 0.6;     // share of the shorter corridor's samples within the gap
   export const SHADOW_SAMPLE_M = 4;
   /** Corridor IDs that get no treats because a longer (or, on a tie, smaller-ID) corridor carries the street's row. */
   export function shadowedCorridors(corridors: readonly Corridor[]): ReadonlySet<string>;
   ```

   Rule: corridors are visited by length descending, then ID. A corridor that is not yet shadowed shadows every later, not yet shadowed corridor `j` for which (a) the two share no junction (an acute Y at a shared junction is not a dual carriageway), and (b) at least 60% of `j`'s samples (every 4 m, at least 3) lie within 21 m of the other polyline. A bounding-box test skips far pairs. The result does not depend on input order. `placeTreats(corridors, spacing, skip?)` places no treat on a corridor in `skip`; `generate.ts` passes `shadowedCorridors(corridors)`. Both corridors stay walkable and keep their dashes; only the second bone row disappears.
3. **Effect on Gaslamp (estimate):** the pair above loses its second row, about 6 of 475 bones. Every remaining bone is on a row Woody can run along without leaving the street he sees.
4. **No render change** for causes 4 and 6. The hover stays (Requirement 26 wants bones to read above the street); the measured offset goes in the gate note.

**Tests (Requirement 25).** Sim-level property in `tests/game/sim/treat-walk.prop.test.ts`: for the Gaslamp maze and fast-check synthetic mazes (`tests/support/synthetic-maze.ts`), for every corridor with treats and each direction, place Woody on the corridor next to its end (`dir` toward the other end), call `advanceWoody` with random tick budgets summing to the corridor length, and assert that every treat on the corridor is marked eaten. A second case starts mid-corridor, moves a random distance, reverses through `applyEvents`, and asserts that every treat between the reversal point and the far end is eaten. A rendering property asserts that every treat's `positionToXY` point is within 1 mm of its corridor polyline (Property 24). A shadow property asserts that no two corridors without a shared junction that run within 21 m over at least 60% of the shorter one both carry treats (Property 26).

### P3 Clarity checklist (Requirement 26)

Applied by Claude in every group's browser gate and by Kiro in its self-review. Each line gets a measured value or "n/a" in the gate note; a new visual effect adds a line for itself (Requirement 26.4).

1. No overlapping HUD elements at 1536x864 and 1920x1080 (element boxes pairwise disjoint; a unit test on the HUD layout data backs the eye check).
2. Edible items are bone white (`#fff3d6`, at least 2.5:1 over lane paint, at least 3:1 over the street core as already pinned by `SPRITE_COLOURS`) and pumpkin orange. No other element at pickup size uses those colours. The portal pad (R) is violet-white, the frightened form is cyan, paint is pale stucco.
3. No lane paint within 3.0 m of a bone (P1) and one bone row per street (P2).
4. No effect hides a bone, a street or an actor: portal glows are ground discs drawn at `DISC_RENDER_ORDER` 10, before pickups (15) and actors (20), with peak alpha at most 0.35.
5. Under Reduce_Motion nothing flashes, pulses or scales; every cue is still readable as a static marker.
6. The frame stays stylised and hand-crafted: no new texture, no new post-process pass.

## Group R: edge wrap portals

Order: R1 maze-core (detection, dead-end rule, pairing, representation), R2 planner and index, R3 sim, R4 MCP, R5 render. Each step ends with `npm test` green and a browser gate after R5.

### R0 Facts that shape the design

- The generator clips ways at the bounding box and keeps the last inside node, so a street that leaves the map ends in a degree-1 junction at 0 to 25 m from the edge (`clip.ts`, probe below).
- Maze consumers read `maze.corridors` for drawing (`scene-data.ts` `buildStreets`, `city/*`, 2D `static-layer.ts`) and `index.incident` for movement and planning (`planner/*`, `game/sim/woody.ts`). A link that exists only in `index.incident` changes movement and planning and leaves all drawing untouched.
- Positions are `junction` or `corridor` (distance strictly inside). A portal is never a Position; the sim teleports from junction to junction.
- Catch tests reject on straight-line distance first (`catch.ts`, radius 3.0 m), so a portal cannot cause a catch between actors on opposite sides of the map.
- The MCP server builds its maze and index from the same preset and generator as the game (`mcp-server/presets.ts`, `PRESET_SEED = 0`), so putting portals into the index reaches the server and the offline planner at once.

**Gaslamp probe** (bounding box half extents 299.4 m by 300.2 m, 38 junctions, 60 corridors today):

| Case | Degree-1 junctions near the edge |
|---|---|
| Default rules (40 m removal) | West: 5 (0.2 to 10.5 m from the edge). North: 2 (9.1 and 19.5 m). East and south: none. No opposite pair. |
| Removal switched off (49 junctions) | adds East: ids `10717988842` (2.6 m from the edge, stub 8.9 m long) and `5757928693` (11.7 m, stub 30.0 m); four south stubs 31.6 to 35.5 m from the edge (interior, 10 to 13 m long); two interior north ones |

So the 40 m rule removes the only east-edge stubs, and without a change Gaslamp has no portal at all.

### R1 Detection and the dead-end rule (Requirements 27.1, 28.1, 29.3)

**Boundary candidate.** After simplification, a junction of degree 1 whose distance to the nearest bounding-box edge is at most `BOUNDARY_TOLERANCE_M = 25` m. Edge distances use the half extents `(halfW, halfH) = makeProjection(bbox).project(bbox.north, bbox.east)`: `min(halfW - |x|, halfH - |y|)`; the nearest side is north, east, south or west, with ties in that order. 25 m is a proposal: it covers the 10.5 m west stub and excludes the interior south stubs (31.6 m and more) on Gaslamp, and the clip leaves the last inside node, which is usually within one node spacing of the edge.

**Dead-end rule change (the exact maze-core change).** `removeDeadEnds(graph, thresholdMetres, keepStart?)` gains an optional predicate on the starting degree-1 junction. A walk whose start satisfies `keepStart` is never removed, whatever its length. `generate.ts` passes `isBoundary(junction)` built from the half extents above. With no predicate the function is the old one. Consequences, stated so the task checks them:

- A boundary stub under 40 m survives (Gaslamp east: the 8.9 m and 30.0 m stubs). A stub shorter than the merge distance (8 m) still disappears through `mergeJunctions`, as before.
- The walk is kept whole, including degree-2 chain junctions, because the whole walk is skipped.
- A kept stub is a corridor like any other: it needs length at least 0.001 m (it has), is walkable, and gets treats only when longer than 12 m.
- Puppy_Start and Den are chosen on the graph with the kept stubs, so they can change on any map; the den (greatest path distance from the start) often is a stub end. Pairing excludes both junctions (R1 pairing below).

**Maze-core rules that change, and those that do not (Requirement 29.4):**

| Rule | Status |
|---|---|
| Dead-end removal (maze-core 6.1, 6.2) | **Changes**: boundary stubs are kept. Reason: the 40 m rule removes the only candidates on several maps. |
| Treat placement (maze-core 8.x) | **Changes**: no treats on a shadowed corridor (P2). Reason: one bone row per street. |
| `GENERATOR_VERSION` | **Changes** `1.0.0` to `1.1.0`. Parsing does not check it. |
| Maze type, parser, serialiser | **Change**: optional `portals`. |
| Way selection, clipping, projection, graph build (incl. `oneway` ignored), merge, dissolve, components, corridor ids, Puppy_Start and Den choice, power-up placement, neighbourhood id, seed handling | **No rule changed** |

Existing tests that assert the old dead-end result on the Gaslamp preset or "a treat on every corridor longer than the spacing" are edited on purpose and listed in the task report; the unit tests of `removeDeadEnds` without a predicate and of `treatDistances` stay as they are.

### R1 Pairing (Requirements 28.1 to 28.3)

New pure module `maze/portals.ts`, called after `chooseStartAndDen`:

```typescript
export const PORTAL_MAX_OFFSET = 0.25;      // largest difference in position along the edge, as a share of the edge length
export const PORTAL_MIN_SEPARATION_M = 60;  // pair ends at least this far apart, so a wrap is always detectable as a jump (above SNAP_JUMP_M = 20 m, 3 times)
export function findPortals(graph: Graph, bbox: Bbox, exclude: ReadonlySet<number>): Portal[];
```

1. Candidates: boundary degree-1 junctions (above) not in `exclude` (`puppyStart`, `den`). Each has a side and a position along the edge `u` in `[0, 1]`: for north and south `(x + halfW) / (2 * halfW)`, for east and west `(y + halfH) / (2 * halfH)`, clamped.
2. Axes: west with east, south with north.
3. For each axis, every pair `(a, b)` with `|u(a) - u(b)| <= 0.25` and straight distance at least 60 m has the cost `round(|u(a) - u(b)| * 1e6)`.
4. All pairs of all axes sorted by `(cost, lower junction id, higher junction id)`; accept greedily when neither junction is used. No pair accepted gives an empty list.
5. A `Portal` is `{ from, to, fromSide, toSide }` with `from < to` (junction ids); links are sorted by `from`.

The sort key is total, so the result does not depend on iteration order. Tolerance 0.25 and the 25 m boundary band are proposals recorded in `docs/` for Forest; they are constants, not behaviour that tests hide.

**Gaslamp, expected (estimate from the probe with removal off; the task records the real result):** one pair, east `10717988842` (u 0.856) with west `10040852408` (u 0.657), difference 0.198. The east stub `5757928693` (u 0.906) has its best partner at 0.249 but that west junction is taken; the other west stubs differ by 0.44 or more. North has two candidates and south none, so no pair there. One wrap on Gaslamp is expected; this is the honest size of the feature on that map, and it is reported to Forest (open point 2).

### R1 Representation (Requirement 29.1, 29.2)

```typescript
// maze/types.ts
export type PortalSide = "north" | "east" | "south" | "west";
export type Portal = { from: number; to: number; fromSide: PortalSide; toSide: PortalSide };
export type Maze = { /* existing fields */ portals?: Portal[] };   // absent means no portals
```

- **Serialiser:** `portals` is written after `den` only when the list is non-empty, sorted by `from`, with key order `from, to, fromSide, toSide`. A maze without portals serialises to exactly the old bytes (a golden test pins this on the Gaslamp maze built with the portal rules off).
- **Parser:** the field is optional. Present values must be an array of objects with integer `from < to`, side strings from the four values, opposite sides (`west/east` or `north/south`), both junctions existing, and no junction in two links. An empty array parses to "absent" so the normal form is unique. Errors are `ParseError` with a field path such as `portals[0].toSide`.
- **Round trip:** `serializeMaze(parseMaze(serializeMaze(m))) === serializeMaze(m)` for mazes with and without portals.
- **Version and presets:** `maze/presets/*.json` are OSM extracts (input data) and do not change. Mazes are built at run time from them (game stage seed 0, MCP `PRESET_SEED = 0`), so no cached maze file needs regenerating. The built Gaslamp maze does change (kept stubs, a possible new Den and power-up set, fewer bones). The neighbourhood id comes from the name and bounding box, so it is unchanged and saved high scores stay attached to a changed layout (open point 3).

### R2 Graph semantics and consumers (Requirements 27.4 to 27.6)

**The link.** A portal is a virtual corridor with id `portal:<from>-<to>` (`PORTAL_ID_PREFIX = "portal:"` in `planner/types.ts`; real corridor ids never contain a colon), length `PORTAL_LENGTH_MM = 1000` (1 m). Why 1 m: the length must be positive, because `plan-route.ts` follows edges with `inc.lengthMm + dist(other) === dist(here)` and a zero edge can loop between the two ends; it is an integer number of millimetres like every other edge; and it is small because the sim takes no time for the wrap (the planner then sees the portal as almost free, which matches what happens). A larger length would make the planner prefer a long walk over a free teleport.

**Index (`planner/maze-index.ts`).** `buildMazeIndex` adds, for each link, one `Incidence` at each end into `index.incident` (end `start` at `from`, end `end` at `to`, `other` the partner, `lengthMm` 1000, `heading` the outward unit vector of that side: north (0,1), east (1,0), south (0,-1), west (-1,0) in the Local_Plane) and records the link in a new `index.portals: ReadonlyMap<string, PortalLink>`. Lists are re-sorted by `(corridorId, end)`; portal ids sort after digit-led corridor ids. `index.corridors`, `treatsByCorridor`, `powerUpAt`, `positionToXY` and `canonical` are untouched. A maze without `portals` yields the same index as today.

| Consumer | Change | Behaviour with a portal |
|---|---|---|
| `distances.ts` (Dijkstra) | none | uses `index.incident`, so a portal is an edge of 1000 mm |
| `plan-route.ts` | none | `walk()` emits a `Traversal` with the portal id, `fromDistance`/`toDistance` 0 and 1 (or 1 and 0), `fromJunction` and `toJunction` set |
| `plan-flee.ts` | none | the portal incidence is a normal option; a fleeing monster may wrap. `isArrival` works because the portal step ends at distance 0 or 1 like any corridor step |
| `personality-wolfy.ts`, `personality-franky.ts`, `path-length.ts` | none | `pathLength` includes portals: Wolfy's trail reach and Franky's charge range see the shortcut |
| `personality-drac.ts`, `woody-ahead.ts` | none | look-ahead follows Woody's current corridor only, so Drac targets the portal junction when Woody heads for it and re-anchors after the wrap; Drac does not predict a wrap |
| `personality-mummie.ts` | none | candidates are `inc.other` of Woody's next junction, so the partner of a portal junction becomes a candidate and Mummie can wait at the exit |
| `catch.ts` | none | straight-line reject first, so no catch across the map |
| `game/sim/woody.ts` | **changed** | see below |
| `game/sim/monsters.ts` | **changed** | `moveSteps`: a step whose id starts with `portal:` is consumed whole at no cost: position becomes `junction(toJunction)`, the step is dropped from the plan, `last` is set to it. Never a corridor Position. |
| `game/sim/apply-plans.ts` | **changed** | a beat plan is accepted only when every step's id is a known corridor or portal; otherwise the monster plans locally. This protects a client whose maze differs from the server's (different `generatorVersion`) |
| `mcp-server/tools.ts` | **changed (additive)** | `describe_maze` adds `portals` (count), `portalLinks` (`[{from, to}]`) and `generatorVersion`. `plan_move` inputs and outputs keep their schema; returned steps and `last` may carry a portal id in the existing `corridorId` string. `list_monsters` is unchanged. Old inputs stay valid and old output fields keep name and meaning (Requirement 29.5). |
| Treat and power-up rules | none | reachability is decided on the generator's graph, which has no portals, and also holds when portal edges are added (adding edges cannot cut a path) |

**Woody (`woody.ts`).** In the junction branch, when `chooseOutgoing` returns a portal incidence, Woody is set to `junction(inc.other)` with `arrivedBy = { corridorId: portalId, end }` (the end at the partner), `heading` = the inward unit vector of the partner's side, and the loop continues in the same pass with no budget spent. At the partner, `chooseOutgoing` excludes the arrival incidence unless a press qualifies, so Woody leaves along the street (Requirement 27.2). A press outward qualifies the portal incidence and sends him back, the same as a U-turn at any junction; the buffer is cleared when used, so no bounce loop is possible, and `MAX_PASSES` stays the hard stop. At a former dead end with no press, the portal is the only non-arrival option, so Woody wraps without input. Treat sweeping and the power-up take at the junction are unchanged.

**Beat.** Plans are still data. A plan that crosses a portal is accepted by `fitsMonster` (first step unchanged). No timer, `release.ts` or `step.ts` change.

### R3 Gameplay balance

Stated effects (the task measures the first one on a scripted Gaslamp run and reports it; nothing is tuned silently):

1. **Shorter chases through a wrap.** A wrapped pair of junctions is 1 m apart for the planner, so the shortest path between two points can drop by up to the map width minus the two walks to the portals (Gaslamp, about 600 m). Wolfy, Drac and Mummie take it when it is shorter; Franky's charge test and Wolfy's trail reach see it. The task reports mean and 10th-percentile Woody-to-nearest-monster path length with and without portals over the same scripted run; if the mean drops by more than 25% it reports to Forest and does not tune.
2. **Woody can escape and be followed.** After a wrap Woody is far from the monsters' straight-line neighbourhood, but their next beat (about 1 s) routes through the portal if it is the shortest path.
3. **Frightened monsters** flee through portals when the partner is farther from Woody.
4. **Release timing is unchanged.** The Release_Clock and Den_Wait are tick counts; the Den and Puppy_Start are never portal junctions. A released monster's first plan can use a portal if the den is near one; the task reports the den's path distance to the nearest portal junction.
5. **Camping.** A monster standing at a portal exit makes the wrap dangerous. Catches use path length with the straight-line reject, so only an actor within 3 m of the exit can catch. This is accepted as intended risk and watched in the playtest.
6. **Treat count and scores** change only through P2 (fewer bones) and the kept stubs, not through portals.

### R4 Render (Requirement 30)

- **Markers.** `DetailClass` gains `PORTAL`. `street-detail.ts` replaces the square end cap at a portal end with a pad: three nested chevrons pointing outward, 6 quads, flat on the street (`PORTAL_Y` just above the dash level), width the carriageway (21.2 m). Albedo violet-white `#c9b6ff` (`PORTAL` in `city/palette.ts`, baked like the other detail classes, not bloomed). `frame-check/classes.ts` and `id-render.ts` gain the class `portal` so F4 counts are not disturbed. Idle glow: one `groundDiscs` instance per portal end (24-segment disc, radius 10 m) at a steady alpha of 0.18.
- **Wrap effect.** `game/render3d/portal-fx.ts` (pure): `detectWraps(prevXY, curXY, sameEpoch)` returns exit and entry points when the render position moved more than `WRAP_JUMP_M = 20` m in one tick; `portalGlow(ageSec, reduceMotion)` is 1 at the event and falls linearly to the idle level over 0.35 s (constant idle level under Reduce_Motion); `wrapScaleIn(ageSec, reduceMotion)` goes from 0.6 to 1 over 0.15 s (always 1 under Reduce_Motion). The exit disc flashes, the entry disc flashes, the actor scales in at the entry. The camera is untouched.
- **No smoothing across a wrap.** `interpolatedXY` (`game/render/interpolate.ts`, used by both renderers) returns the current position when the straight distance between the previous and current tick positions exceeds 20 m, so no frame draws an actor flying across the map. The M design already snaps `stepMotion` and the gait distance on a jump above 20 m (`SNAP_JUMP_M`, `MAX_STEP_M`); pairing guarantees every wrap is at least 60 m, three times that limit. Discs, blobs and spotlights read the smoothed position, so they move with the actor.
- **Bones** never move, so nothing else can jump.
- **Budget.** No new draw call: the pads join the existing `streetDetail` buffer and the glows are extra `groundDiscs` instances (the instance order becomes lamps, portal ends, actors, spotlights; `GroundDiscs.base` adds the portal count). Triangles per link: pads 2 ends x 6 quads x 2 = 24, discs 2 x 24 = 48, so 72 per link and at most 8 links give 576. The P1 change adds about 55 dash quads on Gaslamp (about 110 triangles, estimate). See the budget table.

### R5 Tests (Requirements 27 to 30)

Mazes: the Gaslamp preset, plus two hand fixtures in `tests/support/portal-mazes.ts`: a grid with a west and an east stub (one pair) and a cross-shaped maze with both axes (two pairs and one unpaired candidate), plus fast-check synthetic mazes with generated portal links.

- `tests/maze/portals.test.ts` and `portals.prop.test.ts`: detection, pairing (Gaslamp expects one west-east pair; the fixtures expect their pairs and the unpaired case), determinism under shuffled junction and corridor order, exclusion of start and den, 60 m separation, no pair gives no `portals` key.
- `tests/maze/dead-ends.boundary.test.ts`: boundary stub of 39.999 m is kept with the predicate and removed without it; an interior stub of the same length is removed either way; a property that no predicate gives the old result.
- `tests/maze/serialize.portals.test.ts`, `parse-maze.portals.test.ts`: golden bytes of a portal-free maze, round trip with portals, missing field, empty list, each parse error.
- `tests/maze/reachability.test.ts` (extended): every treat and power-up reachable from `puppyStart` without portals and with portal edges added.
- `tests/planner/portal-index.test.ts`, `plan-route.portal.test.ts`, `plan-flee.portal.test.ts`: two incidences per link, symmetric, 1000 mm; `pathLength` with portals at most without; plan replay contiguous and ending at the target; length equals the Dijkstra distance; tie-breaks deterministic.
- `tests/game/sim/portal-walk.test.ts`: Woody reaches a portal junction and is at the partner in the same tick with no budget spent, never on a virtual corridor, leaves along the street; monster plan through a portal; `apply-plans` rejects an unknown id; catch across the map is false.
- `tests/mcp-server/describe-maze.portals.test.ts`: superset output; `plan_move` result equals the local `planMonster` result on the same snapshot near a portal.
- `tests/game/render/interpolate.wrap.test.ts`, `tests/game/render3d/portal-fx.test.ts`: interpolation, wrap detection, glow and scale-in ranges, Reduce_Motion constants.
- `tests/game/render3d/portal-markers.test.ts`: live-path `buildScene` on a maze with portals: pad quads of class `PORTAL` present, disc instance count equals lamps plus portal ends plus actors plus spotlights, no draw call added.
- Browser gate (Claude): wrap Woody on the Gaslamp pair in both directions at 1920x1080; check the flash at both ends, no streak, markers visible, Reduce_Motion static; FC1 to FC5 and F4.

## Open points for Forest (part 2)

1. **High-tier call count.** Group H adds one call (the castle), so High goes from 78 to 79, against Requirement 14.6 (at most 78). Part 1 raised this; it stays open. The cap of 80 holds. Options: keep 79 and amend 14.6, or find one more merge.
2. **Gaslamp gets one wrap.** With the proposed tolerances (25 m band, 0.25 offset) the expected result is one west-east pair. Larger tolerances give more pairs but pair streets that are far apart along the edge.
3. **Layout change and saved high scores.** Kept stubs, a possibly new Den and fewer bones change the Gaslamp stage; scores are keyed by the unchanged neighbourhood id. Options: leave as is, or add the generator version to the key.
4. **Portal colour.** Violet-white `#c9b6ff` is a proposal; Drac is also violet. A different hue would need a palette decision.
5. **Shadowed second carriageway.** Only the longer carriageway of a dual pair carries bones; the other is still walkable. Alternatives (merge the two corridors, or draw narrower streets) change maze-core and the street width and are not proposed here.

## Group H: castle (carried over, shortened)

All render-only. The sim treats a monster as being at `maze.den` in den form for the whole leap and return; `maze.den` is used directly as the Den_Entry. The Maze type, generator and serialiser are not touched.

- **`castle/castle-mesh.ts`:** `buildCastle(seed)` returns one merged mesh (keep, two flanking towers with conical caps, battlements) of at most 4,000 triangles, plus a bloom proxy sphere. Falls back to a 1-triangle mesh if the merge fails.
- **`castle/castle-placement.ts`:** `castlePlacement(maze, slabBox, seed)` returns `{ position, denEntryScene, leapHeight }`. The castle sits beyond the slab edge, 80 m outward from `maze.den`'s projection, at `y = max(90, 59 + 35)` m, with a jitter of at most 5 m from `hash32`. For a degenerate maze (no junctions, `den` missing) it returns a default sky position above the slab centre.
- **`castle/castle-state.ts`:** `stepCastleState` and `castleUniforms` for the `hidden`, `idle` (opacity 0.25) and `active` (opacity 1, glow ramps over 20 ticks) states; back to idle 120 ticks after the last leap.
- **`castle/leap-arc.ts`:** `leapPosition(start, end, peakY, t)` (parabolic, `peakY` clamped to at least the higher endpoint), `leapT(startTick, currentTick, duration)`, 60 ticks for a leap and 90 for a return. Under Reduce_Motion `leapT` returns 1.
- **`castle/intro-prompt.ts`:** original taglines per monster (Wolfy "The hunger never sleeps.", Drac "He comes for the warmth in your veins.", Mummie "She counts your steps.", Franky "Built from the best parts."), full display only on life 1 of stage 1.
- **`castle/castle-and-surroundings.ts`:** merges castle and surroundings into one draw call (+1 call over the post-merge baseline).

## Group S: lighting, tension, sound (carried over, shortened)

- **Lighting:** `POOL_SCALE` in `spotlight-model.ts` from 1.35 to 1.55. FC4 stays at most 2%.
- **`proximity-tension.ts`:** `proximityTension(pathDistM, maxDistM) = max(0, 1 - d / max)^2` (monotone non-increasing, in `[0, 1]`); `heartbeatAlpha(tick, tension, reduceMotion)` returns 0 under Reduce_Motion (static tint only). Read-only on sim state.
- **`game/audio/audio-engine.ts`, `synth.ts`:** all sounds are synthesised with the Web Audio API; no audio files. The context starts on the first user gesture; with no API the engine is a no-op. Mute and volume in settings.
- **`game/audio/announcer.ts`:** original lines ("Woody has fallen.", "Last life.", "The hunt is over.", "The maze is clear.", "He turned the tide."), low-pitch SpeechSynthesis with a crackle layer, HUD banner fallback, on/off toggle, never before the first gesture.

## Group W: world (carried over, shortened)

- **`city/surroundings.ts`:** `buildSurroundings(slabBox, seed, tier)` returns `null` at Low; dark low-detail blocks and roads about 60 m past the slab; at most 6,000 triangles at High and 3,000 at Medium; merged with the castle.
- **`world/moon-sphere.ts`:** a 480-triangle textured sphere (procedural `DataTexture`), halo and bloom proxy; replaces the flat disc.
- **`world/star-field.ts`:** 400 instanced billboard quads with varied sizes (5% larger and brighter), twinkle in the shader, fixed brightness under Reduce_Motion; replaces the `Points` draw.

## Module list

New or changed in part 1 (group M and budget):

| File | Status | Purpose |
|---|---|---|
| `game/render3d/smooth-motion.ts` | new, under 200 lines | `smoothFacing`, `smoothPosition`, `stepMotion` |
| `game/render3d/scene.ts` | changed | `motion[]` replaces `facing`; frame time; scaled stride input |
| `game/render3d/readability.ts` | changed | `ACTOR_SIZE_FACTOR`, scaled target px and max scale |
| `game/render3d/footprint-table.ts` | changed | scaled exports; factor pinned |
| `game/render3d/ground-discs.ts` | changed | lamp instances, `base` offset |
| `game/render3d/lamp-pools.ts` | changed | pool intensity written to `aPool`; texture and own mesh removed |
| `game/render3d/characters/anim-rig.ts` | changed | stride by factor, `gait` blend, Reduce_Motion stops phase |
| `game/render3d/characters/wolfy.ts` | changed | digitigrade legs; fur colour from `#e06900` toward `#d0400c` |
| `game/sim/state.ts`, `screens.ts`, `step.ts`, `config.ts` | changed | `deathBeat` screen, timer, config field |
| `tests/support/turn-sampler.ts` | new | Turn_Sample generator for M5 |

New or changed in part 2 (groups P and R):

| File | Status | Purpose |
|---|---|---|
| `game/render3d/city/street-paint.ts` | changed | clearance constants, `alignedDashRanges`, `crosswalkWindow` |
| `game/render3d/city/street-detail.ts`, `street-junctions.ts` (`PlanItem`) | changed | treat arcs per item; portal pad instead of end cap |
| `game/render3d/scene-data.ts` | changed | pass treats to `buildStreets` |
| `game/render3d/city/strip.ts`, `baked/bake-detail.ts`, `city/palette.ts` | changed | `DetailClass.PORTAL`, its albedo |
| `game/render3d/frame-check/classes.ts`, `id-render.ts` | changed | class `portal` |
| `game/render3d/portal-fx.ts` | new | `detectWraps`, `portalGlow`, `wrapScaleIn` |
| `game/render3d/ground-discs.ts` | changed | portal glow instances, `base` offset |
| `game/render/interpolate.ts` | changed | no interpolation across a wrap |
| `maze/shadow.ts` | new | `shadowedCorridors` (one bone row per street) |
| `maze/treats.ts` | changed | `placeTreats(..., skip?)` |
| `maze/dead-ends.ts` | changed | optional `keepStart` predicate |
| `maze/portals.ts` | new | boundary detection and pairing |
| `maze/generate.ts`, `options.ts`, `types.ts`, `parse-maze.ts`, `serialize.ts` | changed | wiring, version `1.1.0`, optional `portals` |
| `planner/types.ts`, `planner/maze-index.ts` | changed | `PORTAL_ID_PREFIX`, portal incidences, `index.portals` |
| `game/sim/woody.ts`, `monsters.ts`, `apply-plans.ts` | changed | wrap, atomic portal step, unknown-id guard |
| `mcp-server/tools.ts` | changed | additive `describe_maze` fields |
| `tests/support/portal-mazes.ts` | new | fixtures for pairing and wraps |

Groups H, S and W files are the ones named in their sections above.

## Error handling

- Non-finite or negative `dt`: `smoothFacing` and `smoothPosition` return their input unchanged; `stepMotion` snaps.
- `stepMotion` with a missing actor (a monster slot with no state) is skipped, as `updateScene` does today.
- `tickDeathBeat` only runs when `screen === "deathBeat"`; other screens return the state unchanged.
- Audio and speech APIs absent: no-op, no console error (group S).
- Degenerate maze for the castle: default sky position (group H).

## Measured results

| Row | Value |
|---|---|
| FC1 / FC2 / FC4 at gate C (High) | 2.41 / 1.97 / 0.10% |
| FC5 at gate C (High): Woody, Wolfy, Drac, Mummie, Franky | 3.54, 3.28, 3.53, 6.43, 5.55 |
| Drac footprint history (m) | 4.78, 9.0, 10.5 |
| Drac front/back IoU | pending |
| Wolfy and Woody IoU (side, north/south) | all Woody pairs at most 0.35 side (Wolfy–Woody at most 0.35, see `wolfy.test.ts` log), at most 0.8 north/south; task 3.23 |
| Shape language, task 3.23 second pass (heights Wolfy 18, Drac 30, Mummie 25, Franky 20 m): worst pair per view, before then after | east Wolfy–Franky 0.648 then Mummie–Franky 0.5971; west Wolfy–Franky 0.651 then Mummie–Franky 0.5978; north Wolfy–Franky 0.783 then 0.7128; south Woody–Mummie 0.6253 after |
| Shape language, monster side pairs after (east / west) | Wolfy–Drac 0.3957 / 0.3957; Wolfy–Mummie 0.4829 / 0.4884; Wolfy–Franky 0.5642 / 0.5674; Drac–Mummie 0.5168 / 0.5144; Drac–Franky 0.4454 / 0.4417; Mummie–Franky 0.5971 / 0.5978. Target 0.50 missed by four pairs; ceiling `MONSTER_SIDE_CEILING` 0.60 (was 0.66) |
| Active triangles per actor after task 3.23 second pass | Woody 3,200; Wolfy 3,968; Drac 2,560; Mummie 3,360; Franky 3,928 (cap 4,000) |
| Tier cost after task 3.23 second pass (`scene-budget.test.ts`) | High 78 calls / 189,396 triangles; Medium 63 / 161,064 |
| Actor screen height at the map centre, 1536x864 and 1920x1080, before then after task 3.23 second pass (px) | before: every actor 44.8 / 44.8. After: Woody 44.8 / 44.8, Wolfy 33.2 / 33.3, Drac 56.7 / 56.6, Mummie 46.8 / 46.7, Franky 37.0 / 37.1 (proportional to height over the 24 m reference, within 3% for perspective; none under 32 px) |
| Footprint and height changes, task 3.23 second pass (old then new) | heights Wolfy 22 then 18, Drac 24 then 30, Mummie 20 then 25, Franky 24 then 20; footprint Mummie active 7.9 then 8.4; Wolfy frightened height 16.5 then 13.5; all other footprints unchanged. Wolfy was first set to 17.5 m but measured 31.86 px at 1536x864, under the 32 px floor |
| Geometry hashes, old then new | wolfy f01b670e then 272c0e0d; mummie 6bb4ae82 then 1990036b; franky f965f67f then 9aaab9af; Woody unchanged |
| Wolfy fur colour and hue after the correction | fur `#e54f00` (hue 20.7 deg, HSL L 0.449), furDark `#a63800`; 8.2 deg redder than the reward orange `#ff9a3c` (28.9 deg); CPU asphalt contrast 4.62 active (floor 3.1) |
| Draw calls and triangles per tier before the merge | High 79 / 188,756; Medium 64 / 160,616; Low 36 / 92,456 |
| Draw calls and triangles per tier after the merge (gate M, task 3.8, `scene-budget.test.ts`) | High 78 / 189,396; Medium 63 / 161,064; Low 35 / 92,808 (caps 80 / 250,000 hold at every tier) |
| Bundle size at gate M (`npm run check:bundle`) | total 267.4 KB gzip: entry `index-BRWAxmod.js` 55.5 KB, chunk `render3d-Cp6McgRa.js` 211.9 KB (`vite build` reports 56.58 and 218.70 kB gzip, in 1000-byte units) |
| Actor screen height before and after M0 (px, per viewport) | Screen height at map centre: gate C 32.0 px for every actor at 1536x864 and 1920x1080; after M0 (task 3.11) 44.8 px for every actor; after task 3.23 (reference-height scaling) at 1536x864 Woody 44.8, Wolfy 33.2, Drac 56.7, Mummie 46.8, Franky 37.0 px (1920x1080 within 0.1 px of these) |
| Chosen `ACTOR_SIZE_FACTOR` | 1.4 (tasks.md 3.23: "the 3.11 result: `ACTOR_SIZE_FACTOR` 1.4") |
| Wolfy triangles before and after the new legs | Active triangles about 3,712 before the digitigrade legs, 3,968 after (cap 4,000) |
| Largest per-frame yaw step and path-direction change (M5) | yaw step 13.94 deg (bound 15 deg), also the live Gaslamp worst yaw; max per-frame path-direction change per actor, turn sampler (task 3.20, left/right/T, frames above 20% of sim speed; bound 25 deg): Woody 23.27, Wolfy 22.01, Drac 22.01, Mummie 22.67, Franky 22.75 deg; live Gaslamp run (task 3.22, no bound asserted): Woody 23.20, Wolfy 34.16, Drac 23.06, Mummie 23.13, Franky 23.06 deg; settle after a 90 deg turn 123 ms (bound 150 ms), U-turn 239 to 256 ms (bound 260 ms); max render lag 2.0 m (`MAX_LAG_M`); corner radius about 2.9 m |
| Catch to control ticks before and after the death beat | 180 catch to control, unchanged; the last life adds 60 ticks (1.0 s death beat) before game over |
| Pickup scale (treat) at 1536x864 and 1920x1080 | 1.0 and 1.0 (probe, clamp floor) |
| Dash length not within 2.3 m of a bone, Gaslamp, today | 0.64 |
| Lane clean px today, 1536x864 / 1920x1080 (need 128 / 200) | 1,176 / 3,731 (CPU estimate) |
| Lane clean px, clipping at clearance 4.0 m (floor for the aligned layout) | 256 / 921 (probe); aligned layout pending |
| Lane clean px after P1 (aligned dashes), both viewports | 458 at 1536x864 (need 128, 2x rule 256) and 1,584 at 1920x1080 (need 200, rule 400); was 1,176 and 3,734 (CPU estimate, `f4-cpu-checks.test.ts` H2). Crosswalk clean px 167 at 1536x864 (was 158) and 877 at 1920x1080 (was 824). 4 dashes dropped. Browser F4 pending browser check |
| Crosswalks slid and dropped on Gaslamp | 81 slid, 0 dropped (4 dashes dropped). Nearest lane paint to a bone 3.84 m, nearest crosswalk 3.02 m (rule 3.0 m). Power-up: scale 3.071 at 1536x864 and 2.388 at 1920x1080, nearest paint 11.28 m (lane) and 10.03 m (crosswalk), need 8.07 m and 6.43 m. Bone/marking contrast 2.7018 (rule 2.5); bone over street core 18.18. H1 crosswalk-under-pools share 0.478 (lane 0.021), rule restated to >= 0.45 |
| Bone screen offset from hover (px) | 2.32 px at 1536x864 and 2.36 px at 1920x1080 |
| Bone count before and after the shadow rule (Gaslamp, 475 before) | 475 before, 469 after. One shadowed corridor `49112938-10040862975-10281361617` (77.554 m) dropped; `1041765553-10040862974-10281361616` (77.761 m) kept; centrelines 10.7 to 11.1 m apart; `SHADOW_MAX_GAP_M` 22 (strict, = `STREET_WIDTH`). P2 cause: two parallel corridors drawn in one street ribbon, so two bone rows |
| Gaslamp boundary dead ends, default rules | west 5, north 2, east 0, south 0 (probe) |
| Gaslamp boundary stubs kept after R1 and portals found (task 8.20, from group R records and `docs/portals-notes.md`) | Gaslamp 38 to 41 junctions, 60 to 63 corridors, 469 to 471 treats. Boundary stubs kept: `5757928693` (east, 30.0 m) and `10717988842` (east, 8.9 m). One portal: `10040852408` (west) to `10717988842` (east), cost 198,398, about 608 m apart in a straight line, 711.7 m by street |
| Gaslamp Puppy_Start, Den and power-ups before and after R1 | Puppy_Start `49426597` and Den `10251078306` unchanged. Power-ups before `49295383`, `3843174826`, `5757928693`, `10040852408`; after `49112939`, `49295383`, `3843174826`, `5757928693` (power-ups are placed after portals; Forest's decision, 2026-11-18) |
| Mean and 10th-percentile Woody to nearest monster path length, with and without portals (`portal-balance.test.ts`, Gaslamp seed 0, 120 s cap) | With portals: mean 204.01 m, 10th percentile 36.95 m. Without: 246.85 m and 97.64 m. Change: mean -17.4%, 10th percentile -62%. Playing ticks to first catch 1,369 with, 2,096 without |
| Den path distance to nearest portal junction | 497.56 m to the west end `10040852408`; 1,051.45 m to the east end `10717988842` by street (498.56 m via the wrap) |
| Portal triangles and `streetDetail` triangles before and after P and R | Portals add +40 triangles net on the Gaslamp main pass and no draw call |
| Scene build-time margin (`scene-build-time`) | 1,417 ms measured against the 1,500 ms ceiling (margin 83 ms); passed in the task 8.19 and 8.20 full runs |
| Suite timing record, group R | Task 8.19: 372 files, 2,603 tests, 109 s. Task 8.20: 372 files, 2,603 tests, 120 s (Duration 120.12 s) |
| Totals per tier after group S (task 4.6, `scene-budget.test.ts`, same figures as gate M) | High 78 calls / 189,396 triangles; Medium 63 / 161,064; Low 35 / 92,808 (caps 80 / 250,000 hold at every tier; High at most 78). `pass-cost.test.ts` model for the same scene: High 78 / 157,264; Medium 63 / 130,784; Low 35 / 84,891. Group S adds no draw call and no triangle |
| Totals per tier after group P (task 7.10, `scene-budget.test.ts`, 469 treats) | High 78 calls / 188,770 triangles; Medium 63 / 160,510; Low 35 / 92,326 (caps 80 / 250,000 hold; High at most 78). Change since group S: High -626, Medium -554, Low -482 triangles, calls unchanged. `pass-cost.test.ts` model: High 78 / 156,638; Medium 63 / 130,230; Low 35 / 84,409. High pass split: main 34/108,768, shadow 4/37,810, gtao normal 12/28,472, bloom emitter 9/13,701 |
| Totals per tier after group R (task 8.20, `scene-budget.test.ts`, 471 treats, portal markers present) | High 78 calls / 189,814 triangles; Medium 63 / 161,329; Low 35 / 93,013 (caps 80 / 250,000 hold; High at most 78). `pass-cost.test.ts` model: High 78 / 157,187 (main 34/91,265, shadow 4/27,341, gtao normal 12/26,802, bloom emitter 9/11,760); Medium 63 / 130,597; Low 35 / 85,065. Change since group P in `scene-budget.test.ts`: High +1,044, Medium +819, Low +687 triangles, calls unchanged |
| Totals per tier after groups H, W | pending |
| Bundle size after group S (`npm run build` then `npm run check:bundle`) | total 271.3 KB gzip: entry `index-DSZbosFa.js` 59.1 KB, chunk `render3d-D5dwyugf.js` 212.2 KB. Change since gate M (267.4 / 55.5 / 211.9): total +3.9 KB, entry +3.6 KB, render3d +0.3 KB (`vite build` reports 60.30 and 219.03 kB gzip, in 1000-byte units) |
| Bundle size after group P (`npm run build` then `npm run check:bundle`) | total 272.9 KB gzip: entry `index-8Tehb7en.js` 59.6 KB, chunk `render3d-DWxQq-7m.js` 213.2 KB. Change since gate S (271.3 / 59.1 / 212.2): total +1.6 KB, entry +0.5 KB, render3d +1.0 KB (`vite build` reports 60.88 and 220.11 kB gzip, in 1000-byte units) |
| Bundle size after group R (task 8.20, `npm run build` then `npm run check:bundle`) | total 275.2 KB gzip: entry `index-CfEVPqQc.js` 61.1 KB, chunk `render3d-CkYZOu4Y.js` 214.1 KB. Change since gate P (272.9 / 59.6 / 213.2): total +2.3 KB, entry +1.5 KB, render3d +0.9 KB (`vite build` reports 62.46 and 220.97 kB gzip, in 1000-byte units) |
| Bundle size after groups H, W | pending |
| Group R: F4 CPU estimate (`f4-cpu-checks.test.ts` H2, need 128 / 200 px) | 1536x864: lane clean 458 px, crosswalk clean 167 px. 1920x1080: lane clean 1,582 px, crosswalk clean 878 px (browser F4 pending browser check) |
| Group R: FC4 CPU bloom-share estimate (walls, limit 0.02) | 0.0120 at 1536x864; 0.0129 at 1920x1080 (browser FC4 pending browser check) |
| Group R frame checks FC1 to FC5 and F4 at every tier | pending browser check |
| `_to_delete/` files added by group R (after the gate P commit at 01:12 on 2026-11-18) | `vitest.probe-r1.config.ts`, `probe-r1.ts`, `full-run.json`, `perf-before.json`, `probe-perf-cache.test.ts`, `vitest.probe-perf.config.ts`, `perf-grey.json`, `perf-after1.json`, `slowest.mjs`, `perf-three.json`, `perf-after2.json`, `probe-perf-maze.test.ts`, `perf-after3.json`, `suite-before.json`, `suite-after1.json`, `suite-after2.json`, `golden-8-5.ts`, `portal-stats/`, `portal-scratch.ts`, `vitest.scratch.config.ts`, `portal-sweep.test.ts`, `vitest.balance.config.ts`, `balance-probe.test.ts` |
| Group P: FC4 CPU bloom-share estimate (`f4-cpu-checks.test.ts` walls, limit 0.02) | 0.0120 at 1536x864; 0.0128 at 1920x1080 (browser FC4 pending browser check) |
| Group P frame checks FC1 to FC5 and F4 / ID-frame bone-paint adjacency at every tier | pending browser check |
| `_to_delete/` files added by group P | `vitest.probe.config.ts`, `probe-p2.ts`, `vitest.probe-p1.config.ts`, `probe-p1.ts` (all after the gate S commit at 23:46 on 2026-11-17). Earlier probes `probe-design.ts`, `probe-design2.ts`, `probe-pickup-scale.ts`, `probe-boundary.ts` (16:47 to 17:00 on 2026-11-17) date from design work before gate M |
| Group S: monster light pool gain and eye glow gain | pool gain 1.3, eye glow gain 1.35; `POOL_SCALE` stays 1.8 |
| Group S: FC4 CPU bloom-share estimate (`f4-cpu-checks.test.ts`, limit 0.02) | 0.0121 at 1536x864; 0.0130 at 1920x1080 (browser FC4 pending browser check) |
| Group S: tension distance cost | about 0.046 ms per call on Gaslamp, called once per sim tick |
| Group S: sting throttle | 72 ticks to 36 ticks |
| Group S: sound and announcer defaults | sound off by default; announcer on by default (banner shown when sound is off) |
| Group S: engine voice cap | 12 |
| Group S frame checks FC1 to FC5 at every tier | pending browser check |
| `_to_delete/` files added by group S | none (newest file is `commit-msg-spec-d-gate-m.txt`, 2026-11-17 22:36, before the gate M commit at 22:38) |

## Testing strategy

Each group ends with a green `npm test`. Property tests (fast-check, at least 100 runs) cover the pure functions below; example tests cover live-path `buildScene` assertions, the hash and footprint updates, and the sim transitions. Every animation and motion function has a Reduce_Motion case. Frame checks FC1 to FC5 are measured in the browser with `window.__frameCheck.run()` (`docs/frame-checks.md`); the final merge to `main` needs all of them to pass at every tier.

## Architecture

Three layers, as in the Overview: the pure simulation (`game/sim`), the shared planner and maze modules (`maze`, `planner`, used by the game, the offline fallback and the MCP server), and the render layer (`game/render3d`, `game/render`). Part 2 touches the maze and planner layers (portals, shadow rule, dead-end rule), the sim (wrap in `woody.ts` and `monsters.ts`), and the render layer (street paint, portal markers, interpolation). Data flows one way: preset, then `generateMaze`, then `Maze`, then `buildMazeIndex`, then sim and renderer.

## Components and Interfaces

The module tables (part 1 and part 2) list every file. The new public interfaces are `alignedDashRanges` and `crosswalkWindow` (`street-paint.ts`), `shadowedCorridors` (`maze/shadow.ts`), `findPortals` (`maze/portals.ts`), `removeDeadEnds(graph, threshold, keepStart?)`, `placeTreats(corridors, spacing, skip?)`, `detectWraps`, `portalGlow` and `wrapScaleIn` (`portal-fx.ts`), and the `PORTAL_ID_PREFIX` convention in `planner/types.ts`. The MCP tool schemas only gain optional output fields.

## Data Models

The Maze type gains the optional `portals: Portal[]` (see R1 Representation). The planner index gains `portals: ReadonlyMap<string, PortalLink>` and one `Incidence` per link end. `PlanItem` gains `treatArcs`. `DetailClass` gains `PORTAL`. No other data shape changes.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Numbers 1 to 14 are kept from the earlier draft; wording is updated where the requirements changed. Properties 15 to 21 are new for group M. Properties for groups P and R come in part 2.

### Property 1: Monster form bloom consistency

*For any* monster `CharSet`, the active form contains at least one part with `bloom: true`, and neither the frightened form nor the den form contains a part with `bloom: true`.

**Validates: Requirements 1.4, 1.5, 1.6**

### Property 2: Smooth facing bounds and convergence

*For any* `prev` and `target` in `[0, 2pi)` and any `dtSec` in `(0, 0.05]`, `smoothFacing(prev, target, dtSec, false)` returns a value in `[0, 2pi)`; its angular distance to `target` is no larger than that of `prev` (and strictly smaller unless already equal); and `smoothFacing(prev, target, dtSec, true)` equals `target` (modulo 2pi).

**Validates: Requirements 6.1, 6.2**

### Property 3: Smooth position snap and bounded lag

*For any* sim position `p`, render position `q` with `|p - q| <= MAX_LAG_M`, and `dtSec` in `(0, 0.05]`, `smoothPosition(q, p, dtSec, false)` is no farther from `p` than `q` is and stays within `MAX_LAG_M` of `p`; and `smoothPosition(q, p, dtSec, true)` equals `p`.

**Validates: Requirements 6.3, 6.5**

### Property 4: Death beat state machine

*For any* `GameState` with `screen === "deathBeat"` and `timers.deathBeat > 0`, `tickDeathBeat` returns the same state with `timers.deathBeat` reduced by 1. *For any* such state with `timers.deathBeat === 1` (it reaches 0) and `lives > 0`, the result has `screen === "countdown"` and `timers.countdown` equal to the full countdown minus the death beat ticks. With `lives === 0` the result has `screen === "gameOver"`.

**Validates: Requirements 7.1, 7.3, 7.4, 7.5**

### Property 5: Animation functions return empty deltas under Reduce_Motion

*For any* integer tick, slot, phase and speed, `idlePose`, `runPose`, `chaseLean` and `caughtPose` return `{ boneDeltas: {} }` when `reduceMotion` is `true`.

**Validates: Requirements 4.4**

### Property 6: Proximity tension range and monotonicity

*For any* `pathDistM >= 0` and `maxDistM > 0`, `proximityTension` is in `[0, 1]`; and *for any* `d1 <= d2`, `proximityTension(d1, maxDistM) >= proximityTension(d2, maxDistM)`.

**Validates: Requirements 9.1, 9.2**

### Property 7: Heartbeat alpha bounds and Reduce_Motion

*For any* integer tick and `tension` in `[0, 1]`, `heartbeatAlpha(tick, tension, false)` is in `[0, 1]` and `heartbeatAlpha(tick, tension, true)` is 0.

**Validates: Requirements 9.2, 9.3**

### Property 8: Surroundings triangle budget

*For any* `SlabBox` with sides in `[100 m, 600 m]` and any seed, `buildSurroundings(slabBox, seed, "high")` has at most 8,000 triangles and `buildSurroundings(slabBox, seed, "low")` is `null`.

**Validates: Requirements 11.1, 11.2**

### Property 9: Moon sphere triangle bound

*For any* seed, `buildMoonSphere(seed).sphere` has at most 600 triangles.

**Validates: Requirements 12.1, 12.3**

### Property 10: Star field determinism

*For any* seed, two calls to `buildStarField(seed)` produce identical instance matrices, colours and scales.

**Validates: Requirements 13.1, 13.4**

### Property 11: Leap arc continuity and endpoints

*For any* `start`, `end`, `peakY >= max(start.y, end.y)` and increasing `t` samples in `[0, 1]` with steps of at most 0.05, consecutive `leapPosition` results are at most 2 m apart, `t = 0` gives `start` and `t = 1` gives `end`.

**Validates: Requirements 19.3, 19.5**

### Property 12: Castle placement is off-slab

*For any* valid `Maze`, `SlabBox` and seed, `castlePlacement(...).position` lies outside the slab box.

**Validates: Requirements 18.2, 18.3**

### Property 13: Wolfy and Woody distinction

The active-form Mask_IoU of Wolfy and Woody is at most 0.35 on the east and west views and at most 0.8 on the north and south views; Wolfy fur HSL lightness is at most 0.45 and hue is in 5 to 30 degrees; Woody body lightness is at least 0.60.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 14: Drac front/back silhouette

The front/back Mask_IoU of Drac's active form at Gameplay_Zoom is at most 0.90, and no Drac part name starts with `widow` or `hairline`.

**Validates: Requirements 1.10, 1.11, 1.12**

### Property 15: Yaw rate cap

*For any* `prev`, `target` and `dtSec` in `(0, 1/60 + 0.0012]`, the angular change made by `smoothFacing` is at most 15 degrees. *For any* fixed `target` and a fixed 60 fps step, repeated calls from any `prev` at 90 degrees from `target` reach within 5 degrees of it in at most 9 frames (150 ms).

**Validates: Requirements 6.1, 23.3, 23.5**

### Property 16: Motion state never smooths across a jump

*For any* `ActorMotion` and input, if `resetEpoch` differs, or the sim position moved more than `SNAP_JUMP_M`, or the frame gap exceeds `SNAP_DT_S`, or the state is not `ready`, `stepMotion` returns exactly the target position and yaw; and *for any* input with `tSec - lastT <= 0` it returns the state unchanged.

**Validates: Requirements 6.2, 6.4, 6.5**

### Property 17: Gait phase follows distance, not frame rate

*For any* polyline path, stride factor and two frame rates (for example 30 and 60 fps) that both sample every vertex, the gait phase after travelling the path is the same within 1e-6 cycles and equals the path length divided by `STRIDE_M * factor`. Steps longer than `MAX_STEP_M` add nothing.

**Validates: Requirements 22.1, 22.6**

### Property 18: Gait continuity through turns

*For any* turn sampled by the Turn_Sample generator, the gait phase is non-decreasing, never resets, and its per-frame increase is at most the largest per-frame render step divided by the stride.

**Validates: Requirements 22.2, 22.3**

### Property 19: Gait blend bounds and Reduce_Motion

*For any* sequence of moving and stopped inputs and frame times, the `gait` blend stays in `[0, 1]` and changes by at most `1 - exp(-dt / GAIT_TAU_S)` of the remaining gap per frame; with Reduce_Motion on the phase does not advance and the blend is 0.

**Validates: Requirements 22.2, 22.5**

### Property 20: Turn smoothness across actors and junctions

*For any* actor (Woody, Wolfy, Drac, Mummie, Franky), junction type (left, right, U-turn, T) and speed in the actor's configured range, 60 fps Turn_Samples have a per-frame yaw step of at most 15 degrees and a per-frame change of render-path direction of at most 25 degrees; after a 90 degree heading change the yaw is within 5 degrees of the target within 150 ms (U-turn: 260 ms); under Reduce_Motion the first frame already matches the target.

**Validates: Requirements 23.2, 23.3, 23.4, 23.5, 23.6**

### Property 21: Scaled actors stay inside the corridor

*For any* actor and form at the Gaslamp fit and the test viewports, `scale * footprint` with `ACTOR_SIZE_FACTOR` is at most `ACTOR_FOOTPRINT_CAP_M` (28 m), the factor is the same for all actors, and the screen height is at least 1.4 times the gate-C value.

**Validates: Requirements 31.1, 31.2, 31.6**

### Property 22: Dashes keep clear of bones

*For any* corridor length from 1 m to 250 m and any treat arcs produced by `treatDistances(length, 12)`, the ranges returned by `alignedDashRanges` are ascending, do not overlap, lie inside `[0, length]`, are each between `MIN_DASH_M` and `DASH_LENGTH_M` long, and keep at least `DASH_CLEARANCE_M` (4.0 m) between every dash midline and every treat arc. Built on the Gaslamp preset and on synthetic mazes, every `MARKING` quad is at least 3.0 m (quad edge to bone centre, in the plane) from every treat.

**Validates: Requirements 24.1, 24.2**

### Property 23: Crosswalks keep clear of bones

*For any* arm length from 12 m to 250 m and any treat arcs from `treatDistances`, `crosswalkWindow` returns either `null` or a start `s0` that is at least `CROSSWALK_FROM_M` (10 m) with `[s0, s0 + 2]` at least `CROSSWALK_CLEARANCE_M` (3.0 m) from every treat arc and below `CROSSWALK_FROM_M + 12 m`; it returns `null` only when no such window fits on the arm. Every `CROSSWALK` quad of the built Gaslamp and synthetic streets is at least 3.0 m from every treat.

**Validates: Requirements 24.1, 24.2**

### Property 24: Bones lie on the Pickup_Line

*For any* generated maze (Gaslamp included), the plane position of every treat, computed as the renderer does with `positionToXY`, is within 1 mm of its corridor's polyline, and the render hover changes only the vertical coordinate.

**Validates: Requirements 25.1, 25.3, 25.5**

### Property 25: Walking a street eats every bone on it

*For any* generated maze, any corridor with treats, any direction of travel, and any split of the corridor length into per-tick budgets, a Woody that starts at one end and advances the whole length through `advanceWoody` has every treat of that corridor marked eaten; and *for any* start offset, travel distance and reversal through `applyEvents`, every treat between the reversal point and the far end is eaten after the return trip.

**Validates: Requirements 25.2, 25.5**

### Property 26: One bone row per street

*For any* generated maze, no two corridors that share no junction and run within `SHADOW_MAX_GAP_M` (21 m) of each other over at least 60% of the shorter one both carry treats; `shadowedCorridors` gives the same set for any ordering of the corridors; and the corridor kept is the longer one (the smaller ID on a tie).

**Validates: Requirements 25.3, 25.5**

### Property 27: Portal detection and pairing are valid, deterministic and order independent

*For any* simplified graph and bounding box, every candidate is a degree-1 junction within 25 m of its nearest edge and not the Puppy_Start or the Den; every returned `Portal` joins two distinct candidates on opposite sides with a position difference of at most 0.25 and a straight distance of at least 60 m; no junction appears in two links; links are sorted by `from`; the result is identical for any ordering of junctions and corridors and for repeated calls; and a graph with no valid pair gives an empty list, which leaves the `portals` key absent.

**Validates: Requirements 27.1, 28.1, 28.2, 28.3**

### Property 28: Boundary stubs survive dead-end removal

*For any* graph and any `keepStart` predicate, every walk whose start junction satisfies the predicate is kept whole whatever its length, every other walk is treated exactly as before, and `removeDeadEnds(graph, threshold)` with no predicate returns the same graph as the old function.

**Validates: Requirements 29.3**

### Property 29: Portals round trip and old mazes still parse

*For any* generated maze with or without `portals`, `serializeMaze(parseMaze(serializeMaze(m)))` equals `serializeMaze(m)` byte for byte; a maze without portals serialises to the same bytes as before this spec; removing the `portals` field from the text of any maze with portals parses to the maze without portals; and any invalid link (unknown junction, `from >= to`, same-axis sides, repeated junction) gives a `ParseError` naming the field.

**Validates: Requirements 29.1, 29.2**

### Property 30: Portal links are edges for the planner

*For any* generated maze with portals and any two Positions, `pathLength` with the links is at most `pathLength` without them; the plan returned by `planRoute` is contiguous (each step starts where the previous ended), ends at the target, and its length equals the Dijkstra distance; the index holds exactly two symmetric 1000 mm incidences per link; a maze without portals gives an index equal to the old one; and `planFlee` may return a portal step only from a junction that has the portal incidence.

**Validates: Requirements 27.4, 27.5**

### Property 31: Crossing a portal is atomic and lands on a valid Position

*For any* generated maze with portals, any Woody that reaches a portal junction, and any per-tick budget, Woody is at the paired junction in the same tick, the budget is unchanged by the wrap, his Position is a junction or a corridor Position of `maze.corridors` (never a portal id), and his outgoing incidence is not the arrival one unless a qualifying press was buffered; *for any* monster plan containing a portal step, `moveSteps` consumes the step whole, puts the monster at the step's `toJunction`, drops the step from the plan, and sets `last` to it; and a beat plan with an unknown corridor or portal id is rejected by `applyBeatPlans`.

**Validates: Requirements 27.2, 27.3**

### Property 32: Reachability holds with and without portals

*For any* generated maze, every treat's corridor and every power-up junction is reachable from `puppyStart` over the corridor graph alone, and still reachable when portal edges are added.

**Validates: Requirements 28.5**

### Property 33: Wrap detection and effect functions

*For any* previous and current render position in the same reset epoch whose distance exceeds `WRAP_JUMP_M` (20 m), `detectWraps` returns the exit at the previous position and the entry at the current one; below the limit, or with a different epoch, it returns none; `portalGlow` stays in `[idle, 1]` and is the idle constant under Reduce_Motion; `wrapScaleIn` stays in `[0.6, 1]` and is 1 under Reduce_Motion.

**Validates: Requirements 30.1, 30.3**

### Property 34: No interpolation across a wrap

*For any* previous and current state of one reset epoch whose actor positions are more than 20 m apart, and any `alpha` in `[0, 1]`, `interpolatedXY` returns the current position; *for any* pair less than 20 m apart it returns the linear interpolation as before; and every `Portal_Pair` the generator returns has a straight distance of at least 60 m, so every wrap exceeds the jump limit.

**Validates: Requirements 30.1, 30.4**

### Property 35: MCP view matches the local planner and is backward compatible

*For any* snapshot on a preset with portals, `plan_move` returns the same plan as a local `planMonster` call on the index built from the same maze; and *for any* old-style `describe_maze` or `plan_move` input, the result contains every field it contained before this spec with the same meaning, plus only the added optional fields.

**Validates: Requirements 27.6, 29.5**
