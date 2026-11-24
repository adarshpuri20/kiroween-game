# Spec input: maze dual carriageways and edge wraps (bug fix) — 2026.11.19 12:51 PT

Source: Forest's play-test report (12:34 PT). Decisions approved by Forest at 12:50 PT.

## Bug 1: treats look direction-dependent; one side of a two-way street can't be eaten

### What Forest saw
- Treats in a crossing are eaten only when Woody comes from certain directions. Going 1 → 2 leaves the treats at 3 uneaten.
- On a two-way street, Woody walks one side.
  - Coming right to left, there are no treats on his side.
  - The treats on the other side stay uneaten when he turns back.
  - They can be reached only by a left turn through another junction.

### Root cause (generated Gaslamp maze, seed 1)
The OSM data maps parts of a street as two one-way carriageways about 11 m apart. The maze keeps them as two separate corridors, while the renderer draws one 22 m street ribbon.

| Corridor pair | Treats | Notes |
|---|---|---|
| `49080850-1041765553` / `49080850-49112938` | 7 and 7 | Two rows in one drawn street. They share junction 49080850, so `shadowedCorridors` skips the pair. |
| `1041765553-10040862974` / `49112938-10040862975` | 6 and 0 | The second corridor is shadowed. Woody on it sees the other row but can't reach it. |

Junctions 49112938 and 1041765553 sit 11.05 m apart, joined by an 11 m connector. Merge distance is 8 m, so they stay two junctions, and a crossing becomes two junctions. That is why eating looks direction-dependent.

### Approved fix
- **Merge nearby junctions.** Junctions within about 12 m become one junction. Use a dedicated rule; prefer not to change the global merge distance blindly, and check block sizes first.
- **Collapse parallel pairs.** Two corridors that each lie at least ~90% within the street ribbon (22 m) of the other become one corridor, before treat placement:
  - the new corridor runs along the averaged centre line;
  - it keeps one set of end junctions;
  - it gets one treat row.
- **Revisit the shadow rule.** Re-check `shadowedCorridors` after the collapse; it should rarely trigger.
- **Outcome:** the path Woody walks equals the drawn street. Any direction through a crossing eats that street's treats.

## Bug 2: Woody can't pass through road ends at the map edge

### Root cause
- The map has 9 degree-1 boundary ends.
- Only 1 portal pair exists: 10040852408 (west, u 0.66) ↔ 10717988842 (east, u 0.86).
- `findPortals` only pairs opposite edges within `PORTAL_MAX_OFFSET` 0.25 (constant removed in task 6.3; no offset limit since generator 1.2.0). North (u 0.55, 0.69) has no south partner.
- Every other end is a dead end, so Woody stops there.

### Approved fix (Forest, 12:50 PT: "accept the recommendation")
Every road that runs off the edge wraps:
1. Pair opposite edges first (west↔east, south↔north), with no along-edge offset limit. Use greedy pairing by smallest offset, deterministic tie-break.
2. Pair each leftover end with the nearest remaining end on any other edge.
3. Exclusions:
   - Puppy_Start and Den stay excluded, as now.
   - Power-ups still avoid portal ends.
   - If an odd end is left over with no partner, it gets a visible end cap and is reported.

## Constraints
- **Purity:** the maze generator stays pure and deterministic, and the sim stays deterministic.
- **Re-placement:** treats and power-ups are re-placed after the collapse.
- **Tests:**
  - Update the portal and shadow tests.
  - FC5 scan junction IDs will change.
  - Add property tests for both rules: no two corridors share one street ribbon; every boundary end is a portal or a reported cap.
- **Browser check:** play the reported routes (the west-edge two-way street, the crossings, the edge ends) and confirm that treats are eaten from every direction and that Woody wraps. Stop for the orchestrator's capture.
