# Maze dual-carriageway and wraps: task 7 play test (2026-11-24 11:35 PT)

Build: the working tree on `wip/spec-c-2026-11-15` (tasks 1 to 6.4 done; 6.4 not committed yet), Vite dev server on 5173, Gaslamp seed 0, Chrome.

## How it was played

Woody was driven by real arrow-key presses (`keydown`/`keyup` on `window`, so the game's own keyboard handler and Input_Buffer ran exactly as for a player). Each press was timed from `window.__simProbe()`, which the test read on every frame. Routes were planned on the same seed-0 maze, without U-turns. Two kinds of check:

- **Treats:** for every corridor driven, the treats eaten between entering it and entering the next corridor, compared with the treats on that corridor.
- **Wraps:** the probe's `lastWrap` event plus Woody's heading straight after it.

Most runs used `?debug=calm`. Two normal rounds (no calm) checked the chase.

## Results

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Full-board sweep: 78 legs, 7.4 km, every corridor at least once, all 3 wraps | **PASS** | All 464 treats and all 4 power-ups eaten (score 4,840 = 464 × 10 + 4 × 50). The stage cleared and stage 2 started. The treat count matched on all 59 corridors (0 mismatches). |
| 2 | West street (the collapsed carriageway, junctions 49112936 to 49112939), north to south | **PASS** | 9/9, 9/9, 9/9 treats; one row; one lamp per crossing (before/after image). |
| 3 | Same street, south to north (fresh board) | **PASS** | 9/9, 9/9, 9/9 treats. |
| 4 | Crossings: every junction passed, with turns in all four directions across the sweep and the two street runs | **PASS** | Every corridor's count matched on its first drive. There is now one junction per crossing, so no treat is left beside a crossing. |
| 5 | Wrap N→W, pair 1 (3843174826 → 10040862974) | **PASS** | Arrived heading east (inward). |
| 6 | Wrap W→N, pair 1 (10040862974 → 3843174826) | **PASS** | Arrived heading south (inward). |
| 7 | Wrap W→N, pair 2 (10040862980 → 3843174827) | **PASS** | Heading south. |
| 8 | Wrap N→W, pair 2 (3843174827 → 10040862980) | **PASS** | Heading east (done twice). |
| 9 | Wrap E→W, pair 3 (5757928693 → 10040852408) | **PASS** | Heading east (done twice; see the GIF). |
| 10 | Wrap W→E, pair 3 (10040852408 → 5757928693) | **PASS** | Heading south (inward, down the stub). |
| 11 | A fresh press after arrival takes Woody back (2.18) | **PASS** | W→N wrap at tick 20069. Up pressed at tick 20088 (16 m in): he reversed at tick 20089 and wrapped back N→W at tick 20108. |
| 12 | No wrap-back from a key pressed before the wrap (2.18) | **FAIL** | See the bug below. |
| 13 | No dead end at any edge | **PASS** | endCaps = []. All 6 edge ends are portal ends, all driven. The only dead end is the den stub (by design). |
| 14 | Portal markers visible | **PARTIAL** | Markers are present at all 6 ends. At play size the cyan disc (r 5 m since 6.1) is hard to tell from the lamp pools; only the pad chevrons show at a glance. This is a look question for Forest, not a blocker. |
| 15 | Normal round, about 66 s of play (plus about 45 s in an earlier round) | **PASS** | The monsters chased and caught Woody (deathBeat → countdown → playing; game over after 3 catches). A power-up gave "Frightened 8s" and the monsters showed "running away!". The agent taunt bubbles showed. **0 console errors or warnings**, captured from page load. |

## Bug: an Input_Buffer press from before a wrap still sends Woody back through the portal

Criterion 2.18 reads: "THE sim SHALL NOT send him back into the portal he just came out of, either in the same pass or **from an input that was buffered before the wrap**".

### Repro (Gaslamp seed 0, `?debug=calm`)

1. Drive Woody west on corridor `49112938-10040862974-4341585200` toward the west end 10040862974.
2. While he is on that corridor, press and hold **Up**. It is buffered, because it matches neither the east corridor nor the west portal at that end.
3. He wraps W→N (10040862974 → 3843174826) at tick 17107, heading south. The probe shows `input: "up"` still buffered.
4. The same pass is fine: the `justWrapped` filter works.
5. He runs south 77 m to junction 49426598. There the buffered **up** qualifies the *arrival* incidence, because a press allows a U-turn at a junction. He turns around, runs 77 m back north, and wraps back N→W at tick 17293.
6. That is 186 ticks (3.1 s, 155 m) after arriving, and the player never pressed anything after the wrap.

### Probe trace (tick, position, buffered input)

```
17015  49112938-10040862974-4341585200 @1.4   heading W   input null  (Up pressed and held here)
17107  wrap 10040862974 -> 3843174826          heading S   input "up"
17107  49426598-3843174826-10273746009 @77    heading S   input "up"
17293  wrap 3843174826 -> 10040862974          heading E   input null
```

### Why it happens

The wrap creates a state normal play cannot reach: a buffered press that points opposite Woody's new heading. On a corridor, a press opposite his heading reverses him at once (`tryReverse`), so it is never left in the buffer. After a wrap the buffer survives and is spent as a U-turn at the next junction.

### Suggested fix (sim, inside the approved 3.11 exception)

At the moment of the wrap, check whether the buffered input points back out through the arrival portal: its cosine with the arrival portal's outward heading is at least `toleranceCos`. If it does, clear it. Equivalently, its cosine with the new inward heading is at most `-toleranceCos`. A fresh press after arrival still works as now (row 11). Everything else in the sim is unchanged.

### Tests to add

- A sim unit test of this exact case: buffered `up` on the approach, a W→N wrap, then N ticks with no input. Assert there is no second wrap and that Woody passes 49426598 going south.
- Keep the existing fresh-press test (row 11).

## Not covered here

- FC5 was re-scanned and passed earlier (High Drac 3.16).
- Commit and push of 6.4: still pending. The last commit is the WIP maze commit (92a13c6).
