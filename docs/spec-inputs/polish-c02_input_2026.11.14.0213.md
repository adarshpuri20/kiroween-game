# Input note: polish cycle 2 — spooky Halloween atmosphere

**Prepared:** 2026-11-14 02:13 PT by Claude after the cycle 1 playtest (2 rounds, Chrome 1080×1729).
**Read with:** `.kiro/steering/look-and-feel.md` (the direction), `.kiro/steering/ip-rules.md`, game-loop requirements 14 and 15.

## Cycle 1 playtest result (commit 89bd8ef)
Works: panel hidden during play; 3-2-1 countdown visible; Woody visible at start; canvas fills the window; sprites readable; power-up turns Wolfy pale with a "Frightened Ns" bar; frightened catch scores; lives, game over panel ("Game over / Final score / High score / New high score!"), Play again by Enter, pause/resume by P and Esc; high score 2680 persists after reload; no console errors.
Bugs: none blocking. (A suspected "catch and life lost together" was not reproduced; code path and Property 12 confirm a frightened catch cannot cost a life.)
Later (not this cycle): Wolfy reads as a cat (cycle 3); Wolfy cannot catch from behind (balance after monster-agents); dead-end stop is per spec.

## This cycle: atmosphere and palette only (no gameplay changes)
1. **Night scene background** drawn once per resize into the static layer: deep indigo-to-purple vertical gradient, a soft full moon (top area, away from the HUD), a faint star field (deterministic positions, seeded). Must not reduce maze contrast.
2. **Vignette and drifting fog**: a dark radial vignette at the edges; 2–3 slow, semi-transparent fog bands drifting horizontally (animated in the renderer by elapsed time, not by sim state). Fog stays below 15 % opacity over corridors.
3. **Gaslamp glow at junctions**: a warm amber point glow at every junction with a gentle, slightly out-of-sync flicker (deterministic per junction id). Streets keep a dark core with a cool purple edge glow; the amber lamps give the "Gaslamp Quarter" feel.
4. **Halloween palette pass** (CSS variables + renderer constants in one place): background indigo, panel deep purple with a thin orange border, accent pumpkin orange, danger lime green, bone white text. HUD text gets a subtle text shadow for readability over fog. Check contrast ≥ 4.5:1.
5. **Title and panels**: the title "Woody's Maze Chase" in a bold display style with an orange-to-amber glow and a small bat or moon motif drawn in CSS/SVG (original, inline, no external assets); buttons styled as glowing pumpkins-orange pills with clear focus rings; the countdown digits large, orange, with a soft glow and a quick scale-in.
6. **Reduce motion**: a "Reduce motion" checkbox on the start panel (saved in localStorage) turns off fog drift and lamp flicker (static versions are drawn instead). Respect `prefers-reduced-motion` as the default.
7. **Performance**: atmosphere drawn efficiently (static layer cached; per-frame work limited to fog and flicker); still 60 fps.

## Tests
- Palette module: every colour pair used for text meets 4.5:1 (computed contrast test).
- Star field and flicker are deterministic for the same seed/junction id (property test).
- Reduce-motion: with the setting on, the renderer issues no time-varying fog/flicker draws (recording-context test); setting persists in localStorage; default follows `prefers-reduced-motion`.
- Existing tests stay green; browser-graph test stays green.

## Done when
`npm test`, `npm run typecheck`, `npm run build` pass; Claude replays 2 rounds and the game looks like a spooky Halloween night in the Gaslamp Quarter while the maze, Woody and Wolfy stay clearly readable.
