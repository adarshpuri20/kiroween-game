# Design Document: claude-work-review

## Approach

A review pass in four steps: sync the tree, read each commit with its tests, write the findings, then fix them test-first. Use the `playtest-reviewer` custom agent (`.kiro/agents/playtest-reviewer.json`) where it fits. Run the narrow test files with `npx vitest run <path>` while working and the full suite at the end of each task.

## Report file

`docs/reviews/claude-work-review_2026.12.02.md`:
- a summary table of findings by commit and severity;
- one section per finding, with ID `R-<n>`, file:line, what is wrong, how it was found, severity, and status (`fixed in <test file>` or `open: <reason>`).

Add the report to `docs/KIRO.md` if its links test requires it.

## Dead-end rule (Requirement 4)

In `game/sim/woody-frame.ts`, `chooseInWoodyFrame` handles the Dead_End case before the assignment:
- if the Junction has exactly one Incidence;
- and that Incidence is the arrival one;
- and a press is buffered (any arrow);
then return that Incidence with `usedPressed: true`.

`game/sim/woody.ts` already calls `chooseInWoodyFrame` in Woody's view, so no other file changes. Tests go in `tests/game/sim/woody-steering.test.ts` (each arrow turns round at a Dead_End in Woody's view; screen mode unchanged) and in a real-map check: the Soho start Junction 25502540 is a Dead_End.

## What not to change

- Game rules and tuning numbers.
- The screen compass rule in `"screen"` mode. Its pinned counts in `tests/game/sim/compass-maps.test.ts` stay as they are unless a finding shows they are wrong; record any change in the report.
- `docs/kiro-usage-log.md`.
