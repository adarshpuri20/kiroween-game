# Input note: playtest fixes (first real browser playtest)

**Prepared:** 2026-11-14 01:35 PT by Claude after playing 2 rounds in Chrome (`npm run dev`, window 1080 × 1729, DPR 1). Forest's goal: **ready to play in the morning — clean look, no buggy gameplay.**
**Read with:** `.kiro/steering/*.md`, game-loop requirements 1, 13, 14, 15, 16.

## What works (keep it)
Maze renders from the real Gaslamp streets with glow, bones and pumpkins; HUD (score, live high score, stage name, hearts) correct; Woody steers with arrow keys; Wolfy chases and catches; lives 3 → 0; game over reached at 940; high score 940 saved in localStorage and shown after reload; Play again resets score/lives; no console errors after the barrel fix.

## Bugs (fix all)
1. **Start panel never hides (blocks play).** After Play, the panel (title + neighbourhood picker) stays over the centre of the maze through countdown and play. Woody's start junction (nearest the map centre) and the 3-2-1 countdown are both under it, so the player cannot see Woody at round start.
   - Cause 1: `.field { display: flex }` overrides the `hidden` attribute on `#stage-picker-group` (computed display stays `flex`).
   - Cause 2: `.panel:not(:has(:not([hidden]))) { display: none }` never matches because the `<h1>` is never hidden.
   - Fix: add a global `[hidden] { display: none !important; }`, and hide the whole panel during countdown, playing and paused. The panel shows only on start, stage cleared and game over.
2. **Game over panel has no visible result.** "Game over" exists only in the screen-reader live region. Requirement 13.1/13.6/13.7: show a visible "Game over" heading, the final score, the stage high score, and "New high score!" when it was set. The neighbourhood picker must not show on game over (only the two buttons).
3. **Stage cleared screen**: check it has the same problem (visible message, score, stage name per Requirement 7.2) and fix it the same way.
4. **Countdown 3-2-1 must be visible** (Requirement 14.19), centred and large, not covered by anything.

## Look (clean, polished — fix)
5. **Canvas does not fit the window.** The canvas is a fixed 960 × 640 buffer pinned to the top; on a 1080 × 1729 window the bottom 60 % is empty. Requirement 14.2/14.3/14.4: size the canvas to the available window (keeping the maze aspect ratio), refit on resize, scale by devicePixelRatio, and centre the play area.
6. **Woody and Wolfy are too small** (about 8 px on screen) and hard to tell apart at a glance. Make each sprite at least about 2× the drawn street width and never under 16 px on screen; keep them clearly different in shape and colour (Requirement 14.10).
7. **Attribution placement**: keep "© OpenStreetMap contributors" in the bottom-right corner of the play area, readable, and not overlapping the maze.

## Tests that must catch these next time
- A DOM-level test (jsdom or happy-dom, whichever is lighter) of the HTML shell: after the Play action, the panel and the picker are not displayed; on game over the visible panel text includes "Game over", the final score and the high score; a global `[hidden]` rule wins over `display` rules.
- A renderer test that sprite size on screen is at least 16 px for the Gaslamp maze at 1080 × 1729 and at 1280 × 720.

## Out of scope
Gameplay rules and balance, the 1-tick timer notes, new art, sound, the other monsters.

## Done when
`npm test`, `npm run typecheck`, `npm run build` (no warnings) pass; Claude replays 2 rounds in Chrome and sees: no panel during play, visible countdown, visible Woody at start, a game-over panel with the result, a canvas filling the window.
