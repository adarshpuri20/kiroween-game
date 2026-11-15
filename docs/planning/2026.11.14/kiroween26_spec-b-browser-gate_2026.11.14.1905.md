# Spec B browser gate 1, 2026-11-14 19:05 PT (after task 14.1, scene wired)

Chrome, `http://localhost:5173/?quality=high`, window 1920x945, Gaslamp, round in progress. Console: no errors.

## Pass

- Real OSM footprints are drawn in warm brick, cream stucco and dark wood tones. No lavender or violet cast on the ground, walls or roofs.
- The slab follows the neighbourhood outline (concave) with a dark side. There is no square edge.
- No neon lane strips. The maze reads from the asphalt and the treats.
- Woody is readable: tan, outlined, on his disc.

## Misses (fix before the frame checks, tasks 16.x)

- **F1, stray strip into the sky.** A long grey strip leaves the east end of the middle east-west street (screen y ≈ 375 of 772, from the slab's right edge to the frame edge) and runs far past the slab, over the mist and sky. Likely cause: a street, kerb or sidewalk mesh (or a corridor extension) not clipped to the slab outline, or a corridor that leaves the bbox. Fix: no street, kerb, sidewalk or lane-marking geometry outside the slab top. Add a test that every street vertex lies inside the slab outline.
- **F2, den off the slab.** The monster den disc at the west end of the bottom east-west street hangs over the void: the slab ends at the den, leaving half of it unsupported. Fix: the slab hull must contain every Actor_Disc, den and pickup position plus the Slab_Margin. Add a test.
- **F3, stray green quad.** A dark green quad floats in the void below and left of the den, outside the slab. Likely cause: a Green_Area or tree outside the slab outline, or a slab triangulation artifact. Fix: clip parks, plazas and trees to the slab top. Add a test that no environment mesh lies outside the slab plus the side and bevel.
- **F4, streets read only as dark asphalt.** At play zoom the kerbs and sidewalks are faint, and no lane markings or crosswalks are visible. Requirement 9 must be visible in the browser frame: kerb at least 1.3x the asphalt (frame check), dashed lane markings and crosswalks at junctions legible at 1920x1080. Measure them in the frame checks; do not rely on the CPU model alone.

## Re-check, 2026-11-14 20:23 PT (after 15.4, tasks at 49/66)

- F1, strip into the sky: **fixed**. No geometry outside the slab on the east side.
- F3, stray green quad: **fixed**.
- F4, kerbs and crosswalks: **partly fixed**. Kerb lines are visible along every street, and crosswalks show as faint dashed squares around the junctions. Lane markings are not visible: the treats sit on the centreline. Accept, provided the kerb frame check (≥1.3×) passes in task 16.
- **F2, den off the slab: still a miss in the browser.** The den disc at the west end of the bottom east-west street still hangs half over the void, with its left half outside the slab. The 15.2 test passes, so either it checks positions that differ from the rendered den position (den disc centre or radius, or the frame or scene-space conversion), or the slab outline is built before the den position is known. Fix: build the hull from the same den, disc and pickup positions and radii the renderer uses, add a margin of at least 6 m beyond each disc radius, and test against the rendered scene objects.
- **New, L1: load blocks the page for about 20 s.** After a reload, Chrome could not inject a script for about 20 s; the main thread was busy. Task 14.4's scene build time target is 400 ms. Measure the dev-server load with the frame-check hook loaded, find the long task (slab distance field, clipping or the DEV hook), and keep it under the target.
- The console shows only exceptions from a Chrome ad-block extension; the game has none.

## Re-check 2, 2026-11-14 21:08 PT (after 15.6 and 15.7)

- **F2, den on the slab: fixed** after a fresh load. The slab now extends under the den with a rounded end, so no part of the den disc is over the void.
- **L1, load block: not reproduced** with the window in front and no test run competing. Measured in the page with a buffered `longtask` PerformanceObserver:
  - Start screen: DOMContentLoaded at 305 ms; no long task. The slowest resource is the `three` dep at 329 ms (Vite dev).
  - After Play: two long tasks of **696 ms** (starting 29 ms after the click) and **309 ms** (at 726 ms), about 1.0 s in total. That covers scene build plus shader compile. Nothing after that in the next 14 s.
  - The earlier 20 s block was most likely CPU contention: Kiro's full `npm test` run and Vite re-transforming modules after edits, at the same moment as the reload.
  - Accept L1 as measured. Optional later improvement: pre-compile shaders with `renderer.compileAsync` behind the 3-2-1 countdown, so the 696 ms task does not land on the first frames.

## Frame checks, 2026-11-14 21:50 PT (Spec B done, required tasks 61/66)

Chrome viewport 1920x945, Gaslamp, `window.__frameCheck.run()` (docs/frame-checks.md).

| Check | High | Low | Rule |
| --- | --- | --- | --- |
| FC1 wall/asphalt | **0.91 FAIL** (wall 0.087) | **1.84 FAIL** (wall 0.047) | ≥2.0 |
| FC2 kerb/asphalt | **1.02 FAIL** | 2.16 pass | ≥1.3 |
| FC3 outer ring | pass (0 bad px) | pass | sky/mist only |
| FC4 bloom share | 0.77% pass | 0.71% pass | ≤2% |
| FC5 actors 3:1 | Woody FAIL (ring P95 0.755 > actor 0.751); Wolfy pass 4.4; **Drac inconclusive (141 px < 200)** | Woody 5.8, Wolfy 5.9, Mummie 11.4, Franky 4.8 pass; Drac inconclusive | ≥3:1 |
| F4 street detail | **lane 0 px, crosswalk 0 px, FAIL** | same | ≥175 px each |

Causes:
1. **Bloom haze at High and Medium.** About 475 bright treats line every street, and the bloom from the treats and lamps lifts the asphalt mean to about 0.095 at High (about 0.025 at Low). That breaks FC1 and FC2 and lights the ring around Woody (FC5).
2. **Walls are almost invisible.** Only 316 wall pixels against 177,697 roof pixels: the buildings are capped low, so the 55° camera sees roofs.
3. **No lane-marking or crosswalk pixels in the ID frame.** Either they are hidden under the treats and lamp pools, or they are not classified.
4. **Drac's silhouette is too small** to measure.

Visual: big improvement. Monsters are now readable in their active colours: Wolfy on a red disc, Drac violet with a wider bell, Mummie sand bands, Franky blue (D2 closed by eye).

**Decision (Claude):** commit Spec B now (CPU tests 1,992 pass, tsc clean, bundle 255,987 of 256,000 bytes, Docker npm ci passed). Carry FC1, FC2, FC5 and F4 into Spec C as exit criteria, because Spec C changes exactly these things:
- taller buildings, which make walls visible;
- the treat rework (P1), which removes the treat bloom;
- the Drac fix (D1);
- spotlights, which change the actor rings.

Spec C is done only when FC1–FC5 and F4 pass at all three tiers.
