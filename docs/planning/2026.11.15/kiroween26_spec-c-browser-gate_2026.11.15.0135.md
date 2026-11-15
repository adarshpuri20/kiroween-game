# Spec C browser gate 1 (castle roofs done, task 5), 2026-11-15 01:35 PT

Chrome `/?quality=high`, 1920x945, Gaslamp. GPU: still Intel UHD 630 (Chrome not yet restarted on NVIDIA). The window was occluded (1 Hz), so no played round was possible this time. High: 79 calls, 201,764 triangles.

## What reads well
- Walls are now clearly visible on most blocks, with many lit windows. The skyline varies more than in Spec B.
- No lavender. Warm brick, stucco and stone.

## Misses against Forest's direction ("castle-like, more Halloween, taller")
- **C1, the roofs do not read as castles.** At play zoom most roofs are shallow hip or flat-looking slabs. A few tiny spikes are visible, but no clear battlements, turrets or spires. Make the silhouette read from the 55° camera:
  - pitched roofs at least 50° steep;
  - crenellations with merlons at least 1.2 m tall and 1.5 m wide on flat or parapet roofs;
  - corner turrets on every footprint over about 300 m², with tall conical caps (cap height at least 1.5× turret radius times 2);
  - spires or bell towers on the tallest buildings, at least 8 m above the roofline;
  - a slightly lighter roof-edge trim so silhouettes separate from the walls.
  - Use the roof triangle allowance for silhouette (the big shapes) before small detail.
- **C2, the window grid reads as noise ("old Android game").** About 37,000 tiny lit windows produce a speckled, low-resolution look. Fewer, larger arched windows (roughly half the density, about 2× size), warmer, with more unlit windows between lit ones (about 25–35% lit) and slight per-window brightness variation.
- **C3, the buildings are not visibly taller.** Most blocks still look low. Check the height distribution after the cap removal (OSM, otherwise seeded 12–36 m, MAX 45). Report the min, median and max building height in scene metres, and confirm that the camera fit did not shrink the scene.
- **Budget note:** High is at 79 of 80 calls before the fade and outline work. Keep within 80 using the levers; never raise the cap.

## Gate 1 after checkpoint 7 (2026-11-15 04:05 PT)

Chrome on the running dev server, 1920x945, Gaslamp, round started. Spec C at 28 done (8.1 in progress). GPU still `ANGLE (Intel UHD 630)`: Chrome has not been fully restarted since the NVIDIA setting. The Chrome window was occluded (rAF at exactly 1,016 ms), so no real-time play or frame-rate reading was possible; the frame checks render on demand and are valid. Default tier picked by the probe: Medium.

| Check | High | Medium | Low | Target |
|---|---|---|---|---|
| FC1 wall/asphalt | 1.11 F | 1.27 F | 1.84 F | >= 2.0 |
| FC2 kerb | 1.16 F | 1.24 F | 2.14 P | >= 1.3 |
| FC3 outer ring | P | P | P | sky/mist only |
| FC4 bloom share | 0.94% P | 0.94% P | 0.84% P | <= 2% |
| FC5 Woody | 3.82 P | 4.00 P | 5.66 P | >= 3:1 |
| FC5 Wolfy | 5.02 P | 5.46 P | 6.99 P | >= 3:1 |
| FC5 Drac | 151 px, inconclusive | same | same | >= 3:1 |
| FC5 Mummie / Franky | 5.79 / 5.23 P | 6.41 / 5.79 P | 9.27 / 7.21 P | >= 3:1 |
| F4 lane / crosswalk px | 0 / 0 | 0 / 0 | 0 / 0 | >= 175 |

Improvements since Spec B: Wolfy now passes at every tier (was 2.63 F); Woody passes; FC4 well under the cap.

Still open, and each maps to a pending Spec C task:
- FC1/FC2 at High and Medium: grade (task 11). Low already passes FC2, so the grade gap is in the High/Medium pipeline.
- Drac: 151 px with an empty ring (ringPixels 0), so inconclusive: task 15.
- F4: no lane or crosswalk pixels: task 10.
- **Classifier concern for task 10.1:** pixel counts are roof 198,587, wall 2,379, window 1. On screen the building sides with lit windows are large, so the ID frame appears to label whole building meshes (or the castle roof meshes) as roof. FC1 is then measured on about 2.4k wall pixels. 10.1 should give building sides the wall class and windows their class, then FC1 re-measured.

Visual read (screenshots `spec-c-gate1_*_2026.11.15.0405`):
- C1 roofs: better. Most roofs now carry small pitched gables and corner spikes, and one tall pointed spire near the west edge reads as gothic. But most tops are still flat slabs with small spikes, so the skyline does not yet read as castles from the gameplay camera.
- C2 window grid: unchanged (dense dots on every face). Facade task 8 is in progress.
- C3 height: modestly taller; still blocky from this camera.
- Spotlights: not yet (task 9). Woody's warm disc reads well; the monsters' coloured discs read well.

## Gate 2 after task 9 (2026-11-15 05:33 PT)

Spec C at 35 done (10.1 in progress). Chrome tab on the dev server, 1920x945, Gaslamp, round started; Medium and High. GPU still Intel UHD 630, window still occluded (rAF 1,016 ms), so frame checks only, no real-time play.

| Check | High | Medium |
|---|---|---|
| FC1 wall/asphalt | 1.12 F | 1.27 F |
| FC2 kerb | 1.17 F | 1.25 F |
| FC3 / FC4 | P / 0.94% P | P / 0.94% P |
| FC5 | — | Woody 3.56 P, Franky 5.80 P; Wolfy 180 px, Drac 169 px, Mummie 63 px inconclusive (overlapping at the den this frame) |
| F4 lane / crosswalk | — | 0 / 0 |
| Pixel classes | roof 200,959 / wall 2,341 | roof 199,373 / wall 2,358 / window 1 |

**Main finding: task 8 is not visible on screen.** The gate-2 roof crop and full frame are pixel-identical to gate 1 at the same tier (mean absolute difference 1.2/255; the only changed pixels are moving actors), at both Medium and High. The page does load the current modules (`/render3d/spotlights.ts`, `/render3d/city/facade-detail.ts`, `/render3d/wall-facade-glsl.ts`, `/render3d/city/roof-towers.ts`; there is no IndexedDB, Cache Storage or service-worker cache), and `facade-detail` is imported by `materials.ts` and `wall-facade-glsl` by `wall-shader.ts`. So the code is live, but:
- Windows are still the same dense dot grid (C2 asked for about half the density at about 2× size, arched, 25–35% lit).
- Roof silhouettes are unchanged since gate 1 (the gate-1 note asked for steeper, taller roofs and more turrets).
- Spotlights: the actor discs look as they did in gate 1. No distinct tracking spotlight is visible.
- `DETAIL` is still `facade: 0` in `city/detail-config.ts`. Check whether facade level 0 bypasses the new pattern.

Images: `spec-c-gate2_full_2026.11.15.0533.jpg`, `spec-c-gate2_roofs_2026.11.15.0533.png`, `spec-c-gate2_discs_2026.11.15.0533.png`.

## Gate 3 after the visible fixes and 10.1 (2026-11-15 06:40 PT)

Spec C at 37 done. Chrome tab on the dev server, ?quality=medium, 1920x945, Gaslamp, round started. Still Intel UHD 630 and occluded, so frame checks only.

The change is now visible. Full-frame mean absolute difference from gate 1 is 3.24/255 (3.6% of pixels changed by more than 20); the roof region is 8.48/255 (10.5%). In gate 2 it was 1.2.

| Check | Medium | Note |
|---|---|---|
| FC1 wall/asphalt | 1.13 F | Now measured on 58,300 wall px (was 2.4k), so this is the real number. Grade (task 11) must lift walls. |
| FC2 kerb | 1.24 F | task 11 |
| FC3 / FC4 | P / 0.89% P | |
| FC5 | Woody 3.33 P, Franky 5.77 P; Wolfy, Drac, Mummie inconclusive (overlapping at the den this frame) | Woody margin is shrinking (4.00 at gate 1); watch it in 11. |
| F4 lane / crosswalk | 0 / 0 | |
| New classes | wall 58,300; window 22,562; spotlightWoody 757 px; monster spotlights 0 (all in the den) | 10.1 classifier works |

Visual read:
- C2 windows: fixed. Fewer, larger, sparsely lit windows; the dot-grid noise is gone.
- Spotlight: Woody's warm pool reads clearly. Monster pools not seen this frame (in the den).
- C1 roofs: still mostly flat-topped from the gameplay camera, with small spikes. Roofs reach wall top + 14 m per Kiro, but steep pitched roofs and turrets do not read from above. Raise this with Kiro after task 10.

Images: `spec-c-gate3_full_2026.11.15.0640.jpg`, `spec-c-gate3_roofs_2026.11.15.0640.png`.

## Gate 4 after the roof pass and task 10 (2026-11-15 08:07 PT)

Spec C at 39 done (11.1 grade in progress). ?quality=medium, 1920x945, round started. Still Intel and occluded, so frame checks only.

Change against gate 3: full frame 4.05/255, roof region 11.76/255. Against gate 1: full 6.02, roof region 17.2.

| Check | Medium | Note |
|---|---|---|
| FC1 wall/asphalt | 1.15 F | grade (11) |
| FC2 kerb | 1.27 F | grade (11); 0.03 short |
| FC3 / FC4 | P / 0.89% P | |
| FC5 | Woody 3.35 P, Franky 5.78 P; Wolfy, Drac, Mummie inconclusive (den overlap) | |
| F4 | lane 1,091 px, crosswalk 219 px (both ≥ 175 now); fails only on the kerb ratio | task 10 landed |
| Classes | roof 203,654; wall 57,166; window 22,138; spotlightWoody 757 | |

Visual read:
- C1 roofs: improved. Hipped and pyramid roofs now read on several mid-size buildings, with battlement notches along the edges. The large flat footprints (north-west block, south row) still read flat from this camera. Acceptable for now; revisit after the grade if Forest wants more.
- C2 windows: still good. Woody's spotlight still good.

Images: `spec-c-gate4_full_2026.11.15.0807.jpg`, `spec-c-gate4_roofs_2026.11.15.0807.png`.

## Gate 5, Stage 5 grade check (2026-11-15 09:48 PT)

Spec C at 40 done (11.1 grade done, 11.2 in progress; Kiro was waiting with Start-Sleep 1200). Chrome tab on the dev server, 1920x945, round started at each tier. The page loads `pipeline/grade-pass.ts` and `pipeline/grade.ts` (module timestamps 08:13 PT, after gate 4).

| Check | High | Medium | Low | Target |
|---|---|---|---|---|
| FC1 wall/asphalt | 1.06 F | 1.15 F | 1.82 F | >= 2.0 |
| FC2 kerb | 1.19 F | 1.27 F | 2.15 P | >= 1.3 |
| FC3 | P | P | P | |
| FC4 bloom | 0.89% P | 0.89% P | 0.84% P | <= 2% |
| FC5 Woody / Franky | 3.18 / 5.13 P | 3.35 / 5.78 P | 4.93 / 7.46 P | >= 3:1 |
| FC5 Wolfy, Drac, Mummie | inconclusive (den overlap) | same | same | |
| F4 lane / crosswalk / kerb | 1,095 / 219 / 1.19 F | 1,091 / 219 / 1.27 F | 1,089 / 221 / 2.15 P | |

**Finding: the grade has no measurable effect.** At Medium, FC1, FC2 and FC5 are identical to gate 4 (1.15 / 1.27 / 3.35), and the full frame differs from gate 4 by 0.29/255 (mean luminance 33.72 vs 33.76). Either the grade is neutral at its current settings or it is not in the frame that the frame check (and the player) sees. Low already passes FC2 and F4 without it; High is the worst tier.

Image: `spec-c-gate5_full_2026.11.15.0948.jpg`.

## Gate 6 after the grade fix (2026-11-15 11:25 PT)

Spec C at 42 done (11 complete); Kiro idle after a green full run (307 files, 2,139 tests). Chrome tab, 1920x945, each tier. Still Intel and occluded.

| Check | High | Medium | Low | Target |
|---|---|---|---|---|
| FC1 wall/asphalt | 2.38 P | 2.45 P | 2.22 P | >= 2.0 |
| FC2 kerb | 2.00 P | 2.03 P | 2.15 P | >= 1.3 |
| FC3 | P | P | P | |
| FC4 bloom | 0.11% P | 0.11% P | 0.06% P | <= 2% |
| FC5 Woody / Franky | 3.45 / 5.32 P | 3.56 / 6.00 P | 4.87 / 7.46 P | >= 3:1 |
| F4 (lane / crosswalk) | 1,095 / 219 P | 1,091 / 219 P | 1,089 / 221 P | |
| FC5 Wolfy, Drac, Mummie | inconclusive | inconclusive | inconclusive | need an un-occluded frame |

The grade now works: FC1, FC2, FC4 and F4 pass at every tier, and Woody's margin went up at High (3.18 to 3.45).
Note: the frame's mean luminance fell from 33.8 to 29.3/255, so the ratios were reached partly by darkening the street rather than only lifting walls. Watch that the city does not read too dark in play.
Still open: FC5 for Wolfy, Drac and Mummie stays inconclusive because the monsters are still inside the den. With Chrome occluded the sim advances about 1 frame per second, so they never leave in 20 s. This needs a frame from Forest's visible Chrome (NVIDIA), and Drac is task 15.

Image: `spec-c-gate6_full_2026.11.15.1125.jpg`.
