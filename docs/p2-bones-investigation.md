# P2 investigation: bones that cannot be eaten on a "one-way" street

Spec: characters-feel-world, task 7.1 (Requirement 25, design group P2). No production code was changed.
Date of checks: recorded in the task report. Gaslamp maze: `maze/presets/gaslamp.json` built with `STAGE_SEED` (`tests/support/gaslamp.ts`), 60 corridors, 475 bones, generator 1.0.0.

## Forest's report (verbatim)

"the two way street bones are not eatable on one way, make sure bones looks cleaner than street"

## Result in one paragraph

Woody eats every bone on the corridor he runs along, in either direction, including after a reversal. The sim is not the cause. The best-supported cause is cause 5: two parallel corridors 10.9 m apart on the Gaslamp west edge are drawn as one 22 m street, each with its own row of 6 bones, so the row on the other carriageway looks reachable but belongs to a corridor Woody is not on. This is consistent with the report and with the geometry, but it has not been reproduced by playing; Forest's next play of the build is the real confirmation. Two further effects, the render lag (cause 8) and the 2.3 px hover (cause 4), make bones look slightly off but cannot make a bone uneatable.

## Test evidence

`tests/game/sim/treat-walk.prop.test.ts` (fast-check, 100 runs per property, tag "Feature: characters-feel-world, Property 25: ..."; the task text says Property 22, design.md numbers this one 25 because 22 and 23 are the lane-paint properties):

| Test | Result |
|---|---|
| Gaslamp, all 60 corridors with bones, both directions, random per-tick budgets summing to the corridor length: every bone eaten | pass |
| Gaslamp, start mid-corridor, move, reverse through `applyEvents`, walk to the far end: `dir` flips and every bone between the reversal point and the far end is eaten | pass |
| Synthetic mazes (`syntheticMazeArb`), same two cases on a random corridor and direction | pass |
| Gaslamp at the real tick step (50 m/s at 60 Hz = 0.833 m per tick), every corridor, both directions | pass |

Run result: 5 tests passed, about 0.5 s. The pre-existing `treat-sweep.prop.test.ts` (game-loop Property 5) already covered partial legs and reversals against a brute-force reference; the new file adds whole-corridor walks, the real `applyEvents` reversal path and the Gaslamp preset.

## The seven causes from the design

| # | Cause | Evidence (file:line) | Supported? |
|---|---|---|---|
| 1 | Eating depends on travel direction | `game/sim/woody.ts:73-82` `sweep` passes `Math.min(a, b)` and `Math.max(a, b)` to `treatsInInterval` (`woody.ts:45-55`, closed interval). `game/sim/apply-events.ts:22` `tryReverse` only flips `dir` and recomputes the heading. Property 25 passes in both directions and after reversal. | No |
| 2 | The eat window is narrower than the drawn bone | No window exists. A bone is eaten when the swept interval contains its centre distance, and the whole step is swept (`woody.ts:133` and `woody.ts:141` call `sweep` for the full leg). Step is 0.833 m per tick (`game/config.ts:16`, 50 m/s at 60 Hz); the design said 0.75 m, which is out of date, the conclusion is unchanged. | No |
| 3 | One-way streets block movement | `maze/graph-build.ts:13` states `oneway` is never read. No file under `maze/` or `game/sim/` contains a one-way rule (grep `oneway`: only that comment). | No |
| 4 | Bones are drawn off the path | `game/render3d/scene-data.ts:66-70` places a bone with `positionToXY` on the corridor, the same function that places Woody (`game/render/interpolate.ts`). No lateral term. The only offset is vertical: `game/render3d/pickup-meshes.ts:88` writes `y = hover * scale + bob * scale` with `TREAT_HOVER_M = 2.2` (`pickup-motion.ts:6`). Measured below: 1.9 to 2.7 px on screen. | Cosmetic only |
| 5 | Two parallel corridors drawn as one wide street | Measured below. Corridors `1041765553-10040862974-10281361616` (77.761 m) and `49112938-10040862975-10281361617` (77.554 m), centrelines 10.7 to 11.1 m apart over their whole length, no shared junction, 6 bones each. Street ribbon is 22 m wide (`game/render3d/city/strip.ts:5`), so each centreline lies well inside the other's ribbon. | **Yes, explains the report** |
| 6 | Duplicate corridors between the same two junctions | Probe: no two corridors share the same junction pair on Gaslamp. | Not on Gaslamp |
| 7 | A bone sits at a corridor end or past the polyline | `maze/treats.ts:22-42`: first bone at `(L - (n-1)S)/2`, at least S/2 = 6 m from an end. Probe: 0 of 475 bones at or past an end. Property 25 eats every bone from either end. | No |

## Causes the design missed

| # | Cause | Evidence | Supported? |
|---|---|---|---|
| 8 | The bone disappears before the drawn Woody reaches it (render lag) | Bones are shown from the sim state: `game/render3d/scene.ts:286-290` passes `state.treatsEaten` to `updatePickups`, and `pickup-meshes.ts:76` hides a bone as soon as the sim array changes. Woody is drawn at `smoothedActor(...)` of the interpolated position (`scene.ts:232`, `scene.ts:235`). The follower (`game/render3d/smooth-motion.ts:63-72`) lags up to `MAX_LAG_M = 2` m behind the interpolated point, and the interpolation (`game/render/interpolate.ts:26-28`) trails the sim position by `(1 - alpha) * 0.833` m. Measured follower lag at 50 m/s: 2.000 m at 60 fps and 144 fps (clamp binds; `v * tau` would be 2.5 m), 1.759 m at 30 fps. Total drawn-behind-sim distance: 2.0 m plus 0 to 0.83 m, so 2.0 to 2.8 m (mean about 2.4 m, about 48 ms). The bone is 6.4 m wide on the ground at 1536x864 and 5.0 m at 1920x1080, so a bone vanishes while the drawn Woody still overlaps it or is half a bone away. | Yes, a real effect, same in both directions. Looks like "ate it early", not "cannot eat it". Not the cause of the report. |
| 9 | Eating is decided on the sim position, not the drawn one | Same code as cause 8. The sim position is the only input to `sweep`; nothing reads the smoothed position (`h.motion`) for gameplay. This is correct for determinism (quality.md) and is recorded so the gate reviewer does not log it as a bug. | Yes, by design |

Checked and ruled out while verifying cause 8: `refresh` in `pickup-meshes.ts:76-82` compares the eaten array reference and `treatsLeft`; the sim copies the array on every change (`woody.ts:73-82`), so a bone cannot stay drawn after it is eaten and a drawn bone is never one the sim already ate.

## Probe results (scratch `_to_delete/probe-p2.ts`, re-run for this report)

Parallel-corridor probe on the Gaslamp preset (no shared junction, at least 60% of the shorter corridor's 4 m samples within 21 m of the other): exactly one pair.

- Corridors: `1041765553-10040862974-10281361616` (77.761 m) and `49112938-10040862975-10281361617` (77.554 m).
- Distance from each sample of one to the other's polyline: 10.7 to 11.1 m, mean 10.9 m (junction to junction: 11.1 m at the east end, 10.7 m at the west end). The polylines run along y = -30.3 and y = -19.4 for x from -221 to -299.
- The design text says about 15.6 m apart and a 28 m ribbon. Neither matches the code: the gap is 10.9 m and `STREET_WIDTH` is 22 (`strip.ts:5`). The conclusion is stronger than the design assumed (ribbons overlap by 11 m). `SHADOW_MAX_GAP_M = 21` in task 7.2 still catches the pair; the justification "2 x 10.6" in design.md should be re-read against the 22 m ribbon (half-width 11) when 7.2 is done.
- Bones lost by the fix: 6 of 475 (the second row of the pair).
- Duplicate junction pairs: none. Bones at or past a corridor end: 0.

Hover offset of a bone (task 7.1 asks for `projectToCanvas`), over all 475 bones, with the real city and the renderer's own fit (`fitCameraToPoints(framePoints, vp, slabFitMargins(vp), TILT_DEG)`):

| Viewport | Treat scale (`pickupScale`) | Hover (2.2 x scale) | Offset px: min / median / mean / max | Same as ground metres (mean) | Bone width |
|---|---|---|---|---|---|
| 1536x864 | 1.402 | 3.08 m | 1.86 / 2.39 / 2.32 / 2.64 | 2.11 m | 7 px target, 6.4 m on the ground |
| 1920x1080 | 1.090 | 2.40 m | 1.88 / 2.43 / 2.36 / 2.68 | 1.67 m | 7 px target, 5.0 m on the ground |

About one third of a bone width, straight up the screen. The bob (plus or minus 0.3 x scale m) adds well under 0.5 px. The two bone rows of the Gaslamp pair are about 12 px (1536x864) and 15 px (1920x1080) apart on screen (10.9 m times 1.10 and 1.41 px per metre along the screen vertical), so the hover cannot move a bone into the other row.

Scale factors: bones use `pickupScale` (above), which is separate from `ACTOR_SIZE_FACTOR` 1.4 (task 3.11, kept by 3.23). Woody's scale at the maze centre is 2.695 (1536x864) and 2.081 (1920x1080), footprint 7.67 m. The hover and the 6.4 m / 5.0 m bone widths already include the pickup scale.

## Which cause explains Forest's observation

Cause 5. On the west edge of Gaslamp the player sees one wide street with two bone rows 11 m apart, but Woody's corridor owns one row. Running along it eats that row; the other row stays, and it looks like bones that cannot be eaten. "Two way" matches two carriageways of one real street; "on one way" matches Woody being on one carriageway. Causes 8 and 9 add a smaller, direction-independent "bone vanishes early" impression. Cause 4 adds 2 px.

Limit of this finding: it is derived from geometry and a passing sim test, not from watching the build. If Forest sees uneatable bones on a street that is not that pair, this report is incomplete and the next step is a screenshot with the corridor IDs overlaid.

## Planned fix (task 7.2, not started)

1. New `maze/shadow.ts` with `shadowedCorridors` (visit by length descending then ID; a corridor shadows later corridors that share no junction and have at least 60% of their 4 m samples (at least 3) within 21 m; bounding-box skip; order independent).
2. `placeTreats(corridors, spacing, skip?)` places no bone on a shadowed corridor; `maze/generate.ts:84` passes `shadowedCorridors(corridors)`. Both corridors stay walkable and keep their dashes.
3. Expected Gaslamp change: the pair keeps the longer corridor's row (`1041765553-...-10281361616`), loses 6 bones, 475 to 469. Bump `GENERATOR_VERSION` as the design says.
4. No render change for causes 4, 8 and 9. The hover stays (Requirement 26); the offsets above go in the gate note.
5. Tests: Property 26 (one bone row per street), Property 24 (bones on the pickup line).
