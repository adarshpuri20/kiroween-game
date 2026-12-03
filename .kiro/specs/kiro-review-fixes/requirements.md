# Requirements: kiro-review-fixes

## Introduction

Kiro's read-only review of Claude's play-feel work (`docs/reviews/play-feel-review_2026.12.03.md`) found 1 blocker, 1 major, 4 minor and 7 notes. Forest's decisions (2026-12-03, 01:50 PT):
- **P-1:** hints 3 s ahead (150 m).
- **P-2:** any arrow at every dead end, in both steering modes.
- **P-6:** check the castle on turned maps in the browser first.

This spec was written before any code (spec-first, Forest 01:03 PT).

Already fixed, and not part of this spec:
- **P-3 and P-4** (sound after a later suspend; the burst on resume) were fixed in `3d6deb0`, spec `claude-code-pass-fixes`. Kiro reviewed the laptop's older tree, which did not have that commit.

## Glossary

- **Dead_End**: a junction with exactly one street.
- **Hint_Lead**: how long before the junction the turn hints appear: `turnHintDistance / woodySpeed`.

## Requirement 1: Hints appear 3 s ahead (P-1, blocker)

1. `turnHintDistance` SHALL be 150 m, which is 3 s at Woody's 50 m/s.
2. A test SHALL check that Hint_Lead is at least 2.5 s, so changing the speed or the distance alone cannot shrink it unnoticed.
3. THE play-feel glossary's Hint_Distance (30 m) SHALL be amended to point here.

## Requirement 2: Any arrow at a Dead_End, both steering modes (P-2, major)

1. WHEN Woody is at a Dead_End with an arrow pressed, in either steering mode, THE Simulation SHALL take the only street. This covers both cases: after arriving (turning round) and at the round start (setting off).
2. THE rule SHALL live in one place used by both modes: `chooseOutgoing`. The copy in `chooseInWoodyFrame` SHALL be removed.
3. Mid-street reversing SHALL stay as it is.
4. Tests:
   - each arrow at a Dead_End in screen mode, after arriving and at the round start;
   - the real Soho start (junction 25502540) in screen mode with all four arrows;
   - the existing Woody's-view dead-end tests, unchanged.
5. This supersedes claude-work-review Requirement 4.2 ("screen mode unchanged at a Dead_End").

## Requirement 3: The death-beat nudge follows the turned screen (P-5, minor)

1. THE nudge SHALL slide along the camera's screen-right, `rotateY({x:1,y:0,z:0}, yaw)`, not along world x.
2. At yaw 0 it SHALL be exactly the old nudge.

## Requirement 4: The castle on turned maps (P-6 and P-10)

1. Claude SHALL screenshot the play view on Eixample (44.8°) and Manhattan (−27.6°) at 1920×1080 and in the narrow layout, and show Forest.
2. IF Forest says the castle looks wrong, a separate spec SHALL re-place it. Otherwise P-6 and P-10 close as "checked by eye".

## Requirement 5: Test gaps (P-8, P-9)

1. THE turn-hint property test SHALL also cover portal hints: pressing a portal hint's arrow lands Woody on the partner junction.
2. A test SHALL show that the 2D fallback at Manhattan's yaw keeps every corridor point inside the canvas, and draws a turned grid's streets axis-aligned.

## Requirement 6: The review report records what happened

1. EACH finding's status in `docs/reviews/play-feel-review_2026.12.03.md` SHALL be updated: fixed (with the commit), checked or no action.
