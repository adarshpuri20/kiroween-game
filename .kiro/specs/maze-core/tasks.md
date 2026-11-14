# Implementation Plan: maze-core

## Overview

Build `maze-core` in TypeScript (strict mode) as small pure modules in `/maze`, with I/O only in the edge modules (`preset-io.ts`, `build-from-file.ts`, `scripts/fetch-preset.ts`, `scripts/stats.ts`; the pure `scripts/fetch-args.ts` holds the fetch argument parsing). The generator works on any valid Preset_File and has no Gaslamp-specific logic; Gaslamp is data plus script defaults. Work one task group at a time, in order. Each group ends with the tests for that group passing before the next group starts.

Order of work: project setup, preset parsing, fetch script and cached Gaslamp preset, projection/selection/clipping, test support (real preset loader, Synthetic_Extract_Arbitrary, oracles), graph build and simplification, identifiers and placement, generator and serialiser, property tests on both synthetic extracts and the real Gaslamp preset, stats script, conventions scan.

Rules for every task:

- Run the tests for the task after finishing it. Use `npx vitest run <path>` for a single file, and `npm test` at checkpoints.
- Run PowerShell commands as separate lines or joined with `;`. Never use `&&`.
- Tests read files only. No test makes a network request.
- All property tests are required, run at least 100 cases (shared `prop-config.ts`), end in `.prop.test.ts`, and carry the tag comment `Feature: maze-core, Property N: <title>`. Each core property runs on Synthetic_Extract_Arbitrary extracts and on the real Gaslamp preset.

## Tasks

- [x] 1. Project setup and tooling
  - [x] 1.1 Create `package.json`, `tsconfig.json`, `vitest.config.ts` and `.gitignore`, and install pinned dependencies
    - Create `package.json` with scripts `test` (`vitest run`), `test:prop` (`vitest run .prop.test.ts`), `typecheck` (`tsc --noEmit`), `fetch:preset` (`tsx maze/scripts/fetch-preset.ts`) and `stats` (`tsx maze/scripts/stats.ts`)
    - Install each package with its own command, for example `npm install --save-exact --save-dev typescript`, then `vitest`, `fast-check`, `tsx`, `@types/node`
    - Confirm `package.json` has no `^`, `~` or ranges, and that `package-lock.json` exists
    - `tsconfig.json` uses strict mode and includes `maze` and `tests`; `.gitignore` ignores `node_modules`
    - Add no rendering, input, game loop, monster, MCP, address lookup or hosting code
    - _Requirements: 13.13, 13.14, 13.15, 16.1, 16.4, 16.5, 16.6_

  - [x] 1.2 Add shared property config and a smoke test
    - Create `tests/maze/support/prop-config.ts` exporting the shared fast-check parameters (`numRuns: 100`, default `verbose` so the test name, shrunk counterexample and seed are reported)
    - Create `tests/maze/prop-config.test.ts` asserting `numRuns >= 100`, so `npm test` has a passing file
    - Run `npm test` and `npm run typecheck`
    - _Requirements: 13.11, 13.12, 13.15_

- [x] 2. Core types, options, seed and preset parsing
  - [x] 2.1 Create `maze/types.ts`, `maze/errors.ts` and `maze/options.ts`
    - Define the types and `Result`, error types, `DEFAULT_OPTIONS` (40, 8, 12, 20, 4), `resolveOptions`, `validateSeed`, `GENERATOR_VERSION = "1.0.0"` and `ATTRIBUTION`
    - `validateSeed` accepts only integers from 0 to 4294967295 and returns `Invalid_Seed_Error` otherwise
    - _Requirements: 11.1, 11.8, 12.1, 12.2_

  - [x] 2.2 Create `maze/neighbourhood-id.ts`, `maze/preset.ts` and `maze/preset-io.ts`
    - `neighbourhoodId(shortName, bbox)` writes each Bbox value with exactly 5 decimals and writes `-0.00000` as `0.00000`
    - `parsePreset(text)` checks JSON, Bbox (four finite numbers, south < north, west < east) and Short_Name pattern in that order, returns `Preset_Error` with cause and field, ignores `fetchTime`
    - Export `checkBbox(bbox)` and `isValidShortName(name)` from `preset.ts`, used by `parsePreset` and by the fetch script argument check. Apply no Bbox size limit in the generator
    - Add pure helpers `buildPresetJson(response, meta)` and `isEmptyResponse` to `preset.ts` for the fetch script
    - `readPresetText(path)` (edge) maps missing and unreadable files to `Preset_Error` and makes no network call
    - _Requirements: 1.3, 1.5, 1.6, 1.8, 2.4, 2.5, 2.8, 2.9, 2.14, 2.15, 12.9, 12.10, 12.11_

  - [x] 2.3 Write unit tests for options, seed, Neighbourhood_ID and preset parsing
    - Seed table (valid edges 0 and 4294967295, negative, fractional, NaN, infinite, too large, non-number)
    - Preset checks: missing file, garbage text, missing Bbox value, `south >= north`, `west >= east`, bad Short_Name; `fetchTime` ignored
    - Neighbourhood_ID for the Gaslamp Bbox equals `gaslamp:32.70900:-117.16370:32.71440:-117.15730`
    - Run `npx vitest run tests/maze`
    - _Requirements: 1.5, 1.8, 11.8, 12.9, 2.14_

  - [x] 2.4 Write property test for seed validation
    - File: `tests/maze/options.prop.test.ts`
    - **Property 10: Seed validation**
    - Test `validateSeed` here; the `generateMaze` side is covered again in task 15.7
    - **Validates: Requirements 11.8**

  - [x] 2.5 Write property test for Neighbourhood_ID derivation
    - File: `tests/maze/neighbourhood-id.prop.test.ts`
    - **Property 20: Neighbourhood_ID derivation**
    - **Validates: Requirements 12.9, 12.10, 12.11**

  - [x] 2.6 Write property test for invalid presets
    - File: `tests/maze/preset.prop.test.ts`
    - **Property 22: Invalid presets are rejected**
    - **Validates: Requirements 1.5, 1.8, 2.14**

- [x] 3. Checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 4. Fetch script and cached Gaslamp preset
  - [x] 4.1 Create `maze/scripts/fetch-preset.ts`
    - Create `maze/scripts/fetch-args.ts` with a pure `parseFetchArgs(argv)` returning the Short_Name, Bbox, endpoint and timeout, or an error naming the invalid argument and the reason. Defaults are constants at the top of this file: Short_Name `gaslamp` and the Gaslamp Bbox from the design
    - Arguments: `--name <Short_Name>`, `--bbox <south,west,north,east>` (a quoted comma list), `--endpoint`, `--timeout-ms`
    - Validate before any request or file access: Short_Name with `isValidShortName`, Bbox as four finite numbers, `checkBbox` (south < north, west < east), and each side at most 1,500 m measured in the Local_Plane with `makeProjection`
    - The script builds the Overpass query from the parsed values and stores the query text verbatim; the output path is `maze/presets/<Short_Name>.json`
    - Exactly one `fetch` POST, no retries, to `https://overpass-api.de/api/interpreter` (overridable with `--endpoint`), `User-Agent` `kiroween-game-maze-core/1.0.0 (preset fetch)`, `AbortController` timeout from `--timeout-ms` (default 60000)
    - Invalid arguments print the argument name and reason to stderr and exit 1 with no request and no file change
    - Failures (network error, `HTTP <status>`, `timeout after <n> ms`, `invalid response`, `no data was returned`) print the reason to stderr and exit 1 before touching the output file
    - On success write `maze/presets/<Short_Name>.json.tmp` and rename over the target; `fetchTime` is the only clock read in the repository
    - Keep the network call and file writes in an exported function that accepts a `fetch` implementation and file operations, so tests can stub them
    - `fetch-preset.ts` is the only file that references the Overpass endpoint
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 2.16, 2.17_

  - [x] 4.2 Write unit tests for the fetch script arguments, helpers and failure paths
    - File for arguments: `tests/maze/scripts/fetch-args.test.ts`. No arguments gives `gaslamp` and the Gaslamp Bbox; valid `--name` and `--bbox` are parsed
    - Invalid arguments each name the argument and reason: bad Short_Name (uppercase, empty, 33 characters, path characters), `--bbox` with three or five values, non-numeric or non-finite value, `south >= north`, `west >= east`, a side of exactly 1,500 m accepted, a side just over 1,500 m rejected
    - With a stubbed `fetch`: an invalid argument makes no request, exits non-zero and leaves existing files unchanged
    - `isEmptyResponse`, and `buildPresetJson` contains attribution `© OpenStreetMap contributors` and the ODbL notice
    - With a stubbed `fetch`: network error, non-2xx, timeout and empty response each leave an existing file byte-for-byte unchanged and report a non-zero exit
    - Run `npx vitest run tests/maze/scripts`
    - _Requirements: 2.8, 2.9, 2.10, 2.12, 2.13, 2.16, 2.17_

  - [x] 4.3 Fetch and cache the real Gaslamp preset (needs confirmation before running)
    - **Confirmation gate:** this step sends one real request to the Overpass API. Ask Forest or the developer to confirm before running it. Do not run it without a clear yes.
    - After confirmation run `npm run fetch:preset` once with no arguments, so the Gaslamp defaults apply. Do not retry on failure; report the reason and ask.
    - Check that `maze/presets/gaslamp.json` exists, has Short_Name `gaslamp`, the Bbox, query text, `fetchTime`, the attribution text, the ODbL notice and a non-empty `elements` array
    - Commit-ready: leave the file as written by the script
    - _Requirements: 1.2, 1.6, 1.7, 2.1, 2.4, 2.8, 2.9_

  - [x] 4.4 Write smoke tests for the real preset file
    - File: `tests/maze/presets/gaslamp.test.ts`
    - Assert attribution text, ODbL notice, Short_Name `gaslamp`, Bbox values, query text present, `parsePreset` succeeds, and Neighbourhood_ID equals `gaslamp:32.70900:-117.16370:32.71440:-117.15730`
    - Run `npx vitest run tests/maze/presets`
    - _Requirements: 1.2, 1.3, 1.7, 2.4, 2.8, 2.9, 16.2_

- [x] 5. Checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 6. Projection, way selection and clipping
  - [x] 6.1 Create `maze/projection.ts`
    - `makeProjection(bbox)` with the equirectangular formula and R = 6371008.8, plus `round2`, `round3`, `toMm` (all normalising `-0`), and an inverse used by test support
    - Return the Bbox centre as the origin
    - _Requirements: 7.1, 7.2, 7.4, 7.5, 7.6_

  - [x] 6.2 Create `maze/select-ways.ts`
    - Apply the keep rule (area, access, highway list, named service) and return `kept` sorted by way ID, `waysKept` and `waysExcluded`
    - Copy before sorting so the input is never mutated
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 10.9_

  - [x] 6.3 Create `maze/clip.ts`
    - Build the node map (first occurrence wins), treat missing, absent and non-finite nodes as outside, edge counts as inside
    - Split each kept way into runs of inside nodes, collapse consecutive identical IDs, drop runs shorter than 2, add no interpolated nodes
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [x] 6.4 Write unit tests for projection, way selection and clipping
    - Projection: centre maps to (0, 0), rounding to 0.01 m and 0.001 m, `-0` normalised
    - Way selection table: each `highway` value, service with and without name (and empty name), `access`, `area`, counts, input not mutated
    - Clipping: a way leaving and re-entering gives two segments; edge node inside; missing node, absent node, `NaN`; zero kept ways case
    - Run `npx vitest run tests/maze/projection.test.ts tests/maze/select-ways.test.ts tests/maze/clip.test.ts`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.1, 4.2, 4.4, 7.1, 7.5, 7.6_

  - [x] 6.5 Write property test for projection accuracy
    - File: `tests/maze/projection.prop.test.ts`
    - **Property 19: Projection accuracy**
    - Uses the haversine oracle from task 7.2
    - **Validates: Requirements 7.1, 7.2, 7.4**

  - [x] 6.6 Write property test for way selection
    - File: `tests/maze/select-ways.prop.test.ts`
    - **Property 11: Way selection matches the keep rule**
    - Uses the independent keep predicate from task 7.2
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8**

- [x] 7. Test support: real preset loader, Synthetic_Extract_Arbitrary and oracles
  - [x] 7.1 Create `tests/maze/support/gaslamp.ts` and `tests/maze/support/synthetic-extract.ts`
    - `gaslamp.ts` reads and parses `maze/presets/gaslamp.json` once (test edge, no network)
    - `synthetic-extract.ts` is built only from fast-check arbitraries and the inverse projection, over the Gaslamp Bbox: grid with removed segments and edge-crossing rows, dead-end spurs (under, at, over threshold), near-duplicate nodes 1 to 7 m away, tag variety (kept highways, named and unnamed service, motorway, missing or other highway, `access` private/no/permitted, `area=yes`, `oneway`), defects (missing `lat`/`lon`/`NaN`, dangling node references, crossing without shared node), and a shuffle of `nodes` and `ways`
    - _Requirements: 13.10, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8_

  - [x] 7.2 Create `tests/maze/support/maze-checks.ts` (independent oracles)
    - Breadth-first connectivity, Floyd-Warshall all-pairs distances over `length` in integer millimetres, dead-end length from an output Maze, haversine distance, and a way-keep predicate written directly from Requirement 3
    - Do not import production graph code
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 6.12, 6.13, 7.2_

  - [x] 7.3 Write unit tests for the Synthetic_Extract_Arbitrary coverage and oracles
    - File: `tests/maze/support/support.test.ts`
    - A fixed set of `fc.sample` outputs covers each feature in Requirement 14 (removed segments, spur lengths, near-duplicates, named and unnamed service, private and no access, `area=yes`, Bbox-crossing ways)
    - Oracle checks on tiny hand-built graphs
    - Run `npx vitest run tests/maze/support`
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8_

- [x] 8. Checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 9. Graph build and simplification
  - [x] 9.1 Create `maze/graph-build.ts`
    - Project inside nodes with `round2`, number edges by (way ID, segment order, position), compute Degree, create Junctions where Degree is not 2, trace Corridors in ascending Junction_ID with integer `lengthMm`
    - Support parallel Corridors, ignore `oneway`, never join crossing ways without a shared node, and create the smallest-ID Junction and a loop Corridor for closed loops
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 7.5, 7.6_

  - [x] 9.2 Create `maze/dead-ends.ts`
    - One pass on a snapshot: walk from each Degree-1 Junction to a Junction of Degree 3 or more, remove walks strictly shorter than the threshold in millimetres, leave isolated paths alone
    - _Requirements: 6.1, 6.2, 4.3_

  - [x] 9.3 Create `maze/merge.ts`
    - Union-find over Junctions closer than the merge distance (integer centimetres), keep the smallest ID and its position, remap Corridor ends, recompute lengths, drop self-loops shorter than the merge distance
    - _Requirements: 6.3, 6.4, 6.5, 5.10_

  - [x] 9.4 Create `maze/dissolve.ts`
    - Dissolve Degree-2 Junctions smallest ID first, join the two Corridors (the Junction vertex stays as an interior vertex with its OSM ID), keep a lone-loop Junction
    - _Requirements: 6.6, 5.2, 5.6_

  - [x] 9.5 Create `maze/simplify.ts`
    - Fixed-point loop of dead-end removal, merging and dissolving until none changes the graph
    - _Requirements: 6.7_

  - [x] 9.6 Create `maze/components.ts`
    - Keep the component with the most Junctions, ties by total length, then by smallest Junction_ID
    - _Requirements: 6.8, 6.9, 6.10, 6.13_

  - [x] 9.7 Write unit tests for graph build, dead ends, merging, dissolving and components
    - Graph: T junction, cross junction, two ways joined end to end (no Junction), bridge without shared node, `oneway` ignored, closed loop, parallel Corridors
    - Dead ends: length exactly at the measured threshold is kept, just below is removed
    - Merging and dissolving on small hand-built graphs; component tie-breaks; simplification invariants on a small example
    - Run `npx vitest run tests/maze/graph-build.test.ts tests/maze/dead-ends.test.ts tests/maze/merge.test.ts tests/maze/dissolve.test.ts tests/maze/simplify.test.ts tests/maze/components.test.ts`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.6, 5.9, 6.1, 6.2, 6.3, 6.5, 6.6, 6.8, 6.9, 6.10_

  - [x] 9.8 Write property test for simplification idempotence
    - File: `tests/maze/simplify.prop.test.ts`
    - **Property 4: Simplification is idempotent**
    - Compose `selectWays`, `clipWays`, `buildGraph`, `simplify` directly; run on synthetic extracts and on the real Gaslamp preset
    - **Validates: Requirements 6.3, 6.4, 6.7**

  - [x] 9.9 Write property test for Junction and Corridor construction
    - File: `tests/maze/graph-build.prop.test.ts`
    - **Property 15: Junction and Corridor construction matches the graph oracle**
    - Disable simplification with `deadEndThreshold` 0 and a tiny `mergeDistance`; run on synthetic extracts and on the real Gaslamp preset
    - **Validates: Requirements 5.1, 5.2, 5.5, 5.6, 5.9**

- [x] 10. Checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 11. Identifiers, shortest paths, start, den, power-ups and treats
  - [x] 11.1 Create `maze/corridor-ids.ts`
    - Orient Corridors low to high Junction_ID (loops by first and last interior OSM ID), derive IDs `{low}-{high}-{firstInterior}` or `{low}-{high}`, resolve collisions with `~2`, `~3` by length then vertex list
    - _Requirements: 5.11, 5.12, 5.13, 5.14, 5.15_

  - [x] 11.2 Create `maze/shortest-paths.ts`
    - Dijkstra over integer millimetres with a binary heap ordered by (distance, Junction_ID)
    - _Requirements: 10.2, 9.3_

  - [x] 11.3 Create `maze/start-den.ts`
    - Puppy_Start is the Junction nearest the origin (integer centimetres, ties to smallest ID); Den is the farthest by Path_Length (ties to smallest ID)
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

  - [x] 11.4 Create `maze/power-ups.ts`
    - Greedy farthest-point selection from Puppy_Start, Den and earlier choices, ties to smallest ID, output sorted by Junction_ID
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [x] 11.5 Create `maze/treats.ts`
    - For `L > S`, `n = floor(L / S)`, first distance `(L - (n - 1) * S) / 2`, step `S`, all `round3`; none for `L <= S`; sorted by Corridor_ID then distance
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

  - [x] 11.6 Write unit tests for identifiers, paths, start, den, power-ups and treats
    - Corridor_ID collisions get `~2`, `~3`; loop orientation
    - Treats: `L <= S` gives zero, first-distance formula on a 50 m Corridor
    - Dijkstra, Puppy_Start, Den and power-up picks on a small hand-built graph, including ties
    - Run `npx vitest run tests/maze/corridor-ids.test.ts tests/maze/shortest-paths.test.ts tests/maze/start-den.test.ts tests/maze/power-ups.test.ts tests/maze/treats.test.ts`
    - _Requirements: 5.11, 5.12, 5.13, 5.14, 8.1, 8.2, 8.3, 9.3, 9.4, 10.1, 10.2, 10.3_

- [x] 12. Checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 13. Generator, serialiser and file entry point
  - [x] 13.1 Create `maze/generate.ts`
    - `generateMaze` and `generateMazeDetailed`: validate Seed first, then select, clip, build, simplify, largest component, size check (`Maze_Too_Small_Error` with `junctionCount`, `minJunctions`, `powerUpCount`), finalise IDs, start/den, power-ups, treats, and assemble the Maze with attribution, generator version, Neighbourhood_ID, Bbox and origin
    - No `throw`, no randomness, no clock, no I/O; the Seed is only copied into the Maze; the input extract is never modified
    - _Requirements: 3.9, 6.14, 9.6, 10.5, 10.6, 10.7, 10.8, 10.9, 11.2, 11.3, 11.7, 11.8, 12.1, 12.2, 12.9, 12.10_

  - [x] 13.2 Create `maze/serialize.ts`
    - Compact JSON, fixed key order, arrays sorted by Junction_ID numerically, Corridor_ID and `corridorId` by UTF-16 order, Treats by `corridorId` then distance, Power-Ups by `junctionId`
    - _Requirements: 12.3, 12.5_

  - [x] 13.3 Create `maze/parse-maze.ts`
    - Validate in order: JSON syntax (`(json)`), required fields and types (seed in range), attribution, Neighbourhood_ID format, polyline of at least 2 points, references (naming the field such as `treats[4].corridorId`)
    - _Requirements: 12.4, 12.6, 12.7, 12.8, 12.12, 12.13_

  - [x] 13.4 Create `maze/build-from-file.ts` and `maze/index.ts`
    - `buildMazeFromFile(path, seed, options)` reads the preset through `preset-io.ts`, parses it and calls `generateMaze`; `index.ts` exports the public API
    - _Requirements: 1.5, 2.5, 2.6, 2.14, 15.4_

  - [x] 13.5 Write unit tests for the generator, serialiser and Gaslamp build
    - Gaslamp build with default options returns a Maze, not an error, with at least `minJunctions` (20) Junctions, at least 1 Corridor and at least 1 Treat; two builds with the same Seed have equal Junction count, Corridor count, total length and Treat count
    - Serialise then parse then serialise gives the same bytes on the Gaslamp Maze; `parseMaze` rejects invalid JSON, a missing field, a wrong attribution, a bad Neighbourhood_ID and a dangling reference with the field name
    - `Maze_Too_Small_Error` for an empty extract (`junctionCount` 0) and `Invalid_Seed_Error` for a bad Seed
    - Run `npx vitest run tests/maze`
    - _Requirements: 3.9, 10.5, 10.7, 11.8, 12.4, 12.5, 12.6, 12.7, 12.8, 12.13, 15.1, 15.2_

- [x] 14. Checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 15. Property tests on the generator (synthetic extracts and the real Gaslamp preset)
  - [x] 15.1 Write property test for connectivity
    - File: `tests/maze/connected.prop.test.ts`
    - **Property 1: Maze graph is connected**
    - **Validates: Requirements 6.8, 6.9, 6.10, 6.13, 13.1**

  - [x] 15.2 Write property test for reachability
    - File: `tests/maze/reachable.prop.test.ts`
    - **Property 2: Everything is reachable from the Puppy_Start**
    - **Validates: Requirements 8.7, 8.8, 9.5, 13.2**

  - [x] 15.3 Write property test for simplification invariants
    - File: `tests/maze/invariants.prop.test.ts`
    - **Property 3: Simplification invariants hold**
    - **Validates: Requirements 6.1, 6.2, 6.5, 6.6, 6.11, 6.12, 12.1, 13.3, 13.9**

  - [x] 15.4 Write property test for determinism
    - File: `tests/maze/determinism.prop.test.ts`
    - **Property 5: Same input and same Seed give byte-identical output**
    - **Validates: Requirements 11.3, 11.5, 13.4**

  - [x] 15.5 Write property test for Seed independence
    - File: `tests/maze/seed.prop.test.ts`
    - **Property 6: The Seed changes only the seed field**
    - **Validates: Requirements 11.1, 11.2, 11.6, 12.11, 13.5**

  - [x] 15.6 Write property test for the serialisation round trip
    - File: `tests/maze/serialize.prop.test.ts`
    - **Property 7: Serialisation round trip**
    - **Validates: Requirements 12.3, 12.4, 12.5, 12.12, 13.6**

  - [x] 15.7 Write property test for generation never throwing
    - File: `tests/maze/no-throw.prop.test.ts`
    - **Property 8: Generation never throws**
    - Include non-seed values for the `generateMaze` side of Property 10 (`Invalid_Seed_Error`, no Maze)
    - **Validates: Requirements 4.4, 10.6, 10.9, 11.8, 13.7**

  - [x] 15.8 Write property test for too-small graphs
    - File: `tests/maze/too-small.prop.test.ts`
    - **Property 9: Too-small graphs give Maze_Too_Small_Error**
    - On the real preset set `minJunctions` to the real Junction count plus 1; also cover exactly `minJunctions` Junctions returning a Maze and extracts with no kept ways
    - **Validates: Requirements 3.9, 6.14, 9.6, 10.5, 10.7, 10.8, 13.8**

  - [x] 15.9 Write property test for clipping inside the Bbox
    - File: `tests/maze/bbox.prop.test.ts`
    - **Property 12: Clipping keeps everything inside the Bbox**
    - **Validates: Requirements 1.4, 4.1, 4.2**

  - [x] 15.10 Write property test for geometry and rounding
    - File: `tests/maze/geometry.prop.test.ts`
    - **Property 13: Corridor geometry and rounding**
    - **Validates: Requirements 5.7, 5.8, 7.3, 7.5, 7.6**

  - [x] 15.11 Write property test for identifiers and order independence
    - File: `tests/maze/ids.prop.test.ts`
    - **Property 14: Identifiers are derived from OSM data only**
    - **Validates: Requirements 5.10, 5.11, 5.12, 5.13, 5.14, 5.15**

  - [x] 15.12 Write property test for treat placement
    - File: `tests/maze/treats.prop.test.ts`
    - **Property 16: Treat placement formula**
    - Check both the `treats` function over arbitrary `L` and `S` and the Treats of generated Mazes
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7**

  - [x] 15.13 Write property test for power-up selection
    - File: `tests/maze/power-ups.prop.test.ts`
    - **Property 17: Power-ups follow farthest-point selection**
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.4**

  - [x] 15.14 Write property test for Puppy_Start and Den
    - File: `tests/maze/start-den.prop.test.ts`
    - **Property 18: Puppy_Start and Den**
    - **Validates: Requirements 10.1, 10.2, 10.3, 10.4**

  - [x] 15.15 Write property test for Fetch_Time independence
    - File: `tests/maze/fetch-time.prop.test.ts`
    - **Property 21: Fetch_Time does not affect the Maze**
    - **Validates: Requirements 2.15**

  - [x] 15.16 Write property test for invalid Maze JSON
    - File: `tests/maze/parse-maze.prop.test.ts`
    - **Property 23: Invalid Maze JSON is rejected with the field name**
    - **Validates: Requirements 12.6, 12.7, 12.8, 12.13**

- [x] 16. Checkpoint - Ensure all tests pass
  - Run `npm test`, `npm run test:prop` and `npm run typecheck`. Confirm `test:prop` runs only `.prop.test.ts` files. Ensure all tests pass, ask the user if questions arise.

- [x] 17. Stats script
  - [x] 17.1 Create `maze/scripts/stats.ts`
    - Export a pure `parseStatsArgs(argv)` that returns the first positional argument as the preset path, or the default `maze/presets/gaslamp.json` when none is given (the only place the Gaslamp path appears in the script)
    - Build the Maze with `buildMazeFromFile(path, 0)` and print `Junctions: <n>`, `Corridors: <n>`, `Total corridor length (m): <x.x>` and `Treats: <n>`, then exit 0
    - Unreadable file: print `Could not read preset file: <path>` to stderr and exit 1; any other generator error: print the cause, print no statistics, exit 1
    - Put the logic in an exported function that returns output text and exit code, so tests can call it; make no network request
    - _Requirements: 15.3, 15.4, 15.5, 15.6, 15.7, 15.8_

  - [x] 17.2 Write unit tests for the stats script and its path argument
    - Output labels and one-decimal length with the real preset; non-zero exit and no statistics for an unreadable file and for a generator error
    - Path argument: `parseStatsArgs` with no argument gives `maze/presets/gaslamp.json`; with a given path it returns that path; the script run on a given nonexistent path prints `Could not read preset file: <path>` and exits non-zero
    - Run `npx vitest run tests/maze/scripts/stats.test.ts`
    - _Requirements: 15.3, 15.5, 15.6, 15.7, 15.8_

  - [x] 17.3 Run the stats script on the real preset
    - Run `npm run stats` (local, no network, no argument) and check the four labelled lines and exit status zero
    - _Requirements: 15.1, 15.3, 15.4, 15.8_

- [x] 18. Conventions checks
  - [x] 18.1 Write the source scan test
    - File: `tests/maze/source-scan.test.ts`
    - No `Math.random`, `Date.now`, `new Date`, `performance.now` in `/maze/*.ts` (not `scripts/`); no `node:fs`, `node:path` or `fetch(` in the pure modules; no `overpass` outside `scripts/fetch-preset.ts` and the preset file; no `gaslamp` (any case) in `/maze/*.ts` outside `scripts/`, so Gaslamp appears only as data and as script defaults; no source file over 330 lines
    - Run `npx vitest run tests/maze/source-scan.test.ts`
    - _Requirements: 1.1, 2.11, 11.4, 11.7, 16.1, 16.3_

  - [ ]* 18.2 Add extra edge-case unit tests for tie-breaks
    - File: `tests/maze/ties.test.ts`
    - Extra hand-built cases for merge clusters, component ties and Puppy_Start ties beyond the basic coverage
    - _Requirements: 6.3, 6.9, 6.10, 10.3_

  - [ ]* 18.3 Add a short README for refreshing the preset
    - File: `maze/README.md`
    - Explain `npm run fetch:preset`, the one-request rule, and the OSM attribution and ODbL notice
    - _Requirements: 2.1, 2.8, 2.9_

- [x] 19. Final checkpoint - Ensure all tests pass
  - Run `npm run typecheck`, `npm test`, `npm run test:prop` and `npm run stats`. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional (extra edge-case tests and a README). Everything else is required, including every property test, the fetch script, the cached Gaslamp preset, the stats script, npm scripts and the pinned dependency setup.
- Task 4.3 sends one real Overpass request. Forest or the developer must confirm before it runs.
- Each task references the granular requirements it covers; each property task names its design property and the requirements it validates.
- All commands are PowerShell: separate lines or `;`, never `&&`.
- Out of scope: rendering, input, game loop, monsters, MCP server, address lookup, hosting, stage picking and high scores.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["2.2"] },
    { "id": 4, "tasks": ["2.3", "2.4", "2.5", "2.6"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["4.2", "4.3"] },
    { "id": 7, "tasks": ["4.4"] },
    { "id": 8, "tasks": ["6.1"] },
    { "id": 9, "tasks": ["6.2", "6.3"] },
    { "id": 10, "tasks": ["6.4", "7.1", "7.2"] },
    { "id": 11, "tasks": ["6.5", "6.6", "7.3"] },
    { "id": 12, "tasks": ["9.1"] },
    { "id": 13, "tasks": ["9.2", "9.3", "9.4"] },
    { "id": 14, "tasks": ["9.5"] },
    { "id": 15, "tasks": ["9.6"] },
    { "id": 16, "tasks": ["9.7", "9.8", "9.9"] },
    { "id": 17, "tasks": ["11.1", "11.2", "11.5"] },
    { "id": 18, "tasks": ["11.3", "11.4"] },
    { "id": 19, "tasks": ["11.6"] },
    { "id": 20, "tasks": ["13.1"] },
    { "id": 21, "tasks": ["13.2", "13.3"] },
    { "id": 22, "tasks": ["13.4"] },
    { "id": 23, "tasks": ["13.5"] },
    { "id": 24, "tasks": ["15.1", "15.2", "15.3", "15.4", "15.5", "15.6", "15.7", "15.8", "15.9", "15.10", "15.11", "15.12", "15.13", "15.14", "15.15", "15.16", "17.1"] },
    { "id": 25, "tasks": ["17.2", "17.3", "18.1", "18.2", "18.3"] }
  ]
}
```
