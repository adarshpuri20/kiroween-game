# Maze Dual Carriageway and Edge Wraps Bugfix Design

## Overview

Two defects in the maze generator under `maze/`. (1) OSM maps some streets as two one-way carriageways about 11 m apart; the maze keeps two corridors and two Treat_Rows while the renderer draws one 22 m ribbon, and junctions 8 to 12 m apart stay separate. (2) `findPortals` in `maze/portals.ts` pairs only opposite edges within `PORTAL_MAX_OFFSET` 0.25, so 8 of the 9 Gaslamp Edge_Ends are dead ends.

Fix approach, all inside `maze/` and pure:
- New settle stage after `simplify` in `generateMazeDetailed` (`maze/generate.ts`): a fixed-point loop of `simplify`, a 12 m junction merge with centroid position, and a carriageway collapse.
- `findPortals` is rewritten: opposite edges first with no offset limit, then nearest leftover on another edge, then End_Caps.
- `GENERATOR_VERSION` goes from `1.1.0` to `1.2.0`. The schema gains one optional field (`endCaps`) and the `portals` validator accepts adjacent-side links.

Nothing in `game/sim`, `planner/`, `mcp-server/` or `game/render3d/` changes (checked, see Downstream Impact).

Findings that shape the design (read from the code):
- `maze/presets/gaslamp.json` is the raw Overpass extract, not a built maze. The maze is built at run time by `generateMaze` (`game/stages.ts` `buildStageMaze`, `mcp-server/presets.ts` `buildMazeFromFile`). "Regenerating the preset" therefore means no refetch; the new generator output replaces the old one.
- `buildGraph` (`maze/graph-build.ts`) never reads `oneway`; corridors do not know their way. `select-ways.ts` keeps `tags`, and the Gaslamp extract has 54 of 87 kept ways tagged one-way.
- `mergeJunctions` (`maze/merge.ts`) keeps the smallest ID and that member's position (no centroid) and drops self-loops shorter than `mergeDistance`.
- `parse-maze.ts` `checkPortals` rejects links whose sides are not opposite, so leftover pairing on adjacent edges needs a validator change.
- `assignCorridorIds` (`maze/corridor-ids.ts`) builds IDs from `interior[0].osm`, so synthetic centreline vertices must carry an `osm` value.

## Glossary

- **Bug_Condition (C)**: `isBugCondition1` or `isBugCondition2` from `bugfix.md`: a Carriageway_Pair or a junction pair under 12 m exists, or an Edge_End is neither in a portal nor a reported End_Cap.
- **Property (P)**: After the fix none of those exist, and the maze properties hold.
- **Preservation**: Mazes with no Bug_Condition are byte-identical to the old output except `generatorVersion`.
- **Carriageway_Pair, Collapse, Centreline_Corridor, Close_Junction_Merge, Edge_End, End_Cap, Leftover_Pairing, Treat_Row, Travelled_Path**: as in `bugfix.md`.
- **dir**: new optional field on `GCorridor` (`maze/graph-types.ts`): `1` if every edge of the corridor is one-way in vertex order, `-1` if one-way against it, `0` or absent otherwise.
- **settle**: new function `settleGraph` in `maze/settle.ts` that runs the fixed-point loop.
- **Chord pair**: the end junctions of two corridors matched for joining.

## Bug Details

### Bug Condition

The bug manifests when the graph holds two corridors that share one drawn ribbon, or two junctions closer than 12 m, or when an Edge_End has no partner. `simplify` only merges below 8 m and never compares corridors; `findPortals` rejects any pair beyond 0.25 offset.

**Formal Specification:**
```
FUNCTION isBugCondition(M)
  INPUT: M, a maze from the unfixed generator
  OUTPUT: boolean

  RETURN EXISTS corridors a != b in M: share(a, b) >= 0.9 AND share(b, a) >= 0.9   // within 22 m
         OR EXISTS junctions p != q in M: dist(p, q) < 12 m
         OR EXISTS e IN edgeEnds(M): e NOT IN portalEnds(M) AND e NOT IN reportedEndCaps(M)
END FUNCTION
```

### Examples

Measured on the current Gaslamp maze (seed 0, generator 1.1.0), by a temporary test that was deleted afterwards:
- Corridors `49080850-1041765553-5837177069` and `49080850-49112938-5837177078` form a Carriageway_Pair; they share junction 49080850, so `shadowedCorridors` skips them. Expected: one corridor, one row. Actual: 14 treats on two rows.
- `1041765553-10040862974-10281361616` and `49112938-10040862975-10281361617` form a second pair; the second is shadowed (0 treats).
- 3 junction pairs are under 12 m (includes 1041765553 and 49112938 at 11.05 m).
- 9 degree-1 junctions, 1 portal link. Expected: 4 links plus at most 1 End_Cap.
- Edge case: two real streets 40 m apart stay two corridors (preserved).

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Global `mergeDistance` 8 m, dead-end threshold 40 m with the boundary-stub exception, 12 m treat spacing (`DEFAULT_OPTIONS` in `maze/options.ts`).
- `chooseStartAndDen` (`maze/start-den.ts`) and `placePowerUps` (`maze/power-ups.ts`) are not edited.
- `serializeMaze` stays byte-stable for mazes without `portals` or `endCaps`; `parseMaze` still reads mazes without `portals`.
- `treats.ts`, `shortest-paths.ts`, `components.ts`, `neighbourhood-id.ts` are not edited.

**Scope:** inputs with no pair under 12 m, no Carriageway_Pair and no unpaired Edge_End (many synthetic presets) produce the old maze with the new `generatorVersion`.

## Hypothesized Root Cause

1. **No corridor-level comparison before treat placement.** Only `shadowedCorridors` compares corridors, and it skips pairs that share a junction (`sharesJunction` in `maze/shadow.ts`).
2. **Merge radius below the carriageway gap.** `mergeDistance` 8 m is under the 11 m spacing of the ends.
3. **Offset-limited, opposite-only pairing.** `PORTAL_MAX_OFFSET` (removed in task 6.3) and `axes` in `findPortals`.
4. **Schema forbids non-opposite links.** `OPPOSITE` check in `checkPortals`.

## Correctness Properties

Property 1: Bug Condition - No shared ribbon, no close junctions

_For any_ preset and seed whose unfixed maze satisfies Bug_Condition 1, the fixed generator SHALL return a maze with no Carriageway_Pair (geometry rule: each corridor at least 90% within 22 m of the other), no junction pair closer than 12 m, no zero-length corridor, and every treat on a corridor of the Travelled_Path (no shadowed corridor carries Woody's only path to a treat).

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.11**

Property 2: Bug Condition - Every Edge_End wraps or is capped

_For any_ preset and seed whose unfixed maze satisfies Bug_Condition 2, every Edge_End of the fixed maze SHALL be in exactly one portal link or in `endCaps`; Puppy_Start and Den are in neither; no power-up sits on a portal end; every link is at least 60 m long; no End_Cap exists while two uncapped Edge_Ends on different sides are at least 60 m apart (see Edge-Wrap Pairing).

**Validates: Requirements 2.6, 2.7, 2.8, 2.9**

Property 3: Bug Condition - Determinism and round trip

_For any_ preset and seed, two runs SHALL give equal mazes and byte-identical `serializeMaze` text, shuffling the order of nodes and ways in the preset SHALL not change the maze, and `parseMaze(serializeMaze(m))` SHALL equal `m`.

**Validates: Requirements 2.10, 3.6**

Property 4: Preservation - Mazes without the bug are unchanged

_For any_ preset and seed whose maze has no Bug_Condition, the fixed generator SHALL produce a maze equal to the unfixed maze except `generatorVersion`.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.9, 3.10**

Property 5: Preservation - Downstream consumers unchanged

_For any_ generated maze, the planner index, `describe_maze` fields and sim wrap SHALL accept the fixed maze with no code change, and an old maze JSON without `portals` or `endCaps` SHALL parse and serialize to its old bytes.

**Validates: Requirements 3.6, 3.7, 3.8**

## Fix Implementation

### Pipeline placement

New order in `generateMazeDetailed` (`maze/generate.ts`); changed steps marked `*`:

1. `selectWays`, `clipWays`, project, `buildGraph` (unchanged).
2. `*` `annotateDirections(graph, ways)` (new `maze/oneway.ts`): sets `GCorridor.dir` from way tags.
3. `simplify` (unchanged: dead ends with `boundaryPredicate` exception, 8 m merge, `dissolve`).
4. `*` `settleGraph(graph, opts, keepStart)` (new `maze/settle.ts`): repeat { `simplify`; `mergeJunctions(g, CLOSE_JUNCTION_MERGE_M, 'centroid')`; `collapseCarriageways` } until a round changes nothing. Bound: `junctions + corridors + 1` rounds, as in `simplify`. Each change removes a junction or a corridor, so it ends.
5. `largestComponent`, size checks, `chooseStartAndDen` (unchanged, now on the settled graph).
6. `*` `findPortalsDetailed` (portals and End_Caps), then `placePowerUps` with portal ends excluded (unchanged call).
7. `assignCorridorIds`, `shadowedCorridors` as a safety net (unchanged), `placeTreats` on the final corridors.

Dead-end removal runs inside every settle round, so stubs left by a collapse are handled, and boundary stubs keep their exception. The 12 m merge and the collapse run before pickups, so treats and power-ups are placed once, on the final graph.

### Carriageway detection (`maze/carriageway.ts`)

Eligible corridors: `a !== b`, `dir` is 1 or -1. A pair (A, B) qualifies when all hold:
- **Direction.** After orienting B so its start is nearer A's start (integer-cm squared distance sum; tie keeps stored order), `dirA * dirB' === -1` (opposite travel). Two-way or mixed streets are never collapsed.
- **Overlap.** Take samples every `SHADOW_SAMPLE_M` (4 m, at least 3) on each polyline, as `samplePolyline` does in `maze/shadow.ts`. At least `0.9` of A's samples are within `STREET_WIDTH_M` (strictly less than 22 m) of B, and the same for B against A. `samplePolyline` and `distToPolyline` are exported from `shadow.ts`; no behaviour change.
- **End gap.** Both matched end pairs are under 22 m apart.

Candidates are sorted by `(min(a,b), max(a,b), lengthMm, first vertex x, y)`. Qualifying pairs are sorted by `(mean gap in integer cm, key A, key B)` and taken greedily so each corridor is in at most one pair. Keys, not array order, decide ties.

`dir` source: `annotateDirections` builds the set of directed node pairs from kept ways (`oneway` of `yes`, `true`, `1` forward; `-1` reversed; anything else two-way) and sets `dir` per corridor from its vertices' `osm` values before any merge. `dissolve` (`maze/dissolve.ts`) and `mergeJunctions` copy `dir` (flipping it when `startingAt` reverses a corridor); a dissolve of unequal `dir` gives 0.

### Centreline construction

For a pair (A, B') the centreline has `N = max(2, ceil(max(lenA, lenB) / 4) + 1)` points. Point k averages A and B' at arc fraction `k/(N-1)`. The average is computed on integer centimetres (`round(ax*100) + round(bx*100)`, halved and rounded, then divided by 100), so it does not depend on floating-point addition order. Collinear points within 0.5 m are dropped (Douglas-Peucker). Interior vertices take `osm` from the nearest vertex of the lower-key corridor so `assignCorridorIds` yields stable IDs; duplicates get the `~n` suffix.

End junction joining: the two start junctions and the two end junctions are joined through the shared cluster rewire below, so the centreline has one set of end junctions. The A/B corridors are removed and the centreline added, then `dir` is set to 0.

### Junction merge (`maze/merge.ts`)

`mergeJunctions` is split: a pair finder (existing O(n²) integer-cm test) and `applyClusters(graph, unionPairs, dropLoopBelowMm, position)`. New constant `CLOSE_JUNCTION_MERGE_M = 12` in `maze/options.ts`; `DEFAULT_OPTIONS.mergeDistance` stays 8.
- Union-find over junctions visited in ascending ID; the smallest ID is the root (as now). Merge uses strict `< 12 m` in integer cm.
- Position `'kept'` (default, old behaviour, used by `simplify`) or `'centroid'`: `round(sumCm / n) / 100` on integer sums, so it is order independent. With `'centroid'` every end vertex of a clustered junction is moved, not only remapped ones, and `lengthMm` is recomputed with `polylineLengthMm`.
- Self-loops shorter than the merge distance are dropped. A zero-length edge is a loop of length 0 and is dropped. A loop of 12 m or more stays.
- The collapse calls `applyClusters` with its end-junction pairs and `'centroid'`.

Chaining: single linkage can chain A-B 11 m and B-C 11 m into one 22 m cluster. The old 8 m rule has the same property. Gaslamp blocks are over 60 m, so it does not occur; a synthetic property test checks the no-pair result holds after chaining.

### Edge-wrap pairing (`maze/portals.ts`)

New `findPortalsDetailed(graph, bbox, exclude)` returns `{ portals, endCaps }`; `findPortals` returns `.portals`, so existing callers and tests keep compiling. `PORTAL_MAX_OFFSET` is removed from the pairing. The export was kept for the old tests until task 3.10 and deleted in task 6.3.
- Candidates: degree-1 junctions within `BOUNDARY_TOLERANCE_M` (25 m) of the bbox edge, not in `exclude` (Puppy_Start, Den). `edgeInfo` is unchanged.
- Phase 1: all cross pairs on (west, east) and (south, north) with straight distance at least `PORTAL_MIN_SEPARATION_M` (60 m). Cost is `round(|du| * 1e6)`. Sort by `(cost, lower id, higher id)`; take greedily.
- Phase 2: unused candidates; pairs on different sides, 60 m apart or more. Cost is squared distance in integer cm. Same sort and greedy take. Adjacent sides are allowed, so the link `fromSide` and `toSide` may be adjacent.
- End_Caps: every candidate still unused, reported sorted by ID as `{ junctionId, side }`. With an odd count one cap is expected; more only when the 60 m rule or side layout blocks pairs.
- Sort keys are total (IDs), so input order never changes the result. All distances are integer cm, so there is no float ordering issue.
- The 60 m rule applies to every pair (open question 1 default). Power-ups avoid portal ends (open question 2 default). Start and Den stay excluded, so they cannot be capped or paired. If `placePowerUps` returns too few, the result is Maze_Too_Small as today. Gaslamp margin: 41 junctions now; 8 portal ends plus start and den leave about 31 candidates for 4 power-ups, so the margin is wide.

### Schema and versioning

- `GENERATOR_VERSION` becomes `"1.2.0"` (`maze/options.ts`). Tests that pin `"1.1.0"` (`tests/mcp-server/describe-maze.portals.test.ts`) are updated.
- `Maze` gains `endCaps?: { junctionId: number; side: PortalSide }[]` after `portals` (`maze/types.ts`). `serializeMaze` writes it only when non-empty, after `portals`; `parseMaze` validates it when present (junction exists, valid side, not also a portal end). Old mazes parse and serialise to the same bytes.
- `checkPortals` in `parse-maze.ts` drops the opposite-sides rule and keeps `from < to`, junction existence and no reuse. This only widens what parses. The comment on `Portal` in `types.ts` is updated.
- `GenerationReport` gains optional `edgeEnds`, `portalLinks`, `endCaps`, `carriagewayPairs`, `junctionsMerged`. No existing test compares the report with `toEqual` (grep of `tests/maze`).

### Gaslamp regeneration

Nothing is fetched: `gaslamp.json` (raw OSM extract with `attribution` and ODbL notice, checked by `tests/maze/presets/gaslamp.test.ts`) is not edited, so attribution is untouched; `ATTRIBUTION` still goes into every Maze. Regeneration is running the new generator. Before values (measured, seed 0, v1.1.0) and the target after:

| Measure | Before | After (target; measured in the task) |
|---|---|---|
| Junctions | 41 | measured |
| Corridors | 63 | measured |
| Treats | 471 | measured, lower |
| Power-ups | 4 | 4 |
| Portal_Links | 1 | 4 (9 ends, floor 9/2) if the 60 m rule allows |
| Edge_Ends | 9 | measured |
| End_Caps | not tracked | 1 expected |
| Carriageway pairs (geometry rule) | 2 | 0 |
| Junction pairs under 12 m | 3 | 0 |
| Shadowed corridors | 1 | 0 |
| Total corridor length | 6088.564 m | measured |

Task steps: record the table from a one-off script test (deleted afterwards); update `game/config.ts` comment on `L_total` and `N_treats` (the treat-count constant in that comment is the only gameplay-adjacent value; the speed constant stays, pending Forest); refresh FC5 scan junction IDs.

## Testing Strategy

### Validation Approach

Exploratory first on unfixed code, then fix and preservation checks. All property tests use fast-check through `tests/maze/support/prop-config.ts`, over `syntheticPresetArb` (`tests/maze/support/synthetic-extract.ts`) with one-way tags added by `synthetic-tags.ts`, plus `GASLAMP_PRESET`.

### Exploratory Bug Condition Checking

**Goal**: show the defects on the unfixed code.

**Test Cases**:
1. **Gaslamp pairs**: geometry pair finder returns the 2 pairs above (fails after the fix on unfixed code: count 2).
2. **Gaslamp close junctions**: 3 pairs under 12 m.
3. **Gaslamp ends**: 9 degree-1 junctions, 1 link, 0 caps.
4. **Synthetic dual street**: a hand-built extract with two one-way ways 11 m apart gives two corridors and two rows.

**Expected Counterexamples**: as listed. If the 2 pairs are not both one-way tagged, the direction gate is wrong and re-hypothesise (open question 4).

### Fix Checking

```
FOR ALL (preset, seed) WHERE isBugCondition(generateMaze(preset, seed)) DO
  M' := generateMaze'(preset, seed)
  ASSERT carriagewayPairs(M') = 0 AND closeJunctionPairs(M', 12) = 0
     AND treatsOnTravelledPath(M') AND edgeEndsCovered(M') AND mazeProperties(M')
END FOR
```

### Preservation Checking

```
FOR ALL (preset, seed) WHERE NOT isBugCondition(generateMaze(preset, seed)) DO
  ASSERT stripVersion(generateMaze(preset, seed)) = stripVersion(generateMaze'(preset, seed))
END FOR
```

The old generator is kept for the test as a frozen snapshot: golden `serializeMaze` text of a few preset/seed pairs without the bug (taken before the change), compared after.

### Unit Tests

- `carriageway.test.ts`: pair accepted (opposite one-way, 11 m, 100% overlap); rejected for two-way, same direction, 30 m apart, 80% overlap, shared-direction.
- `merge.test.ts`: 12 m cluster, centroid, loop drop, zero-length edge, `'kept'` default unchanged.
- `portals.test.ts` and `portals.prop.test.ts` updated on purpose (offset limit removed); new cases: no offset limit, adjacent-side leftover, odd cap, 60 m rule, tie-breaks.
- `parse-maze.portals.test.ts`: "rejects sides that are not opposite" becomes "accepts adjacent sides"; add `endCaps` cases.
- `shadow.test.ts`: unchanged rule; the Gaslamp test `bones-on-path.prop.test.ts` now expects 0 shadowed corridors (was `> 0`).
- Gaslamp test with the table values.

### Property-Based Tests

- Connectivity and reachability, with portals counted and not counted (`connected.prop`, `reachable.prop`, `reachability.prop` rerun over the new pipeline).
- No zero-length corridor; no two junctions closer than 12 m; no Carriageway_Pair (geometry rule) in any generated maze.
- Every Edge_End is in exactly one portal or one cap; links at least 60 m; start, den, power-ups not on portal ends.
- Every treat lies on a non-shadowed corridor; `shadowedCorridors(final)` is empty on Gaslamp.
- Determinism: same input twice, and shuffled node/way order, give equal text.
- Round trip of `parseMaze(serializeMaze(m))` with portals on adjacent sides and `endCaps`.
- Collapse and centroid merge are idempotent: settling a settled graph changes nothing.

### Integration Tests

- Full Gaslamp build through `buildStageMaze` and `buildMazeFromFile`, then `buildMazeIndex` and a sim round with a wrap on each link.
- MCP `describe_maze` returns the new link count; schemas unchanged.
- Browser check (orchestrator capture): west-edge two-way street, the reported crossings, and a wrap at every paired end.

## Downstream Impact

Checked by reading the code; no source change needed:
- **Planner** (`planner/maze-index.ts`): reads `maze.portals`, uses `OUTWARD[link.fromSide]` and `PORTAL_LENGTH_MM` 1000 for each link; works for adjacent sides and long diagonals (a wrap costs 1 m). More links change path distances and monster plans on Gaslamp.
- **MCP** (`mcp-server/tools.ts` `describeMaze`): `portals` and `portalLinks` follow the maze; tool schemas are unchanged. `generatorVersion` becomes 1.2.0.
- **Sim** (`game/sim/apply-plans.ts`, `proximity-distance.ts`): resolve steps through `index.portals`; no side assumptions. Untouched.
- **Renderer** (`game/render3d/scene-data.ts`, `portal-markers.ts`, `portal-fx-scene.ts`, `game/render/portal-flash.ts`): one glow per portal end, no line between ends, so a long diagonal draws nothing. `endCaps` gets a barrier at each End_Cap (see "End_Cap render" below). Corridors are fewer, so `buildStreets` draws one ribbon for a collapsed pair.
- **FC5 scan** (`scan:fc5`): junction IDs in the notes (for example 1041765553, 49112938) may vanish or move; the scan reads junctions from the maze at run time, so only recorded values and notes change. Re-run and record.
- **Monster-agents baseline** (`docs/monster-agents-baseline.md`): re-measure (open question 7, answered yes); numbers will change.
- **High scores**: keyed by `neighbourhoodId(shortName, bbox)` (`maze/neighbourhood-id.ts`), which does not read maze content, so scores stay valid.
- **Tests that pin old values**: `portals.test.ts`, `portals.prop.test.ts`, `portals.boundary.test.ts`, `parse-maze.portals.test.ts`, `describe-maze.portals.test.ts`, `interpolate.wrap.prop.test.ts` (60 m check holds), `bones-on-path.prop.test.ts`, `shadow.test.ts` Gaslamp cases, treat-count constants in `game/config.ts` comment.

## Risks and Open Questions for Forest

All answered by the orchestrator on 2026-11-19 (see `bugfix.md`):
1. Answered (orchestrator 2026-11-19): 60 m minimum on every pair. A 60 m rule can leave extra End_Caps near corners.
2. Answered (orchestrator 2026-11-19): power-ups avoid portal ends. Gaslamp has about 31 candidates, so no pressure.
3. Answered (orchestrator 2026-11-19): a lower treat total is accepted; round length re-checked in play. The speed constant in `game/config.ts` is not changed here.
4. Answered (orchestrator 2026-11-19): 90% within 22 m plus the one-way gate (B). If a real dual carriageway has a two-way side, it is not collapsed and the shadow net may still skip it. Measured: both Gaslamp pairs qualify by geometry; the tag gate is verified in the first task.
5. Answered (orchestrator 2026-11-19): global merge distance stays 8 m, with a separate 12 m close-merge.
6. Answered (orchestrator 2026-11-19): draw a clear barrier at each End_Cap (for example a low fence or a pumpkin row across the street end), using existing materials, within budgets. A capped end must never be invisible, since that is exactly Forest's report (Woody stops at a road end with no cue). See "End_Cap render" below and criterion 2.16.
7. Answered (orchestrator 2026-11-19): yes, re-measure the monster baseline; no planner code change.
8. Answered (orchestrator 2026-11-19): long wrap diagonals accepted.
9. Answered (orchestrator 2026-11-19): neighbourhood ID is unchanged, so saved scores stay valid.

- **A. Adjacent-side wraps.** Answered (orchestrator 2026-11-19): accept. Leftover pairing may link a north end to an east end.
- **B. One-way gate.** Answered (orchestrator 2026-11-19): yes. Collapse only when both carriageways are tagged one-way and opposed, so two real two-way streets 20 m apart are never merged.
- **C. Schema widening.** Answered (orchestrator 2026-11-19): accept. The validator change for adjacent-side portals is backward compatible.

### End_Cap render

Renderer only (criterion 2.16); the sim, planner and MCP server are unchanged.

- **Placement.** One barrier per entry of `maze.endCaps`, at the position of that junction (the corridor's last vertex), spanning the street width (`STREET_WIDTH_M`, 22 m) and oriented perpendicular to the street. The street direction is the tangent of the corridor's last segment at the cap junction (vertex before the end to the end vertex); the barrier's long axis is that tangent rotated 90° about the vertical axis. It sits just inside the end, so the road visibly stops at it.
- **Reuse.** A row of low fence posts or pumpkins built from existing geometry and materials: `buildPumpkinBodyGeometry` and `buildPumpkinFaceGeometry` (`game/render3d/pumpkin-geometry.ts`) with `materials.pumpkin` and `materials.pumpkinFace`, or a plain box fence from `materials` already in use for props. Preferred route: put the barrier instances into an existing static instanced mesh that uses the same material, so no draw call is added. The per-frame pickup meshes in `pickup-meshes.ts` are rewritten every frame from the power-up list, so the barrier does not go in those. If no static mesh with a compatible material exists, one extra instanced mesh is added and the per-tier totals are reported.
- **Budget.** Current High tier: 79 draw calls and 194,104 triangles; caps 80 calls and 250,000 triangles. That leaves one call and about 55,900 triangles. Gaslamp has one expected End_Cap with about 8 to 12 instances of a pumpkin (or a few hundred triangles of fence), so triangles stay far below the cap. Low and Medium tiers are measured and reported too; a tier that would exceed a cap uses fewer instances.
- **Visibility.** The barrier is drawn on every 3D tier. The 2D canvas fallback is out of scope here (no change to `game/render/`). A capped end is never invisible in the 3D renderer.
- **Test.** One live-path `buildScene` test on Gaslamp: each End_Cap has a barrier at the right position and orientation.

Risks: single-linkage chaining of the 12 m merge on dense maps; partial overlap (one side split by a side street) leaves a pair uncollapsed, caught by the shadow net; centroid moves a junction by up to about 6 m, which shifts adjacent corridor geometry and building footprints slightly.
