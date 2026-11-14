# Input: render-3d-readability (polish cycle 2b)

Date: 2026-11-14 04:05 PT. Author: Claude, from the cycle-2 Chrome rounds (commit `8b531a2`).

## What the rounds showed

- Three rounds were played: 3D with `?fps=1`, `?renderer=2d`, and 3D with Reduce motion. There were no console errors, game over worked, and the high score held.
- Frame time: p95 16.8 ms, 23 draw calls, 72k–92k triangles. The window was 868×1390 CSS px, so the run is vsync-bound at 60 Hz.
- **The 3D view is hard to read and plays worse than 2D.** The 2D round was clear. In 3D, Woody, the monsters and the treats can't be picked out, and a round lost 2 lives in 24 s because the monsters were not visible.
- Cause, measured from the code:
  - Gaslamp is about 1 km across, so a 9 m `STREET_WIDTH` draws at about 6 CSS px on screen.
  - Buildings are 8–30 m tall at a 50° tilt, so they hide up to `30 × tan 50° ≈ 36 m` of ground behind them, about 4× the street width.
  - A lit purple ellipse (the underside of the sky dome) fills the bottom quarter of a portrait window, and the maze uses only about 45% of the window height.

## Goal

Keep the diorama look, but make the playfield as readable as the 2D renderer: streets, treats, power-ups, Woody and monsters must be obvious at a glance.

## Changes (requirements, with numbers)

1. **Camera:** tilt 35° from vertical (tolerance 1°), replacing 50°. The intro still eases from top-down. Framing still shows the whole maze with a 16 CSS px margin below the HUD band. In portrait and landscape the maze's projected bounding box fills at least 85% of the limiting canvas dimension.
2. **Streets:**
   - Street_Width 22 m and Sidewalk_Width 3 m. The 2D renderer and the simulation are unchanged; this is drawing width only.
   - Asphalt luminance contrast ≥ 4.5:1 against building roofs and walls, with brighter edge glow.
   - Footprints still never overlap Street_Cells.
3. **Buildings:**
   - Height 3–9 m (deterministic from Building_Seed, as now). Each footprint is set back from the sidewalk so that `height × tan(tilt) ≤ setback + Sidewalk_Width`, which means no building hides any street ribbon pixel at the play tilt.
   - Add a property test that samples corridor points and asserts that the camera ray to each point is not blocked by any building box.
   - Roofs are darker than walls; lit windows stay.
4. **Characters:**
   - Woody and each monster are at least 28 CSS px tall at 1280×720, 1920×1080 and 1080×1729. This raises Property 14 from 16 px.
   - Each actor gets a flat glowing ground disc in its colour, 1.6× its footprint (Woody warm white or amber, Wolfy red; keep the existing monster colours) and drawn above buildings in render order (depthTest off for the disc) so an actor is never fully hidden.
   - Frightened monsters swap the disc to the frightened colour.
5. **Pickups:** treats at least 6 CSS px and power-ups at least 14 CSS px at 1280×720, both emissive. Power-ups pulse; the pulse is static when Reduce_Motion is on.
6. **Sky:** no sky-dome underside visible below the diorama in any aspect from 9:16 to 21:9; the area below the maze is the night ground colour.
7. **Budgets unchanged:** ≤ 40 draw calls, ≤ 120k triangles on Gaslamp, JS ≤ 250 KB gzip, no `Math.random`, deterministic from seed and tick, and Reduce_Motion respected.
8. **Tests:** update the existing render-3d tests to the new constants, and add the occlusion property and the actor and pickup pixel-size checks at the three window sizes. All of `npm test`, typecheck, build and check:bundle pass.

## Out of scope

Character model redesign (cycle 3), sound, monster-agents, and any change to the simulation, the controls or the 2D renderer.

## Answers to likely questions

- If the occlusion rule and the 3–9 m range conflict on narrow blocks: lower the height for that block (down to 3 m), then grow the setback. Never let a building cover a street.
- If 85% fill and the 16 px margin conflict on extreme aspects: keep the margin and report the achieved fill.
- Don't change the camera drift or the context-loss behaviour.
