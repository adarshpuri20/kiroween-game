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
| F | Painted faces on camera-facing head quads, bigger heads, Medium and Low actor contrast (Requirement 32) | Designed below (runs after R, before H) |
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

**Boundary candidate.** After simplification, a junction of degree 1 whose distance to the nearest bounding-box edge is at most `BOUNDARY_TOLERANCE_M = 25` m. Edge distances use the half extents `(halfW, halfH) = makeProjection(bbox).project(bbox.north, bbox.east)`: `min(halfW - |x|, halfH - |y|)`; the nearest side is north, east, south or west, with ties in that order. 25 m was a proposal and is approved by Forest 2026-11-19 11:37: it covers the 10.5 m west stub and excludes the interior south stubs (31.6 m and more) on Gaslamp, and the clip leaves the last inside node, which is usually within one node spacing of the edge.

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

The sort key is total, so the result does not depend on iteration order. Tolerance 0.25 and the 25 m boundary band were proposals recorded in `docs/` for Forest and are approved by Forest 2026-11-19 11:37 (the chase 10th-percentile drop with the portal is approved too); they are constants, not behaviour that tests hide.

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
2. **Gaslamp gets one wrap.** With the tolerances (approved by Forest 2026-11-19 11:37: 25 m band, 0.25 offset) the expected result is one west-east pair. Larger tolerances give more pairs but pair streets that are far apart along the edge.
3. **Layout change and saved high scores.** Kept stubs, a possibly new Den and fewer bones change the Gaslamp stage; scores are keyed by the unchanged neighbourhood id. Options: leave as is, or add the generator version to the key.
4. **Portal colour.** Violet-white `#c9b6ff` is a proposal; Drac is also violet. A different hue would need a palette decision.
5. **Shadowed second carriageway.** Only the longer carriageway of a dual pair carries bones; the other is still walkable. Alternatives (merge the two corridors, or draw narrower streets) change maze-core and the street width and are not proposed here.

### Open points for Forest (gate H, castle on screen)

Decisions 1 to 4 are orchestrator decisions 2026-11-24 under Forest's standing approval (gate H). Point 3 is decided; the others are still open:

1. Camera tilt in code is 35° from vertical; the product steering says about 50°. Kept at 35° for now.
2. The return flight is fast (the farthest return averages about 550 m/s over 1.5 s; measured peak about 1,470 m/s on B3). Left as is.
3. Castle card visibility on the start screen. Decided 2026-11-24: card stays off the start screen (shown only while the castle is visible, that is, not on the start screen and not during the countdown; Requirement 33 criterion 7).
4. The start screen shows no buildings before Play (pre-existing intro rise, unchanged).
5. Req 14.6 target "at most 78"; High is 79.

## Group F: faces (Requirement 32)

Order: F1 atlas tool and layout, F2 vector fallback and loader, F3 head quads and part-list changes, F4 tier boost and the FC5 model, F5 frame-check class, budget and silhouette tests, then the browser gate. Render-only: the Sim, Planner and MCP server are untouched.

### F0 Facts from the code

- **Source art** (`assets-src/faces/`, all 512 x 512): `wolfy_neo.png` 336 KB, `drac_neo.png` 278 KB, `mummie_neo.png` 298 KB (identical copies in `assets-src/faces/neo/`; raw 513 x 515 originals in `raw/`). There is no `franky_neo.png` or `woody_neo.png`; `flat/*.png` are another style and are not used. The Wolfy image (viewed) is a head with pointed ears, a dark outline and lime eyes. It looks cut out; the atlas tool checks the PNG alpha channel and fails if the four corners are opaque.
- **Rig** (`characters/rig.ts`): per Form, one toon body mesh (layers MAIN + AO), one glow mesh for `bloom` parts (MAIN + BLOOM), one outline hull (MAIN). Each monster's glow mesh is drawn in the main pass and again in the bloom pass (`budget-model.ts`: actors main 14 calls, bloom 4 calls).
- **Heads today** are part-list spheres (`head`, `snout`, eye and ear parts, face decals) inside the body mesh; they turn with the actor.
- **Tier behaviour** (`quality/pass-list.ts`): High renders `render, gtao, bloom, output`; Medium `render, bloom (0.5 scale), output`; Low renders directly with no composer, no bloom and no grade pass. Rim, lift and outline are constants shared by all tiers (`RIM_UNIFORMS` in `toon.ts`, `OUTLINE_COLOUR` in `outline.ts`).
- **Death look** (`death-look.ts`): High and Medium grey the whole frame in the grade pass (`uGrey`); Low has no grade pass, so its death look is a 75% grey wash in the vignette quad.
- **Frame check**: `id-render.ts` classes a mesh by its rig root or by `BY_NAME`; merged meshes with per-instance classes (`groundDiscs`, `actorSilhouettes`) have special cases.

### F1 Face atlas: packed at load time in the browser

**Decision (orchestrator, supersedes the earlier build-time draft): load time, no new dependency.** The browser imports the individual face PNGs that exist (Vite asset imports of `assets-src/faces/<actor>_neo.png`), draws them at a fixed cell layout onto one 2D canvas, and uploads that canvas as one texture. There is no `build:faces` script, no `pngjs`, and no committed atlas PNG or JSON.

**Reason:** the project rule requires a pinned version and a clean `npm ci` in Docker for any dependency change. Load-time packing needs no dependency, so `package.json` and the lock file stay unchanged.

Trade-offs accepted: up to three requests (one per existing source PNG, same origin) instead of one; canvas resampling can differ slightly by browser, so determinism is tested on the pure layout and on the adapter calls (cell, rectangle, order), not on pixel bytes; the packing runs after `buildScene` returns (the quads stay hidden behind a placeholder texture), so the 1,500 ms scene-build ceiling is not touched.

- **Layout** (`characters/faces/face-layout.ts`, pure): 512 x 512, a 4 x 4 grid of 128 px cells. `cell = 2 * actorIndex + variant`, actor order `ACTOR_CLASSES` (woody, wolfy, drac, mummie, franky), variant 0 normal and 1 frightened. Cells 10 to 15 are unused and transparent. `faceUv(actorIndex, variant)` returns the cell rectangle inset by 0.5 texel. Art is scaled to 116 px inside the cell, leaving a 6 px transparent margin for the Medium/Low edge glow (F4).
- **Packer** (`faces/face-atlas.ts`, edge code, plus pure `face-pack.ts`). `packAtlasOnCanvas(sources, adapter)` draws each loaded image scaled to 116 px into its cell through a small `CanvasAdapter` (`createCanvas(w, h)`, `drawImage(img, x, y, w, h)`, `fillVectorFace(cell, raster)`, `getImageData`). Tests pass a fake adapter and assert the calls; no DOM is needed in Node. Edge-colour bleed into transparent texels is done on the canvas data after drawing (4 px), in pure code on the RGBA array.
- **Sources.** Wolfy, Drac and Mummie come from `assets-src/faces/wolfy_neo.png`, `drac_neo.png`, `mummie_neo.png`, found with `import.meta.glob("/assets-src/faces/*_neo.png", { query: "?url", import: "default", eager: true })` in `faces/face-assets.ts` (eager glob of URLs; with no match the record is empty and no request is made). `<actor>_neo_frightened.png` is used for the frightened cell when it exists. Franky and Woody have no image yet and use the vector fallback until `franky_neo.png` and `woody_neo.png` arrive; no code change is needed then.
- **Frightened cells.** If no `_frightened` source exists, the cell is derived from the normal one on the canvas: luminance mapped onto the pale-cyan ramp of `palette.frightenedWolfy`, then two large dark round eyes (`EYE_DARK`) and a small round mouth drawn by the shared vector rasteriser over the painted eyes. The glowing lime eyes are gone and the face shape cue (round eyes, open mouth) does not depend on colour alone.
- **Per-cell stats.** After packing, `meanLum` (mean linear luminance of opaque texels) and `eyes` (centroids of lime pixels, up to two) are computed from the canvas RGBA in pure code and feed `faceGain` and the eye gain. `painted: false` marks vector cells.
- **Size.** There is no packed file. The shipped face art is the sum of the three source PNGs, about 912 KB (wolfy 336 KB, drac 278 KB, mummie 298 KB). The build may convert or resize them only with tools already in the project; if it cannot, they ship as they are and the task reports the bundle and asset size. No size cap test; the test records the measured total.
- **Loader.** `buildScene` creates a 1 x 1 transparent placeholder texture and keeps the quads hidden, so the build time does not change. `loadFaceAtlas(urls, loadImage, adapter)` loads the images, packs them, and swaps the texture image (sRGB, trilinear mipmaps, anisotropy 4). A missing URL, a failed load or a canvas that cannot be created uses the vector rasteriser for that cell (or the whole atlas), with no `console` call of its own (the browser's own network message for a failed request cannot be suppressed; the glob avoids any request when a file is absent). The image loader and canvas adapter are injected, so tests run without a GL context or DOM.
- **Vector fallback face** (`faces/vector-face.ts`, pure): `rasteriseVectorFace(actorIndex, variant)` returns a 128 x 128 RGBA8 raster of circles and ellipses with 1 px antialiasing, in each actor's signature colour (Woody: tan round face, floppy ears, dark eyes; Wolfy red-amber with pointed ears and lime eyes; Drac violet with a collar line; Mummie sand with bands; Franky blue with bolts). Frightened variants use pale cyan and round dark eyes. The packer and the whole-atlas fallback use the same function, so a missing cell looks the same either way.

### F2 Big heads (Requirement 32.1)

The head is the camera-facing quad, so it is no wider across the street than the actor's footprint: **quad diameter D = active footprint at model scale 1** (`footprint-table.ts`; Woody 7.67 from `woody.ts`). Frightened Forms use their own, smaller footprint. The painted art fills about 90% of the quad. The footprint cap `ACTOR_FOOTPRINT_CAP_M` (28 m) and `actorScaleFactor` therefore do not change.

**Target: head-to-body ratio R = D / torso width at least 1.15** (D at least 15% wider than the `body` part measured across the street). Torso width across the street is `size[2]` for Woody and Wolfy (authored facing +x) and `size[0]` for Drac, Mummie and Franky (authored facing +z, turned by `frontYaw`).

| Actor | Height (m) | D (m) | Torso across today (m) | R today | Change |
|---|---|---|---|---|---|
| Woody | 20 | 7.67 | 5.8 | 1.32 | none |
| Wolfy | 18 | 8.6 | 4.4 | 1.95 | none |
| Drac | 30 | 9.6 | 3.6 | 2.67 | none |
| Mummie | 25 | 8.4 | 4.8 | 1.75 | none |
| Franky | 20 | 9.5 | 9.4 | 1.01 | `body` roundedBox x 9.4 to 8.2 (R 1.16) |

D over height is 0.38, 0.48, 0.32, 0.34 and 0.48. Bodies keep the 3.23 heights and builds. Only Franky's torso narrows by 1.2 m, and the shoulder-width cue stays on his panel and arm parts. Both numbers (R at least 1.15, D = footprint) were Kiro's proposal and are approved by Forest 2026-11-19 11:37 (open point 2).

**Part-list changes.** In the active and frightened Forms of every actor, the `head`, `snout`, eye, ear and face-decal parts (and for Mummie `bandHead`) are removed from the rendered body, because the painted head replaces them. One part per Form is kept as `skull` with a new optional flag `silhouetteOnly: true` and the old head position and a sphere of diameter D: `build-geometry.ts` skips it for body, glow and hull, and `actor-silhouettes.ts` includes it, so the through-wall silhouette (`SILHOUETTE_MAX_TRIANGLES` 1,200 per actor) still shows a head. Den Forms are unchanged: no quad, the 3D den head stays, eyes closed (Requirement 1.6). Collars, bolts, bandage wraps and hunch geometry stay in the body. The skull part's `pos` is the quad anchor.

**Pinned values that change on purpose** (listed in the task report with old and new): `rig-hashes.test.ts` hashes for all five actors (part lists change), Franky's torso in the footprint check, actor triangle counts (they drop; `scene-budget.test.ts` bounds are lower bounds only for the cap), `silhouette.test.ts` and `shape-language.test.ts` (F5). `footprint-table.ts` values and `ACTOR_SIZE_FACTOR` do not change.

### F3 Head quads (Requirements 32.4, 32.6 to 32.9, 32.16)

**One mesh:** `actorFaces`, an `InstancedMesh` of five instances over one 4-vertex, 2-triangle quad, named for the live-path test, `frustumCulled = false`, `castShadow = false`, `layers.mask = MAIN` only (not AO, not BLOOM, not SHADOW_ONLY), `renderOrder = ACTOR_RENDER_ORDER`. It adds one draw call (main pass) and 10 triangles at every tier.

**Material** (`faces/face-material.ts`, `ShaderMaterial`, `fog: false`, `alphaToCoverage: true`, `transparent: false`, depth test and write on; the same includes as `outline.ts` for tone mapping and colour space, so Low tone-maps correctly):

| Name | Kind | Meaning |
|---|---|---|
| `aCell` | instance attribute vec4 | cell UV rect `(u0, v0, du, dv)`; a mirrored face uses negative `du` |
| `aActor`, `aRoll`, `aTint` | instance attributes | actor index 0 to 4, frightened wobble roll (radians), tint multiplier |
| `uAtlas`, `uGrey`, `uGain[5]` | uniforms | atlas, death-beat grey amount, per-cell gain from `meanLum` |
| `uEdge`, `uEdgeColour[5]` | uniforms | Medium/Low edge glow strength and the five signature colours |
| `uEyeGain` | uniform | linear multiplier on lime eye texels |

Vertex shader: billboard. Instance position is the world anchor; the corners are added along the camera right and up vectors, scaled by the instance scale (D times the actor scale), plus the roll. Fragment shader: sample atlas; `gain`; eye texels (lime test) times `uEyeGain` so they glow with no bloom pass; grey mix; edge glow (below).

**Per frame** (`faces/face-quads.ts`, `updateFaceQuads`, no allocation): for each actor, `inner.matrixWorld * skull.pos` gives the anchor (so bob and lean carry over), scale is D times `inner.scale`; the instance is hidden (zero scale) for the den Form and for an absent monster; the cell is `faceUv(actor, variant)` with `variant = form is frightened or frightenedFlash ? 1 : 0`; `aTint` is white, or `TINT_COLOURS[rig material]` for the frightened flash and bright states, so the face flashes with the body; `aRoll` is a small wobble (sin of render time, 6 degrees) for frightened monsters. **Heading cue:** `faceFlip(prev, yaw)` returns +1 or -1 from the sign of the screen-x component of the rendered yaw with a dead band of 0.3, so a face looks toward the direction of travel and does not flicker on north-south streets.

**Depth, occlusion, through-wall.** The quad sits in the head's own position with the normal depth test, so buildings hide it like any actor mesh and the see-through fade works unchanged. With the 3D head sphere gone from the rendered body, nothing in front of the quad hides it except body parts that are really closer to the camera. The merged through-wall silhouette (GreaterDepth, bias `SILHOUETTE_BIAS_M`) includes the `skull` sphere, so a hidden head is outlined; the painted face itself shows only when the actor is visible. AO: the quad is not in the AO layer, so GTAO does not draw it, and GTAO's result darkens it slightly from the skull depth below; accepted.

**Death beat (32.6).** `death-look.ts` gains `applyFaceGrey(faceUniforms, fx)` writing `fx.grey` to `uGrey`, called from the same `pushDeathLook`. The face shader greys with pure luminance (no 0.8 factor). At High and Medium the grade pass then applies its own `y * 0.8`, which on an already grey pixel gives the same value as on the rest of the frame, so faces match the screen. At Low (wash only) the face shader is what makes the face fully grey. Reduce_Motion keeps `fx.grey` as the static state, as today.

**Reduce_Motion (32.8).** No wobble (`aRoll` 0), no grey fade (static state), eye gain constant; the face is a static image. The heading flip is an instant state change, not an animation.

**Bloom and FC4 (32.9).** The quad is not on the BLOOM layer, so it never enters the bloom render and adds 0 emitter pixels; the eye glow is the shader gain. The monsters' eye-only glow meshes (Wolfy, Drac, Mummie) go away with the eye parts; Franky keeps his bolt-tip sparks. Requirement 1.4 is met by the painted eyes with the gain. Property 1 changes on purpose: an active form has a `bloom` part or a face cell with `eyes` in the manifest. Considered and rejected: putting the quad on BLOOM with a `uBloomOnly` eye mask like the wall shader. That adds a second call in the bloom pass (High 80 after F) and breaks the cap once group H adds the castle (81).

**Frame check (32.12).** `id-render.ts` gets a special case for `actorFaces`, like `actorSilhouettes`: a `ShaderMaterial` that shares the real material's atlas uniform and billboard vertex shader (`FACE_VERTEX`, exported), discards texels below alpha 0.5 and writes the class of `ACTOR_CLASSES[aActor]` as red. Face pixels are therefore classed as the actor (`actorWoody` to `actorFranky`), and FC5's actor mean, clean-pixel count and the ring exclusion include the face. `BY_NAME` stays as is.

### F4 Monster FC5 at Medium and Low (Requirements 32.12 to 32.14)

**What the code and the gate numbers show.**

| Tier | FC1 | FC5 at gate D-R (1536 x 864 and 1920 x 1080, 3 frames) |
|---|---|---|
| High | 2.40 | all pass, lowest Wolfy 4.97 |
| Medium | 2.40 to 2.45 | 1 of 3 frames passes; dips Wolfy 2.66, Mummie 2.90, Franky 2.77 |
| Low | 2.06 to 2.10 | all 3 pass, lowest Mummie 3.42, Franky 3.39 |

1. **No CPU test sees position or tier.** `contrast-actors.test.ts` compares an actor colour with one constant, `ASPHALT_RENDERED_MAX_LUM` (0.04), and the tier argument of its edge test is unused. The real FC5 ring (`metrics.ts`, 12 px around the actor, every class except actors, discs, pickups, lamp pools and the actor's own pool) also holds walls (0.08 to 0.16), roofs (to 0.18) and kerb and sidewalk (0.04 to 0.08). With an actor mean A, the ratio needs a ring mean of at most (A + 0.05) / 3 - 0.05, which is 0.117 for A = 0.30. A ring that is part wall misses it. So the dips depend on where the actor stands.
2. **Rim, lift and outline are the same at every tier** (`toon.ts`, `rim.ts`, `outline.ts`), so Requirement 32.13's "stronger at Medium and Low" needs a tier input that does not exist.
3. **The outline drags the mean down.** Pixels with all eight neighbours in the actor class count as clean actor pixels. The 2.5 px dark outline (`#0b0616`, luminance about 0.005) puts one to two clean pixels per edge into that mean at every tier.
4. **Hypothesis for Medium only (not yet measured).** High has GTAO, which darkens ground next to walls inside the 3 m radius; Medium has none and has a 0.5 scale bloom that spreads lit-window light wider over the ring; Low has neither bloom nor lit windows (FC1 shows Low walls darker, 2.06 to 2.10). That fits Medium being worst. The task confirms or rejects it first: Claude runs `__frameCheck.run({ actorsOut: true })` at Medium, High and Low and records `actorMean`, `ringMean` and `ringP95` per actor (all in `fc5.actors[i]`). The fix below does not depend on which cause is right.

**Fix 1: a tier boost for bodies** (`characters/tier-boost.ts`, pure table plus `setActorTier(handle, tier)`, called next to `setBlobTier` and `setCityTier` in `gl-renderer.ts` when the pipeline is built). It writes the shared uniforms only: no new program, no new draw call, no per-frame write.

| Tier | `ACTOR_LIFT` | `RIM_STRENGTH` | Outline colour mix toward signature colour |
|---|---|---|---|
| High | 1.5 (as now) | 0.45 (as now) | 0 (dark outline, as now) |
| Medium, Low | 1.8 (proposal) | 0.75 (proposal) | 0.45 (proposal): an emissive, tinted outline at about 0.12 luminance instead of 0.005 |

**Fix 2: a face edge glow at Medium and Low.** The face shader samples the cell alpha at four 1.5 texel offsets and, where the texel is transparent and a neighbour is opaque, outputs the actor's signature colour at `uEdge` strength inside the 6 px margin. `uEdge` is 0 at High. It costs four texture reads and no pass.

**Face luminance floor.** Faces are unlit, so their luminance does not depend on the tier. `faceGain(meanLum)` (pure, `face-pack.ts`) solves by bisection, using `acesFilmic` from `shading-model.ts`, for the smallest gain with a rendered mean luminance of at least `FACE_MIN_LUM = 0.25` (3.3:1 against the asphalt maximum), capped at 1.6. The loader computes the gain from the packed `meanLum`; if the cap is not enough the cell is reported by a test on the three source images (not a console call) and Forest decides on the art.

**Final numbers** (lift, rim, mix, edge strength, gain cap) are tuned in the task with the CPU model below and recorded in Measured results. The proposals above are starting values.

**CPU test (Requirement 32.14): `tests/game/render3d/fc5-tiers.test.ts`** with `tests/support/fc5-model.ts` (pure):

- Task 9.6 builds this model. Order: first the model that fails at Medium before the fix (or a recorded reason it cannot reproduce the gate D-R numbers), then the tier boost.
- Positions: `pickActorJunctions(maze, 8)` on the Gaslamp preset plus two synthetic mazes, each monster tried at every picked junction (at least 6 per monster), at 1536 x 864 and 1920 x 1080.
- Actor mean A: pixel shares of face, body and outline taken from the projected silhouette (as `silhouette.test.ts` does, with the face as an alpha mask from a pure approximation of the head: the fixed head alpha shape from the vector face, so no PNG decoder is needed in Node), each with the tier's rendered luminance from `shading-model.ts` (lift, rim, outline mix, face gain).
- Ring: the 12 px ring is ray-cast against the ground classes (asphalt, kerb and sidewalk from `STREET_WIDTH` and `SIDEWALK_WIDTH` around corridor centrelines) and the building footprints in `data.city` (wall or roof by extruded prism), with luminances from `BAND_B`. Tier terms: High multiplies ground within 3 m of a wall by 0.7 (GTAO, blend 0.85); Medium adds a bloom halo term to wall-adjacent ring pixels; Low has neither. The two tier terms are constants calibrated so that the model **fails before the fix** for Wolfy, Mummie and Franky at Medium (reproducing the gate D-R dips) and passes at High and Low.
- Assertion: for every tier, monster and sampled position, ratio at least 3.0 and A above the ring's 95th percentile. The model is a regression guard with a margin; the browser gate remains the authority. If the model cannot reproduce the dips, the task reports that and falls back to the recorded browser numbers per position.

### F5 Budget, silhouette tests and checks (Requirements 32.5, 32.15, 32.16)

**Budget.** The cap stays at 80 calls and 250,000 triangles at every tier. Before is the state after group R (`scene-budget.test.ts`).

| Tier | Before (calls / triangles) | After F, committed bound | After F, estimate |
|---|---|---|---|
| High | 78 / 189,814 | at most 79 / 189,824 | 73 / lower (see below) |
| Medium | 63 / 161,329 | at most 64 / 161,339 | 58 / lower |
| Low | 35 / 93,013 | at most 36 / 93,023 | 33 / lower |

- **Bound:** `actorFaces` adds 1 call (main pass only) and 10 triangles (5 instances x 2). Removed head, eye and decal parts can only lower the triangle count.
- **Estimate:** three monster glow meshes (Wolfy, Drac, Mummie) disappear with their eye parts, each saving one main-pass call and, at High and Medium, one bloom-pass call. That gives -2 at Low and -5 at High and Medium net of the face mesh. These figures are estimates; the task measures them with `scene-budget.test.ts` and `pass-cost.test.ts` and updates the `ACTORS` constants in `budget-model.ts`.
- **Cap and Requirement 14.6.** High stays at 80 or fewer on the bound (79). Group H then adds the castle (+1), so the bound gives 80, the cap with no room. 14.6 (High at most 78) holds after F only on the estimate. Open point 1 of part 2 stays open and now depends on the measured saving.
- **Bundle:** no change to `check:bundle` (the atlas is a static asset); the new TypeScript adds an estimated 3 to 4 KB gzip to the render3d chunk.

**Silhouette and shape tests (32.15).** `silhouette.test.ts` and `shape-language.test.ts` add each head as its alpha mask (screen-aligned quad of D times the actor scale at the head anchor). Expected effects, to be measured: all pairs' IoU change because heads are bigger; Drac's front/back IoU rises because the billboard head is the same from front and back, so the 0.90 limit (Requirement 1.12) may need a restated value, and `MONSTER_SIDE_CEILING` (0.60) may move. Every changed threshold is edited on purpose and listed with its old and new value in the task report.

**Decision (orchestrator, task 9.4; not Forest's).** The silhouette Mask_IoU limits stay unchanged and are measured on body parts only (Woody pairs side at most 0.35, `MONSTER_SIDE_CEILING` 0.60, north/south at most 0.8, Drac front/back 0.90). With the face disc added (0.9 x footprint) seven pairs exceed those limits, so the with-face numbers are report-only (worst pair per view: east Wolfy-Franky 0.6552, west Wolfy-Franky 0.6524, north Wolfy-Franky 0.8647, south Mummie-Franky 0.6859) and the test asserts only that values lie in [0, 1] and are deterministic. In exchange, `face-distinctness.test.ts` tells every pair of normal-variant face tiles apart at 48 px by art and colour: mean linear-RGB colour distance at least 0.26 or 8 x 8 luminance-grid distance at least 0.03 (0.7 x the smallest measured value of each; all ten pairs clear the pattern measure, nine clear colour), and Woody vs Wolfy must clear both. No Requirement 32.x says face quads count in the IoU, so requirements.md is unchanged.

**Other tests.** Live-path `buildScene` test: `actorFaces` exists with 5 instances, `layers.mask === MAIN`, the material has the atlas uniform (or the vector atlas after a forced loader failure), and the call and triangle deltas match the table. Example tests: ID material class ids equal `CLASS_ID` of `ACTOR_CLASSES`; a loader failure produces no `console` call (spy); `docs/face-assets.md` exists and names every source file.

**Docs and licence (32.10, 32.11).** The task creates `docs/face-assets.md` with a table of source files, size, sha256 (written by the tool), and empty columns for model id, licence, prompts, date and generator, which come from Forest and Claude because Kiro did not generate the images. The README credit line is added by the task. No access token is typed or stored.

### Gate D-F follow-up (F2)

Browser gate D-F (2026-11-18 08:25 PT) did not pass. FC5 failed at every Medium and Low sample (Mummie down to 2.15; Low regressed from gate R), and in play the face quads were small and washed out. Targets for group F2 (tasks 10.1 to 10.4):

- The head quad is at least about 1.8 times the body (torso) width and at least half of the character's on-screen height at the gameplay camera, in the active and frightened forms.
- The face material is unlit (not darkened by lighting or fog, not blown out by bloom) and draws above the body.
- Gate D-F decision "relax for wide bodies": the 1.8 x torso rule holds for the narrow bodies (active Wolfy, Drac, Mummie); Woody, Franky, frightened Wolfy and frightened Mummie get the largest quad the 28 m cap allows (at least 2.5 x the head sphere where that fits), and every actor and Form keeps the half-height rule.
- FC5 is at least 3.0 at every browser sample at every tier.
- The browser frame check is the authority. The CPU model is a guide and is recalibrated or extended to reproduce the gate result, or the reason it cannot is recorded.

## Group F3: face close-up pop and gate F2 follow-ups

Requirement 34. Browser gate D-F2 (2026-11-18 09:15 and 13:58 PT, commit `49b7dbc`) was PARTIAL. High and Low pass. Medium Mummie FC5 reads 2.69 to 5.29 and is below 3.0 in 2 of 5 samples (2.69 and 2.996). The faces are 1.8 x the torso in 3D but only about 30 to 40 px tall at the play camera, which is a camera-distance limit. `scene-build-time` measured 2,119 ms under load; it was 1,417 ms at gate R; the ceiling is 1,500 ms. Forest chose a face close-up pop over moving the camera. Order of work: build time, Mummie FC5, trigger model, layer, tests, gate.

### Module layout

| File | Purpose |
|---|---|
| `game/ui/face-pop/face-pop-model.ts` | Pure trigger logic. `selectFaceCards(state, prev, config)` returns up to two `{ monster, variant: "normal" \| "frightened", reason: "near" \| "catch" \| "frightened", edge }`. Hysteresis and tie-breaks live here. |
| `game/ui/face-pop/face-pop-placement.ts` | Pure placement. Takes Woody's projected screen rect, the HUD rectangles (score, lives) and the viewport, and returns an `edge` (`left`, `right`, `top-left`, `top-right`, `bottom-left`, `bottom-right`) whose card rect overlaps none of them. |
| `game/ui/face-pop/face-pop-layer.ts` | DOM edge code, under 300 lines. Two reusable card elements created once, updated in place (same convention as `game/agents/bubble-layer.ts`: outside the live region, `aria-hidden`, no per-frame creation). |
| `game/ui/face-pop/face-pop.css` (or the existing HUD stylesheet) | Slide transition, and an opacity-only transition under Reduce_Motion. |

**Trigger rules (`selectFaceCards`).**
- Candidates are monsters outside the den. Distance is path distance in cells, falling back to grid distance when no path is known. `FACE_POP_NEAR_CELLS = 4` is a tunable constant (proposal, Forest to confirm). A monster enters at `<= N` and, once shown, stays until `> N + 1`.
- Reasons, in priority order: `catch` (the catching monster, held through the death beat), `frightened` (variant `frightened`), `near`.
- At most two cards: sort by priority, then distance, then monster index (the deterministic tie-break), and keep two.
- `prev` carries the cards shown last beat, the show timestamps (in sim ticks) and the frightened flags, so the function is pure: same `state`, `prev` and `config` give the same result. No `Math.random()`, no wall-clock time.
- It reads sim state and events only and never writes to them.

**Face art.** The layer reuses the already-loaded face atlas. The simplest option that needs no second image load: draw the cell into a small 2D canvas element per card with `drawImage` from the atlas source (the canvas or image the 3D material already holds), redrawn only when the card's monster or variant changes. A CSS `background-position` over the atlas data URL needs a data-URL copy of the atlas and is not chosen. For Franky and Woody, the layer draws the Vector_Fallback_Face on the same 2D canvas until their images land. Any card text (the monster name) uses the HUD text colours with at least 4.5:1 contrast.

**Wiring.** The game loop calls `selectFaceCards` once per sim tick beat, hands the result to `face-pop-layer.ts`, and keeps `prev` in the renderer module. Nothing is written back to the sim. Reduce_Motion comes from the existing setting that the bubble layer and the HUD use.

### Timing

- Minimum show time 0.8 s (a proposal) so a card never flickers; a card leaves only after the minimum and after its exit condition holds.
- The catch card lasts through the death beat and slides out with the respawn.
- The frightened card holds while the monster is frightened and within N + 1 cells, and otherwise shows for the minimum time only (about 1.5 s, a proposal).
- Slide in and out take about 200 ms; under Reduce_Motion a fade of about 150 ms replaces the slide.

### Size and style

About 160 to 220 px tall at 1536 x 864, scaling with the viewport (proposal, Forest to confirm). Painterly-neon frame: a dark outline, a magenta and cyan rim, and a faint circuit-line edge. The theme is described by its qualities; no studio or film is named. Cards never exceed 25% of the viewport width.

### Medium Mummie FC5

**Diagnosis (to measure, not assume).** Mummie dips only at Medium. Suspects, in the order to check:
1. A bone-white body against lit asphalt or lamp pools without GTAO, so the ring contrast is lowest where the street is bright.
2. The Medium outline mix of 0.45 toward Mummie's pale signature colour, which lowers edge contrast against pale ground.
3. The bloom halo at Medium widening the ring.

**Fix.** A per-monster, per-tier adjustment inside the existing caps. First candidate: Mummie's outline mix 0 (a dark outline) at Medium only, with no change to High. The task records which suspect the numbers support before choosing.

**CPU model.** Extend `tests/game/render3d/...` (the fc5-tiers model) so it samples Mummie at Medium over lit asphalt and lamp pools and reproduces a value below 3.0 with the current values, or record why it cannot. After the fix the model asserts FC5 at least 3.0 at every sample at every tier. The browser frame check is the authority.

### Scene build time

1. Measure `buildScene` alone on a quiet machine, with a per-stage breakdown from an existing timer or a test-only harness under `_to_delete/` (city, actors, faces, discs, portal markers, post-processing setup). Record the numbers.
2. Compare with gate R (1,417 ms). Likely contributors since R: the face atlas decode and `faceMetrics` (cache the result per cell), the ID face material, the portal markers, and the tier boost.
3. Bring it under about 1,300 ms by caching, lazy work, or moving work after the first frame. The output and determinism stay identical (same scene graph, same budgets). The 1,500 ms ceiling is not raised.
4. Record the per-stage numbers before and after in the task notes.

### Testing

- Unit and property tests for `selectFaceCards`: near trigger at `N`, hysteresis at `N + 1`, catch, frightened variant, at most two cards, nearest wins, tie-break by monster index, same input gives the same output.
- Placement tests at 1536 x 864 and 1920 x 1080: the card rect overlaps neither Woody's rect, the score nor the lives.
- A DOM test of the layer: cards created once and updated in place, no focus taken, `aria-hidden`, slide class normally, fade class under Reduce_Motion.
- A budget test: the exact totals stay High 79 calls / 189,824 triangles, Medium 64 / 161,339, Low 36 / 93,023.
- FC5 tests for Mummie at Medium and at every tier; a live-path test of the per-tier values.
- A build-time breakdown recorded in the task notes, plus the existing `scene-build-time` test unchanged at 1,500 ms.

**Validates: Requirements 34.1 to 34.15**

### Open points for Forest (group F)

1. **High-tier calls.** After F the bound is 79 and 80 after H, against Requirement 14.6 (78). The estimate (73 after F) satisfies 14.6 if the three glow-mesh calls really disappear. Decide after the measured numbers: keep 14.6, or amend it to 80.
2. **Head proportion.** ANSWERED: R at least 1.15 with D equal to the footprint (Franky's torso narrows 9.4 to 8.2 m), approved by Forest 2026-11-19 11:37.
3. **Frightened art.** Derived cells (cyan tint plus drawn eyes) now, or generate frightened faces with the same model. Woody and Franky show the vector face until `woody_neo.png` and `franky_neo.png` exist.
4. **Mirroring.** Faces mirror toward the direction of travel; the alternative is always front-facing.
5. **Tier boost values** (lift 1.8, rim 0.75, outline mix 0.45) are proposals; the tinted outline at Medium and Low differs from High's dark outline.

## Group F4: gate F3 follow-ups

Requirement 35. Browser gate D-F3 (orchestrator, Chrome, portrait 1080x1729, DPR 1, commit `e0a170e`): High 5.13 to 7.59 and Low 3.17 to 6.05 pass; Medium Mummie FC5 was 2.61, 2.77 and 2.80 in 3 of 4 samples. Task 11.2 (outline mix 1, CPU `MEDIUM_BLOOM_HALO` 0.4) predicted a pass (model minimum 4.86) and did not lift the browser value, so the model is wrong in a way that matters. Also, `scene-build-time.test.ts` failed under full-suite load for the fourth time. Order of work: deterministic suite first, then calibration, then the fix, then the gate.

### F4.1 Deterministic default suite

- `vitest.config.ts`: exclude `tests/game/render3d/scene-build-time.test.ts` from the default run (a `test.exclude` entry that keeps the Vitest defaults, for example `[...configDefaults.exclude, "tests/game/render3d/scene-build-time.test.ts"]`).
- Perf project: a second config file `vitest.perf.config.ts` whose `include` is only that file, with `fileParallelism` off. The file itself is unchanged: its 1,500 ms ceiling stays and the test is not weakened.
- `package.json` script `"test:perf": "vitest run --config vitest.perf.config.ts"`. No `&&`, no shell-specific syntax, so it runs the same on Windows, macOS and Linux. `test:prop` (`vitest run .prop.test.ts`) must still find the same property files; a task check compares the file list before and after.
- Docs: the test-commands line in `.kiro/steering/tech.md` gains `npm run test:perf` (timing check, run alone), and the tasks.md header "Definition of done" gains the same, from task 12.1 on.
- Verify: `npm test` no longer lists the timing file; `npm run test:perf` runs it alone and passes. Record the measured time.

### F4.2 Calibrating the CPU model

**Read first.** The browser code: `game/render3d/frame-check/` (`metrics.ts` and the FC5 sampler: the 12 px ring, the 3x3 clean-pixel erosion of the actor class, how lit pixels are read after tone mapping) and the Medium pipeline in `game/render3d/` (half-scale selective bloom, grade pass, no GTAO, tone mapping). Then read `tests/support/fc5-model.ts` and `readability-frame.ts` against it.

**What the model leaves out (candidates; measure each, keep what moves the fit).**

1. Lit windows and the bloom halo's spatial spread near walls. The CPU frame has no lit windows, so the halo is a uniform fraction of wall luminance (`MEDIUM_BLOOM_HALO`) and cannot make one position worse than another.
2. Street glow and edge emissive, and the gaslamp glow near junctions, which brighten ring pixels.
3. The half-scale bloom upsample blur. It spreads Mummie's own pale pixels outward into the ring, which raises ring luminance right where the metric samples (and bloom is not applied to actors, but the blur of nearby bloomed light lands in the ring).
4. DPR 1 on a 1080x1729 portrait viewport. The fit-to-extent camera makes the maze smaller on screen, so actors have fewer pixels while the ring stays 12 px: the ring covers more ground and more wall and window.
5. The 3x3 clean-pixel erosion on thin wraps. Mummie's wraps are thin, so erosion removes more of her pale pixels than it removes from the other monsters, and the clean-pixel mean moves toward the darker outline and shadow pixels.
6. The face quad share of the actor mean at the smaller pixel size.

**Method.**

- Add the Portrait_Viewport (1080x1729, DPR 1) to the model's viewports next to 1536x864 and 1920x1080.
- Add the missing terms one at a time as small pure functions in `tests/support/fc5-model.ts` (or a sibling file if it would pass about 300 lines): a window-light term for ring pixels near walls (a deterministic pattern from `hash32` of the wall position, at the same density as the real window bake), a street-glow and lamp-glow term, a blur term for the bloom upsample, and the erosion on the actor raster.
- Fit the few free constants (halo strength, blur radius, glow strength) to the recorded browser ranges: Medium Mummie 2.61 to 2.80, High 5.13 to 7.59, Low 3.17 to 6.05, and the earlier gate D-F2 minima (Wolfy 3.16, Drac 3.60, Franky 3.97 at Medium). Keep the fit to the fewest constants that work.
- Record the fit and the residual (model minus browser) per tier in a table in this section and in the task report. Fit target: the pre-fix configuration (outline mix 1 at Medium, halo as fitted) puts Medium Mummie below 3.0 at the Portrait_Viewport, and High and Low stay at or above 3.0 everywhere.
- Fails-before test: an `it` that builds the pre-fix configuration and asserts Medium Mummie is below 3.0. A passing model for the unfixed configuration would mean the model is still not calibrated.
- If a term cannot be modelled on the CPU, record why and which direction it moves the ratio. The browser stays the authority.

**Measured fit (task 12.2).** Sampled where the browser samples: `actorsOut` (actor-spots.ts `pickActorJunctions(maze, 5)`), Gaslamp, at 1536x864, 1920x1080 and the Portrait_Viewport. Code: `tests/support/fc5-model.ts` (model `"calibrated"`, `FULL_TERMS`), `fc5-terms.ts`, `fc5-bloom.ts`, `fc5-face.ts`, `png-decode.ts`; tests in `tests/game/render3d/fc5-calibrated.test.ts`. The model is pure and deterministic (asserted).

Terms read from the code (no free constant):

| Term | What it models | Code | Moves Medium Mummie (portrait, actorsOut) |
| --- | --- | --- | --- |
| Square ring | 12 px Chebyshev dilation (the legacy model used a disc) | `frame-check/metrics.ts` `actorCheck` | not measured on its own (added with the fit) |
| Ring exclusions | actor discs and the actor's own spotlight pool left out (alpha test 0.01) | `classes.ts` `ringExcluded`, `id-render.ts` `writeDiscClasses`, `idDiscMaterial` | -0.04 |
| Window grid | arched window cells, lit table byte and brightness, dark `#1a1030`; all dark at Low | `wall-shader.ts`, `city/windows.ts`, `scene.ts` `setCityTier` | -0.09 |
| Lamp glow | `lampGlow` spheres (class `lamp`, kept in the ring; take actor pixels when in front) | `scene-props.ts`, `id-render.ts` `BY_NAME` | 0.00 (inside the body at play scale) |
| Street detail and trees | kerbs, markings, crosswalks (all tiers), trees (Medium, High) | `scene-world.ts`, `city/tree-mesh.ts` | -0.02 (up to -0.2 at other spots) |
| Bloom, windows | Bloom_Set windows x `WINDOW_BLOOM_GAIN`; emit behind actors (actors are not in the bloom render) | `wall-shader.ts` `uBloomOnly`, `selective-bloom.ts` | -0.52 (largest code term) |
| Bloom, lamps | lamp glow in the Bloom_Set | `scene-props.ts` (MAIN \| BLOOM) | -0.01 |
| Half-scale blur | Medium target 0.5, five mips, kernels 6 to 22, sigma k/3, factors 1 to 0.2 with radius 0.4, strength 0.45, added with the sharp target | `pass-list.ts`, `UnrealBloomPass.js` | included above; spreads twice as far in screen px as High |
| Display | ACES, grade (Medium, High), vignette | `grade-pass.ts`, `grade.ts`, `vignette.ts` | 0.00 at central spots |

Fitted constants:

| Constant | Value | Why it exists | Fitted to |
| --- | --- | --- | --- |
| `HIGH_RING_FIT` | 0.5 | GTAO (radius 3 m, blend 0.85) and the 4096 shadow map darken the High ring; the CPU frame has neither | D-F2 High at 1536x864 (Wolfy +0.09, the tightest actor) |
| `MEDIUM_RING_FIT` | 0.9 | the 2048 shadow map at Medium darkens ring ground; not in the CPU frame | D-F2 Medium Wolfy minimum 3.16 |
| ~~`MUMMIE_MEDIUM_FIT`~~ | ~~0.47 on Mummie's Medium actor mean~~ **removed in task 12.3** | It compensated, on the wrong side of the ratio, for a ring term the model lacked (the blob over her disc, below). The browser reads her actor mean at 0.51 to 0.64, not 0.24 | - |

**Task 12.3 recalibration.** The orchestrator's browser reading (`docs/planning/2026.11.17/mummie-medium-browser-reading_2026.11.18.1658.md`) put the gap in Mummie's ring. A headless Chrome harness (SwiftShader, dev server, `_to_delete/cdp-*.mjs`; the authority stays the orchestrator's Chrome) reproduced it: over 34 junctions at Medium portrait (others at actorsOut), Mummie read 2.51 to 4.24, 19 below 3.0, ring mean 0.13 to 0.23, ring P95 0.60, actor mean 0.63 to 0.65. The orchestrator's samples match this: B (2.62, 1,000 / 2,689 px) is the in-play kind (junction `49080848` read 2.69, 988 / 2,617 px); A (5.12, 228 px) is Mummie half hidden by the others near the den.

**What is bright in her ring.** Her own gold ground disc, seen through her contact blob. `contactBlobs` (contact-blobs.ts) is drawn in the transparent pass, after the opaque `groundDiscs` mesh, and the ID frame draws it as one opaque flat class `other` (not in id-render.ts `BY_NAME`) over its whole circle, so inside the blob circle the disc stops being `actorDisc` (excluded by `classes.ts` `ringExcluded`) and its colour counts in the ring. Mummie's signature gold (`MUMMIE_DISC_COLOUR`) is the lightest monster disc. Headless Chrome, Medium portrait, pre-fix: `other` 404 to 770 px at mean 0.55 to 0.58 in her ring (actorsOut: 447 px at 0.57; ring 2,154 px, mean 0.180, P95 0.602), against Wolfy's red disc `other` 604 px at 0.25, Drac 342 at 0.24, Franky 682 at 0.22. Everything else in her ring is dark: slab top 0.08, roof 0.06, wall 0.08, window 0.08, asphalt 0.02 to 0.09, kerb 0.04, lamp glow 2 to 16 px at 0.71 to 0.81, trees 0.16 to 0.57 (7 to 25 px). Pickups and lamp pools are excluded as designed. Her spotlight pool and the 0.01 alpha cut behave as designed; it is the blob that hides the disc class.

**Terms added or changed (calibrated model, `FULL_TERMS`).**

| Term | What it models | Code | Moves (Medium Mummie, actorsOut portrait) |
| --- | --- | --- | --- |
| `blobOverDisc` | actor blob circle over a disc: disc colour x blob alpha counts in the ring as `other` (lamp-pool pixels under it too); Medium blends before ACES, Low after encoding | `tests/support/fc5-blob.ts`, `contact-blobs.ts`, `id-render.ts` | ring 0.054 -> 0.157, P95 0.15 -> 0.59 |
| `offSlab` | ring pixels past the slab edge (empty in the CPU frame) as mist over the sky dome (`FOG_COLOUR` at alpha 0.6 over `SKY_COLOUR`) | `fc5-model.ts` `MIST_LINEAR`, `scene-world.ts` `mist` | 0 here; up to +1,700 ring px at edge junctions |
| `faceQuad` | face pixels from the frame's own face quad (camera-facing square of side `d`, atlas alpha cut, edge band), replacing the east-view face share (54% of her clean pixels; Chrome 30%) | `fc5-face.ts` `faceProbe`, `face-quads.ts`, `face-material.ts` | face px 290 of 930 (Chrome 283 of 892) |
| `paintedFaces`, `faceShader` | Wolfy, Drac, Mummie use their painted PNG cells; face radiance `faceInverseAces(texel)` | `fc5-face.ts`, `face-assets.ts`, `face-tonemap.ts` | small (the face luminance still reads low, next row) |
| `faceMeasured` (measured, not derived) | face pixels at the browser's face luminance, `BROWSER_FACE_LUM` (headless Chrome, lowest over the measured viewports): Medium 0.607 / 0.562 / 0.403 / 0.553 / 0.545 | `fc5-face.ts` | actor mean 0.583 -> 0.638 (Chrome 0.633) |

Open question (not decided here): the code-derived face reads 0.17 to 0.38 while the browser shows 0.37 to 0.70 at every tier, Low included (no bloom), and the face centre pixel is paler than its atlas texel (Wolfy rgb(73, 6, 26) shows as rgb(226, 195, 177)). The mechanism is not found. `HIGH_RING_FIT` 0.5 and `MEDIUM_RING_FIT` 0.9 are kept.

**Residuals after 12.3 (model minus headless Chrome, actorsOut with the actors placed, Medium Mummie).**

| Config, viewport | ratio model / Chrome | actorMean | ringMean | ringP95 |
| --- | --- | --- | --- | --- |
| pre-fix, portrait | 3.32 / 2.96 (+0.36) | 0.638 / 0.633 | 0.157 / 0.180 | 0.594 / 0.602 |
| pre-fix, 1536x864 | 3.88 / 3.02 (+0.86) | 0.640 / 0.641 | 0.128 / 0.179 | 0.593 / 0.601 |
| pre-fix, 1920x1080 | 3.48 / 3.11 (+0.37) | 0.639 / 0.632 | 0.148 / 0.170 | 0.596 / 0.602 |
| shipped, portrait | 5.35 / 3.99 to 4.17 (+1.2) | 0.638 / 0.631 to 0.640 | 0.078 / 0.113 to 0.123 | 0.572 / 0.596 to 0.601 |
| shipped, 1536x864 | 5.87 / 3.74 (+2.1) | 0.640 / 0.638 | 0.068 / 0.134 | 0.175 / 0.596 |
| shipped, 1920x1080 | 5.26 / 4.14 (+1.1) | 0.639 / 0.628 | 0.081 / 0.114 | 0.544 / 0.597 |
| pre-fix, in-play scan (34 junctions, portrait) | 2.67 to 5.26 / 2.51 to 4.24; at Chrome's 19 failing junctions the model reads 2.67 to 3.61 (8 below 3.0, all also below 3.0 in Chrome) | 0.62 to 0.65 / 0.63 to 0.65 | 0.08 to 0.21 / 0.11 to 0.23 | 0.58 to 0.60 / 0.60 |

The model's ring stays 0.02 to 0.05 darker than Chrome (Chrome's slab top 0.08 and roof 0.06 against the model's ground 0.03), and after the fix it counts about half of Chrome's remaining `other` pixels (73 against 129 at portrait), so the model is optimistic for Mummie after the fix. Headless Chrome is the evidence for the margin (F4.3 measured results); the model asserts the direction and the 3.3 floor.

Model values at actorsOut with the fit (pre-fix e0a170e unless marked), and residual model minus browser:

| Tier, viewport | Woody | Wolfy | Drac | Mummie | Franky | Browser | Residual |
| --- | --- | --- | --- | --- | --- | --- | --- |
| High 1536x864 | 6.49 | 4.32 | 4.63 | 6.12 | 5.40 | D-F2: 7.26 / 4.23 / 6.35 / 8.24 / 8.06 | -0.77 / +0.09 / -1.72 / -2.12 / -2.66 |
| High portrait | 6.39 | 4.49 | 5.12 | 5.91 | 5.52 | D-F3: 5.13 to 7.59 (all) | min -0.64, max -1.20 |
| Medium 1536x864, pre-11.2 (mix 0.45) | 4.67 | 3.17 | 3.56 | 2.70 | 4.13 | D-F2: 4.52-4.87 / 3.16-3.69 / 3.60-4.81 / 2.69-5.29 / 3.97-4.99 | in / in / -0.04 / in / in |
| Medium portrait (shipped e0a170e) | 4.63 | 3.44 | 4.03 | 2.77 | 4.24 | D-F3 Mummie 2.61 / 2.77 / 2.80 | Mummie in band |
| Medium 1920x1080 | 4.25 | 3.37 | 3.38 | 2.52 | 4.42 | none | - |
| Low 1536x864 | 5.04 | 3.12 | 3.77 | 5.87 | 4.15 | D-F2: 6.91 / 3.50-4.11 / 4.91 / 4.11-6.13 / 4.43-5.91 | -1.87 / -0.38 / -1.14 / in / -0.28 |
| Low portrait | 4.99 | 3.41 | 4.35 | 5.85 | 4.13 | D-F3: 3.17 to 6.05 (all) | all in band |

Medium Mummie, shipped configuration, before (legacy model) and after calibration: 1536x864 5.81 -> 2.80; 1920x1080 5.50 -> 2.52; portrait 5.67 -> 2.77 (actorsOut). Legacy minimum over the six rotated spots: 4.86 / 5.50 / 5.37.

Not modelled (direction): fog (ratio up), wall shadow receive (up), portal glows (class `portal`, kept in the ring, edge junctions only: down there), actor eye and spark emitters (down, local), MSAA edges (none on clean pixels). At the six rotated spots the browser never measured, the calibrated model puts Wolfy at Medium down to 2.43 (report only).

Fix options in the calibrated model (Medium Mummie, 1536 / 1920 / portrait): (a) whole-ring bound x0.8: 3.15 / 2.82 / 3.10, x0.6: 3.56 / 3.18 / 3.50 (a real blob change darkens less, because the excluded disc and pool cover most of the blob); (b) outline mix 0: 2.56 / 2.28 / 2.50, mix 0.45: 2.70 / 2.41 / 2.65 (worse than mix 1, so (b) is not the lever, matching the browser); (c) no Bloom_Set at Mummie: 3.16 / 2.90 / 3.07, no window bloom: 3.14 / 2.89 / 3.06. None reaches 3.3 alone, because the dominant term (`MUMMIE_MEDIUM_FIT`) is unexplained. The browser report already holds `actorMean` and `ringMean` per actor: the model expects Mummie at portrait actor 0.237 / ring 0.054. A browser reading of those two numbers tells whether the gap is in her pixels (fit holds) or in her ring (then (a) or (c)).

### F4.3 Fix options for Medium Mummie

Chosen after the calibration shows which term dominates. Take the smallest change that clears 3.3 in the Calibrated_Model (proposal; the threshold stays 3.0) at every sample and viewport. All options use shared uniforms and add no draw call; High and Low stay as they are.

- **(a) Darken the ground ring behind actors at Medium.** The Medium contact shadow or blob strength is a per-tier uniform on the existing ground discs or blob shadows. Raise it at Medium, for Mummie only or for all actors, with High and Low untouched. This lowers the ring mean, which is the denominator. Preferred, because it needs no new geometry and also helps Wolfy, Drac and Franky if applied to all actors.
- **(b) Mummie Medium rim or outline.** A darker, thicker outline so the bloom halo does not bleed into the clean actor pixels, or a lower rim if the rim is blooming. Task 11.2 already set the Medium outline mix to 1 (full signature colour), which did not lift the browser value; so this option needs the calibrated model to show it helps before it is used.
- **(c) Keep actors out of the Medium bloom halo, or shrink the halo radius near actors.** For example a per-tier halo radius uniform that drops near actors, or a bloom-set tweak. Use only if (a) and (b) do not clear the margin, because it touches the bloom pass shared by the whole frame and could change FC1, FC2 or FC4.

**Chosen fix (task 12.3): option (a), a tighter Medium contact blob.** `contact-blobs.ts` `BLOB_ACTOR_SCALE_BY_TIER` = High 1.3, Medium 0.78 (was 1.3), Low 1.3; `setBlobTier` writes `blobs.actorScale` and `scene-blobs.ts` `updateBlobs` sizes the five actor blobs with it (pumpkin blobs unchanged). The blob still darkens under the actor, but its circle covers about a third of the disc area it covered, so far less of the gold disc turns into ring pixels. Nothing brightens Mummie; the FC5 definition and the 3.0 threshold are unchanged; same instances, so no draw call or triangle is added. High draws no blobs; Low keeps 1.3, so High and Low render and model the same as before. Options (b) and (c) were not needed.

Re-checks after the fix: the Calibrated_Model at every sample and viewport (Mummie at least 3.3, every other actor at least 3.0); High and Low per-tier values and CPU values identical to `e0a170e`; FC1, FC2, FC4 and F4 not worse in the model; budgets (at most 80 calls and 250,000 triangles at every tier; the pinned totals High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023 unchanged). A live-path `buildScene` test asserts the per-tier values. Old and new pinned values are recorded in the task report.

### F4.4 Gate

Per-tier budgets, `npm run build`, `npm run check:bundle`, `npx tsc --noEmit`, `npm test`, `npm run test:perf` alone, and a list of `_to_delete/`. Frame checks stay "pending browser check". Browser gate F4: the orchestrator runs the Medium frame checks on the Portrait_Viewport before group H starts.

## Group F5: gate F4 follow-ups

Requirement 36. Browser gate D-F4 (orchestrator, portrait 1080x1729, GPU Chrome, commit `0ffdb44`): High passed. Medium Mummie improved (1 of 9 samples below 3.0, against 3 of 4), but near-threshold dips follow placements for any monster: Medium Mummie 2.98 (ringP95 0.60), Franky 2.74, Wolfy 2.97 (each 1 of 9); Low Franky 2.90 (1 of 3). Two measurement faults from task 12.3 sit under these numbers, so the order is: fix the measurement, build the scan, decide the blob scale, then gate.

### F5.1 Own-disc exclusion

**Fault.** `contactBlobs` is not in `id-render.ts` `BY_NAME`, so it is drawn as class `other` over its whole circle after the discs. Under the blob, the actor's Own_Disc is no longer `actorDisc`, so `classes.ts` `ringExcluded` does not drop it and it counts in the ring. The FC5 definition says the ring excludes the actor's own disc and pool.

**Options.**
1. Give the blob an ID class that lets the disc beneath show (a blob shader that discards, or a class value the ring treats as transparent). Cost: a new special case in `id-render.ts`, and the blob then also hides nothing, which is right for the disc but changes how other overlays are read.
2. Draw the discs into the ID frame after the blobs. Cost: depends on draw order, so another overlay added later breaks it again.
3. Geometric mask: build an Own_Disc and Own_Pool mask per actor from the disc position and radius (scene to screen, same projection as the ring), and drop ring pixels inside the mask for that actor only. Independent of draw order, and covers a blob or any other overlay on top of the disc.

**Choice: option 3.** It makes the metric match its definition for every overlay and does not hide any real rendered pixel from another actor's ring: the mask is per actor, so Wolfy's disc under Wolfy's mask is dropped for Wolfy and still counts as ring for Mummie. The mask is a pure function (`ownDiscMask(actor)`: centre, radius, pool radius, a point-in-disc test) in the frame-check module, unit tested. The blob class in `id-render.ts` stays `other`, so a blob pixel outside the Own_Disc keeps counting. Threshold 3.0 and the 12 px Chebyshev ring do not change (Requirement 36.2).

### F5.2 `actorsOut` placement

**Fault.** `placeActorsOut` calls the frame update with the same tick, so `stepMotion` keeps the smoothed positions and the monsters stay where play left them. Browser "actorsOut" samples are therefore in-play positions.

**Fix.** After setting the chosen out-of-den spots, reset the motion state of each monster to the spot (snap: set the smoothed position and heading to the target through the existing reset path of `stepMotion`, or advance by a large `dt`), then update the scene once before sampling. Test: on a live `buildScene`, call `run({ actorsOut: true })` and assert that each monster's `root.position` equals the chosen spot within 1 mm. Dev-only code; the sim and gameplay motion are unchanged.

### F5.3 Junction-scan harness

- **Location:** promote `_to_delete/cdp-*.mjs` into `scripts/scan-fc5/` (tidied, each file under 300 lines): `chrome.mjs` (locate and launch Chrome), `cdp.mjs` (a small DevTools Protocol client), `server.mjs` (start and stop the server), `scan.mjs` (placements, report) and `report.mjs` (table and JSON).
- **Transport:** Node's built-in `WebSocket` and `fetch` against Chrome's remote-debugging port. No new dependency. Node is pinned at a version that has both (the version in `.nvmrc`).
- **Server:** a locally started Vite preview of `dist/` (the real production bundle; `npm run build` is a precondition and the script says so if `dist/` is missing). The script starts the server on a free port and stops it on exit, including on failure. Documented in the script header and `docs/frame-checks.md`.
- **Chrome:** read `CHROME_PATH` from the environment (listed in `.env.example`, default empty), then try common install paths for Windows, macOS and Linux. IF none is found, print "skipped: Chrome not found" and exit 0 (Requirement 36.12). Use a throwaway user-data directory under the OS temp folder, removed on exit.
- **Run:** viewport 1080x1729, DPR 1 (device metrics override), headless. For each tier (High, Medium, Low), for each junction of the Gaslamp maze, for each monster, place the monster at the junction through `__frameCheck.run` and read FC5. Placement is deterministic (junction order by ID).
- **Output:** a console table of the minimum FC5 per monster per tier with the junction ID of each minimum, and a JSON report written to `scan-output/` (added to `.gitignore`). Exit code 1 when any minimum is below 3.0 (Wolfy below 3.1), 0 otherwise or when skipped.
- **Script:** `"scan:fc5": "node scripts/scan-fc5/scan.mjs"` in `package.json`. It is not in any Vitest project, so `npm test` is unchanged. Paths use `node:path`; no shell syntax.
- **Tests:** unit tests for the pure parts (the pass rule, the minimum reduction, Chrome path selection with an injected `exists`, the "skipped" result) under `tests/scripts/`. The browser run itself is not a unit test.

### F5.4 Blob decision procedure

1. After F5.1 and F5.2, run the scan with the Medium Blob_Scale at 1.3.
2. Run the scan with 0.78.
3. Report both minimum tables in the task report.
4. Keep 1.3 if it passes (Requirement 36.15), and set `BLOB_ACTOR_SCALE_BY_TIER.medium` back to 1.3.
5. If 1.3 does not pass and 0.78 does, keep 0.78 and say so.
6. If neither passes, find what is bright at the failing placements (the ring class table from the ID frame at each failing junction) and fix it within the caps: darken or tighten the surroundings (a lamp glow radius, a window bloom term, a street glow), never brighten the actor. The 3.0 threshold is never lowered.
7. High and Low must not get worse than `0ffdb44`; budgets stay at 80 calls and 250,000 triangles at every tier. If the CPU model (`fc5-model.ts`, `fc5-blob.ts`) disagrees with the scan, the scan wins and the model gets a fails-before test.

**Decision (task 13.4): Medium stays at 1.3.** `BLOB_ACTOR_SCALE_BY_TIER` is now High 1.3, Medium 1.3 (was 0.78), Low 1.3. Scan: `npm run scan:fc5 -- --gpu --tier=medium`, GPU Chrome headless, 1080x1729, DPR 1, all 40 junctions per monster. Each cell is min FC5 · junction · actorMean / ringMean / ringP95.

| Monster | Floor | Scale 1.3 (58 s) | Scale 0.78 (60 s) |
|---|---|---|---|
| Wolfy | 3.1 | 5.60 · 1041765553 · 0.589 / 0.064 / 0.160 | same as 1.3 |
| Drac | 3.0 | 5.75 · 49080849 · 0.526 / 0.050 / 0.105 | same as 1.3 |
| Mummie | 3.0 | 5.25 · 49746189 · 0.632 / 0.080 / 0.596 | same as 1.3 |
| Franky | 3.0 | 6.26 · 49112936 · 0.631 / 0.059 / 0.163 | 6.25 |

Override check (Mummie, `--limit=5`): scale 3 gave 5.80, scale 0.3 gave 5.76, so the override applies and, with the 13.1 own-disc mask, the blob scale barely moves FC5. The 12.3 gain came from the own disc showing through the blob; the mask now removes it in the measurement. Both scales pass, so step 4 applies. Reports: `scan-output/fc5-scan-blob-medium-1.3.json` and `-0.78.json`. Budgets unchanged (no geometry).

### F5.5 Gate

Per-tier budgets, `npm run build`, `npm run check:bundle`, `npx tsc --noEmit`, `npm test`, `npm run test:perf` alone, `npm run scan:fc5` (report the minimum table) and a list of `_to_delete/`. Frame checks stay "pending browser check". Browser gate F5: the orchestrator reruns the scan and the Medium frame checks on the Portrait_Viewport before group H starts.

## Group F6: Low in-play Franky FC5 dips (bug fix)

Requirement 37. Browser gate D-F5 (orchestrator, portrait 1080x1729, GPU Chrome, DPR 1, commit `3b0d35d`): High and Medium pass placed and in play, Low passes placed and in the Junction_Scan (minimum 5.52), but in play at Low Franky fell below 3.0 in 3 of 15 samples: 2.93 (no ring data recorded), 2.37 (ringMean 0.194, ringP95 0.55, ringPx 1238) and 2.58 (ringMean 0.174, ringP95 0.55). The ring mean is about 0.05 in the scan. The frame check did not say which sim screen each sample was taken in, so the cause is open. Order of work: report first (F6.1 to F6.3), reproduce before touching anything (F6.4), then the fix (F6.6), then the in-play scan and the gate (F6.7 to F6.9). The Sim, the planner and the MCP server are not touched. No draw call, mesh or triangle is added.

**Decided (orchestrator, 2026-11-18; Requirement 37.8, 37.9, 37.17, 37.18).** (1) The FC5 pass test covers only the `playing` phase with all monsters out of the den. Catch (`deathBeat`), `gameOver`, `countdown` and `paused` samples are labelled, reported and excluded, citing Requirement 3 criterion 1. This is one constant, `FC5_COUNTED_PHASES = ["playing"]`, and it is no longer a question. Any dip in `playing` is fixed and never excluded. (2) If the reproduction confirms another actor's spotlight pool as the cause, the preferred fix is in the ring rule (F6.6). The threshold 3.0 and the 12 px ring stay unchanged.

### F6.1 What the code shows

Facts read from the code, not from a measurement.

- **What the frame check reads.** `frame-check/hook.ts` `run()` renders one normal frame through the tier pipeline (`t.render()`, which is `gl-renderer.ts` `renderFrame`, so the death look and the tension tint are pushed first) and reads the GL drawing buffer with `readPixels`. DOM is not in that read. It hides `HUD_IDS` (`game`, `bubble-layer`, `panel`, `agents-badge`, `attribution`) and leaves `#face-pop-layer` alone, which does not matter because a DOM card is a separate compositing layer.
- **What the ID frame contains.** `id-render.ts` `renderIdFrame` draws meshes only, one class id per mesh (`BY_NAME`, actor roots, per-instance classes for the ground discs written by `writeDiscClasses`). Post effects (the death grade, the Low wash, the tension tint, the vignette) are not in the ID frame, so a class table can never attribute them.
- **Ring exclusions.** `classes.ts` `ringExcluded(actor)` drops the five actor classes, `actorDisc` (every actor's disc), `pickup`, `lampPool` and the actor's own `spotlightX` class. Another actor's pool (`spotlightWoody`, `spotlightWolfy`, ...) is **not** excluded, and neither is class `other` (contact blobs, `id-render.ts` `BY_NAME` has no `contactBlobs`), `sky` (bats are hidden in the ID frame but drawn in the colour frame), `mist`, `wall`, `window` or `asphalt`. `own-disc-mask.ts` additionally drops the actor's own disc and pool by position (task 13.1).
- **Pool order.** All discs and pools are one instanced mesh (`ground-discs.ts`); a later instance draws over an earlier one in both frames. The order is lamp pools, portal glows, actor discs, then the pools of Woody, Wolfy, Drac, Mummie, Franky. Franky's pool is the last instance, so inside its own radius it hides every other pool. A pixel of another actor's pool is in Franky's ring only where Franky's pool alpha is below 0.01, that is outside Franky's pool circle (diameter at least disc + 10 m, `spotlight-model.ts`). The pool alpha is `0.75 x intensity x (1 - t)^2` from the disc edge (`ground-discs.ts` `patchPoolShader`), with intensity 1.0 for Woody and 1.3 for monsters (`MONSTER_POOL_GAIN`), so the disc-edge ring of a pool is near-opaque in the actor's signature colour (`readability.ts`: Woody `#fff1d6`, Wolfy `#ff4040`, ...).
- **The sim screens.** `sim/state.ts`: `Screen = "countdown" | "playing" | "paused" | "stageCleared" | "deathBeat" | "gameOver"`. `tickDeathBeat` (`sim/screens.ts`) counts the beat down, then goes to `countdown` (lives left) or `gameOver`. The `GameState.tick` is the sim tick. `FrameCheckTarget.lastDraw()` returns the last drawn `GameState`, so the screen and the tick are already available to the hook.
- **What exists near a catcher.** A search of `game/render3d` finds no particle, burst or catch-effect mesh. The catch beat is: a sim hit-stop, `death-beat.ts` (camera nudge of 0.5 m for 2 ticks, which `t.place()` resets before every frame check; Woody's squash, and Woody is an actor class so it is excluded), the death look (`death-look.ts`, `pushDeathLook`), and the DOM Face_Card. The death look at High and Medium is the grade pass `mix(c, vec3(y * 0.8), uGrey)` (`grade-pass.ts`), which keeps luminance contrast. At Low there is no grade pass: `vignette.ts` draws a flat grey `(0.16, 0.16, 0.18)` at alpha `0.75 x uWash` over the whole frame (`LOW_WASH_ALPHA`). On `deathBeat` and `gameOver`, `proximity-wiring.ts` `updateTension` forces the tension to 0.
- **The proximity tension tint.** In `playing`, `paused` and `countdown`, `uTension` (heartbeat, `proximity-tension.ts`) blends the lime colour `(0.72, 0.96, 0.24)` at alpha up to 0.85 into the screen edge: `vignette.ts` at Low, the same GLSL folded into `grade-pass.ts` at High and Medium. Because `smoothstep(0.7, 1, d)` with `d = length(uv - 0.5) / 0.7071` is 0 below 70% of the half-diagonal, only the four screen corners are tinted. FC3 keeps a 2% border of sky or mist, so an actor ring never reaches the extreme corner.
- **The scan never saw any of this.** `scripts/scan-fc5/page-script.ts` `setupExpr` places the four others on the junctions farthest away (`others()`), through `actorsOut` (`actors-out.ts` `actorsOutState`: `screen` and `tick` come from the last drawn state, `monsters` get `plan: []`, the frightened timer is 0). So the tension is about 0, no other actor's pool is near, and the screen is whatever the page was in. Placed samples therefore measure the ring of an actor standing alone.

**Tier sensitivity (arithmetic from the gate numbers).** FC5 is `(actorMean + 0.05) / (ringMean + 0.05)` (`thresholds.ts`, `metrics.ts` `actorCheck`). The two recorded Low samples give the same Franky actor mean: `2.37 x (0.194 + 0.05) - 0.05 = 0.528` and `2.58 x (0.174 + 0.05) - 0.05 = 0.528`. FC5 reaches 3.0 when the ring mean is `(actorMean + 0.05) / 3 - 0.05`. At Low, `(0.528 + 0.05) / 3 - 0.05 = 0.143`. At Medium (Franky actor mean 0.631 in the F5.4 table) it is 0.177. So any in-play source that lifts Franky's ring mean above about 0.14 breaks Low first. Low is the thinnest tier, not necessarily the only tier that can fail. High and Medium were sampled 3 and 6 times in play, against 15 at Low, so the in-play scan (F6.7) must cover all three tiers with the same script before the cause is said to be Low-specific.

### F6.2 Hypotheses, ranked

Ranked by how well the code and the three recorded samples support them, from the code and arithmetic only. Each row says what the report must show to confirm or refute it.

| # | Hypothesis | For | Against | The report confirms it when | The report refutes it when |
|---|---|---|---|---|---|
| 1 | **Another actor's spotlight pool** inside Franky's ring (class `spotlightWoody`, `spotlightWolfy`, ...). **In the playing phase**, so a confirmed sample is fixed, never excluded (F6.6). | Not excluded by `ringExcluded`. Absent in the scan (others far away), present in play where the monsters bunch around an idle Woody and catches put Woody next to the catcher. A pool at its disc-edge peak over asphalt is about 0.5 to 0.6 luminance (Woody's cream at alpha 0.75 is about 0.49), the size of the recorded ringP95 0.55. | Franky's own pool is drawn last and hides the others inside its radius, so it needs another actor's pool to reach past Franky's pool circle. | `byClass` has `spotlightX` rows with enough pixels that the weighted mean of the rows explains `ringMean`, and `otherActorsInRing` names the actor. | `byClass` has no `spotlightX` pixels in a failing sample. |
| 2 | **The Low death wash** (`vignette.ts` flat grey, alpha `0.75 x uWash`) in `deathBeat` or `gameOver`. **Falls in the excluded phases, so it needs no fix for FC5** (policy B in F6.6). | The only candidate that differs by tier: High and Medium use the luminance-keeping grade. Franky is then a flat grey on a flat grey. With my numbers, a full wash gives FC5 about 1.5 and the 0.4 s fade passes through 2.4 to 2.9, the range of the recorded dips. | It lowers every pixel, so it cannot raise the ring mean to 0.19 on dark ground. It may explain the sample without ring data (2.93) and not the other two. | A failing sample has `phase` `deathBeat` or `gameOver`, and `ratioWithout.deathLook` is at least 3.0. | Failing samples have `phase` `playing`. |
| 3 | **The proximity tension tint and heartbeat** in the ring. | Exists only in play (0 in placed samples and in held phases). Bright lime; at the screen corner a ring pixel reaches luminance about 0.55. | Needs Franky within about 30 px of a screen corner. The FC3 border (2%) keeps an actor ring at least 10 to 23 px from the frame edge, where the same arithmetic gives at most about 0.50, below the recorded 0.55. | `byEffect` has a `tension` row and `ratioWithout.tension` is at least 3.0. | `byEffect.tension` has no ring pixels, or no change when the tint is off. |
| 4 | **Franky's frightened form** (pale body, cyan own disc and pool). | Happens in play after a power-up, which the placed samples never show. | The frightened body is paler, which raises `actorMean`, and the own pool is excluded. | A failing sample has Franky in the `frightened` or `frightenedFlash` form (read from the state) and the sources point to the frightened pool or the flash. | The failing samples are normal-form. |
| 5 | **A catch or death effect, a particle, a banner, the Face_Card.** | The requirement names them. | No such 3D object exists in `game/render3d`. The Face_Card is DOM and cannot be in a `readPixels` of the GL buffer. | Never: the `byClass` and `byEffect` tables have no such row, and one run with a card visible and one without give identical ring pixels (F6.3). | Immediately. This hypothesis is closed by the code, and the task confirms it with that one comparison. |

The pools hypothesis and the wash hypothesis can both be true at once in different samples (2.93 may be a wash sample, 2.37 and 2.58 a pool sample). The plan does not assume one cause.

### F6.3 Reporting (Requirements 37.1 to 37.3)

New and changed code, all in `game/render3d/frame-check/` (dev-only, loaded behind `import.meta.env.DEV`):

- `phase.ts` (pure): `phaseInfo(state)` returns `{ phase, label, tick, counted, reason }`. `phase` is `state.screen`. `label` maps `deathBeat` to `catch` and `gameOver` to `game over` as in the glossary. `FC5_COUNTED_PHASES = ["playing"]` is the decided reading of Requirement 3 criterion 1 ("the playing state with all monsters out of the den"; Requirement 37.17); a sample with a monster in its den stays inconclusive as today. `paused`, `countdown`, `deathBeat` and `gameOver` do not count. It stays one constant, so a later change is one line.
- `ring-sources.ts` (pure): `ringPixels(name, ids, w, h, mask)` returns the ring pixel indices. This is the loop now inline in `metrics.ts` `actorCheck`, moved out unchanged, so `actorCheck` and the report use the same pixels; a golden-frame test pins `ringPixels`, `ringMean`, `ringP95` and `ratio` before and after the move. `ringSources(...)` groups those pixels by ID class.
- **Post effects are attributed by re-render, not by class.** For each of `tension`, `deathLook` the hook renders the colour frame again with that effect off (set `handle.tension.tint` to 0, or `handle.fx.grey` to 0 and `handle.fx.vignetteAlpha` to `VIGNETTE_MAX_ALPHA`, then restore; `renderFrame` pushes these fields into the uniforms on every call), and takes the ring pixels whose luminance changes by more than `FX_PIXEL_DELTA = 0.01` (proposal). That gives `byEffect` and `ratioWithout`. Two extra colour renders per sample, so no new pass and no new call in the game.
- `otherActorsInRing`: an actor `j` is listed for ring `i` when at least one ring-region pixel of `i` (before any exclusion, outside `i`'s own mask) lies inside the disc or pool mask of `j` from `liveOwnDiscMasks` (all five masks are already computed). An empty list when none. Discs and pools are found by position, so a pool hidden by a later one is still listed.

Report shape (added to `FrameCheckReport`; `fc5.actors` is unchanged):

```ts
// frame-check/phase.ts
export type GamePhase = Screen; // "countdown" | "playing" | "paused" | "stageCleared" | "deathBeat" | "gameOver"
export type PhaseInfo = { phase: GamePhase; label: string; tick: number; counted: boolean; reason?: string };

// frame-check/ring-sources.ts
export type RingSource = { source: string; kind: "class" | "effect"; pixels: number; meanLum: number; share: number };
export type RingReport = {
  actor: ClassName;
  ringPixels: number;                 // equals fc5.actors[i].ringPixels
  ringMean: number;                   // equals fc5.actors[i].ringMean
  byClass: RingSource[];              // partition of the counted ring pixels: pixels sum to ringPixels, share sums to 1
  excluded: Record<string, number>;   // pixels the FC5 definition dropped, by class (actorDisc, lampPool, pickup, own pool, own mask)
  byEffect: RingSource[];             // overlay view (may overlap byClass): ring pixels a post effect changes
  otherActorsInRing: string[];        // e.g. ["woody", "drac"], [] when none
  ratioWithout: { tension: number; deathLook: number };
};
export type FrameCheckReport = FrameReport & { /* existing fields */ phase: PhaseInfo; rings: RingReport[] };
```

`counted` is false for a phase outside `FC5_COUNTED_PHASES`, and then `fc5.pass` is reported as before but the scan and the task report exclude the sample (F6.6, policy B). `RunOptions` gains `state?: GameState` (report this state's phase and tick; the scenario in F6.4 uses it because it draws through `updateScene`, not through the renderer, so `lastDraw()` would be stale).

### F6.4 Reproduction (Requirements 37.4 and 37.5)

`scan:fc5` gains a **scenario run**, dev-only, outside `npm test`, and **not** the default junction placement. It runs the real sim and the real renderer in the page, deterministic, no input.

- **Scenario `play`** (`frame-check/scenario.ts`, loaded by the scan through `/render3d/frame-check/scenario.ts` like `target.ts`). Builds `ctx = { maze, index, config }` from the scene handle (the same triple `app.ts` builds), `state = createRound(ctx, 0)`, and steps `step(state, ctx, [])` from `game/sim/step.ts` with no events and no beat plans, so Woody stands still and every released monster takes its Local_Plan, as in the offline fallback. This is the situation of the gate samples: monsters converge on an idle Woody, catch him, the round resets, three lives, game over. The sim states are recorded once (cheap, no drawing), about 3,600 ticks. For each sample tick the scenario replays the last ticks before it through `updateScene(handle, prev, state, 0, false, state.tick)` so the follower smoothing, the grey fade and the heartbeat reach their real values, then calls `run({ state })`. The replay starts at `max(screenStartTick - 6, sampleTick - 120)`, after `snapActorMotion` and a fresh `createDeathFx()`. All of it runs inside one page evaluation, so the game's own loop cannot draw in between, as with `actorsOut`.
- **Sample schedule** (pure, `scenario-schedule.ts`): while `playing`, every 12 ticks (6 per heartbeat of 72 ticks); on `deathBeat` at beat ticks 0, 6, 12, 24, 36, 59; on `countdown` at its first tick and half-way; on `gameOver` at its first tick and 60 ticks later; `stageCleared` and `paused` do not occur. The first 10 s of `countdown` and the monsters' release time are covered by the same rule.
- **Scenario `corners`** (the guaranteed probe for hypothesis 3, and for a pack near the actor): for each of the four screen corners, the junction nearest to that corner (found by projecting `maze.junctions` with the frame-check camera, ties to the lower id) takes Franky, with Woody and the other three monsters on the nearest junctions to it, `playing`, all out, in `actorsOutState`-style copies. The heartbeat tick sweeps `tick = 0, 6, ..., 66`. That is 4 x 12 samples per tier and puts the tint, the pools and a bunched pack in the same frame, which the junction scan never does.
- **Determinism (37.4).** Nothing in the sim, the planner, `updateScene`, `updateDeathFx`, the tension or the bats uses `Math.random()` or the clock; `tSec` comes from `(tick + alpha) / tickRate`. Two runs of the same scenario therefore give the same FC5 to 2 decimals. The scan records `seed` (the scene `seed`), the scenario name, the tick and the phase in each sample. A dev check runs the scenario twice for one tier and compares Franky's ratios to 2 decimals.
- **Before the fix (37.5).** The task report lists, at Low, Franky's ratio below 3.0 with its `phase`, `tick`, `rings[Franky].byClass`, `byEffect`, `otherActorsInRing` and `ratioWithout`. If neither scenario gets Franky below 3.0 at Low, the task stops and reports that, with the minimum table, instead of fixing a cause it has not seen.
- **CLI.** `args.ts` gains `--mode=junction|in-play|both` and `--scenario=play,corners`. `npm run scan:fc5` with no flag runs `both` (Requirement 37.10), `--mode=junction` is the old run, and `--mode=in-play --tier=low --monster=franky` is the quick reproduction. The in-play part is about 100 samples per tier, so a few minutes, not the 15 of the junction scan.

### F6.5 Cause decision

After F6.4, the task takes the ranked table in F6.2 and the `byClass`, `byEffect`, `ratioWithout` and `otherActorsInRing` of every failing sample, writes down which row each failing sample belongs to, and applies the matching rule in F6.6. A sample that no row explains is reported with its ring pixels, and the task stops there.

### F6.6 Fix policy (Requirements 37.6 to 37.9)

The threshold 3.0, the 12 px ring, the FC5 definition (`thresholds.ts`, `metrics.ts`) and every actor colour and rim stay unchanged. Two policies, chosen by the sample's phase:

- **Policy A, the sample is in a counted phase (`playing`, Requirement 3 criterion 1): fix the cause, never exclude the sample (37.9).** Options by hypothesis:
  - **Hypothesis 3 (tension tint):** make the tint leave the characters. Add `uActors[5]` (screen position in uv and a radius) to the vignette GLSL, shared by `vignette.ts` and `grade-pass.ts` (one string constant, so the passes cannot differ), and multiply the edge alpha by `smoothstep(r0, r1, distance to each actor)`. `r0` is the actor's projected radius plus `FC5_RING_PX + 4` px, `r1 = r0 + 24` px (proposal). The five positions come from `handle.actors` projected with the render camera in `renderFrame`, written into a preallocated array. The tension cue stays at the screen edge and on empty street; it just does not tint a character or its ring. This follows `look-and-feel.md` ("Atmosphere never hides the maze or the characters"). The alternative is to lower `TENSION_ALPHA_MAX` or the lime, which weakens the cue for everyone and is Forest's call (F6.10 question 1).
  - **Hypothesis 1 (another actor's pool), preferred fix in the ring rule (Requirement 37.18):** if the reproduction confirms it (`byClass` has `spotlightX` rows that explain a failing `playing` sample, F6.2 row 1), `classes.ts` `ringExcluded(actor)` is extended from "the base list plus the actor's own pool class" to "the base list plus **all five** `SPOTLIGHT_CLASSES`", so other actors' pools are treated the same way other actors' discs already are (`actorDisc` drops every actor's disc). `own-disc-mask.ts` stays as it is (it drops the actor's own disc and pool by position; the other pools are dropped by class in the ID frame). `ringSources` keeps reporting the dropped pixels under `excluded` (`spotlightWoody`, ...) and `otherActorsInRing` is unchanged, so the report still shows them. The threshold 3.0, the 12 px ring, the percentile, `actorMean` and every colour stay unchanged.
    **Reasoning.** FC5 measures an actor against its surroundings, that is, the street, the buildings and the sky around it. The FC5 definition already excludes the ground discs that mark actors, because a marker of another actor is not part of the actor's surroundings (a bright disc around Woody does not make Franky harder to see). A spotlight pool is the larger, soft-edged sibling of that disc: the same instanced mesh (`ground-discs.ts`), the same owner and the same purpose (Requirement 8, locating the actor), in the owner's signature colour. Excluding the disc and counting the pool is therefore inconsistent, and it makes the FC5 result depend on how close the pack stands, which no placement or colour change of Franky can fix. The rule change does not hide a real clutter problem: the pool pixels stay in the frame, the other FC checks still see them, and the scan reports them under `excluded`. It lowers no FC5 value, so no existing minimum can fall. Samples with no other actor's pool in the ring (every placed sample and the junction scan) are bit-identical, which the golden-frame test pins.
    **Applied (task 14.4, after the Low in-play reproduction).** The reproduction showed Franky's lowest counted sample at 2.96 (tick 2976, `playing`) with Mummie in his ring: `spotlightMummie` 13%, and `other` 24%, which is her contact blob drawn over her gold disc (blobs are class `other` in the ID frame, so the class rule cannot drop the disc under them, the same mechanism task 12.3 found for the own disc). The fix generalises the 13.1 own-disc mask: `ringPixels` and `ringExcludedCounts` now take all five masks and drop a ring pixel inside **any** actor's disc or visible pool footprint, by position, so the rule does not depend on draw order or on what was drawn over the disc. `ringExcluded` also lists all five pool classes. Dropped pixels are reported under `excluded` (class names, `ownMask`, `otherMask`). Why this matches the FC5 definition: FC5 measures an actor against the street and scene around it; the discs and pools of any actor are ground markers of the actors, not scenery, so they are not part of any actor's surroundings. The 3.0 threshold, the 12 px ring, `actorMean` and every colour and rim are unchanged. Limits: the mask is a ground-plane outline, so a building pixel drawn in front of another actor's footprint is dropped too (the 13.1 own mask already behaves this way); and contact-blob pixels that lie over no disc stay counted.
    **Alternative (rendering fix), used only if the ring rule is judged wrong or the report shows the pool is not the cause of the whole dip.** (a) Raise the pool priority of the nearer actor so that the pool of an actor standing beside another does not draw into that actor's ring (a per-frame rewrite of the pool intensity of the farther actor to `intensity x smoothstep` of the distance to the nearest other actor, same pattern as `writePool`; no new call). (b) If the report shows the bright disc-edge annulus is the cause, lower the pool peak for the actor that is not the nearest one, with the contrast tests in `spotlight-visible.prop.test.ts` kept green. Either way the threshold and the ring stay unchanged.
  - **Actor classification in the ID frame (task 15.10, Requirement 37.22; rule: pixels of another actor never count as an actor's ring).** The Wolfy ring dump (in play, High, tick 3060) found the 30 brightest counted ring pixels (luminance 0.81 to 0.83, class `slabTop`, mask -1) on Woody's upper-left edge: the cream head or ear. Cause: `id-render.ts` drew every actor mesh with a plain flat `MeshBasicMaterial`, without the `rigged()` vertex chain of the toon and outline materials (`uEar`, `uTail`, `uLimb`, `uTwist`), without `twisted()` on the glow and without the 2.5 px hull expansion. The ID frame therefore showed the actor in the rest pose, while the colour frame drew the live pose (twisted head, swung ears and tail), so pixels outside the rest-pose silhouette were classed as the street behind them. The fix is `frame-check/id-actors.ts`: body parts compile `RIGGED_GLSL` and share the actor's `RigUniforms`, glow parts compile `TWIST_GLSL`, and the outline uses the real hull vertex shader and uniforms with a flat class fragment; the class id is a uniform, so there are two small programs for all actors. The colour-frame definition, the face-quad pass (`id-faces.ts`) and the silhouette pass are unchanged. The outline hull is now class-of-actor in the ID frame, as the CPU model already assumes (`fc5-model.ts`: actor class = body and outline). Fallback, only if a future part cannot share its colour chain: exclude other actors' projected body footprints from the ring, and record it here. Test: `tests/game/render3d/frame-check/id-actors.test.ts` (mesh-list parity: every mesh under an actor root is a body, glow or outline part; vertex-chain parity per part).
  - **Hypothesis 4 (frightened):** if the report shows brightening Franky is the real cause, the design lists an actor-colour or rim change as a **proposal for Forest** (37.7) and does not apply it.
  - **Any other counted cause:** fix at the source (darken or tighten what is bright, never brighten the actor), same as F5.4 step 6.
- **Policy B, the sample is in a phase Requirement 3 criterion 1 does not cover (`deathBeat`, `gameOver`, `countdown`, `paused`): label, report and exclude (37.8, 37.17).** The frame check keeps reporting `fc5.pass` as measured, `phase.counted = false`, `phase.reason = "outside Requirement 3 criterion 1 (playing state)"`, and the scan, the console table and the task report list the sample under "excluded" with the phase and the tick and cite Requirement 3 criterion 1. The Low death wash (hypothesis 2) falls in these phases, so **it needs no fix for FC5** and is not changed in this group. If the report shows the Low wash leaves the catch beat unreadable (Franky and the ring both near grey), that is a look question for Forest (F6.10 question 2), not an FC5 fix.

### F6.7 In-play scan and gate (Requirements 37.10 to 37.15)

- `scripts/scan-fc5/report.ts` gains `InPlaySample` (`tier`, `monster`, `scenario`, `phase`, `tick`, `counted`, `ratio`, `actorMean`, `ringMean`, `ringP95`, the three largest `byClass` rows and `otherActorsInRing`) and `reduceInPlay(samples)`: per tier and monster the lowest **counted** ratio with its `phase`, `tick` and `scenario`, plus separately the lowest excluded ratio with its label. An excluded sample never sets the pass or fail result. The table prints both. `exitCodeFor` fails when a counted minimum is below its floor (`floorFor`: 3.0, Wolfy 3.1, as the junction scan).
- The JSON report gains `inPlay: { minima, excluded, samples }`. The junction scan output is unchanged.
- **Non-regression (37.12 to 37.15).** Before any fix, run `npm run scan:fc5 -- --mode=in-play --gpu` once and keep the table as the baseline (it is the "same reproduction input"). After the fix, every High and Medium counted minimum must be at or above the baseline cell, the junction scan minimum at or above 3.0 at every tier (Wolfy 3.1), the per-tier calls and triangles unchanged (High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023; `faces-readability.test.ts` pins them), and FC1, FC2, FC4 and F4 from `__frameCheck.run()` at or above the `3b0d35d` values (FC1 2.05 to 2.47). The tension-clearance fix changes only pixels near an actor while the tension is above 0, so placed samples (tension 0) cannot change.
- **Gate.** `npm run build`, `npm run check:bundle`, `npx tsc --noEmit`, `npm test`, `npm run test:perf` alone, `npm run scan:fc5` (both parts; report both minimum tables) and a list of `_to_delete/`. The orchestrator's GPU Chrome frame check is the authority (37.16); a CPU result does not close the requirement.

### F6.8 Tests

Default suite (Vitest, no Chrome):

- `tests/game/render3d/frame-check/phase.test.ts` and a property test: the phase equals the state screen and the tick the state tick for every screen; `counted` is true exactly for `FC5_COUNTED_PHASES`.
- `tests/game/render3d/frame-check/ring-sources.test.ts` and a property test on random small ID and colour frames: `byClass` pixels sum to the FC5 `ringPixels`, the pixel-weighted mean of `byClass` equals `ringMean`, `otherActorsInRing` equals the other actors with a mask pixel in the ring region, and the golden-frame `ratio`, `ringMean`, `ringP95` are unchanged by the refactor. Updates `tests/game/render3d/frame-check-metrics.test.ts`.
- `tests/scripts/scan-fc5.test.ts` (extended): `--mode` and `--scenario` parsing (unknown value throws), `reduceInPlay` (counted minimum with phase and tick, an excluded sample never sets it, a tie goes to the lower tick), the exit code, the table lines, and the sample schedule from `scenario-schedule.ts`.
- `tests/game/render3d/frame-check/ring-excluded.test.ts` and a property test (only if hypothesis 1 is confirmed and the ring-rule fix is applied): for every actor, `ringExcluded(actor)` contains all five `SPOTLIGHT_CLASSES`, the five actor classes, `actorDisc`, `pickup` and `lampPool`; a frame with another actor's pool inside the ring gives the same ring mean as the same frame with that pool removed; a frame with no other pool in the ring gives bit-identical `ratio`, `ringMean` and `ringP95` to the old rule; `FC5_MIN_ACTOR_RATIO` is 3.0 and `FC5_RING_PX` is 12 (pinned).
- `tests/game/render3d/tension-clearance.test.ts` and a property test (only if hypothesis 3 is the cause): the clearance factor is in `[0, 1]`, is 0 within `r0` of every actor, 1 beyond `r1` of all, is non-decreasing with distance, and equals 1 with no actors; a string test that `vignette.ts` and `grade-pass.ts` use the same GLSL constant; the existing `proximity-tension` tests stay green.
- A live-path `buildScene` test that `run()` returns `phase` and `rings` with five entries and that the face layer is not read (the colour frame is the same with a card element added to the DOM, in jsdom-free form: the hook never touches `#face-pop-layer`).
- Existing tests that stay green: `fc5-tiers.test.ts`, `fc5-calibrated.test.ts`, `rig-hashes.test.ts`, `scene-budget.test.ts`.

### F6.9 Properties for this group

Numbering continues the Correctness Properties list (last number 44); the implementing task adds them there. Properties 45 to 56 keep their numbers; the new ones are appended as 57 (this group), and 58 and 59 (group G).

- **Property 45: Phase label and FC5 counting rule.** *For any* `GameState`, `phaseInfo` returns the state's screen and tick, and `counted` is true exactly when the screen is in `FC5_COUNTED_PHASES`; a sample outside it carries a non-empty `reason` that names Requirement 3 criterion 1. **Validates: Requirements 37.1, 37.8, 37.9**
- **Property 46: Ring sources partition the ring.** *For any* ID frame, colour frame and own-disc masks, the `byClass` pixel counts sum to the FC5 ring pixel count, their pixel-weighted mean equals the FC5 `ringMean`, `otherActorsInRing` is exactly the other actors whose mask has at least one pixel in the ring region (and `[]` otherwise), and computing the report does not change any FC5 value. **Validates: Requirements 37.2, 37.3, 37.6**
- **Property 47: In-play minimum reduction.** *For any* list of in-play samples, the minimum of a tier and monster is the lowest counted ratio with its phase and tick, an excluded-phase sample never becomes the minimum or changes pass or fail, and an empty or all-excluded pair does not pass. **Validates: Requirements 37.8, 37.9, 37.10, 37.11**
- **Property 48: Tension tint clearance** (if hypothesis 3 applies). *For any* actor screen positions and any point, the clearance factor is in `[0, 1]`, is 0 within `r0` of an actor, is 1 at least `r1` from every actor, and the tinted alpha is never above the unmodified alpha. **Validates: Requirements 37.6, 37.9**
- **Property 57: The ring rule excludes every actor's pool** (applied in task 14.4; test `tests/game/render3d/frame-check/ring-excluded.test.ts`; it also covers every actor's disc by position, also under a blob). *For any* actor, ID frame and colour frame, the ring pixels counted by FC5 contain no pixel of any of the five `SPOTLIGHT_CLASSES` and none inside any actor's disc or pool footprint, and every other region pixel is kept; adding or removing another actor's pool pixels inside the ring does not change that actor's FC5 ratio; and a frame with no other pool in the ring gives the same `ratio`, `ringMean` and `ringP95` as the rule before the change. **Validates: Requirements 37.6, 37.17, 37.18**

### F6.10 Open questions for Forest (do not decide)

Decided and removed: which phases count for FC5 (only `playing`; Requirement 37.17) and the handling of another actor's pool (ring rule; Requirement 37.18).

1. **If the tension tint is the cause:** is it acceptable that the lime edge glow stops short of the characters (the design's choice), or should the glow itself be weaker or less bright? The second changes a cue Forest approved.
2. **The Low-tier catch beat, a look question only.** The flat grey wash leaves actor and ground almost the same grey at full wash (FC5 about 1.5 by my arithmetic; the in-play report measures it). This phase is excluded from FC5, so nothing needs fixing for the gate. Is the look acceptable for the catch beat and game over, or does Low need a luminance-keeping grey like High and Medium (a shader change in the vignette quad, no new call)?
3. **If the report shows brightening Franky is the cause:** any change to Franky's colours or rim is a proposal and waits for Forest (Requirement 37.7).

## Group G: characters really walk

Requirement 38. Forest (2026-11-18 20:48): "one key note the character hould literally walk not slide or just move the physics of walking is missing". Gate D-F5 also found `woody.reduceMotion` saved as true, which zeroes the pose. The group comes after F5 and F6 and before the castle (H). Render-only: the Sim, the planner, the MCP server and the maze are not touched. Every number marked "proposal" was a **default** that Forest could override at the G gate (Requirement 38.26); **Forest approved all of them by look on 2026-11-19 at 11:37 (approved by Forest 2026-11-19 11:37; Requirement 38.37 to 38.39)**. The CPU harnesses (G.8) are the evidence for Foot_Skate, contact and screen-pixel size; **the gait of each actor is signed off by browser look at the G gate**, where the orchestrator captures each gait for Forest.

**Decided (orchestrator, 2026-11-18; Requirement 4.4, 38.7, 38.11, 38.23 to 38.27).** (1) Reduce_Motion keeps a calmer walk at 0.4 times the leg and body amplitudes, tail and ears still; the Requirement 4.4 conflict is resolved (G.6). (2) Drac does not glide: he gets short legs and feet rigged under the cape hem that visibly step, with a body bob and the hem moving on each step (G.3, G.5, G.7). (3) Woody is a quadruped and Wolfy a digitigrade biped by his rig; the four-legged rule is in G.5a. (4) The heading limit stays 15 degrees per frame; there is no 30 degree limit (G.4). (5) Foot travel and bob are checked in screen pixels at the play camera (G.5b). (6) Gait sign-off is a browser look.

### G.1 What the code does today

Read from `game/render3d/`.

- **Rig.** `characters/rig.ts` `createActorRig` builds, per Form (`active`, `frightened`, `den`), **one merged body mesh**, one glow mesh (eyes, monsters only) and one outline mesh (`characters/build-geometry.ts` `buildForm` merges every part with `mergeGeometries`). Legs, ears and the tail are **not separate objects**. Each part's vertices carry `aRig = (kind, pivotA, pivotB)`, and the vertex shader `toon.ts` `RIGGED_GLSL` `rigged()` rotates them: kind `+1` and `-1` about the pivot in the local x-y plane by `uSwing` (leg A and leg B in antiphase), kind 2 (tail) about y by `uTail`, kind 3 (ear) about z by `uEar`. The three numbers live in one `RigUniforms` shared by the toon materials and `outline.ts`. The glow material (`MeshBasicMaterial`) has no rig shader. The through-wall silhouette mesh and the shadow depth material (`actor-silhouettes.ts`) use only the actor matrices, so they stay in the rest pose.
- **Per actor** (part lists in `characters/*.ts`):

| Actor | Legs in the part list | Rigged today |
|---|---|---|
| Woody | `legFrontLeft/Right`, `legBackLeft/Right`, one lathe each, `LEG_H` 6.8, hip at the top | yes, kind `+1` for front-left and back-right, `-1` for the other pair (already a diagonal trot), one piece, no knee |
| Wolfy | `thighX`, `shinX`, `footX` per hind leg (digitigrade, `LEG_HIP`, `LEG_JOINT`, `LEG_HOCK`), arms rigid | yes, all three parts of a leg share the hip pivot and swing as **one piece**, so the bends never flex |
| Drac | no legs: two coat panels `coatLeft/Right`, 19 m tall lathes | **no** |
| Mummie | `legLeft/Right`, one lathe each, 8.5 m | **no** |
| Franky | `legLeft/Right`, one lathe each, 7.2 m | **no** |

  **Rig check (decision 5).** Woody has four legs (`legFrontLeft/Right`, `legBackLeft/Right`; kind `+1` on front-left and back-right, `-1` on the other pair), so he is a **quadruped** with a diagonal trot. Wolfy has **two** rigged legs (`thighLeft/Right`, `shinLeft/Right`, `footLeft/Right`; kind `+1` left, `-1` right, both sharing `LEG_HIP`), and two arms (`armLeft/Right`, `ARM_PAW` at y 2.2 before the 0.818 squash) that hang to just above the ground and are not rigged. He is therefore a **digitigrade biped** with a hunched upper body, and his rig's leg order is left then right in antiphase. The arms are not contacts (the paw end is about 1.8 m above the ground after the squash), so they carry no Foot_Contact; they ride with the shoulder twist (G.12 question 5).
  Drac, Mummie and Franky are authored facing +z and turned by `frontYaw` (`rig.ts`), so `rigged()` rotating in the local x-y plane would swing them sideways. Today `uSwing` moves nothing on these three, so they slide with a bob and a lean only.
- **Pose code.** `characters/pose.ts` `actorPose` is driven by the sim tick (`sin(tick * w)`) for swing, bob, lean, tail and ear, and writes 0 for every field under Reduce_Motion. `characters/anim-rig.ts` `writePose` then overwrites the leg swing with `anim.ts` `runPose` (phase from `advanceTravel`, distance over `STRIDE_M x factor`, `STRIDE_M = 10` for every actor) and eases the `gait` blend with `stepGait` (tau 0.08 s). `inner.position.y = p.bob` (tick-driven, in model units, not scaled by the actor factor). `scene.ts` `updateScene` calls it after `smoothedActor` (position from `smooth-motion.ts` `stepMotion`: first-order follower, tau 0.05 s, snaps every frame under Reduce_Motion) and sets `inner.scale` to the screen-fit `factor` (`readability.ts` `actorScaleFactor`, 1 to 6.3 and different at every position).
- **Why they slide.** (1) Under Reduce_Motion every pose field is 0 and no distance is added. (2) Three of five actors have no rigged legs. (3) Legs are rigid pieces with no knee, so a foot cannot stay put while the body moves. (4) The swing amplitude follows speed up to `RUN_REF_SPEED = 20 m/s`, and every actor moves at 25 to 50 m/s (`config.ts`: Woody 50, Wolfy 45, Mummie 0.8 of that, frightened 25), so the amplitude is saturated and unrelated to the stride. (5) Bob is time-driven, not distance-driven. (6) `stepGait` takes 19% of the gap in the first 60 fps frame (`1 - exp(-1/60/0.08)`), above the 1/(0.15 x 60) = 11.1% bound in 38.6.
- **Draw calls.** The five rigs cost 14 calls in the main pass and 5 in the AO pass (`budget-model.ts` `ACTORS`). Everything above is inside those meshes. The present totals are High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023.

**Consequence for the design.** Legs are not separate objects, so there is nothing to transform from the CPU. They move in the vertex shader, which already exists. The plan extends that shader (joints, a knee, a hip abduction angle, a shoulder twist) and the per-vertex data, and adds no mesh object and no draw call. Drac's new legs are extra parts merged into his existing body, glow and outline meshes. Costs are in G.7.

### G.2 Architecture

A pure module `game/render3d/characters/gait/` computes a Walk_Pose from the actor's render motion each frame; a thin edge writes it into the rig. No Three.js in the pure files; nothing allocates per frame (typed arrays and numbers preallocated per actor).

```ts
// gait/walk-pose.ts
export type WalkInput = {
  stepM: number;        // world ground distance since the last frame (advanceTravel's step; -1 on a teleport or the first frame)
  dtSec: number;        // frame gap, as in anim-rig.ts (a gap over MAX_GAIT_DT_S holds the state)
  speedMps: number;     // smoothed render speed
  factor: number;       // inner scale; world = model x factor
  yaw: number;          // rendered yaw from stepMotion
  form: WolfyForm;      // "active" | "frightened" | "frightenedFlash" | "den"
  held: boolean;        // death beat or game over (isHeldScreen)
  reduceMotion: boolean;
  tick: number;         // sim tick: idle breathing only
};
export type WalkState = {   // one per actor, allocated at scene build
  phase: number;        // Gait_Phase in cycles, the existing Travel.cycles
  blend: number;        // moving blend [0, 1], eased
  liftGate: number;     // swing clearance gate [0, 1]
  lastYaw: number; turnRate: number; seen: boolean;
};
export type WalkPose = {    // one per actor, written in place
  limb: Float32Array;   // 4 limbs x [hip, knee, ankle, abduction] in radians, deltas from the rest pose
  bobY: number;         // inner.position.y, model units (negative = body lower)
  shiftZ: number;       // inner.position.z, model units
  pitch: number; roll: number;   // inner.rotation.z and .x
  twist: number;        // shoulders against hips, about the vertical axis
  secondary: number;    // wraps or hem lag, written to uEar (Mummie has no ears)
  contact: Uint8Array;  // per limb 1 = Foot_Contact (tests and the harness only)
};
export function stepWalkPose(s: WalkState, p: GaitProfile, i: WalkInput, out: WalkPose): void;
```

The pure files (each under 300 lines): `gait-profile.ts` (types and the table), `gait-phase.ts` (phase from distance, leg phases, contact windows), `foot-path.ts` (foot trajectory), `limb-ik.ts` (analytic IK), `body-motion.ts` (bob, shift, twist, lean, breathing, easing), `walk-pose.ts` (the orchestration above). The edge `gait/walk-apply.ts` writes `WalkPose` into the rig (`inner.position.set`, `inner.rotation`, the uniforms) and replaces `anim-rig.ts` `writePose` and `applyAnim`. `advanceTravel` and `Travel` stay (they are Property 17 and 18), with the stride taken from the profile instead of `STRIDE_M`.

### G.3 Foot planting

**Gait_Phase (38.3).** `phase += stepM / (strideModel x factor)`, from the same rendered positions the body uses. A step of 0 leaves it unchanged. A teleport (`stepM = -1`, over `MAX_STEP_M`) adds nothing and re-anchors every stance foot (a contact starts again; the harness does the same). The stride `S` is in model units and the world stride is `S x factor`, so cadence in cycles per second is `speed / (S x factor)` and **stride times cadence equals ground speed by construction** (38.4); the test checks the wiring through the follower smoothing, the snaps and the frightened form, not the algebra.

**Leg phases and contact windows (38.2, 38.23).** Each limb `k` has a phase offset. `u = frac(phase + offset)`. The foot is in Foot_Contact for `u < beta` (duty factor, 0.5 or more) and in swing for `u >= beta`. Two rules, by rig:
- **Two-legged actors (Wolfy, Drac, Mummie, Franky).** Offsets 0 and 0.5 in the rig's order (Wolfy: left leg kind `+1` at 0, right leg kind `-1` at 0.5; the others the same, left first). With `beta >= 0.5` the two swing windows never overlap, so at most one leg is in swing at a time (38.2).
- **Four-legged actors (Woody only).** The legs move as **diagonal pairs**: front-left and back-right at offset 0, front-right and back-left at offset 0.5, matching today's kind signs (38.23). The two legs of a pair always share one `u`. At least one foot is in Foot_Contact in every frame; the duty-factor arithmetic is in G.5a.

Wolfy's lope follows his rig's leg order (hind legs left then right, antiphase). His long stride, low body and larger bounce (G.5) make it a lope; the leg order is the same as for the other bipeds.

**Foot trajectory (hip frame, forward axis `a`, up axis `b`).**
- **Stance:** `a(u) = S x (beta/2 - u)`, `b = 0` (on the ground). The slope is exactly `-S` per cycle. Because the phase advances by the same distance the body moves, the foot's world position does not change on a straight path. **This is what keeps Foot_Skate within the tolerance:** the planted foot is not "solved to stay", it is placed by the same distance that moves the body, so its world drift is 0 by construction on a straight path, and the harness measures what is left (G.8).
- **Swing:** `s = (u - beta) / (1 - beta)`. `a(s)` is the cubic Hermite from `-beta S / 2` to `+beta S / 2` with both end slopes equal to the stance slope, so the foot lands and lifts at the ground speed (no stomp pop, world speed continuous). Lift `b(s) = clearance x sin^2(pi s)`, zero slope at both ends. The clearance is `Lmin + (Lc - Lmin) x liftGate`: a floor `Lmin = 0.03 L` (proposal, above the contact epsilon of `0.02 L`) and a gated part that eases in, so a foot that has started to swing is never counted as on the ground (G.5).
- **Body height.** The hip height is `h(phase) = min over stance legs of sqrt((sigma L)^2 - a_k^2)` (`sigma = 0.97`, proposal), softened with a small soft-minimum (`0.02 L`) so the bob has no corner. This is the vertical dip of a vault: the body drops when a foot is far ahead or behind, so no leg ever has to stretch beyond its length and **the IK never clamps** (a clamped leg would skate). The profile's `bounce` is added on top. The dip is the body bob required by 38.5; the bounce is the profile's own part.

**Two-bone IK (`limb-ik.ts`).** Given the hip, the thigh and shin lengths `L1`, `L2` (read from the part list, not hard-coded) and the foot target in the hip frame, the law of cosines gives the knee angle and the hip angle. The knee bends forward for Woody's front legs, Franky and Mummie, and the Wolfy hind leg has the third link: the foot link `L3` (hock to toe) keeps its rest angle while planted (flat on the toes) and tilts by a profile angle in swing, and the IK solves hip to hock. The IK works in the actor's `inner` frame: the module converts the world contact point to that frame **using the same bob, pitch and roll that it writes**, so lean and bob never move a planted foot (the inner origin is at ground level, so roll and pitch move the feet by less than `0.05 x bob`, covered by the harness).

**Turns: hip abduction.** A sagittal-only leg cannot follow a planted foot while the body yaws, because the foot's body-frame position gains a lateral part (`r x delta yaw`). Each limb has a fourth angle, abduction about the forward axis through the hip. The lateral target `z` gives `abduction = atan2(z, h)`, clamped to 0.5 rad (proposal), and the sagittal IK uses the foreshortened length. A stance foot that cannot be reached within the clamp is the only case that skates, and the harness reports it for a 90 degree turn at three speeds.

**Rest pose.** The geometry is authored with straight legs (the rest pose). All angles are deltas from it. A standing actor has all four angles 0.

**Authored frame.** Drac, Mummie and Franky are authored facing +z. The shader gets `uFwdZ` (0 for Woody and Wolfy, 1 for the others): the plane of the joint rotation is x-y when 0 and z-y when 1, and the abduction axis is the other horizontal axis. A uniform branch, no new program.

**Drac's legs and hem (38.10, 38.27; decision 4).** Drac does not glide. He gets two short legs under the cape: the hem is lifted to `HEM_Y = 4.0` m (the two coat panels are shortened by 4 m at the bottom, the panel width and the flare profile are kept, the total height stays 30 m), and each leg is a two-bone limb of `L = 4.0` m (thigh 2.0, shin 2.0, a dark narrow boot lathe merged into the shin) hanging from a hip at `y = 4.0` inside the coat. The feet are the contacts, with the same stance, swing and vault rules as every other biped (offsets 0 and 0.5, `beta` 0.5), so the feet step visibly below the hem. The two coat panels stay one-bone limbs about the waist pivot (`WAIST_Y = 12` m, approved by Forest 2026-11-19 11:37), but they are no longer contacts: each panel swings with the hip angle of the leg on its side at 0.5 times the amplitude and with `secondary` lag, a peak of 0.20 rad (approved by Forest 2026-11-19 11:37), so the hem moves on every step. The hem never reaches the ground (it hangs 4 m above it), so there is no hem contact to skate. Wraps (Mummie) are not contacts; they get the secondary lag below.

### G.4 Body motion, easing, turns

- **Bob, side shift, counter-swing (38.5).** Bob is the vault dip plus `bounce x (1 - cos(4 pi phase)) / 2`, **anchored so its peak is the rest height** (`bobY <= 0` always): the walk lowers the body and never lifts it above the frozen height, so the Footprint_Table heights and the silhouette tests are not exceeded (38.9). The bounce amplitudes in G.5 are scaled so that the bob is at least 1 px at the play camera (G.5b, 38.24, 38.25). Side shift is `shift x sin(2 pi phase)` on `inner.position.z`, one lateral swing per step. Counter-swing is the shoulders twisting against the hips: `twist x sin(2 pi phase + pi/2)`. The shader applies `uTwist x w(y)` about the vertical axis to every non-limb vertex, with `w(y) = smoothstep(yHip, yShoulder, y)` (the pelvis and legs stay put, the chest and head turn). This is a relative twist, hips fixed: it needs no lateral foot correction. The glow material gets the same chunk (otherwise the eyes would stay while the head turns), and `face-quads.ts` rotates its head anchor by the same angle at head height (a pure function of the pose). The side shift must stay small because a sagittal leg cannot cancel it: the lateral drift of a stance foot is the peak-to-peak shift `2 x shift x S`; `shift <= 0.015` keeps it at 0.03 S, 60% of the tolerance.
- **Easing (38.6).** `blend` moves to its target at a rate of `1 / 0.25 s` (proposal) and the output is `smoothstep(blend)`, so the largest per-frame change at 60 fps is `1.5 / (0.25 x 60) = 0.10`, under the 0.111 bound. It eases bob bounce, shift, twist, roll, pitch and breathing. **The legs are never blended.** A planted foot follows the stance rule at all times. At a stop the phase freezes (distance 0), both feet stay where they are (a foot in swing lowers vertically, because lift and floor go to 0 only at speed 0), and nothing slides. At a start the phase continues from where it froze, and the lift gate rises over the same 0.25 s; the floor `Lmin` lifts the swinging foot off the ground at once.
- **Death beat (38.19).** `held` frames give `stepM = 0` (`smoothedActor` returns the held position), so the phase freezes and every foot stays planted. The eased channels go to the stop pose in 0.25 s. Position is not touched.
- **Turn lean and twist (38.7).** `turnRate` is the smoothed yaw change per second from `h.motion[slot].yaw`. `roll = clamp(turnRate / 8 rad/s, -1, 1) x rollMax x blend` on `inner.rotation.x`, about the ground-level origin; the chase pitch (`anim.ts` `chaseLean`, up to 0.26 rad) stays as today. The module never writes the root yaw, so the heading limit is the existing one: `smooth-motion.ts` `MAX_YAW_RATE = 14.6 rad/s`, 14.0 degrees per frame at 60 fps (Requirement 23.3 bound: 15 degrees). The per-frame heading limit is the existing 15 degrees (Requirement 38.7, decided 2026-11-18); there is no other limit. The new test checks the root yaw step at most 15 degrees per frame and that the walk never writes the yaw.
- **Woody's slower turn at sharp corners (orchestrator decision 2026-11-19, Forest to see at the G gate).** At 14 degrees per frame Woody's planted diagonal pair is carried past the 0.5 rad abduction clamp before the other pair can step round a 90 degree junction (Foot_Skate 12.6 at slow speed, a frame with fewer than two feet down at normal speed). Renderer only (`turn-rate.ts` `yawRateCap`, passed to `smoothedActor` for slot 0): while Woody's drawn heading is more than 20 degrees from the sim facing, it turns at most **7 degrees per frame** (`WOODY_SHARP_YAW_RATE`); below 20 degrees the follower's own exponential step is already under 7 degrees, so arcs and small heading changes are never slowed. The monsters keep 14 degrees per frame; the sim, planner and sim positions are unchanged. Chosen from the Foot_Skate harness: 7 holds every junction contact within 0.05 x S x factor at 0.5 to 1.1 times his speed (worst 0.43) with two feet always down; 8 passes the three bands but fails at 0.7 times (1.08); 9 fails at 1.1 (1.31). Cost: his drawn facing lags the path by at most 83 degrees (at the corner frame; monsters 62 to 65) and stays more than 5 degrees off for at most 12 frames (200 ms; monsters 7), so a 90 degree turn settles in 206 ms and a U-turn in 423 ms, past the 150 ms of Requirement 23.5 and 6.1 for Woody only (`settleBound` in the Turn_Sample tests). The pure walk also changed for him: his re-plant frame is fixed in the world when a turning step begins, his look-ahead is 0.05 s, and a phase lift-off waits while the other pair is stepping.
- **Idle and den (38.17).** The body offset is `0.004 x height x sin(2 pi tick / 90)` (the existing `IDLE_PERIOD_TICKS`, proposal amplitude, at most 0.01 of the height), applied to `bobY`; no limb angle changes (all four 0 at rest, or the frozen stance after a stop). `den` Form: the same breathing.
- **Frightened (38.18).** The scurry uses `S / 1.3` for the stride (so cadence at the same speed is 1.3 times higher) and, because `stride x cadence = speed` by construction, the product stays the speed. The frightened and den Forms have stub legs (Wolfy frightened is a squat body, Franky and Mummie frightened legs are 3.6 and 2.6 m, Drac's frightened and den Forms get short under-hem stubs of the same kind), so they use their own leg lengths from the Form's part list and a profile row `frightened` with shorter clearance.

### G.5 Gait_Profile table (38.8)

All values were proposals and are **approved by Forest 2026-11-19 11:37**, including stride, duty factor `beta`, bounce, shift, twist, lift, roll, cadence, hem and wrap lag, and Reduce_Motion 0.4. The same approval covers Drac's 6 m hem and 3 m + 3 m legs (the table's earlier 4 m figures are superseded by the approved build), the reduced straight lean (pitch scales Woody 1, Wolfy 0.4, Drac 0.5, Mummie 0.4, Franky 0.6; hip-rise cap 1% of leg; full lean back at corners above 2 rad/s), the 0.124 rad idle knee flex, a legless frightened Wolfy (body-motion scurry), and Woody's 7° per frame at sharp corners (settle 206 ms for 90°, 423 ms for a U-turn). `S` is in model units (the world stride is `S x factor`). Leg length `L` is the hip height of the Form. Cadence is shown for ground speed `v` from `config.ts` and an assumed `factor` of 2; the harness uses the real factor. The five rows differ in the triple (stride, cadence, bounce), as 38.8 asks.

| Actor | Walk | Limbs (approved by Forest 2026-11-19 11:37) | `S` | `beta` | Bounce (x L) | Shift (x S) | Twist (rad) | Lift (x L) | Roll max (rad) | Cadence at `v`, factor 2 |
|---|---|---|---|---|---|---|---|---|---|---|
| Woody | Trot, diagonal pairs together | 4 legs, 2-bone each (`L` 6.8, split 3.4 and 3.4) | 9 | **0.55** (was 0.50, G.5a) | **0.05** (was 0.03, G.5b) | 0.012 | 0.10 | 0.14 | 0.10 | 2.8 Hz at 50 |
| Wolfy | Lope, long and low, hind legs left then right | 2 digitigrade hind legs, 3 links (3.0, 3.6, 2.1 after the 0.818 squash), arms ride the shoulders | 14 | 0.50 | 0.04 | 0.012 | 0.12 | 0.16 | 0.14 | 1.6 Hz at 45 |
| Drac | Stepping walk, menacing, hem swinging | 2 short two-bone legs under the hem (`L` 4.0, thigh 2.0 and shin 2.0), plus 2 coat panels swinging about the waist (limb slots 2 and 3, not contacts) | 8 | 0.50 | **0.17** (G.5b) | 0.008 | 0.05 | **0.25** | 0.06 | 2.8 Hz at 45 |
| Mummie | Stiff shuffle | 2 stiff 2-bone legs (`L` 8.5, 4.25 and 4.25), wraps lag | 7 | 0.50 | **0.095** (was 0.02, G.5b) | 0.012 | 0.14 | 0.04 | 0.04 | 2.6 Hz at 36 |
| Franky | Heavy plod, stomp | 2 two-bone legs (`L` 7.2, 3.6 and 3.6) | 10 | 0.58 | 0.06, skewed to a fast drop at touchdown | 0.012 | 0.12 | 0.10 | 0.05 | 2.25 Hz at 45 |

Changes from the first proposal are in bold. Drac's row is new: the old row (`S` 12, hem limbs from the waist, `L` 12, bounce 0.02) read him as a hem-only glide and is removed. His `S` is 8 so the stride suits 4 m legs (stride over leg length 2.0, against 1.3 for Woody and 2.2 for Wolfy), his lift is 0.25 `L` (1.0 m) so the boot clears the ground visibly, and his bounce is the new 0.17 `L` (G.5b). The triples (stride, cadence, bounce) still differ for all five: Woody (9, 2.8 Hz, 0.05), Wolfy (14, 1.6, 0.04), Drac (8, 2.8, 0.17), Mummie (7, 2.6, 0.095), Franky (10, 2.25, 0.06). Franky's `beta` of 0.58 leaves a double-support part and still keeps swing windows of 0.42, so at most one leg swings. The frightened row of each actor uses `S / 1.3`; Drac's frightened Form uses legs of the same kind in its own part list (G.7).

**Legs, hem and wraps (38.10, 38.27; decided).** From the part lists and the rig check in G.1: Woody (four legs), Wolfy (two hind legs), Mummie and Franky have legs in the active Form; **Drac gets short legs and feet under the hem** (G.3), so every actor has feet and Foot_Skate is measured on feet only. Drac's coat panels and Mummie's wraps (`wrapLeft`, `wrapRight`) are not contacts: they move with the step (the panels with 0.5 times the hip angle, the wraps with lag) through `secondary`, and carry no Foot_Skate requirement.

**Shape language kept (38.9).** No part changes size, height or build; leg splits keep the same lathe silhouette (two lathes with the same radius profile and a round joint). Walk amplitudes stay below the silhouette, footprint and FC5 limits, which G.8 checks with the pose at peak.

### G.5a Four-legged rule: duty-factor arithmetic (38.23)

Woody is the only four-legged actor (G.1 rig check). Wolfy is a digitigrade biped, so the two-legged rule applies to him with his rig's leg order (G.3). With `u_k = frac(phase + o_k)` a leg is in contact for `u_k < beta` and in swing for `u_k >= beta`.

- **Pairs.** Front-left and back-right share offset 0; front-right and back-left share offset 0.5. Call them pair A and pair B. The two legs of a pair have the same `u`, so they are in contact or in swing together (the diagonal trot).
- **Never all four in swing.** Write `p = frac(phase)`. Pair A swings for `p` in `[beta, 1)`. Pair B swings when `frac(p + 0.5)` is in `[beta, 1)`. If `p < 0.5`, `frac(p + 0.5) = p + 0.5`, which is at least `beta` only when `p >= beta - 0.5`, but then `p` would have to be in `[beta, 1)` and below 0.5, and `beta >= 0.5` makes that empty. If `p >= 0.5`, `frac(p + 0.5) = p - 0.5`, which is at least `beta` only when `p >= beta + 0.5 >= 1`, which is impossible. So **for any `beta >= 0.5`, no phase has both pairs in swing**, and at least one pair (two feet) is always in Foot_Contact. For `beta < 0.5` the interval `[beta, 0.5)` has all four feet off the ground, so `beta >= 0.5` is the condition, and it is necessary as well as sufficient.
- **Woody's number.** `beta = 0.55` (the first proposal was 0.50, which meets the condition with no margin: the pairs hand over at exactly one phase point). Pair A is in contact for `p` in `[0, 0.55)`. Pair B is in contact for `frac(p + 0.5) < 0.55`, that is `p` in `[0.5, 1)` and `[0, 0.05)`. Feet in contact: 4 for `p` in `[0, 0.05)`, 2 for `[0.05, 0.5)`, 4 for `[0.5, 0.55)`, 2 for `[0.55, 1)`. The minimum is **2 feet, never 0**, and both pairs are down for 0.10 of the cycle. The swing window is `1 - 0.55 = 0.45`.
- **Margin in frames.** At Woody's normal speed (50 m/s, factor 2) the cadence is 2.8 Hz, 0.047 cycles per frame at 60 fps, so the 0.05 overlap at each hand-over is about one frame. The guarantee is exact for any speed, because the phase is distance-driven and `beta` does not change; the margin only absorbs rounding in `frac`. The CPU harness measures contact with the model's own flag and with the geometric test (foot height at most `0.02 L`); a stance foot has height 0, so the model flag is a subset of the geometric one and the geometric count is never lower.
- **Bipeds.** Offsets 0 and 0.5 with `beta >= 0.5` (Wolfy, Drac, Mummie 0.50; Franky 0.58) give the same result per leg: at most one leg in swing, and at least one foot in contact in every frame. Franky has double support for `0.58 - 0.5 = 0.08` of the cycle in each half.
- **Stops.** At a stop the phase freezes (G.4). A pair in swing lowers vertically to the ground, and the other pair stays planted, so the rule holds at speed 0 too.

### G.5b Readability at the play camera (38.24, 38.25)

Setup: Portrait_Viewport 1080 x 1729, DPR 1, characters about 30 to 40 px tall, camera about 50 degrees from vertical (`look-and-feel.md`; the test reads the real pose, not 50). The estimate takes the **low end, 30 px tall**, so it is the worst case of the band. A vertical model unit of an actor of height `H` is `k_v = 30 / H` px (the actor factor is already inside this, since the projected height is what is 30 px). A ground unit along the screen x axis is `k_v / sin 50 = 1.305 k_v` px, and along the screen y axis (north-south streets, the worst case) `k_v / tan 50 = 0.839 k_v` px. At 40 px tall every number is 1.33 times larger.

Foot travel is the distance the planted foot moves relative to the hip during one stance, `beta x S` model units along the heading. Bob is the peak-to-peak of `bobY`, that is the vault dip `sigma L - sqrt((sigma L)^2 - a_max^2)` (`sigma = 0.97`, `a_max = beta S / 2`) plus the bounce.

| Actor | `H` | `k_v` | `beta x S` (model) | Foot travel, N-S / E-W (px) | Dip (model) | Bounce, before > after (model) | Bob, before > after (px) |
|---|---|---|---|---|---|---|---|
| Woody | 20 | 1.50 | 4.95 | 6.2 / 9.7 | 0.48 | 0.20 > 0.34 | 0.90 > **1.23** |
| Wolfy | 18 | 1.67 | 7.0 | 9.8 / 15.2 | 1.06 | 0.26 (kept) | **2.2** |
| Drac | 30 | 1.00 | 4.0 | 3.4 / 5.2 | 0.56 | 0.08 (0.02 `L` of the first proposal, applied to the new legs) > 0.68 | 0.64 > **1.24** |
| Mummie | 25 | 1.20 | 3.5 | 3.5 / 5.5 | 0.19 | 0.17 > 0.81 | 0.43 > **1.20** |
| Franky | 20 | 1.50 | 5.8 | 7.3 / 11.4 | 0.63 | 0.43 (kept) | **1.59** |

Arithmetic for the dip: Woody `sigma L = 6.60`, `a_max = 2.475`, `sqrt(43.5 - 6.13) = 6.11`, dip 0.48. Wolfy `L = 6.5`, `sigma L = 6.31`, `a_max = 3.5`, dip 1.06. Drac `L = 4.0`, `sigma L = 3.88`, `a_max = 2.0`, dip 0.56. Mummie `L = 8.5`, `sigma L = 8.25`, `a_max = 1.75`, dip 0.19. Franky `L = 7.2`, `sigma L = 6.98`, `a_max = 2.9`, dip 0.63.

**Finding and scaling (38.24).** Foot travel is already at least 3.4 px, 1.7 times the 2 px floor, for every actor, so the strides stay as they are; they cannot be scaled freely anyway, because stride times cadence equals ground speed by construction (38.4). Bob is below the 1 px floor for three actors with the first proposal (Woody 0.90 at the first proposal's `beta` 0.50, Mummie 0.43, and the new Drac legs 0.64), so the **bounce is the scaled amplitude**: Woody `0.03 L` to `0.05 L`, Mummie `0.02 L` to `0.095 L`, Drac `0.17 L` (G.5 table). The design target is a bob of at least 1.2 px at 30 px tall (a 20% margin over the floor), so the CPU floor of 1 px holds across the position-dependent actor factor. The body only moves down from its rest height (G.4), so no height, footprint or silhouette limit is raised; the largest bob is 4% to 7% of an actor's height (Wolfy 7%, kept from the first proposal). The silhouettes, FC5 and the budgets are re-checked with the pose at peak (G.8). The hem sway of Drac adds about 8 m x 0.20 rad = 1.6 model units at the hem, 1.3 to 2.1 px on screen.

**Reduce_Motion.** The floors apply to the normal walk. Under Reduce_Motion the bob is 0.4 times (0.5 px for Woody, for example), which is the calmer walk Forest asked for (G.6); the test asserts the 0.4 ratio there, not the pixel floor. Foot travel is not scaled (the stride is unchanged), so it still meets 2 px.

**Test (38.25).** `tests/game/render3d/characters/gait/screen-px.test.ts` computes both numbers from the real camera: on Gaslamp at the Portrait_Viewport it takes the real `fitCamera` pose, and for every junction and every actor the real `actorScaleFactor`, projects with `projectToCanvas` the hip-frame foot positions at `+beta S / 2` and `-beta S / 2` (for the four axis headings) and the hip at the highest and lowest `bobY` of a cycle, and asserts the minimum foot travel is at least 2 px and the minimum bob at least 1 px. It records the actor's projected height with each sample. Where the footprint cap makes an actor shorter than 30 px, the sample is still measured as is; a failure lists the position, the actor and the numbers, and the bounce in the Gait_Profile is raised (foot travel cannot be raised, so a foot-travel failure is reported to the orchestrator, not tuned away).

### G.6 Reduce_Motion (38.11, 38.12)

Today every field is 0 and no distance is added. **Decided (Requirement 4.4 and 38.11, orchestrator 2026-11-18): the legs and the body run a calmer walk at 0.4 times the normal amplitudes, with the tail and ears still.** In the new module Reduce_Motion only scales the **eased channels**: lift above the floor, bounce, shift, twist, roll and breathing are multiplied by 0.4. The stride, the phase and the stance rule are the same, so planted feet and cadence do not change. The vault dip is geometric and cannot be scaled without breaking the reach, so under Reduce_Motion the body height is `hMin + 0.4 x (hVault(phase) - hMin)`, where `hMin` is the lowest vault height. That is never above `hVault`, so every foot stays reachable, the vertical bob amplitude is exactly 0.4 times the normal one, and the knees flex a little more (a calmer, lower body). `stepMotion` already snaps the position and yaw every frame under Reduce_Motion, and the walk uses those rendered positions, so Foot_Skate holds. The module has no camera or screen output; `death-beat.ts` `cameraNudge` is already 0, no shake, flash or particle is added.

Requirement 4 criterion 4 now says the same as 38.11 (the conflict is resolved). The legs and body follow the 0.4 walk; `pose.ts` keeps its zero for the tail and ear flop under Reduce_Motion (`uTail` and `uEar` stay 0), and Drac's hem sway and Mummie's wrap lag (`secondary`) are scaled by 0.4 like the body. The CPU test for the ratio is in G.8 (Property 54), and the four-legged and biped contact rules (G.5a) are the same under Reduce_Motion because `beta` and the phase are unchanged.

### G.7 Rendering cost (38.15, 38.16)

**No new mesh, material, draw call or pass.** Legs are merged into the per-Form body mesh and move per vertex. The change:

- **Per-vertex data.** `parts.ts` `RigKind` gains limb kinds (the limb slot 0 to 3 and the segment: thigh, shin, foot, or hem) instead of `+1` and `-1`; `CharPart.rig` gains the knee and ankle pivots. `build-geometry.ts` `buildPart` writes a second attribute `aLimb` (vec4: knee x, knee y, ankle x, ankle y; zeros for non-limb parts) because `mergeGeometries` needs the same attributes on every part. Cost: 16 bytes per vertex, about 100 KB across all Forms (estimate).
- **Shader.** `toon.ts` `RIGGED_GLSL` evaluates the chain for limb vertices: thigh `p' = hip + R(q.hip) (p - hip)`; shin and foot nested rotations at the knee and the ankle; then the abduction about the forward axis through the hip. Uniforms: `uLimb[4]` (vec4), `uTwist`, `uTwistY` (vec2), `uFwdZ`. About 30 ALU per limb vertex, a few hundred limb vertices per actor, so negligible. The same chunk is used by `outline.ts` (`rigged(position)` already) and the glow material (new `onBeforeCompile`, a second small program). `TOON_CACHE_KEY` becomes `char-toon-rigged-v2`. Drac's coat panels use a hem kind (a one-bone swing about the waist) in the same chunk, driven by `uLimb` slots 2 and 3.
- **Geometry.** Woody's four legs, Mummie's two and Franky's two active-Form legs are each split into thigh and shin lathes at the knee, with the existing round profile ends so the joint looks round. Wolfy already has thigh, shin and foot parts. **Drac gains two new legs** (decision 4): per leg a thigh lathe, a shin lathe and a boot lathe (about 100 triangles each at 16 radial segments and 3 profile segments, so about 300 per leg), hung from a hip at `y = 4.0` and rigged as limb slots 0 and 1; his two coat panels become limb slots 2 and 3 (hem swing, not contacts) and are shortened by 4 m at the bottom (a small saving, not counted). The frightened and den Forms of Drac get stub legs of the same kind from their own part lists, and only one Form is drawn at a time, so the estimate counts one. The limb slot count stays four (`uLimb[4]`), so no extra uniform is needed.
- **Triangle estimate (to be recomputed by the task).** The first estimate was about +900 body and +900 outline hull triangles over the other four actors (the leg splits), so main pass +1,800 and the AO pass (High only) +900. Drac's new legs add 2 x 300 = +600 body and +600 outline hull, so main pass +1,200 and AO +600. Totals: main pass +3,000 and AO +1,500 over today's numbers.

| Tier | Before (calls / triangles) | After, committed bound | After, estimate |
|---|---|---|---|
| High | 79 / 189,824 | 79 / at most 196,000 | 79 / about 194,300 (189,824 + 3,000 + 1,500) |
| Medium | 64 / 161,339 | 64 / at most 166,000 | 64 / about 164,300 (161,339 + 3,000) |
| Low | 36 / 93,023 | 36 / at most 98,000 | 36 / about 96,000 (93,023 + 3,000) |

Calls are unchanged, triangles stay far under 250,000 (the largest, High, is about 55,700 below it), and High stays at 79 of 80 calls. A budget test pins the new exact totals after measuring; if any tier would pass 80 calls or 250,000 triangles the task stops and reports.

- **Shadows and through-wall outline** use the rest pose (`actor-silhouettes.ts`). Legs not moving in the shadow is the existing behaviour and is acceptable at this scale; listed as G.12 question 2.
- **CPU.** Five actors, at most four limbs each, two trig pairs per limb: far below 0.05 ms per frame. `WalkState` and `WalkPose` are preallocated; `stepWalkPose` takes numbers and a typed array, creates no object and no closure (checked by the existing `no-alloc.test.ts` construction counter). The existing per-frame allocations in `smoothedActor` and `stepMotion` are outside the Walk_Pose and are not changed here.
- **Scene build time.** The extra attribute and about 14 more lathes (8 leg splits and 6 for Drac's legs) add a few ms to `buildScene`, far under the 1,500 ms test ceiling.

### G.8 Testing (38.20 to 38.22)

New and changed tests (Vitest and fast-check, at least 100 runs per property; tag `Feature: characters-feel-world, Property N: ...`):

- **CPU foot-skate harness** `tests/support/walk-harness.ts`. For an actor, a path (straight, a 90 degree junction arc, a U-turn, a start from standstill, a stop) and a speed, it steps the real `follower` (`stepMotion`), `advanceTravel`, `stepWalkPose` and a forward-kinematics mirror of the shader (`tests/support/rigged-cpu.ts`, the same chain as the GLSL) at 60 fps, and measures for each limb the world drift of the foot between touchdown and lift-off (a foot is in contact when its height is at most `0.02 L`; a teleport frame starts a new contact). `tests/game/render3d/characters/gait/foot-skate.test.ts` runs it for every actor at slow (about 0.5 of normal), normal and fast (about 1.1 of normal, and the frightened speed) and asserts a drift of at most `0.05 x S x factor` on straight paths, arcs and starts, and under Reduce_Motion. Drac's contacts are his two feet (there is no hem contact).
- **Cadence** `tests/.../gait/cadence.prop.test.ts`: for any speed the sim can produce (normal, frightened, power-up chase, Franky charge) and any factor from 1 to 6.3, measured `stride x cadence` equals the speed within 5% (and the frightened stride is the normal stride over 1.3).
- **Alternation and knee** `legs.prop.test.ts`: for any phase, at most one biped leg is in swing; the knee angle of each leg peaks while its foot is off the ground.
- **IK** `limb-ik.prop.test.ts`: forward kinematics of the IK result equals the target for any reachable target (round trip, 1e-9), the reach never clamps over a full cycle at every Form and profile, and the angles stay finite.
- **Body motion** `body-motion.prop.test.ts`: over one cycle bob (never above the rest height), shift and twist reach their profile peak and are non-zero for every actor; the per-frame change of every eased channel is at most `1 / (0.15 x 60)` of full amplitude for any start and stop schedule at 60 fps; idle breathing is at most 0.01 of the height and moves no limb; the Reduce_Motion amplitude of each eased channel is 0.4 times the normal one at the same input.
- **Turns** `turn.prop.test.ts` (reuses the Turn_Sample generator of `gait-turns.prop.test.ts` and `turn-smoothness.prop.test.ts`): the root yaw step is at most 15 degrees per frame and the pose never writes the yaw.
- **Four-legged contact** `contact.prop.test.ts`: for any phase, speed, factor, form and Reduce_Motion setting, Woody has at least two feet (one diagonal pair) in Foot_Contact, never zero; the two legs of a diagonal pair have equal `u` and equal contact state; the pairs are offset by 0.5; every profile has `beta >= 0.5`; and for a synthetic `beta < 0.5` the same function finds a phase with no foot down (so the test would catch a bad table). Wolfy's legs follow the rig order (left kind `+1` at offset 0, right kind `-1` at 0.5), and every biped has at most one leg in swing and at least one foot in contact in every frame (Property 58).
- **Screen pixels** `screen-px.test.ts` (G.5b): the minimum foot travel over every junction and actor at the Portrait_Viewport is at least 2 px and the minimum bob at least 1 px (Property 59).
- **Drac's legs** `drac-legs.test.ts`: Drac has two foot contacts and no hem contact; the hem never goes below `HEM_Y`; the coat panels swing with the leg on their side; the Footprint_Table value of Drac is unchanged or the change and the previous value are recorded.
- **Determinism and sim independence:** the same input gives a bit-identical `WalkPose`; `game/sim` does not import `game/render3d` (the existing import test); a seeded sim replay gives the same states with the pose on and off.
- **Shape language with the pose at peak:** `tests/support/rigged-cpu.ts` poses the geometry at the peak of each channel; the silhouette IoU (`shape-language.test.ts`), the footprint table (`footprint-table.test.ts`) and the FC5 model (`fc5-tiers.test.ts`) tests run on the posed geometry as well as on the rest pose.
- **Live path** (`scene-live-path.test.ts` style, real `buildScene` on Gaslamp): every actor has a `WalkState` and a `WalkPose`; after updates with growing distance the phase and the limb angles change; a held screen freezes the phase; Reduce_Motion gives 0.4 times the amplitude and a non-frozen phase.
- **Budget:** the per-tier calls and triangles are pinned after measuring (`faces-readability.test.ts` and `scene-budget.test.ts` pins updated on purpose, old and new values in the task report); the no-alloc test covers `stepWalkPose`.
- **Updated on purpose:** `anim.test.ts`, `anim.prop.test.ts`, `pose.test.ts` (swing, bob and lean leave `pose.ts`), `gait.prop.test.ts` and `gait-turns.prop.test.ts` (stride per actor instead of `STRIDE_M`), and `rig-hashes.test.ts` (the part lists change: new hashes recorded with the old ones, as for earlier changes).

### G.9 Properties for this group

- **Property 49: Gait_Phase follows distance with a per-actor stride.** *For any* polyline path, actor, form, factor and two frame rates, the phase after the path equals the path length over `S x factor` within 1e-6 cycles; a frame with zero distance leaves it unchanged; a step over `MAX_STEP_M` adds nothing. **Validates: Requirements 38.3**
- **Property 50: Stride times cadence equals ground speed.** *For any* actor, form, speed in the sim's range and factor, `S x factor x cadence` is within 5% of the speed, and the frightened stride is the normal stride divided by 1.3. **Validates: Requirements 38.4, 38.18**
- **Property 51: Legs alternate and the knee peaks off the ground.** *For any* phase, at most one leg of a two-legged actor (Wolfy, Drac, Mummie, Franky) is in swing, and over a cycle each leg's knee angle is at its maximum while its foot is off the ground. **Validates: Requirements 38.2, 38.27**
- **Property 52: IK reaches and round-trips.** *For any* reachable foot target, forward kinematics of the IK angles equals the target within 1e-9, and over a full cycle the reach never clamps. **Validates: Requirements 38.1, 38.2**
- **Property 53: Foot_Skate is within tolerance.** *For any* actor, form, speed in the three bands, path (straight, arc, junction turn, start, stop) and Reduce_Motion setting, the world drift of a foot (Drac's included, with no hem contact) during one contact is at most `0.05 x S x factor`. **Validates: Requirements 38.1, 38.10, 38.11, 38.27**
- **Property 54: Body motion channels, easing and idle bounds.** *For any* actor, over one cycle bob, shift and twist reach non-zero profile peaks; *for any* start and stop schedule at 60 fps, no eased channel changes by more than `1 / (0.15 x 60)` of its amplitude per frame; idle and den breathing is at most 0.01 of the height with no limb movement; and under Reduce_Motion every eased amplitude is 0.4 times the normal one. **Validates: Requirements 38.5, 38.6, 38.11, 38.17, 38.19**
- **Property 55: Turn lean stays inside the heading limits.** *For any* Turn_Sample, the walk never changes the root yaw, and the root yaw step is at most 15 degrees per frame. **Validates: Requirements 38.7**
- **Property 56: The Walk_Pose is deterministic, allocation-free and independent of the sim.** *For any* input sequence, two runs give bit-identical poses, `stepWalkPose` allocates nothing, and a seeded sim run gives the same states with the pose enabled and disabled. **Validates: Requirements 38.13, 38.14, 38.16**
- **Property 58: A foot is always down, and Woody trots in diagonal pairs.** *For any* phase, speed, factor, form and Reduce_Motion setting, every actor has at least one foot in Foot_Contact; Woody has a full diagonal pair (two feet) down, and the two legs of a diagonal pair always share their contact state; every Gait_Profile has `beta >= 0.5`; and Wolfy's legs run in his rig order (left at offset 0, right at 0.5). **Validates: Requirements 38.2, 38.23**
- **Property 59: The walk is visible at the play camera.** *For any* actor and any junction of the Gaslamp maze at the Portrait_Viewport (1080 x 1729, DPR 1), the projected foot travel of the walk is at least 2 px and the projected bob (peak-to-peak) at least 1 px, with the real camera fit and the real actor factor. **Validates: Requirements 38.24, 38.25**

### G.10 Order of work

G1 pure module and the CPU harness first (profile table, phase, foot path, IK, body motion, `stepWalkPose`, all tests with no shader). G2 data and shader (part splits and rig kinds, `aLimb`, `RIGGED_GLSL`, glow material, face anchor twist, `rigged-cpu.ts`, hashes, budget). G3 wiring (`walk-apply.ts` in `scene.ts`, replace `writePose` and `applyAnim`, Reduce_Motion, held screens, the old tests updated). G4 checks (silhouette, footprint, FC5 with the pose at peak, live-path, no-alloc, frame-check on the three tiers). Browser gate G: the orchestrator watches Woody and each monster walk at the three tiers, with and without Reduce_Motion, and reads FC1 to FC5 and F4 and the frame time; the CPU harnesses are the evidence for Foot_Skate, contact and screen-pixel size, and **the browser look is the sign-off for each actor's gait** (Requirement 38.26): the orchestrator captures each gait for Forest at the play camera, the Gait_Profile numbers in G.5 are the defaults, and Forest may override any of them. G1 also covers Drac's new legs in the part list (so the pure harness has his limbs), G2 the leg parts and the shortened coat panels.

### G.11 Risks

1. **GLSL and the CPU mirror can disagree.** Vitest cannot run the shader. Mitigation: one list of joint constants feeds both; a string test pins the GLSL; the browser gate looks at planted feet; a dev hook can read back the posed vertex of a toe to compare with the mirror (not a unit test).
2. **Start-up skate.** A foot already in swing when an actor starts from standstill travels near the ground for a few frames. The floor clearance `Lmin` keeps it off the ground (not Foot_Contact), but if the harness shows a contact starting inside 0.1 s with drift over the tolerance, the fallback is a step-off rule: the first swing waits until the distance since the start is at least `0.1 S`.
3. **Sharp junction turns** may exceed the abduction clamp (0.5 rad); the harness reports the 90 degree and U-turn cases, and the clamp is the number to move. Woody's 7° per frame at sharp corners (settle 206 ms for 90°, 423 ms for a U-turn) is approved by Forest 2026-11-19 11:37.
4. **Geometry hashes move.** The part lists change, so `rig-hashes.test.ts` hashes change on purpose; old and new values go in the task report.
5. **Head and glow twist.** The glow material and the face anchor must share the twist or the eyes and face would lag the head; covered by a live-path test that compares the anchor with the head vertex of the CPU mirror.
6. **Factor changes per frame.** `inner.scale` changes as the actor crosses the screen, so the model-to-world conversion differs per frame; the module uses the current factor each frame and the harness uses the real factor stream.
7. **Drac's raised hem.** Lifting the hem 4 m and adding two dark legs changes his lower silhouette. The flare profile and panel width are kept, so the footprint should hold, but the silhouette IoU, `footprint-table.test.ts` and the FC5 model are re-run with the new part list; the change and the previous frozen value go in the task report.
8. **Screen size varies.** The pixel estimates use 30 px tall, the low end of the band. Where the footprint cap makes an actor smaller, the real minimum from `screen-px.test.ts` decides; foot travel cannot be scaled without changing the stride and cadence relation, so a foot-travel failure goes to the orchestrator.

### G.12 Open questions for Forest (do not decide)

Decided and removed: the Reduce_Motion conflict (0.4 walk, Requirement 4.4 and 38.11), Drac as hem-only (he has legs and feet, 38.27), the gait sign-off (browser look at the G gate, 38.26) and the 30 degree turn limit (only the 15 degree limit exists).

1. **ANSWERED: approved by Forest 2026-11-19 11:37 (no override).** The proposed numbers were defaults that Forest could override at the G gate (Requirement open question 1; 38.26; recorded in 38.37 to 38.39). This covers Foot_Skate 0.05 x S, 5% on stride times cadence, 0.25 s easing, Reduce_Motion 0.4, idle 0.01 of height, frightened 1.3, the minimum screen-pixel foot travel (2 px) and bob (1 px), every number in the G.5 table including the scaled bounces, and Drac's new proportions (hem lifted 4 m, legs 4 m long, boots, hem swing 0.20 rad). It is not a blocker.
2. **ANSWERED: approved by Forest 2026-11-19 11:37.** Shadows and the through-wall outline stay in the rest pose.
3. **ANSWERED: approved by Forest 2026-11-19 11:37.** Arms. Wolfy's and Franky's arms ride with the shoulder twist and do not swing on their own (no arm counter-swing), and Wolfy's paws hang about 1.8 m above the ground without touching it.
4. **The stored `woody.reduceMotion` default** (Requirement open question 2) is unchanged by this design and stays open.
5. **Also approved by Forest 2026-11-19 11:37:** the 0.124 rad idle knee flex; the legless frightened Wolfy (body-motion scurry); keeping the painted Franky face (Wolfy–Franky distinctness passes on pattern only); the Reduce_Motion 90° yaw snap with re-plant; `WOODY_SPEED` 51; the portal tolerances; the chase 10th-percentile drop with the portal; the current wording of Requirement 29.6; and the 1.15 head ratio.

## Group H: castle (carried over, shortened)

All render-only. The sim treats a monster as being at `maze.den` in den form for the whole leap and return; `maze.den` is used directly as the Den_Entry. The Maze type, generator and serialiser are not touched.

- **`castle/castle-mesh.ts`:** `buildCastle(seed)` returns one merged mesh (keep, two flanking towers with conical caps, battlements) of at most 4,000 triangles, plus a bloom proxy sphere. Falls back to a 1-triangle mesh if the merge fails.
- **`castle/castle-placement.ts`:** `castlePlacement(maze, slabBox, seed)` returns `{ position, denEntryScene, leapHeight }`. **Gate H rule B3 (orchestrator decision 2026-11-24 under Forest's standing approval, gate H; supersedes the earlier "80 m outward from `maze.den`'s projection" rule and its hash32 jitter):** the castle sits on the den's flank: west if `den.x` is left of the slab centre, else east; x = minX − 20 m (west) or maxX + 20 m (east), z = minZ + 0.25 × slab depth, y = 94 m (`max(90, 59 + 35)`). Deterministic, pure, computed at build time from the maze and slab box, still off the slab (Property 12 holds). **Scale rule:** a castle scale s = clamp(slab size ÷ Gaslamp slab size, lower bound chosen by the implementation so that map size kept ≥ 0.94, 1) is applied to the castle geometry, bloom geometry, `leapHeight` offset and the 20 m outward offset; s is exactly 1 on Gaslamp and never above 1. `leapHeight` = castle y + `LEAP_HOP_M` (40 m; was 15 m; orchestrator decision 2026-11-24 under Forest's standing approval, gate H), so P = 134 m on Gaslamp. For a degenerate maze (no junctions, `den` missing) it returns a default sky position above the slab centre.
- **Camera framing (orchestrator decision 2026-11-24 under Forest's standing approval, gate H, Req 18.12 to 18.15):** the eight corners of the (scaled) castle bounding box are added to the camera fit points (`framePoints`), so the castle is fully on screen at 1080×1785, 1920×1080, 1280×720 and 1536×864 and at any portrait or landscape viewport. Tilt stays 35° from vertical. Map size kept = slab-only camera distance ÷ slab-plus-castle camera distance, target ≥ 0.94 at the four viewports on Gaslamp only (asserted); for `syn4x5` and `syn6x3` the ratio is reported (logged by the test), not asserted, because with the castle base fixed at y = 94 small mazes cannot reach 0.94 at any castle scale (best 80.8% and 64.9% at scale 0.2). The castle keep stays off the slab; the towers may overhang the slab edge in plan, provided the castle hides no street, junction or treat at the four viewports on Gaslamp (Req 18.15). This extends the frame-points text of visual-city-shape (8.1, 8.2) and visual-gothic-tracking (3.7, 3.8); those specs are not edited here.
- **`castle/castle-state.ts`:** `stepCastleState` and `castleUniforms` for the `hidden`, `idle` (opacity 0.4 (Forest, 2026-11-24); was 0.25) and `active` (opacity 1, glow ramps over 20 ticks) states; back to idle 120 ticks after the last leap.
- **`castle/leap-arc.ts`:** `leapPosition(start, end, peakY, t)` (x and z linear in t; y is one peak-through parabola: P = max(peakY, start.y, end.y), a = sqrt(P - start.y), b = sqrt(P - end.y), t* = a / (a + b), y(t) = P - (a + b)^2 (t - t*)^2, so max y = P at t*; orchestrator decision 2026-11-24), `leapT(startTick, currentTick, duration)`, 60 ticks for a leap and 90 for a return. **Gate H (orchestrator decision 2026-11-24 under Forest's standing approval):** the leap (castle to Den_Entry) keeps x and z linear in t; the return flight (street junction to castle) uses an eased horizontal profile x, z = start + (end − start) · t^p with p ≈ 2.3 (exact value picked and recorded by the task) and the same peak-through parabola for y, with P = castle y + `LEAP_HOP_M` (40). Durations unchanged. Under Reduce_Motion `leapT` returns 1.
- **Leap timing decision (orchestrator, 2026-11-24): the leap lands at release and is render-only.** In the sim (`game/sim/release.ts`, `catches.ts`), the tick a monster's `released` flips true it starts planning and moving from `maze.den`, and `resolveCatches` can catch it. A leap that started at release would show the monster in the air while the sim monster already walks and is catchable. So the renderer starts the 60-tick Leap_Arc 60 ticks BEFORE the scheduled release; the monster lands exactly as `released` flips true. No sim change; release timing and its tests are unchanged.
  - **Prediction (pure, `predictReleaseTick(state, config, i)` in `castle/leap-arc.ts`):** for a monster not yet released, the release happens on the first tick `t >= now` where grace is 0, `denWait` is 0 and `releaseClock >= releaseAt(config, i)`. With `timers.grace` ticks of grace left, `denWait` ticks left and `releaseClock` now, and assuming the clock advances one per tick once grace is over: `releaseTick = now + max(grace, denWait, max(0, releaseAt(config, i) - releaseClock))`. Check the exact clock behaviour against `release.ts` when writing the helper, and make the test compare with a real sim run.
  - **Arc window:** `startTick = releaseTick - LEAP_DURATION_TICKS`; `leapT(startTick, currentTick, LEAP_DURATION_TICKS)` reaches 1 at `releaseTick`. If `releaseTick - now < LEAP_DURATION_TICKS` (pause, reset mid-countdown), the arc runs over the remaining ticks only (shortened), or the monster appears at the Den_Entry directly when 0 remain. The arc is never drawn once `released` is true.
  - **Timing check:** Grace 120 ticks, Release_Interval 120 ticks, Den_Wait 180 ticks. After a catch the return flight (90) plus the leap (60) is 150 ticks, which fits inside Den_Wait (180). If a changed config makes them not fit, the return flight is shortened. The first-round leaps (index 0 releases at tick 120 after Grace) also fit: the first arc starts at tick 60.
  - **Return:** the return flight starts at the catch and the following leap ends at Den_Wait expiry (the same release tick rule, since the monster is released again when `denWait` reaches 0 and the clock allows).
- **`castle/intro-prompt.ts`:** original taglines per monster (Wolfy "The hunger never sleeps.", Drac "He comes for the warmth in your veins.", Mummie "She counts your steps.", Franky "Built from the best parts."), full display only on life 1 of stage 1.
- **`castle/castle-and-surroundings.ts`:** builds the castle mesh (one draw call; its `surroundings` argument is `null` in production since task 5.1, where the surroundings merge into `roofs` instead; orchestrator decision 2026-11-24 under Forest's standing approval, because the castle mesh is hidden and fading with castle state). Kept: `castle-scene.ts` and its test still use it.

## Group S: lighting, tension, sound (carried over, shortened)

- **Lighting:** `POOL_SCALE` in `spotlight-model.ts` from 1.35 to 1.55. FC4 stays at most 2%.
- **`proximity-tension.ts`:** `proximityTension(pathDistM, maxDistM) = max(0, 1 - d / max)^2` (monotone non-increasing, in `[0, 1]`); `heartbeatAlpha(tick, tension, reduceMotion)` returns 0 under Reduce_Motion (static tint only). Read-only on sim state.
- **`game/audio/audio-engine.ts`, `synth.ts`:** all sounds are synthesised with the Web Audio API; no audio files. The context starts on the first user gesture; with no API the engine is a no-op. Mute and volume in settings.
- **`game/audio/announcer.ts`:** original lines ("Woody has fallen.", "Last life.", "The hunt is over.", "The maze is clear.", "He turned the tide."), low-pitch SpeechSynthesis with a crackle layer, HUD banner fallback, on/off toggle, never before the first gesture.

## Group W: world (carried over, shortened)

- **`city/surroundings.ts`:** `buildSurroundings(slabBox, seed, tier)` returns `null` at Low; dark low-detail blocks and roads about 60 m past the slab; at most 8,000 triangles at High (Property 8) and 3,000 at Medium; merged into the `roofs` mesh (orchestrator decision 2026-11-24 under Forest's standing approval: the castle mesh is hidden during the countdown and fades and glows with castle state, so surroundings cannot share it; `roofs` is MAIN-only, receives shadows, never casts, and `setCityTier` rebuilds it per tier, so they add no draw call). Their fade-table index is the building count, one spare texel the fade never writes.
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

New or changed in group F (faces):

| File | Status | Purpose |
|---|---|---|
| `game/render3d/characters/faces/face-layout.ts` | new | grid constants, `faceCell`, `faceUv` (pure) |
| `game/render3d/characters/faces/vector-face.ts` | new | `rasteriseVectorFace` (pure RGBA8 raster, fallback) |
| `game/render3d/characters/faces/face-pack.ts` | new | `planPack` (cell rectangles and draw order), edge bleed, `cellStats`, `faceGain` (pure; used by the packer and tests) |
| `game/render3d/characters/faces/face-atlas.ts`, `face-assets.ts` | new | placeholder, async loader with vector fallback; Vite `?url` glob |
| `game/render3d/characters/faces/face-material.ts` | new | billboard `ShaderMaterial`, exported `FACE_VERTEX`, uniforms |
| `game/render3d/characters/faces/face-quads.ts` | new | `createFaceQuads`, `updateFaceQuads`, `faceFlip`, `headAnchor` |
| `game/render3d/characters/tier-boost.ts` | new | per-tier lift, rim and outline table, `setActorTier` |
| `game/render3d/characters/parts.ts`, `build-geometry.ts` | changed | `silhouetteOnly` flag |
| `game/render3d/actor-silhouettes.ts` | changed | include `silhouetteOnly` parts |
| `game/render3d/characters/{woody,wolfy,drac,mummie,franky}.ts` | changed | head parts replaced by `skull`; Franky torso 9.4 to 8.2 m |
| `game/render3d/characters/toon.ts`, `rim.ts`, `outline.ts` | changed | tier-driven uniforms |
| `game/render3d/scene.ts`, `gl-renderer.ts` | changed | `actorFaces` mesh, per-frame update, tier call |
| `game/render3d/death-look.ts` | changed | `applyFaceGrey` |
| `game/render3d/frame-check/id-render.ts` | changed | face ID material (actor class) |
| `game/render3d/city/budget-model.ts` | changed | `ACTORS` call and triangle constants |
| `tests/support/fc5-model.ts` | new | ring and actor luminance model |
| `docs/face-assets.md`, `README.md` | new, changed | provenance table, credit line |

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
| Totals per tier after group F (`scene-budget.test.ts`, `pass-cost.test.ts`) | pending (bound High 79, Medium 64, Low 36 calls; estimate 73, 58, 33) |
| Face source PNG total (KB, about 912 expected) and per-cell `meanLum` and gain | pending |
| Head quad ratio R per actor after F, Franky torso width | pending |
| Actor triangles after F (Woody, Wolfy, Drac, Mummie, Franky) and geometry hashes, old then new | pending |
| FC5 per actor at Medium and Low before and after F4 (browser, `actorsOut`), and CPU model min ratio per tier | Browser: pending browser check (gate D-R before: Medium Wolfy 2.66, Mummie 2.90, Franky 2.77). CPU model (task 9.6, `fc5-tiers.test.ts`, min over 6 junctions x 2 viewports, Wolfy/Drac/Mummie/Franky): Gaslamp before High 3.11/3.67/4.50/3.62, Medium and Low 3.07/3.63/4.44/3.58; after Medium and Low 3.24/3.80/4.90/3.67, High unchanged. Synthetic-A before (all tiers about equal) 1.78/2.20/2.86/2.32 at High, after Medium 1.97/2.30/3.15/2.38; synthetic-B High 2.41/2.27/3.73/3.11, after Medium 2.49/2.35/4.12/3.16 (report only). The model does not reproduce the Medium-only dips (no lit windows or bloom in the CPU frame, ring dominated by wall and roof pixels, vector faces), so the fallback applies: assert >= 3.0 (Wolfy 3.1) on Gaslamp, and boost raises every sample on every maze |
| Final tier boost values (lift, rim, outline mix, edge strength, gain cap) | High 1.5 / 0.45 / 0 / 0 (unchanged); Medium and Low 1.8 / 0.75 / 0.45 / 1.0 (the proposal, untuned); gain cap 1.6 unchanged |
| Silhouette thresholds changed on purpose (old then new), including Drac front/back IoU | pending |
| Totals per tier after groups H, W (task 5.7, `faces-readability.test.ts` `EXPECTED_TOTALS`, passes in the full run; calls / triangles, order High, Medium, Low) | Start of H (after maze 3.10 and before task 2.3): 79 / 192,386, 64 / 163,283, 36 / 94,618. After 2.3 and 2.8 (castle, +1 call, +380): 80 / 192,766, 65 / 163,663, 37 / 94,998. After 2.10 (circuit lines +144): 80 / 192,910, 65 / 163,807, 37 / 95,142. After Forest's roofs + roofDetail merge (15:00, 2026-11-24, -1 call): 79 / 192,910, 64 / 163,807, 36 / 95,142. Group W: after 5.1 79 / 197,486, 64 / 166,103, 36 / 95,142; after 5.3 79 / 197,798, 64 / 166,415, 36 / 95,454; after 5.5 79 / 198,598, 64 / 167,215, 36 / 96,254; 5.8 and 5.9 unchanged. **Final (measured in task 5.7): High 79 / 198,598, Medium 64 / 167,215, Low 36 / 96,254.** Caps 80 / 250,000 hold at every tier. Requirement 14.6 target (High at most 78) is NOT met: High is 79 (the castle added 1 call; the roofs merge removed 1). Forest accepted keeping 79 while merges are looked for. The moon bloom proxy is left out of the scene because it would make High 80. Per-group totals for groups C through G, M, S, P, R are in the rows above; groups C to F were not recorded separately in this table |
| Bundle size after group S (`npm run build` then `npm run check:bundle`) | total 271.3 KB gzip: entry `index-DSZbosFa.js` 59.1 KB, chunk `render3d-D5dwyugf.js` 212.2 KB. Change since gate M (267.4 / 55.5 / 211.9): total +3.9 KB, entry +3.6 KB, render3d +0.3 KB (`vite build` reports 60.30 and 219.03 kB gzip, in 1000-byte units) |
| Bundle size after group P (`npm run build` then `npm run check:bundle`) | total 272.9 KB gzip: entry `index-8Tehb7en.js` 59.6 KB, chunk `render3d-DWxQq-7m.js` 213.2 KB. Change since gate S (271.3 / 59.1 / 212.2): total +1.6 KB, entry +0.5 KB, render3d +1.0 KB (`vite build` reports 60.88 and 220.11 kB gzip, in 1000-byte units) |
| Bundle size after group R (task 8.20, `npm run build` then `npm run check:bundle`) | total 275.2 KB gzip: entry `index-CfEVPqQc.js` 61.1 KB, chunk `render3d-CkYZOu4Y.js` 214.1 KB. Change since gate P (272.9 / 59.6 / 213.2): total +2.3 KB, entry +1.5 KB, render3d +0.9 KB (`vite build` reports 62.46 and 220.97 kB gzip, in 1000-byte units) |
| Bundle size after groups H, W (task 5.7, `npm run build` then `npm run check:bundle`) | total 301.2 KB gzip: entry `index-BT-joDkt.js` 65.7 KB, chunk `render3d-oVTHSTHM.js` 235.5 KB. Change since group R (275.2 / 61.1 / 214.1): total +26.0 KB, entry +4.6 KB, render3d +21.4 KB (`vite build` reports 67.22 and 243.10 kB gzip, in 1000-byte units). JS only. Image assets emitted into `dist/assets` (bytes): `start-keyart_1904` 1,783,386; `woody` 223,429; `drac_neo` 284,322; `mummie_neo` 305,639; `wolfy_neo` 343,911; `franky` 349,073; `castle_1902` 185,994; `moon_1903_alpha` 103,967; plus `gaslamp.buildings` JSON 85.80 kB (10.44 kB gzip) |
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
| F4 task 12.3: Medium actor blob scale (old then new), High and Low | Medium 1.3 then 0.78 (`BLOB_ACTOR_SCALE_BY_TIER`); High 1.3 (no blobs drawn) and Low 1.3 unchanged |
| F5 task 13.4: Medium actor blob scale (old then new) | Medium 0.78 then 1.3 (all tiers 1.3). GPU scan, Medium, portrait, 40 junctions, min FC5 at 1.3: Wolfy 5.60, Drac 5.75, Mummie 5.25, Franky 6.26; at 0.78 the same except Franky 6.25. Budgets unchanged: High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023 |
| F4 task 12.3: FC5 headless Chrome (SwiftShader), actorsOut with the actors placed, Woody / Wolfy / Drac / Mummie / Franky | Medium before: portrait 4.29 / 3.52 / 4.22 / **2.96** / 4.32; 1536x864 4.88 / 3.29 / 4.22 / 3.02 / 4.15; 1920x1080 3.91 (fails ring p95 0.698 > 0.673) / 3.40 / 4.03 / 3.11 / 3.96. Medium after: portrait 4.75 to 5.21 / 4.06 to 4.23 / 5.14 / **3.99 to 4.17** / 5.55 to 5.63; 1536x864 4.97 / 3.75 / 4.74 / 3.74 / 5.11; 1920x1080 4.59 (p95 0.624 < 0.682) / 3.80 / 4.67 / 4.14 / 5.33. Low (unchanged code): portrait 5.56 to 5.73 / 3.54 to 3.57 / 4.35 to 4.40 / 3.59 to 3.60 / 4.32 to 4.38; 1536x864 5.71 / 3.65 / 4.67 / 3.90 / 4.58; 1920x1080 5.28 / 3.52 / 4.37 / 3.87 / 3.93. High (unchanged): portrait 6.42 / 5.42 / 6.85 / 7.32 / 7.02; 1536x864 6.68 / 4.78 / 5.91 / 6.81 / 6.34; 1920x1080 5.63 / 5.33 / 5.60 / 6.91 / 7.12 |
| F4 task 12.3: Medium Mummie over 34 junctions (headless Chrome, portrait, others at actorsOut) | before: 2.51 to 4.24, 19 of 34 below 3.0; after: lowest 3.63, none below 3.3 |
| F4 task 12.3: calibrated CPU model, minimum per tier over the three viewports at actorsOut (Woody / Wolfy / Drac / Mummie / Franky) | High 6.90 / 6.17 / 5.29 / 6.41 / 8.01 (unchanged by the fix); Medium before 3.64 / 3.20 / 3.52 / 3.32 / 3.81, after 3.94 / 4.20 / 4.21 / 5.26 / 5.45; Low 4.94 / 3.23 / 3.90 / 3.46 / 3.80 (unchanged). Medium Mummie at the five browser-failing in-play junctions (portrait): before 2.67 to 2.77, after at least 3.3 (asserted). Six rotated Gaslamp spots (`fc5-tiers.test.ts`): at least 3.3 (asserted) |
| F4 task 12.3: FC1 / FC2 / FC4 / F4 (headless Chrome, `__frameCheck.run()`, portrait, in play) | Medium before 2.404 / 1.973 / 0.11% / kerb 1.973, lane 536, crosswalk 243 (need 180); after 2.412 / 1.948 / 0.11% / kerb 1.948, lane 534, crosswalk 252. High after 2.395 / 1.958 / 0.11% / lane 557, crosswalk 260; Low after 2.086 / 2.007 / 0.06% / lane 557, crosswalk 265. The fix touches no bloom emitter (lamp and window bloom unchanged, FC4 unchanged); FC2 -0.025 is within the run-to-run change of in-play placements |
| F4 task 12.3: budgets | High 79 / 189,824; Medium 64 / 161,339; Low 36 / 93,023 (unchanged, `faces-readability.test.ts` pins them) |
| F4 task 12.3 frame checks | pending browser check |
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

*For any* seed and canvas, two builds of the star field laid out for that canvas produce identical instance matrices (screen position), colours, sizes, phases and glow flags; every star is inside the screen, sizes stay in 1.5 to 6 px, and every 25th star is a glow star. (Updated in task 17.5: orchestrator decision 2026-11-24 under Forest's standing approval (Forest's visual fix pass). The 400 world-space quads on a 600 m hemisphere with scale 0.5 to 3.0 never reached the gameplay camera; stars are now 600 screen-space quads in the same one draw call, laid out per canvas in `star-layout.ts`, 60% placed by rejection sampling on the sky backdrop's `bandWeight`, depth-tested at the backdrop's far depth so scene geometry covers them, drawn before the moon billboard, and kept clear of the HUD boxes and the projected map, surroundings and castle.)

**Validates: Requirements 13.1, 13.4**

### Property 11: Leap arc continuity and endpoints

*For any* `start`, `end` and `peakY`, with P = max(peakY, start.y, end.y) (orchestrator decision 2026-11-24): `t = 0` gives `start` and `t = 1` gives `end` exactly; max y over `t` is P, reached at t* = a / (a + b); continuity: under the stated bounds (horizontal span at most 4 m per axis, heights in [0, 6], rise above the higher end at most 2 m) increasing `t` samples with steps of at most 0.05 give consecutive results at most 2 m apart; on Gaslamp the leap's max y is above the castle y. Gate H additions (orchestrator decision 2026-11-24 under Forest's standing approval): `LEAP_HOP_M` is 40, so P = 134 on Gaslamp; the return arc (rise-first x, z profile, p ≈ 2.3) clears every roof by at least 5 m for every Gaslamp junction start (no longer report-only), and its apex is on screen at the four viewports; the leap clears roofs by at least 5 m where it crosses the slab. The endpoint and peak statements hold for the eased profile too (t = 0 and t = 1 give start and end exactly); the 2 m step bound applies to the y component and to the linear leap.

**Validates: Requirements 19.3, 19.5**

### Property 12: Castle placement is off-slab

*For any* valid `Maze`, `SlabBox` and seed, `castlePlacement(...).position` lies outside the slab box, and the castle keep footprint (scaled) does not overlap the slab. Still holds under the gate H B3 rule (x = edge ∓ 20 m outward). The towers may overhang the slab edge in plan (orchestrator decision 2026-11-24 under Forest's standing approval), provided the castle hides no street sample, junction or treat at 1080×1785, 1920×1080, 1280×720 and 1536×864 on Gaslamp.

**Validates: Requirements 18.2, 18.3, 18.15**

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

### Property 36: Atlas cells are valid and disjoint

*For any* actor index 0 to 4 and variant 0 or 1, `faceUv` returns a rectangle inside `[0, 1]` of the cell size 1/4 less the half-texel inset, the 10 rectangles of the 5 actors and 2 variants are pairwise disjoint, and the cell index is `2 * actorIndex + variant`.

**Validates: Requirements 32.2, 32.4**

### Property 37: Atlas packing plan is deterministic and keeps cells apart

*For any* set of available sources (any subset of the five actors and two variants), `planPack` called twice returns an identical list of draw calls (cell, rectangle, order); the atlas is 512 x 512; every cell without a source is filled from `rasteriseVectorFace` for that actor and variant; and every art rectangle lies inside its cell's 116 px area with the 6 px margin free.

**Validates: Requirements 32.2, 32.3**

### Property 38: Vector fallback faces are deterministic and readable

*For any* actor index and variant, `rasteriseVectorFace` returns the same 128 x 128 raster on every call, with an opaque share between 0.35 and 0.90, and the frightened raster differs from the normal one; the pack plan marks `painted: false` exactly for the cells with no source.

**Validates: Requirements 32.3, 32.7**

### Property 39: Heads are bigger than bodies and never widen the footprint

*For any* actor and Form with a head quad (active or frightened), the quad diameter D is at most that Form's footprint in `footprint-table.ts` (Woody: `WOODY_FOOTPRINT_M`), so `D * actor scale` is at most `ACTOR_FOOTPRINT_CAP_M`; and for the active Form D divided by the `body` part's across-street width is at least 1.15.

**Validates: Requirements 32.1**

### Property 40: Face instances follow the actor

*For any* actor world matrix, Form and render time, `faceInstance` returns a centre equal to the matrix applied to the skull anchor, a positive scale equal to D times the actor scale, the normal cell for active and the frightened cell for frightened and frightenedFlash, and a zero scale for the den Form; with Reduce_Motion the roll is 0. *For any* sequence of yaw values, `faceFlip` returns +1 or -1, changes only when the screen-x component of the heading passes the 0.3 dead band, and returns the previous value inside it.

**Validates: Requirements 32.1, 32.7, 32.8**

### Property 41: Face grey matches the death look

*For any* texel colour and grey amount `g` in `[0, 1]`, the CPU mirror of the face grey function has luminance equal to the input luminance, equals the input at `g = 0`, has equal channels at `g = 1`, and is monotone in `g` toward grey; applying the grade pass's `y * 0.8` afterwards to a face pixel at `g = 1` equals the grade pass applied to a grey pixel of the same luminance.

**Validates: Requirements 32.6**

### Property 42: Face gain reaches the luminance floor

*For any* mean linear luminance in `(0, 1]`, `faceGain` is in `[1, 1.6]`, is non-increasing in the luminance, and the rendered luminance (`acesFilmic` of the gained mean) is at least `FACE_MIN_LUM` whenever the gain is below the cap; when the cap is reached with the floor unmet, the cell is reported as failing.

**Validates: Requirements 32.12**

### Property 43: Actor contrast holds at every tier and position

*For any* tier (high, medium, low), monster, and sampled junction from `pickActorJunctions` on the Gaslamp preset and the synthetic mazes, at both test viewports, the modelled FC5 ratio is at least 3.0 and the modelled actor mean is above the ring's 95th percentile; before the tier boost the model fails at Medium for Wolfy, Mummie and Franky.

**Validates: Requirements 32.12, 32.13, 32.14**

### Property 44: Faces fit the budget and stay off the bloom layer

*For any* tier, the built scene with the face mesh costs at most one more draw call and 10 more triangles than the same scene without it, every tier stays within 80 calls and 250,000 triangles, the `actorFaces` mesh has `layers.mask === MAIN` (no BLOOM, AO or SHADOW_ONLY bit), and no console call is made when the atlas loader fails.

**Validates: Requirements 32.3, 32.4, 32.5, 32.9, 32.16**

### Property 45: Phase label and FC5 counting rule

*For any* `GameState`, `phaseInfo` returns the state's screen and tick, and `counted` is true exactly when the screen is in `FC5_COUNTED_PHASES`; a sample outside it carries a non-empty `reason` that names Requirement 3 criterion 1. Test: `tests/game/render3d/frame-check/phase.test.ts`.

**Validates: Requirements 37.1, 37.8, 37.9**

### Property 46: Ring sources partition the ring

*For any* ID frame, colour frame and own-disc masks, the `byClass` pixel counts sum to the FC5 ring pixel count, their pixel-weighted mean equals the FC5 `ringMean`, `otherActorsInRing` is exactly the other actors whose mask has at least one pixel in the ring region (and `[]` otherwise), and computing the report does not change any FC5 value. Test: `tests/game/render3d/frame-check/ring-sources.test.ts`.

**Validates: Requirements 37.2, 37.3, 37.6**
| Task 10.2 (F2.2): FC5 Medium/Low cause, fix and pinned values | **Cause:** `id-render.ts` hid `actorFaces` in the ID frame, so painted face pixels were classed as whatever lay behind them while the colour frame shows them bright (unlit, up to 0.97). Face pixels that overhang the body therefore counted as bright ring pixels (ring mean up) and the head was missing from the clean-actor set. Medium and Low have no AO or bloom margin to absorb it, so they fail; High passes on its GTAO-darkened ring. **Fix:** new `frame-check/id-faces.ts` (`idFaceMaterial`): same vertex shader, shared atlas, push and `uEdge` uniforms, writes `ACTOR_CLASSES[gl_InstanceID]` wherever the real shader draws (painted texels and the edge-glow band). `idSilhouetteMaterial` moved to the same file (id-render.ts stays under 330 lines). The FC5 definition is unchanged. **Tier boost values unchanged** (Medium/Low lift 1.8, rim 0.75, outline mix 0.45, face edge 1; High unchanged), so `tier-boost.test.ts` pins are unchanged. **Suspects:** tinted outline: outline pixels are actor class, so a brighter outline raises the actor mean, not the ring (rejected). Rim/lift: act on body pixels only, raise the actor mean (rejected). `uEdge` glow: counted as ring only while faces were hidden in the ID frame (part of the cause, fixed by the same change). Grading/tone mapping: the face uses in-material tone mapping at Low and the grade pass at High/Medium; identical for the ID-independent part (not a cause). **CPU model (`fc5-model.ts`, `faceInId` flag; Gaslamp minimum ratio, High / Medium / Low, Wolfy, Mummie):** gate D-F ID behaviour 3.02 / 3.15 / 3.15 and 4.33 / 4.70 / 4.70; after fix 3.11 / 3.24 / 3.24 and 4.50 / 4.90 / 4.90. The model reproduces the direction (hiding faces lowers FC5 at every tier) but not the browser magnitude (Medium/Low 2.15 to 2.9), because the CPU frame has the vector fallback faces, no lit windows and no bloom. Browser frame check pending. |
| Task 11.2 (F3.2): Medium Mummie FC5, diagnosis, fix and pinned values | **Gate D-F2:** Medium Mummie 2.69 to 5.29 (2 of 5 under 3.0); Low 4.11 to 6.13 and High 8.24 pass. **Suspects:** (1) Medium vs Low pipeline: Medium adds the selective bloom (half-scale, strength 0.45, threshold 0, Bloom_Set = lit windows, lamp glow, treat proxies, pumpkin faces; actors are not in it, so the halo only raises ring pixels near walls and lamps) and the grade pass; Low has neither and tone-maps in the material; GTAO is off at both. The bloom halo is the only Medium-specific term that raises the ring; it depends on where the lit windows are, which explains a dip at 2 of 5 positions. (2) Grade pass: luminance-preserving, loses luminance only where a channel clamps; a bone-white pixel (0.93, 0.90, 0.82) loses 0.00% (test), so not the cause. (3) Lamp pools: excluded from the ring by the metric. (4) Pale outline mix 0.45: outline pixels are actor class, so a paler outline raises the actor mean and a dark outline (mix 0) lowers it (about 4% in the model); the suggested mix 0 was rejected. (5) Face card cell and edge glow: same at Medium and Low, so not Medium-specific. **Fix:** `TIER_BOOST.medium.outlineMixBy = { 2: 1 }`: Mummie's Medium outline is her full signature colour (pale ring around the bandage column), via the existing per-monster `uColour` uniform; no new draw call, no new triangles; High and Low unchanged (`outlineMixFor(boost, k)` in `tier-boost.ts`). **Pinned values (outline mix, wolfy / drac / mummie / franky):** High 0 / 0 / 0 / 0; Medium was 0.45 / 0.45 / 0.45 / 0.45, now 0.45 / 0.45 / 1 / 0.45; Low 0.45 x 4 (unchanged). **CPU model:** new `MEDIUM_BLOOM_HALO` 0.4 (was 0), a fit (Wolfy 3.18, Drac 3.67, Franky 3.47 model Medium minima against browser 3.16, 3.60, 3.97). Gaslamp minimum ratio Wolfy / Drac / Mummie / Franky: High 3.16 / 3.69 / 4.47 / 3.58 (unchanged); Medium before (halo 0) 3.34 / 3.83 / 4.85 / 3.62, with halo and old mix 3.18 / 3.67 / 4.65 / 3.47, after the fix 3.18 / 3.67 / 4.86 / 3.47; Low 3.34 / 3.83 / 4.85 / 3.62 (unchanged). The model shows the direction (Medium below Low, Mummie up with the pale outline) but not the browser 2.69: the CPU frame has no lit windows, and a uniform halo large enough would push Wolfy under 3.1 first. The orchestrator's browser frame check confirms it. Budgets unchanged: High 79 / 189,824, Medium 64 / 161,339, Low 36 / 93,023. FC1, FC2, FC4, F4: not touched (outline colour uniform only), pending browser check. |

## Task 15.10: character readability without the ghost (Requirement 37.19 to 37.21)

Orchestrator decisions 2026-11-19. Render-only: silhouettes, geometry, footprints, the Sim and the budgets (High 79 / 194,104, Medium 64 / 164,563, Low 36 / 95,691) are unchanged. Woody is unchanged. Keys are MONSTER_ORDER indices (0 Wolfy, 1 Drac, 2 Mummie, 3 Franky).

**Tier-boost table (F4/F5 `TIER_BOOST`, `characters/tier-boost.ts`), old -> new, High / Medium / Low.** Lift (1.5 / 1.8 / 1.8), rim (0.45 / 0.75 / 0.75) and face edge (0 / 1 / 1) are unchanged.

| Monster | Albedo gain | Rim multiplier | Outline mix | Face gain cap |
|---|---|---|---|---|
| Wolfy | 1 / 1 / 1 -> 1.5 / 1.5 / 1.7 | 1 -> 2.5 (all tiers) | 0 / 0.45 / 0.45 -> 0.45 / 0.7 / 0.7 | 1.5 -> 1.9 |
| Drac | 1 / 1 / 1 -> 1 / 1.5 / 1.4 | 1 | 0 / 0.45 / 0.45 -> 0 / 1 / 1 | not affected |
| Mummie | 1 / 1 / 1 -> 1 / 1.3 / 1 | 1 | 0 / 1 / 0.45 (unchanged) | not affected |
| Franky | 1 / 1 / 1 -> 1 / 1.5 / 1.5 | 1 | 0 / 0.45 / 0.45 -> 0 / 1 / 1 | 1.5 -> 1.9 |

**Mechanism (no new draw call, material, program or triangle; nothing per frame).**
- Gain is `material.color.setScalar(g)` on each monster's active-form tint (`tintMaterials.normal`). The toon shader's `diffuseColor` is that colour times the vertex colour, so the gain scales both the lit term and the lift term (`albedo x uActorLift`). The frightened and den tints keep their own colours. Written by `setActorTier` when the pipeline or tier is set.
- Rim: a new per-rig uniform `uRimMul` in `RigUniforms` (default 1), multiplied into `uRimColour * uRimStrength * uRimMul * smoothstep(...)` in `RIM_GLSL`. The rig uniforms were already shared by that actor's materials and merged into every shader, so the program cache key and the program count stay the same. `setActorTier` writes it from `rimMulBy`. This is the exact per-monster rim, not an approximation.
- Face gain: `FACE_GAIN_MAX` 1.5 -> 1.9 (`face-pack.ts`). Only cells whose atlas mean luminance is below 0.2 / 1.9 = 0.105 are affected: Wolfy and Franky.
- Outline mix: the existing `outlineMixBy` per-monster table.

**Hue check (Wolfy stays red-orange).** `tests/game/render3d/characters/wolfy-rendered-hue.test.ts` renders every warm fur triangle of the active form through the toon model (band 208/255, ACES) and compares the area-weighted mean hue with the pumpkin orange (28.9 degrees). Measured mean / brightest triangle, before (gain 1) -> after: High 17.9 / 27.4 -> 21.5 / 33.1; Medium 19.3 / 29.5 -> 23.0 / 35.0; Low 19.3 / 29.5 -> 24.0 / 36.4. The test pins the mean at least 4 degrees below the pumpkin (margins 7.4 / 5.9 / 4.9) and the brightest triangle under 38. **Open point for Forest:** the brightest lit fur triangles cross the pumpkin hue (even before the change the mid-band fur at Medium is at 30.3 degrees): ACES clips red, so a brighter orange reads yellower. A scalar gain cannot avoid this. If Forest rejects it by look, the alternative is a per-channel gain with a lower green share, which costs part of the luminance gain.

**Dev-only `?look=old|new`.** `new` is the shipped look (the table above). `old` restores the 5571275 values: gain 1, rim multiplier 1, the earlier outline mixes (High 0; Medium 0.45 with Mummie 1; Low 0.45) and the 1.5 face cap. The old values live only in `render3d/dev-look.ts`. Production code reaches it through `characters/dev-look-slot.ts` (two empty function slots) inside `import.meta.env.DEV` branches: the end of `setActorTier`, the end of `setFaceAtlas`, and a dynamic import in the DEV block of `gl-renderer.ts`. The gait viewer installs it before its own `setActorTier`. Works as `/?look=old` and `/?debug=gait&actor=wolfy&look=old`. `prod-exclusion.test.ts` builds the production bundle and checks for the marker `look-old-dev-only` and the module name `dev-look`.

**Dev-only ring dump.** `npm run scan:fc5 -- --gpu --mode=in-play --tier=high --monster=wolfy --dump-tick=3060 [--dump-png]` replaces the scan: it builds the in-play scenario, takes the sample nearest to the tick and writes `scan-output/ring-dump-<monster>-<tier>-<scenario>-t<tick>.json` (and `.colour.png`, `.ids.png` crops with `--dump-png`). No FC5 rule changes. JSON shape: `meta`, `classNames`, `actors`, `columns` (`x, y, id, lum, mask, counted`; `y` runs down from the top), `pixels` (one row per ring-region pixel; `mask` is -1 or the index in `actors` of the actor whose disc or pool covers it), `summary` (`regionPixels`, `ringPixels`, `ringMean`, `byClass`, `bySource` with `counted`, `excluded:<class>`, `ownMask`, `otherMask:<actor>`, and the 30 `brightestCounted`), `actorBounds` (screen box per actor), `lights` (every actor disc and spotlight pool, including Woody's, and the lamp pools that touch the ring: metres centre and radius, screen ellipse `cx, cy, rx, ry`) and `ringBox`.

**CPU FC5 model.** `tests/support/readability-frame.ts` `drawActors` now applies `gainBy` and `rimMulBy` per monster (albedo scaled before lambert and lift; rim term multiplied). The tier tests (`fc5-tiers`, `fc5-calibrated`) read the shipped `TIER_BOOST` and stay green. The model has no browser calibration for these deltas (step 1 estimated about x0.75 of the model); the orchestrator's scan is the authority.
