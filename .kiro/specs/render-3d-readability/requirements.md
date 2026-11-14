# Requirements Document

## Introduction

The `render-3d-readability` feature is a standalone delta on the approved `render-3d` spec (`.kiro/specs/render-3d`, which stays unedited). Chrome playtest rounds at commit `8b531a2` showed that the 3D diorama is harder to read than the 2D renderer: a 9 m street draws at about 6 CSS px on a 1 km Gaslamp maze, 8 to 30 m buildings at a 50° tilt hide up to about 36 m of ground, and a purple sky-dome underside fills the lower quarter of a portrait window. This feature keeps the diorama look and changes constants, building placement, actor and pickup sizing and the sky so that streets, treats, power-ups, Woody and the monsters are obvious at a glance.

Sources: `docs/spec-inputs/render-3d-readability_input_2026.11.14.0405.md`, `.kiro/specs/render-3d/requirements.md`, and the steering files (`look-and-feel`, `quality`, `tech`, `ip-rules`, `feedback-loop`).

Every `render-3d` requirement not listed in the Superseded Criteria section stays in force. Where this document and `render-3d` disagree on a listed criterion, this document wins.

Out of scope: any change to the Simulation, the controls, Renderer_2D, the idle camera drift, WebGL context-loss handling, character model redesign, and sound.

## Glossary

- **Renderer_3D**: The Three.js renderer under `game/render3d/`, as defined in `render-3d`.
- **Renderer_2D**: The existing Canvas 2D renderer in `game/render`. It is unchanged by this feature.
- **Simulation**: The pure, deterministic game logic in `game/sim`. It is unchanged by this feature.
- **Game_State**: The immutable state object the Simulation produces on each tick.
- **Maze**: The street graph (corridors, junctions, treats, power-ups) built from OpenStreetMap data.
- **Corridor_Polyline**: The ordered list of Local_Plane points that describes one corridor.
- **Local_Plane**: The Maze coordinate system in metres, with x pointing east and y pointing north.
- **Scene_Space**: The 3D coordinate system in metres, with x pointing east, z pointing south and y pointing up.
- **Play_Tilt**: The camera angle from vertical during play: 35° with a tolerance of 1°.
- **Street_Width**: 22 m, the drawn width of a street ribbon. It affects drawing only.
- **Sidewalk_Width**: 3 m, the drawn width of the sidewalk edge on each side of a street ribbon.
- **Street_Cell**: A Footprint_Grid cell whose centre lies within half of Street_Width plus Sidewalk_Width of any Corridor_Polyline.
- **Footprint_Grid**: The grid of square cells, about 4 m on a side, laid over the Maze bounding box.
- **Building_Footprint**: A group of connected non-street cells in the Footprint_Grid.
- **Building_Seed**: The integer derived from the Maze seed and a Building_Footprint identifier that drives deterministic height and window choices.
- **Setback**: The horizontal distance in metres from the nearest edge of a street ribbon's sidewalk to the nearest wall of a Building_Footprint's box.
- **Building_Box**: The axis-aligned box of a Building_Footprint, from ground level to its height.
- **Camera_Ray**: The straight line from the camera position to a point on the ground in Scene_Space.
- **Corridor_Sample**: A point on a Corridor_Polyline, or at a lateral offset of up to half of Street_Width from it, used by the occlusion property test.
- **Actor**: Woody or any monster drawn by Renderer_3D.
- **Actor_Height_Px**: The on-screen height in CSS pixels of an Actor's model, measured from the projected camera and model bounds.
- **Actor_Scale_Factor**: The multiplier applied to an Actor's model size, computed from the fitted camera so that Actor_Height_Px meets Requirement 4.
- **Actor_Disc**: A flat, glowing ground disc under each Actor, drawn in the Actor's colour.
- **Disc_Scale**: 1.6, the Actor_Disc diameter as a multiple of the Actor's footprint diameter.
- **Frightened_State**: The state in which a monster flees from Woody after a power-up is taken.
- **Treat_Size_Px**: The on-screen width in CSS pixels of a treat mesh at the fitted camera.
- **Powerup_Size_Px**: The on-screen width in CSS pixels of a power-up mesh at the fitted camera.
- **Reduce_Motion**: The shared setting that turns off animation in the renderers, as defined in `render-3d`.
- **Test_Viewports**: The three canvas sizes 1280×720, 1920×1080 and 1080×1729 CSS pixels.
- **Fit_Fill**: The share of the limiting canvas dimension (height or width) that the Maze's projected bounding box occupies.
- **Night_Ground_Colour**: The dark ground colour drawn under and around the diorama.
- **Sky_Underside**: The lower hemisphere of the sky dome, which must not appear below the diorama.
- **Frame_Budget**: The limit on draw calls and triangles per frame for the Gaslamp Stage: at most 80 draw calls and at most 250,000 triangles, counting every pipeline pass. Forest ratified these limits on 2026-11-14 (visual-pipeline-characters); they replace the earlier 40 and 120,000.
- **Bundle_Budget**: 250 KB gzip, the limit for all built JavaScript combined.
- **Reference_Machine**: A mid-range laptop running current desktop Chrome at a Test_Viewport, on which frame time is measured by hand.
- **Intro_Shot**: The opening camera move of `render-3d`, 1.5 s long and driven by the tick count, that starts top-down and ends at the Play_Tilt.
- **HUD_Layer**: The HTML and CSS layer of score, lives and timers drawn over the 3D canvas. The HUD_Band is the top strip of the canvas that it occupies.
- **Actor_Footprint_Cap**: 28 m (Street_Width plus 2 times Sidewalk_Width), the largest model footprint width an Actor may have after scaling.
- **Bottom_Margin**: 32 CSS pixels at the bottom of the canvas, kept free so the "© OpenStreetMap contributors" attribution label stays visible and in place.

## Superseded Criteria

The criteria below from `.kiro/specs/render-3d/requirements.md` are replaced by this document. The right-hand column names the replacing requirement.

| render-3d item | Old value | Replaced by |
| --- | --- | --- |
| Glossary: Street_Width | 9 m | Glossary here, Requirement 2.1 |
| Glossary: Sidewalk_Width | 2 m | Glossary here, Requirement 2.2 |
| 4.3 camera tilt during play | 50° from vertical | Requirement 1.1 |
| 4.4 framing and margin | 16 CSS px margin on each side | Requirement 1.3 to 1.5 (adds Fit_Fill, the HUD_Band margin and the Bottom_Margin) |
| 5.2 sidewalk edge width | Sidewalk_Width of 2 m | Requirement 2.2 |
| 5.7 street-to-wall contrast | at least 3:1 | Requirement 2.3 |
| 6.2 Street_Cell distance | half of 9 m plus 2 m | Requirement 3.1 (new widths) |
| 6.5 footprint street test | No cell on a Street_Cell | Requirement 3.2, 3.6 (retained, run with the new widths) |
| 6.6 building height | 8 m to 30 m | Requirement 3.3 |
| 9.10 character size (Property 14) | at least 16 CSS px tall | Requirement 4.1 |
| 10.1, 10.3, 10.4 intro end tilt | 50° tilt | Requirement 1.2 |
| 13.1, 13.2 | at most 80 draw calls, at most 250,000 triangles | Requirement 8.1: at most 80 draw calls and at most 250,000 triangles on Gaslamp, all passes (restored by visual-pipeline-characters) |

## Requirements

### Requirement 1: Camera tilt and fit

**User Story:** As a player, I want a steeper top-down view that uses most of the window, so that the whole maze is large and readable.

#### Acceptance Criteria

1. THE Renderer_3D SHALL use a Play_Tilt of 35° from vertical, with a tolerance of 1°, during play.
2. WHEN the Intro_Shot finishes, or WHERE Reduce_Motion is on from the first frame, THE Renderer_3D SHALL show the camera at the Play_Tilt.
3. THE Renderer_3D SHALL fit the full Maze bounding box, including all Street_Width ribbons, inside the visible canvas area, with a margin of 16 CSS pixels below the HUD_Band, 16 CSS pixels at each side, and the Bottom_Margin of 32 CSS pixels.
4. THE Renderer_3D SHALL fit the camera so that the projected bounding box of the Maze has a Fit_Fill of at least 83% of the limiting canvas dimension at each of the Test_Viewports, and at least 80% at aspect ratios 9:16 and 21:9.
5. IF the 16 CSS pixel margin below the HUD_Band, the Bottom_Margin and the Fit_Fill targets of Requirement 1.4 cannot all hold at an aspect ratio, THEN THE Renderer_3D SHALL keep the margins and expose the achieved Fit_Fill value for tests, and the tests SHALL report the achieved value.
6. WHEN the canvas size changes, THE Renderer_3D SHALL refit the camera using the new size and the same Play_Tilt.
7. THE Renderer_3D SHALL leave the idle camera drift behaviour unchanged.
8. THE Renderer_3D SHALL leave the Intro_Shot start (top-down view), its 1.5 s duration and its tick-based progress unchanged, with the end tilt replaced as in Requirement 1.2.

### Requirement 2: Streets

**User Story:** As a player, I want wide, bright streets that stand out from the buildings, so that I can see every path.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw each street ribbon at a Street_Width of 22 m.
2. THE Renderer_3D SHALL draw the sidewalk edge on each side of each street ribbon at a Sidewalk_Width of 3 m.
3. THE Renderer_3D SHALL draw asphalt with a luminance contrast ratio of at least 4.5:1 against the building roof colour and against the building wall colour.
4. THE Renderer_3D SHALL draw the street edge-glow strip brighter than in `render-3d`, with an emissive intensity higher than the `render-3d` value recorded in the design.
5. THE Renderer_3D SHALL apply the new Street_Width and Sidewalk_Width to drawing only, with no change to Maze data, corridor lengths, collision, the Simulation or Renderer_2D.
6. THE street ribbon builder SHALL keep the centreline within 1e-6 m of the Corridor_Polyline points at the new Street_Width.
7. THE street ribbon builder SHALL produce the same geometry for the same Maze on every run.

### Requirement 3: Buildings

**User Story:** As a player, I want low buildings set back from the streets, so that no building hides any part of a street.

#### Acceptance Criteria

1. THE building builder SHALL mark as Street_Cell every Footprint_Grid cell whose centre lies within half of Street_Width plus Sidewalk_Width (22 / 2 + 3 = 14 m) of any Corridor_Polyline.
2. THE building builder SHALL place no Building_Footprint cell on a Street_Cell, at the new Street_Width and Sidewalk_Width.
3. THE building builder SHALL assign each Building_Footprint a height from 3 m to 9 m inclusive, derived deterministically from its Building_Seed.
4. THE building builder SHALL set back each Building_Footprint from the street asphalt edge so that the height multiplied by tan(Occlusion_Angle) is at most the distance from the asphalt edge to the nearest wall (the Setback plus Sidewalk_Width), where Occlusion_Angle is 60° (Play_Tilt + half of the 40° vertical field of view + 5°). Because Occlusion_Angle exceeds Play_Tilt, the height multiplied by tan(Play_Tilt) is then also at most the Setback plus Sidewalk_Width.
5. THE building builder SHALL first remove every footprint cell that cannot support a 3 m building under the Setback rule of Requirement 3.4, and SHALL then give each remaining Building_Footprint the lower of its seeded height and the greatest height its Setback allows, so that no Building_Footprint covers a street.
6. THE building builder SHALL place every Building_Footprint cell inside the Maze bounding box.
7. THE building builder SHALL produce identical footprints, heights, Setbacks and lit-window sets when run twice with the same Maze and seed.
8. THE building builder SHALL keep the lit-window share between 15% and 45% and SHALL keep lit windows in a warm yellow emissive pattern.
9. THE Renderer_3D SHALL draw roofs in a colour with lower luminance than the wall colour of the same building.
10. THE Renderer_3D SHALL draw all buildings with merged geometry, so that building draw calls do not depend on the number of buildings.
11. WHEN the Maze has no corridors, THE building builder SHALL produce no buildings and raise no error.

### Requirement 4: Actor size and ground discs

**User Story:** As a player, I want Woody and the monsters to be large and always visible, so that I can follow them at a glance.

#### Acceptance Criteria

1. WHILE the canvas size is any of the Test_Viewports at the fitted camera, THE Renderer_3D SHALL draw each Actor with an Actor_Height_Px of at least 28 CSS pixels, except that IF the Actor_Footprint_Cap binds at that Test_Viewport, THEN the minimum there SHALL be 24 CSS pixels and the tests SHALL report the achieved value.
2. THE Renderer_3D SHALL compute the Actor_Scale_Factor as a pure function of the fitted camera parameters (projection scale in CSS pixels per metre at the Actor position, Play_Tilt and canvas size), with no other input.
3. THE Renderer_3D SHALL produce the same Actor_Scale_Factor for the same camera parameters on every run, with no call to `Math.random`.
4. THE Renderer_3D SHALL apply the Actor_Scale_Factor to the model size of Woody and of each monster, and SHALL leave the Simulation positions and collision radii unchanged.
5. THE Renderer_3D SHALL draw one Actor_Disc under each Actor, with a diameter of Disc_Scale times the footprint diameter of that Actor after scaling.
6. THE Renderer_3D SHALL draw each Actor_Disc as a flat, emissive circle in the colour of its Actor.
7. THE Renderer_3D SHALL draw each Actor_Disc with depth testing off and in a render order after the buildings, so that an Actor is never fully hidden by a building.
8. THE Renderer_3D SHALL draw the Woody Actor_Disc in warm white `#fff1d6` and the Wolfy Actor_Disc in red, and SHALL keep the existing colour of every other monster.
9. WHILE a monster is in the Frightened_State, THE Renderer_3D SHALL draw the Actor_Disc of that monster in the existing frightened colour `palette.frightenedWolfy` (`#7fe0d0`).
10. WHEN the Frightened_State ends for a monster, THE Renderer_3D SHALL return the Actor_Disc of that monster to its normal colour on the next frame.
11. THE Renderer_3D SHALL keep the existing Frightened_State shape cue, so that Frightened_State is not signalled by colour alone.
12. WHERE Reduce_Motion is on, THE Renderer_3D SHALL draw each Actor_Disc without pulse or flash animation.
13. THE Renderer_3D SHALL scale each Actor and its Actor_Disc uniformly in world space, and SHALL limit the Actor_Scale_Factor so that the model footprint width of an Actor never exceeds the Actor_Footprint_Cap.

### Requirement 5: Pickups

**User Story:** As a player, I want treats and power-ups to be clearly visible, so that I can plan my route to them.

#### Acceptance Criteria

1. WHILE the canvas size is 1280×720 CSS pixels at the fitted camera, THE Renderer_3D SHALL draw each treat with a Treat_Size_Px of at least 6 CSS pixels.
2. WHILE the canvas size is 1280×720 CSS pixels at the fitted camera, THE Renderer_3D SHALL draw each power-up with a Powerup_Size_Px of at least 14 CSS pixels.
3. THE Renderer_3D SHALL draw treats and power-ups with emissive materials.
4. WHERE Reduce_Motion is off, THE Renderer_3D SHALL pulse each power-up in size or glow.
5. WHERE Reduce_Motion is on, THE Renderer_3D SHALL draw each power-up at a static size and glow.
6. THE Renderer_3D SHALL keep one instanced mesh for all treats and one instanced mesh for all power-ups.
7. THE Renderer_3D SHALL compute pickup sizes from the fitted camera by a pure function, so that the same camera parameters give the same sizes.

### Requirement 6: Sky and ground

**User Story:** As a player, I want the area below the maze to be plain night ground, so that no large purple shape distracts from the playfield.

#### Acceptance Criteria

1. THE Renderer_3D SHALL show no Sky_Underside below the diorama at any canvas aspect ratio from 9:16 to 21:9.
2. THE Renderer_3D SHALL fill the area below and around the Maze with the Night_Ground_Colour.
3. THE Renderer_3D SHALL keep the moon, the star dome and the indigo night sky above the horizon of the diorama.

### Requirement 7: Determinism and gameplay unchanged

**User Story:** As the product owner, I want the readability changes to affect only the look, so that every game rule and test stays valid.

#### Acceptance Criteria

1. THE Renderer_3D SHALL derive all new values (building heights, Setbacks, Actor_Scale_Factor, pickup sizes, pulse phase) from the Maze, the seed, the camera parameters and the Game_State tick, and SHALL NOT call `Math.random`.
2. THE Renderer_3D SHALL read the Game_State and SHALL NOT write to it.
3. THE Game SHALL produce the same Game_State sequence for the same seed and inputs as before this feature, with no change to any file in `game/sim`.
4. THE Game SHALL leave Renderer_2D, the keyboard controls, the camera drift and the context-loss behaviour with no change in behaviour.
5. WHEN the same Maze, seed, canvas size and Game_State are given twice, THE Renderer_3D scene builders SHALL produce identical scene data.

### Requirement 8: Budgets

**User Story:** As a player on a mid-range laptop, I want the larger streets and actors to cost no frame time, so that the game stays at 60 fps.

#### Acceptance Criteria

1. THE Renderer_3D SHALL submit at most 80 draw calls and at most 250,000 triangles in one frame for the Gaslamp Stage, counting every pipeline pass.
2. THE Game build SHALL fail its test run IF the Gaslamp built-in Stage scene exceeds the limits of Requirement 8.1.
3. THE built JavaScript, summed over all chunks and measured as gzip, SHALL be at most the Bundle_Budget.
4. WHILE a round is playing on the Reference_Machine in Chrome with `?fps=1`, THE Renderer_3D SHALL keep the 95th-percentile frame time at or below 16.7 ms over a 60 s round.
5. THE Renderer_3D SHALL perform no per-frame allocation of geometry, materials, textures or vectors in the draw path once the scene is built.

### Requirement 9: Tests and verification

**User Story:** As the product owner, I want every readability rule covered by a test, so that "done" is verified.

#### Acceptance Criteria

1. THE Game SHALL update every existing `render-3d` test that asserts a superseded value (tilt, Street_Width, Sidewalk_Width, height range, character pixel size) to the new constants of this document.
2. THE Game SHALL have a property-based test that, for generated Mazes and seeds, samples Corridor_Samples and asserts that the Camera_Ray at the Play_Tilt to each Corridor_Sample does not intersect any Building_Box.
3. THE Game SHALL have a property-based test that asserts building heights lie in 3 m to 9 m and that the Setback rule of Requirement 3.4 holds for every Building_Footprint.
4. THE Game SHALL have a property-based test that asserts no Building_Footprint cell lies on a Street_Cell at the new Street_Width and Sidewalk_Width.
5. THE Game SHALL have a unit test that computes the Actor_Height_Px of Woody and of each monster at each of the Test_Viewports and asserts at least 28 CSS pixels, or at least 24 CSS pixels where the Actor_Footprint_Cap binds, and reports the achieved value.
6. THE Game SHALL have a unit test that computes the Treat_Size_Px and Powerup_Size_Px at 1280×720 and asserts at least 6 and at least 14 CSS pixels.
7. THE Game SHALL have a unit test that asserts the Actor_Scale_Factor is identical across repeated calls with the same camera parameters at each of the Test_Viewports.
8. THE Game SHALL have unit tests that assert the Play_Tilt of 35° within 1°, the 16 CSS pixel margin below the HUD_Band and the Bottom_Margin, and the Fit_Fill of at least 83% at the Test_Viewports and at least 80% at aspect ratios 9:16 and 21:9 (or the reported achieved value under Requirement 1.5), and that report the achieved Fit_Fill.
9. THE Game SHALL have a unit test that asserts the asphalt-to-roof and asphalt-to-wall luminance contrast ratios are at least 4.5:1, and that the roof luminance is lower than the wall luminance.
10. THE Game SHALL have unit tests for the Actor_Disc size (Disc_Scale), depth-test-off setting, render order, the normal and Frightened_State colours, and the static disc under Reduce_Motion.
11. THE Game SHALL have a unit test that asserts the power-up pulse is animated when Reduce_Motion is off and static when Reduce_Motion is on.
12. THE Game SHALL have a test that asserts no Sky_Underside is visible below the diorama at aspect ratios 9:16, 16:9 and 21:9.
13. WHEN `npm test`, `npm run typecheck`, `npm run build` and `npm run check:bundle` run, THE Game SHALL pass all four with no build warnings.
14. WHEN Claude plays rounds in Chrome at the Test_Viewports, THE Game SHALL show streets, treats, power-ups, Woody and the monsters clearly, with no console errors, and the result SHALL be recorded.
15. THE Game SHALL have a unit test that asserts the treat and power-up materials are emissive.
16. WHEN the final verification task runs, THE Game SHALL show no change since the commit that was checked out before task 1 started to any file in `game/sim`, `game/input`, `game/render` or `game/render3d/context-loss.ts`.

## Open Questions

All questions are resolved. Forest's answers are recorded here.

1. **Woody disc colour (Requirement 4.8): resolved.** Warm white `#fff1d6`.
2. **Frightened disc colour (Requirement 4.9): resolved.** The existing `palette.frightenedWolfy` (`#7fe0d0`). The frightened shape cue stays.
3. **Fit_Fill and the bottom margin (Requirements 1.3 to 1.5): resolved.** Keep the 32 px Bottom_Margin so the attribution stays visible and unmoved. The Fit_Fill target is at least 83% at the Test_Viewports and at least 80% at 9:16 and 21:9. Tests report the achieved value. The 16 px margin below the HUD_Band still holds.
4. **Occlusion_Angle (Requirement 3.4): resolved.** Accept 60°. Requirement 3.4 stays as written, and the 35° Play_Tilt form of the rule still holds.
5. **Setback order (Requirement 3.5): resolved.** Drop the cells that cannot hold a 3 m building first, then set each height to the lower of the seeded height and the greatest height the Setback allows. The invariant is that no building ever covers a street.
6. **Actor scaling (Requirements 4.1, 4.13): resolved.** Scale Actors uniformly in world space with a cap: the model footprint width is at most the Actor_Footprint_Cap of 28 m. Where the cap binds at a Test_Viewport, the Actor_Height_Px floor there is 24 px and the test reports the achieved value. Otherwise the 28 px floor holds. Actor_Discs scale with the model.
