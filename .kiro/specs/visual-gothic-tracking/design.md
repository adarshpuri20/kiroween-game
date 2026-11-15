# Design Document

## Overview

Spec C (`visual-gothic-tracking`) turns the committed Spec A and Spec B scene into a castle-town night view and makes the browser Frame_Checks FC1 to FC5 and F4 pass at every Quality_Tier. The work, in Forest's priority order: real-time soft shadows, tall gothic buildings with see-through occluders and hidden-Actor outlines, procedural facade detail, tracking spotlights, colour grading, then the treat (P1) and Drac (D1) fixes.

The central constraint is the Frame_Budget. The caps are 80 draw calls and 250,000 triangles at every tier, counting every pass, and they are never raised. Spec B left High at 74 calls and 245,689 triangles, so there was almost no room. The 475 bones cost 136,800 triangles in the main pass. P1 (48-triangle bones) frees about 125,000 triangles at High and Medium, and that saving pays for the shadow pass and the roofs. Forest approved moving the P1 geometry change to the front of the order (Resolved Question 9). Without it, the shadow pass alone does not fit.

There is no bundle size cap. `npm run check:bundle` becomes a report (per-chunk and total gzip, exit 0) that keeps only the rule that the Entry_Chunk has no `WebGLRenderer` text.

### Facts from the code that this design relies on

| Fact | Where |
| --- | --- |
| One `moonlight` DirectionalLight, `castShadow = false`, hemisphere fill, two lights in total | `game/render3d/lighting.ts` |
| `shadowMap.enabled = false` in both `createRenderer3D` and `createPipeline` | `gl-renderer.ts`, `pipeline/pipeline.ts` |
| three.js 0.187.0. `PCFSoftShadowMap` is deprecated since r182; `PCFShadowMap` is now soft | `package.json`, [three.js issue 32591](https://github.com/mrdoob/three.js/issues/32591) |
| Passes: High `render, gtao, bloom, output`; Medium `render, bloom, output`; Low none | `quality/pass-list.ts` |
| Camera tilt 35° from vertical (55° pitch from horizontal; approved, the code is the source of truth), FOV 40°, near 1, far 2000. Frame points include roof vertices at `MAX_HEIGHT` (30) | `camera.ts`, `city/frame-points.ts`, `city/max-height.ts` |
| `buildingCaps`, `capPosesFor`, `capPoses`, `scaledHeights`, `CAP_VIEWPORTS`, `streetTargets` live in `city/heights.ts`. Unknown heights are 8 to 18 m | `city/heights.ts`, `city/loader.ts` |
| Walls are one merged mesh with a custom `ShaderMaterial` (`uRise`, lit-window table, fixed night shade). Roofs, streets, deck use `MeshLambertMaterial` with baked vertex colours | `window-texture.ts`, `materials.ts` |
| Bone = 288 triangles, 475 bones (136,800 triangles), bloom proxy 36 triangles, AO proxy 12 | `pickup-geometry.ts`, `pickup-meshes.ts`, Spec B Measured results |
| Ground discs: one `InstancedMesh`, 24-triangle circle, `depthTest: false`, so they show through buildings | `ground-discs.ts` |
| Lamp pools: radius 14 m, `POOL_Y = 0.12`, polygon offset −2, drawn over the asphalt at each lamp | `lamp-pools.ts` |
| Dashes are 0.6 m wide at y 0.01. Crosswalk stripes are 2 m by 2 m at y 0.012 | `city/street-paint.ts` |
| The ID frame draws every mesh opaque and flat, including the additive lamp pools | `frame-check/id-render.ts` |
| Spec B frame checks failed FC1, FC2, FC5, F4 at High and FC1, F4 at Low | `docs/planning/2026.11.14/kiroween26_spec-b-browser-gate_2026.11.14.1905.md` |

## Architecture

### Frame flow per tier

```mermaid
flowchart TD
  U[updateScene: actors, pickups, pools] --> O[occluders: CPU ray test]
  O --> F[fade step, upload fade table]
  F --> S{tier}
  S -- high or medium --> SM[shadowMap.needsUpdate = true]
  SM --> R[RenderPass: shadow depth draws, then colour draws]
  R --> G[GTAO normal and depth, high only]
  G --> B[Selective bloom]
  B --> OUT[Grade and output pass, vignette folded in]
  S -- low --> D[Direct render, no shadows, no grade]
  D --> V[Vignette quad]
```

### Decisions

1. **The shadow map is rendered once per frame, inside the first scene render.** `renderer.shadowMap.autoUpdate = false`, and the pipeline sets `renderer.shadowMap.needsUpdate = true` before `composer.render`. The first `renderer.render` call (RenderPass) draws the Shadow_Map and clears the flag. GTAO and bloom call `renderer.render` again, and with `autoUpdate` on they would redraw the map two more times. Spike S1 checks this in a browser.
2. **The low-detail shadow variant is a mesh split, not a copy.** The roof builder returns two meshes: `roofs` (base caps plus coarse roof volumes, `castShadow = true`) and `roofDetail` (finials, merlons, trim, `castShadow = false`). Both draw in the colour pass. Only `roofs` draws in the shadow pass. This avoids a second render call and a second layer. It costs one extra draw call in the main pass.
3. **One merged mesh serves both the Actor shadow and the through-wall silhouette.** `actorSilhouettes` holds the five Actors as low-poly bodies (at most 1,200 triangles each) in one geometry, with a per-vertex actor index and five model matrices in a uniform array. In the colour pass it draws with `GreaterDepth` as the x-ray outline. In the shadow pass it draws through a custom depth material. That is 1 call for the five outlines and 1 call for the five shadows. The silhouette pose is static (no limb swing). The shadow pose is also static.
4. **The Tracking_Spotlight pool reuses the ground-disc `InstancedMesh`.** The mesh grows from 5 to 10 instances: instances 0 to 4 stay the discs, 5 to 9 are the pools. This adds 0 draw calls.
5. **The Colour_Grade replaces `OutputPass` with `GradeOutputPass`.** It runs the same tone mapping and sRGB conversion, plus a luminance-preserving split tone, plus the vignette. One full-screen draw replaces two. Low keeps its direct render and gets no grade (Open Question 5).
6. **See-through fade runs in the existing merged draws.** Walls and both roof meshes get a per-vertex building index `aBid`. A small R8 data texture holds one fade byte per building. The vertex shader reads the byte and passes it as a flat varying. The fragment shader discards by a 4×4 Bayer mask and keeps edge pixels so the building outline stays. The shadow depth materials do not read the fade table, so a faded building keeps its full shadow.
7. **Occluders come from the old cap code, turned around.** `heights.ts` keeps `streetTargets` and its edge grid walk. The cap rule (limit a building's height) is removed. The same walk now answers "which footprints does the sight line from this point to the camera cross below the sight line's height", per frame, for about 55 points.
8. **Heights are no longer limited by view.** A building height is the tag height or the seeded height, clamped to 45 m. The camera fit uses the slab, with a fallback.

### Module layout

Each file stays at or under about 300 lines. New code lives under `game/render3d/` and is reached only from the lazily loaded render3d chunk (Requirement 7.10).

```
game/render3d/
  shadow/shadow-config.ts       pure: map size, frustum fit, bias for a stage and tier
  shadow/shadow-rig.ts          applies config to renderer and moonlight; tier switch; needsUpdate per frame
  city/heights.ts               REWRITTEN: buildingHeight, clampHeight, streetTargets (no caps)
  city/max-height.ts            MAX_HEIGHT = 45, MAX_TOTAL_HEIGHT = 59
  city/roof-style.ts            pure: style choice from seed, area, height rank
  city/roof-gothic.ts           geometry for parapet, gable, hip (pure buffers)
  city/roof-towers.ts           geometry for turret, spire, bell tower
  city/roof-trim.ts             pure: fit style set to the tier's triangle allowance
  city/roof.ts                  REWRITTEN: buildRoofs returns { coarse, detail } buffers with aBid, uv
  city/occlusion.ts             edge grid, findOccluders(pose, targets)
  city/fade-state.ts            pure: stepFade(prev, target, dt, reduceMotion)
  city/facade-detail.ts         pure: material choice per building, pattern mean tables
  city/roof-texture.ts          generated slate and tile DataTexture bytes
  fade-material.ts              GLSL chunks (vertex read, fragment dither) shared by walls and roofs
  wall-shader.ts                split from window-texture.ts: arches, brick, stucco, stone, shadow receive
  actor-silhouettes.ts          merged mesh, matrix upload, colours
  spotlights.ts                 writes pool instances; spotlight-model.ts is the pure model
  pipeline/grade.ts             pure gradeColour and constants
  pipeline/grade-pass.ts        GradeOutputPass (GLSL generated from grade.ts constants)
  frame-check/ (changed)        classes, id-render, metrics, hook, f4-diagnose.ts
scripts/check-bundle.ts         report only
```

## Components and Interfaces

### 1. Bundle_Guard report (Requirement 1.1 to 1.5)

`scripts/check-bundle.ts` keeps `FORBIDDEN_IN_ENTRY`, `entryNames`, `readDist` and `checkBundle`. The gzip-sum comparison, its exported constant and its message are deleted.

```ts
export type BundleReport = {
  ok: boolean;                       // false only when an entry chunk contains WebGLRenderer
  totalGzipBytes: number;
  files: { name: string; gzipBytes: number; entry: boolean }[];
  problems: string[];                // entry chunk names that contain the text
};
export function checkBundle(files: readonly BundleFile[]): BundleReport;
```

`main()` prints one line per chunk, then `total: <KB> gzip (<n> chunks)`, then any problems, and returns 1 only when `ok` is false (or when `dist` is unreadable, which is a usage error). `tests/scripts/check-bundle.test.ts` is rewritten: properties 1 and 2 below, plus the existing `entryNames` examples. The implementing agent runs `npm run build` and `npm run check:bundle` after each stage and records the total in the task report (Requirement 1.5).

### 2. Shadows (Requirement 2)

```ts
export type ShadowConfig = {
  enabled: boolean;                  // tier is high or medium
  mapSize: 0 | 2048 | 4096;
  frustum: { left: number; right: number; top: number; bottom: number; near: number; far: number };
  lightPosition: Vec3;               // slab centre + KEY_DIR * distance
  target: Vec3;                      // slab centre
  bias: number;                      // -0.0005
  normalBias: number;                // 1.5 texels, in metres
  radius: number;                    // soft edge, 2 texels
};
export function shadowConfig(slab: SlabBox, maxHeight: number, tier: QualityTier): ShadowConfig;
```

`slab` is the slab bounding box in Scene_Space. The frustum is the light-space axis-aligned bound of the 8 corners of `[slab box] × [DECK_BOTTOM_Y, maxHeight]`, padded by one texel. `maxHeight` is `MAX_TOTAL_HEIGHT` (59 m = 45 m wall plus 14 m spire rise), so spires cast. The function is pure and the same inputs give the same output (Requirement 2.12). The frustum is fixed for a Stage, so the map does not shimmer.

`shadow-rig.ts` applies the config:

- `applyShadowTier(gl, light, config)` sets `gl.shadowMap.enabled`, `gl.shadowMap.type = PCFShadowMap` (soft in three 0.187), `gl.shadowMap.autoUpdate = false`, `light.castShadow`, `light.shadow.mapSize`, the ortho camera bounds, the bias values, and calls `light.shadow.map?.dispose()` only when the map size changes. It never touches geometry (Requirement 2.10). Programs recompile because `shadowMap.enabled` is part of three's program key.
- `markShadowDirty(gl)` sets `gl.shadowMap.needsUpdate = true`. `createPipeline` calls it once per frame before `composer.render`. The Low handle never calls it.
- `createPipeline` and `lowHandle` stop forcing `shadowMap.enabled = false`; they call `applyShadowTier`.

Caster and receiver flags (set at build, the same for all tiers; the renderer ignores them when shadows are off):

| Mesh | castShadow | receiveShadow |
| --- | --- | --- |
| `walls` (full wall mesh, F0) | yes | yes |
| `roofs` (coarse) | yes | yes |
| `roofDetail` | no | yes |
| `trees` | yes | yes |
| `actorSilhouettes` | yes (custom depth material) | no |
| `asphalt`, `sidewalk`, `streetDetail`, `deck` | no | yes |
| pickups (treats, power-ups, face) | no | no |
| contact blobs, ground discs, lamp pools | no | no |

Receiving on Lambert environment meshes is built in. The custom wall shader receives through three's shadow chunks: the wall material sets `lights: true`, merges `UniformsLib.lights`, and includes `shadowmap_pars_vertex`, `shadowmap_vertex`, `shadowmap_pars_fragment` and `getShadowMask()`. The shadow term only scales the key-light share of the wall shade. The wall shade is `0.75 + 0.25 * key`, so a shadowed wall loses at most 25% and FC1 stays safe. Spike S1 confirms the chunk integration on a `ShaderMaterial`.

### 3. Heights (Requirement 3)

```ts
export const MAX_HEIGHT = 45;               // wall height limit, m
export const SPIRE_MAX_RISE_M = 14;
export const MAX_TOTAL_HEIGHT = MAX_HEIGHT + SPIRE_MAX_RISE_M;   // 59
export const UNKNOWN_HEIGHT_MIN_M = 12;     // loader.ts
export const UNKNOWN_HEIGHT_SPAN = 25;      // 12 + hash % 25 gives 12 to 36 inclusive
export function clampHeight(raw: number): number;                 // min(raw, MAX_HEIGHT)
```

`rawHeight` in `loader.ts` keeps its order (tag height, then levels times 3.5, then seeded) and changes the seeded range from 8 to 18 m to 12 to 36 m. `scene-city.ts` replaces `scaledHeights` and `capPoses` with `clampHeight(b.height)`. Removed: `buildingCaps`, `capPosesFor`, `capPoses`, `scaledHeights`, `CAP_VIEWPORTS`, `TARGET_SPACING_M` stays for `streetTargets`. The edge grid and `walkCells` move to `city/occlusion.ts`. `BuildingSpec.cap` is removed, and so is the `cap` field in `HeightResult`. Wall and roof triangle counts do not depend on height, so taller buildings add no triangles. Window-table texture size grows with floors (about 3 times more texels at 36 m than at 14 m, still a few hundred KB at most as an R8 texture).

**Camera fit.** `framePoints(outline, buildings, mode)` gets a `mode`. `"slab"` (new default) emits points at the slab bottom and the ground only. `"roofs"` is the previous behaviour with roofs at `MAX_HEIGHT`. A constant `CAMERA_FIT_MODE` selects the mode. The implementing agent runs the readability tests with `"slab"`. If any fails, the constant is set to `"roofs"` and the failing test is reported (Requirement 3.8). Risk: the tallest northern buildings can reach above the top of the frame. A 45 m wall projects about `45 × sin(35°) ≈ 26 m` upward, and the slab margin is 20 m, so tops can pass into the 2% FC3 border. Browser FC3 decides. Open Question 8 proposes an intermediate "actual heights" fit if both modes disappoint.

### 4. Gothic roofs (Requirement 4)

```ts
export type RoofBase = "parapet" | "gable" | "hip";
export type RoofPlan = {
  base: RoofBase;
  turrets: 0 | 1 | 2;            // corner turrets with conical caps
  tower: null | "spire" | "bell";
};
export function planRoofs(
  buildings: readonly { id: number; ring: Ring; height: number }[],
  seed: number,
): RoofPlan[];
```

**Style rules (defaults, Open Question 1).**

- Base style from `hash32(seed ^ ROOF_SALT, id)`: parapet 35%, gable 30%, hip 35%. A ring that is not convex enough for a gable or hip (convexity ratio under 0.85, or area under 40 m²) falls back to parapet (a parapet only needs the ring edges).
- Turrets: a footprint with area at least `TURRET_MIN_AREA_M2 = 400` gets one turret on its sharpest convex corner. At least `TURRET_TWO_AREA_M2 = 1,200` gets a second turret on the opposite corner.
- Towers: buildings in the tallest `TOWER_POOL = 20%` by height (ties broken by id) form the pool. Exactly `ceil(0.5 × pool size)` of them, ordered by `hash32`, get a tower. 60% of towers are spires and 40% are bell towers, again by hash rank.
- Every building has a base style, so no roof is flat (Requirement 4.1). `planRoofs` is a pure function of its inputs (Requirements 4.5, 4.13).

**Geometry.** Roofs are built from the real clipped ring (Requirement 4.6). The eave ring equals the footprint ring. Features may extend outward by at most `ROOF_OVERHANG_M = 0.6`, and footprints are already clipped away from streets (`clipAll`), so features never cover a street corridor (Requirements 4.11, 4.12).

| Style | Construction | Typical triangles (estimate) | Rise |
| --- | --- | --- | --- |
| Parapet | wall-top coping strip plus box merlons every 2.4 m, 1.2 m wide, 1.0 m tall | 10 per merlon plus a coping strip of 4 per edge; an 80 m perimeter is about 340 | 1.0 m |
| Gable | ridge along the longest side of the minimum-area rectangle of the ring, two slopes, two end triangles, clipped to the ring | 24 to 60 | 3 to 6 m (0.35 × short side) |
| Hip | inset ring at 40% of the inradius, slopes between ring and inset ring, flat cap on the inset ring | `3 × edges` | 3 to 8 m |
| Turret | 8-sided drum, radius 2.2 m, 6 m tall, 8-sided cone cap 5 m | 16 + 16 + 8 = 40 | 11 m |
| Spire | square base block 3 m, 8-sided needle 10 to 14 m | 70 | up to 14 m |
| Bell tower | square tower 4 m, open belfry with four arch frames, pyramid cap 5 m | 90 | 9 to 12 m |

**Triangle allowance by tier (defaults, Open Question 2).** These are totals of roof feature triangles over all buildings in the main-pass roof meshes.

| Tier | `ROOF_ALLOWANCE` | Coarse (shadow) share | Coarse triangles | Detail triangles |
| --- | --- | --- | --- | --- |
| High | 60,000 | 40% | 24,000 | 36,000 |
| Medium | 36,000 | 40% | 14,400 | 21,600 |
| Low | 12,000 | n/a (no shadows) | n/a | n/a |

`roof-trim.ts` fits the plan set to the allowance. The trim order is deterministic: sort buildings by `hash32(seed, id)` descending, then drop in steps (parapet merlon spacing 2.4 m to 4.8 m, then towers to turrets, then second turrets, then turrets, then base style to the minimum). The minimum style is a truncated hip or low parapet strip (about `3 × edges` triangles, 4,200 for the Gaslamp's 1,409 wall segments), which every building keeps at every tier (Requirement 4.10). The tier is a build-time input, like `DETAIL`, and the allowance is not chosen at run time. The roof builder always emits coarse and detail buffers. At Low there is no shadow pass, so the split has no use, but the two meshes are kept so the Budget table stays one shape (Low draws both, 1 extra call).

The roof triangle count depends on the tier allowance, so a tier change after the scene is built rebuilds the two roof buffers (a CPU build of about 10 ms; this is an estimate to be measured). Shadows never need this rebuild: switching shadows on or off touches only renderer and light flags, which is what Requirement 2.10 asks for.

**Merged draws (Requirement 4.14).** All roofs share `roofs` and `roofDetail`. Each vertex carries `aBid` (building index) and `uv` (metres) so fade and tile texture work without per-building meshes.

**Windows (Requirement 4.7).** The arched window is a fragment-shader shape in `wall-shader.ts`. The lower 55% of the window cell is a rectangle and the top 45% is a half-ellipse. No triangles are added.

### 5. See-through occluders (Requirement 5)

```ts
export type OccluderQuery = {
  pose: { position: Vec3 };                  // camera position only
  targets: readonly (readonly [number, number, number])[];   // [x, y, z] sample points
};
export type OccluderIndex = { grid: EdgeGrid; heights: Float32Array };
export function buildOccluderIndex(rings: readonly Ring[], heights: readonly number[]): OccluderIndex;
export function findOccluders(index: OccluderIndex, q: OccluderQuery): Uint8Array;   // 1 = occluder, per building
```

**Targets.** For each Actor: its position at torso height (y = 3 m), plus the street samples of the Corridor_Zone: the `streetTargets` samples (3 m spacing) within 15 m of the Actor, at y = 0. That is about 11 points per Actor and 55 per frame.

**Test.** For a target T and camera C, the sight line rises `(C.y − T.y) / H` per metre over the horizontal distance H. A building is an occluder if the line crosses one of its ring edges at horizontal distance `s` and the line height `T.y + s × (C.y − T.y) / H` is below the building height plus roof rise (`height + rise(plan)`). The edge grid walk bounds the work. The function reads only the camera position, the target points and the static footprints (Requirement 5.6). It reads and writes no Simulation state (Requirement 5.7).

**Fade state.**

```ts
export const FADE_MAX_REMOVED = 0.85;   // share of pixels removed at full fade (Open Question 3)
export const FADE_IN_S = 0.25;
export const FADE_OUT_S = 0.4;
export const FADE_HOLD_S = 0.3;         // an occluder stays faded this long after its last hit
export function stepFade(prev: number, target: 0 | 1, dtS: number, reduceMotion: boolean): number;
```

`stepFade` moves toward the target at `1 / FADE_IN_S` or `1 / FADE_OUT_S` per second and clamps to [0, 1]. With Reduce_Motion on it returns the target (Requirement 5.5). Per-building state lives in a `Float32Array`. After each frame the changed bytes are written into an R8 `DataTexture` (256 wide, `ceil(n / 256)` tall) and `needsUpdate` is set only when a byte changed.

**Shader.** `fade-material.ts` exports two GLSL chunks.

```glsl
// vertex (walls: custom shader; roofs: onBeforeCompile)
attribute float aBid;
uniform sampler2D uFadeTable;
flat varying float vFade;
// in main: vFade = texelFetch(uFadeTable, ivec2(int(aBid) & 255, int(aBid) >> 8), 0).r;
// fragment
flat varying float vFade;
varying float vEdge;                // 1 near a wall corner, cornice or roof edge
float bayer4(vec2 p);               // 4x4 ordered dither in [0, 1)
// in main: if (vFade > 0.0 && vEdge < 0.5 && bayer4(gl_FragCoord.xy) < vFade * 0.85) discard;
```

`vEdge` comes from a per-vertex `aEdge` attribute (distance in metres to the nearest wall corner, top edge or roof edge, scaled to [0, 1] with 1 inside 0.35 m). The kept edge pixels draw in the building's own colour, brightened 20%, which is the building's Silhouette_Outline. This costs no extra draw call (Requirement 5.8). The same chunks apply at every tier (Requirement 5.9). The shadow depth material is three's default and has no fade code (Requirement 5.11). The GTAO normal render also ignores the fade, so a faded building still darkens the street edge by ambient occlusion. This is accepted.

### 6. Hidden-Actor silhouettes (Requirement 6)

```ts
export type SilhouetteSet = { mesh: Mesh; matrices: Float32Array /* 5 x 16 */; colours: Float32Array /* 5 x 3 */ };
export function buildSilhouettes(rigs: readonly RigSource[]): SilhouetteSet;
export function silhouetteColour(actor: ActorKind, form: WolfyForm, own: string): string;
```

The mesh is one `Mesh` with `renderOrder = ACTOR_RENDER_ORDER + 1`, layers `MAIN` only (no `BLOOM`, so it never enters the Bloom_Set, Requirement 6.6). Its material has `depthFunc: GreaterDepth`, `depthTest: true`, `depthWrite: false`, `transparent: true`. The fragment colour is the Signature_Colour with a rim term `rim = 1 − |dot(n, v)|`, alpha `0.35 + 0.6 × rim`. Visible only where an Actor's depth is behind the depth buffer, so it draws nothing when the Actor is not hidden (Requirement 6.3). `silhouetteColour` returns `FRIGHTENED_DISC_COLOUR` for frightened forms (Open Question 4: reuse the existing `palette.frightenedWolfy`), else the existing disc colour of the Actor. The existing front outline hulls are untouched (Requirement 6.8). The mesh uses 1 draw call for all five outlines (limit: 5).

### 7. Facade and roof detail (Requirement 7)

All procedural, no network, no photographs (Requirement 7.2).

- **Wall materials.** `facade-detail.ts` picks a surface per building: brick 40%, stucco 35%, stone 25%, by `hash32`. The fragment shader draws a running-bond brick (course 0.9 m by 0.45 m, mortar lines 8% of the course), a stucco noise (two octaves of hash noise, amplitude 0.05), or ashlar blocks (1.5 m by 0.75 m, mortar 6%). Each pattern multiplier has mean 1.0 within 1% and range [0.82, 1.12], so the mean wall luminance does not move (Requirement 7.6). The TS mirror `patternMultiplier(kind, u, v)` is tested for mean and range.
- **Windows.** Lit colour is `uWindowLit × tint`, with `tint` from `hash32(seed, windowIndex)` in ±8% on red and green and ±12% on blue, kept warm (`r ≥ g ≥ b`). The lit table is unchanged, so the lit-window count and the Bloom_Set area do not change (Requirement 7.7).
- **Roof tiles and slate.** `roof-texture.ts` generates a 64×64 `DataTexture` (slate rows with a per-tile value jitter of ±8% and darker joints) from the Seed, mean luminance 0.92. The roof Lambert material gets `map` with repeat wrapping, and the vertex colour factor is divided by 0.92 so the mean roof value stays in the existing roof band. Roof vertices carry `uv` in metres divided by 2.
- **Budget.** No new triangles, calls or render targets (Requirements 7.8, 7.9). Window-table and roof texture bytes stay in the render3d chunk (Requirement 7.10).

### 8. Tracking spotlights (Requirement 8)

```ts
export type SpotlightInput = {
  actor: ActorKind; form: WolfyForm; den: boolean;
  x: number; z: number; discDiameter: number; tick: number; reduceMotion: boolean;
};
export type SpotlightOut = { colour: string; intensity: number; diameter: number };
export const POOL_SCALE = 1.35;            // pool diameter = disc diameter x 1.35
export const DEN_DIM = 0.4;
export function spotlightFor(i: SpotlightInput, slabDistance: (x: number, z: number) => number): SpotlightOut;
```

- Colour: Signature_Colour from the existing disc constants (`WOODY_DISC_COLOUR`, `WOLFY_DISC_COLOUR`, `DRAC_DISC_COLOUR`, `MUMMIE_DISC_COLOUR`, `FRANKY_DISC_COLOUR`). Frightened forms use `FRIGHTENED_DISC_COLOUR`.
- Intensity: 1.0, times `DEN_DIM` in the den. The pulse is `discPulse(tick, reduceMotion)`, which is exactly 1 under Reduce_Motion (Requirement 8.5).
- Size: `POOL_SCALE × discDiameter`, then limited so the circle stays at least 6 m inside the slab edge (`slabDistance`), the same margin rule as the disc cap (Requirement 8.7).
- Drawing: instances 5 to 9 of the ground-disc mesh. The shared material becomes a small `onBeforeCompile` patch: a per-instance attribute `aPool` (0 = flat disc, 1 = pool). A pool fragment has colour `instanceColor`, normal alpha blending, and alpha `0.55 × (1 − r)²` for `r` from the disc edge (`1 / POOL_SCALE`) to the pool edge, and alpha 0 inside the disc edge. The pool is a ring around its disc, so draw order between a pool and a disc does not matter and the existing disc indices 0 to 4 stay as they are. The visible ring is `(POOL_SCALE − 1) / 2 = 17.5%` of the disc diameter on each side.
- Layers `MAIN` only: no `BLOOM`, no `AO` (Requirement 8.8). No `castShadow`, no light object (Requirement 8.6; the light count stays 2).
- **Light cone (Open Question 7).** Default off. A cone is one extra `InstancedMesh`, 1 call, 80 triangles, additive, alpha at most 0.12. It would sit over the Actor in the play view and lower the FC5 ratio, so the default is no cone.

### 9. Colour grade (Requirement 9)

```ts
export const GRADE_SHADOW_GAINS = [0.94, 0.99, 1.08] as const;   // cool
export const GRADE_LIGHT_GAINS  = [1.08, 1.00, 0.90] as const;   // warm
export const GRADE_W_LOW = 0.08;   // linear luminance where the shadow tint ends
export const GRADE_W_HIGH = 0.5;   // linear luminance where the lamplight tint is full
export function gradeColour(rgb: readonly [number, number, number], strength?: number): [number, number, number];
```

`gradeColour` works on linear display colour after tone mapping and before sRGB encoding:

1. `Y = 0.2126 r + 0.7152 g + 0.0722 b`, `w = smoothstep(GRADE_W_LOW, GRADE_W_HIGH, Y)`.
2. `g = mix(shadowGains, lightGains, w)`, then normalised so `0.2126 g_r + 0.7152 g_g + 0.0722 g_b = 1`. This normalisation alone keeps a pixel's luminance only when the pixel is neutral grey (r = g = b). For a coloured pixel, `Y(rgb × g)` differs from `Y(rgb)`, so task 11.1 added a rescale in step 3.
3. `out = clamp(rgb × g × (Y(rgb) / Y(rgb × g)), 0, 1)`: `gradeColour` rescales each pixel to its own luminance, so luminance is preserved per pixel.

Because luminance is preserved (except for channels clamped at 1), the WCAG relative luminance and every contrast ratio measured by FC1, FC2, FC5 and the sprite-to-ring rule stay the same (Requirements 9.3, 9.5). The HUD is HTML over the canvas and is not graded (Requirement 9.4). `grade-pass.ts` builds its GLSL from the same constants, so the TS function and the shader cannot differ. The pass reuses `OutputPass`'s tone mapping and colour-space includes, and draws the vignette at the end (Decision 5). `createPipeline` passes `strength` 1 at High and Medium. Draw calls: the output pass replaces `OutputPass` (1 call) and the separate vignette (1 call) with 1 call. No render target is added (Requirement 9.6).

**Low (Open Question 5).** Default: no grade. Low has no composer, and a grade would need either a composer (a render target and a full-screen pass) or an approximation baked into light and fog colours that moves the Environment_Value_Band numbers. Low keeps the direct render and the vignette quad.

### 10. Treats (P1) and Drac (D1) (Requirements 13, 14)

**Bone.** `buildBoneGeometry` becomes a shaft cylinder with 8 radial segments, open ended (16 triangles), plus four lobes, each a `SphereGeometry(0.55, 4, 2)` rotated onto the x axis (8 triangles each, 32 in total): 48 triangles, within the 40 to 60 range. Extent stays 4.6 m (poles on the x axis). The bloom proxy changes from the 36-triangle three-box shape to the existing 12-triangle `buildBoneAoBoxGeometry`, and `TREAT_BLOOM_INTENSITY` drops from 0.5 to 0.25. The treat material, the eaten, hidden and respawn logic, and `visibleTreatIndices` are unchanged. `castShadow` stays false.

**Drac.** The bell constant in `characters/drac.ts` changes to a deeper violet. Deeper means more saturated, not darker: FC5 needs the Actor mean luminance well above the ring (with a ring mean near 0.03, the Actor mean must be near 0.19 or more). The test pins hue in 255° to 285°, saturation at least 0.65, and albedo relative luminance at least the current bell's. The bell radius grows by 1.4 (`DRAC_BELL_RADIUS_SCALE`), the outline hull is built from a mesh that includes the bell, and the cape flare grows so the silhouette area rises by about 85%, from about 141 clean pixels to at least 260 at 1920×1080 (a margin of 1.3 over 200). The footprint cap (`ACTOR_FOOTPRINT_CAP_M` 28 m) is checked in the same test. The other four rigs are compared by geometry hash and must not change (Requirement 14.6).

### 11. Frame-check hook changes (Requirements 10, 11, 12)

New classes, inserted before `other`: `spotlightWoody`, `spotlightWolfy`, `spotlightDrac`, `spotlightMummie`, `spotlightFranky`. `CLASS_ID` is computed, so ids shift and no code hard-codes them. `RING_EXCLUDED_CLASSES` is unchanged, and the FC5 ring excludes the pool class of the Actor under test only (Requirement 10.5):

```ts
export function ringExcluded(actor: ActorClass): readonly ClassName[];   // base list + that actor's own pool class
```

`id-render.ts` changes:

- `groundDiscs` instances get their class by instance index through `instanceColor` (instances 0 to 4: pool of actor k; 5 to 9: `actorDisc`). The hook writes the class ids into `instanceColor` for the ID frame and restores them afterwards.
- `idMaterial` copies `depthFunc`, so the `GreaterDepth` silhouette keeps its meaning. `actorSilhouettes` gets a per-vertex class from `aActor`, so hidden pixels count as the Actor (Requirement 10.6).
- `mergeFadeIds(apply, solid)` (pure): pixels that are `sky` in the apply frame (dither discards on) and a building class in the solid frame (fade table forced to 0) take the building class (Requirement 10.7). The hook renders both frames; FC5 and F4 read the apply frame and FC3 reads the merged frame.
- `run()` settles every fade to its target first, so reports are reproducible.
- `run({ ablate })` takes `"pools" | "pickups" | "discs"` and returns F4 counts per ablation (see the F4 section).
- The report adds `fc1.wallPixels` and `fc1.roofPixels` (Requirement 12.6) and, for FC5, each Actor's visible pixel count including silhouette pixels.

## Data Models

```ts
type BuildingSpec = { id; sub; ring; rawHeight; height; areaM2; plan: RoofPlan; bid: number };  // cap removed
type CityData = {
  footprints: readonly BuildingSpec[]; footprintRings: readonly Ring[];
  walls: WallBuffers;                    // + aBid, aEdge
  wallsLow: WallBuffers;                 // unchanged (AO and bloom occluders)
  roofs: RoofBuffers;                    // coarse: positions, normals, colors, uv, aBid, aEdge, indices
  roofDetail: RoofBuffers;               // fine features, same attributes
  roofsLow: RoofBuffers;                 // cap-only occluders, unchanged
  windows: WindowTable; green; plaza;
  occluders: OccluderIndex;
};
type FadeState = { values: Float32Array; table: Uint8Array; texture: DataTexture; dirty: boolean };
```

`WallBuffers` and `RoofBuffers` gain `bid: Float32Array` and `edge: Float32Array`. Every other existing field is unchanged. Seeds: the existing `hash32(seed, key)` from `prng.ts` for every choice (Requirement 15.3). No `Math.random()`.

## Frame_Budget

Method: counts are summed over every pass (shadow depth draws, main, GTAO normal render, bloom emitter render, full-screen passes, vignette), with Woody, four Monsters, all pickups, discs and pools. The base is Spec B's measured table (task 17.2), then each change is applied. All "estimate" rows are replaced by measurements in the Measured results section by the tasks.

### Base and the P1 saving (measured base, computed change)

| Tier | Spec B measured | P1 bone 288 to 48 triangles (475 bones) | Bloom proxy 36 to 12 | Vignette folded | After Stage 0 |
| --- | --- | --- | --- | --- | --- |
| High | 245,689 / 74 | −114,000 | −11,400 | −2 tris, −1 call | 120,287 / 73 |
| Medium | 218,157 / 59 | −114,000 | −11,400 | −2, −1 | 92,755 / 58 |
| Low | 193,097 / 35 | −114,000 | 0 (no bloom) | 0 (Low keeps its vignette) | 79,097 / 35 |

The 475 bones come from `136,800 / 288` (Spec B Measured results). The AO proxy (12 triangles, 5,700 in total) is unchanged.

### New features by tier (calls / triangles, added to the Stage 0 figure)

| Feature | High | Medium | Low | How it is counted |
| --- | --- | --- | --- | --- |
| Shadow pass: walls | 1 / 13,000 | 1 / 13,000 | 0 | walls mesh, 14,927 − 1,927 roof triangles |
| Shadow pass: roofs (coarse) | 1 / 25,927 | 1 / 16,327 | 0 | 1,927 base caps plus coarse features (24,000 or 14,400) |
| Shadow pass: trees | 1 / 4,108 | 1 / 4,108 | 0 | `trees` instanced mesh |
| Shadow pass: Actors | 1 / 6,000 | 1 / 6,000 | 0 | `actorSilhouettes` through the depth material, estimate |
| **Shadow pass total** | **4 / 49,035** | **4 / 39,435** | **0 / 0** | |
| Roof features, main pass (`roofDetail` mesh, 1 extra call) | 1 / 60,000 | 1 / 36,000 | 1 / 12,000 | tier allowance |
| Through-wall silhouettes (`actorSilhouettes`, main pass) | 1 / 6,000 | 1 / 6,000 | 1 / 6,000 | estimate, 1,200 per Actor |
| Spotlight pools (5 more instances of a 24-triangle disc) | 0 / 120 | 0 / 120 | 0 / 120 | |
| See-through fade | 0 / 0 | 0 / 0 | 0 / 0 | shader only |
| Facade and roof detail | 0 / 0 | 0 / 0 | 0 / 0 | shader and one small texture |
| Colour grade | 0 / 0 | 0 / 0 | none | replaces output pass |
| Light cone (off by default) | +1 / +80 | +1 / +80 | 0 | not in the totals |

### Result per tier, per pass

| High | main | shadow | GTAO | bloom | fixed | calls |
| --- | --- | --- | --- | --- | --- | --- |
| Triangles | 144,999 | 49,035 | 27,744 | 13,645 | 19 | |
| Calls | 35 | 4 | 12 | 9 | 19 | |
| **Total** | | | | | | **235,442 triangles (margin 14,558), 79 calls (margin 1)** |

| Medium | main | shadow | bloom | fixed |
| --- | --- | --- | --- | --- |
| Triangles | 121,215 | 39,435 | 13,645 | 15 |
| Calls | 36 | 4 | 9 | 15 |
| **Total** | | | | **174,310 triangles (margin 75,690), 64 calls (margin 16)** |

| Low | main | fixed (vignette) |
| --- | --- | --- |
| Triangles | 97,215 | 2 |
| Calls | 36 | 1 |
| **Total** | | **97,217 triangles (margin 152,783), 37 calls (margin 43)** |

The High call margin is 1. Every call in the new features is justified above, and the design has already used its call savers (merged silhouette mesh, pool in the disc mesh, vignette fold, mesh split instead of layers). Three consequences:

- The light cone cannot be enabled at High (it would take High to exactly 80, and Spec D work would have no room). Default off.
- The High roof allowance is the lever for triangles. The shadow's roof cost grows by 0.4 per roof triangle, so each 10,000 roof triangles cost 14,000 in total.
- If any measured call count passes 80 at any tier, the agent stops and reports (Requirement 1.8). It does not raise a cap.

### Stage gates (Requirement 16)

| Stage | Content | High | Medium | Low |
| --- | --- | --- | --- | --- |
| 0 | P1 bone and bloom proxy (13.1 to 13.5), `GradeOutputPass` with strength 0 and folded vignette | 120,287 / 73 | 92,755 / 58 | 79,097 / 35 |
| 1 | Shadows (Requirement 2), `actorSilhouettes` built, drawn invisible | 151,322 / 78 | 123,790 / 63 | 85,097 / 36 |
| 2 | Heights, roofs, fade, x-ray silhouettes (3 to 6) | 235,322 / 79 | 174,190 / 64 | 97,097 / 37 |
| 3 | Facade detail (7) | 235,322 / 79 | 174,190 / 64 | 97,097 / 37 |
| 4 | Spotlights (8) | 235,442 / 79 | 174,310 / 64 | 97,217 / 37 |
| 5 | Grade strength 1 (9) | 235,442 / 79 | 174,310 / 64 | 97,217 / 37 |
| 6 | D1 Drac (14) and bloom tuning (13.3) | about the same | about the same | about the same |

Without Stage 0, Stage 1 at High starts from 245,689 triangles and 74 calls. Even the cheapest caster set (walls, base caps and trees, 19,035 triangles in 3 calls) takes it to 264,724 triangles, over 250,000. Stage 0 uses only requirements 13.1 to 13.5, the vignette fold and a pass-through grade pass. It does not change what the player sees except the bones. Forest approved moving it ahead (Resolved Question 9), as task 12.1 first. The vignette fold and pass-through grade pass follow in task 11.1. After each stage the implementer reports triangles and draw calls per tier. If a cap would be exceeded, the agent stops and reports, per Requirement 16.3, and never raises the cap.

The budget tests change in these places: `city/budget-model.ts` gets `shadow`, `silhouette`, `spotlight` rows and new `Counts` fields (`roofAllowance`, `shadowCasters`); `leverLadder` gets caster-detail levers (trees out of the shadow pass, then roof coarse share 40% to 25%, then actor shadow off) before any map-size lever (Requirement 2.13); `scene-stats.ts` gets `countShadow(root, layerMask)` that sums visible meshes with `castShadow` in the camera's layers; `triangle-split.test.ts`, `scene-budget.test.ts` and `pass-cost.ts` add the shadow pass as its own column (Requirement 1.9). The caps stay `Object.freeze`d constants with a test on their values.

## F4 investigation approach (Requirement 11)

Observed in Spec B: kerb pixels were found (FC2 passed at Low, ratio 2.16), crosswalks were visible by eye ("faint dashed squares"), and `laneMarkingPixels` and `crosswalkPixels` were both exactly 0 at both tiers. A kerb found and a crosswalk that exists but counts 0 points at the measurement path or at what covers the detail, not at missing geometry. Candidate causes, ordered by evidence:

| # | Cause | Why it fits | Check | Fix if confirmed |
| --- | --- | --- | --- | --- |
| H1 | **Lamp pools cover the crosswalks and nearby dashes in the ID frame.** Pools are 14 m radius at y 0.12, and the ID frame draws additive decals as opaque flat class `lampPool` | Crosswalks sit at the junction, where the lamps are. A 14 m pool covers the whole stripe area | Ablation `pools`: render the ID frame without `lampPools` and count again | The hook counts F4 from an ID frame without pools. The pool glow is light on the same surface, so the marking is still lit in the colour frame |
| H2 | **Dashes are too narrow for the clean-pixel rule.** A pixel counts only if its 3×3 neighbourhood is one class. A dash 0.6 m wide is about 1 to 2 px across (estimate: roughly 2.7 px/m horizontally and 1.5 px/m vertically at 1920×1080) | Lane markings are 0 in both tiers | CPU `projectedDetail(viewport, pose)` returns the estimated clean pixels from quad sizes (below) | `DASH_WIDTH_M` 0.6 to 2.0 and dash length 8 m kept. This is a visible change to the street paint (Open Question 12) |
| H3 | **Treats hide the centreline dashes** (Spec B gate note) | Treats sit on the centreline | Ablation `pickups` | Keep enough dash visible (Requirement 11.6): test below. If short, shift dash phase per corridor so dashes fall between treats |
| H4 | **Depth precision.** Near 1, far 2000 at a camera distance of several hundred metres gives about 2 to 3 cm depth resolution. Dashes at y 0.01 and crosswalks at y 0.012 can lose the depth test against the asphalt in the 24-bit ID target | Kerbs are 0.2 m tall, so they survive | Ablation `lift`: draw the ID frame with `streetDetail` raised 0.1 m. A jump in counts confirms | Raise `MARKING_Y` and `CROSSWALK_Y` to 0.05 and `polygonOffset` factor to −2, or raise the camera near plane to `0.25 × distance` |
| H5 | Class array misaligned with vertices (`detail.classes[i] ?? 0` falls back to kerb) | Would give kerb for everything, which matches a found kerb | CPU test: `classes.length === vertexCount` and counts of MARKING and CROSSWALK are above 0 | Fix the builder. Lowest probability: the bake reads the same array and the crosswalks are visibly painted |

Procedure for the implementing agent and for Claude's browser gate:

1. **CPU first (agent).** Test A: `detail.classes.length` equals the vertex count and both MARKING and CROSSWALK are present (H5). Test B: `projectedDetail` for each test viewport returns estimated clean pixels for markings and crosswalks (H2). Test C: for the real Gaslamp maze, the fraction of dash arc length not covered by a treat footprint is at least `0.35` (H3, Requirement 11.6). Test D: the lamp pool disc covers a stated share of crosswalk quad area (H1), computed from `POOL_RADIUS_M` and lamp positions.
2. **Browser ablation (Claude).** `window.__frameCheck.run({ ablate: ["pools"] })`, then `["pickups"]`, then `["pools","pickups"]`, then `["lift"]`. The report adds `f4.ablations: { name, laneMarkingPixels, crosswalkPixels }[]`. The cause is the ablation that moves the counts above `minDetailPixels`.
3. **Report the cause** in the task report and the browser gate note (Requirement 11.2), with the numbers.
4. **Apply only the matching fix**, then re-run F4 at every tier (Requirements 11.4, 11.5).

`projectedDetail` is pure: it projects each marking and crosswalk quad with `projectToCanvas`, takes the screen-space width and height of the axis-aligned bound, and estimates clean pixels as `max(0, w − 2) × max(0, h − 2)`. It is a lower bound, so a pass in CPU test is a necessary check and the browser remains the gate.

## Error Handling

| Failure | Behaviour |
| --- | --- |
| Shadow map allocation fails or the first shadow draw throws | `createPipeline` already catches and returns the low handle; `applyShadowTier` is called with `low` and logs one warning through the existing `warn` hook |
| `GradeOutputPass` fails to compile | The pass list falls back to `OutputPass` (no grade), one warning. Frames keep rendering |
| Fade table texture cannot be created | Fade is disabled (all bytes 0). Buildings stay opaque; the silhouette outlines still show the Actors |
| `actorSilhouettes` build fails | No silhouette mesh and no Actor shadow. Spotlight discs still show through walls |
| Roof plan cannot fit a ring (degenerate polygon) | The building gets the minimum style; if even that fails the ring is skipped like a degenerate footprint today |
| Occluder query gets a camera at or below the ground | Returns no occluders (the old `cam.y > 0` guard) |
| Context loss | The existing `watchContext` swap to Renderer_2D. Textures and the shadow map are recreated by three on restore; the fade texture sets `needsUpdate` on restore |
| Three consecutive failed frames | Existing `MAX_CONSECUTIVE_FAILURES` path requests Low |

## Testing Strategy

**Dual approach.** fast-check properties (at least 100 runs each, `propConfig` from `tests/support/prop-config.ts`, tag format `Feature: visual-gothic-tracking, Property N: ...`) cover the pure modules. Example tests cover constants, flags, shader strings and the staged budget table. Browser Frame_Checks stay Claude's gate. The implementing agent records that the CPU tests pass and the browser run is pending (Requirement 10.8).

**Existing tests that must change.** `tests/game/render3d/city/heights.test.ts` (caps removed; replaced by height rules), `frame-points.test.ts` (`MAX_HEIGHT` is 45; new `mode`), `scene-city.test.ts` (slab fill threshold re-derived for the slab fit), `tests/game/render3d/readability-occlusion.prop.test.ts` and `tests/support/occlusion.ts` (the "no hidden street point" rule becomes "every hiding building is in the occluder set"), `tests/game/render3d/lighting.test.ts` (castShadow true), `budget-model.test.ts`, `budget-ladder-check.test.ts`, `pipeline/triangle-split.test.ts`, `scene-budget.test.ts`, `pass-list` tests (GTAO kept), `tests/scripts/check-bundle.test.ts`, bone geometry tests, `environment-band.test.ts` (shadowed values: the ambient-only value must stay in the band). Each removed assertion is listed in the task report (Requirement 3.9).

**Spikes (first task of the stage that needs them; each has a stated fallback).**

| Spike | Question | Fallback if it fails |
| --- | --- | --- |
| S1 | Does `shadowMap.autoUpdate = false` plus one `needsUpdate` draw the map once per frame, and do three's shadow chunks work in the wall `ShaderMaterial`? | If the chunks cannot be used, the wall shader samples the shadow map with its own PCF using `uShadowMap` and `uShadowMatrix` uniforms |
| S2 | Does a custom depth material on `actorSilhouettes` (matrix array) work, and what is the real triangle count of the merged bodies? | Set `castShadow` on the five rig bodies (9 more calls). If that breaks the 80-call cap, stop and report |
| S3 | Does `GreaterDepth` with the composer's MSAA depth buffer show the silhouette only behind walls? | Render the silhouette in a pass after RenderPass with the depth texture bound |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Redundant criteria were merged before writing these. The per-tier budget criteria (1.7, 1.9, 2.11, 7.8, 7.9, 8.11, 9.6) collapse into the budget property. The flag criteria (2.1, 2.7, 2.10) collapse into the shadow configuration and caster properties. Style determinism criteria (4.5, 4.13) collapse into the roof plan property. Spotlight rules (8.1 to 8.5) collapse into the spotlight model property. Height criteria (3.1 to 3.4, 3.6) collapse into the two height properties.

### Property 1: Bundle report never fails on size

For any set of chunks of any sizes in which no entry chunk contains the text `WebGLRenderer`, `checkBundle` returns `ok: true` with no problems, `totalGzipBytes` equals the sum of the per-chunk gzip sizes, `files` has one entry per chunk, and the script's exit code is 0.

**Validates: Requirements 1.1, 1.2, 1.4**

### Property 2: Entry chunk with WebGLRenderer fails

For any set of chunks and any entry chunk into which the text `WebGLRenderer` is inserted at any position, `checkBundle` returns `ok: false`, a problem that names that chunk, and the exit code is non-zero.

**Validates: Requirements 1.3, 1.4**

### Property 3: Every tier fits the Frame_Budget

For any tier, any roof allowance from 0 up to that tier's allowance, any tree scale in [0, 1] and any shadow caster setting on the lever ladder, the modelled and the counted scene cost (shadow pass, main, GTAO, bloom, full-screen passes, vignette) is at most 80 draw calls and at most 250,000 triangles, the cost is non-decreasing in the roof allowance, and the cap constants are 80 and 250,000.

**Validates: Requirements 1.7, 1.9, 2.11, 7.8, 7.9, 8.11, 9.6, 13.5**

### Property 4: Shadow configuration follows the tier and is fixed

For any slab box, any maximum height and any tier, `shadowConfig` enables shadows exactly when the tier is `high` or `medium`, gives map size 4096, 2048 and 0 for High, Medium and Low, returns equal configurations on repeated calls, and has an orthographic frustum that contains all 8 corners of the slab box extruded to the maximum height when transformed into light space.

**Validates: Requirements 2.1, 2.3, 2.7, 2.12**

### Property 5: Casters and receivers are exactly the specified meshes

For any built scene (any seed and any city), the meshes `walls`, `roofs`, `trees` and `actorSilhouettes` have `castShadow` true, `roofDetail` and every pickup mesh, contact blob, disc and pool have `castShadow` false, and every Environment mesh has `receiveShadow` true.

**Validates: Requirements 2.4, 2.5, 2.6, 2.8, 8.6, 13.8**

### Property 6: Tier changes do not touch geometry

For any sequence of tier changes among `high`, `medium` and `low`, applying the shadow tier changes only the renderer and light shadow flags, and every Building_Mesh, Tree and Environment geometry keeps its object identity and vertex count.

**Validates: Requirements 2.10**

### Property 7: Building heights follow the tag, the seed and the limit

For any building entry and any seed, the height equals the `height` tag when present, else `levels × 3.5` when present, else a seeded value from 12 m to 36 m inclusive; the final height is `min(raw, 45)`; `MAX_HEIGHT` is 45; and two builds with the same seed and file give the same heights.

**Validates: Requirements 3.1, 3.2, 3.3, 3.6**

### Property 8: Height order is kept below the limit

For any two buildings whose raw heights are both at most 45 m, the one with the greater raw height has a final height greater than or equal to the other, and no height is reduced for any reason other than the 45 m limit.

**Validates: Requirements 3.4, 3.5**

### Property 9: Roof plans are deterministic, non-flat and follow the rules

For any seed and any list of footprints with heights, `planRoofs` returns equal plans on repeated calls; every building has a base style; a building has a turret exactly when its area is at least `TURRET_MIN_AREA_M2`; and the number of towers among the tallest 20% equals `ceil(0.5 × pool size)`.

**Validates: Requirements 4.1, 4.3, 4.4, 4.5, 4.13**

### Property 10: Roof geometry stays inside its footprint

For any convex footprint ring and any roof plan, every roof vertex lies inside the ring offset outward by `ROOF_OVERHANG_M`, the eave ring equals the input ring, and for the Gaslamp rings no roof vertex lies inside a street corridor polygon or outside the slab outline.

**Validates: Requirements 4.6, 4.11, 4.12**

### Property 11: Roof triangles obey the tier allowance

For any footprints, seed and tier, the roof feature triangle total is at most the tier allowance (60,000, 36,000, 12,000), the Low total is at most the High total, every building still has a non-flat roof at every tier, and the number of building meshes does not depend on the number of buildings.

**Validates: Requirements 4.9, 4.10, 4.14**

### Property 12: Occluder set equals the exact sight-line test

For any camera position, any set of actor and corridor target points and any building heights, `findOccluders` marks exactly the buildings that an independent exact segment-versus-prism test finds between the camera and some target, and the result depends only on the camera position, the targets and the footprints.

**Validates: Requirements 5.1, 5.6, 5.10**

### Property 13: Fade state is bounded, monotone and immediate under Reduce_Motion

For any previous value in [0, 1], any target in {0, 1}, any step length and any Reduce_Motion setting, `stepFade` stays in [0, 1], moves toward the target by at most the step length times the rate, and equals the target after one step when Reduce_Motion is on; and after enough steps with target 0 every value reaches 0.

**Validates: Requirements 5.3, 5.4, 5.5**

### Property 14: Dither mask keeps the outline

For any fade value f in [0, 1], the share of the 4×4 dither cells discarded is non-decreasing in f, is 0 at f = 0, is at most 0.85, and no pixel flagged as an edge pixel is ever discarded.

**Validates: Requirements 5.2**

### Property 15: Fade and spotlight code leave inputs unchanged

For any deep-frozen game state, `findOccluders`, `stepFade` and `spotlightFor` return without throwing and leave the state equal to a deep copy taken before the call.

**Validates: Requirements 5.7, 8.12**

### Property 16: Silhouette colour follows the Actor and the form

For any Actor and any form, `silhouetteColour` returns the outline tint of the Actor's Signature_Colour unless the form is frightened, in which case it returns the outline tint of the frightened colour; and each outline tint has a contrast ratio of at least 3:1 against the darkest and the lightest Environment colour in the Value band.

Decision (Spike S3, Forest): the through-wall outline uses brightened outline tints (the Signature_Colour mixed toward white, same hue, WCAG luminance at least 0.64) because the raw Signature_Colours failed 3:1 against the lightest Environment colour; Signature_Colours elsewhere (bodies, spotlights, discs) are unchanged.

**Validates: Requirements 6.1, 6.2, 6.7**

### Property 17: Spotlight model

For any Actor, form, den flag, position, disc diameter, tick and Reduce_Motion setting, `spotlightFor` returns the Signature_Colour (frightened colour when frightened), intensity multiplied by `DEN_DIM` in the den, a diameter of at least the disc diameter unless limited by the slab, a circle that stays at least 6 m inside the slab edge, and, when Reduce_Motion is on, identical output for any two ticks.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.13**

### Property 18: Spotlight pool is visible

For any test viewport and any Actor position on the street graph, the estimated screen area of the pool that is not covered by the disc is at least `minDetailPixels` for that viewport.

**Validates: Requirements 8.10**

### Property 19: Colour grade preserves luminance and shifts hue as specified

For any linear colour in [0, 1]³, `gradeColour` is deterministic; its relative luminance equals the input's within 1e-6 when no channel clamps and is not higher when one does; a colour with luminance at most `GRADE_W_LOW` has a blue-to-red ratio at least as high as before; and a colour with luminance at least `GRADE_W_HIGH` has a red-to-blue ratio at least as high as before.

**Validates: Requirements 9.2, 9.3, 9.8**

### Property 20: Colour grade keeps contrast ratios

For any two linear colours, the WCAG contrast ratio after `gradeColour` is within 2% of the ratio before, so any pair at least 3:1 stays at least 2.94:1 and the Actor-to-ring ratio keeps its FC5 margin, and the pass list at High and Medium ends in the grade pass.

**Validates: Requirements 9.1, 9.5**

### Property 21: Frame-check classes are counted as specified

For any synthetic ID frame, spotlight pool pixels are counted in their own class and not as asphalt; the FC5 ring of an Actor excludes only that Actor's own pool class (other pools stay in the ring); pixels drawn by the through-wall silhouette count as that Actor; and `mergeFadeIds` turns exactly the pixels that are sky in the apply frame and a building class in the solid frame into that building class.

**Validates: Requirements 10.4, 10.5, 10.6, 10.7**

### Property 22: Detail classes are counted and scaled

For any ID frame that contains a block of at least 3×3 pixels of the lane-marking class, `laneMarkingPixels` is non-zero (and likewise for crosswalks), and for any frame size `minDetailPixels` equals `max(1, round(200 × area / (1920 × 1080)))`.

**Validates: Requirements 11.1, 11.7**

### Property 23: Street detail is large enough and not buried by treats

For any test viewport, the estimated clean pixel count of lane markings and of crosswalks at the fitted pose is at least `minDetailPixels`, the detail class array has one class per vertex, and for the Gaslamp maze at any seed at least 35% of the dash arc length is not covered by a treat footprint.

**Validates: Requirements 11.3, 11.4, 11.6**

### Property 24: Walls are visible with a margin

For any test viewport, the estimated projected area of south-facing wall surface at the fitted pose is at least 5 times `MIN_CLASS_PIXELS` (1,000 pixels at 1920×1080, scaled by area elsewhere), and the estimated Bloom_Set share (lit windows, treat proxies, lamp heads) is at most 0.02 at every tier.

**Validates: Requirements 7.7, 12.4, 12.5**

### Property 25: Facade detail is deterministic and keeps the mean

For any seed, the material choice per building, the window tints and the roof texture bytes are equal on repeated builds; every window tint stays in its bounds and warm (`r ≥ g ≥ b`); and for any pattern kind the multiplier stays in [0.82, 1.12] with a mean within 1% of 1 over a pattern tile.

**Validates: Requirements 7.1, 7.3, 7.5, 7.6**

### Property 26: Bone geometry and treat visibility

For any set of eaten treats, `visibleTreatIndices` is exactly the indices that are not eaten, and the bone geometry has between 40 and 60 triangles, an x extent of 4.6 m and no `castShadow`.

**Validates: Requirements 13.1, 13.4, 13.8**

### Property 27: Scene builders are deterministic

For any seed and any Buildings_File, two builds of the walls, roofs, roof detail, window table, fade attributes and silhouette geometry give byte-equal buffers, and no new module calls `Math.random()`.

**Validates: Requirements 4.13, 15.2, 15.3**

### Property 28: Camera fit covers the slab

For any test viewport and either fit mode, every slab outline point projects inside the usable rectangle, and the `"roofs"` mode contains every point of the `"slab"` mode's frame points.

**Validates: Requirements 3.7, 3.8**

## Resolved Questions

Forest approved every default below (questions 1 to 15), via Claude. The tasks use them as written. Question 9 is approved as the P1-first order. Question 8 is approved with the camera tilt following the code: 35° from vertical, a 55° pitch from horizontal. Forest later changes only by a new decision.

1. **Roof_Style mix, turret threshold, tower share.** Default: base style parapet 35%, gable 30%, hip 35%. A turret at footprint area at least 400 m², two at 1,200 m². The tallest 20% of buildings form the tower pool and half of them get a tower (60% spire, 40% bell tower).
2. **Roof_Triangle_Allowance by tier.** Default: High 60,000, Medium 36,000, Low 12,000. The High figure is the clarify answer. With P1 first the High budget has 14,558 triangles of margin, so it can go down but should not go up; the design does not use the margin.
3. **See-through fade strength and timing.** Default: 85% of pixels removed at full fade, 0.25 s to fade in, 0.4 s to fade out, 0.3 s hold after the last hit.
4. **Frightened cyan.** Default: reuse the existing `palette.frightenedWolfy` (`FRIGHTENED_DISC_COLOUR`) for spotlights and silhouettes, so the frightened cue matches the disc.
5. **Colour_Grade at Low.** Default: none. Low has no composer.
6. **Shadow map size and softness.** Default: High 4096, Medium 2048, `PCFShadowMap` (soft in three 0.187), soft edge radius 2 texels, bias −0.0005, normal bias 1.5 texels. About 0.2 m per texel at High on the Gaslamp slab (an estimate; the config test prints the real value).
7. **Light cone above each Actor.** Default: not drawn. It would add a call that High cannot spare and lower the FC5 ratio.
8. **Camera fit to the slab.** Default: try the slab fit first and fall back to the roof fit if a readability test fails. Forest may want an intermediate fit at the actual building heights if the slab fit cuts roofs at the frame top. Whether the new zoom needs his approval is open.
9. **Order change: P1 first (approved).** The budget shows Stage 1 (shadows) cannot fit at High without the bone saving. Stage 0 is the bone geometry and the bloom proxy, delivered first as task 12.1. The vignette fold and the pass-through grade pass of the original Stage 0 arrive later, in task 11.1. Until then High reaches exactly 80 calls at Stage 2 (79 with the fold), which is at the cap and passes. The stage gates still stop and report if a cap is exceeded.
10. **Vignette folded into the grade pass at High and Medium (new).** Saves 1 draw call at both tiers. Without it the High call count is 80, with no margin.
11. **Spotlight pools share the ground-disc mesh (new).** Saves a draw call. It changes the disc material to a small patched shader and grows the instance count from 5 to 10.
12. **Lane markings 2.0 m wide (new, only if H2 is confirmed).** A 0.6 m dash cannot pass the clean-pixel rule at play zoom. A 2.0 m dash is wider than a real marking but reads as a street at the diorama scale.
13. **Visible-zone rule (new).** Requirement 5.10 leaves the "minimum visible pixel count" to the design. Default: every Actor shows at least 200 pixels (including silhouette pixels), and at least 80% of the sample points of its Corridor_Zone show a street class in the ID frame.
14. **Drac numbers (new).** Default: bell radius × 1.4, hue 255° to 285°, saturation at least 0.65, silhouette at least 260 clean pixels at 1920×1080.
15. **Wall pixel margin (new).** Default: 5 times the 200-pixel floor (1,000 pixels at 1920×1080).

## Measured results

To be filled by the tasks. Each entry records the command or check used.

| Item | Command or check | Result |
| --- | --- | --- |
| Bundle total gzip after each stage | `npm run build`, then `npm run check:bundle` | Stage 2.5: total 251.2 KB gzip (entry 55.2 KB, render3d 196.1 KB). Stage 6.4: total 260.3 KB gzip (entry 55.3 KB, render3d 205.0 KB). Stage 5 (task 11.2): total 264.9 KB gzip (entry 55.3 KB, render3d 209.6 KB) |
| Per-pass triangles and calls per tier, per stage | `npx vitest run tests/game/render3d/pipeline/triangle-split.test.ts` | Stage 2.5 (real Gaslamp city), tris / calls. High: main 78,879 / 33, shadow 21,212 / 3 (walls 13,000, trees 4,108, actorSilhouettes 4,104), GTAO 27,744 / 12, bloom 13,645 / 9, fixed 21 / 20; total 141,501 / 77. Medium: main 79,095 / 34, shadow 21,212 / 3, bloom 13,645 / 9, fixed 17 / 16; total 113,969 / 62. Low: main 79,095 / 34, no shadow pass, fixed 2 / 1; total 79,097 / 35 |
| Stage 6.4 per-pass split (roofs, roofDetail, fade, silhouettes in; real Gaslamp city) | `npx vitest run tests/game/render3d/pipeline/triangle-split.test.ts` | Totals tris / calls: High 201,652 / 80, Medium 167,090 / 65, Low 90,611 / 36. High per category main/shadow/GTAO/bloom: buildings 26,319/26,319/2,818/3,881; streets 10,012/0/4,886/0; slab 1,576/0/1,128/0; trees 4,108/4,108/0/0; actors 19,968/4,104/8,076/1,216; other 63,728/0/10,836/8,548; fixed 21 tris / 20 calls. Medium: buildings 26,319 main and shadow, 3,881 bloom; trees 4,108 main and shadow; actors 19,968/4,104/1,216; other 56,914/0/8,548; fixed 17 / 16. Low: buildings 19,805, streets 10,012, slab 1,576, actors 19,968, other 39,248, fixed 2 / 1. All tiers within 80 calls and 250,000 triangles; no lever used. High is at the 80-call cap |
| Real actor body triangles in the silhouette mesh | scene count | pending (estimate 6,000) |
| Shadow map texel size on the Gaslamp slab | `shadowConfig` test output | pending |
| F4 ablation counts (pools, pickups, lift) | `window.__frameCheck.run({ ablate })` | pending, Claude |
| FC1 to FC5 and F4 at 1536×864 and 1920×1080, each tier | `docs/frame-checks.md` | pending, Claude |
| Stage 5 per-pass split (colour grade in; real Gaslamp city), calls / tris | `npx vitest run tests/game/render3d/pipeline/triangle-split.test.ts tests/game/render3d/scene-budget.test.ts` | High total 79 / 186,404: main 35 / 107,642; shadow 4 / 37,354; GTAO normal render 12 / 27,744; GTAO full-screen 4 / 4; bloom emitter 9 / 13,645; unreal bloom + blend 14 / 14; grade + vignette 1 / 1. Medium total 64 / 158,872: main 36 / 107,858; shadow 4 / 37,354; bloom emitter 9 / 13,645; unreal bloom + blend 14 / 14; grade + vignette 1 / 1. Low total 36 / 91,200 (no shadow, no grade; vignette quad 1 call / 2 tris). All tiers within 80 calls and 250,000 triangles |
| Colour grade cannot lift FC1/FC2 (task 11.1 finding) | Properties 19 and 20; `tests/game/render3d/pipeline/grade.test.ts` | The grade preserves each pixel's luminance, so it cannot raise the contrast ratios. Predicted unchanged: Medium FC1 1.13, FC2 1.24; Low FC1 1.84. Grade left unchanged (Forest's decision pending, see Open item below) |
| Stage 5 gate: is the grade in the frame? (task 11.2) | CDP probe, headless Edge (SwiftShader) on the running dev server, `/?quality=<tier>`, 1920×945, round started, `__frameCheck` colour frame and the live rAF frame read back, grade strength 1 vs 0 | Pass lists: High `RenderPass, GTAOPass, SelectiveBloomPass, GradeOutputPass(toScreen)`; Medium `RenderPass, SelectiveBloomPass, GradeOutputPass(toScreen)`; Low none. Grade `active` true, strength 1, shader contains the grade call, vignette folded. gradeOff meanAbs (0–255 per channel): High 0.94 frame-check (same-frame noise 0.00), 1.90 live (live frame-to-frame noise 0.89); Medium 0.93 frame-check, 2.04 live (noise 1.00). The grade runs in both frames; its effect is hue only, and FC1/FC2/Woody are unchanged with it off (High 1.107 / 1.242 / 5.67 both ways) |
| Stage 5 gate: ablations before the fix (task 11.2) | same probe; each ablation applied, `__frameCheck.run()`, restored. Values: wall / asphalt / kerb mean (linear lum.), FC1, FC2, Woody | **High** base 0.0642 / 0.0580 / 0.0720, 1.11, 1.24, 5.67; bloomOff 0.0451 / 0.0209 / 0.0489, **2.16, 2.34**, 3.55; gtaoOff 0.0644 / 0.0582 / 0.0726, 1.11, 1.25; shadowsOff 0.0646 / 0.0629 / 0.0781, 1.03, 1.24; fogOff 0.0740 / 0.0622 / 0.0793, 1.19, 1.28; lampPoolsOff 0.0642 / 0.0622 / 0.0719, 1.03, 1.16; treatsOff (meshes hidden, proxies too) 0.0641 / 0.0772 / 0.0720, 0.83, 0.93. **Medium** base 0.0661 / 0.0551 / 0.0730, 1.20, 1.33, 3.16; bloomOff 0.0454 / 0.0210 / 0.0496, **2.16, 2.36**, 3.43; gtaoOff = base (no GTAO); shadowsOff 1.11, 1.32; fogOff 1.28, 1.36; lampPoolsOff 1.13, 1.24; treatsOff 0.95, 1.05. Bloom emitters one at a time out of the BLOOM layer (Medium): lampGlow FC1 1.22; powerUpFace 1.20; **treatProxy 0.0541 / 0.0239 / 0.0531, FC1 2.26, FC2 2.22, Woody 4.32, FC4 0.85% → 0.11%**. **Low** base 0.0466 / 0.0254 / 0.0546, 1.83, 2.15, 4.87; shadowsOff = base; fogOff 1.97, 2.22; lampPoolsOff 1.79, 2.11; treatsOff 1.83, 2.15. **Cause:** the 475 treat bloom proxies (one per treat, along every street) at `TREAT_BLOOM_INTENSITY` 0.25: the blurred halo adds about 0.034 to the asphalt mean and about 0.012 to walls at High and Medium. Shadows, GTAO, fog and pools move FC1 by at most 0.1. Low has no bloom; its FC1 1.83 is the plain wall-to-asphalt value |
| Stage 5 gate: fix and after-fix numbers (task 11.2) | same probe; `npx tsc --noEmit`; `npm test` | Fix: `TREAT_BLOOM_INTENSITY` 0.25 → 0.03 (`materials.ts`), and a wall gain `WALL_GAIN` = 1.15 on `uWallLight` (`pipeline/shading-model.ts`, mirrored in `WALL_SHADE_SOUTH`, so Band B tests use it). Grade unchanged: still luminance-preserving, Properties 19 and 20 and Requirement 9 unchanged. Before → after (FC1, FC2, Woody, FC4): High 1.11, 1.24, 5.67, 0.85% → **2.42, 2.03, 3.42, 0.11%**; Medium 1.20, 1.33, 3.16, 0.85% → **2.47, 2.05, 4.18, 0.11%**; Low 1.83, 2.15, 4.87, 0.79% → **2.23, 2.16, 4.92, 0.06%**. FC3 and F4 pass at every tier. Woody's ratio depends on where he stands (3.16 to 7.4 over the runs; lowest after the fix 3.42 at High). Calls / tris (live frame, `gl.info` over one `render()`): High 79 / 186,528, Medium 64 / 158,996, Low 36 / 91,324 (the 124 triangles over the earlier figure are uneaten-treat count; no geometry changed). `npx tsc --noEmit` clean; `npm test` 307 files / 2,139 tests passed in 104.6 s (after stopping a leftover headless SwiftShader Edge from task 11.1 that held the CPU at 100% and made unrelated property tests time out) |
| HUD is not graded | `npx vitest run tests/game/render3d/hud-not-graded.test.ts` | The HUD canvas, panel, badge, attribution and live region are DOM siblings of the WebGL canvas, not inside it |
| Frame time before and after P1 | browser performance panel | pending |

Note (task 5.5, from browser gate 1, 2026-11-15): task 5.5 records here the Gaslamp building height min, median and max (scene metres), the slab versus roofs camera-fit comparison, and the roof and window numbers after the C1 and C2 changes (turret threshold 400 m² to 300 m²; roof features were 42,998 triangles at High before).

**Open item for Forest (task 11.2).** The Colour_Grade is luminance-preserving (Properties 19 and 20), so it cannot lift FC1 or FC2; the predicted Medium FC1 1.13, Medium FC2 1.24 and Low FC1 1.84 stay as they are. Lifting them needs a different lever (for example the lighting or the Environment value band), or a decision to drop the luminance-preserving rule for the grade. The grade was not changed.

**Resolved in task 11.2 without changing the grade.** The ablation probe (Measured results, "Stage 5 gate") found the cause: the treat bloom proxies hazed the streets. With `TREAT_BLOOM_INTENSITY` 0.03 and `WALL_GAIN` 1.15, FC1, FC2, FC4 and FC5 (Woody) pass at all three tiers. No tone curve was added, so Properties 19 and 20 and Requirement 9 are unchanged. For Forest: treats now glow much less in the bloom render. Decision C2 set the treat glow at 0.25, and this fix changes it.

### Task 5.5: castle silhouette, windows, heights (CPU measurements; browser check pending for Claude)

Command: `npx vitest run height-report roof-trim scene-budget --reporter=verbose` on the real Gaslamp file.

- **Roof features** (coarse + detail): High 59,172 of 60,000 (before: 42,998); Medium 35,942 of 36,000; Low 11,980 of 12,000. All fit, no lever used.
- **Per-tier totals** (draw calls / triangles, all passes): High 80 / 220,180 (before 80 / 201,652); Medium 65 / 169,558 (before 65 / 167,090); Low 36 / 91,073 (before 36 / 90,611). Caps 80 and 250,000 unchanged.
- **C3 heights** (173 buildings, scene metres, after the 45 m cap): min 3.5, median 25, max 45 (raw max 76). Sources: height tag 1, levels 29, seeded 143. All 143 seeded heights are inside 12 to 36 m. The 3.5 m minimum is a one-level OSM building.
- **C3 camera**, `CAMERA_FIT_MODE` "slab" against "roofs": the slab fit is closer and fills more at every Test_Viewport.

  | Viewport | distance slab / roofs (m) | slab fill slab / roofs |
  |---|---|---|
  | 1280x720 | 953.2 / 1011.9 | 0.823 / 0.783 |
  | 1920x1080 | 890.4 / 947.0 | 0.876 / 0.833 |
  | 1080x1729 | 1610.7 / 1649.6 | 0.933 / 0.909 |
  | 1536x864 | 920.8 / 978.4 | 0.850 / 0.808 |
- **Bundle**: `npm run build` then `npm run check:bundle`: 260.4 KB gzip total (entry 55.3, render3d 205.2).

- Task 9.2 spotlight tuning: `POOL_EDGE_CLEARANCE_M` 6 → 5 m (pool stays 5 m inside the slab top) and a new `POOL_RING_MIN_M` = 5 m (pool diameter = max(1.35 × disc, disc + 2 × 5 m), capped by the slab clearance). Disc size unchanged. Clearance alone was not enough: at 1280×720 and 1920×1080 the 1.35 × disc pool of a mid-size disc gave exactly the 89 px / 200 px floor with no margin. Property 18 passes at every Test_Viewport, and also passes with the threshold temporarily raised to 1.25 × minDetailPixels. Checked with `npx vitest run tests/game/render3d/spotlight-visible.prop.test.ts`.
