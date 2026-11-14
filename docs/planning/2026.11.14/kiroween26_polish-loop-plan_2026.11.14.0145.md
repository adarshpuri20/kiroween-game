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
