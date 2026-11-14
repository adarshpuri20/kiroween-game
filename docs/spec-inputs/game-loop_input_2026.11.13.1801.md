# Input note: `game-loop` spec

**Prepared:** 2026-11-13 18:01 PT by Claude for Kiro. Decisions accepted by Forest.
**Read with:** `.kiro/steering/*.md` and `.kiro/specs/maze-core/requirements.md` (the Maze this spec consumes; do not change maze-core).

## Goal
A small, polished, playable MVP on localhost: pick a neighbourhood, play a full round as Woody against one monster, see score and high score. Something tangible to iterate on.

## Decisions (fixed for this spec)
1. **Start screen:** title, a neighbourhood picker, and a Play button. In this spec the picker lists only the built-in **Gaslamp** stage (from the cached preset). The picker is built so later specs can add more stages (the `any-address` spec adds typed addresses).
2. **Stages:** each neighbourhood is a stage, identified by the Maze's `Neighbourhood_ID`. **High score is kept per neighbourhood** in browser localStorage, keyed by `Neighbourhood_ID`. Storage failures must not break the game (fall back to in-memory).
3. **Player:** Woody the puppy. Moves along Maze corridors at a constant speed, chosen in design so clearing the Gaslamp maze takes about 2–3 minutes; record the number and the calculation.
4. **Controls:** arrow keys and WASD. Input is buffered: a pressed direction is taken at the next junction where a corridor leaves roughly in that direction (choose the outgoing corridor whose initial heading is closest to the pressed direction, within 60°). Pressing the opposite direction reverses immediately mid-corridor. P / Esc pauses.
5. **Treats:** eaten when Woody passes them; +10 each. Level clears when all treats are eaten → a short "stage cleared" screen, then the same stage restarts with the score kept.
6. **Power-ups:** +50; for 8 s the monster is frightened (moves away from Woody, slower) and can be caught for +200, after which it returns to the den and resumes after 3 s.
7. **Lives:** 3. Caught by the monster → lose a life, Woody and the monster reset to start/den with a 2 s grace. 0 lives → game over screen with score, per-neighbourhood high score, and Play again / Change neighbourhood.
8. **One monster in this spec: Wolfy**, simple behaviour: every 1 s replan the shortest path along corridors toward Woody's current position and follow it; move smoothly between replans. Slightly slower than Woody (default 90 % speed). Wolfy's planner lives in `/planner` as a pure deterministic function (the `monster-agents` spec will put it behind MCP and add the other three).
9. **Rendering:** HTML5 canvas, maze fitted to the window with margin. Corridors drawn as dark streets on a deep purple night background with a soft glow; treats as small bones; power-ups as glowing pumpkins; Woody and Wolfy as simple original vector sprites (no images needed yet). HUD: score, high score for this stage, lives, stage name. **"© OpenStreetMap contributors" always visible** in a corner.
10. **Loop:** fixed-timestep simulation (e.g. 60 Hz) separate from rendering; simulation is pure and deterministic given inputs, so it can be tested without a browser.
11. **Polish for MVP:** smooth movement, a brief start countdown, simple sound effects are optional (off by default, no copyrighted audio), no console errors, 60 fps on a mid-range laptop.

## Must be tested
- Movement stays on corridors; junction turn choice; reversal mid-corridor.
- Treat and power-up collection and scoring; level clear.
- Life loss, reset, game over; frightened mode timing and catch scoring.
- Per-neighbourhood high score read/write, including storage unavailable.
- Wolfy's planner: deterministic; always returns a valid path along corridors; reaches Woody on a static target.
- Simulation determinism: same maze + same input sequence ⇒ same state.

## Done when
`npm run dev` serves the game on localhost; Forest can pick Gaslamp, play a full round to game over, and see the stage high score persist after reload. `npm test` passes.

## Out of scope
MCP server, the other three monsters, typed addresses, final art and sound, hosting.

## Measurement added 2026-11-13 20:35 PT (Claude)
`npm run stats` on the fetched Gaslamp preset, identical on Windows and on a clean Linux copy: 38 junctions, 60 corridors, total corridor length 6,049.6 m, 475 treats.
Woody_Speed per the game-loop design formula: round(1.25 × 6,049.6 / 150) = round(50.41) = **50 m/s**. Clear time = 1.25 × 6,049.6 / 50 = 151.2 s, inside the 120–180 s window. Treat-length cross-check: 475 × 12 = 5,700 m ≤ 6,049.6 m. Use 50 m/s and set `WOODY_SPEED_IS_PROVISIONAL = false` in game-loop task 13.
