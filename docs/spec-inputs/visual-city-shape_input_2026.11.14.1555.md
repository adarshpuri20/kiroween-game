# Spec B input: `visual-city-shape`, 2026-11-14 15:55 PT

Read this together with `docs/spec-inputs/visual-overhaul_input_2026.11.14.1245.md`. That file holds the "Target look", the "Reference games" rules (Wild Rift, League of Legends, Dota 2), "Spec B" items 5 to 7 and the "Shared constraints". This file adds Forest's 15:49 decisions and what Spec A taught us.

## Forest's decisions (15:49)

- Order: **Spec B (buildings and city shape) first, then the Drac readability fix (D1).**
- No credit floor. Credits are tracked and reported only.
- Forest's laptop has an NVIDIA GPU as well as the Intel UHD 630. Chrome currently runs on the Intel GPU. Spec B must still hold its budgets on the Intel GPU, because judges' machines may only have integrated graphics.

## Scope (from the 12:45 brief, unchanged)

1. **Real OSM buildings.**
   - One Overpass request per stage for `way["building"]` (plus `leisure=park`, `landuse=grass`, `leisure=plaza` in the same query) inside the preset bbox, with `height` and `building:levels`.
   - Extend the existing `npm run fetch:preset` path (`maze/scripts/fetch-preset.ts`, `maze/scripts/env.ts`, `OVERPASS_ENDPOINT`). Do not build a new fetcher.
   - Cache the result as `maze/presets/<id>.buildings.json`, with ODbL attribution like `gaslamp.json`. The game and the tests read only the cached file; nothing fetches at runtime.
   - **The network call is run once by Claude or Forest, not by Kiro's agent.** Kiro writes the script and the tests with a recorded fixture. Claude runs the real fetch after telling Forest.
2. **Buildings drawn from those footprints**, replacing the synthetic grid buildings in `game/render3d/buildings.ts` and `footprints.ts`:
   - Extruded with stylized facades: a Gaslamp palette of warm brick, cream stucco and dark wood trim, a window-grid texture with lit windows (the smallest buildings may skip lit windows), and a lighter roof cap and edge.
   - Walls clearly visible: wall luminance at least 2× the night-ground luminance, and walls facing the camera lit by the key light.
   - Heights follow OSM, scaled where needed so the `render-3d-readability` occlusion rule still holds (no building hides a street). Keep the relative variation.
   - Merged geometry: building draw calls do not grow with the building count.
   - Footprints that overlap a street corridor are clipped or dropped, deterministically.
3. **The map is not a square:**
   - A diorama slab following the neighbourhood's real outline: a concave hull of streets plus building footprints, with a 15 to 25 m margin.
   - Bevelled edge and a visible side about 4 m thick (soil and stone).
   - Parks, plazas and instanced rounded low-poly trees along wide streets, all deterministic from the seed.
   - Fog beyond the slab fading into the night sky. No square edge anywhere.
   - The camera frames the slab's real outline.
4. **Streets as streets** (reference rule 8):
   - Asphalt, kerbs, sidewalks, dashed lane markings, crosswalks at junctions, gaslamps.
   - **Remove the neon lane strips.** The maze edges come from the kerbs and the asphalt value contrast.
   - Bake the lamp light and AO into the vertex colours.

## Lessons from Spec A (must be in the requirements)

1. **Rendered-frame checks, not only layer masks.** Spec A's bloom tests passed while the browser frame was washed out. Keep the CPU checks, and write every visual requirement so Claude's browser gate can check it: wall-to-ground luminance, kerb visibility and the slab edge. Name each one in the requirement.
2. **Bloom stays small.** No large surface (asphalt, walls, kerbs, slab, park) joins the Bloom_Set. Lit windows may, at reduced intensity.
3. **Environment value band.** Spec A's band rule (asphalt at 0.01 to 0.035) pushed the ground, walls and roofs to lavender base colours. Spec B replaces it:
   - Environment colours come from the Gaslamp palette at low saturation.
   - Buildings sit in a mid value band, darker than the actors but at least 2× the ground.
   - Actors keep the full value range and the 3:1 greyscale ratio (reference rules 1 and 2).
   - Update the Spec A contrast and greyscale tests rather than working around them.
4. **Performance on the Intel UHD 630 (P1).**
   - After Spec A, frame times are 33 ms at Medium and Low, and 83 ms at High (medians). Before Spec A they were 16.9 ms p95.
   - It is not fill-bound and not JS-bound, so vertex and draw cost is the suspect.
   - Spec B must not add to it:
     - Keep the totals inside 80 draw calls and 250,000 triangles at **every** tier, including GTAO's second render of the scene.
     - Trees are instanced, and each building is a merged mesh with at most 12 triangles per wall segment.
     - Report the per-tier triangle split (buildings, streets, slab, trees, actors).
   - Add a task that measures where the triangles go. Do not optimise actors in this spec; that is D1/P1.
5. **Typecheck.** Every task is done only when `npm test` **and** `npx tsc --noEmit` pass. Spec A ended with 18 tsc errors.
6. **Bundle.** 229.7 KB gzip now, against a 250 KB budget. The building data is JSON loaded with the stage, not bundled JS. Measure with `npm run check:bundle`.
7. **Do not start or stop the dev server on 5173.** The shell is Windows PowerShell; chain commands with `;`.

## Out of scope

Actor models (D1 Drac comes next), the simulation, the planner, the MCP server, controls, the 2D fallback, sound, new screens and other engines.
