# Claude Code read-only pass, 2026-12-03 (Forest's Claude Code terminal; independent of the Claude session that wrote the code)

## Scope caveat (read first)
- **note:** `git fetch origin` did not finish (no output after more than 10 min, possibly waiting on credentials; left running). `31f7911` is not in the local repo, so `git show 31f7911` failed. The review below covers the **working tree on `wip/spec-c-2026-11-15`**, where the play-feel files are untracked (`camera-yaw.ts`, `compass.ts`, `grid-yaw.ts`, `turn-hints.ts`, `woody-frame.ts`) or modified (`gl-renderer.ts`, `audio-engine.ts`, `turn.ts`, `woody.ts`). KIRO.md:38 names 31f7911 as the play-feel commit. Re-check against the real commit once the fetch completes.
- The checks below also ran on that working tree, not on 31f7911. `npm run build` writes `dist/`, as requested.

## Checks
| Command | Result |
|---|---|
| `npx tsc --noEmit -p .` | pass (exit 0, no output) |
| `npx vitest run tests/game/sim tests/game/render tests/docs` | pass: 287 files, 2333 passed, 2 skipped (240 s) |
| `npm run build` | pass (only the chunk-size warning: index 5.43 MB raw) |
| `npm run check:bundle` | pass: 584.2 KB + 239.6 KB gzip = 823.8 KB |

## Code findings

**major: on 5+-street junctions, some streets can't be taken from some approaches, and no hint says so.** The four arrows cover at most four streets. The way back takes at least one arrow (`game/sim/compass.ts:78`), the assignment hands out the rest (`compass.ts:80-114`), and the no-key default (`game/sim/turn.ts:61-63`) covers one more street. Any other street can't be entered from that approach. Probe on the real stages, approaching every corridor end, counting screen and Woody's-view modes together:

| Stage | Arrivals at 5+-street junctions | Arrivals with at least one street no key takes |
|---|---|---|
| Eixample | 70 | 70 |
| Venice | 76 | 75 |
| Shibuya | 44 | 42 |

`turnHints` (`game/sim/turn-hints.ts:58-64`) gives no sign that a street is out of reach. This may predate play-feel, since compass.ts calls itself "existing". Players will still hit it.

**minor: a hint on a portal street is drawn at the map origin.** Portal incidences aren't in `index.corridors` (`planner/maze-index.ts:105-127`), so `pointDown` returns `{0,0}` (`turn-hints.ts:78-79`). That happens whenever a portal leaves the junction ahead and isn't the straight-on street (`turn-hints.ts:62,70`). None of the seven stages triggers it (probe: 0 portal hints), but a custom map can, because `maze/parse-maze.ts:110` accepts portals on any side. The property test skips portal hints (`tests/game/sim/turn-hints.test.ts:47`), so it misses this.

**minor: no hints for the junction right after a portal.** `turnHints` returns null unless Woody is on a corridor (`turn-hints.ts:42`). After a wrap, `advanceWoody` lands on the partner junction and chooses there in the same pass (`game/sim/woody.ts:109-125`), so that junction is never hinted.

**minor: sound can stop for good after the context is suspended again.** Once the context runs, the gesture listeners come off (`game/audio/audio-engine.ts:157-159,165`). If the browser suspends or interrupts it later (an iOS interruption, a backgrounded tab), nothing resumes it and the game stays silent until a reload. This predates play-feel but is in the same code path.

**minor: queued sounds can burst when a suspended context resumes.** While the context is suspended, `play()` still starts sources (`audio-engine.ts:84-92`). Their `ended` never fires, so voices fill to `MAX_VOICES`, and on resume the queued effects play at once. The new keep-listening rule makes a game that runs while suspended more likely (`audio-engine.ts:126-130`).

**note: `isUnlocked()` is true while the context is still suspended** (`audio-engine.ts:72-74`). Its doc comment says "once the AudioContext exists", so it isn't wrong, but no caller can tell whether sound is actually playing.

**note: the camera yaw is consistent.** I checked by hand that the yaw maths agrees across the camera, the compass and the 2D view:
- `rotateY` (`camera-yaw.ts:12-16`), `basisOf` (`camera.ts:66-77`) and `intoScreenAxes` (`grid-yaw.ts:45-51`) all agree: screen right is (cos y, sin y), screen up is (−sin y, cos y).
- `cameraUp` (`camera-yaw.ts:39-41`) matches the fitted pose's up at TILT_DEG, so `lookAt` adds no roll (`gl-renderer.ts:93-95,141`).
- `fitCameraToPointsYawed` rotates the points and the pose about the same origin (`camera-yaw.ts:23-25`).
- The intro orbit uses the same yaw (`gl-renderer.ts:138`).
- The 2D extent uses the same rotation (`game/render/extent.ts:16`).

**note: idle drift rolls the camera slightly.** `camera.up` stays at `cameraUp(yaw)` while `driftPose` turns the position by up to ±DRIFT_YAW (`camera.ts:211-224`, `gl-renderer.ts:287-289`). `lookAt` then rolls the view a little. The same happened at yaw 0 before this change.

**note: hints may not follow the death-beat nudge.** Hints project through the fitted `pose` (`gl-renderer.ts:279`), but `nudgeCamera` moves only the three.js camera (`gl-renderer.ts:145-149`). If hints are live during the death beat, they are off by `nudgeM` metres.

## Doc claims that are not true

**minor:** `tasks.md:39` and `design.md:124` name the key test `tests/game/sim/grid-yaw-camera.test.ts`. That file doesn't exist; the test is in `tests/game/sim/grid-yaw.test.ts:122-165`.

**minor:** `tasks.md:48` says `game/render3d/turn-hints.ts` key-cap sprites were built ([x]). The file doesn't exist; caps are drawn on the HUD canvas by `game/render/turn-hints-draw.ts`. This also contradicts `tasks.md:18`.

**minor:** `tasks.md:50` and `design.md:155` name `game/render/turn-hints-2d.ts`. That file doesn't exist; the 2D renderer uses `turn-hints-draw.ts` (`game/render/renderer.ts:186`).

**minor:** `tasks.md:37` and `design.md:115-116` say `fitCameraToPoints` takes the yaw and passes it to `poseAt`. It doesn't; the yaw goes through the wrapper `fitCameraToPointsYawed` (`game/render3d/camera-yaw.ts:19`).

**minor:** `design.md:146` says the hint property test also runs "on random mazes". It runs only on the seven stages (`tests/game/sim/turn-hints.test.ts:36-62`) and skips portal hints (line 47).

**minor:** `design.md:118` says the 2D view rotates "around the maze centre" in `extent.ts`/`static-layer.ts`. It rotates about the Local_Plane origin (`game/render/extent.ts:16`).

**minor:** `README.md:21` says "The camera turns each map so its main streets run straight across and up the screen". Two stages fall short:

| Stage | Grid_Yaw | Strength | Street length within 15° of an axis |
|---|---|---|---|
| Shibuya | 0 | 0.24, below the 0.35 cutoff | 31% |
| Venice | applied | — | 78% |

**note:** `design.md:136-137` gives `turnHints(state: SimState, …)` returning `HintModel` with `| null` folded in. The code takes `GameState` and returns `HintModel | null` (`turn-hints.ts:17,40`).

**note:** Requirement 4.5's "≥ 4.5:1 contrast against the street" isn't tested. `tests/game/render/turn-hints-draw.test.ts` has no contrast or compact-layout check, so the claim is unverified rather than shown false.

These claims were checked and are true: the KIRO.md:37 Manhattan figure (10% → 96%, probe 0.10 → 0.96); the Eixample 0.97 and Gaslamp 0.99 figures, both ≥ 85%; the `woody.steering.v2` key with "screen" as default and the checkbox unticked; the `woody.turnHints` setting with `#turn-hints` checked; `turnHintDistance` of 30; the 26 px cap, 1.3 highlight, 0.45 dim and 0.2 s fade; no `/game` file over 330 lines; the "seven steering files" line (KIRO.md:57); the `play-feel-review` spec existing; and the Requirement 1 unlock behaviour.

## What was done with these findings (2026-12-03, 01:00 PT)

- **5+-street junctions (major):** this predates play-feel. The compass came from commit `da38e53` (Claude, Dec 1), and Kiro's review flagged the untested case as R-29. Forest chose to document it rather than change the steering rule two days before the deadline: README, and "As built" in the play-feel design.
- **Portal hint at the origin:** fixed. `hintPoint` puts it beside its junction; there is a test.
- **Sound after a later suspend, and a burst on resume:** fixed. The listeners stay for the session, and `play` skips while the context is suspended; there are tests. Requirement 1.2 is amended.
- **Doc claims:** the play-feel design has an "As built" section, the tasks point to it, and the README notes the Shibuya and Venice limits.
- **Hints after a portal, idle-drift roll, death-beat nudge, `isUnlocked` wording:** left as they are, because they are notes or minor and not reachable in normal play (hints only show while playing).
