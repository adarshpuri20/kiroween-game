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

## Browser checks for gates D-M, D-S and D-P (run together), 2026-11-18 01:25 PT

Display awake (Forest, 01:20). Chrome, localhost:5173, viewport 1080x1729 (DPR scaled), state after gate P (commit 178d2ba) plus the start of group R (8.1 in progress, maze-core only).

| Tier | FC1 wall/asphalt | FC2 kerb | FC3 ring | FC4 bloom | FC5 Woody / Wolfy / Drac / Mummie / Franky | F4 | Overall |
|---|---|---|---|---|---|---|---|
| High | 2.42 | 1.93 | pass | 0.11% | 7.59 / 5.68 / 6.75 / 6.08 / 4.83 | pass | PASS |
| Medium | 2.41 | 2.00 | pass | 0.11% | 5.10 / 4.82 / 7.28 / **2.89** / **2.74** | pass | FAIL on one frame |
| Low | 2.09 | 2.01 | pass | 0.06% | 7.37 / 7.11 / 3.14 / 3.64 / 5.72 | pass | PASS |

- Medium FC5 is position-dependent: four more Medium samples gave Mummie 3.55-3.58 and Franky 4.56-6.29 (all >= 3.0), but one frame had Mummie 2.89 and Franky 2.74 below the 3:1 rule. Low has Drac at 3.14 (thin margin). Follow-up: give the monsters a slightly stronger rim or glow at Medium and Low (they lose the High AO and bloom), so FC5 holds at every position. Owner: Kiro, before the final checkpoint.
- Live play, High: 240 frames while steering through three turns: mean 16.66 ms, p95 16.8 ms, max 16.9 ms, no frame over 25 ms. No hitches during turns.
- Death beat seen live: "Woody has fallen." banner, greyscale world, "Respawning in 3" countdown band; colour returns on respawn.
- Monsters walk with name callouts ("cutting you off at 5th Ave & Market St", etc.).
- Not done: a listen test (Sound was off in the menu; no audio judged). Bones vs paint: at this zoom the bones and the lane dashes are both small white marks; a close look by Forest in play is still needed.

## Gate D-R (edge wrap portals), 2026-11-18 06:15 PT

Scope: tasks 8.1-8.20. Boundary stubs kept through dead-end removal; portal pairing (BOUNDARY_TOLERANCE 25 m, MAX_OFFSET 0.25, MIN_SEPARATION 60 m; docs/portal-proposals.md); power-ups placed after portals (Claude's 02:41 answer, so Woody never wraps onto a power-up); planner, sim and MCP through portals; atomic crossing; portal markers; wrap effect without smoothing across the wrap. Gaslamp gets one pair: west 10040852408 <-> east 10717988842 (about 608 m apart). The slow readability-occlusion test was fixed on the way (full runs 672 s -> about 110 s).

Independent device-VM check (fresh copy, npm ci): `npx tsc --noEmit` clean; `npx vitest run` in 6 shards: 372 files, 2,603 tests, all green.

Kiro's measured results (design.md): High 78 calls / 189,814 triangles; Medium 63 / 161,329; Low 35 / 93,013 (caps hold). Bundle 275.2 KB gzip. Scene build time 1,417 ms against a 1,500 ms ceiling (thin 83 ms margin, watch in F/H/W). Balance (task 8.19, Gaslamp seed 0): mean Woody-to-nearest-monster path 246.9 m -> 204.0 m with portals (-17%), 10th percentile 97.6 m -> 37.0 m (-62%): the wrap makes close chases much more frequent.

Browser (display awake, Chrome 1080x1729, 06:10 PT):
| Tier | FC1 | FC2 | FC3 | FC4 | FC5 (all monsters out) | F4 |
|---|---|---|---|---|---|---|
| High | 2.40 | 1.96 | pass | 0.11% | Woody 7.59, Wolfy 4.97, Drac 6.46, Mummie 9.04, Franky 8.91: PASS | pass |
| Medium | 2.40-2.45 | 1.95-2.00 | pass | 0.11% | 1 of 3 full frames passes; dips: Wolfy 2.66, Mummie 2.90, Franky 2.77 | pass |
| Low | 2.06-2.10 | 2.01-2.03 | pass | 0.06% | all 3 full frames PASS (lowest Mummie 3.42, Franky 3.39) | pass |
- Live frame time at High: mean 16.7 ms, max 17.1 ms over 120 frames.
- Portal marker at the east end reads as neon chevrons on the road; the west end shows a soft glow at the map edge. A wrap was not caught live in this short check.
- Open item (carried into group F, which reworks the heads): monster FC5 at Medium dips below 3:1 at some positions. Fix with a stronger monster rim or emissive outline at Medium/Low so FC5 holds at every sampled position.

## Gate D-F (faces), 2026-11-18 08:25 PT — NOT PASSED (browser)

Scope: tasks 9.1-9.6: face atlas packer with vector fallback and asset provenance, big-head proportions (head width R >= 1.15 x body), camera-facing head quads with the painterly-neon faces (Wolfy, Drac, Mummie; Franky and Woody on the vector fallback), face-distinctness test (body-only silhouette rule, with-face IoU report-only), Medium/Low monster boost (lift 1.8, rim 0.75, outline mix 0.45).

Independent device-VM check (fresh copy, npm ci): `npx tsc --noEmit` clean; `npx vitest run` in 6 shards: 379 files, 2,724 tests, all green.

Browser (display awake, Chrome 1080x1729, 08:20 PT), samples after monsters are out:
| Tier | FC1 | FC2 | FC4 | FC5 lowest monster per sample | F4 | Result |
|---|---|---|---|---|---|---|
| High | 2.39-2.40 | 1.95-1.98 | 0.11% | Wolfy 3.56, Mummie 5.06, Mummie 4.55 | pass | PASS (3/3) |
| Medium | 2.39-2.43 | 1.98-2.00 | 0.11% | Mummie 2.63, Mummie 2.59, Mummie 2.15 (Wolfy 2.75 once) | pass | FAIL (0/3) |
| Low | 2.06-2.10 | 2.02-2.03 | 0.06% | Wolfy 2.73, Mummie 2.88, Mummie 2.37 | pass | FAIL (0/3) — regressed from gate R, where Low passed |
- Live frame time at High: mean 16.7 ms, max 16.9 ms.
- In-game look (gateDF_ingame_faces_2026.11.18.0820.png): at the gameplay camera the face quads are small and washed out; Wolfy's red werewolf face does not read, Drac's pale face reads faintly, Woody is unchanged (fallback). The heads are not visibly bigger than the bodies. Forest's 01:23 direction ("faces bigger than the body itself", the face as the striking feature) is not met yet.

Follow-up before group H (task group F2, added at this gate):
1. Faces read in play: head quad at least about 1.8x the body width and at least half of the character's on-screen height; face material unlit (not darkened by scene lighting, not blown out by bloom), drawn above the body; verify with in-game crops at 40/80 px at every tier.
2. FC5 at Medium and Low: find why the boost made Medium/Low worse in the browser (Mummie down to 2.15) and fix it so FC5 >= 3.0 at every sample at every tier; the CPU model is not the authority, the browser frame check is.
Checkpoint commit of the green test state is made as WIP so the work is saved; group F is not closed until the browser gate passes.

## Gate D-F2 (2026-11-18 09:15 and 13:58 PT): PARTIAL, F3 added

Browser frame checks after group F2 (10.1-10.4), Chrome at 1536x864, 4-5 samples per tier after the monsters left the den:

| Tier | FC5 (Woody / Wolfy / Drac / Mummie / Franky) | Result |
|---|---|---|
| High | 7.26 / 4.23 / 6.35 / 8.24 / 8.06 | pass |
| Medium | 4.52-4.87 / 3.16-3.69 / 3.60-4.81 / **2.69-5.29** / 3.97-4.99 | Mummie below 3.0 in 2 of 5 samples (2.69, 2.996) |
| Low | 6.91 / 3.50-4.11 / 4.91 / 4.11-6.13 / 4.43-5.91 | pass (Low regression from gate F fixed) |

Samples marked 0.00? (monster still in the den) were left out. Medium improved from 2.15-2.63 at gate F but is not clean.

Faces: the face quads are 1.8x the torso or more in 3D, but at the unchanged play camera each face is about 30-40 px tall on screen and the painted art does not read (crops: gateDF2_ingame_faces_2026.11.18.0915.png, sent to Forest). This is a camera-distance limit, not a drawing problem.

Tests: Kiro's suite green (381 files, 2,745 tests; scene-build-time failed once under a 483 s loaded run and passes alone). Independent device-VM check: npm ci and tsc clean; shard 1 had world.prop Property 12 run 63 s under load (passes alone in 23 s); scene-build-time measured 2,119 ms CPU against the 1,500 ms ceiling while Kiro's suite ran on the same laptop. The laptop then shut down; re-measure on a quiet machine before gate F3. Scene build margin was already thin at gate R (1,417 ms).

Forest's decision (2026-11-18 13:58): **face close-up pop**. Camera and maze view stay the same. Group F3 is added before group H.

## Gate D-F3 (2026-11-18 15:40-15:50 PT): PARTIAL, follow-ups F4

State: commit e0a170e (F3 WIP checkpoint, pushed). Dev server restarted by Kiro after the laptop shutdown.

Browser: Chrome on the portrait monitor, viewport 1080x1729, DPR 1 (same setup as gates C-F2), RTX 2060. Note: a first High round on the laptop screen (1536x673, DPR 2.5) gave FC1 1.93 and about 14 fps; that setup is not comparable to earlier gates and is not counted.

| Tier | FC1 | FC2 | FC3 | FC4 | F4 | FC5 (Woody / Wolfy / Drac / Mummie / Franky), 4 samples | Result |
|---|---|---|---|---|---|---|---|
| High | 2.40-2.41 | 1.95-1.99 | P | P | P | 7.23-7.26 / 4.47-7.32 / 4.11-6.77 / 5.13-7.59 / 5.55-8.72 | PASS |
| Medium | 2.42-2.47 | P | P | P | P | 4.33-4.87 / 3.46-4.05 / 3.90-5.05 / **2.61, 2.77, 2.80**, 5.06 / 4.17-5.78 | FAIL: Mummie below 3.0 in 3 of 4 |
| Low | 2.08-2.10 | P | P | P | P | 6.40-6.91 / 3.49-4.78 / 4.23-5.15 / 3.17-6.05 / 4.56-5.96 | PASS |

Samples marked 0.00? (monster still in the den) are left out. Task 11.2 did not lift Medium Mummie in the browser (gate F2: 2 of 5 below 3.0; now 3 of 4); the CPU model predicted a pass.

Face close-up pop (11.3/11.4): works in live play. With a monster near and on a catch, a painted face card (270x380 CSS px at this viewport, canvas 270x270) appears at the bottom left, clear of Woody, score and lives; reduced motion was on (fade). Screenshot gateDF3_face_pop_2026.11.18.1546.jpg (Wolfy card after a catch). Readable at a glance.

Tests: the device VM still fails to start after the shutdown, so the independent check was a clean clone of e0a170e run by Kiro in _to_delete/clean-f3: npm ci clean, tsc clean, full suite 384/385 files and 2,806/2,807 tests, 302 s; the one failure is scene-build-time under full-suite load (passes alone, 5.6 s). This is its fourth failure under full load (gate F2 run, VM, clean clone, earlier) and it always passes alone: the default suite is not deterministic.

Also found: `git add -A` picked up a personal PDF in the repo root. Kiro removed it from the commit before pushing (it is in no commit), kept it on disk and added it to .gitignore.

Follow-ups (group F4, before H): (1) Medium Mummie FC5 >= 3.0 in every browser sample; the CPU model must be calibrated to the browser numbers above. (2) Move the scene-build CPU check out of the default `vitest run` into its own command that runs alone, without raising the 1,500 ms ceiling, so the default suite is deterministic.

(Note 2026-11-18 19:27: the Gate D-F3 section above went missing from disk at 15:53 because Claude's file-copy tool wrote a stale earlier upload of this file; restored. Not a Kiro issue.)

## Gate D-F4 (2026-11-18 19:13-19:18 PT): PARTIAL, follow-ups F5

State: working tree after F4 (12.1-12.3; not committed; last commit e0a170e). F4 changes: `npm run test:perf` holds the scene-build CPU check (default suite 386 files / 2,822 tests green; test:perf alone 1,081 ms); calibrated CPU FC5 model (the unexplained 0.47 Mummie factor is gone); Medium actor contact-blob scale 0.78 instead of 1.3 (High and Low keep 1.3).

Cause found by Kiro (headless scan over 34 junctions): Mummie's own gold ground disc shows through her contact blob, and the frame check's ID render classes blob pixels as "other", so the part of the disc under the blob is counted in her ring instead of being excluded as her disc. Gold is the palest disc, so Mummie failed most. Kiro also found that `run({ actorsOut: true })` does not move the actors (placeActorsOut runs on the same tick), so all browser "actorsOut" readings are in-play positions.

Browser (Chrome, portrait monitor 1080x1729, DPR 1, RTX 2060):

| Tier | Samples | FC1 | FC2-FC4, F4 | FC5 below 3.0 | Result |
|---|---|---|---|---|---|
| Medium | 9 | 2.39-2.47 | pass | Mummie 2.98 (1 of 9; ringMean 0.179, ringP95 0.60), Franky 2.74 (1 of 9), Wolfy 2.97 (1 of 9) | FAIL (near-threshold dips) |
| High | 3 | 2.39-2.44 | pass | none (lowest Franky 3.48) | PASS |
| Low | 3 | 2.07-2.10 | pass | Franky 2.90 (1 of 3) | FAIL (near-threshold dip) |

Mummie at Medium improved from 2.61-2.80 (3 of 4 failing at gate F3) to 2.98-4.06 (1 of 9), with her ringMean down from 0.16-0.21 to 0.11-0.18. But her failing sample still has ringP95 0.60, and Low was not changed by F4 yet Franky dipped there: the dips follow placements, for any monster, at Medium and Low.

Decision for F5: the disc-under-blob classification contradicts the FC5 definition (own disc and pool excluded), so fix it in the frame check rather than tuning blobs per tier; fix actorsOut so samples are placed deterministically; then gate on a junction scan of every monster at every tier (headless harness, plus my GPU samples). The 3.0 threshold and the 12 px ring stay. Restoring the Medium blob scale to 1.3 is to be decided on how it looks once the measurement is right.

## Gate D-F5 (2026-11-18 20:45-20:50 PT): PASS at High and Medium, Low in-play dips open (follow-up F6)

State: working tree after F5 (13.1-13.5; not yet committed; F4 committed 19:21). F5: the frame check keeps each actor's own disc and pool out of its ring even under its contact blob (13.1); `run({ actorsOut: true })` really places the actors (13.2); `npm run scan:fc5` junction scan (13.3); Medium contact-blob scale back to 1.3 (13.4: 1.3 and 0.78 give the same minima once the measurement is right). Kiro's 13.5: budgets unchanged (High 79 / Medium 64 / Low 36 calls), bundle 283.8 KB gzip, tsc clean, default suite 389 files / 2,851 tests, `npm run test:perf` alone 1,126 ms. `npm run scan:fc5 -- --gpu` (40 junctions per monster per tier, 1080x1729): PASS, minimum FC5 High 6.19 (Wolfy), Medium 5.25 (Mummie), Low 5.52 (Wolfy).

Browser (GPU Chrome, portrait monitor 1080x1729, DPR 1; the window was asleep or covered at first, Forest made it visible at 20:44):

| Tier | actorsOut (placed) | In play | Result |
|---|---|---|---|
| High | 1 sample: lowest Wolfy 5.88 | 3 samples: lowest Drac 4.18 | PASS |
| Medium | 3 samples (identical, deterministic now): lowest Wolfy 5.45 | 6 samples: lowest Mummie 3.53, Drac 3.94 | PASS |
| Low | 1 sample: lowest Wolfy 5.43 | 15 samples: Franky below 3.0 in 3 (2.93; 2.37 with ringMean 0.194 / ringP95 0.55 / ringPx 1238; 2.58 with ringMean 0.174 / ringP95 0.55) | FAIL in play |

FC1 2.05-2.47, FC2/FC3/FC4/F4 pass at every tier. Samples marked 0.00? (monster in the den) are left out.

Reading: with the own-disc fix, placed samples and the junction scan pass with a wide margin at every tier. The remaining dips are in play only, at Low, for Franky, with a bright ring (ringMean 0.17-0.19 against about 0.05 in the scan). Woody was idle, so these samples include repeated catches and the game-over screen; the frame check does not report the game phase, so a catch or death effect next to the catcher, or another monster's disc inside Franky's ring (counted as ring by the FC5 definition), are the likely causes. To be diagnosed in F6 (Bug Fix): report the game phase and the other actors inside each ring in the frame check, reproduce the Low Franky dip, then fix the cause (not the threshold).

Also found: Reduce motion was saved as on (`woody.reduceMotion` = "true" in this Chrome; the OS does not ask for reduced motion), which turns the walk cycle and bob off completely, so characters slide. Set back to false at 20:51. Forest's direction (20:48): characters must really walk, not slide (see the spec-input doc, group G).

## Gate D-F6 (2026-11-19 02:28-02:33 PT): PASS

State: working tree after F6 14.1-14.4 (14.5 running; not yet committed; F5 = 3b0d35d). F6: the frame check reports the game phase, tick, ring sources and neighbouring actors per sample (14.1); the FC5 pass test counts only the `playing` phase, other phases are labelled and reported (14.2, Req 3.1); `npm run scan:fc5 -- --mode=in-play` with scripted `play` and `corners` scenarios (14.3); the FC5 ring drops any actor's disc or visible pool by position, as it already did for the actor's own (14.4). Threshold 3.0 and ring 12 px unchanged; no colour, rim, draw call or triangle change.

Cause (orchestrator reproduction 01:10, docs/planning/2026.11.17/franky-low-repro_2026.11.19.0110.md; Kiro's in-play scan agreed): Mummie standing next to Franky; her spotlight pool (596 px, 38% of the ring) and her disc under her contact blob were counted as Franky's street background. Kiro's in-play scan at Low: Franky minimum 2.96 before, 5.69 after the fix.

Browser (GPU Chrome, portrait monitor 1080x1729, DPR 1, Reduce motion off):

| Tier | Samples | Lowest FC5 in `playing` | Other checks | Result |
|---|---|---|---|---|
| Low (in play) | 22, 17 counted | Drac 4.00 (with Wolfy in ring), Wolfy 4.11 (Woody in ring), Mummie 4.29, Franky 6.21 (Mummie in ring), Woody 7.17 | FC1 2.08-2.11, FC2-FC4 and F4 pass | PASS |
| Medium | 5 (tick 540) | Wolfy 4.89 | FC1 2.45, all pass | PASS |
| High | 5 (tick 566) | Wolfy 4.78 | FC1 2.43-2.45, all pass | PASS |

The catch sample at tick 1051 (all monsters 2.74-3.37, FC1 1.59) and countdown samples are outside the FC5 scope and only reported. Franky at Low in play went from 2.37-2.93 (gate D-F5) to at least 6.21. The Medium and High samples sat on one tick (the sim was not advancing during sampling while Kiro's test suite ran), so they are spot checks.
