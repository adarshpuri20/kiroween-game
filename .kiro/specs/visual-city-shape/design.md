# Design Document

## Overview

Spec B replaces the synthetic grid city with a real one and makes the frame readable. It builds on Spec A (`visual-pipeline-characters`), which delivered the Pipeline, three quality tiers, rebuilt actors and Baked_Lighting. Spec B changes four things in Renderer_3D and in the preset tooling. It does not change the simulation, the planner, the MCP server, the controls, Renderer_2D or any Actor.

1. **Real buildings.** A second Overpass query writes `maze/presets/<id>.buildings.json` (footprints, parks, grass, plazas). The game loads it as a static asset, validates it, clips it against the street corridors, extrudes it into merged walls and roofs, and lowers heights so no building hides a street.
2. **Diorama slab.** A slab follows the neighbourhood's real outline. Mist fades its edge into the night, and the camera frames the slab.
3. **Streets as streets.** Asphalt, kerbs, sidewalks, dashed lane markings, crosswalks and junction corners replace the neon lane strips.
4. **Environment_Value_Band_B.** New named constants and a new key-light direction so walls are clearly visible, no surface looks lavender, and Actors stay the brightest thing.

Spec A's bloom tests passed while the browser frame was washed out. Every visual rule here therefore has two checks: a CPU check on scene data, and a Frame_Check measured on a rendered browser frame by Claude's gate (see Frame checks).

Constraints from the steering files and the task:

- Three.js stays at 0.187. No new GPU technique. One new runtime dependency is accepted (`polygon-clipping` at an exact pinned version, see Footprint clipping) and is subject to Requirement 20.5 and the Bundle_Budget.
- No `Math.random`. All choices come from `mulberry32` and `hash32` in `game/render3d/prng.ts`.
- Pure modules for data and geometry, thin Three.js wiring, each file under about 300 lines.
- The shell is Windows PowerShell. Nothing here starts or stops the dev server on port 5173, and nothing here runs the network fetch.

### Facts read from the repository (the starting point)

| Fact | Source |
| --- | --- |
| Gaslamp maze: 60 corridors, 38 junctions, 260 polyline segments, 6,050 m of street, 475 treats | measured with `tsx` on `maze/presets/gaslamp.json`, seed 0 |
| Street width 22 m, sidewalk 3 m, so a Street_Corridor reaches 14 m from a centreline | `streets.ts` (`STREET_WIDTH`, `SIDEWALK_WIDTH`), `footprints.ts` (`STREET_REACH`) |
| Corridors carry no street class (only `id`, `from`, `to`, `length`, `polyline`) | `maze/types.ts` |
| Camera: tilt 35° from vertical (55° pitch above the horizon), FOV 40°, fixed yaw plus idle drift of ±2° yaw and up to +1% distance, `fitCamera(extent, ...)` fits an axis-aligned extent box to 9 m | `camera.ts` |
| Old buildings: 4 m grid cells, 3 to 9 m, setback rule `OCCLUSION_TAN = tan(60°)` | `buildings.ts`, `footprints.ts` |
| The ground is a plane reaching `2 × SKY_RADIUS` past the extent (the square plate to remove) | `scene-world.ts` |
| Key light comes from the north (`MOON_POSITION` z = -285) so south-facing walls get no key light | `lighting.ts` |
| Walls read a 20-bit lit mask per 4 m quad | `window-texture.ts` |
| Spec A High frame: 72 calls, 239,981 triangles. Bones are 136.8k of the main pass. Margin 10,019 triangles | Spec A design, Measured results |
| Street preset loads through an eager `?raw` glob (inside the JS bundle) | `game/stages.ts` |

### Files changed or added

| File | Change |
| --- | --- |
| `maze/buildings-file.ts` | New. Types, `buildBuildingsJson`, `parseBuildingsFile`. Pure, browser-safe. |
| `maze/scripts/fetch-buildings.ts` | New. `buildBuildingsQuery`, `runFetchBuildings` with injected deps. |
| `maze/scripts/fetch-preset.ts`, `fetch-args.ts` | Changed. `--only streets\|buildings\|both` flag, `npm run fetch:buildings`. |
| `tests/fixtures/overpass-buildings-gaslamp.json` | New. Recorded-shape fixture (see Fetch script). |
| `game/render3d/city/loader.ts` | New. Loads the static asset, validates, returns `CityInput \| null`. |
| `game/render3d/city/ring.ts` | New. Pure polygon helpers. |
| `game/render3d/city/clip.ts` | New. Footprint clipping against corridors. |
| `game/render3d/city/heights.ts` | New. Raw heights, view-direction occlusion caps over `CAP_POSES`, scaling. |
| `game/render3d/city/max-height.ts` | New. The named constant `MAX_HEIGHT` only. |
| `game/render3d/city/facade.ts`, `roof.ts` | New. Wall segments and roof caps at three facade levels. |
| `game/render3d/city/windows.ts` | New. Lit-window table and its data texture. |
| `game/render3d/city/palette.ts`, `environment-band.ts` | New. Gaslamp_Palette and Environment_Value_Band_B constants. |
| `game/render3d/city/slab-outline.ts`, `slab-mesh.ts`, `mist.ts` | New. Outline, deck geometry, mist ring. |
| `game/render3d/city/street-detail.ts` | New. Kerbs, sidewalk strips, junction corners, lane markings, crosswalks. |
| `game/render3d/city/trees.ts` | New. Placement, geometry, sway. |
| `game/render3d/city/frame-points.ts` | New. The points the camera fits. |
| `game/render3d/city/budget-model.ts`, `detail-config.ts` | New. Triangle model, `chooseLevers`, the chosen lever settings. |
| `game/render3d/frame-check/classes.ts`, `metrics.ts`, `thresholds.ts`, `id-render.ts`, `hook.ts` | New. Frame_Check support. Loaded only as a lazy chunk (see Frame checks). |
| `game/render3d/frame-check/target.ts` | New. A few lines: `registerFrameCheckTarget` and `getFrameCheckTarget`, the only frame-check module the render code imports. |
| `game/main.ts` | Changed. One guarded dynamic `import()` of the hook (development build only, `import.meta.env.DEV`). |
| `game/render3d/buildings.ts`, `footprints.ts` | Rewritten. Synthetic grid code removed (Requirement 13.2). |
| `game/render3d/streets.ts` | Changed. Glow strip removed, kerb and sidewalk strips added. |
| `game/render3d/scene-data.ts`, `scene-world.ts`, `scene.ts`, `materials.ts`, `window-texture.ts` | Changed. New data shape, meshes, layers, wall shader. |
| `game/render3d/camera.ts` | Changed. `fitCameraToPoints`, `slabFitMargins`. |
| `game/render3d/lighting.ts`, `pipeline/shading-model.ts`, `visibility.ts` | Changed. Key-light direction, Band B. |
| `game/render3d/baked/bake-apply.ts` | Changed. Footprint distance from polygon edges instead of rectangles. |
| `game/render3d/pipeline/selective-bloom.ts` | Changed. Extract `renderEmitters` so the hook reuses it. |
| `game/stages.ts` | Changed. Static-asset glob for building files. |
| `docs/frame-checks.md` | New. How each Frame_Check is measured. |
| `tests/**` | New tests and the limit updates listed under Testing Strategy. |

## Architecture

```mermaid
flowchart TD
  F[maze/presets/id.buildings.json static asset] --> L[city/loader.ts: fetch, parse, validate]
  S[stage maze + seed] --> SD[scene-data.ts buildSceneData]
  L -->|CityInput or null| SD
  SD --> C1[clip.ts: footprints minus corridors]
  C1 --> H[heights.ts: raw heights then occlusion caps]
  H --> FA[facade.ts + roof.ts: merged buffers per facade level]
  SD --> SO[slab-outline.ts: distance field, contour]
  SO --> SM[slab-mesh.ts deck + mist.ts]
  SD --> ST[street-detail.ts]
  SD --> TR[trees.ts]
  FA --> BK[bake-apply.ts: AO + lamp light into vertex colours]
  SM --> BK
  ST --> BK
  BK --> SW[scene-world.ts: meshes and layers]
  SO --> FP[frame-points.ts] --> CAM[camera.ts fitCameraToPoints]
  SW --> PIPE[Spec A Pipeline: render, GTAO, bloom, output]
  PIPE --> FC[frame-check hook: ID render + readPixels]
```

The scene build stays synchronous and pure. The only asynchronous step is the file load, which happens before the scene is built. `buildSceneData(maze, city)` takes `city: CityInput | null`. With `null` it builds streets, slab and trees only.

### Draw calls and layers (all tiers)

Spec A's rule holds: every extra pass draws parts of the scene again, so each new mesh gets only the layers it needs.

| Mesh | Draw calls | Layers | Why |
| --- | --- | --- | --- |
| `deck` (slab top, bevel, slab side, parks, plazas, vertex colours) | 1 | `MAIN \| AO` | Replaces `ground`. One mesh, one material. |
| `asphalt`, `sidewalk` | 2 | `MAIN \| AO` | As before. Sidewalk now includes junction corners. |
| `streetDetail` (kerbs, lane markings, crosswalks) | 1 | `MAIN` | New. Baked light carries its shading. Kept out of AO. |
| `walls` (facade level F0, F1 or F2) | 1 | `MAIN` | Full detail is drawn once. |
| `wallsLow` (always 2 triangles per segment, same attributes and material) | 1 | `AO \| OCCLUDER` | The AO and bloom passes draw this instead of `walls`. The window shader needs only `uv` and the window attributes, so windows still emit in the bloom render. |
| `roofs` (cap, plus edge ring at F0) | 1 | `MAIN` | |
| `roofsLow` (cap only) | 1 | `OCCLUDER` | Occluder only. |
| `trees` (one instanced mesh, trunk and crown merged) | 1 | `MAIN` | Not in AO, not in bloom. |
| `mist` | 1 | `MAIN` | Transparent ring, no depth write. |
| `edgeGlow` | removed | | Requirement 9.5. |

`wallsLow` and `roofsLow` are a design choice that sits under the budget rather than a lever. Without them the full facade would be drawn three times in High (main, GTAO normal render, bloom occluder render), so every facade triangle would cost 3. With them the AO and bloom passes carry 2 triangles per segment whatever the facade level.

### Colour, light and the new key direction

Requirement 5.5 needs south-facing walls (the ones the camera sees) lit by the key light. Today the key light sits north of the scene, so those walls get only the hemisphere fill. The key light direction changes to come from above, behind the camera and slightly west:

```ts
// lighting.ts: direction from a surface toward the key light, Scene_Space (x east, y up, z south)
export const KEY_DIR = normalize([-0.35, 0.72, 0.60]); // ground cos 0.72, south wall cos 0.60, west wall 0.35
export const MOON_POSITION = { x: -190, y: 190, z: -285 }; // the visible moon mesh stays where it is
```

The visible moon is scenery and no light casts shadows, so the mismatch cannot be seen. The change is listed in Decisions. `shading-model.ts` replaces its `cosθ_moon = 0.486` constant with the cosine for the surface normal it is given, so it can model an up-facing surface (`0.72`) and a south-facing wall (`0.60`). `MOON_INTENSITY` and `HEMI_INTENSITY` are re-tuned against the Band B targets in the lighting task. `HEMI_SKY_COLOUR` moves from violet `#4a3a82` (hue 255°) to a blue-grey near hue 217°, because a violet fill tints every surface lavender even when the albedo is not.

## Components and Interfaces

### Buildings_File (`maze/buildings-file.ts`)

```ts
export type Ring = readonly (readonly [number, number])[];   // Local_Plane metres, open ring, CCW, 2 decimals
export type BuildingEntry = { id: number; ring: Ring; height?: number; levels?: number };
export type AreaEntry = { id: number; ring: Ring };
export type BuildingsFile = {
  shortName: string;
  bbox: Bbox;
  query: string;
  osmBase: string | null;   // osm3s.timestamp_osm_base from the response, if present
  attribution: string;      // ATTRIBUTION from maze/options.ts
  license: string;          // ODBL_NOTICE from maze/preset.ts
  buildings: BuildingEntry[];  // ascending id
  green: AreaEntry[];          // ascending id
  plaza: AreaEntry[];          // ascending id
};
export function buildBuildingsJson(response: { elements: unknown[] }, meta: { shortName: string; bbox: Bbox; query: string }): string;
export function parseBuildingsFile(text: string): Result<BuildingsFile, BuildingsError>; // never throws
```

There is no `fetchTime` field. A fetch time would break Requirement 1.6 (same response gives a byte-identical file). `osmBase` records which OSM snapshot the response came from. Claude records the fetch date in the usage log.

`buildBuildingsJson` works like this:

1. Keep `type: "way"` elements with a `geometry` array of at least 4 points whose first and last point are equal (closed ways). Open ways and relations (multipolygons) are skipped on purpose and counted in a stats line.
2. Classify by tags: `building` present gives a building. Otherwise `leisure=park` or `landuse=grass` gives green. `leisure=plaza` gives plaza. A way with several tags takes the first match in that order.
3. Project each `{lat, lon}` with `makeProjection(bbox).project` (the same `round2` projection as the street preset, so both files share one local plane).
4. Drop the repeated last point, drop consecutive duplicates, orient counter-clockwise.
5. Drop ways whose bounding-box centre lies outside the Stage bbox. Overpass returns whole ways that touch the bbox, and a long way crossing the edge would stretch the slab.
6. Parse `height` (`"12"`, `"12.5"`, `"12 m"`) and `building:levels` (`"4"`). Non-numeric or non-positive values are omitted.
7. Sort each list by `id`. The element order of the response never matters.

### Fetch script design (Requirement 1)

The street query stays exactly as it is. The building query is a second pure builder:

```ts
export function buildBuildingsQuery(bbox: Bbox): string {
  const b = formatBbox(bbox);          // same formatter as buildQuery: south,west,north,east
  return `[out:json][timeout:60];\n(\n  way["building"](${b});\n  way["leisure"="park"](${b});\n  way["landuse"="grass"](${b});\n  way["leisure"="plaza"](${b});\n);\nout geom;`;
}
```

`out geom;` returns tags and per-way geometry in one response, so no node resolution step is needed.

**Flow.** `runFetchPreset` gains `--only streets|buildings|both` (default `both`). It reuses `requestOverpass`, `resolveEndpoint`, `USER_AGENT`, the 60 s timeout and the one-request-no-retry rule, so Requirement 1.8 holds with no new HTTP code.

| Mode | Requests | Files written |
| --- | --- | --- |
| `both` (default) | street query, then building query | street file as today, then buildings file |
| `buildings` | building query only | `maze/presets/<id>.buildings.json` only |
| `streets` | street query only | street file only (today's behaviour) |

Requirements 1.2 and 1.3 say the building step writes only the buildings file and `gaslamp.json` stays byte-for-byte unchanged. A re-run of the street query would rewrite it (new `fetchTime`, possibly new OSM edits), so the command Claude runs for Gaslamp is `npm run fetch:buildings`, which is `tsx maze/scripts/fetch-preset.ts --only buildings`. See Open Question 7.

**Write rules.** The buildings file is written through the same `.tmp` then `rename` step. On any failure (network error, HTTP error, timeout, invalid JSON, empty `elements`, zero usable ways, write error) the script prints one `stderr` line, calls neither `writeFile` nor `rename`, and returns a non-zero code. An existing Buildings_File is therefore never touched (Requirement 1.7).

**Fixture.** The agent may not run the network fetch (Requirement 1.10), so no recorded real response exists yet. `tests/fixtures/overpass-buildings-gaslamp.json` is a small hand-written response in the real Overpass shape: a header with `osm3s.timestamp_osm_base`, about 12 ways with `bounds`, `geometry` and `tags`, covering every case in the builder (closed building, building with `height`, with `building:levels`, with both, park, grass, plaza, an open way, a way with fewer than 4 points, a way whose centre is outside the bbox, a way with a non-numeric height). Fetch tests inject a fake `fetch` that returns this fixture, and a guard test fails if `globalThis.fetch` is ever called (Requirement 1.9). When Claude later commits the real file, a separate real-data test suite (below) runs on it.

**Real-data tests.** `tests/support/gaslamp-buildings.ts` mirrors `tests/support/gaslamp.ts`: `gaslampBuildings` is the parsed file or `null`, and test titles carry `[skipped: gaslamp buildings not fetched]` through `it.skipIf`. This is the existing convention in the repository. The tasks must list one gate item for Claude: run `npm run fetch:buildings` once, commit the file, and confirm that no real-data test is skipped.

### Loader (`game/render3d/city/loader.ts`)

```ts
export type CityInput = {
  buildings: readonly { id: number; ring: Ring; height?: number; levels?: number }[];
  green: readonly Ring[];
  plaza: readonly Ring[];
};
export function validateCity(file: BuildingsFile, maze: Pick<Maze, "bbox" | "seed">): CityInput | null;
export async function loadCityFile(shortName: string): Promise<BuildingsFile | null>; // browser edge
```

- **Outside the bundle (Requirement 2.1, 2.2).** `game/stages.ts` adds `import.meta.glob("../maze/presets/*.buildings.json", { query: "?url", import: "default" })`. Vite emits each JSON file as a hashed static asset and returns its URL. `loadCityFile` calls `fetch(url)` on that same-origin URL, parses with `parseBuildingsFile`, and catches every failure to `null` with no console output. A Stage with no file has no glob entry, so no request is made and no browser error is logged. The existing street preset keeps its eager `?raw` glob, so the Bundle_Budget measurement of 229.7 KB is unaffected by the building data.
- **Reading of Requirement 19.4.** The only network request is a same-origin fetch of a static file shipped with the game. No Overpass or other third-party request is made at run time, and a source scan test forbids any Overpass URL under `game/`.
- **Validation (Requirement 2.3 to 2.6, 2.7).** `validateCity` returns `null` if the file's `bbox` differs from `maze.bbox`. It drops a footprint with fewer than 3 distinct vertices, zero area, a self-intersecting ring or area below 12 m². Raw height: `height` if present, else `levels × 3.5`, else `8 + hash32(seed, index) % 11` (an integer from 8 to 18, deterministic). The same rule applies to parks and plazas, except they take no height.
- **Wiring.** `app.ts` (or the render-select edge) awaits `loadCityFile` before creating the 3D renderer, then calls `buildScene(maze, city)`. The exact call site is read in task 1, and the contract is fixed here: the scene build never sees a promise.

### Footprint clipping (Requirement 3)

```ts
export const CORRIDOR_REACH_M = STREET_WIDTH / 2 + SIDEWALK_WIDTH; // 14, unchanged
export function corridorShapes(maze: Maze): Ring[];                 // one convex polygon per polyline segment plus one 12-gon per junction
export function clipToOutsideCorridors(ring: Ring, nearby: readonly Ring[]): Ring[]; // zero or more simple rings
export function clipAll(city: CityInput, maze: Maze): { buildings: ClippedBuilding[]; green: Ring[]; plaza: Ring[]; dropped: number };
```

A polygon difference with concave inputs is hard to write correctly. Sutherland-Hodgman produces bridge edges on concave polygons, and a hand-rolled version would be the riskiest code in the spec. The design therefore uses the small, pure-JavaScript `polygon-clipping` library (`difference`), added with an exact pinned version, and run once per footprint against only the corridor shapes near it (a bucket grid of 32 m cells, same idea as `streetDistanceField`). It never builds the union of all 260 corridors.

- A result with a hole is dropped (a street loop inside a building cannot happen with a real extract, and a hole would need a different triangulation).
- Each remaining ring keeps the original footprint's `id` and height. If a footprint splits in two, both parts keep the id and get distinct sub-indices so the seeded colour and window choices stay stable.
- A footprint is dropped when the clipped area is below 12 m² or below 40% of the original (Requirement 3.2).
- After clipping, no vertex lies inside a corridor shape. A vertex exactly on a boundary counts as outside (distance ≥ `CORRIDOR_REACH_M - 1e-6`).
- Parks and plazas use the same function (Requirement 3.5).

**Dependency.** Forest accepted adding it at an exact pinned version. Claude runs the clean `npm ci` and `npm test` in Docker afterwards, and the task leaves that check to Claude if Docker is unavailable to the agent. If adding it pushes the bundle over 250 KB, or `npm ci` fails in Docker, the task stops and reports (Requirements 16.3 and 20.5). It is pure JavaScript, so it adds no OS-specific optional package to the lock file. Its cost is about 10 to 14 KB gzip, measured in the task. The current margin is 20.3 KB.

### Heights and the occlusion rule (Requirement 4.2, 4.3)

A building hides a street when the sight line from a street point to the camera passes through it. The camera is fixed: tilt 35° from vertical (a 55° pitch above the horizon), yaw 0 plus the idle drift of `camera.ts` (yaw within ±`DRIFT_YAW_DEG` = 2°, distance up to +`DRIFT_SCALE` = 1%), and it sits south of the maze looking north. A building can therefore hide only the streets that lie on the far side of it along that view direction. The cap uses that direction and nothing else. It is not a worst-case angle in all directions (Open Question 8, closed).

- **Targets.** The centreline of every corridor, sampled every 3 m, plus every junction, at ground level (y = 0). Woody, the Monsters and every treat sit on the centreline, so "no street segment hidden" is exactly "nothing the player cares about is hidden". Using the full asphalt edge instead would cap a building that touches the sidewalk at about 1.7 m, which is unusable.
- **Camera poses.** `CAP_POSES` is the set of poses the cap must hold for: `fitCameraToPoints` at each of the five Test_Viewports, times the ten idle-drift variants already used by `fitsWithDrift` (5 yaw samples from -2° to +2°, scale 1 and 1.01), which gives 50 poses. A helper `driftVariants(pose)` is exported from `camera.ts` so the fit and the cap share one definition of the drift range.
- **Occlusion shadow.** For a pose with camera position C, a target P and horizontal distance H from P to C, the sight line rises `C.y / H` metres per metre travelled along the horizontal direction from P toward C. A footprint ring is outside every corridor, so P is outside the ring, and the sight line enters the ring at its first boundary crossing at horizontal distance `s`. At that point the line is `s × C.y / H` above the street. The building hides P if and only if its height is greater than that value. The occlusion shadow of building `i` at height `h` is the set of targets P that some pose hides.
- **Cap.** `cap_i` is the smallest entry height `s × C.y / H` over all (target, pose) pairs whose sight line crosses the ring of building `i`, and infinity when no sight line crosses it. A building whose occlusion shadow at `MAX_HEIGHT` contains no target has `cap_i ≥ MAX_HEIGHT` and keeps its OSM or seeded height. A sight line only needs checking up to `s ≤ MAX_HEIGHT × H / C.y` (about 25 to 40 m), so the search walks a short stretch of an 8 m bucket grid of ring edges, which keeps the 2,000 targets by 50 poses cheap. A sight line that another, nearer building would block still counts against `i`. That is conservative and keeps each cap independent of the others.
- **Scaling.** `h_i = min(raw_i, cap_i, MAX_HEIGHT)`. `MAX_HEIGHT` is a new named constant in `city/max-height.ts` (its own file, so `frame-points.ts` and `heights.ts` can both import it without a cycle), proposed at 30 m (Open Question 16). It replaces the synthetic grid's `MAX_HEIGHT = 9` in `footprints.ts`, which is removed in task 14.1. This never exceeds the raw height and never hides a target. Relative order is kept for every pair where neither building is capped. When a cap binds, ties occur. A strictly order-preserving rule (global scale to the tightest cap) would flatten the whole skyline to the worst building, so it is not used. Only buildings that stand on the camera side of a street are lowered, so the skyline keeps its OSM variety on the far side of every street.
- **No circularity.** The caps need the fitted pose, and the fit needs the roof points. The fit therefore uses every roof at `MAX_HEIGHT` (the frame points carry roof vertices at `MAX_HEIGHT`, not at their scaled height). A roof lowered to any height below `MAX_HEIGHT` projects between its ground point and its `MAX_HEIGHT` point, both inside the rectangle, so it is inside too. The pose depends only on the outline, `MAX_HEIGHT` and the viewport, never on the caps. The price is a slightly looser framing than a fit to the tallest scaled roof.
- **Viewports.** The caps hold for the five Test_Viewports and their drift variants, as Requirement 4.3 asks. Property 9 also draws random viewports from 960×540 to 2560×1440 and fails if the caps do not hold there. If it finds a counterexample, the failing aspect ratio joins `CAP_POSES` (a one-line change); the rule never falls back to a worst-case angle.
- `MAX_BUILDING_HEIGHT` in `camera.ts` (now 9) is replaced by `MAX_HEIGHT` through the frame points.

### Facade levels and wall geometry (Requirement 4, 5)

One wall segment is one edge of a clipped ring. Smooth normals are averaged at each ring vertex, and a chamfer quad softens convex corners sharper than 30°.

| Level | Wall profile per segment | Triangles per segment (max) | Roof |
| --- | --- | --- | --- |
| F0 (default, full) | 4 stacked quads: dark trim base 0.9 m, main wall, cornice band 0.4 m, slanted roof-edge band 0.2 m. Plus the corner chamfer. | 8 + 2 = 10 | Cap plus a lighter inset edge ring (2 per segment) |
| F1 (flat roofs) | 2 quads: trim base and main wall, top vertices lighter. Plus chamfer. | 4 + 2 = 6 | Cap only, lighter colour |
| F2 | 1 quad. No chamfer. | 2 | Cap only |

All three levels are at most 12 triangles per segment (Requirement 4.4). `wallsLow` is always the F2 shape. Window pattern and lit windows are drawn by the wall shader from `uv`, so a coarser facade keeps its windows.

All buildings of a Stage share one `walls` mesh and one `roofs` mesh (Requirement 4.6). Vertex colour carries the palette colour times the baked AO and the top-to-bottom gradient (lighter at the roof, darker at the base; Requirement 4.8). Baked_Lighting for these meshes uses `aoFactorWall` and the lamp pool term from `bake-lighting.ts`, with `footprintRects` replaced by polygon edge segments in `createBakeField`: the nearest-footprint distance is 0 inside a footprint and the point-to-edge distance outside. The 8 m bucket grid stays.

### Windows (Requirement 5.2 to 5.4, 5.7)

The old design packed lit flags into a 20-bit float per 4 m quad. Real segments have any length, so the new design stores the flags in an R8 `DataTexture`:

```ts
export const BAY_WIDTH = 2;        // metres
export const FLOOR_HEIGHT = 3;
export type WindowTable = { flags: Uint8Array; segments: Int32Array /* offset, bays, floors per segment */; width: number; height: number };
export function buildWindowTable(segs: readonly SegmentInfo[], seed: number): WindowTable;
```

- `bays = floor(length / BAY_WIDTH)`, `floors = floor(height / FLOOR_HEIGHT)`. A segment shorter than 2 m has no windows.
- Lit flag: `hash32(hash32(seed ^ WINDOW_SALT, buildingId), windowIndex) <= threshold`, where the threshold lights a share in `[0.15, 0.45)` of that building's windows, chosen exactly as `litThresholdFor` does today. A building under 40 m² has threshold -1 (no lit windows).
- Each wall vertex carries `aWin = (offset, bays, floors)`. The fragment shader reads `texelFetch(uLitTable, ivec2(i % width, i / width), 0).r`. The table is at most 1024 × 1024 (1M windows); a Stage over that limit lights its first 1M windows only.
- At the Low tier the table texture is not created and the shader draws every window as dark. Walls, roofs and Baked_Lighting stay (Requirement 5.7).
- In the bloom-only render the lit window colour is multiplied by `WINDOW_BLOOM_GAIN` (0.5), and everything else is black.

### Slab (Requirement 6, 7)

**Outline.** The outline is the iso-contour of the distance field to the street and footprint geometry at the margin level, which is the boundary of the union of discs of radius `SLAB_MARGIN_M` around every street point, junction and footprint vertex. It is concave where the network is, it contains every input point, and it keeps every point at least the margin away from the edge.

```ts
export const SLAB_MARGIN_M = 20;            // one value, inside 15 to 25
export const SLAB_GRID_M = 2;
export function slabOutline(points: readonly Pt[], segments: readonly Seg[]): Ring;  // simple CCW polygon
```

1. Distance field on a 2 m grid covering the points' box plus the margin and one cell. Distances come from points and segments through the same bucket grid used by the bake (no `Math.random`, fixed iteration order).
2. Marching squares at level `SLAB_MARGIN_M`. Take the single closed contour with the largest area (the outer boundary). Interior holes, from gaps wider than 40 m, are ignored, so the result is a simple polygon.
3. Douglas-Peucker with 1.2 m tolerance. If the result self-intersects, halve the tolerance and repeat (at most 4 times; the unsimplified contour is simple by construction).
4. If the grid has more than one outer component (streets split by a gap over 40 m), the outline takes the convex-hull bridge of the two largest, which the extractor of the real Gaslamp preset does not need but any-address Stages might. The rule is deterministic and tested.

With no Buildings_File the same function runs on street points alone (Requirement 6.10). The interpretation of Requirement 6.7 is recorded in Open Question 9: the rectangle is the axis-aligned bounding box of the outline itself, and the test fails loudly (stop and report) if the real Gaslamp outline exceeds 92% of it.

**Deck mesh.** All in one vertex-coloured mesh with one `MeshLambertMaterial`:

| Part | Geometry |
| --- | --- |
| Top | The outline inset 0.8 m, triangulated with `ShapeUtils.triangulateShape`, at y = -0.06 (where the old ground sat), refined near lamps by the existing `subdivideForBake` |
| Bevel | A 0.8 m chamfer ring from the inset ring at y = -0.06 to the outline at y = -0.86 |
| Side | Vertical wall from the outline ring, y = -0.86 down to y = -4.06, so the slab is 4 m thick below the top. Two colour stops: stone at the top, soil at the bottom (vertex-colour gradient) |
| Parks and plazas | Clipped rings, triangulated, at y = -0.04, colours from the palette |

Slab side at the camera's south edge is visible because the camera looks down 35° from vertical.

**Mist.** `mist.ts` builds a ring from the outline outward by 40 m (one vertex per outline vertex on each side), at y = -3.5, vertex colour `FOG_COLOUR` with alpha from 0.6 at the outline to 0 at the outer edge, `transparent`, `depthWrite: false`, rendered after the deck. Nothing else exists beyond the slab. The old `2 × SKY_RADIUS` ground plane is deleted, so there is no rectangular plate (Requirement 7.4). Distance fog (`setFogForCamera`) stays and still caps at `FOG_AT_FAR_CORNER = 0.55` at the farthest corner, so no street, Actor or pickup inside the outline is hidden (Requirement 7.5).

### Camera (Requirement 8)

```ts
export function fitCameraToPoints(points: readonly Vec3[], canvas: CanvasSize, margins: Margins, tiltDeg: number): CameraPose;
export function slabFitMargins(canvas: CanvasSize): Margins;
// side = max(16, ceil(0.02 × width) + 2), top = 84 (HUD band), bottom = max(32, ceil(0.02 × height) + 2)
```

`fitCamera(extent, ...)` becomes a thin wrapper over `fitCameraToPoints` with the box corners (so existing tests keep a stable entry). `frame-points.ts` returns the 2D convex hull of the outline and of every roof vertex, each at the heights that matter (outline at y = 0 and y = -4.06, roof vertices at `MAX_HEIGHT`, so the pose does not depend on the occlusion caps, see Heights). A hull has at most about 60 points, so the 10-variant drift check in `fitsWithDrift` stays cheap.

The side margin is at least 2% of the width plus 2 px on purpose: the Outer_Ring check (Requirement 7.2, 7.3) is a band of 2% of the frame, so the slab must end before that band. Pitch stays `TILT_DEG = 35` (Requirement 8.2). `gl-renderer.ts` calls `refit()` with the new function whenever the Stage or the canvas changes (Requirement 8.3). Streets are inside the outline by at least the margin, so every street point lands inside the usable rectangle and below the 84 px HUD band (Requirement 8.4); a test checks this directly.

The slab margin makes the playable area slightly smaller on screen than before (the extent grows by 40 m on a roughly 600 m maze). The fill thresholds in `camera.prop.test.ts` (0.83 and 0.8) are re-derived for the new framing in the camera task.

### Streets (Requirement 9)

Per corridor, in lateral offsets from the centreline (half width 11 m):

| Part | Lateral range | Height |
| --- | --- | --- |
| Asphalt | -11 to +11 | 0 |
| Kerb top | ±(10.6 to 11.0) | 0.2 |
| Kerb face | at ±10.6, vertical | 0 to 0.2 |
| Sidewalk | ±(11.0 to 14.0) | 0.2 |

`appendStrip` in `streets.ts` is generalised to take a start and an end height (`appendSlopedStrip`) so one routine builds flat strips and the vertical kerb face. `STREET_REACH`, the corridor, the gaslamp positions and the Lamp_Pools are unchanged.

- **Junction trim.** At a junction of degree 3 or more, kerb, sidewalk and marking strips start `JUNCTION_CLEAR_M = 10` m from the junction centre, so a street's kerb does not run across the crossing street. Junction corners fill the gap: for each pair of consecutive arms (sorted by angle) one patch with a 4-segment kerb return arc and its sidewalk wedge. Degree-2 bends keep the mitred strips. Degree-1 dead ends get a square end cap.
- **Lane markings.** Dashes 3 m long every 8 m on the centreline, 0.25 m wide, at y = 0.01, on corridor stretches longer than 12 m (after trimming) (Requirement 9.2). A dash colour is a pale stucco, never white (Band B).
- **Crosswalk.** On each arm at least 12 m long at a degree-3 or greater junction: 6 stripes, 0.5 m wide with 0.5 m gaps, across the full carriageway, at distances 10 to 12 m from the junction centre (Requirement 9.3).
- **No neon strip.** `streets.glow`, the `glow` material, `edgeGlow` and `EDGE_GLOW_3D` are deleted (Requirement 9.5). Edges read only through kerb versus asphalt value (Requirement 9.6).
- Kerbs, markings and crosswalks are one mesh, `streetDetail`, with vertex colours. Junction corner patches go into the sidewalk and kerb data.
- Baked light reaches all street meshes through `bakeEnvironment`, which already refines near lamps (Requirement 9.7).
- Kerbs, sidewalks, crosswalks, buildings and the slab edge exist in every tier (Requirement 9.10). Low may omit trees only.

### Environment_Value_Band_B (Requirement 10)

`game/render3d/city/environment-band.ts` is the single module with the numbers (Requirement 10.10). `visibility.ts` re-exports it, and Spec A's constants are removed, not kept beside it.

```ts
export const BAND_B = {
  asphalt:  { min: 0.02, max: 0.04 },
  kerbWalk: { min: 0.04, max: 0.08 },   // kerb and sidewalk; parks and plazas use it too
  wall:     { min: 0.08, max: 0.16 },   // min is 2 x asphalt.max, so Requirement 10.2 holds at the band edges
  roof:     { min: 0.08, max: 0.18 },
  slabTop:  { min: 0.02, max: 0.05 },   // not named in the requirements; Kiro's proposal
  satMax: 0.40,
  hueBanned: { from: 240, to: 300 },
  wallOverGroundCpuMin: 2.5,   // CPU target for the chosen colours (not for the band edges); the frame check floor is 2.0 (slack for AO, fog, vignette)
  kerbOverGroundCpuMin: 1.5,   // CPU target; the frame check floor is 1.3
} as const;
```

Palette starting points (tuned in the lighting task with `shading-model.ts` and then with the Frame_Checks; each has HSL saturation at most 0.40 and hue outside 240° to 300°):

| Name | Use | Start value |
| --- | --- | --- |
| `BRICK` | buildings | `#9a5f4c` |
| `STUCCO` | buildings | `#bfae8e` |
| `WOOD_TRIM` | building base band, window frames | `#5e4837` |
| `ASPHALT` | streets | `#76808e` (hue about 215°) |
| `KERB_STONE`, `SIDEWALK_STONE` | kerb, sidewalk | `#a9a79f`, `#9c9a92` |
| `SLAB_TOP` | slab surface between blocks | `#6b675b` |
| `SLAB_STONE`, `SLAB_SOIL` | slab side | `#77726a`, `#4f4132` |
| `GREEN`, `PLAZA` | parks, plazas | `#6d8a5a`, `#b5ad9c` |
| `TREE_CROWN`, `TREE_TRUNK` | trees | `#5f7d4f`, `#5a4636` |
| `MARKING` | lane dashes, crosswalk | `#c8c0a8` |

A building takes `BRICK`, `STUCCO` or `WOOD_TRIM` as its wall colour from `hash32(seed, id) % 3`, with a small seeded value jitter of at most ±6% so neighbours differ.

The CPU model (`shading-model.ts`) gets two additions: it takes a surface normal (up and south-facing), and it returns the linear RGB result so a test can compute the rendered hue. The shading checks in the tests run for each class under the key light: up-facing for asphalt, kerb top, sidewalk, slab top and roofs, south-facing for walls and kerb faces.

Spec A's `contrast.test.ts`, the Greyscale_Test and the bake tests import Band B instead of `ENV_VALUE_MIN`, `ENV_VALUE_MAX` and `ENV_SAT_MAX` (Requirement 10.1). The pool-light cap `BAKE_POOL_PEAK_LUM = 0.06` stays; it is a ceiling on lamp light, separate from the albedo band.

### Bloom (Requirement 11)

Nothing new enters the Bloom_Set except the lit windows through the existing `uBloomOnly` path, now scaled by `WINDOW_BLOOM_GAIN`. Asphalt, walls (the full `walls` mesh is on `MAIN` only), kerbs, sidewalks, deck, parks, plazas, trees and mist carry no `BLOOM` bit. The `OCCLUDER` layer holds `wallsLow` and `roofsLow`. `BLOOM_STRENGTH`, the disc exclusion and the pool exclusion are untouched. If Frame_Check FC4 shows the lit windows alone exceed 2% of the frame, the lever is to take the windows out of the Bloom_Set (`WINDOW_BLOOM_GAIN = 0` and `wallsLow` no longer emits), which Requirement 11.2 allows.

### Trees (Requirement 12)

- **Placement.** `placeTrees(maze, footprints, deck, seed)`: walk each corridor, one tree every `TREE_SPACING_M = 24`, alternating sides, at lateral offset 12.7 m (on the sidewalk, outside the kerb). A tree on the sidewalk is inside the 14 m Street_Corridor of the glossary, so for trees "Street_Corridor" means carriageway plus kerbs only (`TREE_EXCLUDE_REACH_M = KERB_OUTER_M = 12.4`, derived, not a separate literal; the 12.7 m street trees clear it and stay inside the 14 m sidewalk edge); the sidewalk is where street trees stand (see Open Question 13). Skip any position within 14 m of a junction centre, any position inside a footprint (point-in-polygon with the clipped rings), and any position inside a park's inner 2 m. Add trees inside each park at a 12 m jitter-free lattice with a seeded offset. Positions come from `hash32(seed, corridorIndex, k)`. Because the maze has no street class, every corridor qualifies as "wider than the narrowest class" (Requirement 12.3; see Open Question 10).
- **Detail scale.** A tree with hash value `u(seed, i)` in [0, 1) is kept when `u < treeScale`. The kept set for a smaller scale is a subset of the set for a larger scale, so the lever never moves a tree.
- **Geometry.** One merged geometry: a 20-triangle squashed icosahedron crown (detail 0) and a 6-triangle three-sided trunk, 26 triangles per tree, vertex colours with a darker base. One `InstancedMesh`, one draw call, `MAIN` layer only.
- **Sway.** `treeSway(tick, index, reduceMotion)` returns an angle in radians and returns 0 when Reduce_Motion is on. The vertex shader applies it scaled by height above the trunk base through a single shared uniform pair, so there is no per-instance CPU work.
- Low tier: no trees (allowed by Requirement 9.9 and 12.7). Without a Buildings_File trees are still drawn along the streets (Requirement 12.8).

### Frame budget and the lever order (Requirements 14, 15)

#### Triangle-budget model by category

`budget-model.ts` is a pure function: given counts and settings it returns triangles per category, per pass, per tier, and draw calls. It reads the pass lists from `quality/pass-list.ts` and the layer table above, so it cannot disagree with the scene.

```ts
export type Detail = { facade: 0 | 1 | 2; treeScale: number; footprintKeep: number /* 0..1 by area rank */ };
export type Counts = { footprints: number; segments: number; roofCapTris: number; streetSegments: number; junctions: number; trees: number };
export type TierCost = { calls: number; triangles: number; byCategory: Record<"buildings"|"streets"|"slab"|"trees"|"actors"|"other", number> };
export function modelCost(tier: QualityTier, counts: Counts, detail: Detail): TierCost;
export function chooseLevers(counts: Counts): { ok: true; detail: Detail } | { ok: false; reason: string; best: Detail; cost: TierCost };
export const FRAME_BUDGET = Object.freeze({ calls: 80, triangles: 250_000 });   // fixed
```

Category rules: **buildings** are `walls`, `roofs`, `wallsLow`, `roofsLow`. **streets** are asphalt, sidewalk (with junction corners), `streetDetail`, and the bake refinement on those meshes. **slab** is the deck (top, bevel, side, parks, plazas), its bake refinement, and the mist. **trees** is the tree mesh. **actors** are the five actors (bodies and outlines in main, bodies in AO, eyes in bloom). **other** is everything this spec does not change: bones, pumpkins, lamps, sky, discs, pools, bats, bone proxies, full-screen quads. A tier's cost sums every pass in `passList(tier)`, including the GTAO normal render.

Per-pass membership of the new meshes in High: main draws `walls`, `roofs`, `deck`, `asphalt`, `sidewalk`, `streetDetail`, `trees`, `mist`. The GTAO normal render draws `wallsLow`, `deck`, `asphalt`, `sidewalk`. The bloom emitter render draws `wallsLow` and `roofsLow`. Medium has the main and bloom passes. Low has only the main pass, without trees.

#### Lever order

`chooseLevers` walks this ladder and returns the first setting whose High cost is within both caps. High is the binding tier, and the settings apply to every tier because the static geometry is shared.

1. **Simpler facades:** F0, then F1 (flat roofs), then F2.
2. **Fewer trees:** `treeScale` 1.0, 0.5, 0.25, then 0.
3. **Dropping footprints:** `footprintKeep` 1.0 down to 0.5 in steps of 0.1. Footprints are dropped in ascending order of clipped area, then by id. A dropped footprint also leaves the slab-outline inputs unchanged (the outline is computed before dropping, so the slab does not shrink).

If the ladder ends and High is still over either cap, `ok: false`. The task then stops and reports to Forest, and does not raise the draw call cap or the triangle cap (Requirement 14.3). The caps are `Object.freeze`d constants, and a test asserts their values.

The chosen settings are checked in as `detail-config.ts` (`DETAIL = { facade, treeScale, footprintKeep }`), recorded in Measured results, and re-checked by the pass-cost test. They are not chosen at run time, so every player sees the same city (Requirement 17).

#### Estimates before measurement

These are estimates from the Spec A measurements and the Gaslamp facts above. The real Buildings_File does not exist yet, so the footprint count is assumed: 220 footprints after clipping, 7.5 wall segments each (1,650), roof caps of 5.5 triangles, 360 trees. The measurement task replaces all of them (Requirement 15.1, 15.2). Thousands of triangles:

Fixed-cost base: Spec A High is main 178.5 + GTAO 33.6 + bloom 27.9 + quads. Removing the old city from it (walls, roofs, ribbons, ground, glow strip, bake refinement, about 16.3 main, 11.0 AO, 6.8 bloom) leaves `other` plus actors. The actors are 6.0 main, 3.0 AO, 0.3 bloom.

| High, facade F0, trees 1.0 | Main | GTAO | Bloom | Total |
| --- | --- | --- | --- | --- |
| buildings | 17.3 | 3.3 | 4.4 | 25.0 |
| streets (asphalt, sidewalk, kerbs, markings, crosswalks, corners, bake refinement) | 13.8 | 6.5 | 0 | 20.3 |
| slab (deck, bake refinement, mist) | 3.3 | 2.6 | 0 | 5.9 |
| trees | 9.4 | 0 | 0 | 9.4 |
| actors | 6.0 | 3.0 | 0.3 | 9.3 |
| other (unchanged) | 156.2 | 19.6 | 20.9 | 196.7 |
| **Total** | **206.0** | **35.0** | **25.6** | **266.7** |

The 266.7k total is 16.7k over the cap, so levers are needed. Estimated effect (High total, with the Medium and Low totals beside it):

| Setting | High | Medium | Low |
| --- | --- | --- | --- |
| F0, trees 1.0 | 266.7 | 231.7 | 196.6 |
| F1 (flat roofs, 6 per segment, cap-only roofs) | 257.1 | 222.1 | 187.0 |
| F2 (2 per segment) | 253.8 | 218.8 | 183.7 |
| F2, trees 0.5 | 249.1 | 214.1 | 183.7 |
| F2, trees 0.25 | 246.7 | 211.7 | 183.7 |
| F2, trees 0.25, keep 0.7 (smallest 30% of footprints dropped) | 245.6 | 210.6 | 182.6 |

Low draws no trees, so its tree levers change nothing. The honest reading: the budget is tight in High. The ladder is expected to land on F2 with trees at 0.5 or 0.25, with a margin of 1k to 3k triangles (0.4% to 1.2%). If the real footprint count is above the assumption, the ladder may run out and the task will stop and report. That outcome is allowed by Requirement 14.3 and is better than a hidden cap increase.

Draw calls: main grows by 2 (the `streetDetail`, `trees` and `mist` meshes are added and `edgeGlow` is removed, giving +2 net), while the AO and bloom passes keep their counts (`wallsLow` and `roofsLow` replace `walls` and `roofs`). High is about 74, Medium 59, Low 34 against the cap of 80. The counts do not change with the number of buildings or trees (Requirement 14.6). The budget test runs on the Gaslamp Stage with Woody, four Monsters, all pickups and the Actor_Discs at every tier (Requirement 14.5), using the `pass-cost.ts` support from Spec A, and also checks the Intel UHD 630 case by asserting the same constants (Requirement 14.4).

### Frame checks (Requirement 18)

Each Frame_Check is measured on a browser frame at 1536×864 and 1920×1080, with the HUD hidden, by Claude's gate. The browser is the only place bloom, ACES, MSAA, fog and the vignette combine, so a check that stays in Node cannot catch a washed-out frame. To avoid heuristics and a PNG decoder, the measurement runs inside the page, from two renders of the same camera.

**Hook loading (Open Question 15, closed).** `game/render3d/frame-check/hook.ts` is a lazy chunk. The only call site is a dynamic `import()` in the entry code (`game/main.ts`), guarded like this:

```ts
if (import.meta.env.DEV) {
  void import("./render3d/frame-check/hook");
}
```

**The hook is development-only (decision 17, Forest, 2026-11-14).** There is no `?framecheck=1` production path. Vite replaces `import.meta.env.DEV` with `false` in a production build, the branch is dead, and no hook chunk is emitted. The reason is the bundle: task 14.4 measured 250.2 KB with no hook at all, and `check:bundle` counts every chunk, so even a lazy hook chunk would count against the budget. Claude runs the browser gate against the dev server. The hook, `metrics.ts`, `thresholds.ts`, `classes.ts` and `id-render.ts` are imported only by the hook, so Rollup places them in that one lazy chunk. They must not appear in the production entry chunk or in the `render3d` chunk. What the render code does carry is small and not specific to measuring: `userData.fcClass` tags on meshes, the `uIdMode` wall-shader uniform, the extracted `renderEmitters`, and `target.ts`, through which the renderer registers the scene, renderer and camera for the hook. The hook is not in the production build, so it adds 0 bytes to the Bundle_Budget sum (Requirement 16.1). If the sum is over 250 KB gzip after all the work, the task stops and reports. The budget does not move.

**Hook behaviour.** The `?quality=` override already selects the tier. Loading the hook changes nothing visible, so a development build can load it every time. `run()` hides the HUD and overlay canvases with a CSS class, forces intro progress to 1, measures, and then restores both. The hook installs `window.__frameCheck`:

```ts
window.__frameCheck = { run(): FrameCheckReport; classNames: readonly string[] };
```

`run()` does five things in one JavaScript task, because the drawing buffer is only valid until the browser composites it:

1. Renders the current state through the normal Pipeline, then `readPixels` the canvas (RGBA8, sRGB, after tone mapping and vignette). Frame_Luminance is the WCAG relative luminance of each pixel after sRGB-to-linear.
2. Renders an **ID frame** with the same camera, size and pixel ratio into an RGBA8 target with `NearestFilter`, no MSAA, no fog, no tone mapping, no post. Every mesh is swapped, using the existing material-swap pattern, for a flat material whose colour is its class number. The wall shader gets `uIdMode`, which outputs `wall` or `window` from the window mask. The class comes from `userData.fcClass`, set where each mesh is created.
3. Renders the **emitter frame** by calling `renderEmitters` extracted from `SelectiveBloomPass` (layers `BLOOM | OCCLUDER`, occluders black) into an RGBA8 target. This is the Bloom_Set before the blur.
4. Reads both targets back and calls the pure `measureFrame` from `metrics.ts`.
5. Returns a JSON report with every number and a pass or fail per check.

The class ids are: sky, mist, slabTop, slabSide, asphalt, laneMarking, crosswalk, kerb, sidewalk, wall, window, roof, green, plaza, tree, lamp, lampPool, actor (one id per Actor), actorDisc, pickup, other. A decal drawn over asphalt (a Lamp_Pool) takes its own class where it is on top, so those pixels leave the asphalt mean (Requirement 18.3 definition of asphalt).

**Pixel rules.** A pixel belongs to a class only if its 3×3 neighbourhood in the ID frame is one class (edge pixels are ignored, because the colour frame is anti-aliased and the ID frame is not). A class with fewer than `MIN_CLASS_PIXELS = 200` pixels makes its check fail as inconclusive, so a missing class cannot pass by accident. Constants live in `frame-check/thresholds.ts`.

| Check | Measurement | Pass rule | Requirement |
| --- | --- | --- | --- |
| FC1 Wall over ground | mean Frame_Luminance of `wall` pixels (windows excluded) divided by the mean of `asphalt` pixels | ratio ≥ 2.0 | 10.2 |
| FC2 Kerb over ground | mean of `kerb` pixels divided by the same asphalt mean | ratio ≥ 1.3 | 9.8 |
| FC3 Outer ring | every pixel within `RING_FRACTION = 0.02` of the frame width (left, right) or height (top, bottom) of the border | all ring pixels are `sky` or `mist`, and zero are `slabTop` or `slabSide` or any other class | 7.2, 7.3 |
| FC4 Bloom set | pixels of the emitter frame where any channel is above 8/255, divided by all frame pixels | share ≤ 0.02 | 11.3 |
| FC5 Actor ratio | for each of the five Actors: `(mean actor luminance + 0.05) / (mean luminance of environment pixels in a 12 px ring around the Actor + 0.05)`. The ring excludes `actor`, `actorDisc`, `pickup` and `lampPool` pixels. | ratio ≥ 3.0, and the Actor mean exceeds the 95th percentile of the ring luminance | 10.7, 10.8 |

`measureFrame` is pure: it takes `(rgba, ids, emitters, width, height)` and returns the report. It is covered by Property 25 on synthetic frames, so the gate's numbers come from tested code. `docs/frame-checks.md` states the procedure for Claude: open the dev server that is already running (the agent does not start or stop port 5173), set the browser viewport, load `/?quality=high` (and `medium`, `low`), call `window.__frameCheck.run()`, save the JSON into the usage log and a screenshot beside it. A bundle check (task 16.4) confirms that no hook code is in any built chunk.

**CPU mirrors (Requirement 18.4).** The same rules run on scene data: Property 18 holds the shaded-luminance ratios for walls and kerbs against asphalt, Property 15 holds the camera margin that keeps the slab out of the ring, Property 20 holds the bloom audit, Property 19 holds the Actor ratio against the whole band. The Greyscale_Test CPU raster runs at 1536×864 and 1920×1080 with real footprints present (Requirement 10.9).

## Data Models

```ts
export type SceneData = {
  streets: {
    asphalt: RibbonGeometry; sidewalk: RibbonGeometry;             // sidewalk includes junction corner patches
    detail: DetailBuffers;                                         // kerbs, lane dashes, crosswalk stripes (positions, normals, colours, indices)
  };
  city: null | {
    footprints: readonly BuildingSpec[];                           // clipped, scaled heights, ids, palette colours
    walls: WallBuffers;        // positions, normals, uv, color, aWin
    wallsLow: WallBuffers;     // F2 shape, same attributes
    roofs: RoofBuffers; roofsLow: RoofBuffers;
    windows: WindowTable;
    green: readonly Ring[]; plaza: readonly Ring[];
  };
  slab: { outline: Ring; deck: DeckBuffers; mist: MistBuffers };
  trees: { positions: Float32Array; scale: Float32Array; phase: Float32Array; count: number };
  lamps: Vec3[]; stars: Float32Array; treats: Vec3[]; powerUps: Vec3[];
  framePoints: Vec3[];                                             // input to fitCameraToPoints
  extent: Extent;                                                  // street extent, still used by pickup and overlay code
};
```

`BuildingSpec` is `{ id; sub; ring; rawHeight; height; cap; colour; areaM2; segments }`. `buildSceneData(maze, city)` is a pure function of the maze, its seed and the validated city, and returns the same buffers byte for byte on every run.

## Error Handling

| Failure | Behaviour |
| --- | --- |
| Fetch: network error, HTTP error, timeout, invalid JSON, empty response, no usable ways, write error | One `stderr` line, no file written or renamed, existing Buildings_File untouched, non-zero exit (Requirement 1.7) |
| Fetch: a way is open, has under 4 points, or lies outside the bbox | Skipped, counted in a stats line, not an error |
| Buildings file missing for the Stage | No glob entry, no request, `city = null`. Streets, slab and trees only. No console output (Requirement 2.7, 13.1) |
| File present but request fails, JSON unparseable, schema wrong, `bbox` mismatch | `loadCityFile` returns `null` silently. Same fallback (Requirement 2.7, 13.5) |
| A footprint is degenerate, self-intersecting or under 12 m² | Dropped by the loader |
| Clipping leaves under 12 m² or under 40% of the original, or leaves a hole | Dropped |
| Footprint count so large the window table exceeds 1M windows | The first 1M windows get flags, the rest are dark |
| Slab outline grid yields several outer components | Deterministic bridge of the two largest |
| Slab outline would self-intersect after simplification | Tolerance halves (up to 4 times), then the raw contour is used |
| Budget ladder exhausted | Task stops and reports; caps stay at 80 calls and 250,000 triangles (Requirement 14.3) |
| Bundle over 250 KB after the clipping dependency | Task stops and reports; budget stays (Requirement 16.3) |
| WebGL2 missing | Renderer_3D already falls back to Renderer_2D (Spec A) |
| Production build | The hook is not built (development-only); nothing in production changes |
| Hook code found in any built chunk | Task 16.4 fails; move the import so only the hook imports the frame-check modules and only behind `import.meta.env.DEV`. The budget is not raised |
| A frame-check class has under 200 pixels | The check fails as inconclusive, never passes |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Prework and reflection merged these groups: the clipping criteria 3.1, 3.3 and 3.5 into one property; the viewport and pitch criteria into one camera property; the Band B numeric, saturation and hue criteria into one environment property; the bloom-set audit criteria 11.1 and 11.4 into one property; and all determinism criteria into one. Criteria that only the browser can decide (7.2, 7.3, 9.8, 10.2, 11.3 at frame level) are covered by the Frame_Checks and by the CPU mirror properties.

### Property 1: Building query selectors

For any valid bounding box, `buildBuildingsQuery(bbox)` contains the selectors for `building`, `leisure=park`, `landuse=grass` and `leisure=plaza`, the same formatted bounding box as the street query, and `out geom`.

**Validates: Requirements 1.1**

### Property 2: Buildings file is stable, projected and written alone

For any Overpass response built from ways inside a bounding box, `buildBuildingsJson` produces the same text for every permutation of the elements. Every stored vertex equals `makeProjection(bbox).project(lat, lon)`. The ids in each list are ascending. The file carries the attribution and licence text. A run in `buildings` mode calls `writeFile` and `rename` only for `maze/presets/<id>.buildings.json` (and its `.tmp`), and never for the street file.

**Validates: Requirements 1.2, 1.3, 1.4, 1.5, 1.6**

### Property 3: A failed fetch changes nothing

For any failure of the building request (HTTP status, network error, timeout, invalid JSON, empty `elements`, no usable ways, write error), `runFetchBuildings` returns a non-zero code, calls neither `writeFile` nor `rename` for an existing Buildings_File, and writes one `stderr` line. The global `fetch` is never called.

**Validates: Requirements 1.7, 1.9**

### Property 4: Loader keeps only valid footprints and falls back silently

For any list of rings that includes degenerate, self-intersecting and tiny ones, `validateCity` keeps only rings with at least 3 distinct vertices, a non-zero simple area and area of at least 12 m². For any corruption of a valid file (truncation, wrong types, missing fields, a different bbox) or a missing file, loading returns `null` without throwing or logging, and `buildSceneData(maze, null)` still produces streets, a slab and trees and no building geometry.

**Validates: Requirements 2.3, 2.7, 12.8, 13.1, 13.3, 13.5**

### Property 5: Heights follow the tag rules

For any footprint and any seed, the raw height is the `height` tag if present, otherwise `3.5 × building:levels` if present, otherwise an integer from 8 to 18 that is the same on every call for the same seed and index.

**Validates: Requirements 2.4, 2.5, 2.6**

### Property 6: Clipped footprints stay out of the streets

For any footprint, park or plaza and any corridor set, every output ring has no vertex inside a corridor shape (distance to the nearest centreline at least `CORRIDOR_REACH_M` minus 1e-6) and no edge midpoint inside one. A footprint is kept if and only if its clipped area is at least 12 m² and at least 40% of the original.

**Validates: Requirements 3.1, 3.2, 3.3, 3.5**

### Property 7: Wall segments are bounded and well formed

For any simple ring and any facade level, the number of triangles per wall segment is at most 12 and does not increase from F0 to F1 to F2. The wall segment count equals the ring edge count, the roof cap has `n - 2` triangles, all roof cap vertices share one height, every normal has length 1 within 1e-6, and every index is in range.

**Validates: Requirements 4.1, 4.4, 4.5, 4.7**

### Property 8: Draw calls do not grow with content

For any building count and any tree count, the number of meshes and the modelled draw calls at each tier are the same, and the trees use at most 2 meshes.

**Validates: Requirements 4.6, 12.5, 14.6**

### Property 9: No street point is hidden and order is kept where uncapped

For any footprint set, corridor set, any viewport (the five Test_Viewports and random viewports from 960×540 to 2560×1440) and any idle-drift variant of the fitted camera, after scaling no centreline sample or junction is hidden by any building (exact segment-versus-prism test from the sample to the camera position). Every scaled height is at most its raw height, at most `MAX_HEIGHT` and at most its cap. For any building whose occlusion shadow at `MAX_HEIGHT` contains no centreline sample or junction in any pose of `CAP_POSES`, the scaled height equals `min(raw, MAX_HEIGHT)`. For any two buildings with neither capped, the order of raw heights is the order of scaled heights.

**Validates: Requirements 4.2, 4.3**

### Property 10: Baked walls are lighter at the roof

For any building and any wall column, the baked vertex luminance is non-decreasing from the base vertex to the top vertex.

**Validates: Requirements 4.8**

### Property 11: Facades are palette-coloured, deterministic and sparsely lit

For any seed and footprint index, the wall base colour is one of the three Gaslamp_Palette building colours and is identical on repeat calls. For any building, the lit-window set is identical on repeat calls, every segment has `floor(length / 2) × floor(height / 3)` windows, the lit share is within `[0.15, 0.45)` of that building's windows, and a building under 40 m² has no lit window.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 10.5**

### Property 12: The slab outline contains the city and is simple

For any set of street points and footprint vertices (including no footprints), `slabOutline` returns a simple polygon that contains every input point, has every input point at least `SLAB_MARGIN_M` minus the grid tolerance from its boundary, and uses one margin value between 15 and 25.

**Validates: Requirements 6.1, 6.5, 6.6, 6.10**

### Property 13: The deck covers the outline and nothing lies beyond it

For any outline, the deck top and bevel triangles cover the polygon area within tolerance, the side spans 4 m below the top, and every ground-class vertex of the scene lies inside the outline grown by the bevel width. No mesh extends past the outline as a square plate.

**Validates: Requirements 6.2, 7.4**

### Property 14: Mist and fog never hide the play area

For any extent and camera distance, the fog factor at every point inside the slab outline is at most `FOG_AT_FAR_CORNER`, and the outermost mist vertices have the background colour with zero alpha.

**Validates: Requirements 7.1, 7.5**

### Property 15: The camera frames the slab and every street

For any outline, any building set and any Test_Viewport, the fitted pose has tilt 35°, every outline point and every roof point (at any height up to `MAX_HEIGHT`) projects inside the usable rectangle (including idle-drift variants) with the side margin at least 2% of the width plus 2 px, and every street point lies inside the rectangle and below the 84 px HUD band.

**Validates: Requirements 7.3, 8.1, 8.2, 8.4**

### Property 16: Streets have the full cross-section on both sides

For any corridor, asphalt, kerb and sidewalk strips exist on both sides at the lateral offsets and heights in the Streets table, the street meshes carry a deterministic `color` attribute, and the scene has no `edgeGlow` mesh.

**Validates: Requirements 9.1, 9.5, 9.7**

### Property 17: Markings and crosswalks follow their length rules

For any maze, lane dashes appear only on corridor stretches longer than 12 m and lie on the centreline, and a crosswalk exists on an arm at a junction of degree 3 or more if and only if the arm is at least 12 m long.

**Validates: Requirements 9.2, 9.3**

### Property 18: The environment stays inside Band B

For any seed, building index and Environment class, the base colour has HSL saturation at most 0.40 and hue outside 240° to 300°, and the shaded luminance under the key light (up-facing for ground-like classes, south-facing for walls) lies inside that class's Band B range. The rendered colour's hue is also outside 240° to 300°. The wall luminance is at least `wallOverGroundCpuMin` times the asphalt luminance, and the kerb luminance is at least `kerbOverGroundCpuMin` times it. The band itself is consistent: `BAND_B.wall.min` is at least 2 times `BAND_B.asphalt.max`, so Requirement 10.2 holds at the band edges.

**Validates: Requirements 5.5, 9.6, 10.3, 10.4, 10.6**

### Property 19: Actors stay brightest

For any Actor body colour and any Environment luminance inside Band B, the Luminance_Ratio against that environment is at least 3, and the Actor's rendered luminance exceeds the highest Band B value of any class.

**Validates: Requirements 10.7, 10.8**

### Property 20: Only windows glow

For any scene built from any maze and city (or none), no object carrying the `BLOOM` bit is an asphalt, wall (the full `walls` mesh), kerb, sidewalk, deck, park, plaza, tree or mist mesh. The windows reach bloom only through the `OCCLUDER` mesh `wallsLow` and its `uBloomOnly` path, scaled by a gain of at most 1.

**Validates: Requirements 11.1, 11.2, 11.4**

### Property 21: Trees are placed deterministically and clear of streets and buildings

For any maze, city and seed, the tree positions are identical on repeat calls, no tree lies within `TREE_EXCLUDE_REACH_M` (= `KERB_OUTER_M`, 12.4 m) of a centreline or inside a footprint, every tree is on a sidewalk band or inside a park, and the tree set for a smaller `treeScale` is a subset of the set for a larger one. With no city, trees are still placed along the streets.

**Validates: Requirements 12.3, 12.4, 12.8**

### Property 22: Reduce_Motion freezes the new animation

For any tick and index, `treeSway` and the lamp flicker functions return one constant when Reduce_Motion is on.

**Validates: Requirements 12.6, 17.3**

### Property 23: The lever ladder is ordered and the caps are fixed

For any building, segment, street and tree counts, `chooseLevers` returns the first setting on the ladder (F0, F1, F2, then trees 1.0, 0.5, 0.25, 0, then footprint keep 1.0 down to 0.5) whose High cost is within 80 calls and 250,000 triangles. The modelled triangles never increase along the ladder. If no setting fits it returns `ok: false`. `FRAME_BUDGET` equals `{ calls: 80, triangles: 250000 }`. The category split sums to the total.

**Validates: Requirements 14.1, 14.2, 14.3, 15.1**

### Property 24: The same inputs give the same city

For any maze, seed and validated city, two builds of `buildSceneData` produce identical buffers (walls, roofs, windows, deck, outline, mist, street detail, trees, baked colours and frame points), and clipping, heights and the outline are identical on repeat calls.

**Validates: Requirements 2.8, 3.4, 6.8, 17.1, 17.2**

### Property 25: Frame metrics are exact

For any synthetic frame with known class luminances and any class layout, `measureFrame` returns the exact class means, the wall-over-ground and kerb-over-ground ratios, the bloom share and the per-Actor ratio. It reports FC3 as failed if and only if any ring pixel is not `sky` or `mist`. It fails a check whose class has under 200 pixels. Edge pixels (3×3 neighbourhood of mixed classes) never count toward a class.

**Validates: Requirements 18.2**

## Testing Strategy

Property tests use fast-check with at least 100 runs and the tag `Feature: visual-city-shape, Property N: <text>`. The commands are `npm test` and `npm run test:prop`. Tests run in plain Node with no GL context. Scene graphs, geometry, uniforms and textures are built by Three.js without a context, and the Pipeline passes are stubs that record calls, as in Spec A.

### Property tests

One file per group, mirroring the module folders: `tests/maze/buildings-file.prop.test.ts` (1 to 3), `tests/game/render3d/city/loader.prop.test.ts` (4, 5), `clip.prop.test.ts` (6), `facade.prop.test.ts` (7, 10, 11), `heights.prop.test.ts` (9), `slab.prop.test.ts` (12 to 14), `camera-city.prop.test.ts` (15), `street-detail.prop.test.ts` (16, 17), `environment-band.prop.test.ts` (18, 19), `bloom-set.prop.test.ts` (20), `trees.prop.test.ts` (21, 22), `budget-model.prop.test.ts` (8, 23), `determinism-city.prop.test.ts` (24), `tests/game/render3d/frame-check/metrics.prop.test.ts` (25).

Generators: random simple polygons (star-shaped around a centre with sorted angles, so they are simple by construction), plus a degenerate generator (repeated vertices, bow-ties, slivers); random corridor networks from the existing `buildSyntheticMaze`; random Overpass responses built from those polygons projected back with `unproject`.

### Example tests

- Fetch flow order (street request first, then building request, in `both` mode) and the `--only` parser.
- Fixture round trip: the fixture gives the expected counts (buildings, green, plaza, skipped).
- Source scans: no Overpass URL under `game/`; no `Math.random` in `game/render3d` (the existing scan covers new files); no `EDGE_GLOW_3D`, `edgeGlow`, `setbackMask` or `groupFootprints` anywhere; the building glob uses `?url`.
- Scene audits at each tier: deck, kerbs, sidewalks, crosswalks and walls present in all three; trees absent in Low; window table absent in Low.
- Bevel and slab side example (ring heights and colour set) on one outline.
- Texture audit extended to the new materials (generated textures only, no image source).
- Wolfy colour `#bd7f40` and the Actor triangle totals unchanged (Requirement 19.1, 15.3).
- Attribution label and README scan (Requirement 19.2).
- Budget test: High, Medium and Low on the Gaslamp Stage, with the real caps, using the Spec A `pass-cost.ts` support (Requirement 14.5).

### Real-data tests (skip with a visible reason until the file is committed)

Using `tests/support/gaslamp-buildings.ts`: no clipped footprint intersects a corridor (3.6), the occlusion test at all five Test_Viewports (4.3), the outline area is at most 92% of its bounding box (6.7), the Greyscale_Test with buildings at 1536×864 and 1920×1080 (10.9), and the pass-cost totals. The task list must include Claude's gate item to run the fetch and confirm none of these is skipped.

### Updated Spec A tests (Requirement 10.1, 13.4)

`contrast.test.ts`, the Greyscale_Test, `bake-apply.test.ts`, `lighting.test.ts` (key direction, light count still at most 2), `world-pipeline.test.ts`, `camera.prop.test.ts` (new framing and fill), `readability-occlusion.prop.test.ts` (real footprints), `scene-budget.test.ts` (new draw-call and triangle model), `buildings.prop.test.ts` and `footprints.prop.test.ts` (synthetic grid tests removed or rewritten for the new modules). `TEST_VIEWPORTS` gains 1920×1080 explicitly as the fifth entry and keeps 1536×864.

### Manual checks by Claude (recorded with the check and the numbers)

1. Run `npm run fetch:buildings` once and commit `maze/presets/gaslamp.buildings.json`; confirm `git diff` shows `gaslamp.json` unchanged.
2. Frame_Checks FC1 to FC5 at 1536×864 and 1920×1080 at each tier, through `window.__frameCheck.run()`, with the JSON pasted in the usage log.
3. Screenshots of the new frame next to the Spec A frame.
4. `npm run build`, `npm run check:bundle`, and a clean `npm ci` in Docker after the clipping dependency is added.
5. Frame-time p95 at the automatically chosen tier at both viewports.

## Decisions

| # | Decision | Reason |
| --- | --- | --- |
| 1 | `--only streets\|buildings\|both` on the fetch script; Claude runs `npm run fetch:buildings` | Requirements 1.2 and 1.3 cannot both hold for a run that also rewrites the street preset |
| 2 | No `fetchTime` in the Buildings_File, `osmBase` instead | Byte-identical output for the same response (Requirement 1.6) |
| 3 | Building file loaded as a hashed static asset with a same-origin `fetch` | Keeps the data out of the JS bundle (Requirement 2.2). The eager `?raw` glob used for the street file would put it in the bundle |
| 4 | `polygon-clipping` for footprint difference, run only against nearby corridor shapes | Hand-rolled concave clipping is the highest-risk code; the library is pure JS and deterministic |
| 5 | Occlusion targets are corridor centrelines. The cap comes from the camera's view direction over `CAP_POSES` (five viewports by ten drift variants), not from a worst-case angle in all directions | Woody, Monsters and treats are on centrelines; an asphalt-edge target would cap flush buildings near 1.7 m. Only buildings on the camera side of a street are lowered |
| 6 | Per-building `min(raw, cap, MAX_HEIGHT)` scaling, weak order for capped pairs. The camera fit uses roofs at `MAX_HEIGHT`, so the pose never depends on the caps | A global scale flattens the whole skyline to its tightest building. Fitting to scaled roofs would make caps and pose depend on each other |
| 7 | `wallsLow` and `roofsLow` for the AO and bloom passes | Avoids drawing the full facade three times in High |
| 8 | Key light direction moves to the camera side; the moon mesh stays north | South-facing walls must receive key light (Requirement 5.5). No shadows exist, so the mismatch is not visible |
| 9 | Hemisphere sky colour changes from violet to blue-grey | A violet fill makes everything lavender whatever the albedo |
| 10 | Slab outline from a distance-field contour at the margin | Contains every point by construction, concave, simple, deterministic, no clipping dependency |
| 11 | Frame_Checks run inside the page from an ID render and `readPixels` | Exact pixel classes without a PNG decoder or a new dev dependency; same pattern as Spec A's manual check |
| 12 | Lit windows from an R8 data texture | Real segment lengths need more than 20 bits |
| 13 | Levers are chosen at development time and checked in | Every player sees the same city; the budget test can assert it |
| 14 | `slabTop` gets a band of 0.02 to 0.05 | The requirements do not name the slab surface; Forest may change it |
| 15 | Wall band is 0.08 to 0.16 | `0.08 = 2 × asphalt.max`, so the 2× rule of Requirement 10.2 holds at the band edges (Forest, 2026-11-14) |
| 16 | The frame-check hook is a lazy chunk, loaded in development builds, never in the entry or `render3d` chunk (superseded by 17 for the `?framecheck=1` part) | Keeps measuring code out of the production path and inside the 250 KB budget (Forest, 2026-11-14) |
| 17 | The frame-check hook is development-only behind `import.meta.env.DEV`. No `?framecheck=1` production path, so no hook chunk in `dist` | The bundle was 250.2 KB with no hook, and `check:bundle` counts every chunk (Claude, 2026-11-14, task 14.4 stop). No facade code is moved to a lazy chunk and the budget is not raised |

## Open Questions for Forest

Questions 1 to 15 were closed by Forest on 2026-11-14 with the resolutions below. Question 16 is new and open.

1. **Value-band numbers (Requirement 10.3). Closed by Forest on 2026-11-14.** Accepted as proposed, with one correction: the wall band is 0.08 to 0.16 (not 0.06), so walls stay at least 2× asphalt at the band edges too. `BAND_B` holds the numbers. The CPU targets (2.5× and 1.5×) stay stricter than the frame floors (2.0× and 1.3×) on purpose.
2. **Parks and plazas colours (Requirement 12.1). Closed by Forest on 2026-11-14.** `GREEN` and `PLAZA` as proposed.
3. **Tree density (Requirement 12.3). Closed by Forest on 2026-11-14.** Spacing 24 m on both sides, none within 14 m of a junction. The ladder thins trees before dropping footprints.
4. **Footprint drop threshold (Requirement 3.2). Closed by Forest on 2026-11-14.** 12 m² and 40% as written.
5. **Unknown-height buildings (Requirement 2.6). Closed by Forest on 2026-11-14.** Seeded 8 to 18 m, then capped by the occlusion rule.
6. **Slab margin (Requirement 6.1). Closed by Forest on 2026-11-14.** 20 m.
7. **Fetch modes. Closed by Forest on 2026-11-14.** Claude runs `npm run fetch:buildings` once. The agent never runs a fetch.
8. **Building heights under the occlusion rule (flat skyline). Closed by Forest on 2026-11-14.** The camera is fixed (55° pitch, fixed yaw plus the small drift in `camera.ts`). Each building is capped only by the street it can hide along the camera's view direction, including the drift range. There is no worst-case cap in all directions. A building whose occlusion shadow falls on no street centreline keeps its OSM or seeded height, up to `MAX_HEIGHT`. Requirement 4's occlusion rule stays the test. See Heights and the occlusion rule.
9. **Reading of Requirement 6.7. Closed by Forest on 2026-11-14.** The rectangle is the bounding box of the outline itself.
10. **Streets wider than the narrowest class (Requirement 12.3). Closed by Forest on 2026-11-14.** Every corridor qualifies for trees.
11. **Key light direction. Closed by Forest on 2026-11-14.** The visible moon stays north while the light comes from the camera side.
12. **Footprint count assumption. Closed by Forest on 2026-11-14.** The estimates assume 220 footprints. If the real file has many more and the ladder runs out, the task stops and reports.
13. **Trees on sidewalks (Requirement 12.4). Closed by Forest on 2026-11-14.** Trees stand outside the carriageway plus kerbs (originally the 11 m reading; now `KERB_OUTER_M`, 12.4 m). Street trees at 12.7 m are allowed.
14. **Run-time fetch of the building file (Requirements 1.11, 2.1, 19.4). Closed by Forest on 2026-11-14.** The Buildings_File is a same-origin static asset. Requirement 19.4 means no Overpass or other external request at run time.
15. **Bundle risk. Closed by Forest on 2026-11-14.** `polygon-clipping` at an exact pinned version is accepted, and Claude runs the Docker `npm ci` check afterwards. The frame-check hook loads only in development builds (`import.meta.env.DEV`), as a lazy chunk, and is not in any production chunk (the `?framecheck=1` production path was dropped, decision 17). If the bundle is still over 250 KB gzip, the task stops and reports. The budget does not move.
16. **`MAX_HEIGHT` value (new, open).** Corrections A to C name `MAX_HEIGHT` as the ceiling for building heights but give no number. Kiro proposes 30 m as a named constant in `city/max-height.ts`, and the camera fit includes roofs at that height. A lower value zooms the camera in a little and flattens the tallest OSM buildings. Forest may tune it after playing.

## Measured results

To be filled by the tasks. Each entry records the command or check used.

### Baseline (task 1.1)

Run on 2026-11-14 before any change, in the Windows PowerShell shell.

| Check | Result |
| --- | --- |
| `npm test` (before) | 255 test files passed (255), 1779 tests passed (1779). No failure, no skipped file. Duration 47.2 s. |
| `npx tsc --noEmit` (before) | Exit code 0, no output. No pre-existing TypeScript error. |
| `npm test` (after adding the fifth viewport) | 255 test files passed (255), 1783 tests passed (1783). Duration 43.6 s. The four extra tests are the per-viewport tests that now run for the fifth entry. |
| `npx tsc --noEmit` (after) | Exit code 0, no output. |

Change: `TEST_VIEWPORTS` in `tests/support/test-viewports.ts` now has five entries (1280×720, 1920×1080, 1080×1729, 1536×864, 1920×1080). 1536×864 is kept. The fifth entry repeats the second, as the spec lists it explicitly. `FROZEN_MONSTER_ANCHORS` gained a fifth row equal to the second row, because `anchors.test.ts` indexes it by viewport. No test hard-coded the viewport count, so no other test changed.

### Triangle split (task: measure, Gaslamp, per tier)

Measured by `tests/game/render3d/pipeline/triangle-split.test.ts` (run `npx vitest run tests/game/render3d/pipeline/triangle-split.test.ts`, output lines start `TRIANGLE-SPLIT`), on the current scene with Woody, four Monsters, all pickups, Actor_Discs, lamp pools and contact blobs. Thousands of triangles, per pass. The three scene passes use the same layer masks as `pass-cost.ts` (GTAO normal render on `AO`, bloom emitter render on `BLOOM | OCCLUDER`). Task 2.1 measures the OLD city, so the buildings, streets and slab rows are the old synthetic city and the trees row is "not built yet". "Actors" is the five rigs only (descendants of Woody's and the Monsters' root). "Other" is everything else drawn: bones and pumpkins, lamps, sky, stars, moon, bats, ground discs, lamp pools, contact blobs. The slab row is the old ground plane (2 triangles, below 0.1k). The totals match `passCost` exactly (a test asserts it).

| Category (old city) | High main / GTAO / bloom (sum) | Medium main / bloom (sum) | Low main | High calls main / GTAO / bloom |
| --- | --- | --- | --- | --- |
| buildings (old walls, roofs) | 6.8 / 6.2 / 6.8 (19.7) | 6.8 / 6.8 (13.5) | 6.8 | 2 / 1 / 2 |
| streets (old asphalt, sidewalk, edgeGlow) | 9.5 / 8.4 / 0 (17.9) | 9.5 / 0 (9.5) | 9.5 | 3 / 2 / 0 |
| slab (old ground plane) | <0.1 / <0.1 / 0 | <0.1 / 0 | <0.1 | 1 / 1 / 0 |
| trees (not built yet) | 0 | 0 | 0 | 0 |
| actors | 15.9 / 8.1 / 1.2 (25.2) | 15.9 / 1.2 (17.1) | 15.9 | 14 / 5 / 4 |
| other | 146.4 / 10.8 / 19.9 (177.2) | 146.6 / 19.9 (166.6) | 146.6 | 11 / 3 / 3 |
| fixed full-screen passes | 21 triangles | 17 | 2 | 20 calls |
| **Total** | **239,981 triangles, 72 calls** | **206,634, 57 calls** | **178,699, 33 calls** | |

Comparison with the design estimates: Actors measure 25.2k in High (main 15.9k, GTAO 8.1k, bloom 1.2k), against the estimate of 9.3k. Other measures 177.2k against 196.7k. Actors plus other is 202.4k in High, against the estimate of 206.0k, so the combined fixed base is 3.6k lower than assumed and the room for the new city is slightly larger than the estimate (the split between the two rows differs, because the estimate counted part of the rig cost under "other"). The High total of 239,981 matches Spec A's measurement. The old city (buildings, streets, slab) costs 37.6k in High, against the estimate of 43.1k for the removed old city (16.3 + 11.0 + 6.8 + ground and glow strip). The new city must fit in 250,000 - (202.4 + 0.02) = about 47.6k in High, against the estimate of 64.3k for the new city at F0 with trees 1.0 (25.0 + 20.3 + 5.9 + 9.4 + 3.6 from the quads and rounding; the estimate table sums to 266.7k - 196.7k - 9.3k = 60.7k). The room is about 47.6k, so the lever ladder will be needed, as the design expects. Flagged for task 2.4.

Chosen `DETAIL` (facade, treeScale, footprintKeep): F0, 1, 1 (measured on the real footprints in task 17.2, see "Lever ladder on the built scene"). The old-city numbers in this section are task 2.1's and stay as the baseline.

### Estimated ladder check (task 2.4)

Run with `npx vitest run tests/game/render3d/city/budget-ladder-check.test.ts` (output lines start `LADDER-CHECK`). `chooseLevers` on the design's assumed counts (220 footprints, 1,650 segments, 1,210 roof-cap triangles, 360 trees) and on the real Gaslamp street counts (260 polyline segments, 38 junctions, read from the maze, buildings and trees still the estimate) both return `ok: true` with `{ facade: 2, treeScale: 0.5, footprintKeep: 1 }`. The two results are identical because the estimate already used the real street counts. No stop was needed and no cap was changed. This table is the estimate, kept for comparison. The real-footprint numbers are in "Lever ladder on the built scene" (task 17.2). The built scene fits at F0 (see the next section).

| Tier | Triangles (margin to 250,000) | Calls (margin to 80) | buildings / streets / slab / trees / actors / other (triangles) |
| --- | --- | --- | --- |
| High | 245,581 (4,419) | 74 (6) | 12,320 / 20,328 / 5,900 / 4,680 / 25,156 / 177,176 (fixed 21) |
| Medium | 214,437 (35,563) | 59 (21) | 9,020 / 13,784 / 3,300 / 4,680 / 17,080 / 166,556 (fixed 17) |
| Low | 184,068 (65,932) | 34 (46) | 4,510 / 13,784 / 3,300 / 0 / 15,864 / 146,608 (fixed 2) |

### Lever ladder on the built scene (tasks 14.3 and 17.2)

Re-measured in task 17.2 on the real `maze/presets/gaslamp.buildings.json` (read from disk, no network). The 14.3 fixture numbers are replaced. Measured by `npx vitest run tests/game/render3d/pipeline/triangle-split.test.ts` (lines start `TRIANGLE-SPLIT`), which counts every pass (main, GTAO normal render, bloom emitter render, full-screen passes, vignette) with Woody, four Monsters, all pickups and the Actor_Discs, and now asserts the fixed caps. `scene-budget.test.ts` asserts the same per tier.

**Chosen `DETAIL` = `{ facade: 0, treeScale: 1, footprintKeep: 1 }`** (checked in as `game/render3d/city/detail-config.ts`, applied in `scene-data.ts`; the PROVISIONAL mark is removed). The first rung of the fixed ladder (F0, all trees, all footprints) fits every cap at all three tiers on the built scene, so the walk stopped there and no lever was pulled. No cap was raised and no stop was needed. Numbers were re-measured from scratch in this run (the figures left by the cancelled run were discarded; the measurement reproduced them for the chosen rung). Later rungs were not measured because the first rung fits. The pure model `chooseLevers` is an estimate; the built-scene measurement is what the caps are checked against.

Real-city counts at the chosen `DETAIL` (F0), measured by a temporary Vitest file (deleted after the run) that called `validateCity`, `clipAll`, `buildCity` and `buildScene` on the real file:

| Quantity | Real value |
| --- | --- |
| Footprints in the file / valid after `validateCity` / after clipping | 174 / 173 / 173 (plus 3 green areas, 0 plazas) |
| Wall segments (`windowSegments` entries / entries with length above 0) | 2,273 / 1,409 |
| Trees (Street_Corridor trees inside the outline, treeScale 1) | 158 (4,108 triangles) |
| Windows (table) / lit | 37,443 / 11,376 |
| Median capped height (scaled height) | 14 m (median raw height 14 m; 9 buildings are lowered by a cap; median cap 21.2 m) |
| Slab outline area / own bounding rectangle / ratio | 368,108.9 m² / 430,794.1 m² / 0.8545 (limit 0.92) |
| Roof indices (triangles, F0 includes the ring) | 1,927 |

Ladder walk on the built scene (Woody, four Monsters, all pickups, Actor_Discs, every pass including GTAO and bloom), triangles / calls:

| Setting (facade, treeScale, footprintKeep) | High | Medium | Low | Fits both caps at every tier? |
| --- | --- | --- | --- | --- |
| F0, 1, 1 (chosen, first rung) | 245,689 / 74 | 218,157 / 59 | 193,097 / 35 | yes |

Per-pass triangles at the chosen setting (exact, from `TRIANGLE-SPLIT` output; calls in brackets):

| High | main | GTAO normal render | bloom emitter render | fixed |
| --- | --- | --- | --- | --- |
| buildings | 14,927 (2) | 2,818 (1) | 3,881 (2) | |
| streets | 10,012 (3) | 4,886 (2) | 0 | |
| slab | 1,576 (2) | 1,128 (1) | 0 | |
| trees | 4,108 (1) | 0 | 0 | |
| actors | 15,864 (14) | 8,076 (5) | 1,216 (4) | |
| other | 146,392 (11) | 10,836 (3) | 19,948 (3) | |
| fixed full-screen (GTAO, bloom, blend, output, vignette) | | | | 21 tris, 20 calls |

| Medium | main | bloom emitter render | fixed |
| --- | --- | --- | --- |
| buildings | 14,927 (2) | 3,881 (2) | |
| streets | 10,012 (3) | 0 | |
| slab | 1,576 (2) | 0 | |
| trees | 4,108 (1) | 0 | |
| actors | 15,864 (14) | 1,216 (4) | |
| other | 146,608 (12) | 19,948 (3) | |
| fixed full-screen | | | 17 tris, 16 calls |

| Low | main | fixed |
| --- | --- | --- |
| buildings | 14,927 (2) | |
| streets | 10,012 (3) | |
| slab | 1,576 (2) | |
| trees | 4,108 (1) | |
| actors | 15,864 (14) | |
| other | 146,608 (12) | |
| fixed (vignette) | | 2 tris, 1 call |

Triangle_Split at the chosen setting (triangles, sum of all passes; calls per pass main / GTAO / bloom):

| Category | High (sum) | Medium | Low | High calls |
| --- | --- | --- | --- | --- |
| buildings | 21,626 (14,927 / 2,818 / 3,881) | 18,808 | 14,927 | 2 / 1 / 2 |
| streets | 14,898 (10,012 / 4,886 / 0) | 10,012 | 10,012 | 3 / 2 / 0 |
| slab (deck, mist) | 2,704 (1,576 / 1,128 / 0) | 1,576 | 1,576 | 2 / 1 / 0 |
| trees | 4,108 (main only) | 4,108 | 4,108 | 1 / 0 / 0 |
| actors (unchanged) | 25,156 | 17,080 | 15,864 | 14 / 5 / 4 |
| other | 177,176 | 166,556 | 146,608 | 11 / 3 / 3 |
| fixed full-screen | 21 | 17 | 2 | 20 |
| **Total** | **245,689 (margin 4,311), 74 calls (margin 6)** | **218,157 (31,843), 59 (21)** | **193,097 (56,903), 35 (45)** | |

Margins to the caps (250,000 triangles, 80 calls): High 4,311 / 6, Medium 31,843 / 21, Low 56,903 / 45. The High triangle margin is thin. Actor triangle totals are unchanged (25,156 High).

### Bundle size (`npm run build`, `npm run check:bundle`)

Before this spec: 229.7 KB (margin 20.3 KB). After the clipping dependency (task 5.2):

- **Real build today (`npm run build`, `npm run check:bundle`, no game code imports `polygon-clipping` yet):** 229.7 KB gzip (entry 55.0 KB, render3d chunk 174.7 KB). The installed dependency adds nothing until it is imported.
- **Cost of `polygon-clipping` 0.15.7 (scratch measurement):** a temporary `import polygonClippingScratch from "polygon-clipping"` plus one use of `.difference` was added to `game/main.ts`, then `npm run build` and `npm run check:bundle` were run, then the lines were removed. Result: 238.2 KB gzip (entry 63.5 KB, render3d chunk unchanged at 174.7 KB). The library costs about 8.5 KB gzip, below the design's 10 to 14 KB estimate. The scratch import bundled all of the default export, so it is an upper bound for a `difference`-only import from the default export. Real wiring may land in a different chunk, but the sum is what counts.
- **Projected total with the library: about 238.2 KB, margin 11.8 KB under the 250 KB budget.** Not over budget, so no stop. Budget unchanged. The remaining 11.8 KB must cover all other new code in tasks 6 to 16 (loader, city modules, frame-check hook chunk estimated at 2 to 3 KB), which is a tight margin. Tasks 14.4 and 16.4 measure again.
- The Docker `npm ci` and `npm test` check was not run by the agent. It is Claude's item.

After the scene work (task 14.4):

- **First measurement: over budget.** `npm run build` (exit 0) then `npm run check:bundle` (exit 1): entry `index-DRD-6gY3.js` 55.2 KB gzip (56.25 KB by Vite), `render3d-B1r4gxex.js` 195.0 KB gzip (201.25 KB by Vite), total 250.2 KB gzip, 256,207 bytes against the 256,000-byte budget, so 207 bytes over. The `gaslamp.buildings` JSON asset (10.44 KB gzip) is not JavaScript and is not counted. Change since task 5.2: render3d chunk +20.3 KB (174.7 to 195.0 KB), entry unchanged at about 55 KB. Budget not raised.
- **Dead-code pass (Claude's decision 1).** Rolldown already drops unused exports, so the synthetic-city code (`setbackMask`, `groupFootprints`, `OCCLUSION_TAN`, `MAX_BUILDING_HEIGHT`, `EDGE_GLOW_3D`, Spec A `ENV_*`) was already gone from both source and bundle (a grep over `game/` finds none). A source-map attribution of the `render3d` chunk showed nothing else obviously unused. Moving `buildBuildingsJson` out of `maze/buildings-file.ts` was tried and gave a byte-identical chunk (it was already tree-shaken), so it was reverted. The one change kept: the footprint-rectangle path of the bake (`BakeZones.rects`, `triHitsBox`, the `rects` loop in `zoneBoxes`) was reachable but always empty, because the polygon distance replaced it in task 13.2. It is removed from `env-geometry.ts` and `bake-apply.ts`, and `env-geometry.test.ts` drops the `rects` argument and the "splits near a footprint rectangle" test (the lamp-zone tests still cover `subdivideForBake`).
- **`polygon-clipping` entry.** 0.15.7 ships one ESM file (`dist/polygon-clipping.esm.js`, only `export { index as default }`) and no `exports` map, so a named `import { difference }` has no target and there is no smaller entry. The default import in `clip.ts` stays. The bundler includes about 27 KB minified from `polygon-clipping`, `splaytree` and `robust-predicates` (about 8.5 KB gzip, see above).
- **Final measurement: within budget, almost no margin.** `npm run build` (exit 0) then `npm run check:bundle` (exit 0): entry `index-j0-YbEPg.js` 56,499 bytes gzip (55.2 KB), `render3d-CugyHAwi.js` 199,471 bytes gzip (194.8 KB), total 255,970 bytes = 250.0 KB against 256,000. **Margin 30 bytes.** The requested 3 KB headroom was not reached: no further dead code was found, and the only other ways to gain bytes are the ones Claude excluded (a lazy facade chunk, a higher budget) or removing features. Every later task that adds production code must stop and report if the sum goes over. Task 16.4 measures again; the hook is development-only (decision 17) and adds 0 bytes.

After the frame-check hook (task 16.4):

- **Bundle: within budget, 26 bytes of margin.** `npm run build` (exit 0) then `npm run check:bundle` (exit 0): entry `index-2bSkguyO.js` 56,502 bytes gzip (55.2 KB), `render3d-D8kqWMf3.js` 199,472 bytes gzip (194.8 KB), total 255,974 bytes = 250.0 KB against 256,000 (250 KB). **Margin 26 bytes** (4 bytes less than the 30 at task 14.4; entry +3, render3d +1). `check:bundle` prints only the 0.1 KB figures; the exact byte counts came from a read-only call of the script's own `readDist` and `checkBundle` functions (no file written). The hook is development-only and has no chunk in the production build (0 bytes). Vite's own report for the same build: entry 56.26 kB, render3d 201.01 kB (different gzip level, not the budget figure).
- **Hook strings in built chunks: none.** Search over `dist/assets` for `__frameCheck`, `measureFrame`, `MIN_CLASS_PIXELS` and `registerFrameCheckTarget`: no matches in any chunk. A control search for `WebGLRenderer` over the same folder did match in the `render3d` chunk, so the search covers the built files.

After task 17.2 (DETAIL unchanged, so no byte change from this task):

- `npm run build` (exit 0) then `npm run check:bundle` (exit 0): entry `index-WfdSeMsc.js` 56,502 bytes gzip, `render3d-D4Ly3KPC.js` 199,485 bytes gzip, **total 255,987 bytes against 256,000. Margin 13 bytes.** Exact bytes from a read-only call of `readDist` and `checkBundle` through `npx tsx -e` (no file written). The 24-byte figure carried into this task was out of date: the build as found already measured 13 bytes (render3d +13 over the task 16.4 figure of 199,472). This task changed no production file.

After task 17.3 (test-only task, no production file changed):

- `npm run build` (exit 0) then `npm run check:bundle` (exit 0): entry `index-WfdSeMsc.js` 56,502 bytes gzip, `render3d-D4Ly3KPC.js` 199,485 bytes gzip, **total 255,987 bytes against 256,000. Margin 13 bytes**, identical to task 17.2. Exact bytes from a read-only call of `readDist` and `checkBundle` through `npx tsx -e` (no file written).
- Greyscale_Test with the real `maze/presets/gaslamp.buildings.json` (validated through `validateCity`, passed to `buildFrame`): all 5 Actors, junction and straight cells, tiers high/medium/low at 1536x864 and 1920x1080 (60 samples) read at least 3:1 and at least 0.30 mean luminance. Thresholds unchanged.

### Scene build time (Gaslamp, clip, heights, outline, bake)

Target at most 400 ms in total on the Reference_Machine:

Measured in task 14.4 on the development laptop (Windows, Node under Vitest, no GPU), with the real `maze/presets/gaslamp.buildings.json` read from disk (174 buildings in the file; no network), `DETAIL = { facade: 2, treeScale: 0.5, footprintKeep: 1 }`. A temporary Vitest file timed four consecutive runs in one process with `performance.now()` and was deleted afterwards (it is not in the repo, because the no-clock scan forbids `performance.now` only under `game/render3d`, and a timing assertion would be flaky). Milliseconds:

| Run | `clipAll` alone | `buildCity` (clip, slab outline, heights with 50 cap poses, facades, roofs, windows) | `buildSceneData` (all of it: `buildCity` plus streets, deck, mist, trees, lamps, stars, pickups) | `buildWorld` (meshes and bake) | Scene build total |
| --- | --- | --- | --- | --- | --- |
| 0 (cold, JIT not warm) | 87 | 261 | 342 | 73 | **415** |
| 1 | 58 | 280 | 285 | 41 | 327 |
| 2 | 53 | 280 | 297 | 29 | 326 |
| 3 | 50 | 271 | 328 | 46 | 373 |

Reading: the warm runs are 326 to 373 ms, under the 400 ms target. The first (cold) run is 415 ms, 15 ms over. The target is for the Reference_Machine, which this laptop is not guaranteed to match, and the numbers vary by about 45 ms between runs, so this is a pass on warm runs and a marginal miss on a cold run. The largest part is `buildCity` at 261 to 280 ms, of which clipping is 50 to 87 ms, so heights, facades and windows take about 200 ms. Nothing was optimised. The bake in `buildWorld` is 29 to 73 ms against its own 150 ms target.

Task 14.4 definition-of-done checks, run after the changes above: `npm test` exit 0 (275 files, 1959 tests passed), `npx tsc --noEmit` exit 0 (no output).

### F2 den disc on the slab (task 15.6)

Measured with `tests/game/render3d/city/slab-rendered-discs.test.ts` (a temporary `console.log` in the test, run with `npx vitest run <file> --silent=false --disable-console-intercept`, then removed). The test builds the real Gaslamp scene through `buildScene`, fits the camera the way `gl-renderer.ts` `refit` does (`fitCameraToPoints(framePoints, size, slabFitMargins(size), TILT_DEG)`, then `applyView`), and calls `updateScene` at round start (Woody at the puppy start, all four monsters in the den) and with Woody and the monsters placed on every junction, at 1920×1080, 1280×720 and 1080×1920. Disc centres and radii come from the `groundDiscs` instance matrices; pickup centres come from the `treats` and `powerUps` instance matrices, and each pickup's radius is the largest horizontal vertex distance of its geometry times the instance scale. 48 points on each circle are checked against `data.slab.outline`.

Step 1 findings:

| Check | Result |
| --- | --- |
| Den position (scene x, z) | (-288.91, 257.54): the west end of the street, as in the browser report |
| Den distance to the slab edge | 18.99 m with buildings, 19.02 m without (margin 20 m; the contour and simplify step lose about 1 m) |
| Den disc radius as drawn, before the fix | 17.5 m. The uncapped radius (`DISC_SCALE` × footprint × actor scale) is above the cap at every tested viewport, so the cap sets the drawn size. |
| Den disc clearance before the fix | 1.49 m with buildings, 1.53 m without. Inside the slab, but almost touching the edge |
| Scene-space conversion | Matches: `toScene` is (x, -y). The outline, the disc matrices and the 15.2 test all use the same conversion |
| `DISC_MAX_M` against the drawn scale | The 35 m cap is a diameter (`writeDisc` halves it), so the drawn radius is 17.5 m. The 15.2 test checked only centres (≥ 17.5 m from the edge) and checked the cap separately (17.5 ≤ 17.5). Together they allowed a clearance of 0, and the drawn clearance was 1.5 m. |
| Slab outline built before or without the den | The outline is built in `buildCity` from the street segments, plus footprint vertices when buildings are loaded. Den, disc and pickup positions are not separate inputs, but each one lies on a street segment, so the outline covers them by 20 m less the grid error. The outline is built once, before any frame. The disc size changes each frame and the outline never reads it. |
| Real disagreement with the browser | Not reproduced in Node. On the CPU, the rendered den disc stays inside the slab by 1.5 m at every tested viewport. The test does not reproduce a disc "half off" the slab. A 1.5 m gap next to the bevel (the deck top is inset 0.8 m and slopes down to the outline) can look like an overhang at play zoom. Whether the browser frame shows anything else, for example a stale dev-server module, has to be confirmed in the browser. |

Step 2 fix: there is now one shared source. `SLAB_MARGIN_M` moved to `game/render3d/readability.ts`, and `city/slab-outline.ts` imports and re-exports it. The disc cap is derived from it: `DISC_MAX_M = 2 × (SLAB_MARGIN_M − 7.5)` = 25 m (radius 12.5 m = margin − 6 m clearance − 1.5 m outline error). The renderer (`scene.ts` `writeActorDisc`) and the slab read the same constant. The single 20 m margin is unchanged and the outline is unchanged (still deterministic).

After the fix, the smallest clearance of any rendered circle (disc or pickup, all viewports and placements) to the slab edge is 6.45 m with buildings and 6.38 m without. The den clearance at round start is 6.49 m and 6.53 m. The test asserts ≥ 6 m. The 15.2 test (`slab-actors.test.ts`) still passes and is still valid, so it is kept.

Checks: `npm test` exit 0 (282 files, 1987 tests). `npx tsc --noEmit` exit 0. `npm run build` exit 0. `npm run check:bundle` exit 0: 255,976 bytes gzip against 256,000, margin 24 bytes (+2 bytes since task 16.4). The exact byte count came from a read-only call of the script's `readDist` and `checkBundle`. An earlier attempt imported `SLAB_MARGIN_M` from `slab-outline.ts` into `readability.ts`, which went 120 bytes over (256,120). It was replaced by the reverse import.

### L1 page block after reload (task 15.7)

Measured with a temporary Vitest file (deleted afterwards; `performance.now()`, three consecutive runs in one process, real `gaslamp.json` and `gaslamp.buildings.json` from disk, no network), `DETAIL = { facade: 0, treeScale: 1, footprintKeep: 1 }`. Milliseconds, run 0 (cold) / run 1 / run 2. "Before" is the code as found; "after" is with the slab distance-field fix.

| Stage | Before | After |
| --- | --- | --- |
| `loadCityFile` (parse) | 0.6 / 0.7 / 0.6 | 0.5 / 0.7 / 0.6 |
| `validateCity` | 3.3 / 0.5 / 0.8 | 3.0 / 0.5 / 0.5 |
| `clipAll` | 107 / 56 / 56 | 92 / 53 / 48 |
| `slabOutline` (distance field, contours, simplify) | 89 / 177 / 161 | 81 / 67 / 70 (final code, see note) |
| `framePoints` | 2.2 / 1.5 / 2.0 | 1.9 / 0.6 / 0.6 |
| `capPoses` (60 poses incl. drift) | 34 / 20 / 19 | 32 / 19 / 19 |
| `buildingCaps` | 62 / 43 / 45 | 55 / 44 / 47 |
| `buildWalls` / `buildRoofs` / `buildWindowTable` | 20 / 7 / 13; 9 / 3 / 9; 13 / 3 / 12 | 17 / 7 / 14; 8 / 3 / 10; 18 / 5 / 11 |
| `placeTrees` | 7.4 / 3.6 / 7.6 | 6.4 / 3.4 / 4.7 |
| `buildSceneData` (all pure data) | 350 / 284 / 305 | 228 / 190 / 188 |
| `buildScene` (data, materials, `buildWorld` meshes and bake) | 463 / 394 / 390 | 331 / 259 / 265 |
| `fitCameraToPoints` (one refit) and `applyView` | 3 to 5 and 3 to 5 | 3 to 5 and 3 to 4 |
| Start-screen `stageOptions` per frame (`parsePreset` 3 ms, `generateMaze` 4 ms) | 3 per frame | unchanged |

Findings:

- **Nothing in the Node path comes near 20 s.** The whole scene build is 390 to 463 ms before and 259 to 331 ms after. No stage repeats: `buildScene` is called only from `createRenderer3D`; `capPoses` and `buildingCaps` run once inside `buildCity`; a canvas resize calls `refit`, which is one `fitCameraToPoints` plus `applyView` (3 to 5 ms each) and no rebuild. The 15.4 removal of the trees `inAny` prefilter is not the cause: `placeTrees` is 3 to 8 ms.
- **Fix:** the slab distance field stamped every footprint vertex (1,409 points plus 260 segments, about 625 nodes each) through `distanceToSegment`, called with a new `[x, z]` array per node (about 880,000 allocations). `stamp` now reuses one node array. Output is identical (224 outline vertices, same function). The first version of the fix (distance inlined, with a squared early-out) gave `slabOutline` 25 to 43 ms and `buildScene` 259 to 331 ms, but it put the bundle at 256,037 bytes (37 over); a shorter inline form was still 12 over (256,012). The kept version, which reuses the array and calls `distanceToSegment`, is within budget. Final measurement, same method, four runs: `slabOutline` 81 / 67 / 70 / 65 ms and `buildScene` 445 (cold) / 290 / 306 / 317 ms, against 390 to 463 ms before. The "After" column above is from the first, faster version for every stage except `slabOutline`; `buildScene` after the final code is 290 to 317 ms warm.
- **DETAIL:** facade 0 against F2 changes CPU time by under 15 ms (`buildWalls` 8 to 20 ms). It changes the GPU cost (more walls and trees), not the build time, so it does not explain the block.
- **Browser-only stages not measurable in Node, and not confirmed:** shader compile (every pipeline pass compiles synchronously on the first frame, and the tier probe calls `gl.finish()` after it), the window-table texture upload, and the start-screen preview building and then disposing a second renderer. The DEV hook import only installs `window.__frameCheck` and does no work at load. If the 20 s block remains in Chrome after this change, the cause is in those GPU-side steps; Claude needs a Chrome performance profile (long task attribution) to say which.

Browser result (Claude, re-check 2, 2026-11-14 21:08 PT, see `docs/planning/2026.11.14/kiroween26_spec-b-browser-gate_2026.11.14.1905.md`):

- **L1 not reproduced** with the window in front and no test run competing. A buffered `longtask` PerformanceObserver showed no long task on the start screen (DOMContentLoaded at 305 ms). After Play it showed two long tasks, 696 ms (starting 29 ms after the click) and 309 ms (at 726 ms), about 1.0 s in total, which is scene build plus shader compile. Nothing followed in the next 14 s.
- The earlier 20 s block was CPU contention: a full `npm test` run while the dev server re-transformed modules after edits, at the same moment as the reload.
- **F2 (den on the slab) is fixed in the browser** after a fresh load. The slab extends under the den with a rounded end, so no part of the den disc is over the void.
- L1 is accepted as measured. Optional later improvement: pre-compile shaders with `renderer.compileAsync` behind the 3-2-1 countdown, so the 696 ms task does not land on the first frames.

The test `tests/game/render3d/scene-build-time.test.ts` builds the real scene (parse, validate, `buildScene`) three times: the fastest run must be under 400 ms plus a 700 ms CI allowance (`CI_ALLOWANCE_MS`, so 1,100 ms) and under the 1,500 ms hard ceiling. It measures process CPU time (`process.cpuUsage`), not wall time. Under the full parallel `npm test` (283 files) the same build took 950 ms best and 1,668 ms cold in wall time and 875 ms in CPU time, against about 300 ms alone, and three earlier versions of the test failed on that. The 400 ms target itself is read from the quiet-machine table above.

### Frame_Checks (1536×864 and 1920×1080, each tier)

Browser-only. The agent cannot measure these (no GL context in Node); Claude runs them per `docs/frame-checks.md` at `high`, `medium` and `low`. The CPU mirrors (Properties 15, 18, 19, 20 and the Greyscale_Test) pass in `npm test`.

| Check | 1536×864 | 1920×1080 |
| --- | --- | --- |
| FC1 wall over ground (≥ 2.0) | Waiting for Claude | Waiting for Claude |
| FC2 kerb over ground (≥ 1.3) | Waiting for Claude | Waiting for Claude |
| FC3 outer ring | Waiting for Claude | Waiting for Claude |
| FC4 bloom share (≤ 0.02) | Waiting for Claude | Waiting for Claude |
| FC5 Actor ratios (≥ 3.0) | Waiting for Claude | Waiting for Claude |

### Gaslamp city facts

Footprints after clipping, wall segments, trees, windows, median capped height, outline area over bounding-box area. Values measured in task 17.2 on the real `maze/presets/gaslamp.buildings.json` at `DETAIL = { facade: 0, treeScale: 1, footprintKeep: 1 }` (full table under "Lever ladder on the built scene"):

| Quantity | Value |
| --- | --- |
| Footprints after clipping | 173 (174 in the file, 173 valid; plus 3 green areas, 0 plazas) |
| Wall segments | 2,273 `windowSegments` entries, 1,409 with length above 0 |
| Trees | 158 |
| Windows / lit | 37,443 / 11,376 |
| Median capped height | 14 m |
| Outline area / bounding-box area | 368,108.9 m² / 430,794.1 m² = 0.8545 (limit 0.92) |

### Final gate (task 18.2)

Run on 2026-11-14 in the Windows PowerShell shell. Each local command ran once; Docker `npm test` ran twice (see below). No production or test file changed in this task.

| Check | Result |
| --- | --- |
| `npm test` | Exit 0. 284 test files passed (284), 1,992 tests passed (1,992). Duration 89.05 s. |
| `npm run test:prop` | Exit 0. 84 test files passed (84), 245 tests passed (245). Duration 23.39 s. |
| `npx tsc --noEmit` | Exit 0, no output. |
| `npm run build` | Exit 0. Vite: entry `index-WfdSeMsc.js` 56.26 kB, `render3d-D4Ly3KPC.js` 201.02 kB (Vite's gzip level, not the budget figure). |
| `npm run check:bundle` | Exit 0. Printed total 250.0 KB gzip (budget 250 KB). |
| Exact bundle bytes (`npx tsx -e` calling `readDist("dist")` and `checkBundle`, no file written) | **255,987 bytes** (entry 56,502, render3d 199,485), `ok: true`, no problems. Margin **13 bytes** to 256,000. Identical to tasks 17.2 and 17.3. |
| Docker clean `npm ci` (`docker build --no-cache -t woody-final-gate .`, image `node:24.11.1-slim`, Docker Desktop 4.55.0, Linux engine) | Exit 0. `npm ci` inside the image: "added 163 packages, and audited 164 packages in 12s", no `npm warn` or `npm error` lines. The lock file with `polygon-clipping` 0.15.7 installs cleanly on Linux. |
| Docker `npm test`, run 1 (`docker run --rm woody-final-gate npm test`) | Exit 1. 283 files passed, 1 failed; 1,991 tests passed, 1 failed. The failure is `tests/game/render3d/scene-build-time.test.ts`: best CPU time 1,180.5 ms against the 1,100 ms limit (400 ms target + 700 ms `CI_ALLOWANCE_MS`). Duration 80.64 s. |
| Docker, that file alone (`docker run --rm woody-final-gate npx vitest run tests/game/render3d/scene-build-time.test.ts`) | Exit 0. 1 test passed (test wall time 1,310 ms for three builds). |
| Docker `npm test`, run 2 (same command) | Exit 0. 284 files passed (284), 1,992 tests passed (1,992). Duration 76.59 s. |

Reading of the Docker failure: it is the timing test under parallel load, not a logic fault. The same build passes alone and in the second full run. The 1,100 ms limit has 80 ms less slack than the 1,180 ms seen once under load in the container. Whether to widen `CI_ALLOWANCE_MS`, run the file serially, or leave it is a decision for Forest and Claude; this task changed no test.

Every entry the agent can measure is filled. No PROVISIONAL entry remains: the only occurrence of the word is the note in "Lever ladder on the built scene" that the mark was removed in task 17.2.

### Waiting for Claude

- **Docker:** the agent ran the clean `npm ci` and `npm test` in Docker (see the final gate table). Claude decides whether the one-off `scene-build-time.test.ts` failure in Docker run 1 needs a change.
- **Frame_Checks FC1 to FC5 and F4** in the browser at 1536×864 and 1920×1080, at `high`, `medium` and `low`, per `docs/frame-checks.md` (dev server already on 5173; `window.__frameCheck.run()`). Fill the Frame_Checks table above.
- **Screenshots** at both viewports and every tier.
- **Frame-time p95** on the Intel UHD 630 at the automatically chosen tier, at both viewports.
- **Forest's play test**, including the smaller Actor_Disc cap from task 15.6 (`DISC_MAX_M` 25 m, radius 12.5 m, down from 35 m) and `MAX_HEIGHT` 30 m (Open Question 16, still open).
