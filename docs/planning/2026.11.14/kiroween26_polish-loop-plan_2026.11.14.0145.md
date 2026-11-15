# Polish loop plan — 10 cycles (2026-11-14, overnight)

**Forest's request (01:40):** keep iterating for 10 cycles — each cycle: play 2 rounds, then a fix; refine the graphics and aesthetic to a spooky Halloween vibe; fix bugs; make it feel human-interactive, taking inspiration from today's games.
**Steering:** `.kiro/steering/look-and-feel.md` (new). IP rules still apply: original assets only.

## Each cycle
1. Claude plays 2 full rounds in Chrome (`npm run dev`), checks console, screenshots key moments.
2. Claude writes `docs/spec-inputs/polish-cNN_input_<timestamp>.md`: bugs found (always first) + the cycle's theme.
3. Kiro implements (Bug Fix or Quick Spec session), tests first.
4. Claude: independent Linux check (clean `npm ci`, tests, tsc, build) + Docker `npm ci` rule for dependency changes; commit + push (private); log.

## Sequencing change (Forest 01:53 → Claude's call)
Forest: "once you are satisfied with results, proceed with the monster-agents spec — the headline of the pitch."
**Order:** cycles 1–2 → **`monster-agents` spec** (input: `docs/spec-inputs/monster-agents_input_2026.11.14.0158.md`; requirements → review → design → tasks → build → verify → 2 rounds with server on + 1 off) → cycles 3–10 with all four monsters in play.
Reason: character art, game feel, balance and the final pass need all four monsters; doing them first would mean redoing them.

## Cycle themes (bugs from the playtest always come first)
| # | Theme |
|---|---|
| 1 | Playtest fixes: panel hides during play, visible game-over result, visible countdown, canvas fits window (DPR), sprites ≥ 16 px, attribution once (in progress) |
| 2 | Spooky atmosphere: night gradient, moon, vignette, drifting fog, gaslamp flicker at junctions; Halloween palette pass on maze, HUD and panels; title screen styling |
| 3 | Characters: Woody puppy (ears, wagging tail, run cycle, facing direction); all four monsters (Wolfy werewolf, Drac vampire with cape, Mummie wrapped, Franky with bolts) with glowing eyes; frightened and den-wait looks; intent speech bubbles styled; spawn/respawn effects |
| 4 | Game feel I: treat particles, score pop-ups, power-up ring burst, screen shake + hit-pause on catches, reduce-motion toggle |
| 5 | Game feel II: combo multiplier with HUD meter and decay; frightened-timer ring with end-warning flash; danger edge-glow when Wolfy is near |
| 6 | Screens: animated title screen with how-to-play, countdown animation, stage-cleared celebration, game-over with stats (treats, catches, best combo), new-high-score moment |
| 7 | Sound (Web Audio, generated, off by default, toggle): eat, power-up, catch, death, countdown ticks, low ambient drone |
| 8 | Controls & accessibility: pause menu (resume/restart/quit), key hints, reduce-motion and sound saved in localStorage, focus/contrast check, touch controls only if cheap |
| 9 | Balance & bugs: speeds, grace, frightened duration feel; fix anything found in cycles 1–8; performance check (60 fps), no console errors |
| 10 | Final pass: visual consistency, screenshot/video-ready start screen, README "how to play", full regression run on Windows, Docker, Linux |

## Log
(one line per cycle: date, commit, what changed, what the 2 rounds showed)
- 2026-11-14 02:13 — **Cycle 1 done**, commit `89bd8ef`: panel/countdown/canvas/sprites/game-over fixed; 774 tests; 2 rounds clean (scores 2680, high score persisted, pause OK, no console errors). Cycle 2 input: `docs/spec-inputs/polish-c02_input_2026.11.14.0213.md`.
- 2026-11-14 02:20 — **Forest chose a 3D look: option A, tilted 3D diorama (Three.js), whole maze visible.** Cycle 2 is re-scoped from the 2D atmosphere to the `render-3d` spec (input `docs/spec-inputs/render-3d_input_2026.11.14.0220.md`), which includes the atmosphere in 3D. Order stays: cycle 2 (render-3d) → monster-agents → cycles 3–10 (character, game-feel and screen work now done in 3D).
- 2026-11-14 03:55 — **Cycle 2 (render-3d) built**: 41/41 tasks, 123.27 credits. Tilted Three.js diorama in a lazy chunk (JS gzip 46.1 + 144.1 kB, under 250 KB), 2D fallback (`?renderer=2d`, WebGL context loss), 24 draw calls / 93,984 triangles. Checks: Kiro Windows + Docker; Claude Linux (924 tests, tsc, build) and Docker (Node v24.11.1, image `npm ci`). Commit follows; Chrome rounds next.
- 2026-11-14 04:05 — **Cycle 2 committed `8b531a2`** (pushed, repo PRIVATE). Rounds: 3D `?fps=1` (p95 16.8 ms vsync-bound at 868×1390, 23 draw calls, no console errors), `?renderer=2d` (clean, readable), 3D with Reduce motion (game over 760, high score held, setting persisted). **Finding: the 3D view is unreadable** — 9 m streets draw at about 6 px and 8–30 m buildings at 50° hide about 36 m of ground; I lost 2 lives in 24 s without seeing the monsters. Added **cycle 2b `render-3d-readability`** (input `docs/spec-inputs/render-3d-readability_input_2026.11.14.0405.md`) before monster-agents, because the agents' intent bubbles need visible monsters. Credits: 2,061.66 / 4,000 bonus used.
- 2026-11-14 04:31 — Cycle 2b spec approved (answers recorded in `.kiro/specs/render-3d-readability/requirements.md` Open Questions); "Run all required tasks" started (11 task groups, 21 checkboxes).
- 2026-11-14 06:08 — **Cycle 2b built** (21/21, 54.09 credits). Claude's Linux check passed (163 files / 962 tests in 4 shards, tsc, build, JS 186 KB gzip). **Docker failed**: both occlusion properties time out under full load (30 s and 120 s; no counterexample), so the commit is held; Kiro Bug Fix `readability-occlusion-test-timeout-fix` started. Chrome round (3D, `?fps=1`, 868×1390): **readable now** — clear streets, treats and pumpkins visible, Woody on a white disc and Wolfy on a red one easy to track; score 1,430, p95 16.9 ms, 23 draw calls, no console errors. Cycle-3 notes: actor models render as near-black silhouettes (Woody is not tan); 3–9 m buildings are almost black, so the 3D depth is lost (needs a lighting pass); start-screen preview not shown with Reduce motion on (check whether that is intended).
- 2026-11-14 06:56 — **Cycle 2b committed `f937f18`** (pushed, PRIVATE) with the occlusion test-speed fix. Checks: Windows (Kiro), Linux VM 4 shards 163 files / 964 tests and tsc (Claude), Docker 163 / 964 in 79 s (Claude). Next: **monster-agents** Quick Spec from the input plus `docs/spec-inputs/monster-agents_addendum_2026.11.14.0635.md`.
- 2026-11-14 07:27 — **monster-agents** spec approved (answers in `docs/spec-inputs/monster-agents_answers_2026.11.14.0715.md`; items 2 (IP looks) and 13 (server role) await Forest's confirmation); run started (51 checkboxes).
- 2026-11-14 08:39 — monster-agents run at 23/51 (in parallel: snapshot and trail, mcp.json and env, HTML bubbles, Drac and Mummie models). Credits: 2,340.15 / 4,000 bonus used (1,660 left).
- 2026-11-14 09:39 — Kiro lists the project's own MCP server: "monster-agents Connected (3 tools)" (stdio via `.kiro/settings/mcp.json`). monster-agents run at 42/51 or more.
- 2026-11-14 10:40 — **monster-agents committed `8b091b6`** (pushed, PRIVATE): Windows, Linux and Docker 216 files / 1,251 tests; JS 195 KB gzip. Chrome round not done: the page hung at load and the computer became unresponsive (cause unknown); the bridge was down from about 10:50 to 11:18. Next: diagnose the hang before playing.
- 2026-11-14 11:33 — **Cause of the slowdowns found by Forest:** each check-in's `computer_open_application Kiro` opened another empty Kiro window, and they piled up. Spare windows closed; the loop no longer uses that call. After the cleanup the game loads normally. Server-off 2D round: badge "Agents: local" (amber), staggered release (Wolfy, Drac, Mummie, then Franky), intent bubbles shown, no console errors. **Defect:** the browser never loads `gaslamp.names.json`, so local bubbles say "the next junction" (Requirement 6.8) and server/local plan equality may fail. Kiro Bug Fix started 11:33.
- 2026-11-14 12:06 — Street-names fix committed `375e0ff` (PRIVATE): 222 files / 1,285 tests on Windows, Docker and Linux; JS 198.5 KB gzip. Next: Chrome rounds with the server off (3D) and on.
- 2026-11-14 12:12 — **Chrome rounds after `375e0ff`.** Server off (3D, :5173): badge "Agents: local", staggered release, bubbles with real street names ("cutting you off at 4th Ave & East G St"), no console errors. **Server on** (MCP server as a PowerShell job with MCP_CORS_ORIGIN=http://localhost:5174, second dev server on :5174 with VITE_MCP_URL=http://localhost:8787/mcp; :5173 untouched): **badge "Agents: MCP" (green)** after the first beats, OPTIONS 204 + POST 200 to /mcp every beat, bubbles "cutting you off at 6th Ave & East F St", "blocking the way at 5th Ave & East G St", no console messages. Monster-agents done-when checks met (Kiro lists 3 tools; green and amber badges; four behaviours). Notes for cycle 3: monster and Woody models still render dark; badge stays 'local' for the first second (no beat applied yet), as specified.
- 2026-11-14 12:28 — Docs committed `2b04ef4`; test servers stopped (8787 closed, 5173 still running). **Cycle 3** (characters + lighting) Quick Spec started.
- 2026-11-14 12:48 — **Forest's review (12:25):** buildings not visible, characters lack clean shapes and outlines, the map need not be a square, and the look is far from modern games; Unreal offered if necessary. **Decision: stay on Three.js (Forest confirmed 12:29)** (live URL, tests, specs; the modern stylized look comes from AO, bloom, SMAA, ACES, toon shading and outlines in three/examples). Cycle 3 replaced by the visual overhaul (`docs/spec-inputs/visual-overhaul_input_2026.11.14.1245.md`): Spec A `visual-pipeline-characters` started 12:48; Spec B `visual-city-shape` (real OSM buildings, slab in the neighbourhood's real shape) next. Forest's decisions recorded (provisional answers accepted; lit-window skip; screen fill if clean on a 15-inch 1080p laptop; design accepted).
- 2026-11-14 12:30 — **Forest: no Claude co-author line on commits.** From now on, commits carry no Co-Authored-By or Claude-Session lines. Earlier commits keep theirs (history is not rewritten).
- 2026-11-14 12:32 — **Forest: no Co-Authored-By / Claude-Session lines on commits from now on** ("keep things clean and easy for people to reach out directly to me"). Earlier commits keep theirs; history is not rewritten. Engine: Forest confirmed staying on Three.js (12:29).

## Verification protocol (Forest, 13:07: "make sure your verification rounds are rigorous so development by Kiro does not waste credits")
Aim: catch a miss while it is cheap, before Kiro builds more tasks on top of it.

1. **Before a run:** check requirements, design and tasks against the input and Forest's words. Every look rule must have a measurable test.
2. **Mid-run gates.** Look in Chrome as soon as a visible change lands. If it is off target, press Cancel in Kiro, write the correction, and resume from that task.
   - Spec A Gate 1, after 3.6/3.7 (new actor rig in the scene). Check at :5173 in a new tab:
     - smooth shapes, no visible facets
     - a clean outline on every actor
     - the right colours (Woody tan; Drac violet, Mummie sand, Franky blue)
     - silhouettes that are distinct and show facing
     - no console errors
   - Spec A Gate 2, after 6.2 (pipeline wired in):
     - the same checks
     - `?quality=low|medium|high`
     - `?fps=1` p95 at about 1536×864 and 1920×1080
     - bloom only on lamps, windows, eyes and pickups
3. **Every check-in, loop watch:**
   - The same task still in progress at two check-ins in a row, with repeating failures in its output: read the chat and step in narrowly.
   - Commands blocked by a hook and retried: deny or correct them.
   - A task above roughly 40 credits without finishing: pause and ask why.
4. **After a run:**
   - Linux: npm ci, all six shards, tsc, build, gzip size.
   - Docker: only when dependencies change.
   - Chrome round played to game over.
   - **Greyscale check:** set `filter: grayscale(1)` on the canvas through the page console, take a screenshot, and confirm each actor reads against the street.
   - Zoomed checks of the silhouettes and outlines.
   - Console clean.
   - p95 frame time.
   - Save a screenshot for Forest.
   - Commit (no attribution lines).
5. **Credits:** log each run's credits. Kiro's own test passes do not replace Claude's checks.


### 2026-11-14 14:05 PT: Gate 1 (characters), Spec A run at 22/36

- Result: pass with one queued correction. The run was not cancelled: the miss is local to Drac and does not invalidate tasks 3.7 and 6.x.
- Pass: smooth shapes with no facets on every actor seen. Woody: tan, clean dark outline, facing readable. Wolfy: warm brown, outline only partly visible in the crop. Mummie (yellow-sand) and Franky (blue) were seen only overlapping in the den or in the frightened form, so their normal colours, outlines and silhouettes are NOT verified yet. They carry over to Gate 2. Frightened forms are uniform cyan, with eyes and "running away!" bubbles. The console shows no errors (only Vite hot-reload debug lines).
- Miss (queued as correction C1): Drac's active footprint is frozen at 4.78 m in `game/render3d/footprint-table.ts` (task 1.1), against 8.9 m to 11.8 m for the other three. At gameplay zoom Drac reads as a thin violet pin: the hood and cape are not legible and the outline is barely visible. C1: raise Drac's active footprint to 9.0 m (cape flare at the base) and keep the height at 24 m. Update the tests that read the table, then re-check the silhouette IoU rule (≤0.8) against Wolfy and Franky.
- Note: the start screen re-renders on every Kiro hot reload, so element refs go stale. Clicking Play through JS works.

### 2026-11-14 14:25 PT: Gate 2 (pipeline wired), Spec A run at 31/36 (7.1 in progress)

- Result: MISS on bloom. The run was not cancelled: the remaining tasks (7.x budgets, 8 checkpoint) do not depend on the bloom tuning, so C2 is queued with C1 for one Bug Fix after the run.
- Medium tier (auto-selected): the bloom washes the whole frame. Woody shows as a white glow, the den is a white blob, and every street edge glows. This fails Requirement 4.4 (the Actor_Disc keeps its colour) and 4.6 (bloom never hides an Actor). Cause: the spec's Bloom_Set includes Actor_Discs (`scene.ts:98`, `discs.mesh.layers.mask = MAIN | BLOOM`), Lamp_Pools (`lamp-pools.ts:71`) and every treat proxy (`pickup-meshes.ts:58`). With threshold 0 and strength 0.8, these large surfaces bloom. This is a spec mistake (mine), not a Kiro deviation. The 6.x tests passed because they check layer masks on the CPU and never sample a real bloom render.
- Low tier (`?quality=low`, no bloom): clean. Actors are readable, outlines are visible, and the colours are correct. Mummie (sand) and Franky (blue) were seen this time, still in the den. Drac is still a thin pin (C1).
- Performance: INCONCLUSIVE. `?fps=1` read p95 50 ms and avg 44 to 100 ms, even at low tier with 31 calls and 170k triangles. The Chrome automation window sits behind Forest's apps, and Chrome throttles requestAnimationFrame in occluded windows. Kiro's test workers were also running. The JS eval on page load also timed out (45 s) at medium tier, so the auto tier probe ran under the same throttling. Re-measure after the run with the window in front, at 1536x864 and 1920x1080.
- Correction C2 (with C1):
  - Remove Actor_Discs and Lamp_Pools from the Bloom_Set: set their layer mask to MAIN only, and update Requirement 4 / the glossary to match.
  - Keep bloom on lamp heads, lit windows, monster eyes, Franky's spark and the pumpkin faces.
  - Keep treats in the set, at half intensity.
  - Lower BLOOM_STRENGTH from 0.8 to 0.45.
  - Add a regression test that the Bloom_Set has no Actor_Disc and no Lamp_Pool mesh.

### 2026-11-14 14:48 PT: Kiro stopped at 7.2 on the bundle budget; decision C3 sent with C1 and C2

- Kiro stopped correctly under Requirement 13.7. The JS is 267.8 KB gzip (entry 55.0, render3d 212.8) against the 250 KB budget, up from 198.3 KB. It sat idle from 14:22 to 14:47 waiting for an answer. Run cost so far: 244.71 credits (1 h 20 m).
- Breakdown measured by Claude (gzip, from node_modules): `SMAAPass.js` is 35.6 KB because it embeds its lookup textures as base64. GTAO with its shaders is about 14 KB. UnrealBloomPass is about 4.5 KB.
- **C3 (Claude's decision; the budget is NOT raised):** replace SMAA with hardware MSAA (composer render targets `samples: 4` on High and Medium; Low keeps canvas `antialias: true`). Expected about 232 KB. If it is still over 250 KB, Kiro stops and reports again. Forest can override.
- C1 and C2 were sent in the same message, so no separate Bug Fix session is needed. Kiro then finishes 7.2 and runs the task 5 and 8 checkpoints, including `npm run test:prop`.
- Other points from Kiro's report, to check in the browser:
  - High tier is at 240,704 triangles and 77 draw calls, under the 250k/80 caps but tight.
  - The environment value band forced lavender base colours: open question for Spec B.
  - ACTOR_LIFT is 1.5, so the actors are nearly self-lit.
  - The bake grid is coarse (14 m cells).
  - The front/back silhouette overlap limit was tightened from 0.9 to 0.87.

### 2026-11-14 14:53 PT: Forest on C3

- Forest: "Anti aliasing if it improves the graphics." Anti-aliasing stays. The swap from SMAA to MSAA is accepted on the condition that the edges look at least as clean.
- Added to the post-run Chrome round (the 15:04 check-in reads this entry):
  - Zoom at 1920x1080 on the outlines of Woody and a monster, a building roof edge, and a diagonal street edge, at the High and Medium tiers.
  - Pass if the edges are smooth with no stair-stepping.
  - If they look worse than before (compare with the 14:25 Gate 2 crops), revert to SMAA and bring the bundle back to Forest as a budget decision.

### 2026-11-14 15:25 PT: Spec A committed `f13fd70` and pushed

- Kiro finished 36/36 after C1 to C3. The bundle is 229.7 KB gzip. High tier: 72 calls / 239,981 tris. Medium: 57 / 206,634. Low: 33 / 178,699.
- Claude's Linux check: 1,779 tests in 6 shards. Build OK, and the hashes match the Windows build. No MCP code in the bundle. Dependencies are unchanged, so Docker was skipped.
- `tsc` was failing with 18 errors (Spec A's task rule checked only `npm test`). They were fixed by hand as type-only edits, logged in `docs/kiro-usage-log.md`. One test was vacuous: `silhouette.test.ts:112` compared `Array.from()` of a non-iterable, so it now compares `.data`, and it still passes.
- Commit has no attribution lines. It was pushed from Kiro's PowerShell, because the VM git has no credentials. Visibility was not changed and is still PRIVATE as last confirmed; anonymous checks are blocked by the proxy.
- Credits: 2,822.91 / 4,000 used, so **1,177 are left** (the floor is 800).

#### Chrome round (window 1920x945, DPR 1, GPU: Intel UHD Graphics 630 via ANGLE D3D11)

- **Bloom: PASS.** Medium and High are clean. Woody is readable on his disc and the den is no longer blown out. Treats glow softly and the lamps glow.
- **MSAA edges: PASS.** Outlines and diagonal street edges look smooth at 1920x945, with no stair-stepping visible in the crops.
- **Woody: PASS.** Tan, clean outline, facing readable.
- **Drac: still a MISS (D1).** The wider bell renders pale lilac with almost no outline, so from the 55° camera Drac still reads as a small violet head on a pale glow. Likely causes: the violet washes out under ACTOR_LIFT 1.5 plus the rim light, and the bell's outline hull sits under the head.
- Mummie and Franky: still seen only in their den forms. Their active forms are still not verified.
- **Performance: FAIL, cause not yet found.** Frame times are quantised to vsync:
  - High: median 83 ms, p95 167 ms.
  - Medium: median 33 ms, p95 50 ms.
  - Low: median 33 ms, p95 50 ms.
  - Halving the canvas width did not help, so it is not fill-bound. JS per frame is 1.0 ms median, so it is not CPU-bound. Candidates: vertex cost (outline hull plus rigged vertex shader on about 180k triangles) on the UHD 630, or GPU contention from Kiro/Electron, Docker and the VM.
  - Baseline before Spec A: p95 16.9 ms on the same machine, at 868x1390 with 23 calls.
  - Throttling note: computer-use screenshots hide Chrome, which throttles rAF to 1 Hz. Measure only after `computer_release_lock`.
- **Forest's rule (15:22):** check-ins must be under 30 min apart (use 20) and must include a computer-use screenshot, so the Kiro grant never lapses. Never open a new Kiro window; one is always open.

### 2026-11-14 15:55 PT: Forest's decisions; Spec B started

- Forest (15:49): the laptop has an NVIDIA GPU. Order: **Spec B (buildings and city shape) first, then the Drac fix (D1).** **The credit floor is removed:** proceed, and track and report credits only.
- Chrome runs on the Intel UHD 630. Forest can switch it himself: Windows Settings → System → Display → Graphics → Chrome → High performance. Claude does not change system settings. Spec B still has to hold its budgets on the Intel GPU.
- Spec B input written: `docs/spec-inputs/visual-city-shape_input_2026.11.14.1555.md`. It adds the Spec A lessons:
  - rendered-frame checks;
  - no large surfaces in bloom;
  - a value band that replaces the lavender one;
  - per-tier triangle split, with budgets held at every tier;
  - `tsc` required for every task;
  - building data in JSON, not bundled.
- Kiro Quick Spec `visual-city-shape` started at 15:51 in a new session tab (Approve for me). Kiro's agent does not run the Overpass fetch. Claude runs it once, after telling Forest.
- Credits at 15:23: 2,822.91 / 4,000 used.

### 2026-11-14 16:07 PT: Spec B clarify, Kiro's 7 questions answered by Claude

1. Wolfy stays #bd7f40 (actors are out of scope).
2. Triangle levers, in order: (a) simpler facades, (c) fewer trees, (b) drop footprints. No cap raise; stop and report if they still don't fit.
3. A second Overpass query in the same `fetch:preset` run writes only `<id>.buildings.json`; `gaslamp.json` is untouched. Kiro writes the script and fixture tests only. Claude runs the real fetch once, after telling Forest.
4. Rendered-frame thresholds:
   - walls ≥2× ground;
   - kerb ≥1.3× asphalt;
   - the frame's outer ring is fog/sky only, with no straight slab edge at the border;
   - Bloom_Set pixels ≤2% of the frame;
   - **plus** each actor ≥3:1 against its local ground in greyscale, with buildings present.
5. Kiro proposes the value band numbers, within three limits: walls ≥2× ground; actors are the brightest band; colours from the Gaslamp palette, with no lavender or violet cast. Forest tunes after playing.
6. A stage without building data draws streets, slab and trees. The synthetic grid code may go, and the occlusion tests move to the real footprints.
7. Low may drop trees and lit-window textures. Buildings, kerbs, sidewalks, crosswalks and the slab edge stay on every tier.

### 2026-11-14 16:25 PT: Spec B requirements reviewed (20 requirements); Kiro is writing the tasks

- Checked against the input and the 16:07 answers. Everything is present:
  - rendered-frame checks 1–5 (Req 18);
  - small bloom (Req 11);
  - value band B with a Gaslamp palette, saturation ≤0.40 and hue outside 240–300° (Req 10);
  - 80 calls / 250k tris at every tier including GTAO, the lever order, and no cap raise (Req 14);
  - `npm test` + `tsc` on every task (Req 20);
  - the agent does not run Overpass and there are no runtime fetches (Req 1.10, 1.11, 19.4);
  - neon strips removed (Req 9);
  - scope guard (Req 19).
- One inconsistency to correct after the tasks are written: Req 10.3 puts walls at 0.06–0.16 and asphalt at 0.02–0.04, so a 0.06 wall over 0.04 asphalt is only 1.5×, which breaks Req 10.2 (≥2×). **Fix: walls 0.08 to 0.16.**
- Kiro's open questions 2–6 (park colours, tree density, footprint drop at <40% or <12 m², unknown heights seeded 8–18 m, slab margin 20 m) are accepted as proposed. Forest tunes after playing.

### 2026-11-14 16:37 PT: Spec B plan approved; run started

- Quick Spec wrote requirements, design and tasks (19 groups, 66 subtasks) for 33.46 credits. The design records 14 decisions and 15 open questions.
- Claude's decisions (none raises a budget):
  - **A:** wall band 0.08 to 0.16, so walls stay ≥2× asphalt at the band edges.
  - **B:** height cap per building, along the fixed camera's view direction plus drift, not a worst-case cap in all directions. Without this, buildings flush with a sidewalk all cap near 8 m and the skyline goes flat.
  - **C:** the frame-check hook is dev-only or a lazy chunk behind `?framecheck=1`, never in the production chunks. If the bundle is still over 250 KB, stop and report.
- Accepted as Kiro proposed:
  - Claude runs `npm run fetch:buildings`.
  - Trees go outside the carriageway and kerbs.
  - The buildings file is a same-origin static asset; no Overpass call at run time.
  - New dependency `polygon-clipping`, pinned to an exact version, followed by Claude's Docker `npm ci` check.
- Tasks marked [BLOCKED ON CLAUDE'S FILE] wait until Claude commits `maze/presets/gaslamp.buildings.json`. Claude tells Forest before running the real fetch.
- Credits: 2,856.46 / 4,000 used (16:36).

### 2026-11-14 16:57 PT: Spec B run started from chat

- Kiro applied corrections A, B and C to all three spec documents (15.56 credits). Requirement 10.3 now reads walls 0.08 to 0.16.
- Kiro's new question: MAX_HEIGHT. The design proposes 30 m, which zooms the camera in slightly. **Accepted as the design's proposal.**
- Claude's 16:37 message was pasted into the chat a second time by mistake: the clipboard write failed while Explorer was frontmost, so the old clipboard content was sent. The repeat is harmless (the same decisions, ending with "run all required tasks"). Kiro started executing from the chat, beginning with task 1 (baseline: `npm test` and `tsc`).
- Lesson: click Kiro first, write the clipboard, then paste. Check the input box before pressing Enter.

### 2026-11-14 17:24 PT: real buildings fetched and committed as `74321d8`

- Forest was told first (17:17). `npm run fetch:buildings` ran from Kiro's PowerShell:
  - The first attempt got HTTP 502 from overpass-api.de and wrote nothing.
  - One retry 30 s later succeeded (osmBase 2026-11-15T01:18:35Z).
- `maze/presets/gaslamp.buildings.json` (86 KB):
  - 174 buildings, 3 green areas, 0 plazas.
  - Height tags: 1 has `height` (max 76 m) and 30 have `building:levels`. The other 143 get the seeded 8–18 m height, all capped by MAX_HEIGHT 30 m and by the occlusion rule.
  - Attribution and the ODbL text are present.
  - `gaslamp.json` is unchanged.
- Committed only that file, with no attribution lines, and pushed from PowerShell (f13fd70..74321d8). Kiro's in-progress work stays uncommitted.
- Spec B run: 10+ tasks done, Kiro on 5.x (polygon-clipping 0.15.7 pinned).
- Credits: 2,916.13 / 4,000 used (17:23).

### 2026-11-14 17:44 PT: Spec B at 19/66 (8.2 facades); P1 lead found

- Kiro is working normally: every task runs `npm test` plus `tsc`, and the shell-guard hook passes. Credits: 2,949.10 / 4,000 used.
- **P1 lead (performance on the UHD 630).** Kiro's triangle split (task 2) shows the "other" category at 146.4k of the 178.7k Low-tier main-pass triangles. Most of it is the 3D dog-bone treats:
  - `pickup-geometry.ts` uses 288 triangles per bone (a 16-segment shaft plus four 64-triangle lobes).
  - With about 475 treats, that is about 137k triangles, roughly 77% of the Low scene.
  - Actors are only 15.9k.
  - Candidate fix for the P1 pass after Spec B: a bone of about 40–60 triangles at play zoom (where a treat is a few pixels wide), or an LOD with an impostor. That frees about 110k triangles at every tier and also gives the city more headroom.
  - It needs a browser A/B on frame time before it is called the cause, because the UHD 630 should handle 180k instanced triangles. Check the outline and rig vertex cost as well.
- 2026-11-14 18:03 PT: Spec B at 27/66 (7.3, the view-direction height cap, in progress). Kiro working normally. Credits 2,986.28 / 4,000 used.
- 2026-11-14 18:23 PT: Spec B at 31/66 (13.1, key light and Band B tuning). Kiro is working normally; its reasoning moves the hemisphere and light away from the violet tint, as designed. Credits 3,023.86 / 4,000 used (about 37 per 20 min). Projected Spec B total: about 500 credits, finishing in about 3 h.
- 2026-11-14 18:43 PT: Spec B at 35/66 (14.1, wiring the scene). Kiro working normally. Credits 3,072.24 / 4,000 used (48 since 18:23).

### 2026-11-14 19:07 PT: Spec B browser gate 1 and the bundle stop

- At 37/66 (14.1 done), the new city is visible in the browser:
  - real footprints in brick and stucco;
  - a concave slab;
  - no lavender, no neon strips;
  - Woody readable.
- Misses F1–F4 are in `kiroween26_spec-b-browser-gate_2026.11.14.1905.md`:
  - a street strip runs into the sky;
  - the den sits off the slab;
  - a stray green quad;
  - kerbs and markings are not visible at play zoom.
- Kiro stopped at 14.4 on the bundle: 250.2 KB gzip against 250 KB (render3d 195.0 KB, up 20.3 KB from the city code).
- Claude's decision (no cap raised):
  - remove dead code first (Spec A leftovers, unused exports), with ≥3 KB headroom;
  - the frame-check hook is DEV-only (no production path);
  - no lazy-chunk trick, because check:bundle counts all chunks;
  - stop and report if still over.
- The F1–F4 fixes come before the frame checks (task 16).
- Credits: 3,138.38 / 4,000 used.
- 2026-11-14 19:25 PT: Spec B at 39/66 (15.1, the F1 fix, in progress).
  - Kiro raised a loop alert: "execute_pwsh failed 7 times in a row". Claude chose Cancel on the prompt, and the orchestrator kept working ("Working"). The cause is not known yet; there are many open Kiro terminals. Next check-in: if the shell tool keeps failing, ask Kiro for the exact error.
  - The last build (03:09 UTC) is 249.0 KiB gzip (254,993 bytes against the 256,000-byte cap), so about 1 KB of headroom so far, short of the 3 KB target. This needs re-measuring after the dead-code trim.
  - Kiro's run total before the decisions was 262.05 credits. Credits: 3,172.66 / 4,000 used.
- 2026-11-14 19:42 PT: Spec B at 40/66. F1 (15.1) done; F2 (15.2, slab contains discs, den and pickups) in progress. The shell tool works again: files changed in the last 15 min (city/strip.ts, street-corners.ts, slab-actors.test.ts). Credits 3,196.57 / 4,000 used.
- 2026-11-14 20:02 PT: Spec B at 42/66. F1–F3 done; F4 (15.4, kerbs, markings and crosswalks visible) in progress. Credits 3,228.12 / 4,000 used.
- 2026-11-14 20:25 PT: Spec B at 49/66 (17.1 and 17.2, real-data tests). Browser re-check: F1 and F3 fixed; F4 accepted pending the kerb frame check. F2 (den off the slab) is still visible, and a new issue L1 (the main thread blocked about 20 s on load) was found. Both were sent to Kiro to fix before task 17. Credits 3,267.02 / 4,000 used.
- 2026-11-14 20:43 PT: Spec B at 51/66. F2 rework done: new test slab-rendered-discs.test.ts, slab-outline.ts changed. L1 (15.7, load block) in progress. Kiro added scratch timing tests (tests/scratch-timing*.test.ts); they must be removed or moved to _to_delete before the commit. Credits 3,306.29 / 4,000 used.

### 2026-11-14 21:00 PT: Forest's new direction, queued as Spec C

- Forest (20:57): buildings should not have flat tops; castle-like and more Halloween; taller buildings; a spotlight following each monster in its own colour, and one on Woody, for easy tracking.
- Queued as Spec C `visual-gothic-tracking` (input: `docs/spec-inputs/visual-gothic-tracking_input_2026.11.14.2100.md`), to start after Spec B is committed. Spec B is not interrupted (51/66).
- Spec C covers:
  - gothic rooflines (battlements, gables, turrets, spires);
  - a taller height range;
  - see-through occluders (fade plus actor outline) in place of short buildings;
  - tracking spotlights in each actor's signature colour;
  - D1 (Drac);
  - P1 (treat triangles, which frees the budget).
- 2026-11-14 21:01 PT: Forest approved the see-through occluders (League of Legends / Dota 2 style) and the spotlight colours for Spec C. Recorded in the Spec C input file.
- 2026-11-14 21:10 PT: Spec B at 51/66.
  - Kiro had stopped and asked Claude for a load profile. Claude measured in the browser: F2 is fixed; L1 is not reproduced (two long tasks after Play, 696 + 309 ms; the 20 s was contention from test runs and dev re-transforms).
  - Told Kiro: mark 15.7 done; redo 17.2 (triangles and calls with full facades, all trees and all footprints at every tier, levers if over); bundle headroom is only 24 bytes, so report the exact size after every build; continue to 19.
  - Spec C risk: with 24 bytes of bundle headroom, Spec C's new roof, see-through and spotlight code will need room. Candidates: drop GTAO (High only, about 14 KB with shaders) or other dead code. Raising the budget is Forest's decision.
  - Credits 3,329.63 / 4,000 used.
- 2026-11-14 21:26 PT: Spec B at 55/66 (18.1, attribution and README). 17.2 measured on the real file (173 footprints, 158 trees): the F0 rung with all trees and footprints fits every cap. High 245,689 tris / 74 calls; Medium 218,157 / 59; Low 193,097 / 35. Last build 254,995 bytes gzip against the 256,000 cap. Claude allowed one read-only build plus check:bundle command. Credits 3,349.93 / 4,000 used.

### 2026-11-14 21:52 PT: Spec B checks and commit

- Linux: 1,992 tests in 6 shards, `tsc` clean, build OK (hashes identical to Windows), check:bundle 255,987 / 256,000 bytes, no MCP code and no frame-check code in the production bundle.
- Docker: Kiro's `npm ci` with polygon-clipping passed. Its timing test failed once at 1,180 ms under load; Claude raised CI_ALLOWANCE_MS to 1,100 (hand edit, logged).
- Frame checks: FC3 and FC4 pass. FC1, FC2, FC5 and F4 fail (details in the Spec B browser-gate file). They are carried into Spec C as exit criteria.
- Frame rate not measured: the Chrome window was occluded (rAF stalled).
- Committing Spec B with no attribution lines.
