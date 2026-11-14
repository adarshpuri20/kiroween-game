# Design Document

## Overview

`render-3d-readability` is a delta on the approved `render-3d` spec. It changes constants, building placement, actor and pickup sizing and the sky so that streets, treats, power-ups, Woody and the monsters read at a glance. The diorama look, the Three.js stack, the HUD layer, the idle camera drift and the context-loss path stay as they are. Nothing under `game/sim`, `game/render` (Renderer_2D), `game/input` or `maze/` changes.

The design has six moves:

1. **Camera.** `TILT_DEG` goes from 50 to 35. The fit box shrinks from 30 m tall to 9 m tall. A 3D-only margin constant replaces the shared 2D margin. A pure `fitFill` function reports the achieved fill.
2. **Streets.** `STREET_WIDTH` 9 to 22 m, `SIDEWALK_WIDTH` 2 to 3 m, edge glow brighter and wider, asphalt brighter, walls and roofs darker.
3. **Buildings.** Heights 3 to 9 m. A new clearance field removes cells that are too close to a street and lowers each remaining footprint until the setback rule holds.
4. **Actors.** A closed-form `actorScaleFactor` computed from the fitted camera scales each model. One instanced mesh of ground discs sits under the actors, drawn with depth testing off after the buildings.
5. **Pickups.** A pure `pickupScale` sizes treats and power-ups from the fitted camera.
6. **Sky and ground.** The sky dome becomes an upper hemisphere only. The ground is a flat Night_Ground_Colour plane, and the scene background uses the same colour.

### Files changed or added

| File | Change |
| --- | --- |
| `game/render3d/camera.ts` | `TILT_DEG = 35`; `MAX_BUILDING_HEIGHT = 9`; new `RENDER3D_MARGIN`; new `fitFill`. |
| `game/render3d/streets.ts` | `STREET_WIDTH = 22`, `SIDEWALK_WIDTH = 3`, `GLOW_WIDTH = 1.6`. |
| `game/render3d/footprints.ts` | `STREET_REACH` follows the new widths (14 m). New `streetDistanceField`. `groupFootprints` takes a setback mask. |
| `game/render3d/buildings.ts` | Height 3 to 9, setback rule, per-footprint clearance. |
| `game/render3d/readability.ts` (new) | All new constants and pure functions: `actorScaleFactor`, `pickupScale`, disc helpers, occlusion angle. |
| `game/render3d/ground-discs.ts` (new) | The instanced disc mesh and its per-frame writer. |
| `game/render3d/actors.ts` | `MIN_ACTOR_PX = 28`; `footprintDiameter(form)`. |
| `game/render3d/actor-meshes.ts` | `renderOrder` for actor meshes. |
| `game/render3d/scene-props.ts` | Pickup scale and `renderOrder`. |
| `game/render3d/scene.ts`, `scene-world.ts` | Disc and per-frame actor scale wiring; sky and ground. |
| `game/render3d/materials.ts` | New asphalt, wall, roof, glow, disc and ground materials. |
| `game/render3d/gl-renderer.ts` | Uses `RENDER3D_MARGIN`; pushes the fitted pose into the scene after each refit. |
| `tests/game/render3d/*` | Updated and new tests, listed under Testing Strategy. |

Files not touched: `game/render3d/intro.ts` (it reads `TILT_DEG`, so its end tilt follows the constant), `bats.ts`, `lamps.ts`, `stars.ts`, `context-loss.ts`, `vignette.ts`, `window-texture.ts`, and everything outside `game/render3d/`.

## Architecture

```mermaid
flowchart LR
  Maze --> SD[scene-data.ts]
  SD --> ST[streets.ts]
  SD --> FP[footprints.ts: distance field, setback mask]
  FP --> BL[buildings.ts: height from clearance]
  Canvas --> FIT[camera.ts: fitCamera, fitFill]
  FIT --> RD[readability.ts: actorScaleFactor, pickupScale]
  RD --> SC[scene.ts / scene-props.ts / ground-discs.ts]
  BL --> SC
  ST --> SC
  SC --> GL[gl-renderer.ts]
```

Rules that carry over from `render-3d`:

- Scene data is a pure function of the Maze and its seed. It does not depend on the canvas. Building heights and setbacks therefore cannot depend on the fitted camera (Requirement 7.5).
- Everything that depends on the canvas (actor scale, pickup scale, fit fill) is a pure function of the fitted `CameraPose` and `CanvasSize`. It lives in `readability.ts` and is applied by `scene.ts` after each refit or each frame.
- No `Math.random`. No per-frame allocation. The per-frame functions take scalar arguments and return numbers.

## Components and Interfaces

### Camera (`camera.ts`)

```ts
export const TILT_DEG = 35;
export const MAX_BUILDING_HEIGHT = 9;     // was 30; the fit box top is the tallest roof
/** HUD band plus 16 px on top, 16 px sides, 32 px bottom for the HTML attribution label. */
export const RENDER3D_MARGIN = { side: 16, top: 84, bottom: 32 } as const;

/** Share of the limiting canvas dimension covered by the projected box (ground and 9 m roof line). */
export function fitFill(pose: CameraPose, canvas: CanvasSize, extent: Extent): number;
```

`fitFill` projects the eight box corners with the existing `projectToCanvas`, takes the projected width and height, and returns `max(boxW / canvas.width, boxH / canvas.height)`. It returns 0 when a corner is behind the camera.

`RENDER_MARGIN` in `game/render/extent.ts` stays as it is, because Renderer_2D uses it. The top value of 84 equals the existing HUD band plus 16 px, so the 3D margin differs only in the side value (24 to 16). `gl-renderer.ts` passes `RENDER3D_MARGIN` to `fitCamera`.

Fit fill limits. The 32 px bottom margin stays so the HTML attribution label stays visible and unmoved. At 1280×720 the usable height is 720 − 84 − 32 = 604 px, a ceiling of 0.839. At 1920×1080 the ceiling is 0.893. In portrait the width is limiting, with a ceiling of (w − 32) / w. The targets are at least 0.83 at the three Test_Viewports and at least 0.80 at 9:16 and 21:9. If a margin prevents a target, Requirement 1.5 applies: the margins win, and the tests report the achieved value.

`fitCamera`, `idleDrift`, the drift constants and the fit loop are unchanged (Requirement 1.7). `intro.ts` stays unedited: `introTiltDeg(1)` returns `TILT_DEG`, which is now 35, and the Reduce_Motion path already returns progress 1 (Requirements 1.2, 1.8).

### Streets (`streets.ts`)

```ts
export const STREET_WIDTH = 22;
export const SIDEWALK_WIDTH = 3;
export const GLOW_WIDTH = 1.6;   // was 0.8
```

The strip builder is unchanged. The glow strip widens because 0.8 m draws below 1 CSS px at the fitted camera. The centreline stays on the polyline because each strip is offset symmetrically about it (Requirement 2.6). Widths affect drawing only. `maze/`, collision and the simulation never import `streets.ts` (Requirement 2.5).

`scene-data.ts` already pads the extent by `STREET_WIDTH / 2 + SIDEWALK_WIDTH`, which is now 14 m, so the fit includes the wider ribbons with no code change.

### Materials and contrast (`materials.ts`)

The shared `palette` is used by Renderer_2D and stays untouched. Renderer_3D gets its own constants:

| Name | Value | Relative luminance | Note |
| --- | --- | --- | --- |
| `ASPHALT_3D` | `#9a88b8` | 0.279 | brighter than before (was `#1c1626`) |
| `WALL_3D` (shader `uWall`) | `#1c1430` | 0.0096 | was `#75639a` |
| `ROOF_3D` | `#120c20` | 0.0050 | was `#3b2f58` |
| `EDGE_GLOW_3D` | `#b98cff` | 0.363 | was `#8e5fd1`, luminance 0.185 |
| `NIGHT_GROUND_COLOUR` | `#0e0620` | | same as the old ground colour |

Contrast, from the relative luminance formula used by `contrastRatio` in `render/palette.ts`: asphalt to wall (0.279 + 0.05) / (0.0096 + 0.05) = 5.5, asphalt to roof 6.0. Both exceed 4.5. Roof luminance (0.0050) is below wall luminance (0.0096), which satisfies Requirement 3.9. These are starting values, tuned in the test, like the `render-3d` colours: if the test fails, the colours change, not the test.

Edge-glow value for Requirement 2.4. The `render-3d` design records the glow only as "an emissive material", and the code uses an unlit `MeshBasicMaterial` with colour `#8e5fd1` (relative luminance 0.185, effective intensity 1.0). The new colour `#b98cff` has relative luminance 0.363, a ratio of 1.96. The test asserts a ratio of at least 1.5. The strip is also twice as wide (0.8 m to 1.6 m).

The wall shader's lit windows (`WINDOW_LIT_RGB`) are unchanged, so windows stand out more against darker walls.

### Footprints and setback (`footprints.ts`, `buildings.ts`)

Constants and the occlusion angle:

```ts
export const CELL = 4;
export const STREET_REACH = STREET_WIDTH / 2 + SIDEWALK_WIDTH;     // 14 m
export const CELL_HALF_DIAGONAL = (CELL * Math.SQRT2) / 2;          // 2.83 m
export const MIN_HEIGHT = 3;
export const MAX_HEIGHT = 9;
/** Angle from vertical used for the setback rule: Play_Tilt + FOV/2 + 5 deg = 60 deg. */
export const OCCLUSION_ANGLE_DEG = TILT_DEG + FOV_DEG / 2 + 5;
export const OCCLUSION_TAN = Math.tan(OCCLUSION_ANGLE_DEG * Math.PI / 180);   // 1.732
```

The Street_Cell distance is `STREET_WIDTH / 2 + SIDEWALK_WIDTH` = 14 m, and every test derives it from the constants.

**Occlusion angle (resolved, Open Question 4).** The rule uses a 60° Occlusion_Angle. A perspective camera with a 40° vertical field of view sees the far (north) edge of the screen up to 35° + 20° = 55° from vertical, and about 63° at the corners of a 21:9 canvas, so a building that satisfies a 35° rule can still cover a street near the top of the screen. 60° is stronger than the 35° form (`tan 60° > tan 35°`), so Requirement 3.4 and its 35° form both hold, and the occlusion test (Property 7) can use the real fitted camera. The cost is lower or fewer buildings next to streets.

Distance field. `streetMask` is replaced by `streetDistanceField(grid, corridors)`, which returns a `Float32Array` with the distance from each cell centre to the nearest corridor segment, capped at `MAX_CLEARANCE_QUERY = 30`. It uses the same 32 m bucket index as today, with the bucket reach raised from `STREET_REACH` to the cap. A Street_Cell is a cell with distance ≤ `STREET_REACH`. A cell is **setback-removed** when its conservative asphalt clearance is below the clearance a 3 m building needs:

```
clearance(cell) = distance(cell) - CELL_HALF_DIAGONAL - STREET_WIDTH / 2      // lower bound of rect-to-asphalt-edge distance
keep(cell)      = distance(cell) > STREET_REACH  and  clearance(cell) >= MIN_HEIGHT * OCCLUSION_TAN   // 5.2 m  => distance >= 19.03 m
```

The kept cells go through the existing `groupFootprints` unchanged (4-neighbour groups, 8×8 cell blocks, `MAX_STREET_DISTANCE`). Each footprint then gets its height:

```
footprintClearance = min over its cells of clearance(cell)
heightCap          = floor(footprintClearance / OCCLUSION_TAN)        // at least 3 by construction
height             = min(seededHeight, heightCap)                      // seededHeight in 3..9 from hash32(seed, id)
```

```ts
/** Seeded height, an integer from 3 to 9. */
export function buildingHeight(seed: number, id: number): number {
  return MIN_HEIGHT + (hash32(seed, id) % (MAX_HEIGHT - MIN_HEIGHT + 1));
}
```

Order (resolved, Open Question 5; Requirement 3.5): first drop the cells that cannot hold a 3 m building, regroup the rest, then set each footprint's height to `min(seededHeight, heightCap)`. The invariant is that no building ever covers a street. Property 5 and Property 7 test it.

Exactness. The test measures the real rectangle-to-polyline distance, not the conservative bound, so a passing build leaves slack. `floor(c / tan)` is computed with `c / tan - 1e-9` to avoid a rounding overshoot; the property test allows 1e-9.

Everything else in `buildings.ts` is unchanged: edge selection, window sets (`FLOOR_HEIGHT = 3`, so a 3 m building has one floor), lit-share logic, merged walls and roofs, and the empty-maze path (Requirement 3.11).

### Readability module (`readability.ts`)

All new pure constants and functions live here (target under 200 lines).

```ts
export const ACTOR_TARGET_PX = 32;     // 4 px above the 28 px requirement
export const MAX_ACTOR_SCALE = 4.5;
export const TREAT_TARGET_PX = 7;      // requirement 6
export const POWERUP_TARGET_PX = 16;   // requirement 14
export const TREAT_WIDTH_M = 4.6;      // bone: 3.4 m bar plus 2 x 0.6 m knobs
export const POWERUP_WIDTH_M = 4.8;    // pumpkin diameter
export const MAX_PICKUP_SCALE = 5;
export const DISC_SCALE = 1.6;
export const DISC_RENDER_ORDER = 10;
export const PICKUP_RENDER_ORDER = 15;
export const ACTOR_RENDER_ORDER = 20;  // buildings, roofs and the rest stay at 0
export const ACTOR_FOOTPRINT_CAP_M = STREET_WIDTH + 2 * SIDEWALK_WIDTH;   // 28 m
export const ACTOR_MIN_PX = 28;        // floor when the footprint cap does not bind
export const ACTOR_MIN_PX_CAPPED = 24; // floor at a Test_Viewport where the cap binds
export const WOODY_DISC_COLOUR = "#fff1d6";                 // warm white
export const FRIGHTENED_DISC_COLOUR = palette.frightenedWolfy; // #7fe0d0
export const WOLFY_DISC_COLOUR = "#ff4040";
```

#### Actor scale function

The Actor_Scale_Factor is the model-size multiplier that makes the model's projected height equal `ACTOR_TARGET_PX`. A first-order formula (`height × sin(tilt) × pixelsPerMetre`) is wrong here: a vertical pole away from the screen centre leans in perspective, and at the top or bottom of a 1 km maze the error is up to 40%. The design solves the exact projection.

For a camera at tilt `t` with forward `f`, up `u` and vertical field of view `φ`, an actor's ground point has depth `D = rel·f` and screen-up offset `a = rel·u`, with `rel` the vector from the camera to the point. A vertical segment of height `H` raises `rel·u` by `H sin t` and lowers the depth by `H cos t`. The projected height in normalised units is `(a + H sin t)/(D − H cos t) − a/D`. Setting this equal to `dq = 2 · ACTOR_TARGET_PX · tan(φ/2) / canvas.height` and solving for `H` gives:

```
H = dq · D / ( sin t + (a / D + dq) · cos t )
```

```ts
/** Largest scale that keeps the model footprint width within ACTOR_FOOTPRINT_CAP_M (never below 1). */
export function footprintCapScale(footprintWidthM: number): number {
  return footprintWidthM > 0 ? Math.max(1, ACTOR_FOOTPRINT_CAP_M / footprintWidthM) : MAX_ACTOR_SCALE;
}

/** Scale of a model `modelHeight` m tall and `footprintWidthM` m wide (both at scale 1) standing at Scene_Space (x, z). */
export function actorScaleFactor(pose: CameraPose, canvas: CanvasSize, x: number, z: number, modelHeight: number, footprintWidthM: number): number {
  const t = pose.tiltDeg * RAD;
  const { f, u } = basisOf(t, pose.yawDeg);      // basisOf is exported from camera.ts
  const rx = x - pose.position.x, ry = -pose.position.y, rz = z - pose.position.z;
  const D = rx * f.x + ry * f.y + rz * f.z;
  const a = rx * u.x + ry * u.y + rz * u.z;
  if (!(D > 1e-6) || !(modelHeight > 0) || !(canvas.height > 0)) return 1;
  const dq = (2 * ACTOR_TARGET_PX * Math.tan((pose.fovDeg * RAD) / 2)) / canvas.height;
  const denom = Math.sin(t) + (a / D + dq) * Math.cos(t);
  if (!(denom > 1e-6)) return MAX_ACTOR_SCALE;
  const wanted = clamp((dq * D) / denom / modelHeight, 1, MAX_ACTOR_SCALE);
  return Math.min(wanted, footprintCapScale(footprintWidthM));   // uniform world-space scale, capped by footprint width
}
```

Properties of this function:

- It reads only the fitted pose (position, tilt, yaw, field of view), the canvas height, the actor ground position and the model height. It is deterministic and never calls `Math.random` (Requirements 4.2, 4.3).
- It allocates nothing. `basisOf` returns small objects today, so `readability.ts` uses a scalar variant (`forwardUp(t, yaw)` writing into two module-level scratch triples) to keep the draw path allocation-free (Requirement 8.5).
- The result is at least 1, so a model never shrinks below its authored size, and at most 4.5.
- Because it is the exact inverse of `projectToCanvas` for a vertical segment, a test using `actorScreenHeightPx` (the exact projection) measures 32 px unless a cap binds. The 4 px headroom over 28 px covers yaw drift and floating point.
- The footprint cap (Open Question 6): the scale is uniform in world space, and the model footprint width after scaling is at most 28 m. The cap binds when `footprintCapScale(width) < wanted`. Tests detect it by comparing the two values. At a Test_Viewport where the cap binds for any sampled position, the floor there is 24 px (`ACTOR_MIN_PX_CAPPED`) and the test reports the achieved minimum. Otherwise the floor is 28 px. Discs scale with the model, so a capped actor has a capped disc.

Why a cap of 4.5: at 1280×720 on Gaslamp, the pixel height of a 20 m model at scale 1 is about 11 to 13 px. The factor needed to reach 32 px is about 2.5 to 3 at the screen centre and rises toward the far edge. 4.5 leaves headroom down to a pixel scale of about 0.62 px/m. The unit test fails if a Test_Viewport needs more.

`scene.ts` calls it for each actor each frame, and sets the `inner` group scale to `AUTHORED_SCALE × factor`. Wolfy's wobble and the Woody tail wag keep multiplying that base. Positions come from the sim as before, and collision radii are not read by the renderer (Requirement 4.4). Because the factor depends on the actor's position, it changes smoothly as the actor moves. Nothing jumps.

Trade-off recorded. The 28 px rule is a screen-size rule, and on a 1 km maze it forces large models. The 28 m footprint cap (street plus both sidewalks) stops a model from spilling past the sidewalks, at the cost of a lower pixel floor (24 px) where it binds.

#### Pickup scale function

A pickup's on-screen width is `width × pixelsPerMetre(depth)`, with `pixelsPerMetre(D) = canvas.height / (2 · tan(φ/2) · D)`. Pickups use the pixel scale at the farthest depth of the extent's ground corners, so the smallest pickup on screen still meets its target. One scalar is computed per refit. Treat and power-up materials stay emissive (Requirement 5.3); a unit test asserts it.

```ts
export function pixelsPerMetre(canvasHeight: number, fovDeg: number, depth: number): number;
export function farthestDepth(pose: CameraPose, extent: Extent): number;     // max over the 4 ground corners
export function pickupScale(pose: CameraPose, canvas: CanvasSize, extent: Extent, widthM: number, targetPx: number): number {
  const ppm = pixelsPerMetre(canvas.height, pose.fovDeg, farthestDepth(pose, extent));
  return clamp(targetPx / (widthM * ppm), 1, MAX_PICKUP_SCALE);
}
```

At 1280×720, with a pixel scale of about 0.7 px/m at the far edge, a treat factor is about 2.2 and a power-up factor is about 4.8. Pickup base heights scale with it: the treat centre is at `1.6 × scale` m and the power-up centre at `2.4 × scale` m, so they stay on the ground at any scale. The instances are rewritten when the scale changes (after a refit) or when the eaten set changes. The power-up pulse (1 to 1.12) multiplies the base scale, so the 14 px minimum holds at the pulse minimum.

### Ground discs (`ground-discs.ts`)

One `InstancedMesh` of a flat `CircleGeometry` (24 segments), one instance per actor, one draw call, instance colours per actor. The actor list is `[woody, wolfy]` today, and `monster-agents` appends monsters by adding entries.

```ts
export type DiscSpec = { x: number; z: number; diameter: number; colour: string };
export function discDiameter(footprintDiameterM: number, actorScale: number): number;   // DISC_SCALE * footprint * actorScale
export function discColour(actor: "woody" | "wolfy" | ..., form: WolfyForm): string;
export function discPulse(tick: number, reduceMotion: boolean): number;                 // 1 when Reduce_Motion, else 1 + 0.05 sin(tick / 10)
```

- `footprintDiameter(form)` in `actors.ts` is `max(size.x, size.z)` of the part named `"body"` in the form's part list, so Woody is 8, active Wolfy 7, frightened Wolfy 10 and den Wolfy 11 authored units. It is multiplied by the model scale (`WOODY_SCALE` or `WOLFY_SCALE`) and by `actorScaleFactor` before `DISC_SCALE` applies (Requirement 4.5).
- Material: `MeshBasicMaterial` (unlit, emissive look), `depthTest: false`, `depthWrite: false`, `fog: false`, not transparent, so it stays in the opaque render list where `renderOrder` sorts it. The mesh sits at `y = 0.08`, `renderOrder = DISC_RENDER_ORDER (10)`.
- Order of drawing: buildings, roofs and streets at 0, discs at 10, pickups at 15, actors at 20. Setting actors above discs keeps the disc from painting over the actor's feet. Actor meshes keep depth testing, so a building can still hide part of an actor, but the disc under it always shows (Requirement 4.7). With the new heights (≤ 9 m) and setbacks, buildings do not cover streets at all, so overlap is rare.
- Colours (resolved, Open Questions 1 and 2): Wolfy `#ff4040` (red), Woody `WOODY_DISC_COLOUR = #fff1d6` (warm white), frightened `FRIGHTENED_DISC_COLOUR = palette.frightenedWolfy` (`#7fe0d0`). All three are exported from `readability.ts`. Every other monster keeps its existing colour.
- `discColour` is a pure function of the form, so a monster that leaves the frightened state gets its normal colour on the next frame (Requirement 4.10). The existing shape cue (squashed body, drooping ears) is unchanged, so state is not shown by colour alone (Requirement 4.11).
- With Reduce_Motion on, `discPulse` returns 1 and nothing flashes (Requirement 4.12).

### Sky and ground (`scene-world.ts`)

The purple shape in portrait is the inside of the lower hemisphere of the sky dome, seen beyond the ground plane edge.

- `skyGeometry()` builds `new SphereGeometry(SKY_RADIUS, 16, 8, 0, 2π, 0, π/2)`, an upper hemisphere with no vertex below `y = 0` (Requirement 6.1). The vertex colours still go from the fog colour at the horizon to the deep indigo at the top.
- `scene.background` becomes `new Color(NIGHT_GROUND_COLOUR)`, replacing `SKY_COLOUR`.
- The ground mesh uses a `MeshBasicMaterial` of `NIGHT_GROUND_COLOUR` with `fog: false`, and its margin grows from 240 m to `2 × SKY_RADIUS` (900 m) per axis, so it covers every view ray that hits the ground. Anything beyond it is background, the same colour, with no seam (Requirement 6.2).
- With a 35° tilt and a 20° half field of view, the steepest-upward ray points 55° from vertical, still below the horizon at any aspect, so the sky is never in view during play. The moon, stars and dome remain in the scene above the horizon (Requirement 6.3) for the intro and any future camera.

The ground changes from lit to unlit so its colour equals the background exactly. The old moonlight shading on a plane this dark was not visible.

### Scene wiring (`scene.ts`, `gl-renderer.ts`)

- `scene.ts` passes each actor's authored model height and footprint width (`footprintDiameter(form) × modelScale`) to `actorScaleFactor`, so the 28 m footprint cap applies per form.
- After each refit, `gl-renderer.ts` calls a new `applyView(handle, pose, size)`, which stores the view (it already does for `handle.view`), computes `treatScale` and `powerUpScale` with `pickupScale`, and marks the pickup buffers dirty.
- In `updateScene`, per frame: for Woody and Wolfy, compute `actorScaleFactor` from `handle.view`, set `inner.scale`, then write the disc instances. Before the first refit (`view === null`) the factor is 1.
- `updatePickups` takes the two scales and rewrites matrices when the eaten set or a scale changed.
- The intro camera orbit is unchanged and uses the final fitted pose for the scale, so sizes do not change during the 1.5 s intro.

## Data Models

```ts
type FootprintClearance = { id: number; cells: readonly number[]; clearance: number };   // m, asphalt edge to nearest wall (conservative)
type BuildingSpec = { /* as today */ height: number /* 3..9 */; clearance: number };      // `clearance` added for tests
type ViewScales = { treat: number; powerUp: number };                                     // from pickupScale
type DiscSpec = { x: number; z: number; diameter: number; colour: string };
```

`SceneData` gains no canvas-dependent field, so Requirement 7.5 holds. `BuildingSpec.clearance` is derived from the Maze only.

## Error Handling

- Maze with no corridors: `buildBuildings` returns `[]`, `streetDistanceField` returns an empty array, and the scene builds with no buildings (Requirement 3.11).
- Degenerate extent or canvas: `fitCamera` keeps its existing clamps. `fitFill` returns 0 for a degenerate or behind-camera box. `actorScaleFactor` returns 1 when the depth is not positive, the height is zero, or any input is not finite. `pickupScale` returns 1 on the same conditions.
- Denominator guard in `actorScaleFactor`: if `denom ≤ 1e-6` the function returns `MAX_ACTOR_SCALE` so the model is large but finite.
- WebGL context loss and the 2D fallback are untouched. The 2D renderer never imports `readability.ts`.

## Budgets

| Budget | Limit | Expected | How it is checked |
| --- | --- | --- | --- |
| Draw calls, Gaslamp | ≤ 40 | about 24 (23 measured, plus 1 for the disc mesh) | `scene-budget.test.ts` counts the scene graph. |
| Triangles, Gaslamp | ≤ 120,000 | below the 72k to 92k measured: buildings are lower and fewer; the disc adds 24 triangles | `scene-budget.test.ts`. |
| Bundle, gzip, all JS | ≤ 250 KB | about 186 KB (185.2 KB measured, a few KB added) | `npm run check:bundle`. |
| Frame time | p95 ≤ 16.7 ms over 60 s | no new per-frame work beyond two actors and one instanced mesh | Manual Chrome run with `?fps=1`, recorded. |

No new geometry per frame, no new materials after build, no textures added.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Camera tilt and fit

For any Maze extent and any canvas size, `fitCamera` with `RENDER3D_MARGIN` returns a pose whose tilt is 35° within 1°, and every corner of the extent's box (ground and 9 m roof line) projects inside the canvas rectangle that leaves a 16 px side margin, the HUD-band margin on top and the 32 px bottom margin. `fitFill` returns the achieved fill, and it is at least 0.83 at the Test_Viewports and at least 0.80 at 9:16 and 21:9, or else the margin-limited value, which the tests report. Refitting at a new size uses the same tilt.

**Validates: Requirements 1.1, 1.3, 1.4, 1.5, 1.6**

### Property 2: Intro ends at the Play_Tilt

For any tick and any `reduceMotion` flag, once `introProgress` is 1 (after 1.5 s, or immediately under Reduce_Motion), `introTiltDeg` equals `TILT_DEG` (35°), and `introTiltDeg(0)` is 0.

**Validates: Requirements 1.2, 1.8**

### Property 3: Street ribbons have the new widths and stay on the centreline

For any set of corridor polylines, the asphalt strip is 22 m wide and the sidewalk strip is 28 m wide (22 + 2 × 3) at every vertex that has a straight neighbour, the centreline of each strip lies within 1e-6 m of the polyline points, and building the streets twice gives identical buffers.

**Validates: Requirements 2.1, 2.2, 2.6, 2.7**

### Property 4: Street_Cells and footprint cells never overlap

For any set of corridors, a Footprint_Grid cell is marked Street_Cell exactly when its centre is within `STREET_WIDTH / 2 + SIDEWALK_WIDTH` of some segment (the brute-force distance rule), no Building_Footprint cell is a Street_Cell, and every footprint cell lies inside the Maze bounding box.

**Validates: Requirements 3.1, 3.2, 3.6**

### Property 5: Building heights and setback

For any Maze and seed, every Building_Footprint has an integer height from 3 m to 9 m inclusive, and the real distance from the asphalt edge to the nearest wall of its box (measured exactly from each cell rectangle to the corridor polylines) is at least `height × tan(OCCLUSION_ANGLE)`. Because `OCCLUSION_ANGLE` is above the Play_Tilt, `height × tan(Play_Tilt) ≤ Setback + Sidewalk_Width` also holds.

**Validates: Requirements 3.3, 3.4, 3.5**

### Property 6: Scene data is deterministic and random-free

For any Maze and seed, building the scene data twice gives identical footprints, heights, setbacks, lit-window sets, street buffers and pickup positions, and `Math.random` is never called during a build or an update.

**Validates: Requirements 3.7, 7.1, 7.5**

### Property 7: No building hides any part of any street

For any generated Maze and seed, any Corridor_Sample (a polyline point or a point up to 11 m to the side of it), and any of the Test_Viewports plus 9:16 and 21:9 canvases, the straight segment from the fitted camera position to the sample does not intersect any Building_Box.

**Validates: Requirements 9.2, 3.4**

### Property 8: Actor scale is pure and reaches the pixel target

For any fitted camera, any canvas size from the Test_Viewports and any actor ground position inside the Maze extent, `actorScaleFactor` returns the same value on every call, uses no `Math.random`, and the model scaled by it has an Actor_Height_Px (exact projection) of at least 28 CSS pixels for Woody and for Wolfy, or at least 24 CSS pixels at a Test_Viewport where the 28 m footprint cap binds. The model footprint width after scaling is at most 28 m (or its authored width if that is larger, at scale 1). The tests report the achieved minimum.

**Validates: Requirements 4.1, 4.2, 4.3, 4.13, 9.5, 9.7**

### Property 9: Ground discs

For any actor scale and any form, the disc diameter equals `DISC_SCALE × footprintDiameter(form) × modelScale × actorScale`. For any sequence of forms, `discColour` depends only on the current form, so leaving the frightened form returns the normal colour on the next call. For any tick, `discPulse` is exactly 1 when Reduce_Motion is on.

**Validates: Requirements 4.5, 4.9, 4.10, 4.12**

### Property 10: Pickup size is pure and reaches the pixel target

For any fitted camera at 1280×720 and any pickup ground position inside the Maze extent, `pickupScale` returns the same value on every call, a treat is at least 6 CSS pixels wide and a power-up at least 14 CSS pixels wide, measured by exact projection.

**Validates: Requirements 5.1, 5.2, 5.7, 9.6**

### Property 11: Power-up pulse

For any tick, `powerUpPulseScale(tick, true)` is exactly 1, and for any 200 consecutive ticks with Reduce_Motion off the pulse takes at least two distinct values, all within 1 to 1.12.

**Validates: Requirements 5.4, 5.5, 9.11**

### Property 12: No sky underside

For any canvas aspect ratio from 9:16 to 21:9, the sky dome has no vertex with `y < 0`, every ray from the fitted camera through the canvas edge and corners points below the horizon, and the scene background colour equals the ground colour.

**Validates: Requirements 6.1, 6.2, 9.12**

## Testing Strategy

Property tests use fast-check with at least 100 runs through `propConfig`. Each carries the tag `Feature: render-3d-readability, Property N: ...`. Example tests cover constants, materials and wiring. `npm test`, `npm run typecheck`, `npm run build` and `npm run check:bundle` must pass with no warnings (Requirement 9.13).

### Existing tests to update (Requirement 9.1)

| Test file | Change |
| --- | --- |
| `camera.prop.test.ts` | Expect tilt 35; use `RENDER3D_MARGIN`; fit box height 9 (via `MAX_BUILDING_HEIGHT`); add `fitFill`. |
| `intro.prop.test.ts` | End tilt 35 through `TILT_DEG`; fit box height 9. |
| `streets.prop.test.ts` | Widths 22 and 3 (read from the constants, plus one literal check). |
| `footprints.prop.test.ts` | Reach 14 m instead of 6.5 m; the removed `streetMask` becomes `streetDistanceField`. |
| `buildings.prop.test.ts` | Heights 3 to 9; add the setback property. |
| `actors.prop.test.ts` | Task 1: new tilt and fit box, 16 px floor kept so `npm test` stays green. Task 2: extent pad from the new widths. Task 5: 28 px floor (24 px where the footprint cap binds); viewports 1280×720, 1920×1080, 1080×1729. |
| `pickups.prop.test.ts` | Task 1: new tilt and fit box if it asserts them. Task 5: scale and size properties, emissive materials. |
| `scene-budget.test.ts` | Same limits; add the disc mesh to the counts. |
| `world.prop.test.ts` | Sky and ground. |
| `scene-update.test.ts`, `gl-renderer.test.ts` | Disc, scale wiring, refit, and the 35° tilt. |

### New tests

- `readability-occlusion.prop.test.ts` (Property 7). It generates Mazes with the existing synthetic-maze support (seeds, grid sizes and diagonal corridors) and also runs the Gaslamp maze when the preset is available. For each Test_Viewport it fits the camera with `RENDER3D_MARGIN`, builds `BuildingSpec` boxes from the cells and heights, samples points along each corridor at 5 m steps and at lateral offsets of −11, 0 and +11 m, and tests the camera-to-sample segment against each box with a slab test. Boxes are filtered with a bucket grid so the test stays fast. The test also runs the parallel-ray model at exactly `TILT_DEG` as a second assertion.
- `readability-scale.test.ts` (Properties 8, 9, 10, 11 and the example tests of 9.5 to 9.7, 9.15): Actor_Height_Px of Woody and Wolfy at the three Test_Viewports on Gaslamp across a grid of positions (floor 28 px, or 24 px where the footprint cap binds, with the achieved minimum reported); treat and power-up materials are emissive (Requirement 5.3, 9.15); Treat_Size_Px and Powerup_Size_Px at 1280×720; repeat-call identity; disc diameter, depth-test-off, render order (disc 10 below pickups 15 below actors 20, buildings 0), normal and frightened colours, static disc under Reduce_Motion.
- `contrast.test.ts` (Requirements 2.3, 2.4, 3.9, 9.9): asphalt to wall and asphalt to roof at least 4.5:1, roof luminance below wall luminance, edge-glow luminance at least 1.5 times the `render-3d` baseline `#8e5fd1`.
- Fit and tilt example tests (Requirement 9.8) at the Test_Viewports and at 9:16 and 21:9, asserting the tilt, the margins, and `fitFill` of at least 0.83 (Test_Viewports) or 0.80 (9:16, 21:9), or the margin-limited value, and reporting the achieved fill.
- Unchanged-files check (Requirements 7.3, 7.4, 9.16). A manual step in the final task, run as separate PowerShell commands, so no shell-specific syntax enters npm scripts and the check does not depend on `.git` being present in Docker: `git diff --name-only <baseline> -- game/sim game/input game/render game/render3d/context-loss.ts` must print nothing, and `git status --short -- game/sim game/input game/render game/render3d/context-loss.ts` must print nothing. `<baseline>` is the commit recorded by `git rev-parse HEAD` before task 1 starts.

Property 7 is the main guard for the feature goal. If it fails at a viewport, the fix is to raise `OCCLUSION_ANGLE_DEG` or the removal threshold, not to loosen the test.

### Out of test scope

Frame time (Requirement 8.4) and the Chrome play-through (Requirement 9.14) are manual measurements. Claude records them. They are not Kiro tasks. Property-based testing is not used for materials, wiring and constants, which have example tests instead.

## Decisions

All open questions are resolved. Their answers are recorded in the Open Questions list in `requirements.md`.
