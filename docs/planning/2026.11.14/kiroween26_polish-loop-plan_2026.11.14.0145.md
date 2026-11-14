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
