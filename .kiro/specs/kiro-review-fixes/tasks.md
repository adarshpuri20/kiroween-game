# Implementation Plan: kiro-review-fixes

Rules: PowerShell only, with no `&&`. Edit files with the editor tools. Never touch the dev server on 5173. Never edit `docs/kiro-usage-log.md`. No git commands that change the tree; Claude commits. Every file in `/game` stays at or under 330 lines.

- [x] 1. Hint lead (P-1)
  - [x] 1.1 `turnHintDistance: 150`; add the lead-time test to `tests/game/config.test.ts`; amend the play-feel glossary. Run `npx vitest run tests/game/config.test.ts tests/game/sim/turn-hints.test.ts`.
    - _Requirements: 1.1, 1.2, 1.3_
- [x] 2. Dead ends (P-2)
  - [x] 2.1 Write the screen-mode dead-end tests first (they must fail), then move the rule into `chooseOutgoing` and remove it from `chooseInWoodyFrame`. Run `npx vitest run tests/game/sim`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
- [x] 3. Nudge (P-5)
  - [x] 3.1 Nudge along the yawed screen-right in `nudgeCamera`.
    - _Requirements: 3.1, 3.2_
- [x] 4. Castle check (P-6, P-10). Claude, in the browser.
  - [x] 4.1 Screenshots of Eixample and Manhattan at two sizes, shown to Forest; record his call.
    - _Requirements: 4.1, 4.2_
- [x] 5. Test gaps (P-8, P-9)
  - [x] 5.1 Portal-hint check in the turn-hint test; the 2D fallback yaw test.
    - _Requirements: 5.1, 5.2_
- [x] 6. Report and final check
  - [x] 6.1 Update the finding statuses in the review report. Run `npm test`, then `npx tsc --noEmit -p .`, then `npm run build`, then `npm run check:bundle`.
    - _Requirements: 6.1_

## Checkpoint notes

- **Task 2:** the turn property test's reference oracle (`tests/support/oracles.ts`) now has the same Dead_End rule, as the spec intends; without it the old angle-rule oracle disagreed at one-street junctions.
- **Task 4:** screenshots are in Forest's outputs (`castle-check_eixample_2026.12.03.0158.jpg`, `castle-check_manhattan_2026.12.03.0158.jpg`). Forest, 02:05 PT: "Looks fine, leave it". P-6 and P-10 are closed as checked by eye.
- **Task 5.1:** none of the seven stages has a portal street that is a turn (it is always straight on), so the portal check uses a small built maze with a sideways portal.
- **Task 6.1:** the full suite had 499 files and 3,837 passed, with one failure outside this spec. `tests/maze/too-small.prop.test.ts` (Property 9) failed on a random fast-check seed (1023033424). Its shrunk counterexample has OSM nodes with no `lat`. This spec changed no file under `maze/` or `planner/`, and the test passes when re-run. Recorded as an open item for the maze generator. tsc, build and check:bundle passed.
