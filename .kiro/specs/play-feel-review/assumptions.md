# Claude's assumptions in play-feel, for Kiro to check

Forest, 2026-12-03 00:58 PT: Claude's work on the camera turn, the turn hints, the sound fix and the dead-end rule "fell short due to assumptions". Below is every assumption Claude made in those four areas, listed by Claude. For each one, Kiro says **holds**, **fails** or **unverified**, with the evidence: a test run, a measurement, or a file and line. Add each one that fails to the review report as a finding (P-n).

Notes on the laptop's working tree:
- It is the code of commit `31f7911`. The laptop cannot fetch, so `git show 31f7911` fails. Review the files on disk.
- Claude has since pushed fixes in commit `3d6deb0` (sound A3 and A4, and portal hints in T6 below). Review them as they are on disk anyway. Claude will map each finding to the fix.

## Camera turn (Grid_Yaw)

- **C1.** A length-weighted mean of 4θ over corridor segments finds the "main street direction". A strength cutoff of 0.35 separates grid maps from non-grid maps (Shibuya 0.24 → no turn).
- **C2.** Turning the camera never hides or crops anything important. The castle, moon, HUD, face cards and OSM credit stay in place and readable on all seven maps.
  - **Claude did NOT run the frame or readability checks with a non-zero yaw.** The existing checks run at yaw 0 or on Gaslamp only.
  - The castle placement rule B3 (west/east of the slab) was written for a north-up view.
- **C3.** The compass's flat squash (cos 35°) is close enough to the real perspective camera. Claude Code measured gaps of up to about 15° at the 95th percentile near the screen edges. Does any street then get a different arrow from the one it visibly points to?
- **C4.** Turning the map does not hurt play: the start-screen preview, the intro tilt, the death-beat nudge and the idle drift all look right with a turned camera.
- **C5.** The 2D fallback turns the same way as the 3D view, and its fit still keeps the maze inside the margins.

## Turn hints

- **T1.** 30 m before a junction is the right moment to show hints. Woody runs at 50 m/s (`WOODY_SPEED`), so the hints are up for only about 0.6 s. Claude did not check this before choosing 30 m.
- **T2.** Hinting only turns (not straight on, not back) is what a player needs.
- **T3.** Drawing the key-caps on the HUD canvas, 1.2 m above the street, is readable. Buildings may cover the street but never the caps. Is that confusing?
- **T4.** 26 px caps with a dark fill and a white arrow pass 4.5:1 contrast on every map, at 1920×1080 and at narrow widths. This is untested.
- **T5.** Computing `turnHints` every frame, with four calls to the junction choice, costs nothing that matters.
- **T6.** Portal streets, the junction right after a wrap, and 5+-street junctions are handled acceptably.

## Sound

- **A1.** Every browser sets `AudioContext.state` reliably, and `resume()` on a later trusted gesture always works.
- **A2.** Keeping keydown and pointerdown listeners on the page for the whole session costs nothing.
- **A3.** Skipping `play` while the context is suspended loses no sound that matters. For example: the first sounds right after the Play click, before `resume()` finishes.
- **A4.** iOS reports "interrupted", and the engine handles it.

## Dead-end rule

- **D1.** In Woody's view, any arrow at a dead end turns him round, including at the round start. That is what a player wants.
- **D2.** Screen steering is now the default. There, only the arrow pointing back turns Woody round at a dead end. Claude kept it that way because the old spec said so. Is that right now, or should any arrow turn him round in screen mode too?
- **D3.** Soho's start junction 25502540 is the only dead-end start that matters.
