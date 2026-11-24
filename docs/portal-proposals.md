# Portal proposals for Forest (task 8.2)

These constants are proposals, not decisions. They live in `maze/portals.ts`.

| Constant | Value | Meaning |
|---|---|---|
| `BOUNDARY_TOLERANCE_M` | 25 m | A degree-1 junction within 25 m of the bounding-box edge is a portal candidate. |
| `PORTAL_MAX_OFFSET` (removed) | 0.25 | Removed in task 6.3 of `maze-dual-carriageway-and-wraps`: opposite-edge pairing has no offset limit since generator 1.2.0. Formerly: two ends could differ by at most 25% of the edge length along the edge. |
| `PORTAL_MIN_SEPARATION_M` | 60 m | Two ends must be at least 60 m apart in a straight line. |

## Decided (Forest, 2026-11-18): place power-ups after portals (option 3)

Portals are chosen first and exclude only Puppy_Start and Den. Power-ups then exclude portal ends as candidates; distances are measured as before. The recorded Gaslamp result (seed 0):

- Portal: west `10040852408` to east `10717988842` (from, to, fromSide west, toSide east).
- Puppy_Start `49426597` and Den `10251078306` are unchanged.
- Power-ups, old: `49295383`, `3843174826`, `5757928693`, `10040852408`. New: `49112939`, `49295383`, `3843174826`, `5757928693`.
- Gaslamp has 41 junctions, so 37 are power-up candidates (41 minus Puppy_Start, Den and 2 portal ends). The largest power-up count that still gives a Maze is 37 (was 39). Above that the generator returns Maze_Too_Small.
- Recorded in `characters-feel-world` requirements, Requirement 29 criterion 8.

The text below is the analysis from before the decision.

## Open decision (now decided above): may a power-up junction be a portal end?

The design (R1 Pairing) excludes only Puppy_Start and Den. It does not mention power-ups.
Task 8.2 excludes power-up junctions as well, so Woody cannot wrap onto a power-up. In `generate.ts`
the exclude set is `{puppyStart, den, ...power-up junctions}`.

**Effect on Gaslamp (seed 0, after task 8.1):** no portal at all.

- Power-ups sit on `49295383`, `3843174826`, `5757928693` and `10040852408`.
- The design's expected pair was east `10717988842` (u 0.8556) with west `10040852408` (u 0.6572), offset 0.198398, about 608 m apart. `10040852408` is a power-up, so that pair is dropped.
- With the power-up exclusion the only east candidate (`10717988842`) has no west partner within 0.25: the remaining west stubs `10040862974` (u 0.449), `10040862975` (0.467) and `10040862980` (0.265) are 0.389 or more away. The den `10251078306` is excluded.
- North has `3843174827` only (`3843174826` is a power-up) and south has none, so no vertical pair.

Options for Forest:

1. Keep the exclusion; Gaslamp has no wrap (other maps may).
2. Drop the exclusion (exclude only Puppy_Start and Den); Gaslamp gets one wrap, west `10040852408` to east `10717988842`.
3. Keep the exclusion but place power-ups after portals, so power-ups avoid portal ends. This changes power-up placement (design says no rule change there).

A test pins both results (`tests/maze/portals.test.ts`, Gaslamp portals).
