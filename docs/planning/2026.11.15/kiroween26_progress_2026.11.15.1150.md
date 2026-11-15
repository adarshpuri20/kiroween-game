# Kiroween 2026 progress, 2026-11-15 11:50 PT

## Where things stand

- **Spec C (visual-gothic-tracking):** 42 tasks done. Tasks 1–11 are complete, 15 (Drac) is half done, and 13 (final budget) and 14 (final checkpoint) have not started.
- **Kiro credits:** this account hit its monthly usage limit at about 11:39 PT ("You've reached your monthly usage limit"). Kiro cannot continue on it.
- **Branch:** the work is committed on `wip/spec-c-2026-11-15` and pushed. `main` stays at Spec B (`713b484`) because the tree is not green yet.

## Device VM check of the working tree (11:45 PT)

- `npm ci`: OK. `tsc --noEmit`: clean.
- Vitest in 6 shards: 2,146 passed, 2 failed, both from the half-done Drac task 15:
  - `tests/game/render3d/footprint-table.test.ts`: Drac's footprint is now 10.5 m against the frozen 9 m. This is an intended D1 widening, so the frozen table needs updating.
  - `tests/game/render3d/readability/silhouette.test.ts`: one Actor's front half is too close to its mirrored back half (IoU above the threshold).

## Browser gates today (details in `docs/planning/2026.11.15/kiroween26_spec-c-browser-gate_2026.11.15.0135.md`)

| Gate | Time | Result |
|---|---|---|
| 1 | 04:05 | Roofs partly gothic; dense window noise; FC1 and FC2 fail; F4 0 px |
| 2 | 05:33 | Pixel-identical to gate 1: task 8 work not visible |
| 3 | 06:40 | Visible after the fixes: windows fixed, Woody spotlight, real wall/window classes |
| 4 | 08:07 | Roof pass visible (hipped roofs, merlons); F4 lanes and crosswalks present |
| 5 | 09:48 | Grade had no effect |
| 6 | 11:25 | Grade fixed: FC1, FC2, FC4 and F4 pass at all tiers (FC1 2.38 / 2.45 / 2.22) |

Still open: FC5 for Wolfy, Drac and Mummie (inconclusive while Chrome is occluded, because the monsters stay in the den), and Drac D1.

## Open items for the next run

1. Finish 15 (Drac D1): update the frozen footprint table on purpose and fix the silhouette IoU.
2. Task 13: final budget and measured results.
3. Task 14: final checkpoint. Also fix the serial `shadow-flags.prop` stall (full runs 97 s to 1,082 s) and list all scratch files.
4. A real played round in an un-occluded Chrome on NVIDIA. Chrome is still on Intel UHD 630.
5. After that, merge the branch to `main` and continue the roadmap: ship, sound and start screen, demo video.

## Lessons logged today

- Kiro's own tests passed while features were invisible on screen. Browser gates with a pixel-diff against the previous gate caught this twice (facade and grade).
- `computer_open_application("Kiro")` opens a new window. Restore Kiro only from its taskbar icon.
- Kiro approval prompts for test runs stall it until the next check-in. Check-ins are now about every 12 minutes.

Scratch files from this run are in `_to_delete/2026.11.15-spec-c-scratch/` (prof-tmp, scratch-probe-15-1.mjs).
