# Spec C input: `visual-gothic-tracking`, 2026-11-14 21:00 PT

Starts after Spec B (`visual-city-shape`) is committed. Read it together with `docs/spec-inputs/visual-overhaul_input_2026.11.14.1245.md` (target look and reference-game rules) and `docs/spec-inputs/visual-city-shape_input_2026.11.14.1555.md`.

## Forest's direction (20:57)

> "building need not to have a flat top, could look like castle more halloween, i envisioned a more taller buildings, also suggest a spotlight following the ghost of there hollow light color and our doggo for easy user tracking"

## Scope

1. **Gothic, castle-like rooflines, no flat tops.** Keep the real OSM footprints and the Gaslamp palette, and add Halloween silhouettes:
   - crenellated parapets (battlements);
   - pointed gables and steep hip roofs;
   - corner turrets with conical caps on the larger footprints;
   - a few spires or bell towers on the tallest buildings;
   - arched lit windows.
   - The roof type is chosen deterministically from the seed, footprint size and height. Original designs only, with no recognisable real landmark or franchise castle.
2. **Taller buildings.** Raise the height range: OSM height or levels where present, seeded 12–36 m otherwise, MAX_HEIGHT 45 m for towers. Keep relative variation.
3. **See-through occluders instead of short buildings.** The `render-3d-readability` rule (no building hides a street) is kept by making buildings see-through, not by capping them low:
   - When a building lies between the camera and Woody, a monster, or the street around them, it fades to a dithered or translucent silhouette with its outline kept. This is the top-down MOBA approach.
   - Actors hidden by any geometry are also drawn as an outline in their signature colour.
   - The frame check: every actor and the corridor within 15 m of it is visible in every frame.
4. **Tracking spotlights.** Each actor gets a soft spotlight that follows it, in its signature colour:
   - Woody: warm white or tan.
   - Wolfy: red-amber.
   - Drac: violet.
   - Mummie: sand gold.
   - Franky: electric blue.
   - It is drawn as a ground light pool plus an optional faint light cone from above. Cheap: a decal or additive mesh, no real-time shadow lights.
   - In frightened mode, monsters' spotlights turn the frightened cyan; in the den form they dim.
   - Static under Reduce motion (no flicker).
   - Spotlights stay small: the bloom budget of ≤2% of frame pixels still holds, and the actor 3:1 greyscale rule still holds.
5. **D1, Drac readability** (carried from Spec A): a deeper violet bell, an outline that covers the bell, and a hood and cape readable from the 55° camera.
6. **P1, treat triangles** (carried from Spec A): the dog-bone treat is 288 triangles × about 475 treats, about 137k triangles or about 77% of the Low scene. Cut it to about 40–60 triangles per bone at play zoom. This frees the triangle budget that items 1 to 4 need, and it should help frame time on the Intel UHD 630. Measure frame time before and after in the browser.

## Constraints (unchanged)

- 80 draw calls and 250,000 triangles at every tier, 250 KB gzip JS. Never raise a cap; stop and report.
- Definition of done for every task: `npm test` and `npx tsc --noEmit` pass.
- Every visual rule is checked in a rendered browser frame (Claude's gate), not only in the CPU model.
- No change to the simulation, the planner, the MCP server, controls or the 2D fallback.
- The shell is Windows PowerShell. Do not start or stop the dev server on 5173.

## Forest's decisions (21:01)

- See-through occluders, in the League of Legends / Dota 2 style, are **approved**: tall buildings fade to a see-through outline when they hide Woody, a monster or the nearby street.
- Spotlight colours are **approved as listed**: Woody warm white or tan, Wolfy red-amber, Drac violet, Mummie sand gold, Franky electric blue, and frightened cyan.
