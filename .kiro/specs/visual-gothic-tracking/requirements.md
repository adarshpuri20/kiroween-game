# Requirements Document

## Introduction

This is Spec C of the visual overhaul (`visual-gothic-tracking`). It follows Spec A (`visual-pipeline-characters`) and Spec B (`visual-city-shape`), which are committed. Spec B's browser frame checks of 2026-11-14 21:50 PT (`docs/planning/2026.11.14/kiroween26_spec-b-browser-gate_2026.11.14.1905.md`) failed FC1, FC2, FC5 and F4 at High and failed FC1 and F4 at Low. The causes were bloom haze from about 475 bright treats, buildings capped so low that the camera sees roofs instead of walls (316 wall pixels against 177,697 roof pixels), no classified lane-marking or crosswalk pixels, and a Drac silhouette below the 200-pixel measurement floor. Spec C is done only when FC1 to FC5 and F4 pass at every Quality_Tier.

Forest's direction (2026-11-14, 20:57 and 22:04) is a more Halloween look and an uplift from "a dated mobile game". The work, in priority order:

1. Real-time soft shadows from the moon key light on High and Medium.
2. Taller castle-like buildings with no flat tops, plus see-through occluders that keep the readability rule (no building hides Woody, a Monster or the street around them) and outlines for hidden Actors.
3. Procedural facade and roof material detail.
4. A tracking spotlight under each Actor.
5. Colour grading.
6. P1 (cheaper treat geometry and less treat bloom) and D1 (Drac readability).

Out of scope: the simulation, the planner, the MCP server, controls, the Renderer_2D fallback, sound, new screens, and any change to the Frame_Budget caps. Actor models other than the Drac change in Requirement 14 are not changed.

Facts from the current code that the requirements rely on: `game/render3d/city/heights.ts` exports `buildingCaps`, `capPosesFor`, `scaledHeights` and `streetTargets`; `game/render3d/city/max-height.ts` sets `MAX_HEIGHT = 30`; `game/render3d/lighting.ts` has one moon key light with `castShadow = false`; `game/render3d/gl-renderer.ts` sets `shadowMap.enabled = false`; `scripts/check-bundle.ts` currently fails the build when the gzip total is over a byte budget; `game/render3d/quality/pass-list.ts` gives High the passes render, gtao, bloom, output, Medium render, bloom, output, and Low none.

## Glossary

- **Renderer_3D**: The Three.js WebGL renderer in `game/render3d/`.
- **Renderer_2D**: The 2D canvas fallback renderer. This spec does not change it.
- **Simulation**: The pure deterministic game simulation, the planner and the MCP server. This spec does not change them.
- **Quality_Tier**: One of `high`, `medium` or `low`, as selected by `game/render3d/quality/`.
- **Gaslamp_Stage**: The built-in Gaslamp preset neighbourhood with its cached Buildings_File.
- **Buildings_File**: The cached `maze/presets/<id>.buildings.json` with Building_Footprints and their optional `height` and `building:levels` tags.
- **Building_Footprint**: A closed polygon from an OSM building way.
- **Building_Mesh**: The merged geometry of all extruded Building_Footprints, including walls, roofs and roof features.
- **Frame_Budget**: At most 80 draw calls and at most 250,000 triangles per frame at every Quality_Tier, on the Gaslamp_Stage with Woody, four Monsters, all pickups and the Actor_Discs present, counting every render pass including the GTAO scene render and the shadow-map pass. The caps are fixed and never raised.
- **Bundle_Guard**: `scripts/check-bundle.ts` and its test `tests/scripts/check-bundle.test.ts`. There is no bundle size cap (Forest, 2026-11-14 at 22:08); the Bundle_Guard reports sizes and enforces only the lazy-loading rule.
- **Entry_Chunk**: The built JavaScript chunk that the browser loads first from `game/index.html`.
- **Moon_Key_Light**: The single directional light named `moonlight` in `game/render3d/lighting.ts`.
- **Shadow_Map**: The depth map rendered from the Moon_Key_Light.
- **Shadow_Caster**: A mesh that writes into the Shadow_Map: Building_Mesh roofs and walls, Trees, and Actors. Pickups are not Shadow_Casters.
- **Slab**: The raised diorama plate under the maze, as defined by Spec B.
- **Slab_Footprint**: The horizontal outline of the Slab top.
- **Actor**: Woody or one of the four Monsters.
- **Monster**: Wolfy, Drac, Mummie or Franky.
- **Actor_Disc**: The ground disc drawn under each Actor.
- **Pickup**: A treat or a power-up.
- **Roof_Style**: One of the gothic roof types: crenellated parapet, pointed gable, steep hip, corner turret with conical cap, spire or bell tower.
- **Roof_Feature**: Any geometry that rises above the flat extruded top of a Building_Footprint.
- **Roof_Triangle_Allowance**: The extra triangles that Roof_Style geometry may add to the scene. It is at most 60,000 triangles at the High tier and is scaled down at Medium and Low by the design so that the Frame_Budget holds.
- **Seed**: The Stage's deterministic seed used by the existing maze and scene code.
- **Occluder_Building**: A Building_Mesh building that lies between the camera and an Actor, or between the camera and the Corridor_Zone of an Actor.
- **Corridor_Zone**: The street surface within 15 m of an Actor's position.
- **See_Through_Fade**: The state of an Occluder_Building where a screen-space dithered discard removes part of its pixels and its outline is kept.
- **Silhouette_Outline**: A single-colour outline of an Actor drawn where geometry hides the Actor.
- **Signature_Colour**: Woody warm white or tan, Wolfy red-amber, Drac violet, Mummie sand gold, Franky electric blue. Frightened Monsters use frightened cyan.
- **Tracking_Spotlight**: A soft ground light pool in an Actor's Signature_Colour under the Actor, with an optional faint light cone from above, drawn as a decal or additive mesh and not as a real-time light.
- **Spotlight_Pool**: The ground part of a Tracking_Spotlight.
- **Reduce_Motion**: The shared setting in `game/settings/reduce-motion.ts`.
- **Colour_Grade**: A final-image colour pass (a small LUT or a curves pass) that cools the shadows and warms the lamplight.
- **Frame_Check**: A measurement on a rendered browser frame, run in the page with `window.__frameCheck.run()` as described in `docs/frame-checks.md`, at 1536×864 and 1920×1080.
- **FC1**: Frame_Check rule: mean wall luminance divided by mean asphalt luminance is at least 2.0.
- **FC2**: Frame_Check rule: mean kerb luminance divided by mean asphalt luminance is at least 1.3.
- **FC3**: Frame_Check rule: every pixel within 2% of the frame border is sky or mist.
- **FC4**: Frame_Check rule: Bloom_Set pixels divided by all pixels is at most 0.02.
- **FC5**: Frame_Check rule: for each Actor, (Actor mean luminance + 0.05) divided by (12 px ring mean luminance + 0.05) is at least 3.0, and the Actor mean is above the ring's 95th percentile.
- **F4**: Frame_Check rule: kerb at least 1.3× asphalt, and clean lane-marking pixels and clean crosswalk pixels each at least `minDetailPixels` (200 at 1920×1080, scaled by area at other sizes).
- **Frame_Check_Hook**: The DEV-only hook in `game/render3d/frame-check/` that implements the Frame_Checks. It is absent from production builds.
- **Baked_Lighting**: Ambient occlusion and lamp light written into Environment vertex colours at scene build, as defined by Spec A.
- **Contact_Blob**: The existing soft contact shadow decal under an Actor.
- **Bloom_Set**: The objects the Selective_Bloom pass brightens.
- **Treat**: The bone-shaped Pickup that Woody eats.

## Requirements

### Requirement 1: Bundle size report and Frame_Budget guards

**User Story:** As the product owner, I want the build to report the game's size without capping it, and the draw-call and triangle caps kept, so that the final game shows its own size and graphics quality improves without hurting frame time on a mid-range laptop.

#### Acceptance Criteria

1. WHEN `npm run check:bundle` runs, THE Bundle_Guard SHALL print the gzip size of every built JavaScript chunk and the total gzip size of all built JavaScript chunks.
2. WHEN `npm run check:bundle` runs and the Entry_Chunk does not contain the text `WebGLRenderer`, THE Bundle_Guard SHALL exit with code 0 whatever the gzip sizes are.
3. IF the Entry_Chunk contains the text `WebGLRenderer`, THEN THE Bundle_Guard SHALL report a problem and exit with a non-zero code.
4. THE Bundle_Guard test SHALL assert that a chunk set of any size exits with code 0 when the Entry_Chunk has no `WebGLRenderer` text, and that an Entry_Chunk containing `WebGLRenderer` fails.
5. WHEN a build finishes during implementation, THE implementing agent SHALL report the measured total gzip size of all built JavaScript chunks.
6. THE Renderer_3D SHALL keep the GTAO pass in the High tier pass list.
7. THE Renderer_3D SHALL keep the Frame_Budget at 80 draw calls and 250,000 triangles at the High, Medium and Low tiers.
8. IF a design or implementation step needs more than 80 draw calls or more than 250,000 triangles at any Quality_Tier, THEN THE implementing agent SHALL stop and report instead of raising a cap.
9. THE scene budget tests SHALL count the shadow-map pass, the See_Through_Fade geometry, the Silhouette_Outline draws and the Tracking_Spotlights at every Quality_Tier against the Frame_Budget.

### Requirement 2: Real-time soft shadows from the Moon_Key_Light

**User Story:** As a player, I want buildings, trees and characters to cast soft shadows, so that the night city looks lit and grounded instead of flat.

#### Acceptance Criteria

1. WHILE the Quality_Tier is `high` or `medium`, THE Renderer_3D SHALL enable the shadow map and set `castShadow` on the Moon_Key_Light.
2. WHILE the Quality_Tier is `high` or `medium`, THE Renderer_3D SHALL render the Shadow_Map with PCF soft shadows.
3. THE Renderer_3D SHALL fit the Shadow_Map orthographic frustum to the Slab_Footprint plus the maximum building height.
4. WHILE the Quality_Tier is `high` or `medium`, THE Renderer_3D SHALL make the Building_Mesh, the Trees and every Actor Shadow_Casters.
5. THE Renderer_3D SHALL exclude every Pickup from the Shadow_Map.
6. WHILE the Quality_Tier is `high` or `medium`, THE Renderer_3D SHALL draw the Shadow_Map pass from a low-detail Building_Mesh variant whose roofs omit the Roof_Features that are smaller than the Shadow_Map texel size.
7. WHILE the Quality_Tier is `low`, THE Renderer_3D SHALL disable the shadow map and keep the Baked_Lighting.
8. WHILE the Quality_Tier is `high` or `medium`, THE Renderer_3D SHALL make the Environment receive shadows.
9. THE Renderer_3D SHALL keep the Contact_Blobs unchanged.
10. WHEN the Quality_Tier changes between `high`, `medium` and `low`, THE Renderer_3D SHALL switch shadows on or off without rebuilding the scene geometry.
11. THE Shadow_Map pass SHALL keep the scene within the Frame_Budget at the High and Medium tiers.
12. THE Renderer_3D SHALL produce the same shadow-map configuration (size, bias, frustum) for the same Stage, viewport and Quality_Tier.
13. IF the shadow-map pass would exceed the Frame_Budget at a tier, THEN THE Renderer_3D design SHALL reduce Shadow_Caster detail before reducing the shadow-map resolution, and the change SHALL be reported.

### Requirement 3: Building heights

**User Story:** As a player, I want tall buildings, so that the city reads as a castle-like Halloween skyline and the camera sees walls, not only roofs.

#### Acceptance Criteria

1. WHERE a Building_Footprint has a usable `height` tag or `building:levels` tag, THE Building_Mesh SHALL use the height derived from that tag.
2. WHERE a Building_Footprint has no usable height tag and no usable levels tag, THE Building_Mesh SHALL use a height drawn from the Seed in the range 12 m to 36 m inclusive.
3. THE Building_Mesh SHALL limit every building height to `MAX_HEIGHT`, and THE `MAX_HEIGHT` constant SHALL be 45 m.
4. THE Building_Mesh SHALL keep the relative height order of buildings that were not limited by `MAX_HEIGHT`.
5. THE Building_Mesh SHALL NOT limit a building's height to satisfy the street-occlusion rule. The `buildingCaps` function SHALL be removed from `game/render3d/city/heights.ts` together with the code that depends on it.
6. THE same Seed and the same Buildings_File SHALL produce the same building heights.
7. WHEN the camera pose is fitted, THE Renderer_3D SHALL fit it to the Slab_Footprint instead of to the roof vertices at `MAX_HEIGHT`, provided that the existing readability tests still pass.
8. IF fitting the camera to the Slab_Footprint makes an existing readability test fail, THEN THE Renderer_3D SHALL keep the previous roof-vertex fit and the implementing agent SHALL report the failing test.
9. THE existing height and occlusion tests SHALL be updated to the new height rule, with each removed assertion recorded in the task report.

### Requirement 4: Gothic castle rooflines

**User Story:** As a player, I want the buildings to look like a spooky castle town, so that the game feels like Halloween instead of a plain city.

#### Acceptance Criteria

1. THE Building_Mesh SHALL contain no building whose roof is a single flat extruded top without at least one Roof_Feature.
2. THE Building_Mesh SHALL use these Roof_Styles: crenellated parapet, pointed gable, steep hip roof, corner turret with a conical cap, and spire or bell tower.
3. WHERE a Building_Footprint area is at least the large-footprint threshold set in the design, THE Building_Mesh SHALL add at least one corner turret with a conical cap to that building.
4. WHERE a building is among the tallest buildings of the Stage, THE Building_Mesh SHALL give a spire or a bell tower to a share of those buildings set in the design.
5. THE Building_Mesh SHALL choose each building's Roof_Style deterministically from the Seed, the footprint area and the building height.
6. THE Building_Mesh SHALL keep the real Building_Footprint outline and the Gaslamp palette.
7. THE Building_Mesh SHALL draw arched lit windows on the walls.
8. THE Roof_Features SHALL be original designs and SHALL NOT imitate a real landmark or a franchise castle.
9. THE Roof_Features SHALL add at most the Roof_Triangle_Allowance triangles to the scene, scaled by Quality_Tier.
10. WHILE the Quality_Tier is `low`, THE Building_Mesh SHALL use fewer Roof_Triangle_Allowance triangles than at the `high` tier and SHALL keep a non-flat roof on every building.
11. THE Building_Mesh SHALL keep every Roof_Feature inside its own Building_Footprint extended by no more than the roof overhang set in the design, and inside the Slab_Footprint.
12. THE Building_Mesh SHALL NOT place a Roof_Feature over a street corridor.
13. THE same Seed and the same Buildings_File SHALL produce the same Roof_Style for every building.
14. THE Roof_Features SHALL be part of the merged Building_Mesh draw calls and SHALL NOT add one draw call per building.

### Requirement 5: See-through occluders

**User Story:** As a player, I want tall buildings to fade out when they hide Woody, a Monster or the street around them, so that I can always see what is happening.

#### Acceptance Criteria

1. WHEN an Occluder_Building lies between the camera and an Actor or an Actor's Corridor_Zone, THE Renderer_3D SHALL put that building into See_Through_Fade.
2. WHILE a building is in See_Through_Fade, THE Renderer_3D SHALL remove part of its pixels with a screen-space dithered discard and SHALL keep its Silhouette_Outline drawn.
3. WHEN no Actor and no Corridor_Zone is hidden by a building, THE Renderer_3D SHALL return that building to full opacity.
4. THE Renderer_3D SHALL change the fade amount over time instead of switching in one frame, WHERE Reduce_Motion is off.
5. WHILE Reduce_Motion is on, THE Renderer_3D SHALL switch the fade state without animation.
6. THE Renderer_3D SHALL decide which buildings are Occluder_Buildings from the Actor positions and the camera pose, and SHALL NOT read Simulation state that the Renderer_3D does not already read.
7. THE Renderer_3D SHALL NOT change any Simulation state, input handling or timing when it fades a building.
8. THE See_Through_Fade SHALL work in the Building_Mesh merged draw calls, using a per-vertex building identifier and per-frame uniforms, and SHALL NOT add one draw call per building.
9. THE See_Through_Fade SHALL apply to every Quality_Tier.
10. WHEN a Frame_Check runs, EVERY Actor and its Corridor_Zone SHALL have at least the minimum visible pixel count set in the design, in every frame of the Frame_Check set.
11. THE See_Through_Fade SHALL leave the Shadow_Map unchanged, so that a faded building still casts its full shadow.

### Requirement 6: Silhouette outlines through walls

**User Story:** As a player, I want to see where an Actor is even when a wall hides it, so that I never lose Woody or a Monster.

#### Acceptance Criteria

1. WHILE geometry hides part of an Actor from the camera, THE Renderer_3D SHALL draw a Silhouette_Outline of that Actor in its Signature_Colour where it is hidden.
2. WHILE a Monster is frightened, THE Renderer_3D SHALL draw its Silhouette_Outline in frightened cyan.
3. WHEN no geometry hides an Actor, THE Renderer_3D SHALL draw no through-wall outline for that Actor.
4. THE Renderer_3D SHALL draw the five through-wall outlines with at most 5 additional draw calls per frame, in total across the Actors.
5. THE through-wall outlines SHALL be drawn at every Quality_Tier.
6. THE Silhouette_Outline SHALL NOT enter the Bloom_Set.
7. THE Silhouette_Outline SHALL keep the outline width and colour readable at a contrast of at least 3:1 against the surrounding frame, measured as in FC5.
8. THE Renderer_3D SHALL keep the existing front-facing Actor outlines unchanged.

### Requirement 7: Facade and roof material detail

**User Story:** As a player, I want brick, stucco, stone and roof tiles to look varied, so that the buildings do not look like flat painted boxes.

#### Acceptance Criteria

1. THE Building_Mesh SHALL show procedural brick, stucco and stone variation on its walls, generated in code with small generated textures or vertex detail.
2. THE Building_Mesh SHALL use no photographic texture and no texture file fetched over the network.
3. THE Building_Mesh SHALL draw lit windows with a warm colour and a small per-window variation chosen from the Seed.
4. THE Building_Mesh SHALL draw roof tiles or slate on pitched roofs.
5. THE same Seed SHALL produce the same facade detail.
6. THE facade detail SHALL keep the wall pixel mean luminance high enough that FC1 passes at every Quality_Tier.
7. THE lit windows SHALL keep the Bloom_Set within the FC4 limit of 2% of frame pixels.
8. THE facade detail SHALL keep the Building_Mesh within the Frame_Budget.
9. THE facade detail SHALL add no draw call beyond the Frame_Budget.
10. THE facade detail code and any generated texture data SHALL stay out of the Entry_Chunk so that the Bundle_Guard lazy-loading check passes.

### Requirement 8: Tracking spotlights

**User Story:** As a player, I want a coloured light pool under Woody and under each Monster, so that I can find every character at a glance.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw one Tracking_Spotlight under each of the five Actors, in the Actor's Signature_Colour.
2. THE Renderer_3D SHALL move each Tracking_Spotlight with its Actor every frame.
3. WHILE a Monster is frightened, THE Renderer_3D SHALL draw its Tracking_Spotlight in frightened cyan.
4. WHILE a Monster is in its den form, THE Renderer_3D SHALL draw its Tracking_Spotlight dimmed.
5. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw every Tracking_Spotlight without flicker or pulse.
6. THE Tracking_Spotlight SHALL be a decal or additive mesh and SHALL NOT be a real-time light and SHALL NOT cast a shadow.
7. THE Tracking_Spotlight SHALL stay within the slab and above the street surface, and SHALL NOT draw over the void.
8. THE Tracking_Spotlights SHALL keep the Bloom_Set within the FC4 limit of 2% of frame pixels.
9. THE Tracking_Spotlights SHALL keep FC5 passing for every Actor, where the ring used by FC5 excludes only the Spotlight_Pool of the Actor under test.
10. THE Spotlight_Pool of an Actor SHALL be visible with at least `minDetailPixels` pixels per Actor in a Frame_Check at 1920×1080.
11. THE Tracking_Spotlights SHALL add no more than the draw calls and triangles that fit in the Frame_Budget at every Quality_Tier.
12. THE Tracking_Spotlights SHALL NOT change any Simulation state.
13. WHERE the optional light cone is drawn, THE Renderer_3D SHALL draw it faint enough that it does not hide the Actor or the street.

### Requirement 9: Colour grading

**User Story:** As a player, I want a cinematic night look with cool shadows and warm lamplight, so that the game does not look like a flat mobile game.

#### Acceptance Criteria

1. WHILE the Quality_Tier is `high` or `medium`, THE Renderer_3D SHALL apply a Colour_Grade as part of the final output pass.
2. THE Colour_Grade SHALL cool the shadows and warm the lamplight.
3. THE Colour_Grade SHALL keep FC5 passing for every Actor.
4. THE Colour_Grade SHALL keep every text colour pair at a contrast of at least 4.5:1 in the HTML HUD and menus.
5. THE Colour_Grade SHALL keep every sprite-to-ring contrast at least 3:1.
6. THE Colour_Grade SHALL add no draw call and no render target beyond the Frame_Budget.
7. WHILE the Quality_Tier is `low`, THE Renderer_3D SHALL either apply a Colour_Grade through a cheap path without a composer or draw no Colour_Grade, as set in the design.
8. THE Colour_Grade SHALL be deterministic: the same input frame SHALL produce the same output frame.

### Requirement 10: Spotlight and grade effect on frame-check rules

**User Story:** As the product owner, I want the frame-check rules to hold after the visual uplift, so that readability is proven in the rendered frame.

#### Acceptance Criteria

1. WHEN `window.__frameCheck.run()` runs at 1536×864 and 1920×1080 at the High tier, THE Frame_Check_Hook SHALL report FC1, FC2, FC3, FC4, FC5 and F4 all passing.
2. WHEN `window.__frameCheck.run()` runs at 1536×864 and 1920×1080 at the Medium tier, THE Frame_Check_Hook SHALL report FC1, FC2, FC3, FC4, FC5 and F4 all passing.
3. WHEN `window.__frameCheck.run()` runs at 1536×864 and 1920×1080 at the Low tier, THE Frame_Check_Hook SHALL report FC1, FC2, FC3, FC4, FC5 and F4 all passing.
4. THE Frame_Check_Hook SHALL count the Tracking_Spotlight pixels as their own class, separate from asphalt.
5. THE Frame_Check_Hook SHALL exclude from the FC5 ring only the Spotlight_Pool of the Actor under test.
6. THE Frame_Check_Hook SHALL count a through-wall Silhouette_Outline pixel as part of its Actor.
7. THE Frame_Check_Hook SHALL classify See_Through_Fade pixels with the class of the building that is faded, not as sky.
8. THE implementing agent SHALL leave the browser Frame_Checks to Claude's gate, and SHALL record in its report that the CPU tests pass and that the browser run is pending.

### Requirement 11: Street detail visibility (F4)

**User Story:** As a player, I want to see lane markings and crosswalks on the streets, so that the streets read as streets.

#### Acceptance Criteria

1. THE Frame_Check_Hook SHALL classify lane-marking pixels and crosswalk pixels so that the `laneMarkingPixels` and `crosswalkPixels` counts are non-zero when those details are visible in the frame.
2. WHEN F4 reports zero lane-marking pixels or zero crosswalk pixels at any Quality_Tier, THE implementing agent SHALL investigate whether the cause is classification, occlusion by treats or lamp pools, or missing geometry, and SHALL report the cause.
3. THE Renderer_3D SHALL draw lane markings and crosswalks so that each is visible in the rendered frame at 1920×1080 and is counted in F4.
4. THE Renderer_3D SHALL keep each of the clean lane-marking pixel count and the clean crosswalk pixel count at or above `minDetailPixels` in the F4 report, at every Quality_Tier.
5. THE Renderer_3D SHALL keep the kerb luminance at least 1.3 times the asphalt luminance in the F4 report, at every Quality_Tier.
6. WHERE Treats sit on the street centreline and hide lane markings, THE Renderer_3D SHALL keep enough lane marking visible between Treats to meet Acceptance Criterion 4.
7. THE existing F4 behaviour for the minimum count scaled by area at other viewport sizes SHALL be kept.

### Requirement 12: Bloom budget and readability of walls and kerbs (FC1, FC2, FC4)

**User Story:** As a player, I want clear walls and kerbs, so that the city shape reads at play zoom.

#### Acceptance Criteria

1. THE Renderer_3D SHALL keep FC1 at or above 2.0 at every Quality_Tier.
2. THE Renderer_3D SHALL keep FC2 at or above 1.3 at every Quality_Tier.
3. THE Renderer_3D SHALL keep FC3 passing at every Quality_Tier.
4. THE Renderer_3D SHALL keep the Bloom_Set at or below 2% of frame pixels at every Quality_Tier, including the Treat and Tracking_Spotlight contribution.
5. THE taller Building_Mesh SHALL raise the wall pixel count in the Frame_Check above the 200-pixel measurement floor with a margin set in the design.
6. THE Frame_Check_Hook SHALL report the wall pixel count and the roof pixel count at every Quality_Tier.

### Requirement 13: Treat geometry and treat bloom (P1)

**User Story:** As a player, I want treats to look like bones without making the frame hazy, so that the maze stays readable and the game runs smoothly on a mid-range laptop.

#### Acceptance Criteria

1. THE Treat SHALL be drawn with between 40 and 60 triangles per bone at play zoom.
2. THE Renderer_3D SHALL keep the Treat shape recognisable as a dog bone at play zoom.
3. THE Treat bloom contribution SHALL be reduced so that the asphalt mean luminance is not lifted above the value that keeps FC1, FC2 and FC5 passing.
4. THE Treats SHALL keep the existing eaten, hidden and respawn behaviour.
5. THE Treat geometry change SHALL free triangle budget that Requirements 4 and 5 use, and the scene budget test SHALL show the saving.
6. THE implementing agent SHALL measure frame time before and after the Treat change in the browser and record both figures in its report, WHERE a browser is available to the implementing agent.
7. THE power-up Pickup SHALL keep its current look.
8. THE Treats SHALL NOT be Shadow_Casters.

### Requirement 14: Drac readability (D1)

**User Story:** As a player, I want Drac to be easy to see from the play camera, so that I can read his shape and avoid him.

#### Acceptance Criteria

1. THE Drac model SHALL use a deeper violet bell than the current bell colour.
2. THE Drac outline SHALL cover the bell.
3. THE Drac hood and cape SHALL be readable from the play camera at 1920×1080.
4. WHEN FC5 runs, THE Drac SHALL cover at least 200 clean pixels at 1920×1080 so that the FC5 result is conclusive.
5. THE Drac SHALL meet the FC5 ratio of 3.0 at every Quality_Tier.
6. THE Drac change SHALL keep the other Actors' models unchanged.

### Requirement 15: Tests, determinism and platform rules

**User Story:** As the product owner, I want every rule tested and the output deterministic, so that the build stays reliable on every platform.

#### Acceptance Criteria

1. THE implementing agent SHALL add a test for every rule in Requirements 1 to 14 that can be checked without a browser.
2. THE Renderer_3D scene builders SHALL give the same output for the same input and the same Seed and SHALL NOT call `Math.random()`.
3. THE Renderer_3D SHALL use the existing seeded PRNG for every random choice in the new code.
4. WHEN any task is completed, THE implementing agent SHALL have `npm test` and `npx tsc --noEmit` passing.
5. WHEN a dependency changes, THE implementing agent SHALL keep `npm ci` passing in the Docker image before the change is committed.
6. THE new code SHALL contain no OS-specific path or shell syntax.
7. THE new dependencies, if any, SHALL be pinned to exact versions.
8. THE Renderer_3D SHALL produce no console error during a full round.
9. THE implementing agent SHALL NOT edit `docs/kiro-usage-log.md`.
10. THE implementing agent SHALL NOT start or stop the dev server on port 5173.
11. THE Simulation, the planner, the MCP server, the controls and the Renderer_2D SHALL be unchanged by this spec.
12. THE new modules SHALL keep each file at or under about 300 lines.

### Requirement 16: Priority order and staged delivery

**User Story:** As the product owner, I want the most visible work to land first, so that credits spent are never wasted if they run short.

#### Acceptance Criteria

1. THE implementing agent SHALL deliver the work in this order: the P1 bone and bloom-proxy saving (Requirements 13.1 to 13.5), then soft shadows (Requirement 2), then castle silhouettes, heights, see-through fade and outlines (Requirements 3 to 6), then facade detail (Requirement 7), then Tracking_Spotlights (Requirement 8), then Colour_Grade (Requirement 9), then D1 (Requirement 14). Forest approved moving the P1 bone saving to the front.
2. WHEN a step in the order completes, THE implementing agent SHALL have the tests of that step and of every earlier step passing.
3. WHEN a step in the order cannot meet the Frame_Budget, THE implementing agent SHALL stop and report instead of dropping a lower-priority requirement silently.
4. THE implementing agent SHALL keep the game playable at every step.

## Resolved Questions (Forest approved, via Claude)

Forest approved the design's proposed default for every question below, items 1 to 15. They are resolved. Item 9 is approved as the P1-first order. Item 8 is approved with the rule that the camera tilt follows the code: 35° from vertical, which is a 55° pitch from horizontal.

1. **Roof_Style mix.** What share of buildings gets each Roof_Style (gable, hip, parapet, turret, spire)? What is the large-footprint threshold for turrets, and what share of the tallest buildings gets a spire or a bell tower? Requirement 4 leaves these numbers to the design.
2. **Roof_Triangle_Allowance by tier.** The clarify answer fixes about 60,000 extra roof triangles, scaled by tier. The exact Medium and Low figures are not set.
3. **See_Through_Fade strength.** What fraction of pixels the dithered discard removes at full fade, and how long the fade takes, are not set.
4. **Frightened cyan.** The exact hex of the frightened cyan for spotlights and outlines is not set. The design may reuse the existing frightened colour.
5. **Colour_Grade at Low.** Whether Low gets a cheap grade or none is open (Requirement 9.7).
6. **Shadow_Map resolution and softness.** The Shadow_Map size and PCF radius are not set. The design proposes values within the Frame_Budget.
7. **Light cone.** Whether the optional faint light cone above each Actor is drawn at all is open (Requirement 8.13).
8. **Camera fit to the Slab_Footprint.** Whether the new fit changes the visible zoom enough to need Forest's approval is open. Requirement 3.7 applies it only if the readability tests hold. Approved: slab fit first, roof-fit fallback. The camera tilt stays as in the code (35° from vertical, 55° pitch).
9. **P1 first (approved).** The design's budget shows the shadow pass does not fit at High (264,724 triangles against the 250,000 cap) until the P1 bone saving lands. Forest approved moving P1 (Requirements 13.1 to 13.5) to the front, so Requirement 16.1 now starts with it. The budget gates still stop and report if a cap is hit (Requirement 16.3). Caps are never raised.
10. **Vignette folded into the grade pass.** Saves one draw call at High and Medium. See the design.
11. **Spotlight pools share the ground-disc mesh.** Saves a draw call. See the design.
12. **Lane marking width.** Whether a 2.0 m dash replaces the 0.6 m dash, only if the browser check confirms the width is the F4 cause. See the design.
13. **Visible-zone rule (Requirement 5.10).** The design proposes at least 200 visible pixels per Actor and 80% of its Corridor_Zone sample points showing a street class.
14. **Drac numbers (Requirement 14).** The design proposes bell radius ×1.4, hue 255° to 285°, saturation at least 0.65, at least 260 clean pixels at 1920×1080.
15. **Wall pixel margin (Requirement 12.5).** The design proposes 5 times the 200-pixel floor.
