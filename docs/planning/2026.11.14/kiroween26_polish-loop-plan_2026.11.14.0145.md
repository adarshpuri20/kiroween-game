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
