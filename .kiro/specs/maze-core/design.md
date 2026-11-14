# Design Document

## Overview

`maze-core` turns a cached OpenStreetMap preset into a connected maze graph. The generator works on any valid Preset_File and holds no Gaslamp-specific logic. This feature ships one preset, the Gaslamp Quarter in Downtown San Diego, which is the default stage. Gaslamp appears only as data (`maze/presets/gaslamp.json`) and as the default values of the two scripts. The code is a set of small pure TypeScript modules in `/maze`. All file and network I/O lives at the edges: the preset reader, the Fetch_Script and the Stats_Script.

The pipeline for one build:

```
Preset_File (JSON) --parsePreset--> Preset { shortName, bbox, extract }
  validateSeed
  selectWays --> clipWays --> buildGraph --> simplify (fixed point) --> largest component
  size check --> finalize ids --> start/den --> power-ups --> treats --> Maze
  serializeMaze <--> parseMaze
```

Principles:

- No randomness anywhere. Every tie goes to the smallest Junction_ID. The Seed is validated and copied into the Maze only.
- Order independence. Ways are sorted by way ID and nodes are looked up by ID before any decision, so array order in the OSM_Extract never matters.
- Integer arithmetic for decisions. Coordinates are rounded to 0.01 m at projection time, so every later step uses already-rounded values. Path lengths are compared in integer millimetres.
- Errors are values (`Result`), never exceptions, for any well-formed input.

The language is TypeScript (strict mode), tests use Vitest and fast-check, and the shell is Windows PowerShell.

## Decisions made in this design

### Bbox for the Gaslamp preset

This Bbox and the Short_Name `gaslamp` are the defaults of the Fetch_Script arguments. The 600 m size describes only this default. Any Bbox passed to the Fetch_Script is valid when each side is at most 1,500 m (see Fetch_Script). The generator itself applies no size limit.

Centre: Fifth Ave and Market St, about 32.71170 N, 117.16050 W.

| Side | Value (decimal degrees) |
| --- | --- |
| south | 32.70900 |
| west | -117.16370 |
| north | 32.71440 |
| east | -117.15730 |

Height is 0.00540 degrees, about 601 m (111,320 m per degree of latitude). Width is 0.00640 degrees, about 600 m (cos 32.7117 degrees is about 0.8416, so about 93,690 m per degree of longitude). Both sides are within 0.2 percent of 600 m.

Neighbourhood_ID: `gaslamp:32.70900:-117.16370:32.71440:-117.15730`

### Overpass query

The Fetch_Script sends this query text, with the Bbox filled in as (south,west,north,east). `way(bbox)` returns every highway way with at least one node inside the Bbox, and the recursion `>` returns all nodes of those ways, including nodes outside the Bbox. Clipping happens in the generator, not in the query.

```
[out:json][timeout:60];
way["highway"](32.70900,-117.16370,32.71440,-117.15730);
(._;>;);
out body;
```

The query text is stored verbatim in the Preset_File.

### Local_Plane projection

Equirectangular projection around the Bbox centre `(lat0, lon0) = ((south+north)/2, (west+east)/2)` with Earth radius R = 6,371,008.8 m:

```
x = R * (lon - lon0) * (PI/180) * cos(lat0 * PI/180)
y = R * (lat - lat0) * (PI/180)
```

Every x and y is rounded at once with `round2(v) = Math.round(v * 100) / 100`, with `-0` normalised to `0`. Within a 5,000 m Bbox the error against geodesic distance stays under 0.5 percent (the fixed cos(lat0) term contributes under 0.03 percent at 2.5 km from the centre, and sphere against ellipsoid contributes under 0.35 percent).

### Rounding rules

- Coordinates: `round2` at projection. All later geometry derives from these values.
- Lengths and distances along a Corridor: `round3(v) = Math.round(v * 1000) / 1000`, with `-0` normalised.
- A Corridor length is `round3` of the sum of segment lengths computed from the already-rounded vertices. The error against the polyline sum is at most 0.0005 m, inside the 0.001 m limit of Requirement 5.8.
- Decisions (dead-end threshold, path length, merge distance, ties) use integer millimetres or integer centimetres derived from rounded values, so floating-point noise cannot change a tie.

### Other fixed choices

- Merged Junction position: the position of the member with the smallest Junction_ID, which is also the merged Junction_ID. The end vertex of every reconnected Corridor is replaced by this position and the Corridor length is recomputed.
- Serialised JSON is compact (no whitespace), UTF-8, no trailing newline.
- `GENERATOR_VERSION` is the string `"1.0.0"`.
- Options are assumed valid when supplied (`mergeDistance > 0`, `treatSpacing > 0`, `deadEndThreshold >= 0`, `minJunctions >= 0`, `powerUpCount >= 0`, all finite). Option validation is not part of the requirements and is not added.
- Complexity: merging is O(J squared) over Junctions J. The Gaslamp Maze has a few hundred Junctions, so this is acceptable and keeps the code simple.

## Architecture

### Module layout in `/maze`

One module per concern, each well under 300 lines. Modules marked (edge) do I/O; all others are pure.

| File | Concern |
| --- | --- |
| `types.ts` | Data types: Bbox, OsmNode, OsmWay, OsmExtract, Preset, Maze and parts, options |
| `errors.ts` | Error types and the `Result` type |
| `options.ts` | Defaults, `resolveOptions`, `validateSeed`, `GENERATOR_VERSION`, `ATTRIBUTION` |
| `preset.ts` | `parsePreset(text)`, `checkBbox`, `isValidShortName` (shared with the Fetch_Script) |
| `neighbourhood-id.ts` | `neighbourhoodId(shortName, bbox)` and its format check |
| `preset-io.ts` (edge) | `readPresetText(path)`, reads a file and maps failures to Preset_Error |
| `projection.ts` | `makeProjection(bbox)`, `round2`, `round3`, `toMm` |
| `select-ways.ts` | Way selection and counts |
| `clip.ts` | Bbox clipping into way segments |
| `graph-build.ts` | Kept_Way_Graph, Degree, Junctions, Corridors, closed loops |
| `dead-ends.ts` | Dead-end removal (one pass) |
| `merge.ts` | Junction merging and short self-loop removal (one pass) |
| `dissolve.ts` | Dissolving Degree-2 Junctions (one pass) |
| `simplify.ts` | Fixed-point loop over the three passes |
| `components.ts` | Connected components and selection of the largest |
| `corridor-ids.ts` | Orientation and Corridor_ID derivation |
| `shortest-paths.ts` | Dijkstra over integer millimetres with a binary heap |
| `start-den.ts` | Puppy_Start and Den |
| `power-ups.ts` | Farthest-point selection |
| `treats.ts` | Treat placement |
| `generate.ts` | `generateMaze`, `generateMazeDetailed` (pipeline orchestration) |
| `serialize.ts` | `serializeMaze` with fixed key order |
| `parse-maze.ts` | `parseMaze` with validation |
| `build-from-file.ts` (edge) | `buildMazeFromFile(path, seed, options)` |
| `index.ts` | Public exports |
| `presets/gaslamp.json` | The cached preset |
| `scripts/fetch-args.ts` | Pure `parseFetchArgs(argv)`: `--name`, `--bbox`, `--endpoint`, `--timeout-ms`, with the Gaslamp defaults |
| `scripts/fetch-preset.ts` (edge) | Fetch_Script |
| `scripts/stats.ts` (edge) | Stats_Script, including pure `parseStatsArgs(argv)` |

Dependencies point one way: `generate.ts` imports the pipeline modules; no pipeline module imports `generate.ts`. Pure modules never import `node:fs`, `node:path` or any network API.

### Tests mirror `/maze`

```
tests/maze/<module>.test.ts            unit tests
tests/maze/<module>.prop.test.ts       property tests
tests/maze/support/synthetic-extract.ts  Synthetic_Extract_Arbitrary
tests/maze/support/maze-checks.ts        independent oracles (connectivity, reachability, dead ends, distances)
tests/maze/support/prop-config.ts        shared fast-check parameters
tests/maze/support/gaslamp.ts            loads the real preset once (test edge)
tests/maze/source-scan.test.ts           static scan for forbidden calls
```

## Components and Interfaces

### Result and errors (`errors.ts`)

```ts
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export type PresetError = {
  kind: "preset";
  cause: "missing" | "unreadable" | "unparseable" | "invalid-bbox" | "invalid-short-name";
  detail: string; // names the field or the path
};
export type InvalidSeedError = { kind: "invalid-seed"; received: unknown };
export type MazeTooSmallError = {
  kind: "maze-too-small";
  junctionCount: number;
  minJunctions: number;
  powerUpCount: number; // the count needs powerUpCount + 2 Junctions
};
export type ParseError = {
  kind: "parse";
  field: string; // e.g. "neighbourhoodId", "corridors[3].from", "(json)"
  message: string;
};

export type GenerateError = InvalidSeedError | MazeTooSmallError;
```

`Maze_Too_Small_Error` is the only error for a too-small graph (empty, no kept ways, degenerate, fewer than Min_Junctions, or fewer than Power_Up_Count + 2). `Preset_Error` comes from `parsePreset` and `buildMazeFromFile`.

### Types (`types.ts`)

```ts
export type Bbox = { south: number; west: number; north: number; east: number };

export type OsmNode = { id: number; lat?: number; lon?: number };
export type OsmWay = { id: number; nodes: number[]; tags: Record<string, string> };
export type OsmExtract = { nodes: OsmNode[]; ways: OsmWay[] };

export type Preset = {
  shortName: string;
  bbox: Bbox;
  extract: OsmExtract;
};

export type GeneratorOptions = {
  deadEndThreshold: number; // metres, default 40
  mergeDistance: number;    // metres, default 8
  treatSpacing: number;     // metres, default 12
  minJunctions: number;     // default 20
  powerUpCount: number;     // default 4
};

export type Junction = { id: number; x: number; y: number };
export type Corridor = {
  id: string;
  from: number;               // lower Junction_ID
  to: number;                 // higher Junction_ID (or same for a loop)
  length: number;             // metres, round3
  polyline: [number, number][]; // Local_Plane, from -> to, at least 2 points
};
export type Treat = { corridorId: string; distance: number };
export type PowerUp = { junctionId: number };

export type Maze = {
  generatorVersion: string;
  attribution: string;        // "© OpenStreetMap contributors"
  neighbourhoodId: string;
  seed: number;
  bbox: Bbox;
  origin: { lat: number; lon: number }; // Bbox centre
  junctions: Junction[];
  corridors: Corridor[];
  treats: Treat[];
  powerUps: PowerUp[];
  puppyStart: number;         // Junction_ID
  den: number;                // Junction_ID
};

export type GenerationReport = { waysKept: number; waysExcluded: number };
```

### Preset file format (`presets/gaslamp.json`)

```json
{
  "shortName": "gaslamp",
  "bbox": { "south": 32.70900, "west": -117.16370, "north": 32.71440, "east": -117.15730 },
  "query": "[out:json][timeout:60];\nway[\"highway\"](...);\n(._;>;);\nout body;",
  "fetchTime": "<ISO-8601 UTC time written by the Fetch_Script>",
  "attribution": "© OpenStreetMap contributors",
  "license": "The data is made available under the Open Database License (ODbL). https://opendatacommons.org/licenses/odbl/1-0/",
  "elements": [ { "type": "node", "id": 1, "lat": 0, "lon": 0 }, { "type": "way", "id": 2, "nodes": [1], "tags": {} } ]
}
```

`elements` is the Overpass `elements` array unchanged. `fetchTime` is never read by the generator, which makes Requirement 2.15 true by construction.

### Pipeline functions

```ts
// preset.ts
export function parsePreset(text: string): Result<Preset, PresetError>;
// Checks, in order: JSON parses; bbox has four finite numbers; south < north and west < east;
// shortName matches /^[a-z0-9-]{1,32}$/. Elements of type node and way become OsmExtract.
// A node without finite lat/lon is kept with the fields undefined. Unknown element types are ignored.

// neighbourhood-id.ts
export function neighbourhoodId(shortName: string, bbox: Bbox): string;
// `${shortName}:${f(south)}:${f(west)}:${f(north)}:${f(east)}` with f(v) = (v === 0 ? 0 : v).toFixed(5)
// (a value that rounds to -0.00000 is written 0.00000)

// options.ts
export const DEFAULT_OPTIONS: GeneratorOptions;
export function resolveOptions(partial?: Partial<GeneratorOptions>): GeneratorOptions;
export function validateSeed(seed: unknown): Result<number, InvalidSeedError>;
// Number.isInteger(seed) && 0 <= seed <= 4294967295

// select-ways.ts
export function selectWays(ways: readonly OsmWay[]): { kept: OsmWay[]; waysKept: number; waysExcluded: number };
// kept is sorted by way ID

// clip.ts
export type WaySegment = { wayId: number; nodeIds: number[] }; // all nodes inside, at least 2
export function clipWays(kept: readonly OsmWay[], nodes: readonly OsmNode[], bbox: Bbox): WaySegment[];

// graph-build.ts
export function buildGraph(segments: readonly WaySegment[], pos: ReadonlyMap<number, Pt>): Graph;

// simplify.ts
export function simplify(graph: Graph, opts: GeneratorOptions): Graph;
// components.ts
export function largestComponent(graph: Graph): Graph;

// generate.ts
export function generateMaze(preset: Preset, seed: unknown, options?: Partial<GeneratorOptions>): Result<Maze, GenerateError>;
export function generateMazeDetailed(preset: Preset, seed: unknown, options?: Partial<GeneratorOptions>):
  { result: Result<Maze, GenerateError>; report: GenerationReport };

// serialize.ts / parse-maze.ts
export function serializeMaze(maze: Maze): string;
export function parseMaze(text: string): Result<Maze, ParseError>;

// build-from-file.ts (edge)
export function buildMazeFromFile(path: string, seed: unknown, options?: Partial<GeneratorOptions>):
  Result<Maze, PresetError | GenerateError>;
```

`generateMaze` checks the seed first, then runs the pipeline. It never throws for a well-formed `Preset`.

### Internal graph representation

```ts
type Pt = { x: number; y: number };
type Vertex = Pt & { osm?: number };   // osm = OSM node ID of an interior vertex; also set on end vertices
type GJunction = { id: number; x: number; y: number };
type GCorridor = { a: number; b: number; vertices: Vertex[]; lengthMm: number };
type Graph = { junctions: Map<number, GJunction>; corridors: GCorridor[] };
```

A self-loop counts 2 toward Degree. `lengthMm = Math.round(round3(sum) * 1000)` is kept as an integer; the public `length` is `lengthMm / 1000`.

## Algorithms

### 1. Way selection (`select-ways.ts`)

A way is kept when all of these hold:

1. `tags.area !== "yes"`.
2. `tags.access` is not `"private"` and not `"no"`.
3. `tags.highway` is one of `residential, tertiary, secondary, primary, unclassified, living_street, pedestrian`, or it is `service` and `tags.name` is a non-empty string.

Everything else is excluded, including `motorway`, a missing `highway`, and any other value. `waysKept + waysExcluded` equals the number of input ways. The result is sorted by way ID. The input array is never mutated (copy before sort).

### 2. Clipping (`clip.ts`)

1. Build `Map<id, OsmNode>` (first occurrence wins).
2. A node is inside when it exists, `lat` and `lon` are finite numbers, and `south <= lat <= north` and `west <= lon <= east`. A missing, absent or non-finite node is outside.
3. For each kept way in ID order, walk `nodes` and split into runs of consecutive inside nodes. Within a run, collapse consecutive identical IDs. A run with fewer than 2 nodes yields no segment.
4. No interpolated node is added at the Bbox edge. The last inside node of a run is the cut end and gets Degree 1 from the graph build, so the dead-end rules apply to it (Requirement 4.3).

### 3. Graph build (`graph-build.ts`)

1. Project every inside node used by a segment (with `round2`).
2. Edges are the consecutive node pairs of every segment, numbered in order of (way ID, segment order, position).
3. Degree of a node is the number of edge ends on it. Junctions are nodes with Degree not equal to 2. Degree-0 nodes do not occur.
4. Tracing, in ascending Junction_ID, over incident edges in edge-number order: from a Junction follow unused edges through Degree-2 nodes until a Junction is reached. Mark the edges used. Each chain produces one Corridor whose vertices are the traversed nodes, each tagged with its OSM node ID. Parallel chains between the same pair give separate Corridors (Requirement 5.9). Two ways that cross without a shared node never join (5.3). `oneway` is never read (5.4).
5. Closed loops: after all Junction traces, if unused edges remain, they form loops of Degree-2 nodes. Visit nodes in ascending ID. The first node that still has an unused incident edge becomes a Junction, and one Corridor is traced from it back to itself (5.6).

### 4. Simplification fixed point (`simplify.ts`)

Each pass is a pure function `Graph -> { graph, changed }`.

```
loop:
  r1 = removeDeadEnds(g)
  r2 = mergeJunctions(r1.graph)
  r3 = dissolve(r2.graph)
  g = r3.graph
  if none of r1, r2, r3 changed: stop
```

Termination: every changed pass strictly reduces (Junction count + Corridor count).

Dead ends (`dead-ends.ts`), computed on a snapshot so that the result does not depend on processing order:

1. For each Junction of Degree 1, in ascending ID, walk from it along its Corridor. While the next Junction has Degree 2 (two distinct Corridor ends), continue along its other Corridor. Stop at a Junction of Degree 3 or more. If the walk ends at another Degree-1 Junction (an isolated path), it is not a Dead_End and is left alone.
2. The Dead_End length is the sum of `lengthMm` along the walk. If it is strictly less than `round(deadEndThreshold * 1000)` mm, mark the walk's Corridors and its Degree-1 and Degree-2 Junctions for removal.
3. Remove all marked items at once. The Junction of Degree 3 or more stays.

Merging (`merge.ts`):

1. Union-find over Junctions. For every pair (i < j) in ascending ID order, union them if their squared distance in integer centimetres is strictly less than `(mergeDistance * 100)` squared.
2. Each cluster becomes one Junction with the smallest member ID and that member's position. Corridor ends are remapped. For a remapped end, the end vertex is replaced by `{x, y, osm: id}` of the merged Junction and `lengthMm` is recomputed.
3. Drop every Corridor whose two ends are the same Junction and whose length is strictly less than `mergeDistance` (6.5). This also removes short loops that existed before merging.
4. `changed` is true when a cluster had more than one member or a Corridor was dropped.

Dissolving (`dissolve.ts`):

1. Repeatedly take the smallest-ID Junction of Degree 2 whose two Corridor ends belong to two different Corridors, and join them: orient the first so it ends at the Junction and the second so it starts there, concatenate vertices (the Junction vertex becomes an interior vertex that keeps its OSM ID), and recompute the length.
2. A Junction whose only Corridor is one self-loop (Degree 2 from one Corridor) is kept, because a loop needs a Junction (5.6).
3. The new Corridor ends at the two outer Junctions. If those are the same, the result is a self-loop.

### 5. Component selection (`components.ts`)

Union-find over Corridor endpoints. Keep the component with the greatest Junction count; ties go to the greatest total `lengthMm`; further ties go to the component containing the smallest Junction_ID (6.8 to 6.10). Components are a fixed point of the same rules, so the result is already simplified.

### 6. Size check

If the kept Junction count is less than `minJunctions`, or less than `powerUpCount + 2`, return `Maze_Too_Small_Error { junctionCount, minJunctions, powerUpCount }`. Zero kept ways and an empty graph go through the same check with `junctionCount = 0`.

### 7. ID derivation (`corridor-ids.ts`)

1. Orient each Corridor from the lower to the higher Junction_ID, reversing the vertex list when needed. For a self-loop, reverse the vertices when the first interior OSM ID is greater than the last interior OSM ID. Interior vertices always carry an OSM ID.
2. Corridor_ID: `${low}-${high}-${firstInteriorOsmId}` when there is at least one interior vertex, otherwise `${low}-${high}`.
3. Collision: group Corridors by candidate ID. Within a group, sort by length ascending, then by vertex list (compare `x` then `y` pair by pair; a shorter list that is a prefix comes first). The first keeps its ID. Later ones get `~2`, `~3`, and so on.
4. Every ID depends only on OSM node IDs and geometry, never on array order (5.15).

### 8. Puppy_Start and Den

- Puppy_Start: the Junction minimising `x*x + y*y` in integer centimetres, ties to the smallest ID.
- Den: run Dijkstra from the Puppy_Start (`shortest-paths.ts`, edge weights `lengthMm`, binary heap ordered by (distance, Junction_ID)). Choose the Junction with the greatest distance, ties to the smallest ID. The graph is connected, so every distance is finite. Every other Junction is at least `mergeDistance` away, so the Den differs from the Puppy_Start.

### 9. Power-ups (`power-ups.ts`)

```
minDist[j] = min(dist(start, j), dist(den, j))      // two Dijkstra runs
chosen = []
repeat powerUpCount times:
  candidates = junctions not in {start, den} and not in chosen
  pick c in candidates maximising minDist[c], ties to smallest id
  chosen.push(c)
  run Dijkstra from c; minDist[j] = min(minDist[j], dist(c, j)) for all j
```

The output list is sorted by Junction_ID. The size check guarantees enough candidates.

### 10. Treat placement (`treats.ts`)

For each Corridor with length L (already `round3`) and spacing S:

- If `L <= S`: no Treats.
- Otherwise `n = floor(L / S)`, first distance `d0 = (L - (n - 1) * S) / 2`, and distance `d0 + k * S` for k in 0 to n-1, each `round3`.

Because `L >= n*S`, `d0 >= S/2 > 0`, and the last distance `(L + (n-1)*S)/2` is less than L. So every Treat is strictly inside its Corridor and never on a Junction. Power-ups sit on Junctions, so no Treat shares a position with a Power_Up. Treats are sorted by Corridor_ID (UTF-16 order), then by distance.

### 11. Serialisation (`serialize.ts`, `parse-maze.ts`)

`serializeMaze` copies the Maze into explicitly ordered objects and calls `JSON.stringify` with no indentation. Key order:

```
generatorVersion, attribution, neighbourhoodId, seed,
bbox{south, west, north, east}, origin{lat, lon},
junctions[{id, x, y}], corridors[{id, from, to, length, polyline[[x, y], ...]}],
treats[{corridorId, distance}], powerUps[{junctionId}], puppyStart, den
```

Array order: junctions by `id` numerically ascending; corridors by `id` using plain string `<` comparison (UTF-16 code units); treats by `corridorId` then `distance`; powerUps by `junctionId`.

`parseMaze` checks, in this order, and returns the first failure as `ParseError` naming the field:

1. JSON syntax (`field: "(json)"`).
2. Required fields and types, including `seed` as an integer in range.
3. `attribution` equals `"© OpenStreetMap contributors"`.
4. `neighbourhoodId` matches `/^[a-z0-9-]{1,32}:-?\d+\.\d{5}:-?\d+\.\d{5}:-?\d+\.\d{5}:-?\d+\.\d{5}$/`.
5. Each Corridor has a polyline with at least 2 points.
6. References: every Corridor `from`/`to`, `puppyStart`, `den` and `powerUps[].junctionId` exists among the Junctions; every `treats[].corridorId` exists among the Corridors. The error names the unresolved reference, such as `treats[4].corridorId`.

A Maze that `parseMaze` accepts is returned as read. Maze values from `generateMaze` are already in canonical order, so parse then serialise reproduces the same bytes.

## Data Models

The data types are defined under Components and Interfaces (`types.ts`) and the Preset file format. The table below summarises where order and ties come from.

| Source of order | Rule |
| --- | --- |
| Ways | sorted by way ID before use |
| Nodes | looked up by ID, never by position |
| Junction ties | smallest Junction_ID |
| Component ties | Junction count, total length, smallest Junction_ID |
| Corridor_ID collisions | length, then vertex list |
| Output arrays | fixed sort per serialiser |

## Error Handling

| Condition | Result |
| --- | --- |
| File missing, unreadable | `Preset_Error` (`missing` or `unreadable`), no Maze, no network call |
| Invalid JSON in preset | `Preset_Error` (`unparseable`) |
| Bbox incomplete, non-finite, south >= north, west >= east | `Preset_Error` (`invalid-bbox`), detail names the field |
| Short_Name missing or not matching | `Preset_Error` (`invalid-short-name`) |
| Seed not an integer in 0 to 4,294,967,295 | `Invalid_Seed_Error` |
| Zero kept ways, empty or small graph, too few for power-ups | `Maze_Too_Small_Error` with counts |
| Node missing, absent from extract, or non-finite | Node treated as outside the Bbox, no exception |
| Maze JSON invalid | `ParseError` with field name |

`generateMaze` has no `throw` and no `try/catch` around logic; only the edge modules catch I/O exceptions and convert them.

### Fetch_Script (`scripts/fetch-preset.ts`)

- Reads the Short_Name and Bbox with `parseFetchArgs` (`scripts/fetch-args.ts`): `--name <Short_Name>` and `--bbox <south,west,north,east>`. Defaults are constants at the top of `fetch-args.ts`: `gaslamp` and the Gaslamp Bbox above. The script builds the query text from the parsed values. In PowerShell the `--bbox` value must be quoted, because an unquoted comma list becomes an array: `npm run fetch:preset -- --name my-area --bbox "32.709,-117.1637,32.7144,-117.1573"`.
- Validation runs before any request or file access, in this order, and reports the argument name and the reason on stderr with exit code 1 at the first failure: `--name` must pass `isValidShortName`; `--bbox` must be four comma-separated finite numbers; `checkBbox` must pass (south < north, west < east); each side must be at most 1,500 m. Side length is measured in the Local_Plane from `makeProjection(bbox)`: height is `y(north) - y(south)` and width is `x(east) - x(west)`, and a side of exactly 1,500 m is accepted. The Gaslamp default (about 601 m by 600 m) passes.
- The output path is `maze/presets/<Short_Name>.json`. The Short_Name pattern allows no path separator or dot, so the path cannot leave `maze/presets/`.
- Sends exactly one `fetch` POST (no retries) to `https://overpass-api.de/api/interpreter` (overridable with `--endpoint`), with a `User-Agent` of `kiroween-game-maze-core/1.0.0 (preset fetch)` and an `AbortController` timeout from `--timeout-ms` (default 60000).
- Failure handling: network error, non-2xx status, timeout, invalid JSON, or an empty `elements` array. Each prints the reason (`network error`, `HTTP <status>`, `timeout after <n> ms`, `invalid response`, `no data was returned`) to stderr and exits with code 1. The output file is touched only after success.
- Success: build the Preset_File JSON, write it to `maze/presets/<Short_Name>.json.tmp`, then rename over the target. A failure before the rename leaves any existing file byte-for-byte unchanged. `fetchTime` is `new Date().toISOString()`; this is the only place a clock is read.
- Pure helpers (`buildPresetJson(response, meta)`, `isEmptyResponse`) are placed in `preset.ts` so they can be unit tested without a network.
- This script is the only file that references the Overpass endpoint.

### Stats_Script (`scripts/stats.ts`)

`parseStatsArgs(argv)` returns the first positional argument as the preset path, or the default `maze/presets/gaslamp.json` when none is given (usage: `npm run stats -- <path>`). The script then calls `buildMazeFromFile(path, 0)`. The Gaslamp default lives only in this script. On success prints:

```
Junctions: <n>
Corridors: <n>
Total corridor length (m): <x.x>
Treats: <n>
```

and exits 0. If the file cannot be read it prints `Could not read preset file: <path>` to stderr and exits 1. If the generator returns any other error it prints the cause, prints no statistics, and exits 1.

## npm scripts and dependencies

```json
{
  "scripts": {
    "test": "vitest run",
    "test:prop": "vitest run .prop.test.ts",
    "typecheck": "tsc --noEmit",
    "fetch:preset": "tsx maze/scripts/fetch-preset.ts",
    "stats": "tsx maze/scripts/stats.ts"
  }
}
```

- `test:prop` filters on the file name suffix, so every property test file ends in `.prop.test.ts` and no unit test does.
- Dev dependencies: `typescript`, `vitest`, `fast-check`, `tsx` (runs the two TypeScript scripts), `@types/node`. Install with `npm install --save-exact --save-dev <pkg>` so no `^` or `~` appears, and commit `package-lock.json`. `tsx` is the only choice beyond the named stack; it is project-local and run through npm scripts.
- Run commands in PowerShell as separate lines or joined with `;`, never `&&`.

## Testing Strategy

### Dual approach

Unit tests cover fixed examples and edge cases. Property tests cover universal rules. Every property runs at least 100 cases (`numRuns: 100`), configured once in `tests/maze/support/prop-config.ts`. A failing property prints the vitest test name, the shrunk counterexample and the fast-check seed, which fast-check includes in its failure message; the shared config keeps `verbose` at its default so this output is not suppressed.

Each property test carries the tag comment: `Feature: maze-core, Property N: <title>`.

### Two inputs for every core property

Properties 1 to 9 each run twice:

1. On extracts from the Synthetic_Extract_Arbitrary.
2. On the real Gaslamp preset (`maze/presets/gaslamp.json`, read once by `tests/maze/support/gaslamp.ts`), with `fc.integer({ min: 0, max: 4294967295 })` seeds. Properties that need a "too small" input (Property 9) use the real preset with `minJunctions` set to the real Junction count plus 1.

Tests read files; no test makes a network request.

### Synthetic_Extract_Arbitrary (`tests/maze/support/synthetic-extract.ts`)

Built only from fast-check arbitraries, so it adds no randomness of its own. It uses the Gaslamp Bbox and converts planned metre positions back to lat/lon with the inverse of the projection. It composes:

1. A street grid: width and height each 2 to 8 nodes, spacing 25 to 120 m, one way per row and column segment, each segment removed by a boolean mask (randomly removed segments). The grid origin is shifted so some rows and columns lie past a Bbox edge (ways crossing the Bbox edge).
2. Dead-end spurs from random grid nodes with lengths drawn from three groups: just under, at, and over `deadEndThreshold` (relative to the default 40 m).
3. Near-duplicate nodes: an extra node 1 to 7 m from a grid node, joined to a neighbour by a short way.
4. Way tags drawn per way: kept highway values; `service` with a name; `service` without a name or with an empty name; `motorway`; no `highway`; other values; `access` of `private`, `no`, or a permitted value; `area=yes`; `oneway` values.
5. Defects: some nodes with missing `lat`, `lon` or `NaN`, some way node references with no matching node, and a way crossing another without a shared node.
6. A shuffle of `nodes` and `ways` order.

Unit tests check that a fixed set of fast-check samples covers each feature in the list (Requirement 14). Exact equality with the threshold is covered by unit tests that set `deadEndThreshold` to the measured length of the spur, since projection rounding makes an exact 40.00 m spur unreliable.

### Independent oracles (`tests/maze/support/maze-checks.ts`)

Small, separate implementations used by properties so they do not repeat the production code: breadth-first connectivity, Floyd-Warshall all-pairs distances over `length` in integer millimetres, dead-end length from an output Maze (walk from each Degree-1 Junction to a Degree 3 or more Junction), a haversine distance, and a way-keep predicate written directly from Requirement 3.

### Unit tests (examples and edges)

- Way selection table: each `highway` value, service with and without name, `access`, `area`.
- Clipping: a way leaving and re-entering the Bbox gives two segments; a node on the edge counts as inside; missing node, absent node, `NaN`.
- Graph: T junction, cross junction, two ways joined end to end at Degree 2 (no Junction), bridge over a road without a shared node (no Junction), `oneway` ignored, closed loop (Junction at smallest ID, loop Corridor), parallel Corridors.
- Dead ends: length exactly at the threshold is kept, just below is removed.
- Merging and dissolving on small hand-built graphs; component tie-breaks.
- Corridor ID collisions get `~2`, `~3`.
- Treat placement: `L <= S` gives zero Treats; the first-distance formula on a 50 m Corridor.
- Neighbourhood_ID for the Gaslamp preset equals `gaslamp:32.70900:-117.16370:32.71440:-117.15730`.
- Preset checks: missing file, garbage text, missing Bbox value, `south >= north`, `west >= east`, bad Short_Name.
- Real file smoke checks: attribution text, ODbL notice, Short_Name `gaslamp`, Bbox values, query text present.
- Gaslamp build: not an error, at least `minJunctions` (20) Junctions, at least 1 Corridor and at least 1 Treat; two builds with the same Seed have equal counts and total length.
- Fetch_Script helpers: `isEmptyResponse`, `buildPresetJson` contains attribution and ODbL notice; with a stubbed `fetch`, failure, timeout and empty response leave an existing file unchanged and exit non-zero.
- Fetch argument validation (`parseFetchArgs`): no arguments gives `gaslamp` and the Gaslamp Bbox; valid `--name` and `--bbox` are parsed; invalid cases each name the argument and make no request: bad Short_Name (uppercase, empty, 33 characters, path characters), `--bbox` with three or five values, non-numeric or non-finite value, `south >= north`, `west >= east`, a side of 1,500 m accepted and a side just over 1,500 m rejected.
- Stats path argument (`parseStatsArgs`): no argument gives `maze/presets/gaslamp.json`; a given path is used; a missing file at that path gives the unreadable-file failure.
- Stats_Script: output labels and one-decimal length with a good preset; non-zero exit for an unreadable file and for a generator error.
- Source scan (`source-scan.test.ts`): no `Math.random`, `Date.now`, `new Date`, `performance.now` in `/maze/*.ts` (not `scripts/`), no `node:fs`, `node:path`, `fetch(` in the pure modules, no `overpass` outside `scripts/fetch-preset.ts` and the preset file, no `gaslamp` (any case) in `/maze/*.ts` outside `scripts/`, and no source file over 330 lines.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection notes: connected, reachability, simplification invariants and size checks are kept separate because they fail for different reasons. Idempotence of simplification subsumes the "apply until nothing changes" rule. Seed independence, determinism, order independence and Fetch_Time independence are kept as four properties because each exercises a different input transformation. The Treat/Power_Up non-coincidence rule is merged into the treat placement property. Properties 1 to 9 also run on the real Gaslamp preset (Requirement 13.10).

### Property 1: Maze graph is connected

For any OSM_Extract and any valid Seed that yields a Maze, the graph of Junctions and Corridors is connected.

**Validates: Requirements 6.8, 6.9, 6.10, 6.13, 13.1**

### Property 2: Everything is reachable from the Puppy_Start

For any Maze produced from any OSM_Extract and Seed, every Junction, Treat and Power_Up is reachable from the Puppy_Start, and every Treat's Corridor_ID refers to an existing Corridor.

**Validates: Requirements 8.7, 8.8, 9.5, 13.2**

### Property 3: Simplification invariants hold

For any Maze produced from any OSM_Extract and Seed, no Corridor is shorter than the Merge_Distance (so none has zero length), no Dead_End is shorter than the Dead_End_Threshold, every Corridor has a polyline of at least 2 points and a length greater than 0, and no Junction other than a lone-loop Junction has Degree 2.

**Validates: Requirements 6.1, 6.2, 6.5, 6.6, 6.11, 6.12, 12.1, 13.3, 13.9**

### Property 4: Simplification is idempotent

For any Graph built from any OSM_Extract, applying the simplification passes to the already simplified graph returns the same graph.

**Validates: Requirements 6.3, 6.4, 6.7**

### Property 5: Same input and same Seed give byte-identical output

For any OSM_Extract and any valid Seed, generating twice and serialising gives identical JSON text.

**Validates: Requirements 11.3, 11.5, 13.4**

### Property 6: The Seed changes only the seed field

For any OSM_Extract and any two valid Seeds, the two Mazes (or the two errors) are equal in every field except `seed`, and each Maze stores the Seed it was given. The Neighbourhood_ID is equal for both.

**Validates: Requirements 11.1, 11.2, 11.6, 12.11, 13.5**

### Property 7: Serialisation round trip

For any Maze produced from any OSM_Extract and Seed, `serializeMaze(parseMaze(serializeMaze(m)))` equals `serializeMaze(m)`, and the parsed Maze equals `m` in every field including `neighbourhoodId`.

**Validates: Requirements 12.3, 12.4, 12.5, 12.12, 13.6**

### Property 8: Generation never throws

For any OSM_Extract from the Synthetic_Extract_Arbitrary (including missing, absent and non-finite nodes) and any Seed value, `generateMaze` returns a `Result` and does not throw, and the input extract is deep-equal to its copy taken before the call.

**Validates: Requirements 4.4, 10.6, 10.9, 13.7**

### Property 9: Too-small graphs give Maze_Too_Small_Error

For any OSM_Extract and options where the simplified graph has fewer than `minJunctions` Junctions or fewer than `powerUpCount + 2` Junctions, `generateMaze` returns `Maze_Too_Small_Error` with `junctionCount` equal to that count, and no Maze. For any extract with no kept ways, `junctionCount` is 0. For any extract with exactly `minJunctions` Junctions and at least `powerUpCount + 2`, a Maze is returned.

**Validates: Requirements 3.9, 6.14, 9.6, 10.5, 10.7, 10.8, 13.8**

### Property 10: Seed validation

For any value that is not an integer from 0 to 4,294,967,295 (negative, fractional, `NaN`, infinite, too large, non-number), `generateMaze` returns `Invalid_Seed_Error` and no Maze. For any integer in range, the Seed is accepted.

**Validates: Requirements 11.8**

### Property 11: Way selection matches the keep rule

For any list of ways with arbitrary `highway`, `name`, `access` and `area` tags, the kept set equals the set accepted by the independent predicate of Requirement 3, `waysKept + waysExcluded` equals the input length, and the input is not modified.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8**

### Property 12: Clipping keeps everything inside the Bbox

For any OSM_Extract and Bbox, every Junction position and every Corridor vertex of the Maze lies inside the Local_Plane image of the Bbox (edges included), and the Maze `bbox` equals the preset Bbox.

**Validates: Requirements 1.4, 4.1, 4.2**

### Property 13: Corridor geometry and rounding

For any Maze, every Corridor polyline starts at its `from` Junction position and ends at its `to` Junction position, every coordinate is a multiple of 0.01 m, every length and Treat distance is a multiple of 0.001 m, and each `length` is within 0.001 m of the sum of its polyline segment lengths.

**Validates: Requirements 5.7, 5.8, 7.3, 7.5, 7.6**

### Property 14: Identifiers are derived from OSM data only

For any Maze, every Junction_ID is the ID of an OSM node of the input; every Corridor is oriented with `from <= to`; every Corridor_ID is unique and matches `{from}-{to}`, `{from}-{to}-{firstInterior}` or one of those with a `~k` suffix; and for any permutation of the `nodes` and `ways` arrays of the input, the resulting Maze is identical.

**Validates: Requirements 5.10, 5.11, 5.12, 5.13, 5.14, 5.15**

### Property 15: Junction and Corridor construction matches the graph oracle

For any OSM_Extract built with thresholds that disable simplification (`deadEndThreshold` 0 and a tiny `mergeDistance`), the Junctions of the built graph are exactly the clipped graph nodes with Degree not 2 (plus one per closed loop), and the Corridor count equals the number of chains between them, including parallel chains.

**Validates: Requirements 5.1, 5.2, 5.5, 5.6, 5.9**

### Property 16: Treat placement formula

For any Corridor of length L and spacing S, with L > S there are `floor(L/S)` Treats at distances `(L - (n-1)S)/2 + kS` within 0.01 m, with L <= S there are none, and every Treat distance is greater than 0 and less than L. No Treat sits on a Junction, so no Treat shares a position with a Power_Up.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7**

### Property 17: Power-ups follow farthest-point selection

For any Maze, there are exactly `powerUpCount` Power-Ups on distinct Junctions other than Puppy_Start and Den, and replaying the greedy selection with all-pairs distances from the oracle (maximum of the minimum distance to Puppy_Start, Den and earlier choices, ties to the smallest Junction_ID) gives the same set.

**Validates: Requirements 9.1, 9.2, 9.3, 9.4**

### Property 18: Puppy_Start and Den

For any Maze, `puppyStart` is the Junction nearest the origin (ties to the smallest ID), `den` is the Junction with the greatest Path_Length from `puppyStart` (ties to the smallest ID), and the two differ.

**Validates: Requirements 10.1, 10.2, 10.3, 10.4**

### Property 19: Projection accuracy

For any two points inside a Bbox whose longest side is at most 5,000 m and that are at least 10 m apart, the Local_Plane distance differs from the haversine distance by at most 0.5 percent plus 0.02 m, and the Bbox centre maps to (0, 0).

**Validates: Requirements 7.1, 7.2, 7.4**

### Property 20: Neighbourhood_ID derivation

For any valid Short_Name, any valid Bbox, any Fetch_Time and any Seed, the Neighbourhood_ID matches `{shortName}:{south}:{west}:{north}:{east}` with each value written with exactly 5 decimals, and is the same for any two Preset_Files that share the Short_Name and Bbox.

**Validates: Requirements 12.9, 12.10, 12.11**

### Property 21: Fetch_Time does not affect the Maze

For any OSM_Extract and any two Fetch_Time values, the two Preset_Files give byte-identical serialised Mazes for the same Seed.

**Validates: Requirements 2.15**

### Property 22: Invalid presets are rejected

For any Preset_File text that has an incomplete or non-finite Bbox, `south >= north`, `west >= east`, a missing Short_Name, or a Short_Name that breaks the pattern, `parsePreset` returns `Preset_Error` naming the cause and no Maze is built. For any unreadable or unparseable text the result is a `Preset_Error`.

**Validates: Requirements 1.5, 1.8, 2.14**

### Property 23: Invalid Maze JSON is rejected with the field name

For any valid serialised Maze and any single mutation (remove a required field, change a field type, change the attribution, break the Neighbourhood_ID format, point a reference at a missing Junction or Corridor), `parseMaze` returns a `ParseError` whose `field` names the mutated field or reference; for any text that is not syntactically valid JSON it returns a `ParseError` and no Maze.

**Validates: Requirements 12.6, 12.7, 12.8, 12.13**

## Requirement coverage notes

- Requirements 2.1 to 2.4, 2.8 to 2.13, 15.3 to 15.6 and 16.x are checked by the unit and smoke tests listed above, not by properties, because they concern one-off I/O, fixed files or repository conventions.
- Requirement 15.1 and 15.2 are example tests on the real preset.
- Requirement 13.13 to 13.15 are met by the npm scripts and folder layout above.
