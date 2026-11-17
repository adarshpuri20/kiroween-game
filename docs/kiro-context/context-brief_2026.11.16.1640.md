# Context brief for a new Kiro session (2026-11-16 16:40 PT)

Kiro now runs on Forest's teammate's account; earlier chat history is not available. Read this, the steering files (always loaded), and the files named below. Don't re-read the whole repo.

## Where things are
- **Branch:** `wip/spec-c-2026-11-15` (HEAD 47497a6), pushed. `main` is at Spec B (713b484). Merge to `main` only when green.
- **Specs done:** Spec A `visual-pipeline-characters`, Spec B `visual-city-shape`, and Spec C `visual-gothic-tracking` tasks 1–11 (castle roofs, fade, outlines, facade, spotlights, frame-check classes, F4, grade).
- **Not done in Spec C:** task 15 (Drac, half done; 2 tests red) and tasks 13 and 14. These move into the new spec `characters-feel-world`.
- **Next:** draft and build `characters-feel-world` from `docs/spec-inputs/characters-feel-world_input_2026.11.16.1640.md`.

## Files to read for context
- `docs/planning/2026.11.15/kiroween26_progress_2026.11.15.1150.md` (state and lessons)
- `docs/planning/2026.11.15/kiroween26_spec-c-browser-gate_2026.11.15.0135.md` (browser gates 1–6)
- `docs/frame-checks.md` (FC1–FC5, F4 and the `__frameCheck` hook)
- `.kiro/specs/visual-gothic-tracking/tasks.md` (task 15 text)
- `game/render3d/characters/*.ts`, `game/render3d/monster-rigs.ts`, `game/render3d/actors.ts`, `game/render3d/scene.ts`, `game/sim/screens.ts`

## How we work
- Forest decides. Claude writes the input notes, checks results in the browser and on the device VM, commits and pushes. Kiro writes the specs, code and tests.
- Leave scratch probes under `_to_delete/` (gitignored), not in `tests/` or the repo root, and list them in your report.
- Don't start or stop the dev server on 5173. Don't edit `docs/kiro-usage-log.md`.
