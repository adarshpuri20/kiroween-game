# Design Document

## Introduction

This document covers the architecture and implementation plan for the `characters-feel-world` spec. The work is organised into four groups that build on each other:

- **Group C:** Character redesigns and red-test fixes (Drac first, then Wolfy, Mummie, Franky, Woody, frightened forms, animations).
- **Group H:** Hovering castle prefab, monster release leap arcs, introduction prompts, return arcs.
- **Group M:** Smooth facing interpolation, arc cornering at junctions, death and respawn sequence.
- **Group S:** Brighter monster lighting, proximity tension effect, full WebAudio sound layer.
- **Group W:** City surroundings ring, refined moon sphere, refined star field.

The spec absorbs Spec C tasks 13–15. Two tests are red at branch HEAD and must be fixed first within Group C.

## Overview

The spec touches three layers of the codebase: the **simulation** (minimal — one new screen state, one new timer, two config fields to support the death beat), the **3D render layer** (character redesigns, castle, leap arcs, smooth motion, lighting, world geometry), and a new **audio layer** (WebAudio synthesis + SpeechSynthesis announcer).

All new geometry-producing and mathematical functions are pure. Three.js scene mutations and I/O remain at the existing edges (`scene.ts`, `main.ts`). No existing module is renamed or deleted. The 14 new files each stay under their stated line limit. The merged castle-and-surroundings draw call keeps the total at ≤ 80 at every rendering tier.

## Architecture

### Sim layer

The simulation is pure, deterministic, and JSON-serialisable. This spec adds one new screen state and two config fields to support the death beat sequence; every other sim type is unchanged.

**Changes to `game/sim/state.ts`:**
- Add `"deathBeat"` to the `Screen` union.
- Add `deathBeat: number` to the `Timers` type.

**Changes to `game/config.ts`:**
- Add `seconds.deathBeat: number` defaulting to `1.0`.

**Changes to `game/sim/screens.ts`:**
- Modify `loseLife()`: instead of calling `resetPositions` immediately, return `screen: "deathBeat"` with `timers.deathBeat` set to `ticks(config, config.seconds.deathBeat)`. On zero lives, bypass deathBeat and go directly to `"gameOver"`.
- Add `tickDeathBeat(state: GameState, ctx: SimContext): GameState`: decrements `timers.deathBeat` by 1 each tick. When it reaches 0 with lives remaining, calls `resetPositions`. When it reaches 0 with zero lives, sets `screen: "gameOver"`.

No other sim files change. `release.ts`, `monster-state.ts`, the `Maze` type, maze-core tests, and the MCP planner view are all unchanged. The castle, leap arcs, and return arcs are entirely render-layer concerns.

### Render layer

The 3D render layer gains new pure-function modules. All geometry-producing functions are pure; side effects (Three.js scene mutations) are confined to the existing `scene.ts` wiring. No existing module is renamed or deleted.

### Audio layer

New directory `game/audio/`. Three new files; no existing files modified.

## Components and Interfaces

### Group C: Character redesigns

#### C.1 — Drac (fixes red tests + full redesign)

**Two red tests (unchanged from previous design):**
- `footprint-table.test.ts`: update expected Drac active footprint from `9.0` to `10.5`. Record both.
- `readability/silhouette.test.ts`: after the redesign the new humanoid silhouette inherently gives front/back asymmetry; confirm IoU ≤ 0.35 and update the test threshold.

**Full redesign — file: `game/render3d/characters/drac.ts` (rewritten):**

Drac is a gaunt vampire: a recognisable humanoid figure with a head, neck, shoulders, and a long divided coat/cape below. The existing bell-shaped lathe body is completely removed and replaced with:

- **Head:** A tall narrow sphere, pale `#f0eaf8`, ~3.5 m diameter, with a widow's peak hairline baked as a dark cap using a small dark blob (`#1a0929`) placed above the forehead.
- **High collar:** Two `lathe` CONE or DOME parts flanking the head, rising above the shoulder line on each side, `#5020a0` (deep violet). These are the defining vampire silhouette cue — they should frame the head visibly from the side.
- **Torso:** A tall slim capsule `#3a1060` (very dark violet), running from the neck (~y 10 m) to the waist (~y 4 m).
- **Long coat panels:** Two flat lathe parts (using a `[[1,0],[0.9,0.3],[0.7,1]]` taper profile) hanging from the torso base, one on each side, flaring wider toward the base, `#1a0040` (near-black violet). They create the classic vampire coat silhouette — a narrow top, flaring wide at the bottom — but the flare is from two separate wing-like coat panels, not a single bell.
- **Arms:** Two slim capsule arms or lathe LIMB parts extending from the shoulders outward and downward, `#3a1060`. Optional wing-membrane stretches between the arm and the coat panel as thin lathe parts for a more menacing silhouette.
- **Face:** `accent: true, frontCue: true` on the head; two small dark blob nostrils; two fangs as tiny CONE lathe tips below the lips.
- **Glowing eyes:** `glowEye` calls for both eyes, violet `#cc44ff`.
- **Spectral trail:** The existing rim/glow approach; colour violet.
- **Footprint:** The combined footprint of the coat panels must stay within `FOOTPRINT_M[1].active = 10.5 m`. Scale the coat panel x/z accordingly.
- **Height:** Keep `HEIGHTS_M[1] = 24 m`. The head sits near the top; the coat panels reach toward y = 0.
- **Frightened form:** Drac cowers: collar folds down, coat panels pull inward, face pale cyan, no glow.
- **Den form:** Drac crouches with coat wrapped around himself, very low profile.

The footprint table test must be updated to reflect the new Drac footprint (still 10.5 m as the active footprint).

Target FC5 ≥ 3.3: the high collar and pale head provide strong contrast against the dark street. If FC5 is still borderline after the redesign, increase the collar brightness slightly.

**File: `tests/game/render3d/footprint-table.test.ts`** (existing, modified)
- Update expected Drac active footprint from `9.0` to `10.5`. Record old value `9.0` and new value `10.5` in the task report.

**File: `tests/game/render3d/readability/silhouette.test.ts`** (existing, modified)
- Confirm IoU threshold ≤ 0.35 and hue Δ ≥ 60° thresholds are present and pass after the redesign.

#### C.2 — Wolfy redesign

**File: `game/render3d/characters/wolfy.ts`** (existing, modified)

**Wolfy's colour is red-amber (approved by Forest): do not change the hue family.**

Forest has approved Wolfy as red-amber. The separation from Woody is achieved through lightness and saturation:
- Woody: warm white/tan `#f2c27b`, HSL lightness ~0.71 — a light, creamy character.
- Wolfy: dark, saturated red-amber. Use `#8c2800` (HSL hue ~18°, lightness ~0.27, saturation ~1.0) or similar dark burnt-sienna. Lightness ≤ 0.35, hue 10°–40°.

The two characters now differ by over 0.3 in lightness (0.71 vs 0.27) and Wolfy has glowing lime eyes (`#b8f53c`) while Woody has no glow — making them read very differently at gameplay zoom even if hue is nearby.

**Wolfy is already a hunched digitigrade werewolf (confirmed from wolfy.ts):** the existing part list has a body, hump, legs, ears, snout, scarf and tail. The redesign works with this structure and adds:

- **Fur colour update:** `WOLFY_COLOURS.fur` from `#bd7f40` to `#8c2800`. `WOLFY_COLOURS.furDark` from `#8a5a2c` to `#4a1200`.
- **Claws:** Add three `lathe` CONE parts per front position (`clawL1/L2/L3`, `clawR1/R2/R3`), each `size: [0.3, 0.7, 0.3]`, positioned at the snout tip x ≈ 10–12, y ≈ 1–2 m, spread across z ± 0.6. Use `rot: [Math.PI, 0, 0]` to point downward. `outline: false`, colour `#4a1200`.
- **Deeper crouch:** Lower body y by 1 m (body `pos[1]` from 10.5 to 9.5). Increase hump size to `[7.4, 6.4, FOOT.active]` (more pronounced hump). This creates a more predatory, low-slung posture.
- **Longer muzzle:** Snout `size[0]` from 5 to 5.8 (16% longer muzzle).
- **Scarf removal:** The red scarf (`C.scarf = "#e04848"`) is inconsistent with a menacing 13+ redesign. Remove the `scarf`, `scarfTailLeft`, `scarfTailRight` parts from the active form. The spectral glow and rim effect carry the red-amber accent instead.
- **Frightened form:** Already has drooping ears and big dark eyes — keep but update colours to match new fur.

**Property P13** (from silhouette tests): confirm Mask_IoU ≤ 0.35 and Wolfy HSL lightness ≤ 0.35 vs Woody HSL lightness ≥ 0.60.

#### C.3 — Mummie redesign

**File: `game/render3d/characters/mummie.ts`** (existing, modified)

**Mummie is already a stooped bandaged figure (confirmed from mummie.ts):** she has legs, arms, a tilted body axis (`TILT = 0.35 rad`), 4 wrap bands on the body, a head with a glowing eye. This is a real redesign base. What this spec adds to complete the direction:

- **Colour to sand-gold (Forest-approved):** `SAND` from `#e8c547` → `#c8a84b`, `BANDC` from `#b8962e` → `#8a6a20`. Eye glow from default lime to amber `#ffb347`.
- **Trailing wraps:** Add 2 elongated thin lathe parts (using the existing `LIMB` profile) hanging from the arms, asymmetric in z:
  - `wrapLeft` at `[-3.5, 9.0, -1.5]`, `size: [0.4, 8, 0.4]`, `rot: [-0.3, 0.1, 0]`, `outline: false`, `accent: true`.
  - `wrapRight` at `[3.2, 11.0, -1.2]`, `size: [0.4, 9, 0.4]`, `rot: [0.2, -0.1, 0]`, `outline: false`, `accent: true`.
  These trail behind and below the arms, giving Mummie her characteristic trailing-wrap silhouette cue. No new bloom parts; the trailing translucency is handled by the material tint.
- **Frightened form crouched:** Lower the frightened body `pos[1]` from 5.4 to 3.8, reduce height from 9 m to 7 m. This creates a visibly different silhouette from the active stooped form.
- **Footprint:** Unchanged; trailing wraps stay within the existing active footprint.

#### C.4 — Franky redesign

**File: `game/render3d/characters/franky.ts`** (existing, modified)

**Franky is already a stitched brute (confirmed from franky.ts):** he has legs, a rounded-box body, panel patches, seam lines, mismatched ears, and a spark bloom. This is a real redesign base. What this spec adds:

- **Wider shoulders:** The existing arms are at x ≈ ±4.2. Increase arm x positions to ±5.0 and arm `size[0]` from 1.35 to 1.6, making the shoulder width more imposing (heavy-brute silhouette).
- **Neck bolts:** Add two `lathe` SPINDLE parts:
  - `boltLeft` at `[-2.4, 15.5, 0]`, `size: [0.6, 2.8, 0.6]`, `rot: [0, 0, 0.26]` (tilt outward ~15°), colour `#10244f`.
  - `boltRight` at `[2.4, 15.5, 0]`, `size: [0.6, 2.8, 0.6]`, `rot: [0, 0, -0.26]`, colour `#10244f`.
  - `boltTipLeft` / `boltTipRight`: small bloom spheres at bolt tops, `size: [0.4, 0.4, 0.4]`, `bloom: true`, colour `#9fe0ff` (the existing SPARK colour). These are the electric accent glow.
- **Colour:** Body `BLUE = "#3f7bff"` and all panel colours stay (Forest approved electric-blue). Do NOT recolour body to dark grey-green.
- **Frightened form:** Flatten shoulder width (arm x positions reduced to ±3.6), remove `boltTip` bloom parts (replace with drooped no-bloom stubs).

#### C.5 — Woody refinement

**File: `game/render3d/characters/woody.ts`** (existing, modified)

- **Head position:** `head` pos x from `6.2` to `6.7` (slight forward shift).
- **Body elongation:** Body `size` from `[6.4, 11, 6.4]` to `[5.8, 12, 5.8]` (slightly narrower, longer — puppy silhouette distinct from the stocky monster builds).
- Tail and ear geometry unchanged.

#### C.6 — Frightened shape cues

Already described per monster in C.2–C.4 above. All frightened forms must have zero `bloom:true` parts.

#### C.7 — Animation functions

**New file: `game/render3d/characters/anim.ts`** (< 300 lines)

```typescript
export type BoneDelta = { rx?: number; ry?: number; rz?: number; sx?: number }
export type PoseDelta = { boneDeltas: Record<string, BoneDelta> }

export const IDLE_PERIOD_TICKS = 90      // ~1.5 s
export const RUN_PERIOD_TICKS = 20       // ~0.33 s
export const HEARTBEAT_PERIOD = 72       // ~1.2 s, shared with proximity-tension

export function idlePose(tick: number, slot: number, reduceMotion: boolean): PoseDelta
export function runPose(tick: number, slot: number, speed: number, reduceMotion: boolean): PoseDelta
export function chaseLean(speed: number, reduceMotion: boolean): PoseDelta
export function caughtPose(tick: number, reduceMotion: boolean): PoseDelta
```

All functions are pure. `tick` is an integer sim tick. Under `reduceMotion: true`, every function returns `{ boneDeltas: {} }`. Period constants are multiples of 60 so they align cleanly with the tick rate.

- `idlePose`: sine-based breathing wobble on the body bone (`rz ± 0.04`), ear sway for monsters with ear rigs. Period `IDLE_PERIOD_TICKS`, slot-offset `slot * 7` ticks to desynchronise characters.
- `runPose`: leg swing for characters with leg rigs. Period `RUN_PERIOD_TICKS`. Leg A (`kind: 1`) and leg B (`kind: -1`) swing in antiphase.
- `chaseLean`: forward tilt on the body bone, `rz = -clamp(speed / CHASE_THRESHOLD, 0, 1) * 0.26` (up to 15°). Pure function of speed.
- `caughtPose`: squash scale `sx` on body `= 1 - 0.3 * clamp(tick / 6, 0, 1)`, then restore; for use during death beat.

Applied in `scene.ts` per-frame by calling the appropriate function with the current tick and reading speed from the actor's traversal progress. The `PoseDelta.boneDeltas` entries map part names to rotation offsets; `scene.ts` adds them to the rig's existing `RigUniforms` angles.

### Group H: Castle and leap arcs

#### Castle geometry

**New file: `game/render3d/castle/castle-mesh.ts`** (< 300 lines)

```typescript
export function buildCastle(seed: number): { mesh: Mesh; bloomProxy: Mesh }
```

Returns one merged `THREE.Mesh` for the entire castle structure:
- Central keep: `BoxGeometry` ~30 × 50 × 30 m, dark `#1a0d26` base. Gothic window cutouts handled shader-side (no actual hole geometry; a flag uniform darkens window-cell quads, same approach as city walls).
- Two flanking towers: `LatheGeometry` (8-sided) ~12 m radius, ~40 m tall, each with a conical cap (another `LatheGeometry`).
- Battlement strip: merged flat box instants along the keep top.
- Merged with `mergeGeometries`; one draw call.
- `bloomProxy`: a `SphereGeometry(2, 6, 6)` at the keep peak with `bloom: true` layer flag, for the BLOOM pass. Same draw-call budget as the main mesh (the bloom pass draws it separately but it has 0 triangles in the main pass via layer masking).
- Material: `MeshStandardMaterial` with `fog: true`, dark base. Castle state uniforms (`opacity`, `emissiveIntensity`) written each frame by `castleUniforms`.
- Target ≤ 4,000 triangles.

**Budget note:** Castle + surroundings share one merged draw call (see castle-and-surroundings.ts below).

#### Castle placement

**New file: `game/render3d/castle/castle-placement.ts`** (< 150 lines)

```typescript
export type Vec2 = { x: number; y: number }
export type Vec3 = { x: number; y: number; z: number }
export type SlabBox = { minX: number; maxX: number; minZ: number; maxZ: number }

export function castlePlacement(
  maze: Maze,
  slabBox: SlabBox,
  seed: number,
): { position: Vec3; denEntryScene: Vec3; leapHeight: number }
```

**Sim–render agreement on Den_Entry:**

The sim releases monsters from `maze.den`. The castle placement and leap arc must use the same junction, so both point to the same street position. The `castlePlacement` function uses `maze.den` directly as the Den_Entry — no boundary-fallback lookup.

**Rationale:** `maze.den` is chosen by the maze generator as the junction with the greatest path distance from `puppyStart` (`maze/start-den.ts`). `puppyStart` is the junction nearest the bbox centre. So `maze.den` is the junction maximally far from the centre — it is structurally the most boundary-like junction the generator can produce. For the Gaslamp preset and any typical urban bbox, this will be near a map edge. The spec does not require `maze.den` to be a literal slab-boundary junction; the castle is positioned in the sky above and beyond `maze.den`'s slab projection, which works for any position.

**No sim change required:** `maze.den`, `startingMonster`, `release.ts`, monster-state — all unchanged. The leap arc starts at the castle (sky position) and ends at the Scene_Space position of `maze.den`. That is exactly where the sim will release the monster.

**MCP agents' view:** Unchanged. The planner sees `maze.den` as the den junction, same as today.

**Updated algorithm:**

1. Look up `maze.den` junction from `maze.junctions` to get its Local_Plane `(x, y)`.
2. Convert to Scene_Space using the existing `toScene(x, y)` mapping (same as `scene.ts`). Store as `denEntryScene`.
3. **Castle xy:** From the den junction's Scene_Space (x, z), compute the outward direction from the slab centre: `dir = normalize({ x: denX - slabCx, z: denZ - slabCz })`. Extend 80 m outward past the slab edge in this direction: `castleXZ = denScene + dir * (slabEdgeDist + 80)` where `slabEdgeDist` is the distance from `denScene` to the nearest slab edge.
4. **Castle y:** `max(90, MAX_TOTAL_HEIGHT + 35)` m = `max(90, 59 + 35)` = 94 m. This ensures the castle is above all buildings and clearly in the sky.
5. **Leap height:** `castle.y * 0.65 = ~61 m`. Peaks well above max building height 59 m.
6. All math is pure; no `Math.random()`; uses `hash32` only for minor position jitter (±5 m) so the castle sits slightly asymmetrically, not robotically centred.

**Tests:** Test `castlePlacement` on:
- Gaslamp preset (using the real preset file).
- Two synthetic mazes from `tests/support/synthetic-maze.ts` with different den positions.

For each, assert: `position.y ≥ 90`, `position.xz` is off-slab, `denEntryScene` matches the Scene_Space of `maze.den`.

#### Castle state

**New file: `game/render3d/castle/castle-state.ts`** (< 150 lines)

```typescript
export type CastleAnimState = "hidden" | "idle" | "active"

export function stepCastleState(
  prev: CastleAnimState,
  monsters: readonly MonsterState[],
  screen: Screen,
  anyLeapActive: boolean,
): CastleAnimState

export function castleUniforms(
  state: CastleAnimState,
  tick: number,
): { opacity: number; glowIntensity: number }
```

- `idle`: `opacity = 0.25`, `glowIntensity = 0.0`.
- `active`: `opacity = 1.0`, `glowIntensity` lerped to 1.0 over 20 ticks, then held.
- `hidden`: before round start (all monsters unreleased, screen is "countdown" before any release).
- Transition idle → active: when `anyLeapActive` is true (a monster is on a leap or return arc).
- Transition active → idle: 2 s (120 ticks) after `anyLeapActive` last became false.
- Pure; `prev` is the previous state; the lerp accumulator is encoded into `tick` offset stored by the caller.

#### Leap arc

**New file: `game/render3d/castle/leap-arc.ts`** (< 200 lines)

```typescript
export const LEAP_DURATION_TICKS = 60   // ~1 s
export const RETURN_DURATION_TICKS = 90 // ~1.5 s

export type LeapPhase = "none" | "leaping" | "returning"

export function leapPosition(
  start: Vec3,
  end: Vec3,
  peakY: number,
  t: number,   // t ∈ [0, 1]
): Vec3

export function leapT(
  startTick: number,
  currentTick: number,
  durationTicks: number,
): number    // → [0, 1], clamped
```

`leapPosition` formula:
```
x = lerp(start.x, end.x, t)
z = lerp(start.z, end.z, t)
y = start.y + (end.y - start.y) * t
  + (peakY - max(start.y, end.y)) * 4 * t * (1 - t)
```

This guarantees `y(0) = start.y`, `y(1) = end.y`, `y(0.5) ≥ peakY` (the arc peak is at `t = 0.5`).

**Building clearance:** `peakY` passed in from `castlePlacement.leapHeight`. The placement algorithm ensures the arc peak is above `maxBuildingHeightM + 30 m`. No raycasting; the placement-time estimate is conservative.

**Landing beat:** Caller reads `t ≥ 0.98` and fires a ground ring effect (scale-pulse on the Den_Entry disc via `writeDisc`) plus a landing audio event. Render-only; no sim change.

**Return arc:** Same `leapPosition` function; start = last world position of the caught monster, end = castle position. Duration `RETURN_DURATION_TICKS`. Monster remains at `maze.den` in den form for the entire duration in the sim.

**Reduce_Motion:** When enabled, `leapT` immediately returns 1.0 (snap to destination).

#### Introduction prompts

**New file: `game/render3d/castle/intro-prompt.ts`** (< 150 lines)

```typescript
export type IntroPromptEvent = {
  monsterName: MonsterName;
  tagline: string;
  fullDisplay: boolean;   // true only on first life, first stage
}

export const MONSTER_TAGLINES: Record<MonsterName, string> = {
  wolfy:  "The hunger never sleeps.",
  drac:   "He comes for the warmth in your veins.",
  mummie: "She counts your steps.",
  franky: "Built from the best parts.",
}

export function introPromptEvent(
  name: MonsterName,
  life: number,
  stage: number,
): IntroPromptEvent | null
```

Dispatches a `CustomEvent("intro-prompt", { detail: IntroPromptEvent })` from the renderer when a monster's `released` flag first flips true in a round. The HUD HTML layer listens and shows/hides an `<div>` with CSS transition. Under Reduce_Motion: static text, no fade.

Display rules: `fullDisplay = (life === 1 && stage === 1)`. After stage 2 or life > 1, returns null (no prompt).

Taglines are original. No Pac-Man names or studio film lines.

### Group H: merged draw-call budget

**New file: `game/render3d/castle/castle-and-surroundings.ts`** (< 100 lines)

Merges castle geometry and surroundings geometry into a single draw call:

```typescript
export function buildCastleAndSurroundings(
  castle: BufferGeometry,
  surroundings: BufferGeometry | null,
): Mesh
```

If surroundings is null (Low tier), merges castle alone. Material: shared `MeshStandardMaterial` with `fog: true`, dark `#1a0d26`. This keeps the total draw call count at +1 over the pre-spec baseline at every tier.

### Group M: Smooth motion

#### Smooth facing and arc cornering

**New file: `game/render3d/smooth-motion.ts`** (< 200 lines)

```typescript
export const FACING_TURN_MS = 100   // time constant for 90° turn

export function smoothFacing(
  prev: number,     // radians
  target: number,   // radians
  dtMs: number,
  reduceMotion: boolean,
): number           // radians, in [0, 2π)

export function smoothPosition(
  prev: Vec3,
  target: Vec3,
  prevDir: { x: number; z: number },
  dtMs: number,
  reduceMotion: boolean,
): Vec3
```

`smoothFacing` uses exponential decay: `prev + clampAngle(target - prev) * (1 - exp(-dtMs / FACING_TURN_MS))`. The output is normalised to `[0, 2π)`. Under Reduce_Motion, returns `target` normalised. `clampAngle(d)` wraps `d` to `(-π, π]`.

`smoothPosition`: when the dot product of `prevDir` and the new direction is below `cos(45°)` (direction change ≥ 45°), interpolates the render position along a quarter-circle arc of radius `4 m`. Arc pivot is computed from the junction centre. Otherwise, linear interpolation. Under Reduce_Motion, returns `target` directly.

Both functions are pure; no Three.js imports.

**Wire-in:** `scene.ts` stores `smoothFacing` output per actor in the scene handle. The existing `nextFacing` call is replaced.

#### Death beat renderer

During `screen === "deathBeat"`:
- Freeze all actor render positions (no interpolation; show the last sim tick state).
- Apply `caughtPose(deathBeatPhase, reduceMotion)` to Woody's rig.
- Set grade/vignette uniforms: `greyAmount = 1.0`, `vignetteAlpha = 0.6`. Both animated via the existing grade/vignette pass uniform (no new render target).
- Camera nudge: ±0.5 m x, 2 frames at tick 0, then static. Skip under Reduce_Motion.
- HUD: show "Respawning in 3 … 2 … 1" using the existing `countdownNumber()` function; `deathBeatPhase` maps to countdown steps.

The game-over screen shows "The hunt is over." as an original defeat banner in the HUD HTML layer.

### Group S: Sound and tension

#### Brighter monster lighting

**Modified file: `game/render3d/spotlight-model.ts`** (existing)
- Increase `POOL_SCALE` from `1.35` to `1.55`.
- No change to bloom eye parts (the existing `bloom: true` on eye parts is already in the glow mesh layer).

#### Proximity tension

**New file: `game/render3d/proximity-tension.ts`** (< 150 lines)

```typescript
export const HEARTBEAT_PERIOD_TICKS = 72   // ~1.2 s at 60 fps
export const DEFAULT_MAX_DIST_M = 300      // half of a ~600 m maze diagonal

export function proximityTension(
  pathDistM: number,
  maxDistM: number,
): number    // → [0, 1], monotone non-increasing

export function heartbeatAlpha(
  tick: number,
  tension: number,
  reduceMotion: boolean,
): number    // → [0, 1]
```

`proximityTension`: `max(0, 1 - pathDistM / maxDistM)^2`. Monotone non-increasing; equals 1 when distance is 0, 0 when distance ≥ `maxDistM`. Pure.

`heartbeatAlpha`: `tension * max(0, sin(2π * tick / HEARTBEAT_PERIOD_TICKS))^8`. Returns 0 when `reduceMotion` is true or `tension = 0`.

Wire-in: `scene.ts` reads the nearest active monster's current path distance from `sim.GameState` each frame (read-only), calls `proximityTension`, then writes the result into the vignette uniform.

#### WebAudio engine

**New file: `game/audio/audio-engine.ts`** (< 300 lines)

```typescript
export type SoundEvent =
  | "treatPickup" | "powerPickup" | "monsterNear"
  | "catch" | "frightened" | "eatMonster"
  | "stageClear" | "gameOver"

export class AudioEngine {
  play(event: SoundEvent, params?: { tension?: number }): void
  setMute(on: boolean): void
  setVolume(v: number): void   // v ∈ [0, 1]
}

export function getAudioEngine(): AudioEngine
```

`AudioContext` created lazily on first `pointerdown` or `keydown` event (listened once; removed after first fire). Before first gesture, `play()` is a no-op. `getAudioEngine()` returns a module-level singleton. If `typeof AudioContext === "undefined"`, the singleton is a no-op implementation — no console errors, no gameplay effect.

**New file: `game/audio/synth.ts`** (< 300 lines)

One pure synthesis function per event. Each function creates oscillator/gain/filter chains in the given `AudioContext`, renders into an `OfflineAudioContext`, and returns the resulting `AudioBuffer`. The `AudioEngine` caches the buffer on first call and replays it.

```typescript
export function synthTreatPickup(ctx: AudioContext): AudioBuffer
export function synthPowerPickup(ctx: AudioContext): AudioBuffer
export function synthMonsterNear(ctx: AudioContext, tension: number): AudioBuffer
export function synthCatch(ctx: AudioContext): AudioBuffer
export function synthFrightened(ctx: AudioContext): AudioBuffer
export function synthEatMonster(ctx: AudioContext): AudioBuffer
export function synthStageClear(ctx: AudioContext): AudioBuffer
export function synthGameOver(ctx: AudioContext): AudioBuffer
```

No audio asset files. README note: "All audio is synthesised in code using Web Audio API; no audio files are shipped."

**New file: `game/audio/announcer.ts`** (< 150 lines)

```typescript
export const ANNOUNCER_LINES = {
  catch:       "Woody has fallen.",
  lastLife:    "Last life.",
  gameOver:    "The hunt is over.",
  stageClear:  "The maze is clear.",
  eatMonster:  "He turned the tide.",
} as const

export function speak(
  line: string,
  engine: AudioEngine,
  enabled: boolean,
): void
```

Uses `window.speechSynthesis` with `utterance.pitch = 0.6`, `utterance.rate = 0.85`. Applies a WebAudio crackle layer: a 100 ms noise burst through a `BiquadFilterNode` (bandpass ~3 kHz) mixed under the voice at −12 dB gain. When `SpeechSynthesis` is unavailable or `enabled === false`, dispatches `CustomEvent("announcer-line", { detail: line })` for the HUD banner instead. Never calls any audio API before first user gesture (the `AudioEngine` gate handles this). Lines are original only.

Settings UI additions: announcer on/off toggle, volume control, and mute toggle — all in the existing settings HTML panel.

### Group W: World geometry

#### City surroundings

**New file: `game/render3d/city/surroundings.ts`** (< 300 lines)

```typescript
export function buildSurroundings(
  slabBox: SlabBox,
  seed: number,
  tier: QualityTier,
): BufferGeometry | null
```

Returns `null` at Low tier. At Medium and High: a ring of coarse dark box-buildings and a road ribbon extending ~60 m past the slab boundary in all four directions. Building heights derived from `hash32(seed, i)`. Merged into a single `BufferGeometry` (combined with the castle via `castle-and-surroundings.ts`). Budget: ≤ 6,000 triangles at High, ≤ 3,000 at Medium. Material supplied by `castle-and-surroundings.ts`.

#### Refined moon

**New file: `game/render3d/world/moon-sphere.ts`** (< 200 lines)

```typescript
export function buildMoonSphere(seed: number): { sphere: Mesh; halo: Mesh; bloomProxy: Mesh }
```

- `sphere`: `SphereGeometry(8, 16, 16)` → 480 triangles. `DataTexture(64, 64, RGBAFormat)` procedurally generated from `hash32`: crater-like greyscale surface variation. `MeshStandardMaterial` with `roughness: 0.9`, `metalness: 0.0`, the `DataTexture` as `map`.
- `halo`: the existing halo ring (unchanged geometry, kept as a sibling mesh).
- `bloomProxy`: `SphereGeometry(4, 6, 6)` at moon centre, layer `BLOOM` only, no triangles in the main pass.
- Replaces the existing flat-disc moon mesh. Same draw call slot.

#### Refined star field

**New file: `game/render3d/world/star-field.ts`** (< 200 lines)

```typescript
export function buildStarField(seed: number): InstancedMesh
```

Returns an `InstancedMesh` of 400 `PlaneGeometry(1, 1)` billboard quads. Each instance has:
- `position`: random on a large hemisphere (radius ~600 m above the maze), derived from `hash32`.
- `scale`: uniform in `[0.5, 3.0]`. 5% of instances (20) have scale in `[2.5, 3.0]` (brighter stars).
- Colour alpha `[0, 2π)` phase offset stored in instance colour's alpha channel.
- `uTime` uniform written each frame; fragment shader: `alpha = sin(uTime + phaseOffset)^2 * 0.6 + 0.4`. Under Reduce_Motion: `uTime` is not updated (held at 0); stars display at fixed brightness.
- One draw call; replaces the existing star `Points` draw call.

## Data Models

### New types

```typescript
// game/sim/state.ts additions
export type Screen = "countdown" | "playing" | "paused" | "stageCleared" | "gameOver" | "deathBeat"

export type Timers = {
  countdown: number;
  grace: number;
  frightened: number;
  stageClear: number;
  deathBeat: number;      // new
}

// game/render3d/castle/castle-placement.ts
export type SlabBox = { minX: number; maxX: number; minZ: number; maxZ: number }

// game/render3d/characters/anim.ts
export type BoneDelta = { rx?: number; ry?: number; rz?: number; sx?: number }
export type PoseDelta = { boneDeltas: Record<string, BoneDelta> }

// game/render3d/castle/castle-state.ts
export type CastleAnimState = "hidden" | "idle" | "active"

// game/render3d/castle/leap-arc.ts
export type LeapPhase = "none" | "leaping" | "returning"

// game/audio/audio-engine.ts
export type SoundEvent = "treatPickup" | "powerPickup" | "monsterNear" | "catch" | "frightened" | "eatMonster" | "stageClear" | "gameOver"
```

### Config additions

```typescript
// game/config.ts DEFAULT_CONFIG.seconds
seconds: {
  ...
  deathBeat: 1.0,       // new: duration of the deathBeat screen in seconds
}
```

### Key function signatures

```typescript
// group C
function idlePose(tick: number, slot: number, reduceMotion: boolean): PoseDelta
function runPose(tick: number, slot: number, speed: number, reduceMotion: boolean): PoseDelta
function chaseLean(speed: number, reduceMotion: boolean): PoseDelta
function caughtPose(tick: number, reduceMotion: boolean): PoseDelta

// group H
function castlePlacement(maze: Maze, slabBox: SlabBox, seed: number): { position: Vec3; denEntryScene: Vec3; leapHeight: number }
function leapPosition(start: Vec3, end: Vec3, peakY: number, t: number): Vec3
function leapT(startTick: number, currentTick: number, durationTicks: number): number
function stepCastleState(prev: CastleAnimState, monsters: readonly MonsterState[], screen: Screen, anyLeapActive: boolean): CastleAnimState
function castleUniforms(state: CastleAnimState, tick: number): { opacity: number; glowIntensity: number }
function introPromptEvent(name: MonsterName, life: number, stage: number): IntroPromptEvent | null

// group M
function smoothFacing(prev: number, target: number, dtMs: number, reduceMotion: boolean): number
function smoothPosition(prev: Vec3, target: Vec3, prevDir: { x: number; z: number }, dtMs: number, reduceMotion: boolean): Vec3
function tickDeathBeat(state: GameState, ctx: SimContext): GameState

// group S
function proximityTension(pathDistM: number, maxDistM: number): number
function heartbeatAlpha(tick: number, tension: number, reduceMotion: boolean): number

// group W
function buildSurroundings(slabBox: SlabBox, seed: number, tier: QualityTier): BufferGeometry | null
function buildMoonSphere(seed: number): { sphere: Mesh; halo: Mesh; bloomProxy: Mesh }
function buildStarField(seed: number): InstancedMesh
```

## Module Structure

| File | Lines | Purpose |
|---|---|---|
| `game/render3d/characters/anim.ts` | < 300 | idlePose, runPose, chaseLean, caughtPose |
| `game/render3d/smooth-motion.ts` | < 200 | smoothFacing, smoothPosition |
| `game/render3d/castle/castle-mesh.ts` | < 300 | buildCastle geometry |
| `game/render3d/castle/castle-placement.ts` | < 150 | castlePlacement algorithm |
| `game/render3d/castle/castle-state.ts` | < 150 | stepCastleState, castleUniforms |
| `game/render3d/castle/leap-arc.ts` | < 200 | leapPosition, leapT, return arc |
| `game/render3d/castle/intro-prompt.ts` | < 150 | Introduction_Prompt text and event |
| `game/render3d/castle/castle-and-surroundings.ts` | < 100 | Merged draw-call wrapper |
| `game/render3d/proximity-tension.ts` | < 150 | proximityTension, heartbeatAlpha |
| `game/render3d/city/surroundings.ts` | < 300 | buildSurroundings (city ring) |
| `game/render3d/world/moon-sphere.ts` | < 200 | buildMoonSphere |
| `game/render3d/world/star-field.ts` | < 200 | buildStarField (instanced, twinkle) |
| `game/audio/audio-engine.ts` | < 300 | AudioEngine singleton |
| `game/audio/synth.ts` | < 300 | Procedural synthesis functions |
| `game/audio/announcer.ts` | < 150 | Announcer: SpeechSynthesis + crackle |

No existing file is renamed or deleted. Existing modified files: `drac.ts`, `wolfy.ts`, `mummie.ts`, `franky.ts`, `woody.ts`, `state.ts`, `screens.ts`, `config.ts`, `footprint-table.test.ts`, `silhouette.test.ts`, `spotlight-model.ts`, and `scene.ts`.

## Error Handling

- **Audio API absent:** `AudioEngine` checks `typeof AudioContext !== "undefined"` at construction. If absent, all methods are no-ops. No console errors.
- **SpeechSynthesis absent:** `speak()` checks `typeof window.speechSynthesis !== "undefined"` before use. Falls back to `CustomEvent` HUD banner.
- **Castle geometry failure:** `buildCastle` returns a minimal 1-triangle degenerate mesh if `mergeGeometries` returns null, so the scene build never throws.
- **castlePlacement with degenerate maze:** If `maze.junctions` is empty or `maze.den` is not in the junction list, return a default sky position above the slab centre.
- **leapPosition edge cases:** `peakY < max(start.y, end.y)` is clamped up to `max(start.y, end.y)` to prevent the arc dipping below its endpoints.
- **Sim screen guard:** `tickDeathBeat` is called only when `state.screen === "deathBeat"`. An `assertScreen` helper (already the pattern in `screens.ts`) ensures no other path calls it.

## Budget Analysis

**Current High baseline:** ~79 calls, ~200k triangles.

**Additions this spec:**

| Addition | Calls Δ | Triangles Δ | Notes |
|---|---|---|---|
| Castle (merged into castle-and-surroundings) | +1 | +4,000 | shared draw call with surroundings |
| Surroundings (merged into same call) | 0 | +6,000 | null at Low; same merged call as castle |
| Moon sphere (replaces flat disc) | 0 | +480 | same slot |
| Star field InstancedMesh | 0 | +400 | replaces existing Points |
| Leap arc (pose-only, no new mesh) | 0 | 0 | reuses monster rig |
| Anim/audio/tension | 0 | 0 | no geometry |
| **Subtotal** | **+1** | **+~11k** | |

**Running totals (before savings):**
- High: 80 calls, ~211k triangles — hits the cap exactly.
- Medium: ~80 calls, ~207k — hits the cap.
- Low: ~80 calls, ~202k — hits the cap.

**Savings to get 2 calls of headroom (target ≤ 78 calls at every tier):**

1. **Drop star field bloom proxy at Medium and Low.** The existing star `Points` draw may have a companion bloom-pass draw. Confirm in `scene-world.ts` or `scene-props.ts`; if the BLOOM-layer star draw is separate, skip it at Medium and Low. Saving: −1 call at Medium and Low.

2. **Drop the castle bloom proxy at Low.** The `bloomProxy` sphere on the castle is BLOOM-layer only. At Low tier, the bloom pass is disabled. Skip creating it at Low. Saving: −1 call at Low.

3. **Merge lamp-pool spotlight instances into the existing ground-disc InstancedMesh.** The ground-disc mesh already holds disc + pool instances (5 disc + 5 pool = 10 instances). No additional call saving possible here — it's already merged.

4. **Confirm the existing bat/fog passes.** Check the bat `InstancedMesh` and fog quad passes in `scene-props.ts`. If any are unused at Medium or Low (hidden but still drawing), skip them. This is a targeted investigation; if savings found, report them.

**Revised targets:**
- High: 80 calls (unchanged; +1 from castle-and-surroundings replaces nothing that was previously separate).
- Medium: ≤ 78 calls (−2 from star bloom proxy + castle bloom proxy savings, depending on confirmation).
- Low: ≤ 78 calls (−2 from same savings).

**Gate:** Report exact per-tier totals after each geometry task. If any tier exceeds 80 calls, stop and use the lever ladder (reduce surroundings detail, skip castle at Low, reduce star count). Never raise the cap.

**Measured triangle counts (to be confirmed):**
- High: estimated ~211k triangles. Well within 250k.
- Medium: estimated ~205k.
- Low: estimated ~202k.

## Sim Impact Summary

| Item | Change |
|---|---|
| `Maze` type | None |
| `maze-core` generator and tests | None |
| `release.ts` | None |
| `monster-state.ts` | None |
| `Screen` union | Add `"deathBeat"` |
| `Timers` | Add `deathBeat: number` |
| `config.seconds` | Add `deathBeat: 1.0` |
| `loseLife()` | Enter `"deathBeat"` screen (or `"gameOver"` on last life) |
| MCP planner | None |
| Gameplay balance | No timer changes; castle/leap are render-only |

## Measured Results (to be filled during implementation)

| Row | Value |
|---|---|
| Drac footprint before / after (m) | 9.0 / 10.5 (intentional) |
| Drac front/back IoU before / after | pending |
| Wolfy–Woody IoU (active form) | pending |
| Wolfy–Woody hue Δ (°) | pending |
| FC5 Drac (High) after C | pending |
| Castle triangle count | pending |
| Surroundings triangles at High | pending |
| Triangle and draw-call totals per tier after each group | pending |
| Bundle size after each group | pending |

## Testing Strategy

Each group ends with a green `npm test` run before the next group starts.

**Unit tests (example-based):** buildScene live-path tests for every visual change, asserting that the new mesh or material is present in the scene graph. Used for: castle presence, surroundings presence, moon sphere geometry, star field instance count, actor part-name checks, announcer line constants.

**Property-based tests (fast-check):** Applied to all pure mathematical functions — `smoothFacing`, `smoothPosition`, `tickDeathBeat`, `proximityTension`, `heartbeatAlpha`, `buildSurroundings` triangle budget, `buildMoonSphere` triangle bound, `buildStarField` determinism, `leapPosition` continuity, `castlePlacement` off-slab invariant. These run as part of `npm test`.

**Red-test fixes (Group C first):** `footprint-table.test.ts` and `silhouette.test.ts` are fixed before any other Group C task proceeds. Both tests must pass before the Group C checkpoint.

**Frame checks (integration):** FC1–FC5 are measured manually in the browser using `window.__frameCheck.run()` as described in `docs/frame-checks.md`. The final merge to `main` requires all frame checks to pass simultaneously at every rendering tier.

**Reduce_Motion coverage:** Every animation, arc, and effect function is covered by at least one test asserting the zero-output or snap-to-target behaviour under `reduceMotion: true`.

**Audio:** Synthesis functions are exercised in example-based tests to confirm they return a non-null `AudioBuffer` without throwing. The no-audio-API path is covered by a stub test that calls `getAudioEngine()` in an environment with no `AudioContext` and verifies no errors are thrown.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Monster form bloom consistency

*For any* monster `CharSet`, the active form shall contain at least one part with `bloom: true`, and neither the frightened form nor the den form shall contain any part with `bloom: true`.

**Validates: Requirements 1.4, 1.5, 1.6**

### Property 2: Smooth facing convergence and bounds

*For any* previous facing angle `prev ∈ [0, 2π)`, target angle `target ∈ [0, 2π)`, and elapsed time `dtMs ≥ 0`: `smoothFacing(prev, target, dtMs, false)` returns a value in `[0, 2π)`; the angular distance from the result to `target` is strictly less than the angular distance from `prev` to `target` (unless already equal); and `smoothFacing(prev, target, dtMs, true)` returns `target` exactly (modulo 2π normalisation).

**Validates: Requirements 6.1, 6.2**

### Property 3: Smooth position Reduce_Motion snap

*For any* position `prev`, target position `target`, direction `prevDir`, and `dtMs ≥ 0`: `smoothPosition(prev, target, prevDir, dtMs, true)` returns `target` exactly.

**Validates: Requirements 6.3, 6.5**

### Property 4: Death beat state machine

*For any* `GameState` with `screen === "deathBeat"` and `timers.deathBeat > 0`, `tickDeathBeat` returns a state with `timers.deathBeat` decremented by 1 and `screen` still `"deathBeat"`. *For any* such state with `timers.deathBeat === 0` and `lives > 0`, `tickDeathBeat` returns a state with `screen === "countdown"`. *For any* such state with `timers.deathBeat === 0` and `lives === 0`, `tickDeathBeat` returns a state with `screen === "gameOver"`.

**Validates: Requirements 7.1, 7.3, 7.5**

### Property 5: Animation functions return empty delta under Reduce_Motion

*For any* integer tick, slot index, and speed value, all animation functions — `idlePose`, `runPose`, `chaseLean`, `caughtPose` — return `{ boneDeltas: {} }` when `reduceMotion` is `true`.

**Validates: Requirements 4.4, 6.2, 6.5**

### Property 6: Proximity tension range and monotonicity

*For any* `pathDistM ≥ 0` and `maxDistM > 0`, `proximityTension(pathDistM, maxDistM)` returns a value in `[0, 1]`; and for any `d1 ≤ d2`, `proximityTension(d1, maxDistM) ≥ proximityTension(d2, maxDistM)`.

**Validates: Requirements 9.1, 9.2**

### Property 7: Heartbeat alpha bounds and Reduce_Motion

*For any* integer tick, `tension ∈ [0, 1]`, and `reduceMotion` boolean, `heartbeatAlpha(tick, tension, reduceMotion)` returns a value in `[0, 1]`; and `heartbeatAlpha(tick, tension, true) === 0` for all inputs.

**Validates: Requirements 9.2, 9.3**

### Property 8: Surroundings triangle budget

*For any* `SlabBox` with dimensions in the range `[100 m, 600 m]`, `buildSurroundings(slabBox, seed, "high")` returns geometry with a triangle count ≤ 8,000, and `buildSurroundings(slabBox, seed, "low")` returns `null`.

**Validates: Requirements 11.1, 11.2**

### Property 9: Moon sphere triangle bound

`buildMoonSphere(seed).sphere` returns a `Mesh` whose geometry has a triangle count ≤ 600 for any seed.

**Validates: Requirements 12.1, 12.3**

### Property 10: Star field determinism

*For any* seed value, two successive calls to `buildStarField(seed)` produce `InstancedMesh` instances with identical instance matrix data, instance colour data, and scale attributes.

**Validates: Requirements 13.1, 13.4**

### Property 11: Leap arc continuity and endpoints

*For any* `start: Vec3`, `end: Vec3`, `peakY ≥ max(start.y, end.y)`, and sequence of values `0 = t₀ < t₁ < … < tₙ = 1` with `tᵢ₊₁ − tᵢ ≤ 0.05`: the distance between consecutive `leapPosition(start, end, peakY, tᵢ)` and `leapPosition(start, end, peakY, tᵢ₊₁)` is at most 2 m (no teleport); `leapPosition(start, end, peakY, 0)` equals `start`; `leapPosition(start, end, peakY, 1)` equals `end`.

**Validates: Requirements 19.3, 19.5**

### Property 12: Castle placement is off-slab

*For any* valid `Maze` and `SlabBox`, `castlePlacement(maze, slabBox, seed).position` has coordinates outside the `slabBox` boundary (castle is never on the slab).

**Validates: Requirements 18.2, 18.3**

### Property 13: Wolfy–Woody silhouette distinction

The active-form `Mask_IoU` of Wolfy and Woody at Gameplay_Zoom is at most 0.35, and the HSL hue of `WOLFY_COLOURS.fur` and `WOODY_COLOURS.body` differs by at least 60°.

**Validates: Requirements 2.1, 2.2**

### Property 14: Drac front/back silhouette asymmetry

The front/back `Mask_IoU` of Drac's active form at Gameplay_Zoom is at most 0.35.

**Validates: Requirements 1.1, 5.2**
