# Design Document: render-3d

## Overview

`render-3d` adds a second renderer, Renderer_3D, that draws the real neighbourhood as a tilted 3D night diorama with Three.js. The Simulation, input, scoring and HTML panels do not change. Renderer_2D stays as the fallback for no WebGL, a failed 3D start, a lost WebGL context, and `?renderer=2d`.

Key decisions, each tied to the real code:

1. **Two canvases, one interface.** `canvas#game` already owns a 2D context (`main.ts` calls `getContext("2d")`), and a canvas cannot hold both 2D and WebGL contexts. So `#game` stays the 2D canvas. In 3D mode a separate WebGL canvas is inserted behind it in `.stage`, and `#game` becomes the transparent Overlay_Canvas that carries the HUD. The `Renderer` contract (`draw(ctx, prev, state, alpha)`, `resize(ctx, w, h, dpr)`, `size`, `dpr`) is kept exactly, so `createGameLoop` and `app.ts` call both renderers the same way.
2. **HUD drawn once.** A new `game/render/hud-layer.ts` holds `drawHudLayer(ctx, state, stageName, size, config)`, which calls the existing `drawHud` and `drawOverlay`. Renderer_2D calls it after drawing the maze. Renderer_3D calls it on the overlay `ctx` it receives, after `clearRect`. No HUD logic is duplicated.
3. **Pure builders, thin WebGL edge.** Everything that decides geometry or motion is a pure function in `game/render3d/` that returns plain typed arrays or numbers. Only `scene.ts`, `gl-renderer.ts` and `context-loss.ts` touch Three.js objects that need a real GL context. Three.js geometry classes run under Node, so scene statistics can be tested without WebGL.
4. **Lazy chunk.** Three.js and everything under `game/render3d/` is reached only through one dynamic `import()` in `game/render3d-loader.ts`.
5. **Determinism.** A seeded PRNG (`mulberry32`) and an integer hash derive every height, window, star, bat and flicker value. `Math.random` is never called.

### Frame_Budget (this design sets lower limits than the requirement)

| Limit | Requirement cap | Design budget | Estimated use for Gaslamp |
|---|---|---|---|
| Draw calls per frame | 80 | **40** | about 24 (measured: 24) |
| Triangles per frame | 250,000 | **120,000** | measured: 93,984 (building roofs are merged into greedy rectangles to stay low) |

Measured bundle (task 13.2, gzip via `npm run check:bundle`): entry `index-juGgxI8d.js` 45.4 KB, Three chunk `render3d-HA_Z1mwa.js` 139.7 KB, total 185.2 KB against the 250 KB budget. The fallback plan was not applied.

Estimated draw calls: asphalt 1, sidewalk 1, edge glow 1, building walls 1, building roofs 1, sky dome 1, stars 1, moon 1, lamp posts 1 (instanced), lamp glow sprites 1 (instanced), treats 1, pumpkins 1, Woody 3 (body, dark parts, eyes/nose), Wolfy 3, bats 1 (instanced), vignette 1. A frame test (see Testing) fails if the Gaslamp scene exceeds 40 calls or 120,000 triangles. If the measured triangle count is higher than 120,000, the builder must reduce it (larger merged roof rectangles, fewer wall quads on shared edges) before the budget is raised.

## Architecture

```mermaid
flowchart TD
  main[main.ts] --> app[app.ts]
  app --> sel[render-select.ts<br/>selectRenderer, pure + injected]
  sel -->|2D| r2d[render/renderer.ts<br/>Renderer_2D]
  sel -->|3D, dynamic import| loader[render3d-loader.ts]
  loader -.lazy chunk.-> r3d[render3d/gl-renderer.ts<br/>Renderer_3D]
  r3d --> builders[pure builders:<br/>world, camera, streets, buildings,<br/>lamps, bats, stars, actors, intro]
  r3d --> scene[scene.ts: Three objects]
  r3d --> hud[render/hud-layer.ts]
  r2d --> hud
  r2d --> rm[settings/reduce-motion.ts]
  r3d --> rm
  app --> rm
  r3d -->|webglcontextlost| app
```

### Module layout

Existing code is untouched except the files marked "edit". No file is planned over about 300 lines.

```
game/
  app.ts                      edit: renderer factory may be async; context-loss swap; reduce-motion wiring
  main.ts                     edit: create settings, pass selector deps, preload hint
  index.html                  edit: Reduce_Motion_Checkbox in the panel
  styles.css                  edit: Halloween panel styling, .is-3d overlay rules, focus ring
  render-select.ts            new: pure selection rules + selector with injected loader
  render3d-loader.ts          new: the only dynamic import() of the lazy chunk
  settings/
    reduce-motion.ts          new: shared Reduce_Motion setting
  render/
    renderer.ts               edit: reads Reduce_Motion, calls drawHudLayer, exports FrameRenderer alias
    hud-layer.ts              new: shared HUD + overlay entry point
    interpolate.ts            new: shared Interpolated_Position (moved out of renderer.ts)
    sprites.ts                edit: pumpkin pulse static when Reduce_Motion is on
  render3d/                   the only place that imports "three"
    index.ts                  createRenderer3D(options): Renderer (the lazy chunk entry)
    gl-renderer.ts            WebGLRenderer, frame loop body, resize, dispose (<300 lines)
    scene.ts                  assembles meshes from builder output, update-in-place per frame
    scene-stats.ts            draw-call and triangle counts from the scene graph
    context-loss.ts           listens for webglcontextlost / restored
    world.ts                  Local_Plane <-> Scene_Space
    camera.ts                 pure camera pose and fit
    intro.ts                  pure Intro_Shot progress
    prng.ts                   mulberry32 and hash32
    streets.ts                ribbon geometry builder
    footprints.ts             grid rasterisation and footprint grouping
    buildings.ts              heights, lit windows, merged wall/roof arrays
    window-texture.ts         procedural window atlas (canvas) and shader pattern
    lamps.ts                  lamp positions and flicker function
    bats.ts                   bat positions and bounds
    stars.ts                  star dome points
    actors.ts                 facing, appearance state, model parts for Woody and Wolfy
    pickups.ts                instance visibility masks
    materials.ts              palette to Three materials (shared, created once)
    vignette.ts               full-screen vignette quad
tests/game/render3d/          mirrors the folder, plus render-select, settings, hud-layer tests
scripts/check-bundle.ts       gzip budget check, also run from a test
```

### Renderer interface shared with Renderer_2D

`renderer.ts` already exports `Renderer`. The design adds one alias and changes no signature:

```ts
// game/render/renderer.ts
export type Renderer = {
  draw(ctx: CanvasRenderingContext2D, prev: GameState, state: GameState, alpha: number): void;
  resize(ctx: CanvasRenderingContext2D, cssWidth: number, cssHeight: number, dpr: number): void;
  readonly size: CanvasSize;
  readonly dpr: number;
};
export type FrameRenderer = Renderer;   // contract for both Renderer_2D and Renderer_3D

// game/render3d/index.ts (lazy chunk)
export type Renderer3DOptions = RendererOptions & {
  glCanvas: HTMLCanvasElement;                // created by the loader, inserted behind #game
  reduceMotion: () => boolean;                // shared setting, read every frame
  seed: number;                               // maze.seed
  onContextLost: () => void;                  // app swaps to Renderer_2D
};
export type Renderer3D = Renderer & {
  readonly stats: { drawCalls: number; triangles: number };  // last frame, 13.3
  dispose(): void;                            // releases GL resources, 3.3
};
export function createRenderer3D(options: Renderer3DOptions): Renderer3D;
```

In 3D mode `draw(ctx, ...)` does: render the WebGL frame, `ctx.clearRect`, then `drawHudLayer(ctx, ...)`. `resize(ctx, ...)` sizes the WebGL drawing buffer (dpr capped at 2), refits the camera, and sizes the overlay canvas buffer to `cssWidth * dpr`, as Renderer_2D does.

### Renderer_Selector and lazy chunk (Requirements 1, 2)

```ts
// game/render-select.ts
export type RendererChoice = "3d" | "2d";
export function wantsForced2D(search: string): boolean;            // contains renderer=2d, same parse as isFpsMeterEnabled
export function chooseRenderer(webglAvailable: boolean, search: string): RendererChoice;
export function detectWebgl(createCanvas: () => { getContext(id: string): unknown }): boolean;

export type RendererFactory = (options: RendererOptions, mazeSeed: number) => Renderer | Promise<Renderer>;
export type SelectorDeps = {
  search: string;
  webglAvailable: boolean;
  load3d: () => Promise<typeof import("./render3d/index")>;      // render3d-loader.ts
  make2d: (o: RendererOptions) => Renderer;
  mountGlCanvas: () => HTMLCanvasElement;                         // inserts canvas, returns it
  unmountGlCanvas: () => void;
  reduceMotion: () => boolean;
  onContextLost: () => void;
};
export function createRendererFactory(deps: SelectorDeps): RendererFactory;
```

`chooseRenderer` is pure: `"3d"` iff `webglAvailable && !wantsForced2D(search)`. `createRendererFactory` returns a factory that:

1. Calls `chooseRenderer`. If `"2d"`, returns `make2d(options)` synchronously and never calls `load3d`.
2. If `"3d"`, awaits `load3d()` then `createRenderer3D(...)` inside `try/catch`. A rejected import (2.8) or a throw during creation (1.4) calls `unmountGlCanvas()` and returns `make2d(options)`. No message is shown.

`main.ts` starts `load3d()` once at boot when `chooseRenderer` says `"3d"` (a prefetch, which satisfies 2.2 and makes the first round start instant). The returned promise is cached by the loader, so repeated rounds do not re-import. While it loads, the start panel is not disabled; `app.ts` sets a `starting` flag so a second Enter or Play click during the await does nothing (2.7).

`vite.config.ts` needs no new option: the single dynamic import in `render3d-loader.ts` makes Rollup emit the chunk. `build.chunkSizeWarningLimit` is set to 600 (KB, uncompressed) so Three.js does not raise a build warning (15.7). The sum-of-gzip check is separate (see Bundle check).

```ts
// game/render3d-loader.ts: no top-level import of three or render3d
let cached: Promise<typeof import("./render3d/index")> | null = null;
export function load3d(): Promise<typeof import("./render3d/index")> {
  cached ??= import("./render3d/index");
  return cached;
}
```

If the import rejects, the cache is cleared in a `catch` so a later round may retry (the selector still falls back for the current round).

### app.ts changes

`AppDeps.makeRenderer` keeps its name but its type becomes `RendererFactory`, and `AppDeps` gains optional `reduceMotion`, `mountGlCanvas`, `unmountGlCanvas` hooks only for the browser path (tests inject fakes). Behaviour:

- `startRound()` resolves the stage and builds the maze as today. It then calls the factory. If the result is a Promise it sets `starting = true`, awaits it, and continues in a `finishStart(renderer)` function that holds the existing code (resize, loop creation, `refresh`, `loop.start`). If the app state changed while waiting (dispose, or a different screen), `finishStart` discards the renderer and calls `dispose()` on it when present. A sync renderer runs `finishStart` immediately, so all current `app.test.ts` tests keep passing.
- `round.renderer` becomes mutable. `onDraw` reads `round.renderer`, not a closure constant, so a swap takes effect on the next frame.

### Context-loss swap (Requirement 3)

`context-loss.ts` in the lazy chunk:

```ts
export function watchContext(canvas: HTMLCanvasElement, onLost: () => void, onRestored: () => void): () => void;
// "webglcontextlost": event.preventDefault(); onLost()      (3.5)
// "webglcontextrestored": onRestored()                      (3.8: app ignores it for this round)
// returns an unsubscribe function
```

The app's `onContextLost` handler (`swapTo2D`):

1. If the round is gone or already on 2D, return.
2. `old = round.renderer`; `fallback = make2d(options)`; `fallback.resize(ctx2d, ...)` with the current `measure()`.
3. `round.renderer = fallback`; the game loop is not touched, so tick, score, lives, timers and Screen are unchanged (3.2). The loop's next `requestAnimationFrame` calls `onDraw`, which draws with the fallback, so the first 2D frame is at most one animation frame later (3.6).
4. `old.dispose()` (geometries, materials, textures, render targets, `WebGLRenderer.dispose()` and `forceContextLoss` is not called because the context is already lost) (3.3). Then `unmountGlCanvas()` and remove the `.is-3d` class on `.stage`, so `#game` is opaque again and holds the only HUD (3.4, 11.11).
5. No message, dialog or `fail()` is called (3.4).

`webglcontextrestored` is recorded and ignored for the rest of the round (3.8). The next `startRound()` runs the factory again, so Requirement 1 applies again (3.7).

Interpretation note: Requirement 11.11 says "remove the Overlay_Canvas". Because `#game` is the page's only 2D canvas and Renderer_2D draws on it, the design ends its overlay role (class removed, canvas made opaque and fully redrawn by Renderer_2D) rather than deleting the element. The WebGL canvas is the element that is removed. The HUD is drawn once per frame on one canvas in both modes, so no duplicate HUD text exists.

### Stacking and the Attribution_Label

```html
<div class="stage">            <!-- gets class "is-3d" while Renderer_3D is active -->
  <canvas id="gl3d" aria-hidden="true"></canvas>   <!-- inserted by mountGlCanvas, z-index 0 -->
  <canvas id="game" ...></canvas>                   <!-- overlay in 3D mode, z-index 1 -->
  <div class="panel" ...>                           <!-- z-index 2 -->
  <p id="attribution" ...>                          <!-- z-index 2 -->
```

`.stage.is-3d #game { background: transparent; }`. The existing HTML `#attribution` paragraph already shows the label on every Screen and sits above both canvases (11.5). The GL canvas carries `aria-hidden="true"`; `#game` keeps its `role="img"` label and focus behaviour.

## Components and Interfaces

### Shared Reduce_Motion setting (`game/settings/reduce-motion.ts`)

```ts
export const REDUCE_MOTION_KEY = "woody.reduceMotion";
export type ReduceMotion = {
  get(): boolean;
  set(value: boolean): void;                 // updates memory, then tries to persist
  subscribe(listener: (value: boolean) => void): () => void;
};
export function createReduceMotion(deps: {
  getStorage: () => KeyValueStorage;         // same type as high-score-store
  prefersReduced: () => boolean;             // matchMedia("(prefers-reduced-motion: reduce)").matches
}): ReduceMotion;
```

- Initial value: the saved `"true"`/`"false"` string if present and valid, otherwise `prefersReduced()` (12.2, 12.3). Invalid saved text is treated as absent.
- `set` writes to storage inside `try/catch`. A throw keeps the in-memory value and raises nothing (12.6).
- `get()` is read at the top of every frame by both renderers (12.5, 12.11). The checkbox change handler calls `set`, so the next frame sees the new value.
- The checkbox lives in `index.html` inside the panel (`<label><input type="checkbox" id="reduce-motion"> Reduce motion</label>`). `shell.ts` is not changed: `app.ts` wires the checkbox directly through the existing `DocumentLike.getElementById` and `ElementLike.addEventListener`, adding a `checked?: boolean` field to `ElementLike`. It is a native input, so keyboard operation and focus come for free (12.1).
- Renderer_2D gets a `reduceMotion: () => boolean` option (default `() => false`). `drawPickups` passes `pulse = 0` when it is on (12.10). The simulation never reads the setting (12.9, 14.4).

### Shared Interpolated_Position (`game/render/interpolate.ts`)

The `mover` logic in `renderer.ts` moves to a pure function used by both renderers:

```ts
export function interpolatedXY(
  index: MazeIndex, prev: GameState, state: GameState, which: "woody" | "wolfy", alpha: number,
): { x: number; y: number };   // Local_Plane metres
```

It returns the current position when `prev.resetEpoch !== state.resetEpoch` (4.10), otherwise lerps with `alpha` clamped to 0..1. Renderer_2D then applies `toScreen`; Renderer_3D applies `toScene`. Both call the same function, so positions in Local_Plane are identical (4.9).

### World mapping (`world.ts`)

```ts
export type Vec3 = { x: number; y: number; z: number };
export function toScene(x: number, y: number, up = 0): Vec3;     // { x, y: up, z: -y }
export function toLocal(p: Vec3): { x: number; y: number };      // { x: p.x, y: -p.z }
```

Both are exact negations and copies, so the round trip is exact (tolerance 1e-9 holds trivially).

### Camera (`camera.ts`)

```ts
export const TILT_DEG = 50;
export const FOV_DEG = 40;
export type CameraPose = { position: Vec3; target: Vec3; tiltDeg: number; fovDeg: number };

export function fitCamera(extent: Extent, canvas: CanvasSize, margins: { side: number; top: number; bottom: number },
  tiltDeg: number): CameraPose;
export function projectToCanvas(pose: CameraPose, canvas: CanvasSize, p: Vec3): { x: number; y: number } | null;
export function idleDrift(pose: CameraPose, tick: number, reduceMotion: boolean): CameraPose;
```

- `fitCamera` reuses `RENDER_MARGIN` ({ side 24, top 84, bottom 32 }), which already leaves room for the HUD top band and exceeds the 16 px minimum (4.4). The extent is the maze extent plus half Street_Width plus Sidewalk_Width on every side (the ribbons), computed by the same `mazeExtent` function as Renderer_2D (moved to `render/extent.ts` and exported).
- The pose is found analytically: the camera looks at the extent centre from direction `tiltDeg` off vertical. The distance is the smallest value for which the projected corners of the extent's bounding box (at ground level and at the tallest building height, 30 m) lie inside the margin rectangle. It uses a small fixed number of bisection steps (deterministic, no allocation after build), so the same inputs always give the same pose.
- `projectToCanvas` is the pure perspective projection used by the fit test and the character-size test (4.4, 9.10).
- `idleDrift` returns the same pose when `reduceMotion` is true; otherwise it adds a small sinusoidal yaw of at most 3° and 1% distance that is a function of `tick` only, and the drift amplitude is small enough that the fit margin of 16 px still holds because `fitCamera` fits for the worst drift (it fits at `distance * 1.01`). Drift is applied only on the start screen. In this app the start screen has no running loop, so the renderer's own idle `requestAnimationFrame` is not used. Instead `app.ts` draws one start frame per resize and Renderer_3D uses `tick = 0`, so the drift is applied when a loop is present. If Forest wants a live drift behind the start panel, it needs a small idle draw loop; that is listed as an open question.
- During `countdown`, `playing`, `paused`, `stageCleared` and `gameOver` the tilt is fixed at 50° (4.7) except during the Intro_Shot.

### Intro_Shot (`intro.ts`)

```ts
export const INTRO_SECONDS = 1.5;
export function introProgress(tick: number, tickRate: number, reduceMotion: boolean): number;  // 0..1
export function easeOutCubic(t: number): number;
export function introTiltDeg(progress: number): number;       // 0 -> TILT_DEG
export function introRise(progress: number, jitter01: number): number; // building height scale 0..1
```

- Progress is `clamp(tick / (INTRO_SECONDS * tickRate), 0, 1)` when Reduce_Motion is off, and `1` when it is on (10.4, 10.6). It uses only the Game_State tick, never a clock.
- The intro runs only on the first countdown of a round (`resetEpoch === 0`). After a catch, `resetEpoch` increments and `tick` is already past 1.5 s, so progress is 1 and no intro replays. This also holds for `playAgain`, because `createRound` resets `tick` to 0 with `resetEpoch` 0, so the intro replays on a new game, as intended.
- The countdown lasts `countdownStep * countdownSteps` seconds from `config`. If that is shorter than 1.5 s the intro is clipped by the screen change, but progress still follows the tick, not the Screen, so it completes while playing. The design does not alter countdown length (10.7).
- `introTiltDeg` goes from 0° (top-down) to 50°. Because `fitCamera` is solved at the final tilt and the earlier, steeper views show a smaller footprint, the maze stays visible; the fit test samples progress 0..1 and checks that once the tilt is within 10° of final (progress above a computed threshold), all corners are inside the canvas (10.5).
- Buildings rise using a per-building scale uniform from `introRise(progress, ...)`. Walls are one merged mesh, so the scale is a shader uniform `uRise` (height multiplier applied to vertex `y` in the vertex shader) and costs no extra draw calls and no per-frame allocation.

### Streets (`streets.ts`)

```ts
export type RibbonGeometry = { positions: Float32Array; indices: Uint32Array };
export type StreetGeometry = { asphalt: RibbonGeometry; sidewalk: RibbonGeometry; glow: RibbonGeometry };
export function buildStreets(corridors: readonly { polyline: readonly (readonly [number, number])[] }[]): StreetGeometry;
export const STREET_WIDTH = 9;
export const SIDEWALK_WIDTH = 2;
```

For each polyline of two or more points the builder emits a triangle strip. At every point the left and right vertices are offset by `halfWidth` along the mitred normal (mitre length clamped to 2× half width to avoid spikes at sharp corners). The centreline is the midpoint of each left/right pair, so it equals the polyline point exactly (5.4). A polyline with fewer than two points adds nothing (5.5). Zero-length segments are skipped. The sidewalk strip is 13 m wide (9 + 2 × 2) laid 0.02 m below the asphalt; the glow strip is a thin strip (0.8 m) along each asphalt edge, using an emissive material. All three are merged into one geometry each, giving 3 draw calls. The output depends only on the input arrays (5.6).

Asphalt colour `#2b2438` and building wall colour `#5a4a78` keep a luminance ratio of at least 3:1 checked with `contrastRatio` from `render/palette.ts`; the values are tuned in the test, not guessed (5.7). If the test fails with these values the colours are changed, not the test.

### Footprints and buildings (`footprints.ts`, `buildings.ts`)

```ts
export const CELL = 4;
export type Grid = { minX: number; minY: number; cols: number; rows: number };
export type Footprint = { id: number; cells: readonly number[] };   // cell index = row * cols + col

export function buildGrid(extent: Extent): Grid;                   // cell size 4 m, covers the bbox
export function streetMask(grid: Grid, corridors: ...): Uint8Array; // 1 = Street_Cell
export function groupFootprints(grid: Grid, mask: Uint8Array): Footprint[];

export type BuildingSpec = { id: number; cells: readonly number[]; height: number; litWindows: Uint8Array };
export function buildBuildings(maze: Maze): BuildingSpec[];
export function mergeBuildingGeometry(grid: Grid, specs: readonly BuildingSpec[]): { walls: WallBuffers; roofs: RoofBuffers };
```

- **Rasterisation (6.1, 6.2).** `buildGrid` uses `CELL = 4`. A cell is a Street_Cell when its centre is within `STREET_WIDTH / 2 + SIDEWALK_WIDTH = 6.5 m` of any corridor segment (point-to-segment distance). To avoid scanning every segment for every cell, segments are binned into a coarse bucket grid first. Cost is proportional to the number of cells near streets.
- **Grouping (6.3).** Non-street cells are grouped by 4-neighbour flood fill. Footprint ids are assigned in row-major order of each footprint's first cell, so they are stable. A very large footprint (for example the outer ring beyond the last street) would become one huge box. To keep the diorama readable, `groupFootprints` splits each connected group into blocks of at most 8×8 cells by cutting along a fixed super-grid (cells are keyed by `(floor(col / 8), floor(row / 8))` inside their group). Each piece is a Building_Footprint. The cells of every footprint still lie in the bbox and off the street mask (6.4, 6.5).
- **Cells outside the walkable area.** The grid is padded by one cell inside the bbox only. All cells lie inside the bbox (6.4). Buildings are not drawn in cells farther than 48 m from any street (they would be hidden dark mass and cost triangles); those cells are dropped from footprints.
- **Heights (6.6).** `height = 8 + floor(hash32(seed, id) % 23)`, an integer from 8 to 30 inclusive.
- **Windows (6.7).** Each wall quad (one per exposed cell edge, 4 m wide) gets a `lit` bit from `mulberry32(hash32(seed ^ 0x57494e44, id))`. The lit share per building is `0.15 + 0.30 * u`, with `u` in [0, 1) from the same stream, so it lies in [0.15, 0.45). Windows are drawn per wall quad by a shader pattern: the fragment shader tiles windows by world position (2 m wide, 3 m tall bays). A per-quad `aLit` attribute (0 or 1) is not enough for a share, so each quad stores a small integer `aBayMask` (up to 8 bay bits per 4 m quad × floors encoded in a second attribute row). The implementation chooses the simplest encoding that passes the share test: one `aSeed` float per quad, and the shader computes `lit = hash(aSeed, bayX, floor) < aLitShare`. The pure builder exposes `litWindowSet(spec, floors)` that evaluates the same hash in TypeScript, so the property test and the shader agree on the same function (the GLSL hash is a port of `hash32` limited to 24-bit float-safe maths, documented in `window-texture.ts`, and a test compares the TS version against known values).
- **Merging (6.10).** All wall quads of all buildings are written to one `walls` buffer and all roof rectangles (greedy row-run merge of each footprint) to one `roofs` buffer. Two draw calls, independent of building count.
- **Empty maze (6.12).** No corridors gives an empty grid mask path: `buildBuildings` returns `[]`.
- **No network (6.11).** Inputs are `Maze` and `maze.seed` only.

### Lamps, stars, bats (`lamps.ts`, `stars.ts`, `bats.ts`)

```ts
export function lampPositions(maze: Maze): Vec3[];                      // one per junction (7.6)
export function lampIntensity(tick: number, index: number, seed: number, reduceMotion: boolean): number; // 7.9, 7.11
export function starPoints(seed: number, count: number): Float32Array;   // upper hemisphere radius 400 m
export type Bat = { x: number; y: number; z: number; yaw: number; wingspan: number };
export function batAt(seed: number, i: number, tick: number, extent: Extent): Bat;
export function batCount(reduceMotion: boolean): number;                  // 6 or 0
export function batAvoidsActors(...): boolean;                            // used by tests and by placement
```

- `lampIntensity` returns `0.85` when Reduce_Motion is on; otherwise `0.85 + 0.15 * noise(tick / 6, index, seed)` where `noise` is smooth value noise built from `hash32`. It is a pure function of its arguments (7.9, 14.3).
- Bats fly on closed Lissajous-style paths around the maze centre at `y = 45 m` (building tops are at most 30 m, so bats stay above them, 7.12). Wingspan is 2.4 m (7.13). A bat is skipped for a frame (scale 0) when its projected screen position is within `2 × actorRadius` of Woody or Wolfy, so it never covers a character. The camera is fixed, so this uses `projectToCanvas` with the already computed actor positions.
- Lamps are one instanced post mesh plus one instanced glow sprite mesh (billboard quads with additive blending). The glow intensity is written into an `InstancedBufferAttribute` that is updated in place each frame (no allocation).

### Actors (`actors.ts`)

```ts
export type WolfyForm = "active" | "frightened" | "frightenedFlash" | "den";
export function wolfyForm(state: GameState, config: GameConfig, reduceMotion: boolean): WolfyForm;
export function nextFacing(prev: number, heading: { x: number; y: number }): number;   // yaw radians, keeps prev for zero vector (9.5)
export function wobble(tick: number, reduceMotion: boolean): number;                    // 0 when reduced (9.8)
export function flashOn(remainingTicks: number, tickRate: number, tick: number, reduceMotion: boolean): boolean;
export function actorScreenHeightPx(pose: CameraPose, canvas: CanvasSize, at: Vec3, modelHeight: number): number;
```

- Woody is built from a box-capsule body, a sphere head, two hinged flat floppy ear boxes, a snout, a tail box that wags with `sin(tick / 4)` (static when Reduce_Motion is on) and merged into 3 meshes by material. Wolfy has a dark hunched body, a forward-leaning head, two cone ears and two lime emissive eye spheres. Frightened Wolfy swaps to a pale translucent material and a squashed, wide silhouette with drooping ears (a shape cue as well as colour), with a wobble that scales x/z by `1 ± 0.08 sin(tick / 3)` (static when Reduce_Motion is on). Den form is the sleeping curled form (lowered, flat). All parts are Three primitives built in code (9.1 to 9.3). Names and shapes are folklore, with no studio design imitation (9.11).
- `wolfyForm` uses `state.timers.denWait > 0` first, then `state.timers.frightened > 0`, and within `FLASH_SECONDS` (from `render/sprites.ts`) returns `"frightenedFlash"`. With Reduce_Motion on, the flash form uses a steady colour change instead of blinking (`flashOn` always returns `false` and the flash form maps to a fixed, brighter pale tint) (9.9).
- Each actor is 3 meshes with a shared group transform. Updating a frame sets position, yaw, scale and a material switch by writing to existing objects, with no allocations (13.4). Material swaps pick from preallocated materials.
- Actor height: model heights are chosen so `actorScreenHeightPx` is at least 16 px at the three required canvas sizes. Models are 6 m tall (Woody 5 m) with a ground-plane scale boost so the character is clearly larger than the 9 m street width would suggest at 1080p. The fit test checks this number at 1920x1080, 1080x1729 and 1280x720 for the Gaslamp extent. The geometry is exaggerated in scale like the 2D sprites, whose radius is at least 8 px.

### Pickups (`pickups.ts`)

```ts
export function visibleTreatIndices(eaten: readonly boolean[]): Int32Array;
export function applyVisibility(count: { value: number }, ids: Int32Array): void;
```

Treats are one `InstancedMesh` of a small bone (a bar plus two knob spheres merged, about 60 triangles); power-ups one `InstancedMesh` of a low-poly pumpkin (an 8×6 sphere scaled flat with a stem, about 120 triangles, emissive orange). Matrices for every treat and power-up are written once when the scene is built. Each frame the renderer compacts the visible instances: it swaps nothing but sets `instanceMatrix` order once and uses `mesh.count` equal to the number of uneaten items, by keeping a permutation array that is rebuilt only when `treatsLeft` or `powerUpsTaken` changes (a cheap integer comparison per frame). Eaten items vanish on the next frame (8.4, 8.5), and a new round restores every item because the permutation is rebuilt from the new state (8.6). Power-ups pulse their scale by `1 + 0.12 * (sin(tick / 15) + 1) / 2` when Reduce_Motion is off, and stay at `1` when on (8.7).

### HUD layer (`render/hud-layer.ts`)

```ts
export function drawHudLayer(ctx: CanvasRenderingContext2D, state: GameState, stageName: string,
  size: CanvasSize, config: GameConfig, overlayStrip = false): void;   // [strip], drawHud(...), drawOverlay(...)
```

Renderer_2D replaces its two calls with this one function. In 3D mode `draw` calls `ctx.clearRect(0, 0, w, h)` then `drawHudLayer`. The stored `setTransform(dpr, ...)` is set the same way as in Renderer_2D. The HUD text colour `palette.text` (`#f5eefc`) on the HUD's dark backdrop already meets 4.5:1 (checked by the existing palette test). The HUD sits on the top band over the sky and fog; to keep contrast independent of what is behind it, `drawHud` is given a semi-opaque dark strip behind the top band in the shared layer (`rgba(26, 11, 46, 0.72)`, 56 px tall), drawn only when `overlayStrip` is true. Renderer_3D passes true; Renderer_2D passes false, so its output stays exactly as before (1.6) (7.14, 11.7).

### Panels and styling (`styles.css`, `index.html`)

CSS-only changes: a display font stack `"Arial Black", "Impact", system-ui, sans-serif` for `h1` and big numbers (no `@font-face`, no font file, no font request, 11.9, 11.10); an orange glow on the title (`text-shadow: 0 0 12px #ff8a1f`); pumpkin-orange buttons (`#ff8a1f` background with `#1a0b2e` text, which is above 4.5:1); bone-white text; `:focus-visible` outline in `--focus` for every control (11.8). The colour pairs are added to the palette contrast test so a regression fails. `prefers-reduced-motion` CSS transitions on panels are disabled by the same shared setting through a `reduce-motion` class on `<html>` toggled by `app.ts`.

### FPS_Meter (13.6 to 13.8)

A meter already exists: `createFrameMeter`, `isFpsMeterEnabled` and `onFrameStats` in `game/loop/game-loop.ts`, and `main.ts` shows it in `document.title` when `?fps=1`. It reports average and worst, not the 95th percentile. The design extends `FrameStats` with `p95Ms` (sorted copy of the last `METER_WINDOW` frame times, computed only every 30 frames so the sort cost is negligible) and updates the `main.ts` title text. The meter code path is entered only when `meterOn` is true, which already holds for 13.8. Because it only runs with `?fps=1`, the sort allocation is acceptable there.

### Scene statistics and budget enforcement (`scene-stats.ts`)

```ts
export type SceneStats = { drawCalls: number; triangles: number };
export function countScene(scene: THREE.Object3D): SceneStats;
```

It walks visible `Mesh`/`InstancedMesh`/`Points` objects: draw calls is the number of visible renderable objects (one per material group), triangles is `index.count / 3` (or `position.count / 3`) times `instanceCount` for instanced meshes. At runtime the renderer also records `renderer.info.render.calls` and `.triangles` into `stats`. `buildScene(maze, seed)` (in `scene.ts`) needs no WebGL context, since it only creates geometries, materials and meshes, so a Vitest test builds the Gaslamp scene and asserts the 40 and 120,000 limits (13.3, 13.5). Materials that need GL (ShaderMaterial) are only constructed, not compiled, in tests. Window textures are procedural shader code, so no canvas is required in Node (`window-texture.ts` only exports GLSL strings and the TS hash).

### Atmosphere assembly (`scene.ts`, `materials.ts`, `vignette.ts`)

- Background: `scene.background = Color("#120826")` plus a gradient sky dome (one inverse sphere with a vertex-colour gradient, indigo at the horizon rising to deeper violet).
- Moon: a pale sphere at a fixed direction with an additive halo sprite (merged into the sky pass, 1 call). A `DirectionalLight` colour `#9fb4ff`, intensity 0.9, from the moon direction; a `HemisphereLight` (`#3a2a66` / `#120826`, intensity 0.5). Two real lights in total (limit 4, 7.8).
- Fog: `THREE.Fog("#2a1347", near, far)` with `near` and `far` set from the camera distance so that the farthest maze corner is at 55% fog (the maze and actors stay readable, 7.4). Actor and pickup materials set `fog: false` so they never fade.
- Vignette: a full-screen quad drawn last with a radial alpha shader, darkening only beyond 70% of the half-diagonal (7.5).
- Shadows are off. Antialiasing is on. `renderer.setPixelRatio(Math.min(dpr, 2))` (4.6). `renderer.info.autoReset` is left on and read after each render.

## Data Models

```ts
type Extent = { minX: number; minY: number; maxX: number; maxY: number };  // render/layout.ts (existing)
type SceneData = {                    // output of buildSceneData(maze), pure, no Three
  streets: StreetGeometry;
  buildings: { specs: BuildingSpec[]; walls: WallBuffers; roofs: RoofBuffers };
  lamps: Vec3[];
  stars: Float32Array;
  treats: Vec3[];
  powerUps: Vec3[];
  extent: Extent;                     // including ribbon half-width and sidewalk
};
export function buildSceneData(maze: Maze): SceneData;   // render3d/scene-data.ts
```

`buildSceneData` is the single deterministic entry point that tests call twice and compare field by field (14.6). `scene.ts` turns `SceneData` into Three objects. `Maze` fields used: `corridors[].polyline`, `junctions[].x/y`, `treats`, `powerUps`, `seed`. Treat and power-up positions come from `positionToXY` in `planner/maze-index`, like Renderer_2D.

`prng.ts`:

```ts
export function mulberry32(seed: number): () => number;     // returns [0, 1)
export function hash32(a: number, b: number): number;        // unsigned 32-bit integer mixing
```

`tests/source-scan.test.ts` is extended to fail on `Math.random` under `game/render3d/` (14.3).

### Build and dependencies

- Add `three` at exactly `0.187.0` (the current npm release when this design was written) and `@types/three` at the exact version that matches it. If no matching types version exists at implementation time, the nearest published exact version is used and recorded in the task notes. Both go in `devDependencies` like the existing build-time packages, with no `^` or `~` (2.9). `@types/three` is type-only and is not a runtime 3D dependency. This is flagged for Forest as a reading of "no other 3D dependency" (open question 2).
- After `npm install --save-exact three@0.187.0 @types/three@...`, a clean `npm ci` followed by `npm test` must pass in the Docker image before the change is committed, and the lock file must still list the Linux optional packages (tech.md platform rule).
- `scripts/check-bundle.ts` (run with `tsx`, exposed as `npm run check:bundle`) reads `dist/assets/*.js`, gzips each with `node:zlib` and fails when the sum exceeds 250 KB (250 × 1024 bytes), and fails when the entry chunk file contains the string `WebGLRenderer`. A Vitest test runs the same pure function `checkBundle(files)` against fixture byte arrays; the real `dist` check runs in `npm run verify`. Three.js tree-shakes well with named imports, but a full 0.187 `WebGLRenderer` build is large, so the first build must be measured. If the sum exceeds 250 KB the fallback plan is: import only the used Three classes by name, drop unused material types, and write the window and vignette shaders as plain `ShaderMaterial` code. If that is still not enough, this becomes an escalation to Forest, not a silent budget change (open question 3).
- `tests/game/render3d/imports.test.ts` scans all `.ts` files under `game/` and fails when `from "three"` appears outside `game/render3d/`, and checks that `game/render-select.ts` and `game/app.ts` contain no static import of `render3d/` (only the loader holds the dynamic import) (2.4, 2.5).

## Error Handling

| Situation | Behaviour |
|---|---|
| WebGL unavailable (`getContext` returns null or throws) | `detectWebgl` returns false; Renderer_2D; no message |
| `?renderer=2d` | Renderer_2D; chunk never requested |
| Dynamic import rejects (offline, blocked) | selector falls back to Renderer_2D; loader cache cleared; no message |
| `createRenderer3D` throws (shader compile failure, no extension) | GL canvas unmounted, partial resources disposed, Renderer_2D |
| `webglcontextlost` mid-round | `preventDefault`, swap to Renderer_2D on the same state, dispose 3D |
| `webglcontextrestored` after the swap | ignored until the round ends |
| localStorage throws on read or write of Reduce_Motion | in-memory value, no error |
| Empty maze / one-point polyline / zero-length segment | builders return empty geometry; the scene draws an empty city |
| Degenerate extent (width or height 0) | `fitCamera` returns a finite pose (distance clamped to a minimum of 50 m), never NaN |
| Canvas smaller than its margins | `fitCamera` clamps margins so the available area is at least 1 px |

Errors are never shown to the player for renderer problems. Failures that fall back are logged once with `console.debug` at most, never `console.error` or `console.warn`, so a normal fallback round still has no console errors (quality bar).

## Testing Strategy

Dual approach as in the other specs. Vitest with fast-check, a minimum of 100 runs per property. Each property test carries the tag `Feature: render-3d, Property N: <text>`. `npm test` must stay fast, so builder properties use small generated mazes (up to about 12 corridors) and the Gaslamp preset is used for single-run budget tests only.

Generators (`tests/game/render3d/support/arbitraries.ts`): `corridorsArb` (polylines of 0 to 8 points with coordinates in ±400 m and occasional duplicate points), `extentArb`, `canvasSizeArb` (320 to 3840 wide, 240 to 2160 high), `seedArb` (0 to 2³²−1), `gameStateArb` (reusing the existing sim arbitraries under `tests/game/support`).

Property tests (`*.prop.test.ts`):

| # | Property | Validates |
|---|---|---|
| 1 | Renderer choice | 1.1, 1.2, 1.3 |
| 2 | World mapping round trip | 4.1, 4.2 |
| 3 | Camera fits the maze | 4.3, 4.4, 4.5 |
| 4 | Camera pose is constant outside the idle drift | 4.7, 4.8, 12.7 |
| 5 | Pixel ratio cap | 4.6 |
| 6 | Shared interpolated position | 4.9, 4.10 |
| 7 | Ribbon centreline follows polyline | 5.1, 5.4, 5.5, 5.6 |
| 8 | Footprint rules | 6.1 to 6.5, 6.12 |
| 9 | Building height and windows deterministic and in range | 6.6, 6.7, 6.8, 14.3, 14.6 |
| 10 | Lamp and bat motion | 7.9 to 7.13 |
| 11 | Pickup visibility | 8.1 to 8.6 |
| 12 | Facing | 9.4, 9.5 |
| 13 | Wolfy form selection | 9.6 to 9.9 |
| 14 | Character screen height | 9.10 |
| 15 | Intro progress | 10.1 to 10.6 |
| 16 | Reduce_Motion setting round trip and default | 12.2 to 12.6 |
| 17 | Renderers never write the state | 14.1, 14.2 |
| 18 | Scene data determinism | 14.3, 14.6 |

Example tests (`*.test.ts`):

- `render-select.test.ts`: happy-dom with a stubbed `getContext` for WebGL available, unavailable (returns null and throws), and `?renderer=2d`. A factory test confirms `load3d` is not called for the 2D cases (2.3) and that a rejecting `load3d` and a throwing `createRenderer3D` both return a 2D renderer with no thrown error and no `fail` message (1.4, 2.8).
- `context-loss.test.ts`: fake renderer pair and a real `app.ts` with a fake scheduler. Fire `webglcontextlost` with a spy `preventDefault`. Assert `preventDefault` called, the loop is still running, tick, score, lives, timers and Screen are equal before and after, the next frame is drawn with the 2D fake, `dispose` was called once, the GL canvas is unmounted, the `.is-3d` class is removed, the error area text is empty, and a following `webglcontextrestored` changes nothing. A second `startRound` runs the selection again (3.1 to 3.8).
- `reduce-motion.test.ts`: default from the media query, saved value wins, invalid saved text ignored, storage that throws keeps the in-memory value (also covered by Property 16).
- `scene-budget.test.ts`: builds the Gaslamp scene with `buildScene` and asserts `drawCalls <= 40` and `triangles <= 120000`; also asserts the Requirement 13 caps of 80 and 250,000 so the intent is explicit (13.1, 13.2, 13.5). Also asserts at most 4 lights (7.8), instanced meshes for treats and power-ups (8.3), and one wall mesh and one roof mesh regardless of building count, by building two mazes with different building counts and comparing draw calls (6.10).
- `hud-layer.test.ts`: a recording 2D context shows the same call sequence from Renderer_2D and from Renderer_3D's overlay for the same state (apart from the one top-band strip fill that only the overlay draws), and exactly one set of HUD `fillText` calls per frame (11.1 to 11.3, 11.11).
- `palette-contrast.test.ts` additions: asphalt versus wall at least 3:1 (5.7), panel title, button text, bone-white text and the top-band HUD backdrop at least 4.5:1 (7.14, 11.7).
- `styles.test.ts`: the CSS has no `@font-face` and no `url(` font reference, and `index.html` has no external font links (11.9, 11.10).
- `imports.test.ts` and `bundle.test.ts` as described under Build and dependencies (2.4 to 2.6, 15.6).
- Existing tests: all stay green; no simulation file changes (14.4, 14.5). `browser-graph.test.ts` is re-run, since `render3d/` and `render-select.ts` import no Node-only module.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Renderer choice

For any boolean `webglAvailable` and any query string `search`, `chooseRenderer(webglAvailable, search)` returns `"3d"` if and only if `webglAvailable` is true and `search` does not contain the pair `renderer=2d`; otherwise it returns `"2d"`.

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 2: World mapping round trip

For any Local_Plane point (x, y), `toLocal(toScene(x, y, h))` equals (x, y) within 1e-9 m for any height `h`, and `toScene(x, y).z` equals `-y` and `.x` equals `x`.

**Validates: Requirements 4.1, 4.2**

### Property 3: Camera fits the maze

For any maze extent (including degenerate ones) and any canvas size at least 320×240, the camera pose from `fitCamera` has a tilt within 1° of 50°, and every projected corner of the extent (expanded by half Street_Width plus Sidewalk_Width, at ground level and at 30 m height) lies inside the canvas with at least 16 CSS pixels of margin on each side and below the HUD top band. Refitting for a new canvas size gives the same guarantee for the new size.

**Validates: Requirements 4.3, 4.4, 4.5**

### Property 4: Camera pose is constant outside the idle drift

For any pose, tick and Screen value, the camera orientation used on the `countdown` (after the intro), `playing`, `paused`, `stageCleared` and `gameOver` screens does not depend on the tick, and when Reduce_Motion is on `idleDrift(pose, tick, true)` equals `pose` for every tick. When Reduce_Motion is off, the drifted pose at any tick still projects the full extent inside the canvas.

**Validates: Requirements 4.7, 4.8, 12.7**

### Property 5: Pixel ratio cap

For any device pixel ratio `d` greater than 0, the drawing-buffer ratio chosen by Renderer_3D equals `min(d, 2)`.

**Validates: Requirements 4.6**

### Property 6: Shared interpolated position

For any maze, any pair of Game_States and any alpha in [0, 1], `interpolatedXY` returns the current position when `resetEpoch` differs, and otherwise a point on the segment between the previous and current positions at fraction alpha. The 3D actor position `toLocal(actorScenePosition)` equals `interpolatedXY` for the same inputs, and equals the position Renderer_2D would map to screen.

**Validates: Requirements 4.9, 4.10**

### Property 7: Street ribbons follow corridor polylines

For any list of Corridor_Polylines, `buildStreets` produces for every polyline of two or more distinct points a left/right vertex pair per point whose midpoint lies within 1e-6 m of that point, produces no geometry and no error for polylines with fewer than two points, and returns identical buffers when called twice on the same input.

**Validates: Requirements 5.1, 5.4, 5.5, 5.6**

### Property 8: Footprint rules

For any set of corridors, every Building_Footprint cell lies inside the grid and the bounding box, no footprint cell is a Street_Cell (the cell centre is farther than 6.5 m from every corridor segment), no two footprints share a cell, and the grid cell size is 4 m within 0.5 m. A maze with no corridors gives zero buildings and no error.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.12**

### Property 9: Heights and windows are deterministic and in range

For any corridors and seed, `buildBuildings` called twice gives identical footprints, heights and lit-window sets. Every height is an integer from 8 to 30 inclusive, and every building's lit share of windows is at least 0.15 and below 0.45.

**Validates: Requirements 6.6, 6.7, 6.8**

### Property 10: Lamp and bat motion

For any seed, lamp index and tick, `lampIntensity` is a pure function (equal inputs give equal outputs), equals a constant for every tick when Reduce_Motion is on, and stays within [0.7, 1.0]. For any seed and tick, `batCount` is 0 when Reduce_Motion is on and at most 6 otherwise, every bat's height is above 30 m, every bat's wingspan is at most 3 m, and a bat is hidden whenever its projected position is within two actor radii of Woody or Wolfy.

**Validates: Requirements 7.9, 7.10, 7.11, 7.12, 7.13**

### Property 11: Pickup visibility

For any `treatsEaten` and `powerUpsTaken` arrays, the visible treat instance count equals the number of `false` entries, the visible indices are exactly those entries, and likewise for power-ups. A fresh round state (all false) shows every item.

**Validates: Requirements 8.1, 8.2, 8.4, 8.5, 8.6**

### Property 12: Facing

For any previous yaw and any heading, `nextFacing` returns the previous yaw unchanged when the heading is the zero vector, and otherwise a yaw whose direction vector matches the heading within 1e-9.

**Validates: Requirements 9.4, 9.5**

### Property 13: Wolfy form selection

For any Game_State, config and Reduce_Motion value, `wolfyForm` returns `"den"` when `denWait > 0`, else a frightened form when `frightened > 0`, else `"active"`; the frightened and den forms always differ in model silhouette from `"active"`; with Reduce_Motion on, `wobble` is 0 and `flashOn` is false for every tick, and the final-two-second form is still distinguishable from the plain frightened form.

**Validates: Requirements 9.6, 9.7, 9.8, 9.9**

### Property 14: Character screen height

For any canvas size among 1920×1080, 1080×1729 and 1280×720, and for any actor ground position inside the Gaslamp maze extent, `actorScreenHeightPx` is at least 16 CSS pixels for Woody and for Wolfy.

**Validates: Requirements 9.10**

### Property 15: Intro progress

For any tick, tick rate and Reduce_Motion value, `introProgress` is in [0, 1], is 1 when Reduce_Motion is on, is non-decreasing in tick, reaches 1 at tick `1.5 × tickRate` (within 0.3 s), and equal inputs give equal outputs. At progress 1 the tilt is 50° and the building rise factor is 1 for every building; at progress 0 the tilt is 0° and the rise factor is 0. Once the tilt is within 10° of 50° the whole extent projects inside the canvas.

**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6**

### Property 16: Reduce_Motion setting round trip

For any prefers-reduced-motion value and any saved storage content, a freshly created setting reads the saved boolean when it is valid and the media query result otherwise. For any boolean `v`, `set(v)` then creating a new setting over the same storage reads `v`. With a storage whose reads or writes throw, `get` after `set(v)` returns `v` and nothing is raised.

**Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6**

### Property 17: Renderers never write state

For any reachable Game_State pair and alpha, drawing with Renderer_2D or with the Renderer_3D scene update on a deep-frozen state does not throw and leaves the state structurally equal to its copy; and for any seed and input sequence the Game_State sequence from the simulation is identical whichever renderer (or a swap between them mid-sequence) is installed in the loop.

**Validates: Requirements 14.1, 14.2**

### Property 18: Scene data determinism

For any maze and seed, `buildSceneData` called twice returns structurally identical data (street buffers, footprints, heights, window sets, lamp positions, star points), and the scan of `game/render3d/` source finds no `Math.random` call.

**Validates: Requirements 14.3, 14.6**

## Frame-time measurement procedure (Requirement 13.9)

1. Run `npm run build`, then serve `dist` (Forest or Claude starts the preview in their own terminal; the agent does not start or stop the dev server on port 5173).
2. Open Chrome on the Reference_Machine at 1920×1080, close other tabs, plug in power, and open the page with `?fps=1`.
3. Play the Gaslamp Stage for a full 60 s round with the 3D renderer. The tab title shows average, worst and p95 frame time.
4. Record the p95 value, the average and the draw-call and triangle counts (read from `renderer.info`, logged once in the dev meter title) in the table below. Repeat for `?renderer=2d` for comparison.
5. Pass condition: p95 at most 16.7 ms.

| Date | Machine | Browser | Window | Renderer | p95 ms | avg ms | draw calls | triangles |
|---|---|---|---|---|---|---|---|---|
| to be filled when the build is measured | | | | | | | | |

No result is claimed in this design. The numbers are recorded here by the implementer after the measurement.

## Resolved Open Questions (working assumptions given with the tasks request)

1. **Live idle drift on the start screen: resolved, add a small idle draw loop.** While the Screen is `start` and Reduce_Motion is off, `app.ts` runs a small `requestAnimationFrame` loop that draws the start frame with an advancing local drift tick, so the camera drift (4.8) animates behind the panel. The loop stops when a round starts, when Reduce_Motion is turned on, when the tab is hidden, and on dispose. It touches no Game_State. The drift tick is renderer-local and is never written to the simulation.
2. **`@types/three`: resolved, allowed.** It is a type-only devDependency, pinned to an exact version, and is not counted as a 3D runtime dependency for Requirement 2.9.
3. **Bundle budget: resolved, build first and measure.** The 250 KB gzip budget is not changed. If the measured sum of gzip JavaScript exceeds 250 KB, the implementer applies the fallback plan under Build and dependencies once and re-measures. If it is still over, the task is reported as a blocker to Forest with the measured numbers. The budget is never raised by the implementer.
