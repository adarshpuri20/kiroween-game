# Design Document

## Overview

Spec A of the visual overhaul changes how Renderer_3D draws. It does not change what the game does. The scene gets a post-processing Pipeline with three quality tiers, rebuilt toon-shaded and outlined characters with a Fresnel rim light, new pickups (dog bones and jack-o'-lanterns) and a new lighting set-up. Ambient occlusion and lamp light are also baked into the static environment's vertex colours when the scene is built. A visibility hierarchy keeps the environment quiet and the characters on top, and two render tests (greyscale luminance and silhouette overlap) check it. The simulation, the planner, the MCP server, the controls and Renderer_2D are not touched.

Constraints from the task and the steering files:

- Three.js stays at 0.187. Only modules from `three/examples/jsm` are added (`EffectComposer`, `RenderPass`, `GTAOPass`, `UnrealBloomPass`, `OutputPass`, `ShaderPass` helpers, `RoundedBoxGeometry`). No new package.
- No `Math.random` in new code. Animation phases come from `state.tick`. The only clock is the Tier_Probe clock, which is injected.
- Code is written as small pure modules plus thin Three.js wiring, each file under about 300 lines.

### Measured starting point (Gaslamp, `npx vitest --run` on a temporary probe test, since deleted)

| Part of the scene | Draw calls | Triangles |
| --- | --- | --- |
| World total (ground, sidewalk, asphalt, edge glow, walls, roofs, lamp posts, lamp glow, treats, power-ups) | 10 | 85,586 |
| of which treats (475 instances × 156) | 1 | 74,100 |
| of which walls + roofs | 2 | 6,756 |
| of which power-ups (4 instances) | 1 | 368 |
| Sky (dome, stars, moon, halo) | 4 | 576 |
| Ground discs (5 instances) | 1 | 120 |
| Woody / Wolfy / Drac / Mummie / Franky (all forms built) | 4 / 6 / 8 / 6 / 8 | 668 / 1,416 / 1,204 / 1,208 / 1,512 |
| Scene as drawn (one form per monster) | 33 | 89,294 |

The bone treats are 83% of the triangles. The Pipeline draws parts of the scene more than once, so the bone triangle count is the main budget lever (see Budgets).

### Files changed or added

| File | Change |
| --- | --- |
| `game/render3d/quality/tier-selector.ts` | New. Pure `selectTier(frameCostsMs)`, thresholds, percentile. |
| `game/render3d/quality/tier-controller.ts` | New. Pure state machine for the Tier_Probe with an injected clock. |
| `game/render3d/quality/quality-override.ts` | New. Pure `parseQualityOverride(search)`. |
| `game/render3d/quality/pass-list.ts` | New. Pure `passList(tier)` and per-tier renderer config. |
| `game/render3d/pipeline/layers.ts` | New. Layer bits and `setLayers` helpers. |
| `game/render3d/pipeline/pipeline.ts` | New. Builds, resizes and disposes the EffectComposer for a tier. |
| `game/render3d/pipeline/layered-pass.ts` | New. Wrapper that sets the camera layer mask around a pass. |
| `game/render3d/pipeline/selective-bloom.ts` | New. Selective_Bloom pass (bloom target, material swap, UnrealBloomPass). |
| `game/render3d/pipeline/material-swap.ts` | New. Pure-ish swap and restore of occluder materials. |
| `game/render3d/pipeline/shading-model.ts` | New. Pure CPU mirror of the lighting, ACES and sRGB, used by the contrast tests. |
| `game/render3d/lighting.ts` | New. Moon key light, hemisphere fill, light constants. |
| `game/render3d/lamp-pools.ts` | New. Lamp_Pool instanced decals and `poolIntensity`. |
| `game/render3d/contact-blobs.ts` | New. Soft blobs for the medium and low tiers. |
| `game/render3d/baked/bake-lighting.ts` | New. Pure bake maths: `aoFactorGround`, `aoFactorWall`, `poolFalloff`, `bakeVertexColour`. Constants in `BAKE`. |
| `game/render3d/baked/env-geometry.ts` | New. Pure `subdivideForBake` and `bevelFootprint`, so the vertex grid is dense enough to hold a gradient. |
| `game/render3d/baked/bake-apply.ts` | New. Runs once at scene build: writes the `color` attribute of the existing environment meshes. Adds no mesh. |
| `game/render3d/visibility.ts` | New. Pure constants and checks: Environment_Value_Band, saturation limits, `hslSaturation`, `relativeLuminance`. |
| `game/render3d/characters/rim.ts` | New. Rim_Light constants, pure `rimTerm`, and the GLSL chunk injected into the toon material. |
| `game/render3d/characters/value-gradient.ts` | New. Pure `valueRamp` and `gradientColour` for the Vertex_Colour_Gradient. |
| `tests/support/cpu-raster.ts`, `readability-frame.ts`, `silhouette.ts` | New test support. A small CPU rasteriser with a z-buffer and an id buffer, the Greyscale_Test frame builder and the Silhouette_Mask builder. No GL context. |
| `game/render3d/characters/*.ts` | New. Part lists, geometry builder, toon material, outline, rig and pose (see Characters). |
| `game/render3d/pickup-geometry.ts` | New. Bone, bone proxy, pumpkin body, stem and face geometry. |
| `game/render3d/pickup-motion.ts` | New. Pure hover, bob and spin functions. |
| `game/render3d/actors.ts`, `actor-meshes.ts`, `monster-rigs.ts`, `monster-*.ts`, `mesh-parts.ts` | Old box and cone part lists and rigs are replaced. The pure logic (`nextFacing`, `wolfyForm`, `wobble`, `flashOn`, `wolfyMaterial`, `actorScreenHeightPx`) stays in `actors.ts`. |
| `game/render3d/footprint-table.ts` | New. Frozen heights and footprints so the anchors and scales do not move. |
| `game/render3d/scene-props.ts`, `pickups.ts` | Bone, pumpkin and pool wiring. `pickups.ts` keeps its visibility functions. |
| `game/render3d/scene-world.ts`, `materials.ts`, `window-texture.ts` | New lighting, layers, colour-pipeline includes in the wall shader, bloom-only uniform. |
| `game/render3d/gl-renderer.ts`, `scene.ts` | Pipeline wiring, tier control, stats accumulation. |
| `tests/game/render3d/*` | New tests and the limit updates of Requirement 13.4. |

## Architecture

```mermaid
flowchart TD
  A[app.ts game loop] -->|draw prev state alpha| B[gl-renderer.ts]
  B --> C[updateScene: writes meshes, instances, uniforms]
  B --> D[TierController]
  D -->|tier| E[pipeline.ts]
  E -->|high| H[RenderPass, GTAOPass, SelectiveBloom, OutputPass, 4x MSAA targets]
  E -->|medium| M[RenderPass, SelectiveBloom half res, OutputPass, 4x MSAA targets]
  E -->|low| L[direct render, MSAA]
  H --> V[vignette quad]
  M --> V
  L --> V
  V --> S[Render_Stats: sum of renderer.info across passes]
  B --> O[HUD on overlay 2D canvas]
```

The renderer owns one `WebGLRenderer`. `gl.info.autoReset` is already `false`, and the renderer calls `gl.info.reset()` once per frame. Every pass renders through the same `WebGLRenderer`, so `gl.info.render.calls` and `.triangles` already accumulate over all passes, including the full-screen quads. That is how Render_Stats meets Requirement 13.2 and 13.3 without extra code. The vignette is drawn after the Pipeline, straight to the screen, in every tier.

### Colour pipeline

- `gl.toneMapping = ACESFilmicToneMapping`, `gl.outputColorSpace = SRGBColorSpace` in every tier.
- High and Medium render into the composer's `HalfFloatType` targets (linear, no tone mapping). `OutputPass` applies ACES and sRGB once, at the end.
- Low renders directly to the canvas, where Three.js applies tone mapping and sRGB to built-in materials.
- The wall `ShaderMaterial` and the outline `ShaderMaterial` write raw colours today. They get `#include <tonemapping_fragment>` and `#include <colorspace_fragment>` at the end of the fragment shader. In a render target both are no-ops. On the canvas they give the same look as the Pipeline. This keeps the three tiers visually matched.
- The vignette stays a raw screen-space quad drawn after `OutputPass` (unchanged colour).
- One side effect: today the raw wall colours reach the canvas without sRGB encoding. After this change the walls and windows look brighter in every tier. The wall and window constants are re-tuned in the same task, and Task 6.1 records before and after screenshots.
- The environment materials (ground, sidewalk, asphalt, roofs, lamp posts) get `vertexColors: true`. The wall `ShaderMaterial` declares `attribute vec3 color;` and multiplies its base colour by it. Baked_Lighting therefore rides on the existing meshes and draw calls (Requirement 21.9, 13.10).

### Layers (one camera, five masks)

Layers keep the extra passes cheap. Each object is enabled on the layers of the passes that need it. The camera mask is set per pass by `layered-pass.ts` and restored right after (assignment of the integer `layers.mask`, no allocation).

| Layer bit | Name | Objects | Used by |
| --- | --- | --- | --- |
| 0 | `MAIN` | Everything the player sees, except the pickup proxies | RenderPass, Low-tier render |
| 1 | `AO` | Ground, sidewalk, asphalt, walls, lamp posts, actor body meshes, pickup proxies, pumpkin bodies (roofs are left out, see Ambient occlusion) | GTAOPass normal and depth render |
| 2 | `BLOOM` | The Bloom_Set emitters (below) | Selective_Bloom emitter render |
| 3 | `OCCLUDER` | Walls and roofs | Selective_Bloom, drawn black |
| 4 | `PROXY` | Reserved tag for the proxies; the proxies also carry bits 1 and 2 | Tests |

Bloom_Set emitters, by object: wall windows (via a shader uniform, see below), lamp glow spheres (the lamp heads), glowing monster eyes, Franky's spark, pumpkin faces, the bone proxy (stands in for the bones, drawn at half emissive intensity: its colour is `TREAT_BLOOM_INTENSITY = 0.5` times the bone colour). Lamp_Pools and Actor_Discs are on `MAIN` only and are not in the Bloom_Set (decision C2); a regression test checks that neither mesh carries the `BLOOM` bit. The bone proxy is a 36-triangle bone silhouette (a box and two small boxes per end). The glow is blurred, so the proxy gives the same bloom as the full bone for 15% of the triangles. The Neon_Lane_Strip (`edgeGlow`) is on `MAIN` only (Requirement 15.2).

### The Pipeline per tier

`passList(tier)` returns the ordered pass names. `pipeline.ts` builds the composer from that list.

| Tier | Passes | Renderer settings |
| --- | --- | --- |
| high | `render`, `gtao`, `bloom`, `output` | composer targets half-float, `samples: 4` (hardware MSAA) |
| medium | `render`, `bloom` (half-resolution bloom targets), `output` | composer targets half-float, `samples: 4` (hardware MSAA) |
| low | none (direct `gl.render`) | `antialias: true` (hardware MSAA) |

The WebGL context is created once, and `antialias` cannot change afterwards. The renderer therefore creates the context with `antialias: true` and the composer's two render targets are created with `samples: 4` (half-float type kept; WebGL2 is checked first, a non-WebGL2 renderer falls back to Low). The default framebuffer MSAA is unused in High and Medium because `OutputPass` is a full-screen quad, so the anti-aliasing happens in the multisampled composer targets. SMAAPass was removed (decision C3 by Forest/Claude): it added 35.6 KB gzip and the 250 KB Bundle_Budget is not raised. The bloom targets stay `samples: 0` (they are blurred). In Low, the direct render uses the MSAA default framebuffer. (Decision recorded: one context, no re-creation on tier change.)

Pixel ratio: `gl.setPixelRatio(bufferRatio(dpr))` is kept. `EffectComposer` reads `renderer.getPixelRatio()` in its constructor, and `resize()` calls `composer.setPixelRatio(ratio)` then `composer.setSize(w, h)`. This resizes every pass (Requirement 1.5). The overlay HUD canvas keeps `width = css × dpr` (Requirement 2.5, unchanged code).

### Selective_Bloom

`selective-bloom.ts` is a custom `Pass` subclass. It holds one `UnrealBloomPass`, one half-float `bloomTarget` (full or half resolution) and the material-swap lists.

```ts
export class SelectiveBloomPass extends Pass {
  constructor(opts: { scene: Scene; camera: PerspectiveCamera; size: Vector2; scale: 1 | 0.5; swap: MaterialSwap; uniforms: BloomUniforms });
  render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void;
  setSize(w: number, h: number): void;
  dispose(): void;
}
```

`render` does this, in order:

1. Save `camera.layers.mask`; set it to `BLOOM | OCCLUDER`.
2. `swap.apply()`: occluders (walls, roofs) get one shared black `MeshBasicMaterial`. The wall `ShaderMaterial` is not swapped. Its uniform `uBloomOnly` is set to 1, so the shader outputs only the lit-window colour and black elsewhere (lit windows glow, wall faces occlude).
3. `scene.background` and `scene.fog` are set to `null` (saved first), the renderer is pointed at `bloomTarget`, cleared to black, and the scene is rendered.
4. In a `finally` block: `swap.restore()`, `uBloomOnly = 0`, background and fog restored, camera mask restored (Requirement 4.3, including when `render` throws).
5. The internal `UnrealBloomPass` (threshold 0, strength `BLOOM_STRENGTH`, radius `BLOOM_RADIUS`) runs on `bloomTarget` as its read buffer. It blurs and adds the glow into `bloomTarget`.
6. An additive full-screen blend (`CopyShader` with `AdditiveBlending`, one draw call) adds `bloomTarget` onto `readBuffer`. Because the emitters are also in the main image, an emitter is about twice as bright where it is drawn. `BLOOM_STRENGTH` is 0.45 (was 0.8), so the eye keeps a lime core (Requirement 4.4). The Actor_Discs and Lamp_Pools are no longer bloom emitters, so bloom cannot wash out a disc. The sampled check is a manual/headless GL check recorded by Claude. A CPU model test checks the clamped additive blend.

The swap lists (`occluders: Mesh[]`, `saved: Material[]`) are built once at scene creation. `apply` and `restore` loop over the arrays and allocate nothing.

Bloom emitters are plain `Mesh`/`InstancedMesh` objects with `MeshBasicMaterial` or emissive materials. They draw in their normal colours in the bloom render because only the `BLOOM` and `OCCLUDER` layers are enabled. Everything else is simply not drawn, which is cheaper than the classic "paint everything black" approach.

Reduce_Motion: emissive intensities are driven by pure functions (`poolIntensity`, `pumpkinGlow`, the lamp glow scale). With Reduce_Motion on they return one constant (Requirement 4.5).

### Ambient occlusion

`GTAOPass(scene, camera, w, h)` runs only in High, wrapped by `layered-pass.ts` with the `AO` mask. Parameters: `radius = 3` (at most 4 m, Requirement 5.2), `distanceExponent`, `thickness` and `scale` tuned in Task 2.3; `blendIntensity = 0.85`. No shadow maps are used anywhere: `gl.shadowMap.enabled = false` and no light has `castShadow`.

GTAO runs in the High tier only (Requirement 5.1, 21.6). It adds dynamic contact shadows for the things that move or stand out (Actors, pickups, lamp posts), on top of the Baked_Lighting that every tier already shows. Building bases and street edges get their static AO from the bake, so the AO layer drops the roofs: a roof never touches the ground and is never near an Actor, so it adds one draw call and about 3k triangles to the AO pass for no visible gain.

The pass re-renders the scene with a normal override material, so the `AO` layer is kept small: ground, sidewalk, asphalt, walls, actor body meshes (no outlines, no eyes), lamp posts and the pickup proxies. The 475 bones are not rendered at full detail in this pass. A 12-triangle box proxy per bone stands in. A pumpkin body is on the `AO` layer directly (4 instances). Sky, stars, bats, discs and glow meshes are not on the `AO` layer, so sky depth does not create halos.

Medium and Low have no GTAOPass. `contact-blobs.ts` draws one soft dark blob under each actor and each pumpkin (one instanced mesh, 9 instances, a procedural 64×64 `DataTexture` alpha gradient, `depthWrite: false`, `renderOrder` just above the asphalt). The blob mesh is `visible = false` in High.

### Baked_Lighting (Requirement 21)

`bake-apply.ts` runs once inside scene creation, after the environment geometry is built and before the first frame. It writes a linear RGB `color` attribute on the ground, sidewalk, asphalt, wall and roof geometries and the lamp post geometry. It creates no mesh, so the draw-call count does not change (Requirement 21.9, 13.10). There is no per-frame bake work and no call in `updateScene` (Requirement 21.4).

```ts
export const BAKE = {
  AO_RADIUS_M: 6,          // ground/street AO fades out this far from a building footprint
  AO_MIN: 0.55,            // multiplier at a building base (1 = no occlusion)
  WALL_AO_HEIGHT_M: 10,    // wall AO fades out this far above the base
  WALL_AO_MIN: 0.6,
  POOL_RADIUS_M: 14,       // same radius as the Lamp_Pool decal
  POOL_TINT: "#ffb454",    // warm gaslight, linear-converted at use
  POOL_GAIN: 0.9,          // tuned in Task 2.5 so the baked ground peak renders at BAKE_POOL_PEAK_LUM
  BAKE_POOL_PEAK_LUM: 0.06,// rendered luminance cap of the ground at a lamp base
  CELL_M: 4,               // maximum triangle edge in the zones that need a gradient
  ENV_EXTRA_TRIANGLES_MAX: 8000,
} as const;

/** 1 far from buildings, AO_MIN at a footprint edge. Smooth, non-increasing toward the building. */
export function aoFactorGround(distToFootprintM: number): number;
/** WALL_AO_MIN at the base, 1 at WALL_AO_HEIGHT_M and above. */
export function aoFactorWall(heightAboveBaseM: number): number;
/** Smooth fall-off in [0, 1]: 1 at the lamp, 0 at and beyond POOL_RADIUS_M. `(1 - (d/R)^2)^2`. */
export function poolFalloff(distToLampM: number): number;
/** colour = albedo * ao + tint * POOL_GAIN * poolFalloff(nearest lamp). Pure and deterministic. */
export function bakeVertexColour(albedoLinear: Vec3, ao: number, nearestLampDistM: number): Vec3;
```

Inputs are the Maze, the seed, the building footprints and the lamp positions, all already in `SceneData`. The nearest-footprint and nearest-lamp distances use a uniform grid (8 m cells) built in a fixed order. No `Math.random`. Two builds of the same input write identical `Float32Array` contents (Requirement 21.3).

**Vertex density.** A vertex-colour gradient needs vertices. A ground quad or a long street ribbon has only its corners. `env-geometry.ts` therefore does two things, both pure:

- `subdivideForBake(positions, indices, maxEdgeM)` splits triangles longer than `CELL_M` (4 m), but only inside the zones that carry a gradient: within `POOL_RADIUS_M + AO_RADIUS_M` of a lamp, or within `AO_RADIUS_M` of a footprint. Far triangles stay coarse.
- `bevelFootprint(polygon, bevelM)` chamfers each vertical corner and the roof edge by 0.8 m, with smooth normals averaged over the two adjoining faces (Requirement 20.5). It also adds one edge loop on each wall at `WALL_AO_HEIGHT_M` so the wall AO has a vertex to ramp between.

The extra triangles from both steps are capped at `ENV_EXTRA_TRIANGLES_MAX = 8,000` for the Gaslamp Stage, and a test enforces the cap. If the measured number is higher, the first lever is `CELL_M = 6`. The budget tables below include this cap in every pass that draws the environment.

**Value band.** The baked result is run through `shading-model.ts` for every vertex class in the test (a sample of vertices per mesh). Every rendered Environment Value must stay inside the Environment_Value_Band, 0.01 to 0.12 (Requirement 21.7). The pool term is bounded by `BAKE_POOL_PEAK_LUM = 0.06`, so a Lamp_Pool never lifts the ground out of the band and never brings the ground ring around an Actor close to the Actor's own Value (see the Greyscale test).

**Tier behaviour.** The bake is identical in all three tiers. High adds GTAO on top. Medium and Low show the bake alone plus the contact blobs of Requirement 5.4 (Requirement 21.6). The Lamp_Pool decal of Requirement 6.2 is still drawn in every tier. It adds the glow (not bloomed), and the bake adds the soft light on the ground underneath it.

**Scene-build cost.** The bake is measured in Task 2.5 and recorded. The target is at most 150 ms on the Reference_Machine for the Gaslamp Stage, because it runs once and the round does not start until the scene exists.

### Lighting

`lighting.ts` owns the two lights, replacing the ones in `scene-world.ts`:

| Light | Settings |
| --- | --- |
| `DirectionalLight` "moonlight" | colour `#9fb4ff`, position along the moon direction (-190, 190, -285), intensity `MOON_INTENSITY` (start 1.1), `castShadow = false` |
| `HemisphereLight` "hemisphere" | sky `#4a3a82`, ground `#1c1236`, intensity `HEMI_INTENSITY` (start 0.9), `position (0, 1, 0)` so the sky colour comes from above the horizon |

Intensities are starting values. Task 2.4 tunes them with `shading-model.ts` so that the rendered asphalt luminance meets the target in Requirement 8.6 and 9.10 (see Contrast). Three.js uses `radiance = albedo / π × intensity × cosθ` for these lights, so the shading model mirrors that.

**Lamp_Pool** (`lamp-pools.ts`): one `InstancedMesh` of a flat `CircleGeometry(1, 24)` laid on the asphalt at each gaslamp (`data.lamps`), radius about 14 m, `MeshBasicMaterial` with a radial-gradient `DataTexture`, additive blending, `depthWrite: false`, `polygonOffset`. It is on the `MAIN` layer only (not in the Bloom_Set). Its intensity is written into the instance colour. No `PointLight` and no shadows (Requirement 6.3).

```ts
/** Pool intensity in [0.9, 1.0]. Derived from lampIntensity so the pool and the glow sphere flicker together. */
export function poolIntensity(tick: number, index: number, seed: number, reduceMotion: boolean): number {
  if (reduceMotion) return POOL_BASE; // 0.95
  const n = (lampIntensity(tick, index, seed, false) - LAMP_MIN) / (LAMP_MAX - LAMP_MIN); // 0..1
  return 0.9 + 0.1 * n;
}
```

The lamp glow sphere keeps the existing `lampIntensity` (0.7 to 1.0). The "at most 10 percent" limit applies to the pool only.

Light count is 2, which meets Requirement 6.6 (old test said at most 4; it becomes at most 2).

## Characters

### Modules (`game/render3d/characters/`)

| File | Concern |
| --- | --- |
| `parts.ts` | Types: `CharPart`, `CharForm`, `CharSet`; colour keys. |
| `woody.ts`, `wolfy.ts`, `drac.ts`, `mummie.ts`, `franky.ts` | Pure part lists per Form. |
| `build-geometry.ts` | Parts to merged `BufferGeometry` with vertex colours, smooth normals and the `aRig` attribute. |
| `toon.ts` | Gradient map, `MeshToonMaterial` factory, rig shader patch. |
| `outline.ts` | Hull geometry and the screen-space outline material. |
| `rig.ts` | Builds the `ActorRig` (root, inner, forms) once. |
| `pose.ts` | Pure `actorPose(...)` for run, bob and wag. |

### Part model

```ts
export type CharShape = "capsule" | "sphere" | "lathe" | "roundedBox";
export type RigKind = 0 | 1 | -1 | 2 | 3; // none, leg pair A, leg pair B, tail, ear
export type CharPart = {
  name: string;
  shape: CharShape;
  colour: string;                    // hex, baked as a linear vertex colour
  pos: readonly [number, number, number];
  size: readonly [number, number, number];
  rot?: readonly [number, number, number];
  radial: number;                    // 16..24 for curved parts
  outline: boolean;                  // false for eyes, nose, small decals
  bloom?: boolean;                   // glowing eye, spark
  accent?: boolean;                  // eye, scarf, collar, face, seam, spark: must sit in the upper two thirds
  frontCue?: boolean;                // snout, face or arms: the facing cue at the front (Requirement 19.2)
  rig?: { kind: RigKind; pivot: readonly [number, number] }; // pivot x,y for the swing
  lathe?: readonly (readonly [number, number])[];            // profile for "lathe"
};
export type CharForm = readonly CharPart[];
export type CharSet = { active: CharForm; frightened: CharForm; den: CharForm };
```

Primitives: `CapsuleGeometry(r, len, 4, radial)`, `SphereGeometry(r, radial, 8)` (squashed with `scale` for ellipsoids), `LatheGeometry(profile, radial)` for ears, capes, cones and rings, and `RoundedBoxGeometry(w, h, d, 3, radius)` for torsos and Franky's panels. There are no hard-edged boxes or cones, so every vertex normal is smooth and the outline hull has no cracks.

`build-geometry.ts` merges all parts of a Form that share the toon material into one geometry. Each vertex carries a colour attribute and a 3-float `aRig` attribute (kind, pivot x, pivot y). Eyes and sparks (`bloom: true`) go into a second geometry with a `MeshBasicMaterial`.

### Draw calls and triangles per actor

Each visible Form costs at most 3 draw calls:

1. `body`: one merged geometry, vertex colours, `MeshToonMaterial`.
2. `glow` (monsters only): eyes and spark, `MeshBasicMaterial`, on the `BLOOM` layer.
3. `outline`: one merged hull, `MeshBasicMaterial`-like `ShaderMaterial`, `BackSide`.

Woody is body plus outline: 2 calls. The five actors cost at most 14 draw calls when each shows one Form. The invisible Forms are built once and hidden (`visible = false`), as today.

Actor_Triangle_Cap is 4,000 including the outline. The part budget per form is therefore body at most 2,000 triangles and an outline of the same size at most. Parts with `outline: false` are left out of the hull. A capsule with 16 radial and 4 cap segments is 288 triangles, a sphere with 16 × 8 is 224, so a form of 6 to 8 big parts fits. A test sums the triangles of every actor and Form.

### Toon shading

`toon.ts` creates one gradient `DataTexture` (4 bands, `NearestFilter`, `RedFormat`, no mipmaps). It needs no GL context. `MeshToonMaterial({ gradientMap, vertexColors: true, fog: false })` is created once per actor (5 actors × 5 tint variants of `wolfyMaterial`: normal, pale, paleFlash, paleBright, sleepy). The tint variants set `material.color` as a multiplier over the vertex colours of the frightened and den Form geometry, which is authored in near-white. This keeps the existing `wolfyMaterial()` mapping and the `applyWolfyForm` call in `scene.ts` as they are, with the same flash and Reduce_Motion behaviour.

The toon material has `fog: false` (as the old actor materials). All variants of one actor share one rig uniform object (`uSwing`, `uTail`, `uEar`) through `onBeforeCompile` with a fixed `customProgramCacheKey`, so only one shader program is compiled for all of them.

### Rim_Light (Requirement 17.5 to 17.8)

The Fresnel rim is part of the toon fragment shader, added in the same `onBeforeCompile` patch that carries the rig uniforms. It uses no light and no draw call. `rim.ts` holds the constants, the pure `rimTerm` used by the tests, and the GLSL chunk:

```ts
export const RIM_COLOUR = "#d9c8ff";   // cool moon-violet, sits well on the indigo night
export const RIM_POWER = 2.5;          // higher = thinner rim
export const RIM_STRENGTH = 0.45;      // starting value, tuned in Task 3.7 with shading-model.ts
export const RIM_STEP = [0.25, 0.6] as const; // smoothstep edges, keeps the painted (banded) look

/** cosViewNormal = dot(N, V) in [-1, 1]. Returns the rim weight in [0, RIM_STRENGTH]. */
export function rimTerm(cosViewNormal: number): number {
  const f = Math.pow(1 - Math.min(1, Math.max(0, cosViewNormal)), RIM_POWER);
  return RIM_STRENGTH * smoothstep(RIM_STEP[0], RIM_STEP[1], f);
}
```

```glsl
// injected before #include <opaque_fragment>, uses vViewPosition and the toon `normal`
float fres = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), uRimPower);
outgoingLight += uRimColour * uRimStrength * smoothstep(uRimStep.x, uRimStep.y, fres);
```

- The rim is added in linear light before tone mapping, so it behaves the same in the Pipeline and in Low (the composer path applies ACES once in `OutputPass`, the Low path applies it on the canvas).
- It is on the toon material of every Form of every Actor, including frightened and den (Requirement 17.5). The outline material has no rim.
- `uRimStrength` is one shared constant per rig. Nothing writes it per frame, so it is already constant under Reduce_Motion (Requirement 17.8). The frightened flash changes `material.color` only, never the rim.
- Drac's and Franky's edge: the shading model computes the edge luminance as `ACES(albedo × (bandLight + ACTOR_LIFT) + rim)` and the test requires a 3:1 ratio to the rendered asphalt for both, in every tier (Requirement 17.6). The tiers share one shader, so the numbers are the same, and the test runs once per tier to protect against a tier-specific material path.

### Value gradient and painted look (Requirement 20)

**Gradient.** `value-gradient.ts` applies the Vertex_Colour_Gradient when `build-geometry.ts` writes the vertex colours. For a vertex at normalised height `t = y / heightM` (0 at the feet, 1 at the top of the head):

```ts
export const RAMP_FOOT = 0.72;   // value multiplier at the feet
export const RAMP_HEAD = 1.0;    // at the head
export const SAT_FOOT = 0.85;    // saturation multiplier at the feet (calmer)
export function valueRamp(t: number): number;       // RAMP_FOOT..RAMP_HEAD, smoothstep, non-decreasing
export function gradientColour(base: Vec3Linear, t: number): Vec3Linear; // HSL value × valueRamp, saturation lerp to SAT_FOOT
```

The head and upper body are lighter and keep full saturation. The feet are darker and calmer. The "higher local contrast near the top" comes from the accent parts (below) sitting on the lighter ramp. The Actor_Saturation_Floor applies to the base colour before the ramp. After the ramp the lower third can fall below 0.45 saturation, and that is intended.

The ramp multiplier is at most 1, so it only darkens the lower part. To keep the Actor's mean rendered Value above the 3:1 Greyscale_Test, the toon material adds `ACTOR_LIFT` (starting value 0.25, a fraction of the vertex colour added to the lit result, constant in all tiers). Task 3.7 tunes `RAMP_FOOT`, the toon band values and `ACTOR_LIFT` together with `shading-model.ts` and the Greyscale_Test.

**Accent placement.** Each `CharPart` has an `accent?: boolean` flag for eyes, scarf, collar, face, stitch seams and the chest spark. A test requires that every accent part's lowest point is at or above one third of the Form's `heightM`. The lower third holds the base colour, the legs and the outline only (Requirement 20.3).

**Painted look.** Smooth normals everywhere (Property 8 already tests unit-length normals), bevelled primitives (`RoundedBoxGeometry` radius 0.15 × the smaller side, capsules and spheres are round), the four-band toon gradient map for Actors, and `bevelFootprint` plus the baked gradient for buildings. No photographic texture exists. The only textures are generated in code: the toon gradient map (`DataTexture`), the window grid (`CanvasTexture` drawn by `window-texture.ts`) and the pool and blob gradients (`DataTexture`). A test walks every Actor and building material and requires that each texture is one of those generated ones, with no image source (Requirement 20.6, 20.7).

### Outline

The outline is an inverted hull: the merged outlined parts, scaled by nothing, drawn `side: BackSide`. The vertex shader pushes each vertex along its smooth normal in clip space so the width is constant in screen pixels, whatever the actor scale:

```glsl
uniform vec2 uViewportCss;   // canvas CSS size
uniform float uPx;           // OUTLINE_PX = 2.5
void main() {
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(rigged(position), 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vec2 dir = normalize((projectionMatrix * vec4(n, 0.0)).xy);
  clip.xy += dir * (2.0 * uPx / uViewportCss) * clip.w;
  gl_Position = clip;
}
```

`2 × px / viewportCss` in clip units equals `px` CSS pixels (clip space spans 2 units over the CSS width), so the outline width is `OUTLINE_PX` at any buffer ratio. `OUTLINE_PX = 2.5` is inside the 2 to 3 range for all Test_Viewports. A pure helper `outlineClipOffset(px, viewportCss)` holds the same maths for the tests. The outline colour is `#0b0616`. Outline meshes are on `MAIN` only (not in AO or bloom). They are kept in all tiers (Requirement 3.9, 7.8). The shader applies the same `rigged()` displacement as the body, so the outline follows the animated legs and tail.

### Rig animation without extra draw calls

Limbs must move, but the body and the outline are each one merged mesh. The swing is done in the vertex shader, driven by the `aRig` attribute. A small GLSL chunk, shared by the toon material (`onBeforeCompile`) and the outline material, does:

```glsl
vec3 rigged(vec3 p) {
  float k = aRig.x;                  // 0 none, ±1 legs, 2 tail, 3 ear
  if (k == 0.0) return p;
  float a = (k == 2.0) ? uTail : (k == 3.0) ? uEar : uSwing * k;
  vec2 d = p.xy - aRig.yz;           // rotate about the limb pivot, around z (legs, ears) 
  float c = cos(a), s = sin(a);
  p.xy = aRig.yz + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
  return p;
}
```

(The tail wags about y in the model: for `k == 2` the same chunk rotates `p.xz` instead. Two lines, kept in `toon.ts`.) The normal is not re-rotated. The swing angle is small (at most 0.5 rad), so the toon bands do not visibly break. The uniforms are plain numbers written each frame, so nothing is allocated.

### Pose (`pose.ts`, pure)

```ts
export type ActorPose = { swing: number; bob: number; tail: number; ear: number; lean: number };
/** Writes into `out`. Phase comes from `tick` only. All zero when reduceMotion is true. */
export function actorPose(out: ActorPose, kind: ActorKind, tick: number, moving: boolean, reduceMotion: boolean, form: WolfyForm): ActorPose;
```

- Moving: `swing = A × sin(tick × ω)`, `bob = B × |sin(tick × ω)|`, with per-actor `A`, `ω`, `B` (Mummie is slowest). Woody `tail = 0.5 × sin(tick / 4)` (the existing wag) plus ears `0.2 × sin(tick × ω + 1)`.
- Standing still: `swing = 0`, a gentle `bob = 0.3 × sin(tick / 12)`, Woody keeps the tail wag.
- Reduce_Motion: every field is exactly 0 (fixed pose per Form). The frightened `wobble()` already returns 0 under Reduce_Motion.
- `moving` is `true` when the interpolated position differs from the previous tick position (`positionToXY(prev.pos) != positionToXY(pos)`). It is computed from the two states the renderer already reads in `updateScene`.

The rig applies `bob` to `rig.inner.position.y` (a number write) and `lean` to `rig.inner.rotation.z`. Facing keeps using `nextFacing`, so a Monster keeps turning toward its movement (Requirement 10.4).

### Footprints, heights and anchors stay put

`anchors.ts` reads `MONSTER_HEIGHTS`, `monsterFootprint` and `monsterForm`, and `readability.ts` reads the footprint in metres. Both must not move (Requirement 16.2). Today the footprint is derived from the old part lists (`footprintDiameter`, `MONSTER_SCALES`). `footprint-table.ts` replaces the derivation with a frozen table captured from the current code in Task 1.1:

```ts
export const HEIGHTS_M = { woody: 20, wolfy: 22, drac: 24, mummie: 20, franky: 24 } as const;
export const FOOTPRINT_M: Record<ActorKey, Record<"active" | "frightened" | "den", number>> = { /* values captured in Task 1.1 */ };
```

A snapshot test written before any change records the current numbers. The new part lists are authored to the table: each `CharSet` has a `heightM` and `footprintM` per form, and a test checks that the built geometry bounds match the table within 2%. `monsterFootprint(slot, form)` and `MONSTER_HEIGHTS` read from the table, so the anchors and the actor scale factor are bit-identical. The monster anchor test at the five Test_Viewports compares against the frozen numbers (within 1 CSS pixel, Requirement 16.2).

**Change after the freeze (decision C1).** Drac's active footprint is 9.0 m instead of 4.78 m; his height (24 m) and his frightened and den footprints are unchanged. The cape base flares (`capeEdge`, 5.5 m tall, radius 4.5 m) into the old slim bell, a hood tail trails behind the head so the side silhouette stays asymmetric, and the flare is a lighter violet so the Luminance_Ratio stays at least 3:1. The frozen-table snapshot in `footprint-table.test.ts` changes on purpose and says so in its header. The monster anchors are head positions and did not move.

### Designs

Palette values (Requirement 8 and 9). HUD and 2D colours are not changed (`palette.ts` untouched).

| Actor | Active design | Key colours |
| --- | --- | --- |
| Woody | Capsule body, sphere head, short snout, two floppy lathe ears (they swing), curved tail capsule (wags), collar ring, two dark eyes | body `#f2c27b`, belly and legs `#d9a25c`, collar `#3fc1c9`, eyes `#1a0b2e` |
| Wolfy | Hunched capsule torso leaning forward, shoulder hump, long head with a snout, pointed lathe ears, thin legs, scarf (ring plus two tails) | fur `#bd7f40`, dark fur `#8a5a2c`, scarf `#e04848`, glowing eyes `#b8f53c` |
| Drac | Tall capsule body inside a bell-shaped lathe cape with a soft rounded hood, pale round face, small fangs, red-violet inner lining | cape `#a35cff`, dark `#6a35b8`, face `#efe7f5`, lining `#d94f7a` |
| Mummie | Stooped capsule body wrapped in ring bands (lathe tori, slightly proud of the body), one bare glowing eye gap, arms forward | wrap `#e8c547`, band `#b8962e`, eyes `#b8f53c` |
| Franky | Broad rounded-box torso with four patchwork panels, round head with a small tuft of hair, stitched seams (thin dark capsules), mismatched round ears, chest spark | body `#3f7bff`, panels `#2f5fd0`, `#6f9bff`, `#9db8ff`, seams `#10244f`, spark `#9fe0ff`, eyes `#b8f53c` |

Frightened Forms: squat and wide (about 0.75 of active height), drooping ears, big round eyes without glow, pale vertex colours near white and tinted by the material (`#7fe0d0` from the existing `frightenedWolfy`), plus the existing wobble. The silhouette differs from the active Form (shorter, rounder, ears down), so the state is not shown by colour alone (Requirement 9.6). Den Forms: low and flat curled shapes, no `bloom` parts (no glowing eyes). Den and frightened body colours stay light enough for the contrast rule (no darkening for "sleepy"; the sleepy tint is a slight desaturation, not a darker colour).

Wolfy's body colour changes from the earlier proposal `#9a8570` to a warm grey-brown `#bd7f40` (Open Question 2). The reason is the Actor_Saturation_Floor of 0.45: `#9a8570` has an HSL saturation of 0.17 and fails it. `#bd7f40` has saturation 0.49 and relative luminance 0.264, so its contrast against the 0.035 asphalt is 3.7:1. It reads as a warm brown rather than a cool grey. Forest can instead lower the floor for Wolfy and keep a greyer fur.

Saturation of the other main body colours (HSL, computed from the hex values): Woody `#f2c27b` 0.82, Drac `#a35cff` 1.00, Mummie `#e8c547` 0.78, Franky `#3f7bff` 1.00. All pass the floor. The floor applies to the main body colour of the active Form. Frightened Forms are pale by design (Requirement 9.6) and den Forms are low and plain, so they are held to the Value rule (above the band, contrast of at least 3:1), not to the saturation floor. This is a reading of Requirement 17.4 that Forest can overrule.

Woody and Wolfy are both warm tan to brown. They differ in Value (Woody 0.59, Wolfy 0.26), in size, in silhouette (floppy ears and curled tail against pointed ears and a scarf) and in the glowing eyes. The silhouette test and the Greyscale_Test cover that difference.

### IP review (Requirement 9.12)

| Actor | Check against the IP rules | Result |
| --- | --- | --- |
| Woody | Original puppy: tan capsule body, floppy ears, cyan collar. No studio dog design copied. | Pass |
| Wolfy | Folklore werewolf as a hunched, thin warm grey-brown wolf with a red scarf. No classic studio film face, no torn-shirt look. | Pass |
| Drac | Folklore vampire as a violet hooded cape with a pale round face. No widow's-peak hairline, no stand-up collar (the two features of the classic film design). | Pass |
| Mummie | Folklore mummy as a sand figure with proud ring bands and one bare eye. No film wrapping pattern or face. | Pass |
| Franky | Folklore patchwork creature in electric blue with panels and stitched seams, round head with a hair tuft. No green skin, no neck bolts, no flat-top head. | Pass |
| All | No part, name, colour scheme or silhouette is taken from an arcade game character. The ghost-like round-with-skirt shape is avoided: Drac's cape is a tall bell with a hood, and none of the actors has a wavy hem and two big eyes. No protected name appears in code or docs. | Pass |

A part-name audit test fails the build if a part is named `bolt`, `standCollar`, `widowsPeak`, `flatTop` or `skirt`, or if Franky's colours fall in the green hue band.

## Pickups

### Bone_Treat

`pickup-geometry.ts` builds one geometry, merged once:

- Shaft: `CylinderGeometry(0.35, 0.35, 3.2, 16, 1, true)` rotated onto x. 32 triangles.
- Four lobes: `SphereGeometry(0.55, 16, 3)` at x = ±1.75, z = ±0.3. 64 triangles each.
- Total 288 triangles per bone (old: 156). `BONE_TRIANGLES_MAX = 300`. The x extent is exactly 4.6 m, equal to `TREAT_WIDTH_M`, so the existing `pickupScale` maths and tests are unchanged.

The material is a `MeshLambertMaterial`, colour `#fff3d6` (palette bone) with warm emissive `#6b6250`, `fog: false`. One `InstancedMesh` "treats", one draw call, `renderOrder = PICKUP_RENDER_ORDER`.

The proxy `treatProxy` is a second `InstancedMesh` (36 triangles per bone, `MeshBasicMaterial` in a bright bone colour) on layers `BLOOM | PROXY` only, never on `MAIN`. A third `InstancedMesh`, `treatAoProxy` (the 12-triangle box from `buildBoneAoBoxGeometry`), is on `AO | PROXY` only. Both proxies share the instance buffer of "treats" (`proxy.instanceMatrix = treats.instanceMatrix`), so there is nothing extra to write. Their `count` follows the treats' `count` (Requirement 11.7 holds for all three).

### Motion (`pickup-motion.ts`, pure)

```ts
export const BOB_AMPLITUDE_M = 0.3;     // peak to peak 0.6 m (Requirement 11.4)
export function bobOffset(tick: number, index: number, reduceMotion: boolean): number; // 0 under Reduce_Motion
export function spinYaw(tick: number, index: number, reduceMotion: boolean): number;   // 0 under Reduce_Motion
export const TREAT_HOVER_M = 2.2;       // times the pickup scale; constant under Reduce_Motion
```

The phase is `tick / 20 + hash32(index) × 2π / 2³²`. `hash32` is the existing seeded hash from `prng.ts`. There is no `Math.random`. The bones were written only when the eaten set or the scale changed. Now they are rewritten every frame when Reduce_Motion is off (475 matrix composes and a 30 KB buffer upload, no allocation), and only on change when it is on. The base `y` is `TREAT_HOVER_M × scale`, so the bone floats above the street and does not touch the Actor_Disc layer order.

### Power_Up_Pumpkin

- Body: `SphereGeometry(2.4, 32, 16)` squashed to 0.82 in y, with a radial rib displacement `r × (1 + 0.07 × cos(8θ))` applied to the vertices at build time, normals recomputed smooth. About 960 triangles.
- Stem: `CylinderGeometry(0.35, 0.5, 1, 16)` curved with a small bend, in the same merged geometry (vertex colours: orange body `#ff9a3c`, green-brown stem `#6b8a2a`).
- Face: a separate `InstancedMesh` "pumpkinFace" from `ShapeGeometry` triangles (two eyes, a nose and a jagged mouth) placed 0.05 m in front of the body surface on the +z side (toward the camera, which sits south of the maze). `MeshBasicMaterial` `#ffd24a`, on `MAIN | BLOOM`. Because the face is a separate unlit mesh, it glows "from inside" and is bloomed, and the body is lit.
- Total: 2 draw calls (body+stem, face). The body is also on the `AO` layer (4 instances).
- Width: the body diameter is 4.8 m (`POWERUP_WIDTH_M`), so the readability scale is unchanged. On screen the pumpkin is larger than a bone because `POWERUP_TARGET_PX` is 16 and `TREAT_TARGET_PX` is 7 (Requirement 12.8).
- Motion: the existing `powerUpPulseScale` and the same `bobOffset` with `PUMPKIN_HOVER_M = 3.0`. Under Reduce_Motion: scale 1, fixed hover, no bob.
- `Pickup_Removal` is unchanged: `visibleTreatIndices` and `visiblePowerUpIndices` choose the instance order, and `count` equals the number of items not eaten.

## Components and Interfaces

### Quality (`game/render3d/quality/`)

```ts
export type QualityTier = "high" | "medium" | "low";
export const TIER_HIGH_MAX_MS = 14;
export const TIER_MEDIUM_MAX_MS = 22;
export const MIN_PROBE_FRAMES = 10;
export const PROBE_MS = 2000;

/** Pure. Percentile 95 by the nearest-rank rule on a sorted copy. Fewer than 10 samples gives "medium". */
export function selectTier(frameCostsMs: readonly number[]): QualityTier;
export function percentile95(sorted: readonly number[]): number;

/** Pure. Last valid `quality=` value wins. Invalid or absent gives null. */
export function parseQualityOverride(search: string): QualityTier | null;

export type TierController = {
  readonly tier: QualityTier;
  readonly probing: boolean;
  onRoundStart(): void;
  /** `costMs`: the render cost of the frame just drawn. Returns the tier to use for the next frame. */
  onFrame(costMs: number): QualityTier;
};
export function createTierController(opts: { override: QualityTier | null; nowMs: () => number }): TierController;
```

Probe behaviour:

- With an override, `tier` is the override from the first frame and `probing` is always `false`.
- Without one, a round start sets `probing = true`, `tier = "high"`, and starts a sample list and a start time from `nowMs()`. Each `onFrame` pushes the cost. When `nowMs() - start >= PROBE_MS`, the controller sets `tier = selectTier(samples)` and `probing = false`. After that `onFrame` returns the same tier until the next `onRoundStart` (Requirement 3.6).
- Round start is the first `draw` call, or the first `draw` after `state.resetEpoch` changes (the signal the renderer already uses to skip the intro). Task 1.1 confirms this signal against `game-loop.ts` and `app.ts`.
- Tier changes build the new pipeline and dispose the passes that the new tier does not use (Requirement 1.6 covers composer disposal at `dispose()`).
- The sample buffer is a preallocated `Float64Array(512)`; the probe stops collecting after 512 samples.

**Tier_Probe measure (Requirement 3.1, approved by Forest on 2026-11-14).** The Tier_Probe collects one render-cost time per frame for the first 2 seconds of a round. The render cost is the duration of the frame's render work, from the start of `draw` (scene update, camera, every pass, the vignette) to a GPU finish. The renderer reads `nowMs()` before the work, calls `gl.getContext().finish()` after it (during the probe only), and reads `nowMs()` again. The difference is the sample passed to `onFrame`.

**60 Hz caveat.** The probe does not use the interval between frames. A 60 Hz display holds `requestAnimationFrame` to 16.7 ms even when the GPU is nearly idle, so a p95 threshold of 14 ms on the interval could never pick `high`, and a 120 Hz display would give a different answer from a 60 Hz one on the same machine. Render cost does not depend on the display rate. Two limits remain. First, `finish()` is a hint, and a browser that returns early reads a low cost and picks `high`. Second, the p95 includes the stall of the `finish()` call itself, so it reads slightly high. The `?quality=` override is the escape for both. The thresholds are 14 ms and 22 ms, as approved, and Forest can tune them after playing on the Reference_Machine. The probe runs at `high` (the first tier), so the cost it measures is the cost of the heaviest tier.

### Renderer wiring (`gl-renderer.ts`)

```ts
export type Renderer3DOptions = RendererOptions & {
  glCanvas: HTMLCanvasElement; reduceMotion: () => boolean; seed: number; onContextLost: () => void;
  /** `location.search`, for `?quality=`. Default "". */
  search?: string;
  /** Clock for the probe only. Default `performance.now`. */
  nowMs?: () => number;
};
export type Renderer3D = Renderer & {
  readonly stats: RenderStats;        // sum over all passes of the last frame
  readonly quality: QualityTier;      // Requirement 3.10; the ?fps=1 meter shows it too
  drawIdle(...): void; dispose(): void;
};
```

`draw` per frame: `updateScene`, camera, `gl.info.reset()`, `pipeline.render()` (or the direct render in Low), the vignette, then copy `gl.info.render.calls` and `.triangles` into `stats`. During the probe it also measures the elapsed time and calls `controller.onFrame`. `app-helpers.ts` already reads `stats` and passes it to the `?fps=1` meter; the meter text gets the tier name added (a one-line change in `app-helpers.ts`, which belongs to the render stats plumbing, not the game rules).

`resize` calls `gl.setPixelRatio`, `gl.setSize`, `pipeline.resize(w, h, ratio)` and updates the outline `uViewportCss` uniform.

## Data Models

```ts
export type RenderStats = { drawCalls: number; triangles: number };
export type BloomUniforms = { uBloomOnly: { value: number } };
export type RigUniforms = { uSwing: { value: number }; uTail: { value: number }; uEar: { value: number } };
export type ActorRig = {
  root: Group; inner: Group;
  forms: Record<"active" | "frightened" | "den", Group>; // body, glow, outline per form
  tints: { frightened: Mesh | null; den: Mesh | null };
  rig: RigUniforms;
  outlines: Mesh[];                                      // one per form
};
export type PickupSet = {
  mesh: InstancedMesh;                // visible
  proxy?: InstancedMesh;              // bone proxy sharing the instance buffer
  face?: InstancedMesh;               // pumpkin face
  base: readonly Vec3[]; ref: readonly boolean[] | null; left: number; ids: Int32Array; scale: number;
};
```

No game state or planner type changes. `SceneHandle` gets `pools`, `blobs`, `rigs` (the five rig uniform objects) and `swap` fields.

## Error Handling

| Failure | Behaviour |
| --- | --- |
| WebGL context unavailable | Unchanged: `render3d-loader` / `render-select` fall back to Renderer_2D (Requirement 16.3). |
| WebGL context lost | Unchanged: `watchContext` calls `onContextLost` once; the app swaps to Renderer_2D (Requirement 1.8). |
| Composer, pass or shader construction throws, or `renderer.capabilities.isWebGL2` is false | Caught in `pipeline.ts`. The renderer logs one `console.warn`, sets the tier to `low` for the rest of the round and keeps playing. No `console.error`. |
| A pass throws during `render` | The bloom pass restores its swaps in `finally`. The frame is skipped, the failure count increments, and after 3 consecutive failures the renderer drops to `low`. |
| `?quality=` has an unknown value | Ignored; the probe runs (Requirement 3.8). |
| The maze has no gaslamp or no building | The bake runs with the terms it has: no lamps gives AO only, no buildings gives pool light only. Never throws. |
| `gl.getContext().finish()` is missing or throws during the probe | The sample uses the unfinished time, one `console.warn` is logged once, and the probe goes on. |
| The bake adds more than `ENV_EXTRA_TRIANGLES_MAX` triangles | The build-time test fails (not a runtime path). The lever is `CELL_M = 6`. |
| Probe has fewer than 10 frames | `medium` (Requirement 3.4). |
| `dpr` is not finite or below 1 | `bufferRatio` returns 1 (Requirement 2.1, existing). |
| Built JavaScript above 250 KB gzip | Stop and report the size to Forest; do not raise the budget (Requirement 13.7). |

## Budgets

### Frame_Budget (80 draw calls, 250,000 triangles, all passes)

The limits were ratified by Forest on 2026-11-14 (12:28 to 12:29). The numbers below are estimates for the Gaslamp Stage with Woody, four Monsters, all pickups and the Actor_Discs. Task 7.2 replaces them with measured numbers per tier (Requirement 13.10).

Draw calls, recomputed for the Baked_Lighting design. Baked_Lighting, the Rim_Light, the value gradient and the bevelled buildings add no draw call (they live in existing meshes' vertex data and in the existing toon shader). Two things change against the earlier estimate. The main scene is recounted: the 10 measured world meshes already include the treats and the power-ups, so the earlier count of "2 pumpkin" counted one mesh twice. The pumpkin face is the one new mesh (+1). The AO layer drops the roofs (-1).

| Pass | High | Medium | Low |
| --- | --- | --- | --- |
| Main scene: 10 world meshes (ground, sidewalk, asphalt, edge glow, walls, roofs, lamp posts, lamp glow, bones, pumpkin body) + 1 pumpkin face + 1 pools + 4 sky + 1 discs + 1 bats + 14 actors | 32 | 32 | 32 |
| Contact blobs (Requirement 5.4, not drawn in High) | 0 | 1 | 1 |
| GTAO normal render: ground, sidewalk, asphalt, walls, lamp posts (5) + 5 actor bodies + 1 bone proxy + 1 pumpkin body | 12 | 0 | 0 |
| GTAO full-screen (AO, denoise, blend) | 3 | 0 | 0 |
| Bloom emitter render: walls, roofs, lamp glow, eyes (4), bone proxy, pumpkin face (pools and discs are no longer emitters) | 9 | 9 | 0 |
| UnrealBloomPass (1 bright, 10 blur, 1 composite) + additive blend | 13 | 13 | 0 |
| OutputPass + vignette (no SMAA pass; MSAA is in the render targets) | 2 | 2 | 1 |
| **Total** (estimate; GTAO full-screen is 4 draws, measured below) | **72** | **57** | **34** |
| **Margin to 80** | **8 (10%)** | **23 (29%)** | **46 (58%)** |

Why the margin is wider where it matters. Without Baked_Lighting, a Medium frame that wanted the same soft contact shading as High would have needed the GTAO passes (12 + 3 = 15 more calls, total 77, margin 3). The bake carries that shading in the vertex colours at zero calls, so Medium keeps a margin of 18 and Low of 46 (Requirement 13.10). High is the tight tier: its absolute count does not change, because High still runs GTAO for the moving things. Its margin of 4 is the same as before the bake.

If Task 7.2 measures more than 80 in High, the levers are, in order: drop the lamp posts from the `AO` layer (-1), then drop the sidewalk from it (-1), then draw the bone proxy for the bloom only and not for AO (-0 calls, -5.7k triangles). All three are High-only and leave Medium and Low unchanged. A test asserts the per-tier totals from the pass-cost model, and the measured numbers from `renderer.info` are recorded by hand.

Triangles (High, with `BONE_TRIANGLES_MAX = 300`, 475 treats, 4 power-ups):

| Part | Triangles |
| --- | --- |
| Main: world 12k (walls, roofs, ribbons, lamps, sky) + environment extra for the bake and the bevels at most 8k + bones 475 × 288 = 136.8k + pumpkins 4 × 1k + actors 5 × ≤ 2.5k typical | about 173k |
| GTAO normal render: world about 9k (no roofs) + share of the 8k environment extra about 6k + actor bodies about 8k + bone proxy 475 × 12 = 5.7k + pumpkins 4k | about 33k |
| Bloom emitter render: walls and roofs 6.8k + wall extra about 2k, lamp glow 1.4k, pools 1k, eyes, proxy 475 × 36 = 17.1k, faces, discs | about 30k |
| Full-screen quads (about 30 × 2) | 60 |
| **Total (High)** | **about 236k** |

The limit is 250k, so the margin in High is about 6%. This is thinner than the earlier estimate (221k, 12%) because the environment now carries up to 8k extra triangles for the bake and the bevels, and that cost repeats in the AO and bloom passes. Medium is about 203k (19% margin) and Low about 173k (31%). The 8k cap is the lever: `CELL_M = 6` and dropping the roof bevel cut it roughly in half, which gives High about 232k. The test uses a cost model (`pass-cost.ts` in the tests) that counts the scene graph with `countScene` for each pass layer mask, then adds the fixed full-screen costs. The model is checked against `renderer.info` in the manual run.

**Risk:** the bone triangle count scales with the number of treats (475 on Gaslamp). A larger any-address maze (spec 4) could exceed the budget. That spec must either cap the instanced detail or add a bone LOD; it is out of scope here, and it is recorded as a note for the `any-address` input.

### Pass-cost model result (task 7.1, Gaslamp, Woody + 4 Monsters one form each, all pickups, discs)

Measured with `tests/game/render3d/pipeline/pass-cost.ts` (scene graph counted per layer mask, plus fixed full-screen costs read from the three.js pass sources: GTAO 4 draws, UnrealBloom 13, bloom blend 1, SMAA 3, Output 1, vignette 1).

| Tier | Draw calls | Margin | Triangles | Margin |
| --- | --- | --- | --- | --- |
| High | 77 | 3 | **240,704** | **9,296** |
| Medium | 62 | 18 | 207,461 | 42,539 |
| Low | 33 | 47 | 178,491 | 71,509 |

High per pass (calls / triangles): main 31 / 178,273; GTAO normal render 12 / 33,455; GTAO full-screen 4; bloom emitter render 11 / 28,952; UnrealBloom + blend 14; SMAA + output 4; vignette 1 / 2. The estimate above was off in two places: GTAO has 4 full-screen draws (not 3) and UnrealBloom plus the blend has 14 (not 13).

**High fits both limits (80 calls, 250,000 triangles); neither limit was raised.** The first measurement was 252,104 triangles, 2,104 over, because the 36-triangle bone proxy was on the AO layer. The AO layer now carries the 12-triangle box proxy (`treatAoProxy`, layers `AO | PROXY`), and the 36-triangle proxy (`treatProxy`, layers `BLOOM | PROXY`) is drawn by the bloom pass only. Both share the bones' instance buffer, so the AO pass saves about 11.4k triangles and the draw-call count stays at 77 (each proxy is one call in a different pass). The test `high stays inside the Frame_Budget (80 calls, 250,000 triangles)` is a plain `it` asserting the real limits.

### Bundle_Budget (250 KB gzip, all JS)

Current: 198.3 KB. The added example modules (`EffectComposer`, `RenderPass`, `GTAOPass` with its shaders, `UnrealBloomPass`, `OutputPass`, `CopyShader`, `RoundedBoxGeometry`; `SMAAPass` was dropped because it cost 35.6 KB gzip) are expected to add about 25 to 35 KB gzip, and the bake, rim and gradient code is estimated at about 5 KB more, so about 230 to 240 KB. Only named imports from the module paths are used (`three/examples/jsm/postprocessing/GTAOPass.js`, not the barrel). The post-processing code is inside the lazy `render3d` chunk, so the entry bundle is unchanged. Task 7.2 records the measured size from `npm run check:bundle`. If it exceeds 250 KB the work stops and reports (Requirement 13.7). `tests/game/render3d/imports.test.ts` is extended to allow only these example paths (no `SMAAPass`).

### Performance

- No allocation in the draw path: geometries, materials, textures, render targets, the swap lists and the scratch vectors are built once. A test spies on the Three.js constructors across 100 `updateScene` calls.
- 60 fps target: the manual check by Claude (Requirement 14.4) records p95 at the automatically chosen tier at 1536×864 and 1920×1080.
- Only the material uniforms (`uSwing`, `uTail`, `uEar`, `uBloomOnly`, `uViewportCss`) and instance buffers change per frame.

## Contrast (Requirements 8.6, 9.10, 11.8, 12.7, 15.3)

`shading-model.ts` is a pure CPU mirror of the shading of an upward-facing Lambert surface: `L = albedo_linear / π × (hemiSky × HEMI_INTENSITY + moonColour × MOON_INTENSITY × cosθ_moon)`, then the ACES filmic curve as in Three.js, then the sRGB transfer, then the WCAG luminance. `cosθ_moon = 190 / 391 = 0.486` for the key light direction.

Why a model and not a GL read: the contrast rule must be testable without WebGL, and the model uses the same constants as `lighting.ts`.

The rule needs a dark rendered asphalt. The darkest actor colours bound it: Drac `#a35cff` has relative luminance 0.227 and Franky `#3f7bff` 0.224. For a 3:1 ratio the rendered asphalt luminance must be at most `(0.224 + 0.05) / 3 - 0.05 = 0.041`. The design target is `ASPHALT_RENDERED_MAX_LUM = 0.035` (margin for Wolfy `#bd7f40`, luminance 0.264, which gives 3.7:1 at that value). The albedo `ASPHALT_3D` is not changed; the key and fill intensities in `lighting.ts` are tuned to land the rendered asphalt at or below 0.035. The albedo stays at 4.5:1 against the walls and roofs, so `contrast.test.ts` stays green. The baked AO multiplier is at most 1 and the baked pool term is capped by `BAKE_POOL_PEAK_LUM`, so the bake can darken the asphalt near buildings and lift it by at most 0.06 at a lamp. The body-colour contrast test (3:1) uses the reference asphalt, far from any lamp or building, as Requirements 8.6 and 9.10 state. The lightest asphalt, at a lamp base (0.06), is covered by the Greyscale_Test below, which measures the real ground around each Actor.

**Decision (accepted by Forest on 2026-11-14): darker asphalt.** The rendered asphalt is dark, at most 0.035 luminance and at least 0.01, which is inside the Environment_Value_Band (Requirement 17.9). The street reads through the Lamp_Pools, the lit windows, the baked lamp light and the Neon_Lane_Strip, and the characters sit on top of it with a Rim_Light. The albedo contrast test (4.5:1) still passes. Spec B restyles the asphalt and lane markings inside this band. There is no open question on this point any more.

Neon_Lane_Strip (Requirement 15.3): `edgeGlow` is excluded from the bloom layers. If the 8.6 or 9.10 test fails because of the strip colour, `EDGE_GLOW_3D` is dimmed until it passes and the new value is recorded in the Decisions table. The existing `contrast.test.ts` check (strip at least 1.5 × the luminance of `#8e5fd1`) can then fail; if so, the dimming and the test change are recorded as the only Spec A change to the neon lane look.

The contrast test loops over: Woody body, each Monster body in each Form (vertex-colour average weighted by area), `treat` colour, pumpkin body colour. It asserts `contrastRatio(colour, renderedAsphalt) >= 3`. A second loop adds the Rim_Light and asserts the edge luminance of Drac and Franky against the asphalt, in each tier (Requirement 17.6).

## Visibility hierarchy (Requirement 17)

The priority order is HUD, then pickups and effects, then Actors, then streets, then buildings and ground. It is implemented with numbers, not with a single rule, and `visibility.ts` holds them:

| Layer of the hierarchy | Rendered Value (relative luminance) | HSL saturation | How it is reached |
| --- | --- | --- | --- |
| HUD | Drawn on the overlay canvas, outside the 3D frame | Unchanged | Requirement 1.7 |
| Pickups and effects | Bone `#fff3d6` (0.89) and pumpkin glow, plus bloom | Pumpkin high, bone low | Emissive plus Selective_Bloom |
| Actors | Mean of the body above 0.30 after lighting, rim and lift (Task 3.7 tunes it, Task 6.5 checks it); body colours 0.22 to 0.59 | At least 0.45 for the active main body colour | Toon bands, `ACTOR_LIFT`, Rim_Light, outline |
| Streets (asphalt, sidewalk) | 0.01 to 0.035 (asphalt), up to 0.06 at a lamp base | At most 0.45, in practice about 0.15 | Dark albedo, baked AO |
| Buildings and ground | 0.01 to 0.12 | At most 0.45 | Baked AO, calm base colours |

```ts
export const ENV_VALUE_MIN = 0.01;
export const ENV_VALUE_MAX = 0.12;
export const ENV_SAT_MAX = 0.45;
export const ACTOR_SAT_MIN = 0.45;
export function hslSaturation(hex: string): number;
export function relativeLuminance(linear: Vec3): number;
export function renderedValue(albedoLinear: Vec3, ao: number, poolAdd: number): number; // via shading-model.ts
```

How the numbers are checked:

- `Environment_Value_Band` (0.01 to 0.12): the test computes `renderedValue` for the base colour of every environment material (ground, sidewalk, asphalt, wall, roof, lamp post), at the AO minimum and at the pool peak, and requires both ends to sit inside the band. Lit windows and the lamp glow are emissive effects (the Bloom_Set), not Environment surfaces, so they are exempt. The ground at the lamp base peaks at 0.06, which is inside the band with room to spare.
- Environment saturation (at most 0.45): `hslSaturation` of every environment base colour. If an existing colour is above 0.45 (the night-purple ground may be), it is desaturated in Task 2.4 and the new hex is recorded in the Decisions table.
- Actor_Saturation_Floor (0.45): `hslSaturation` of the main body colour of each active Form (see the Wolfy note in Designs).
- Actor Value above the band: the mean rendered Value of each Actor in the Greyscale_Test is at least 0.30, which is more than twice the top of the band.
- Where 17.2 and the Spec B wall rule (walls at least 2 times the night-ground luminance) meet, the walls fit between 0.02 and 0.12. Open Question 3 stays open for Forest's playtest.

The starting values (0.01 to 0.12, saturation 0.45) are Kiro's, as the requirements say. The greyscale test and the contrast test check them, and Forest can tune them after playing.

## Greyscale readability test (Requirement 18)

**What the requirement asks.** Render the Gaslamp Stage at 1536×864 with Woody and four Monsters, convert to luminance, and require `Luminance_Ratio = (mean Actor luminance + 0.05) / (mean Ground_Ring luminance + 0.05) >= 3` for each Actor, at the High, Medium and Low tiers, with each Actor on a junction and on a straight street.

**Method (no GL context, as the rest of the suite).** The suite runs in plain Node, so the test renders the frame with a small CPU rasteriser in `tests/support/cpu-raster.ts`:

1. Build the Gaslamp scene with the real modules (`createScene`, the real camera from `camera.ts` at 1536×864). The baked vertex colours, the actor part geometry and the instance matrices come from the production code.
2. Rasterise triangles into a z-buffer with a colour buffer and an id buffer (`ENV`, `WOODY`, `WOLFY`, `DRAC`, `MUMMIE`, `FRANKY`, `PICKUP`, `POOL`, `OUTLINE`, `SKY`). Environment triangles are shaded with `shading-model.ts` (Lambert from the two lights, times the baked vertex colour). Actor triangles use the toon bands, `ACTOR_LIFT` and the rim term. Tone mapping and sRGB use the same CPU functions as the contrast test. The result is a display-referred sRGB frame, converted to relative luminance per pixel (`0.2126 R + 0.7152 G + 0.0722 B` in linear light, after decoding sRGB).
3. Tier differences are applied by pure functions on the frame: High multiplies the ground luminance around an Actor and a pickup by `gtaoContactFactor(distance)` (the GTAO radius is at most 4 m); Medium and Low draw the contact blob from `contact-blobs.ts`; High and Medium add the bloom of emitters (it only brightens Bloom_Set pixels, which the ring excludes). SMAA does not change a mean. The three tier functions are the only tier-specific code, and each has its own unit test.
4. Place each Actor, alone with the other four at other cells, on a junction cell (a node with three or more neighbours) and on a straight street cell (a node with exactly two collinear neighbours). The cells are picked deterministically from the Maze: the first junction and the first straight cell in node order, then a second pair from the seed so the property test can sample more (Requirement 18.4).
5. For each Actor take the pixels of its id (without `OUTLINE`) as the Actor set, and its mean luminance. The on-screen radius is `sqrt(area / π)`. The Ground_Ring is the set of pixels whose distance from the Actor's centroid is between `1.2 r` and `2.0 r` and whose id is `ENV` (this excludes the other Actors, pickups, `POOL` decal pixels and sky). Requirement 18.5 holds by construction.
6. Compute the ratio with `luminanceRatio(actorMean, ringMean)` and require `>= 3` and `actorMean > ringMean` (Requirement 18.2). On failure the message names the Actor, the tier and the ratio, for example `Drac at junction, tier medium: ratio 2.71 < 3` (Requirement 18.6).

The baked pool light stays in the ring (it is baked into the ground colour, so no pixel mask can remove it). That makes the test stricter: at a junction beside a lamp the ring is up to 0.06. The Actor mean needed for a ratio of 3 is `3 × (ring + 0.05) − 0.05`: 0.205 for a 0.035 ring and 0.29 for a 0.06 ring. This is why the Actor target is a mean of at least 0.30, and why the pool term is capped at 0.06.

**Limit of the method.** The CPU frame is a model of the GL frame. It does not model fog, bloom spill, ACES on partial coverage or SMAA exactly. It is accurate enough to catch a regression in the colours and the lighting numbers, and it runs in about a second per tier. As a second check, Claude takes real 1536×864 screenshots in the browser for the five Actors at each tier, runs the same `luminanceRatio` on them and records the numbers in the usage log (Requirement 14.4's manual check, extended). A headless real-browser test (a new dev dependency such as Playwright) is not used, because it would add a download and a lock-file risk across Windows, macOS and Linux (platform rule), and it needs a GPU or a software GL.

## Silhouette distinctness (Requirement 19)

**What the requirement asks.** Five signature silhouettes as seen from the play camera, a facing cue at the front of each Actor, and a Mask_IoU of at most 0.8 for all 10 pairs, with four facings.

**Mask method (`tests/support/silhouette.ts`).**

1. The mask is rendered with the same CPU rasteriser, one Actor alone, active Form, at a fixed scale of 4 px per metre in a 160×160 buffer (the heights are 20 to 24 m, so about 80 to 96 px tall). All five use the same scale, so size differences count towards distinctness.
2. The view is the play camera's direction, about 50° from vertical (`camera.ts`), orthographic and centred on the Actor. It is near top-down but not pure top-down. A pure top-down mask would turn Drac's bell cape, Mummie's wrapped body and Franky's torso into round or square blobs and the IoU would say little about the designs. The test also computes a pure top-down footprint mask for the report only, with no threshold, so the difference is visible in the output.
3. The mask is the set of pixels covered by any triangle of the body or the outline hull of the Form. Glow and bloom are not included.
4. The Actor is turned to four facings with `nextFacing`: east, west, north, south (yaw 0°, 90°, 180°, 270°).

**Mask_IoU.** For masks A and B (boolean grids of equal size), compute the centroid of each, shift each by its rounded centroid so both are centred in the buffer, and return `|A ∩ B| / |A ∪ B|`. There is no search over rotation or scale. For each of the 10 pairs and each of the 4 facings (both Actors in the same facing), the test requires `IoU <= 0.8`. A failure names the pair, the facing and the value, for example `Drac vs Mummie, facing north: IoU 0.84 > 0.8` (Requirement 19.6).

**Facing cue (Requirement 19.5).** For each Actor and facing, split the mask along the line through its centroid perpendicular to the facing direction. The front half is `F`, the back half is `B`. Reflect `B` across that line and compute `IoU(F, reflect(B))`. The test requires this to be at most 0.9. A symmetric front and back would give 1.0. The 0.9 is Kiro's starting value, and the review in Task 6.6 can tighten it. A second check requires that each Actor has at least one part with `frontCue: true` whose centre lies on the front side of the Form's centre along the model's forward axis (the axis that `nextFacing` rotates), which is the "snout or face on the side of the movement direction" of Requirement 19.2.

**Design levers if a pair fails.** The part lists are authored with the IoU in mind: Woody is the smallest and has two ears that hang to the sides and a curled tail; Wolfy has a forward-leaning body and two pointed ears; Drac is the only Actor with a wide base (the cape) and a hood; Mummie is stooped with arms forward and ring bands; Franky is the widest at the shoulders with a flat-sided torso. If a pair is above 0.8, the first lever is the part proportions (cape flare, shoulder width, arm length), never the test threshold.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection on redundancy: the three tier-selector criteria (3.3, 3.5, 14.3) are merged into the first two properties. The Reduce_Motion criteria for Woody, monsters, bones, pumpkins and pools are grouped into one property. The bone and pumpkin removal criteria (11.7, 12.6) are one property. For Requirements 17 to 21, the environment band, saturation and baked-value criteria (17.2, 17.3, 21.7) are one property. The baked determinism criteria (21.3, 21.4) are one property. The baked draw-call and mesh criteria (13.10, 21.9) are one property. The two rim criteria that vary with input (17.5 to 17.8) are two properties: the term itself and the contrast it gives. The visibility order (17.1) and the "real-time lighting only for Actors and pickups" reading (21.5) are not computable as a property, and they are covered by the band tests and a light-list example test. The pass-list, tone-mapping, disposal and layer criteria are example tests, not properties, because they have a fixed small input set.

### Property 1: Tier selection follows the 95th percentile

For any list of at least 10 finite non-negative frame costs, `selectTier` returns `high` when the nearest-rank 95th percentile is at most 14, `medium` when it is above 14 and at most 22, and `low` when it is above 22. For any list of fewer than 10 costs (including the empty list), it returns `medium`.

**Validates: Requirements 3.3, 3.4**

### Property 2: Tier selection is pure and order-independent

For any list of frame costs, calling `selectTier` twice gives the same tier, and any permutation of the list gives the same tier. The input list is not modified.

**Validates: Requirements 3.5, 14.3**

### Property 3: The tier is fixed from the probe end to the next round

For any sequence of frame costs fed to a `TierController` without an override, once the injected clock has passed the 2,000 ms probe, the tier equals `selectTier` of the collected costs, and for any number of further frames with any costs, the tier does not change until `onRoundStart` is called. For any override, the tier equals the override from the first frame and `probing` is always false.

**Validates: Requirements 3.1, 3.2, 3.6, 3.7**

### Property 4: Quality override parsing

For any query string, `parseQualityOverride` returns `high`, `medium` or `low` exactly when the last `quality` parameter has that value, and `null` for every other string, including other keys, empty values and unknown values. The result does not depend on other parameters in the string.

**Validates: Requirements 3.7, 3.8**

### Property 5: Motion is zero under Reduce_Motion and bounded otherwise

For any tick, actor kind, form, moving flag and pickup index, with Reduce_Motion on `actorPose` returns all zeros, `bobOffset` and `spinYaw` return 0, `poolIntensity` returns one constant value, and the Bloom_Set emissive function returns one constant. With Reduce_Motion off, `|swing|` and `|tail|` are at most their per-actor maxima, `|bobOffset| <= 0.3`, and `poolIntensity` is in [0.9, 1.0]. The Rim_Light strength is the same constant in both cases. The same inputs always give the same outputs, and the results depend on no clock.

**Validates: Requirements 4.5, 6.4, 6.5, 8.2, 8.3, 8.4, 10.1, 10.2, 10.3, 11.4, 11.5, 12.4, 12.5, 17.8**

### Property 6: Pickup instances match what is not eaten

For any eaten (or taken) boolean array, the instance count of the bone mesh and its proxy equals the number of false entries, the pumpkin body and face meshes have the same count, and the instance positions are exactly the base positions of the remaining items in ascending order.

**Validates: Requirements 11.7, 12.6**

### Property 7: Outline width is 2 to 3 CSS pixels at any viewport

For any viewport size of at least 1 CSS pixel in each direction and any buffer ratio, converting the clip-space offset `outlineClipOffset(OUTLINE_PX, viewport)` back to CSS pixels gives `OUTLINE_PX`, and `OUTLINE_PX` is in [2, 3]. At each Test_Viewport the converted width is in [2, 3].

**Validates: Requirements 7.4**

### Property 8: Curved parts are smooth and detailed

For any curved part of any actor, bone or pumpkin part list, the shape is one of capsule, sphere, lathe or rounded box and the radial segment count is at least 16 (at most 24 for actors). For any geometry built from those parts, every vertex normal has unit length within 1e-3.

**Validates: Requirements 2.4, 7.1**

### Property 9: Every pass is resized to the same buffer size

For any CSS size of at least 1 pixel and any device pixel ratio (including NaN, 0, negatives and values above 2), after `resize` every pass of the active composer has received a size equal to the CSS size and the ratio `bufferRatio(dpr)`, where `bufferRatio` is `min(dpr, 2)` for finite values above 0 and 1 otherwise. The overlay canvas size is the CSS size times `dpr`.

**Validates: Requirements 1.5, 2.1, 2.5**

### Property 10: Bloom restores every material it changed

For any set of occluder meshes with arbitrary original materials, after `apply` followed by `restore`, every mesh holds its original material object, even when the render step between them throws. The wall `uBloomOnly` uniform is 0, and `scene.background`, `scene.fog` and the camera layer mask equal their values before the pass.

**Validates: Requirements 4.3**

### Property 11: Render_Stats are the sum of all passes

For any list of per-pass draw call and triangle counts (stub renderer info), the frame stats equal the sum of the lists after one frame, and the next frame starts again from zero.

**Validates: Requirements 13.2, 13.3**

### Property 12: Rendering is deterministic

For any maze seed and tick, two scenes built from the same maze and updated with the same states produce identical instance matrices for bones, pumpkins and pools, identical rig uniform values, and identical actor transforms.

**Validates: Requirements 14.1**

### Property 13: Tone mapping is monotone and bounded

For any two linear inputs `a <= b` in [0, 100], the CPU `acesFilmic(a) <= acesFilmic(b)`, and the output is in [0, 1]. For any albedo and light intensity in range, the rendered asphalt luminance from `shading-model.ts` is non-decreasing in the light intensity.

**Validates: Requirements 8.6, 9.10**

### Property 14: Actor and pickup sizes still reach the readability targets

For any maze extent, canvas size (including 1536×864 and 1920×1080) and actor position, the actor scale from `actorScaleFactor` with the frozen footprint table keeps the projected actor height at least `ACTOR_MIN_PX` (`ACTOR_MIN_PX_CAPPED` where the footprint cap binds), and the pickup scales reach `TREAT_TARGET_PX` and `POWERUP_TARGET_PX` at the farthest ground depth.

**Validates: Requirements 7.9, 11.6, 16.5**

### Property 15: Rim_Light is bounded, monotone and constant in time

For any view-normal cosine in [-1, 1], `rimTerm` is in [0, RIM_STRENGTH], equals 0 when the surface faces the viewer (cosine 1), and is non-increasing in the cosine (a more grazing surface never gets less rim). For any tick, Reduce_Motion value and Form, the rim uniforms of an Actor's toon material are identical (the rim has no time input), and every toon material of every Form carries the rim chunk and adds no light and no mesh.

**Validates: Requirements 17.5, 17.7, 17.8**

### Property 16: The rim separates Drac and Franky from the asphalt at every edge angle

For any Quality_Tier, any view-normal cosine in the silhouette band [0, 0.35], and each of the Drac and Franky body colours, the edge luminance from `shading-model.ts` (albedo, bands, `ACTOR_LIFT` and `rimTerm`) has a Contrast_Ratio of at least 3:1 against the rendered reference asphalt.

**Validates: Requirements 17.6, 17.9**

### Property 17: Environment stays inside the value band and the saturation limit

For any seed and any generated maze, every vertex colour written by the bake, run through the shading model at the unlit-by-lamp and at the full-pool-light points, renders at a Value in [0.01, 0.12], and every environment base colour has an HSL saturation of at most 0.45. For each of the five active Actor body colours, the HSL saturation is at least 0.45.

**Validates: Requirements 17.2, 17.3, 17.4, 21.7**

### Property 18: Baked_Lighting is deterministic and runs only at build

For any seed and maze, building the scene twice gives byte-identical vertex-colour arrays on every environment mesh, and the bake functions are not called during any number of `updateScene` calls afterwards.

**Validates: Requirements 21.1, 21.3, 21.4**

### Property 19: Baked lamp light falls with distance and ambient occlusion is bounded

For any two distances `d1 <= d2` from a lamp, `poolFalloff(d1) >= poolFalloff(d2)`, with `poolFalloff` in [0, 1], equal to 1 at 0 and to 0 at and beyond `POOL_RADIUS_M`. For any albedo and any AO value, `bakeVertexColour` is brighter (by luminance) at `d1` than at `d2` when the AO is equal. For any distance to a footprint, `aoFactorGround` is in [AO_MIN, 1] and is non-decreasing with the distance, and `aoFactorWall` is in [WALL_AO_MIN, 1] and is non-decreasing with the height.

**Validates: Requirements 6.7, 21.1, 21.2, 21.8**

### Property 20: The bake adds no mesh and no draw call

For any seed and maze, the number of meshes in the scene graph, and the draw-call count from the pass-cost model for each Quality_Tier, are equal before and after `bake-apply` runs. The Gaslamp totals stay at or below 80 draw calls and 250,000 triangles in every tier, and the extra triangles from `subdivideForBake` and `bevelFootprint` stay at or below `ENV_EXTRA_TRIANGLES_MAX`.

**Validates: Requirements 13.1, 13.5, 13.10, 21.9**

### Property 21: The ground ring and the luminance ratio are well formed

For any Actor mask and any id buffer, every pixel of the Ground_Ring lies at a distance between 1.2 and 2.0 times the Actor's on-screen radius from its centroid and carries the `ENV` id, so no other Actor, pickup or Lamp_Pool pixel is in it. For any non-negative actor and ring means, `luminanceRatio` equals `(a + 0.05) / (r + 0.05)`, is at least 1 exactly when `a >= r`, and is non-decreasing in `a` and non-increasing in `r`. For each of the five Actors on a junction and on a straight street at each Quality_Tier on the Gaslamp Stage at 1536×864, the ratio is at least 3 and the Actor is lighter than its ring.

**Validates: Requirements 18.1, 18.2, 18.3, 18.4, 18.5, 18.6**

### Property 22: Mask_IoU behaves as an overlap measure and the silhouettes are distinct

For any two boolean masks of equal size with a non-empty union, `maskIoU(a, b)` is in [0, 1], equals `maskIoU(b, a)`, equals 1 for `a = b`, and is unchanged when either mask is translated inside the buffer (centroid centring). For each of the 10 pairs of Actors and each of the four facings, the IoU of their Silhouette_Masks is at most 0.8, and for each Actor and facing, the IoU of the front half with the reflected back half is at most 0.9.

**Validates: Requirements 19.1, 19.2, 19.3, 19.4, 19.5, 19.6**

### Property 23: The value gradient is lighter at the head and accents stay high

For any base colour and any heights `t1 <= t2` in [0, 1], `valueRamp(t1) <= valueRamp(t2)` and the HSL value of `gradientColour(base, t2)` is at least that of `gradientColour(base, t1)`. For each Actor and Form, the mean vertex-colour Value of the upper third of the height is greater than that of the lower third, and every accent part has its lowest point at or above one third of the Form height.

**Validates: Requirements 20.1, 20.2, 20.3**

### Property 24: Bevelled footprints stay smooth and valid

For any simple building footprint polygon and any bevel size below half of its shortest edge, `bevelFootprint` returns a polygon with no zero-length edge, a signed area within 10% of the original, and unit-length smooth normals at every chamfer vertex. For every Actor and building material in the scene, no texture has an image source, so every texture is one generated in code.

**Validates: Requirements 20.4, 20.5, 20.6, 20.7**

## Testing Strategy

Property tests use fast-check with at least 100 runs and the tag `Feature: visual-pipeline-characters, Property N: <text>`. The commands are `npm test` and `npm run test:prop`. All new tests run in plain Node with no GL context: the scene graph, geometry, uniforms and instance buffers are built by Three.js without a context, and the composer and passes are replaced by stubs that record calls.

### Existing tests to update

| Test | Change |
| --- | --- |
| `scene-budget.test.ts`, `scene-update.test.ts` | Limits become 80 draw calls and 250,000 triangles, computed with the pass-cost model per tier. The one-monster baseline test is kept as a historical record with updated constants. The per-form limit (4 meshes, 1,500 triangles) becomes Actor_Triangle_Cap (4,000 including the outline). The light limit becomes 2. (Requirement 13.4) |
| `monster-drac.test.ts`, `monster-mummie.test.ts`, `monster-franky.test.ts`, `monster-form.test.ts` | Rewritten for the new part lists (names, colours, forbidden features, form silhouettes, no glow in the den form). |
| `actor-size.test.ts`, `actor-disc.test.ts`, `readability-scale.test.ts`, `anchors.test.ts` | Run at the five Test_Viewports. Footprint and height numbers come from the frozen table. |
| `pickups.prop.test.ts` | Extended for the proxy and face meshes (Property 6). |
| `imports.test.ts` | Allow only the listed `three/examples/jsm` paths; still no static import of `render3d/` outside the loader. |
| `gl-renderer.test.ts` | Pipeline stubs, tier states, dispose, context loss with the pipeline. |
| `contrast.test.ts` | Stays; new contrast test added beside it. If the environment colours are desaturated for Requirement 17.3, the hex expectations in it are updated in the same task. |
| Ground, street, wall and lamp-post geometry tests | Updated for the extra vertices and the `color` attribute from the bake and the bevels. Triangle counts are checked against `ENV_EXTRA_TRIANGLES_MAX`. |

### New tests

- `quality/*.test.ts` and `quality/*.prop.test.ts`: Properties 1 to 4.
- `pipeline/pass-list.test.ts`: the exact pass list per tier, ACES and sRGB in all tiers, SMAA after bloom, MSAA flag in Low, no shadow maps.
- `pipeline/resize.prop.test.ts`: Property 9. `pipeline/dispose.test.ts`: the composer, every pass and every target disposed once.
- `pipeline/bloom-swap.prop.test.ts`: Property 10. `pipeline/layers.test.ts`: the layer audit table (Bloom_Set on `BLOOM`, the Neon_Lane_Strip on `MAIN` only, proxies off `MAIN`).
- `pipeline/stats.prop.test.ts`: Property 11. `pipeline/pass-cost.test.ts`: the Frame_Budget per tier.
- `pipeline/shading-model.prop.test.ts` and `contrast-actors.test.ts`: Property 13 and the contrast loop.
- `characters/*.test.ts`: part lists (Property 8), triangle cap per actor and Form, one outline per Form, toon gradient bands, build-once identity, den form without glow parts, part-name audit, `footprint-table` bounds, pose (Property 5), outline width (Property 7).
- `pickups/*.test.ts`: bone and pumpkin geometry (width, segments, triangle cap, draw calls), motion (Property 5), removal (Property 6), proxy buffer sharing.
- `lighting.test.ts`: two lights, one directional and one hemisphere, none shadow-casting, pool count and positions.
- `characters/rim.test.ts`, `characters/rim.prop.test.ts`: Properties 15 and 16, plus the example that every Form's toon material carries the rim chunk.
- `visibility.prop.test.ts`: Property 17, with the per-colour saturation and band checks.
- `baked/bake-lighting.prop.test.ts`: Properties 18 and 19. `baked/bake-apply.test.ts`: Property 20 (no mesh, no draw call, extra triangle cap) and the Gaslamp near-lamp against far-side example of Requirement 21.8.
- `readability/greyscale.test.ts` and `readability/ring.prop.test.ts`: Property 21. The Gaslamp samples run at the High, Medium and Low tiers at 1536×864, five Actors, a junction and a straight street each (30 samples).
- `readability/silhouette.test.ts` and `readability/mask-iou.prop.test.ts`: Property 22 (10 pairs × 4 facings, and the front-back difference).
- `characters/value-gradient.prop.test.ts`: Property 23, plus the upper-third against lower-third example per Form and the accent height check.
- `baked/bevel.prop.test.ts`: Property 24, and `materials-no-image.test.ts` for the generated-textures rule.
- `quality/probe-measure.test.ts`: the probe uses the difference of two clock reads around the draw and the GPU finish, calls `finish()` only while probing, and never uses the interval between frames.
- `determinism.prop.test.ts`: Property 12. `no-alloc.test.ts`: constructor spies across 100 updates. `no-random.test.ts`: source scan of the new files for `Math.random`. `no-console-error.test.ts`: a scripted round per tier with a console spy.

### Checked by hand, recorded by Claude in the usage log

| Check | Requirement |
| --- | --- |
| Sampled eye core and disc colour after bloom, per tier | 4.4 |
| Visual: no halo around the sky, no AO banding, outlines closed at 1536×864 and 1920×1080 | 2.4, 5.1, 7.4 |
| p95 frame time at most 16.7 ms on the Reference_Machine at the chosen tier, at both resolutions | 14.4 |
| `npm run check:bundle` size | 13.6, 13.9 |
| `npm ci` then `npm test` in Docker | 16.7 |
| Real 1536×864 screenshots per tier: `luminanceRatio` of each Actor on a junction and a straight street, recorded next to the CPU numbers | 18.1 to 18.3 |
| Measured draw calls and triangles per tier from `renderer.info` against the table in Budgets | 13.1, 13.10 |
| Visual: no AO banding or faceted pool edges in the baked ground, no hard building edges at 1920×1080 | 20.5, 21.1, 21.2 |
| Scene-build time of the bake on the Reference_Machine (target 150 ms) | 21.4 |

### Out of test scope

Pixel-exact appearance of the Pipeline passes (needs a GPU), the feel of the animation, and the look of the toon shading. These are covered by the manual checks above and by Forest's playtest.

## Decisions

| # | Decision | Reason |
| --- | --- | --- |
| 1 | One WebGL context with `antialias: true`; tiers never recreate it. | The `antialias` flag is fixed at context creation. |
| 2 | Selective_Bloom renders only the `BLOOM` and `OCCLUDER` layers and swaps the walls to black; it does not repaint the whole scene. | Keeps the extra pass at about 28k triangles instead of 140k+. |
| 3 | Bone and AO proxies share the instance buffer of the bones. | The 475 bones cost 136.8k triangles per full draw; the proxy passes cost 5.7k and 17k. |
| 4 | Limb animation runs in the vertex shader from an `aRig` attribute. | Body and outline stay one merged mesh each, as Requirement 7.3 and the draw-call budget need. |
| 5 | Frozen footprint and height table captured before any change. | Anchors and actor scale cannot move (Requirement 16.2). |
| 6 | The Tier_Probe measures render cost with `finish()`, not the frame interval. Approved by Forest on 2026-11-14 with thresholds 14 ms and 22 ms. | A 60 Hz display caps the frame interval at 16.7 ms. |
| 7 | Hemisphere and key intensities are tuned by `shading-model.ts` to reach the asphalt luminance target. The dark asphalt is accepted by Forest (Requirement 17.9). | Requirement 8.6 and 9.10 need a dark rendered asphalt. |
| 8 | `BONE_TRIANGLES_MAX = 300` (288 designed). | Keeps High at about 221k triangles. |
| 9 | Wolfy fur `#bd7f40` (was `#9a8570`). | `#9a8570` has saturation 0.17 and fails the Actor_Saturation_Floor of 0.45. `#bd7f40` has 0.49 and 3.7:1 contrast. |
| 10 | Neon_Lane_Strip: unchanged unless the contrast test forces a dimming (Requirement 15.3). | Street restyle belongs to Spec B. |
| 11 | Ambient occlusion and lamp pools are baked into vertex colours of the existing meshes at scene build. GTAO runs in High only and drops the roofs. | No new draw call, the same look in all tiers, and Medium keeps a draw-call margin of 18 (Requirement 13.10). |
| 12 | The environment is subdivided only where a gradient is needed, capped at 8,000 extra triangles. | A gradient needs vertices, and the cost repeats in the AO and bloom passes. |
| 13 | The Rim_Light is a Fresnel term in the toon shader, with `ACTOR_LIFT` as a constant fill. | Characters stand out from a dark street with no extra light and no extra draw call. |
| 14 | The Greyscale_Test and the silhouette test use a CPU rasteriser in the test support code. A real-browser screenshot check is done by hand. | The suite runs in Node with no GL, and a browser test would add a dependency and a cross-platform lock-file risk. |
| 15 | Silhouette masks use the play camera direction, not a pure top view. A pure top view is reported without a threshold. | From above, the cape, wraps and torso are all near-circular, and the IoU would say little. |
| 16 | The saturation floor applies to the active Form's main body colour. Frightened and den Forms follow the Value rule. | Those Forms are pale or plain by design (Requirement 9.6, 9.7). |
| 17 | SMAAPass is removed. High and Medium use half-float composer targets with `samples: 4` (hardware MSAA, WebGL2). The Bundle_Budget stays 250 KB. (Forest/Claude, task 7.2 corrections, A) | SMAAPass was 35.6 KB gzip and pushed the build to 267.8 KB. |
| 18 | Drac's active footprint is 9.0 m (was 4.78 m); height stays 24 m. The cape flares at the base. The frozen-table snapshot changes on purpose. (Forest/Claude, B / C1) | Drac read too narrow next to the other Monsters. |
| 19 | Actor_Discs and Lamp_Pools leave the Bloom_Set. `BLOOM_STRENGTH` is 0.45. Treats stay in the set at half emissive intensity. (Forest/Claude, C / C2) | Bloom washed out the discs and pools. |

## Open Questions for Forest

Closed by Forest on 2026-11-14, and no longer open: the Frame_Budget (80 draw calls, 250,000 triangles), the tier thresholds (14 ms and 22 ms, measured as render cost to a GPU finish), the dog-bone treat shape, Woody's colour `#f2c27b`, and the darker asphalt.

Still open:

1. **Bundle_Budget**: closed. The first measurement was 267.8 KB; after replacing SMAAPass with hardware MSAA the build is 229.7 KB (see Measured results).
2. **Wolfy colour**: the requirement says grey-brown, and the Actor_Saturation_Floor of 0.45 excludes a true grey-brown (`#9a8570` has 0.17). The design proposes warm `#bd7f40` (0.49, 3.7:1). Forest chooses between this and a greyer fur with a lower floor for Wolfy.
3. **Wall brightness**: adding the colour-space include to the wall shader brightens walls and windows. The constants are re-tuned in Task 6.1 and must stay inside the Environment_Value_Band; Forest should check the result in the first playtest.
4. **Environment band and floor numbers**: 0.01 to 0.12 luminance, saturation at most 0.45, Actor floor 0.45, plus the design's own starting values (`ACTOR_LIFT` 0.25, `RIM_STRENGTH` 0.45, facing threshold 0.9, `BAKE_POOL_PEAK_LUM` 0.06). The Greyscale_Test and the contrast test check them; Forest can tune them after playing.
5. **High-tier margin**: the estimate is 76 of 80 draw calls (4 spare) and about 236k of 250k triangles (about 6%). The levers in Budgets are ready if Task 7.2 measures more.
6. **Greyscale and silhouette tests use a CPU model**: Forest can ask for a real-browser test instead; that needs a new dev dependency and a cross-platform check (Decision 14).
7. **Environment brightness**: the light lavender environment albedos forced by the Environment_Value_Band are deferred to the next spec, `visual-city-shape`.

## Measured results

### Bundle size (Task 7.2, measured with `npm run build` then `npm run check:bundle`)

**Within the Bundle_Budget. The budget was not raised.**

First measurement (with SMAAPass): entry 55.0 KB + `render3d` 212.8 KB = 267.8 KB, 17.8 KB over. SMAAPass was then replaced by 4-sample hardware MSAA on the composer targets (decision 17).

| Chunk | Gzip (check-bundle, KiB) | Gzip (Vite report, kB) |
|---|---|---|
| entry `index-*.js` | 55.0 KB | 56.09 kB |
| `render3d-*.js` | 174.7 KB | 180.21 kB |
| **Total JS** | **229.7 KB** (budget 250 KB) | 236.30 kB |

Starting size: 198.3 KB. Growth: about 31.4 KB. `npm run check:bundle` exits with code 0.

### Pass-cost model (Gaslamp, Woody + 4 Monsters one form each, all pickups, discs; after the SMAA, disc and pool changes)

| Tier | Draw calls | Margin to 80 | Triangles | Margin to 250,000 |
| --- | --- | --- | --- | --- |
| High | 72 | 8 | 239,981 | 10,019 |
| Medium | 57 | 23 | 206,634 | 43,366 |
| Low | 33 | 47 | 178,699 | 71,301 |

High per pass (calls / triangles): main 31 / 178,481; GTAO normal render 12 / 33,559; GTAO full-screen 4; bloom emitter render 9 / 27,920; UnrealBloom + blend 14; OutputPass 1; vignette 1 / 2.

### Bake (Gaslamp)

Extra bake triangles: 7,387 (cap 8,000). Bake build time: 15.5 ms on this run (38.3 ms on an earlier run); the target is at most 150 ms.

### Final check (Task 7.2, re-run at the end)

- `npm run build` then `npm run check:bundle`: entry 55.0 KB + `render3d` 174.7 KB = **229.7 KB gzip** (budget 250 KB, margin 20.3 KB). Exit code 0. Unchanged from the first corrected measurement.
- Pass-cost model re-run (`pass-cost.test.ts`): High 72 calls / 239,981 triangles; Medium 57 / 206,634; Low 33 / 178,699. These match the table above. Medium per pass: main 32 / 178,697; bloom emitter render 9 / 27,920; UnrealBloom + blend 14; OutputPass 1; vignette 1 / 2. Low: main 32 / 178,697; vignette 1 / 2.
- `git diff --stat -- package.json package-lock.json` prints nothing: dependencies are unchanged, so no Docker `npm ci` check is needed.
- `npm test`: 255 files, 1,779 tests pass.
- Task 7.2 tests: `determinism.prop.test.ts` (Property 12, 100 runs), `no-alloc.test.ts` (100 `updateScene` calls construct no geometry, material, texture, render target, vector, matrix, quaternion, euler or colour, and call no bake function), `no-random.test.ts` (all of `game/render3d`, comments excluded, no exceptions needed), `no-console-error.test.ts` (scripted 41-frame round per tier plus the fallback path), and the `three/examples/jsm` path allow-list in `imports.test.ts`.
- The allow-list has the eight paths named in the task plus `three/examples/jsm/utils/BufferGeometryUtils.js`, which `characters/build-geometry.ts` already imports for `mergeGeometries`.
