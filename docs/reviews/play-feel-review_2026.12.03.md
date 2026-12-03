# Review of Claude's play-feel work, 2026-12-03

Spec: `.kiro/specs/play-feel-review/`, task 2.1. Reviewer: Kiro. Read-only: no source or test files were changed.

## Summary

| Area | blocker | major | minor | note |
|---|---|---|---|---|
| Camera turn (Grid_Yaw, 2D rotation) | 0 | 0 | 2 | 3 |
| Turn hints | 1 | 0 | 0 | 2 |
| Sound | 0 | 0 | 2 | 0 |
| Dead-end rule | 0 | 1 | 0 | 0 |
| Steering default / storage key | 0 | 0 | 0 | 1 |
| Tests and file sizes | 0 | 0 | 0 | 1 |
| **Total** | **1** | **1** | **4** | **7** |

Scope: the files on disk (the working tree; `git show 31f7911` is not fetchable on this laptop, and the `3d6deb0` fixes are reviewed as they appear on disk). Files read in full: `game/sim/grid-yaw.ts`, `game/sim/compass.ts`, `game/sim/turn-hints.ts`, `game/sim/turn.ts`, `game/sim/woody-frame.ts`, `game/sim/woody.ts`, `game/render3d/camera-yaw.ts`, the camera parts of `game/render3d/gl-renderer.ts`, `game/render/turn-hints-draw.ts`, `game/render/extent.ts`, the fit parts of `game/render/layout.ts` and `game/render/renderer.ts`, `game/audio/audio-engine.ts`, `game/settings/steering.ts`, `game/config.ts`, `game/round-prep.ts`, `game/render3d/castle/castle-placement.ts`, plus the new tests under `tests/game/sim/`, `tests/game/settings/`, `tests/game/audio/` and `tests/game/render/`.

Method: read; six single-file vitest runs (all green: `grid-yaw` 13, `turn-hints` 17, `woody-dead-end` 31, `steering` 9, `audio-engine` 11, plus `turn-hints-draw` and `woody-frame`/`woody-steering` read); three read-only `tsx` measurements (deleted after use): grid strength per stage, the Soho round start under both steering modes, and the per-call cost of `turnHints`. The full suite was not run in this task.

Measurements (all three from the same probe, `npx tsx`, presets at seed 0):

| Stage | grid strength | Grid_Yaw (deg) |
|---|---|---|
| Gaslamp | 0.989 | 0.34 |
| Midtown Manhattan | 0.922 | -27.63 |
| Le Marais | 0.733 | -30.03 |
| Shibuya | 0.242 | 0 (below 0.35) |
| Soho | 0.839 | 26.66 |
| Eixample | 0.946 | 44.80 |
| San Marco, Venice | 0.639 | 24.80 |

## Findings

### P-1 (blocker) Turn hints appear 0.6 s before the junction, not about 3 s

- File: `game/config.ts:15` (`WOODY_SPEED = 50`) and `game/config.ts:69` (`turnHintDistance: 30`).
- What is wrong: the hint distance was chosen on the assumption that Woody runs at about 10 m/s. He runs at 50 m/s (confirmed by `docs/game-loop-speed-confirmation.md`), so 30 m of path is **0.6 s** (measured: 30 / 50). The caps fade in over 0.2 s (`FADE_S`), so the player has roughly 0.4 s of visible hint before the junction. A player reacting to a new visual needs 0.3 to 0.5 s, so the hint is useless as a decision aid on most streets: by the time it is seen, the junction is passed. Shorter corridors (many are under 40 m) mean the hint can flash for one or two frames only.
- How found: measurement (`tsx` probe: 30 / 50 = 0.6 s), plus reading `advanceWoody`'s speed and the fade constants.
- Recommendation: raise `turnHintDistance` to about 150 m (3 s at 50 m/s), or derive it as `3 * woodySpeed`. Also re-check that hints for the *next-next* junction do not crowd (with 150 m, on the longer Manhattan blocks two junctions could both be within range; the model picks only the Next_Junction, so this is fine). The 30 m value is pinned in the play-feel spec's own glossary, so the spec text should change too (Forest's call).
- Status: fixed (spec `kiro-review-fixes` task 1): `turnHintDistance` 150 m (3 s); a test keeps the lead at 2.5 s or more.

### P-2 (major) Soho's round start is a dead end in the now-default screen steering: only Up starts the round

- Files: `game/sim/turn.ts:54-70` (`chooseOutgoing` with the compass), `game/sim/turn-hints.ts:41` (hints are null while Woody is ON a junction), `game/settings/steering.ts:34` (default "screen").
- What is wrong: Soho's start junction 25502540 has exactly one street, heading (-0.41, 0.91) (mostly north). At the round start (`arrivedBy` null, heading zero) the screen compass can only give that street arrows within 90° of it: **Up**. Measured on the real Soho preset: `up` moves Woody, `down`, `left` and `right` leave him stopped. Since screen steering is now the default (play-feel 2.1) and the start requires a press, a first-time player on Soho who presses any arrow but Up sees nothing happen; there is no turn hint either (`turnHints` returns null while he is on the junction), so nothing on screen says which key works. In Woody's view any of the four arrows starts him (same probe). The other six stages' starts have 3 to 6 streets (measured), so this bites Soho only, but Soho is a bundled stage.
- How found: measurement (probe on `maze/presets/soho.json`, both steering modes), plus reading `chooseOutgoing`/`assignArrows` and `advanceWoody`'s `stoppedAtStart` break.
- Recommendation: in screen mode too, treat a one-street start junction as a dead end: any arrow takes the only street (the same rule `chooseInWoodyFrame` already has at `game/sim/woody-frame.ts:33-40`, minus the arrival condition for the round start). Add the Soho round start to `tests/game/sim/woody-dead-end.test.ts` in screen mode. Alternatively show a start hint cap on the only street. Forest's call on the behaviour.
- Status: fixed (spec `kiro-review-fixes` task 2, Forest's call: any arrow at every dead end): the rule is in `chooseOutgoing` for both steering modes; tests include the real Soho start in both modes.

### P-3 (minor) Sound never recovers after the context is first running and then suspends (iOS interruption, device sleep)

- File: `game/audio/audio-engine.ts:143-149, 157-171`.
- What is wrong: the `statechange` listener and the `resume()` promise only ever *stop* listening, and only when `state === "running"`. Once that has happened, the gesture listeners are gone. If iOS later interrupts the context (state "interrupted" then "suspended") or the OS suspends the tab, nothing calls `resume()` again: `play()` does not check `state`, and `unlock()` is no longer wired to anything. Sound stays dead until a reload. Assumption A4 ("iOS reports interrupted, and the engine handles it") fails.
- How found: read. Device behaviour not reproduced (no iOS device here); the code path is clear.
- Recommendation: in the `statechange` listener, re-arm the gesture listeners when the state leaves "running" (extract `startListening()`), or keep the listeners for the session (they cost nothing: two no-op listeners, see A2). Add a fake-audio test: fire a state change to "suspended" after "running", then a gesture, expect `resume()` called.
- Status: already fixed in `3d6deb0` (spec `claude-code-pass-fixes`; the laptop tree reviewed here did not have it yet): the listeners stay for the session and any gesture resumes a suspended context.

### P-4 (minor) `play()` ignores `ctx.state`; sounds during a pending resume are scheduled on a frozen clock

- File: `game/audio/audio-engine.ts:100-107` (`play`), `game/audio/audio-engine.ts:186-205` (`start`).
- What is wrong: `play` guards only on `ctx` existing, `master` and mute. If the context exists but is still suspended (an untrusted first gesture created it, and the real one is still on its way), `render()` resolves and `start()` calls `src.start()` on a context whose `currentTime` is frozen. Every event during the suspension is scheduled at (nearly) the same frozen timestamp, so when the context resumes they all fire together: the first treat pickups and the round-start announcer line arrive as an overlapping burst. Assumption A3 ("skipping `play` while suspended loses no sound that matters") fails in its premise: nothing is skipped, and the burst is the audible defect.
- How found: read of `play`/`start`; not reproduced in a browser.
- Recommendation: in `start()`, if `ctx.state !== "running"`, either drop the event (simplest; the announcer repeats anyway) or schedule at `ctx.currentTime + <resume slack>`. A fake-audio test with a suspended context asserting no source is started (or is scheduled after resume) covers it.
- Status: already fixed in `3d6deb0` (spec `claude-code-pass-fixes`): `play` starts no sound while the context is suspended.

### P-5 (minor) The death-beat camera nudge slides along world x, not the yawed screen right

- File: `game/render3d/gl-renderer.ts:144-150` (`nudgeCamera`), with the yaw from `gl-renderer.ts:93`.
- What is wrong: the nudge adds `m` to `camera.position.x` and to the look-at x. At yaw 0 world x is screen right, so the beat shakes sideways. On a turned map (Eixample 44.80°, Manhattan -27.63°) the same slide is a diagonal on screen, and on Eixample it is nearly a 45° lurch. The nudge is only 0.5 m (`death-beat.ts:24`), so this is a polish defect, not a break. Related assumption C4.
- How found: read; yaw values measured.
- Recommendation: slide along the camera's screen-right vector, `rotateY({x:1,y:0,z:0}, yaw)` (the helper already exists in `camera-yaw.ts`), or accept and close.
- Status: fixed (spec `kiro-review-fixes` task 3): the nudge follows the turned screen's right (`nudgeOffset`), with a projection test.

### P-6 (minor) The castle still docks to the slab's world west/east; on turned maps it no longer sits at a screen flank

- File: `game/render3d/castle/castle-placement.ts:79-88`; `game/render3d/scene-data.ts:96`.
- What is wrong: rule B3 places the castle just past the slab's west or east edge (world x) and 25% down from the north edge (world z), written for a north-up camera. The camera now turns up to 44.8°, so on Manhattan or Eixample the castle can end up visually behind or at a corner of the map rather than beside it. It is not cropped: the castle's eight corners are in `framePoints`, and `fitCameraToPointsYawed` fits the rotated set, so it stays in frame and in depth range. Whether it *reads* well at 44.8° is unverified; the readability checks still run on Gaslamp (yaw 0.34°), where the old placement holds.
- How found: read of the placement rule and the fit; no browser check at high yaw.
- Recommendation: either accept (Forest's eye) or place the castle relative to the yawed screen axes (beyond the screen-left/right edge of the rotated extent, a quarter down the screen). A frame-check run on Eixample at 44.8° would settle it.
- Status: checked by eye (spec `kiro-review-fixes` task 4): Forest looked at Eixample and Manhattan and said to leave it.

### P-7 (note) Eixample's yaw sits 0.2° from the wrap edge

- File: `game/sim/grid-yaw.ts:43-48` (`normalise`), measurement above.
- Eixample's dominant direction is 44.80°, within 0.2° of the ±45 wrap. A tiny change to the preset (a re-fetch of OSM data, a generator tweak) can push it over 45, where it wraps to the equivalent angle the other way and the map turns 90° the other way on screen. Both alignments are equally valid at 45°, so this is not wrong; it is just unstable. A custom map built from an address near that boundary will look "flipped" compared with a nearly identical neighbour.
- How found: measurement (44.80°) plus reading `normalise`.
- Recommendation: none required. If it ever bothers, snap yaws within a few degrees of ±45 to exactly 45 (the degenerate case) so the sign is stable.
- Status: no action.

### P-8 (note) Portal-street hints and 5+-street junctions are not covered by the hint test

- File: `tests/game/sim/turn-hints.test.ts:48` (`if (isPortalIncidence(hint.incidence)) continue;`).
- The main property skips portal hints, so "the arrow shown on a wrap street really takes it" is unverified; the post-wrap junction and junctions with five or more streets (where `assignArrows` can leave a street with no arrow at all) have no test. Reading `turnHints`, a portal street gets its cap like any other street and the sim's wrap path handles it, and 5+-street junctions simply show fewer caps (the fifth street gets no arrow; pressing goes elsewhere). Both look acceptable by read.
- How found: read of the test and the model.
- Recommendation: in the same loop, also verify portal hints by pressing the arrow and asserting Woody lands on the partner junction; count 5+-street junctions once for the record.
- Status: fixed (spec `kiro-review-fixes` task 5.1): a sideways-portal maze checks that the hinted arrow wraps; the seven stages have no sideways portal.

### P-9 (note) The 2D fallback rotation has no test at a non-zero yaw

- Files: `game/render/renderer.ts:74-95`, `game/render/extent.ts:12-18`, `game/render/layout.ts:141-149`.
- The 2D renderer rotates by the same `config.gridYawDeg` (the extent is computed on rotated points, and `toScreen` applies the yaw), so by construction the maze fits the margins at any yaw and turns like the 3D view. No test exercises the 2D render path with, say, Manhattan's -27.63°; the extent/fit property tests run at yaw 0.
- How found: read; the layout property tests read.
- Recommendation: one unit test: `fitTransform(mazeExtent(maze, -27.63), ...)` plus `toScreen` on all corridor endpoints stays inside the canvas, and a rotated grid map's streets come out axis-aligned on the canvas.
- Status: fixed (spec `kiro-review-fixes` task 5.2): `tests/game/render/renderer-yaw.test.ts`.

### P-10 (note) The frame and readability checks still run at Gaslamp's 0.34°, not at a turned map's yaw

- Files: `tests/game/render3d/frame-check/*` (Gaslamp fixtures), `tests/game/render3d/fc5-calibrated.test.ts`.
- Claude's own assumption note (C2) says the checks were never run with a non-zero yaw. That is still true: the FC5/F4 tests use the Gaslamp stage and synthetic mazes. The strongest yaw in the suite is the camera-model test's 45° (projection only, no readability). The `grid-yaw` test does check "what the player sees is what the arrows do" on all seven stages with the real `projectToCanvas`, which covers the compass/camera agreement, but nothing checks castle, moon, key-caps or face readability at 44.8°.
- How found: read of the test files; grep for the stage fixtures.
- Recommendation: run `npm run scan:fc5` once with the Eixample stage selected (or add a fixture) before judging. Forest may also just eyeball Eixample and Manhattan in the browser.
- Status: checked by eye (task 4).

### P-11 (note) Key-caps draw over characters, not just the street

- File: `game/render3d/gl-renderer.ts:276-281` (caps on the HUD canvas after the 3D pass); `game/render/turn-hints-draw.ts:81-99`.
- The caps sit at the projected street point, 1.2 m up, but are painted on the 2D overlay, so Woody or a monster walking under a cap is drawn beneath it. Good for readability (buildings can never cover a cap, T3), mildly noisy when an actor passes. With the current 0.6 s hint window (P-1) it barely shows.
- How found: read of the draw order.
- Recommendation: none, or draw caps only when no actor's projected position is within one cap of the point.
- Status: no action.

### P-12 (note) Steering default, v2 key and settings wiring are correct and well tested

- Files: `game/config.ts:67` (`steering: "screen"`), `game/settings/steering.ts:6-8` (`woody.steering.v2`, old key ignored), `game/round-prep.ts:38` (per-round config), `game/app.ts:178`.
- Verified by read and by `tests/game/settings/steering.test.ts` (9 green) and `tests/game/app.test.ts:299` (screen when no getter). `prepareRound` fixes `gridYawDeg` per round, so the camera cannot change mid-round.
- Status: no action.

### P-13 (note) Changed files are within the 330-line limit

- `game/render3d/gl-renderer.ts` is 308 lines, `game/render3d/frame-check/id-render.ts` 313, `game/app.ts` and `game/render3d/camera.ts` 329 each; every other play-feel file is far below (grid-yaw 68, camera-yaw 60, turn-hints 92, turn-hints-draw 99, woody-frame 56, renderer.ts 191). Nothing exceeds 330. `app.ts` and `camera.ts` sit at the edge (the earlier R-12 split of `camera.ts` is still open), so the next line added to either breaks the limit.
- How found: line counts over `game/`.
- Recommendation: do the `clip-planes` move from R-12 before the next camera change.
- Status: open (carried from R-12).

### Test quality

The new tests are good where they exist: `grid-yaw.test.ts` checks the property (any turned grid is recovered), the 85% alignment on three maps, the seven-stage "screen direction matches compass direction" check with the real camera pose, and the three.js camera/up-vector equivalence at six yaws. `turn-hints.test.ts` verifies every non-portal hinted arrow against the real `advanceWoody` on all seven stages in both steering modes. `woody-dead-end.test.ts` covers the dead-end rule exhaustively in Woody's view. `steering.test.ts` covers the v2 key, defaults, invalid values and throwing storage. The gaps are the ones in P-1 (nobody noticed the 0.6 s window because no test ties `turnHintDistance` to `woodySpeed`), P-2 (the screen-mode round start), P-8 and P-9.

## Assumptions

| ID | Verdict | Evidence |
|---|---|---|
| C1 (length-weighted 4θ mean; 0.35 cutoff; Shibuya 0.24) | **holds** | Measured: Shibuya 0.242, all other stages 0.639-0.989; Shibuya keeps yaw 0. Property test in `grid-yaw.test.ts` (60 runs) plus the spokes test (strength below cutoff). |
| C2 (turning crops nothing important) | **unverified** | Partial: the castle corners are in `framePoints` and the fit runs on rotated points (`camera-yaw.ts:31-37`, `scene-data.ts:96`), so nothing is cropped by construction; the camera-up test proves no roll. But no frame/readability check ran at a high yaw (P-10) and the castle's world-axis docking is unaudited (P-6). |
| C3 (flat squash vs perspective; 15° p95) | **holds** | `grid-yaw.test.ts` "what the player sees is what the arrows do": p95 gap < 16° and worst < 30° per stage, and the nearest-arrow agreement holds wherever the street is clearly off-diagonal; run green. Near-diagonal streets (within 35° of 45) are excluded from the arrow-agreement check, which is the honest scope of the flat-squash model. |
| C4 (preview, intro, death beat, drift look right turned) | **holds, with a note** | `start-preview.ts:64` uses the same yaw; `orbitPosition` and `placeCamera` are yaw-aware (`gl-renderer.ts:138-141`); the death nudge is not (P-5). Not eyeballed in a browser. |
| C5 (2D fallback turns the same way and fits) | **holds** (by read) | `renderer.ts:74-95` rotates the extent and the transform by the round's `gridYawDeg`; `layout.toScreen` applies the yaw; the extent is the rotated bounding box, so the fit keeps everything inside the margins. No test at non-zero yaw (P-9). |
| T1 (30 m ≈ 3 s) | **fails** | `WOODY_SPEED` is 50 m/s (`config.ts:15`), so 30 m is 0.6 s (measured). Finding **P-1**. |
| T2 (only turns hinted) | **holds** | `turn-hints.test.ts` asserts the way back and the straight-on street are never hinted; the model's `inc === straight || inc === arrival` skip. |
| T3 (caps 1.2 m up, readable) | **holds** | Caps are drawn on the HUD 2D canvas after the 3D pass (`gl-renderer.ts:276-281`), so buildings never cover them; they do cover actors (P-11). |
| T4 (26 px, ≥ 4.5:1) | **holds** (by arithmetic) | `KEYCAP_PX` 26 ≥ 18 is asserted; the arrow is white (#ffffff) on the cap's own fill rgba(12,10,24,0.9) ≈ #0c0a18, roughly 17:1, independent of the map; the cap's fill covers the street beneath. Not tool-measured at any width (no browser run). |
| T5 (per-frame cost nothing) | **holds** | Measured: 0.021 ms per `turnHints` call on Gaslamp at 5 m from a junction (5 000 calls, warm), once per frame. |
| T6 (portals, post-wrap junction, 5+ streets) | **unverified** | Portal hints are skipped by the test (P-8); the post-wrap junction and 5+-street junctions have no test. Reading the code, portal streets get caps and the wrap path handles the press; 5+-street junctions show at most four caps. |
| A1 (state reliable; resume on a trusted gesture works) | **holds** | `audio-engine.test.ts` fake world: a suspended context resumes on the next gesture and listeners stop (11 green). Real browsers assumed. |
| A2 (whole-session listeners cost nothing) | **holds** | The listeners are in fact removed once running (`stopListening`), so the cost is even lower than assumed. |
| A3 (skipping play while suspended loses nothing) | **fails** | Nothing is skipped: `play()` ignores `ctx.state`, and events during a pending resume are scheduled on a frozen clock and burst on resume (P-4). |
| A4 (iOS "interrupted" handled) | **fails** | No re-arm path: after the first "running", a later suspension never resumes (P-3). Device behaviour not reproduced; the code path is decisive. |
| D1 (any arrow at a dead end, incl. round start) | **holds** (Woody's view) | `woody-frame.ts:33-40`; `woody-dead-end.test.ts` 26 arrow cases plus 4 round-start cases, green. |
| D2 (screen mode: only the back arrow at a dead end) | **fails** (at the round start) | At the start there is no "back": on Soho only Up works (P-2, measured). For the arrived case the back-only rule is intentional and tested; whether it should stay is Forest's call, now that screen steering is the default. |
| D3 (Soho 25502540 is the only dead-end start that matters) | **holds** | Measured start degrees: Gaslamp 4, Manhattan 4, Marais 3, Shibuya 6, Soho 1, Eixample 6, Venice 3. Soho is the only one-street start. |

## Count by severity

- **Blocker (1):** P-1.
- **Major (1):** P-2.
- **Minor (4):** P-3, P-4, P-5, P-6.
- **Note (7):** P-7, P-8, P-9, P-10, P-11, P-12, P-13.

**Totals: 1 blocker, 1 major, 4 minor, 7 notes.**
