# Spec D — Gate D-G (walking) — 2026.11.19 11:40 PT

Orchestrator record for task group G (characters really walk, not slide), browser gate 15.8 / 38.26.

## Result

- **Gait sign-off by look: APPROVED by Forest (11:37 PT, "Sign off approved", "All approvals approved").**
- **FC5 contrast: OPEN.** After the 15.9 ghost fix, `scan:fc5 --gpu` fails for Wolfy (see below). Tracked as 15.10; group H waits for it.

## Commits

| Hash | What |
|---|---|
| `e3ceddb` | Spec D F7 + G: painted faces and real walking for every character |
| `5571275` | Spec D G gate (WIP): dev-only gait viewer and visual fixes found up close (records the Wolfy FC5 failure as known-open) |

Both are pushed to `origin/wip/spec-c-2026-11-15`.

## Capture 1 — 10:20 PT, gait viewer, slow 0.25 — FAILED by look

The capture used `/?debug=gait&actor=<name>` (dev only, 15.8.1). Five issues:

1. Woody: leg segments looked disconnected, and paw pieces floated below the legs.
2. All five looked semi-transparent or washed out.
3. Wolfy and Mummie were strongly hunched or crouched in the side view.
4. Drac: legs barely visible under the hem, and he leant back.
5. Franky: the head read as behind the torso.

Evidence: `_to_delete/gate-g/gait_viewer_all5_2026.11.19.1020.png`.

## 15.9 root causes and fixes (Kiro)

- **Issues 1, 2 and 5 (game-wide): the through-wall silhouette drew over the visible actors.** It was a transparent rest-pose ghost, so three.js drew it after the opaque list. It now sorts before the actor meshes. The GPU joint chain was checked and is not a bug.
- **Issue 3: the chase pitch.** Every actor leaned 15° at speed about the ground origin, and the reach guard dropped the body to pay for it.
  - The lean is now scaled down on straights. The full lean returns in turns.
  - Woody's stance knee went from 72.7° to 25.6°, and his hip rise from 0.70 to 0.10.
- **Issue 4: Drac.** The hem was raised from 4 m to 6 m and the legs are now 3 + 3 m. His lean is now 7.5°.
- **Tests:** 16 CPU checks in `g-gate-fixes.test.ts`. 416 files / 3,101 tests pass, and `test:perf` passes.

## Capture 2 — 11:05 PT, gait viewer — PASSED by look, approved by Forest

All five are solid, the faces are crisp and Woody's legs connect. Drac's legs read and he stands upright, and Franky's head sits in front.

Sent to Forest:
- `gait_viewer_before_after_2026.11.19.1106.png`
- `gait_woody_slow025_fixed_2026.11.19.1106.gif`

## FC5 scan after 15.9 — 11:34 PT — FAIL (Wolfy)

`npm run scan:fc5 -- --gpu`, both modes, 1,409 s. Thresholds: 3.0, and 3.1 for Wolfy.

| Tier | Wolfy | Drac | Mummie | Franky |
|---|---|---|---|---|
| Junction, High | 3.91 | 4.53 | 5.46 | 3.78 |
| Junction, Medium | 3.63 | 4.25 | 4.74 | 3.65 |
| Junction, Low | **2.93** | 4.16 | 5.14 | 3.17 |
| In-play, High | **2.38** | 3.85 | 4.47 | 3.76 |
| In-play, Medium | **2.32** | 3.08 | 3.54 | 3.34 |
| In-play, Low | **2.13** | 3.20 | 4.21 | 3.16 |

**Cause:** the removed ghost had been brightening every actor, so the F4–F7 FC5 numbers were inflated. For example, Wolfy's Low actor luminance went from 0.474 to 0.229, while the ring stayed at 0.045. The scenery-side fixes from F4–F6 were real.

**Next:** 15.10, character readability without the ghost.
- Per-option CPU estimates: toon colour or lift, rim, emissive floor, outline, spotlight pool.
- Target: in-play ≥ 3.6 for every monster at every tier.
- Prefer a per-monster tweak; keep each silhouette and the sim unchanged.
- Before/after captures go to Forest, then a re-scan, then the gate closes and group H starts.

## Decisions approved by Forest (11:37 PT, "All approvals approved")

- **Walk numbers:** all Gait_Profile numbers as proposed.
- **Drac:** 6 m hem and 3 + 3 m legs.
- **Lean:** reduced on straights, full lean in turns.
- **Woody's corner turn:** 7° per frame at sharp corners, settling in 206 ms (90°) and 423 ms (U-turn), against the 150 ms in Req 23.5.
- **Woody idle:** 0.124 rad knee flex.
- **Wolfy frightened:** no legs; he scurries with body motion only.
- **Arms:** no counter-swing.
- **Shadows and the through-wall draw:** stay in the rest pose.
- **Painted faces:** keep the painted Franky; the Wolfy–Franky distinctness margin is thin (0.0303 against 0.03).
- **Reduce_Motion:** Woody's corner snaps in one frame (Req 23.6).
- **Carried over:** Kiro's earlier proposals are accepted as defaults: `WOODY_SPEED` 51, the portal tolerances, the 62% drop in 10th-percentile chase distance, Req 29.6 wording, and the 1.15 head ratio.

## Capture notes for the orchestrator

- `computer_screenshot` hides Chrome, which is not on the allowlist, and that throttles the game to about 1 fps.
- To restore the game window, click the Chrome taskbar icon at (918,794), then the game thumbnail at about (871,692).
- Do not take a `computer_screenshot` between restoring the window and capturing.
