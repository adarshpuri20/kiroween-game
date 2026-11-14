# Input note: `maze-core` spec

**Prepared:** 2026-11-13 17:42 PT by Claude for Kiro. Decisions below were accepted by Forest as the kickoff defaults.
**Read with:** all files in `.kiro/steering/`.

## Goal of this spec
Turn one preset real-world neighbourhood from OpenStreetMap into a **connected maze graph** the game can run on, with treats and power-up spots placed. No rendering, no game loop, no monsters in this spec — those are later specs (`game-loop`, `monster-agents`).

## Decisions (fixed for this spec)
1. **Preset area:** Downtown San Diego, Gaslamp Quarter — a bounding box roughly 600 m × 600 m centred near Fifth Ave & Market St. Exact bbox is chosen in design and stored with the preset.
2. **Data source:** OSM via the Overpass API, fetched **once** by a repo script and cached as derived data in `maze/presets/`. The game and tests read only the cached file; nothing calls Overpass at runtime in this spec. The cached file carries the OSM attribution and the ODbL notice.
3. **Which ways count as corridors:** drivable and walkable public streets (`highway` = residential, tertiary, secondary, primary, unclassified, living_street, pedestrian, service where named). Exclude motorways, private ways, footways inside buildings, and areas.
4. **Street → maze rules:**
   - Intersections (nodes shared by 2+ kept ways, or degree ≠ 2) become **junctions**.
   - Chains of degree-2 nodes collapse into one **corridor** edge that keeps its polyline geometry and length in metres.
   - Remove dead ends shorter than a set length (default 40 m); keep longer dead ends.
   - Keep only the **largest connected component**.
   - Merge junctions closer than a set distance (default 8 m) so the maze has no tiny corridors.
5. **Coordinates:** project lat/lon to a local metric plane (metres from the bbox centre) so the game works in metres.
6. **Treats:** placed along corridors at a fixed spacing (default 12 m), never on a junction. **Power-ups:** 4 per maze, at the junctions farthest apart from each other (or at parks/landmarks if present in the data — optional).
7. **Puppy start** and **monster den** positions: the puppy starts at the junction nearest the bbox centre; the den is the junction farthest from it by path length. Both stored in the maze.
8. **Determinism:** same cached input + same seed ⇒ byte-identical maze JSON. Seeded PRNG only.
9. **Output:** a serialisable `Maze` object (JSON) — junctions, corridors (with polylines and lengths), treats, power-ups, puppy start, den, bbox, attribution string, generator version.

## Properties that must hold (property-based tests with fast-check)
- The maze graph is connected.
- Every treat and power-up is reachable from the puppy start.
- No corridor is shorter than the merge distance; no dead end shorter than the dead-end threshold.
- Same input + same seed ⇒ identical output; different seeds may differ only where randomness is used.
- Serialise → parse → serialise is identical.
- Generator never throws on a valid OSM extract; on an extract that yields too small a maze (fewer than a set number of junctions, default 20) it returns a typed error.

## Done when
- The property tests above pass with `npm test`.
- The cached Gaslamp preset builds into a maze, and a small script prints its stats (junction count, corridor count, total length, treat count).

## Out of scope
Rendering, input, game loop, monsters, MCP server, "type any address", hosting.

## Open for Forest (do not decide in the spec)
- Puppy's name.
- Whether to swap the preset to a different neighbourhood later.
