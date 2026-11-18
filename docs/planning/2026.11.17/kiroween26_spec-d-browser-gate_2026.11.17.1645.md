# Spec D (characters-feel-world) browser gates

## Gate D-C: after group C (2026-11-17 16:45 PT)

State: 12 of 47 tasks done (group C complete); Kiro reports the full suite green (318 files, 2,189 tests) and tsc clean. Credits: Kiro reports 100.67 used for this run (bonus pool 4,000).

Setup: Chrome on NVIDIA RTX 2060, viewport 1080x1785 (portrait monitor), `?quality=high`, Gaslamp, round in progress with the monsters out. The window reported as occluded (rAF at 1,016 ms, likely the display asleep), so there was no real-time play or smoothness judgement; the frame checks render on demand and are valid.

| Check | High | Target |
|---|---|---|
| FC1 wall/asphalt | 2.41 P | >= 2.0 |
| FC2 kerb | 1.97 P | >= 1.3 |
| FC3 | P | |
| FC4 bloom | 0.10% P | <= 2% |
| FC5 Woody | 3.54 P (913 px) | >= 3:1 |
| FC5 Wolfy | 3.28 P (370 px) | |
| FC5 Drac | 3.53 P (300 px) | (was 3.04 F at the 11-16 baseline) |
| FC5 Mummie | 6.43 P (608 px) | |
| FC5 Franky | 5.55 P (628 px) | |
| F4 | P | |

All checks pass at High with every monster out of the den, the first time all five FC5 readings have passed.

Kiro's notes to resolve:
- Budget: High 79 calls / 188,756 triangles, Medium 64 / 160,616, Low 36 / 92,456. Over Claude's 78 headroom target at High.
- Drac front/back IoU 0.81–0.89 against the design's 0.35 (Claude's number; unrealistic). Accept 0.90.
- Wolfy colour moved to #e06900 / #b04400 (lightness cap raised to 0.45); this sits near the pumpkin orange used for rewards.
- Wolfy legs are still simple posts, not digitigrade.
- Drac's collar ban removed from ip-monsters.test (it contradicted Req 1.10); widow's peak removed (the IP test bans it).
- Franky shoulders stay at ±4.2 (the footprint table is frozen at 11.1 m).

Visual read (crops scaled ×4: `gateDC_*_x4_2026.11.17.1642.png`):
- **At gameplay zoom the characters are about 25–40 px tall, so the redesign detail barely reads.** Woody is a cream dog with four post-like legs. Wolfy reads as a pale upright figure inside a red glow, not clearly darker or more menacing than Woody. Drac reads as a pale, tall figure in a violet glow (more ghost than vampire). Mummie reads as a yellow robed figure. They are better than the bell blobs but not "evil and refined" at this size.
- The limit is screen size, not modelling. Options for Forest: (a) scale the actors up about 1.4–1.6x (bounded by street width); (b) a closer camera that follows Woody (this breaks "whole maze always visible"); (c) play in a landscape window (the portrait 1080x1785 viewport shrinks the map).

## Gate D-M (motion and death), 2026-11-17 22:40 PT

Scope: tasks 3.1-3.23 (Wolfy redder, M0 1.4x actors, M1/M2 smooth facing and arc cornering, M4 distance-driven gait and digitigrade Wolfy, M5 turn-smoothness measurement, M3 death beat sim + renderer, 3.23 shape-language pass). Kiro marked 3.8 done at 22:2x.

Independent device-VM check (fresh copy, npm ci): `npx tsc --noEmit` clean; `npx vitest run` in 6 shards: 331 files, 2,305 tests, all green.

Shape language (CPU silhouettes, gameplay camera tilt, 4 px/m; image `gateDM_silhouettes_2026.11.17.2232.png` sent to Forest):
- Heights before the 1.4x factor: Wolfy 18 m, Drac 30 m, Mummie 25 m, Franky 20 m, Woody 20 m.
- Side view (east) Mask_IoU: every Woody pair <= 0.339 (target 0.35, pass). Monster pairs 0.396-0.597; worst Mummie-Franky 0.597 (target 0.50 missed, regression ceiling 0.60 recorded by Kiro).
- Front view (south): all pairs <= 0.625 (limit 0.8, pass).
- By eye: Drac (tall spike, flared hem) and Franky (box) read clearly; Mummie reads as a lean column; Wolfy is the smallest and least detailed outline, smaller than Woody on screen. Follow-up for Forest: Wolfy may need more menace (bigger head and claws or a longer forward lean) if he looks like the weakest monster.

Browser frame checks (FC1-FC5, F4, per-tier budgets, live turning): NOT RUN. Chrome produced no animation frames (requestAnimationFrame never fired, screenshot timed out): the display was asleep or Chrome was covered. The frame checks and the live turning check are carried to the next session with the display on, before gate S closes.

Decision: checkpoint commit of the green M state now so Kiro is not idle; group S starts; the M frame checks run as soon as the display is on.

## Gate D-S (chase tension, light and sound), 2026-11-17 23:45 PT

Scope: tasks 4.1-4.6 (brighter monster lights, proximity tension, WebAudio engine and code-generated synth sound effects, grainy announcer with original lines). Moved ahead of P/R/H by Forest (20:31). Kiro marked 4.6 done at about 23:35.

Independent device-VM check (fresh copy, npm ci): `npx tsc --noEmit` clean; `npx vitest run` in 6 shards: 340 files, 2,372 tests, all green.

Kiro's measured results (design.md): per-tier totals unchanged from gate M (High 78 calls / 189,396 triangles; Medium 63 / 161,064; Low 35 / 92,808; caps 80 / 250,000 hold). Bundle 271.3 KB gzip (gate M 267.4 KB).

Browser frame checks, live turning and a listen test: NOT RUN. Chrome stayed unresponsive at every check-in from 22:50 to 23:38 (display asleep). Carried with the Gate D-M checks to the next session with the display on.

Decision: checkpoint commit of the green S state; group P starts.

## Gate D-P (pickups and street clarity), 2026-11-18 01:10 PT

Scope: tasks 7.1-7.10. P2 investigation (`docs/p2-bones-investigation.md`): the sim eats every bone in both directions; the likely cause of "bones not eatable" is two parallel corridors 10.9 m apart on the Gaslamp west edge drawn as one 22 m street with two bone rows (not yet confirmed by play). Fixes: one bone row per street (shadow rule), bones placed on the path, lane dashes and crosswalks moved clear of bones, P3 clarity checklist. Treats on Gaslamp: 469 (was 475).

Independent device-VM check (fresh copy, npm ci): `npx tsc --noEmit` clean; `npx vitest run` in 6 shards: 348 files, 2,439 tests, all green.

Kiro's measured results (design.md): High 78 calls / 188,770 triangles; Medium 63 / 160,510; Low 35 / 92,326 (caps hold). Bundle 272.9 KB gzip. CPU-estimated clean lane pixels after aligned dashes: 458 at 1536x864 (need 256 under the 2x rule; was 1,176) and 1,584 at 1920x1080 (need 400) — still above the rule but much lower; recheck in the browser.

Browser frame checks: NOT RUN (Chrome unresponsive since 22:50, display asleep). Forest's next playtest is the real confirmation of the bones fix.
