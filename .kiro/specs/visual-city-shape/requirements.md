# Requirements Document

## Introduction

This is Spec B of the visual overhaul. Spec A (`visual-pipeline-characters`) delivered the render pipeline, quality tiers, rebuilt actors and baked lighting. This spec replaces the synthetic city around the maze with a real one.

The spec covers four things:

1. Real OpenStreetMap buildings, parks and plazas, cached beside the street preset and drawn as merged, stylised geometry.
2. A diorama slab that follows the neighbourhood's real outline, with fog beyond it and a camera that frames it.
3. Streets drawn as streets: asphalt, kerbs, sidewalks, dashed lane markings, crosswalks and gaslamps, with the neon lane strips removed.
4. A new Environment value band that replaces Spec A's Environment_Value_Band, so that walls are clearly visible and no surface has a lavender cast.

Spec A's bloom tests passed while the browser frame was washed out. Every visual requirement here therefore names a measurement on a rendered frame (a Frame_Check) that Claude's browser gate can run, in addition to CPU checks on scene data.

Out of scope: actor models (Drac readability is the next spec), the simulation, the planner, the MCP server, controls, the 2D fallback, sound, new screens and other engines. Wolfy stays `#bd7f40`. This spec does not change any Actor.

## Glossary

- **Renderer_3D**: The Three.js WebGL renderer in `game/render3d/`.
- **Renderer_2D**: The 2D canvas fallback renderer. It is not changed by this spec.
- **Gaslamp_Stage**: The built-in Gaslamp preset neighbourhood.
- **Stage**: A neighbourhood from which a maze is built. It has a stable neighbourhood ID.
- **Fetch_Script**: The existing `npm run fetch:preset` path (`maze/scripts/fetch-preset.ts`, `maze/scripts/env.ts`, `OVERPASS_ENDPOINT`).
- **Buildings_File**: The cached file `maze/presets/<id>.buildings.json`. It holds building footprints, parks, grass and plazas for one Stage.
- **Street_Preset**: The existing cached street file `maze/presets/<id>.json` (for Gaslamp, `gaslamp.json`).
- **Building_Footprint**: A closed polygon from an OSM `way["building"]`, with optional `height` and `building:levels` tags.
- **Green_Area**: A closed polygon from an OSM `leisure=park` or `landuse=grass` way.
- **Plaza_Area**: A closed polygon from an OSM `leisure=plaza` way.
- **Street_Corridor**: The area covered by a street's carriageway, kerbs and sidewalks in the maze.
- **Building_Mesh**: The merged geometry of all extruded Building_Footprints of a Stage.
- **Wall_Segment**: One straight wall face of an extruded Building_Footprint, between two adjacent footprint vertices.
- **Roof_Cap**: The top face of a building plus its lighter roof edge.
- **Gaslamp_Palette**: The base colours for the Environment: warm brick, cream stucco and dark wood trim, at low saturation.
- **Slab**: The raised diorama plate under the maze and the buildings.
- **Slab_Outline**: The concave hull of the maze streets and the Building_Footprints, grown by the Slab_Margin.
- **Slab_Margin**: A distance of 15 to 25 m between the streets and footprints and the Slab_Outline.
- **Slab_Side**: The visible vertical side of the Slab, 4 m thick, drawn as soil and stone.
- **Fog_Beyond_Slab**: Distance fog that fades the scene outside the Slab_Outline into the night sky colour.
- **Kerb**: A raised strip between asphalt and sidewalk.
- **Sidewalk**: The paved strip between a Kerb and the buildings or Green_Areas.
- **Lane_Marking**: A dashed line along the centre of a street.
- **Crosswalk**: A set of painted stripes across a street at a junction.
- **Neon_Lane_Strip**: The existing glowing edge mesh along the streets (`glow` material, `EDGE_GLOW_3D`).
- **Tree**: An instanced, rounded, low-poly tree.
- **Environment**: The static scene: Slab, streets, Kerbs, Sidewalks, buildings, Green_Areas, Plaza_Areas, Trees and gaslamp posts. It excludes Actors, pickups and effects.
- **Actor**: Woody or one of the four Monsters.
- **Bloom_Set**: The objects the Selective_Bloom pass brightens, as defined by Spec A.
- **Baked_Lighting**: Ambient occlusion and lamp light written into the vertex colours of Environment meshes when the scene is built.
- **Quality_Tier**: One of `high`, `medium` or `low`.
- **Frame_Budget**: At most 80 draw calls and at most 250,000 triangles per frame on the Gaslamp_Stage with Woody, four Monsters, all pickups and the Actor_Discs present, counting every render pass, including the second scene render of the GTAO pass. The caps are fixed.
- **Bundle_Budget**: 250 KB gzip for all built JavaScript summed over all chunks. The measurement at the start of this spec is 229.7 KB.
- **Triangle_Lever_Order**: The order in which triangle savings are taken: first simpler facades (flat roofs, at most 12 triangles per Wall_Segment), then fewer Trees, then dropping footprints.
- **Triangle_Split**: The per-tier count of triangles for buildings, streets, Slab, Trees and Actors.
- **Test_Viewports**: The viewports used by the render tests: the three existing ones plus 1536×864 and 1920×1080.
- **Frame_Check**: A measurement on a rendered browser frame (screenshot) at 1536×864 or 1920×1080, with the HUD hidden, run by Claude's browser gate.
- **Frame_Luminance**: The relative luminance of a rendered frame pixel, computed from the sRGB frame after tone mapping.
- **Ground_Luminance**: The mean Frame_Luminance of asphalt pixels (street surface without Lane_Markings, Crosswalks or Lamp_Pools) in a Frame_Check.
- **Wall_Luminance**: The mean Frame_Luminance of wall pixels in a Frame_Check.
- **Kerb_Luminance**: The mean Frame_Luminance of Kerb pixels in a Frame_Check.
- **Outer_Ring**: The band of frame pixels within 2% of the frame width or height of the frame border.
- **Greyscale_Test**: The Spec A render test that converts a frame to luminance and compares each Actor with the Ground_Ring around it.
- **Luminance_Ratio**: (mean Actor luminance + 0.05) divided by (mean Ground_Ring luminance + 0.05), as defined by Spec A.
- **Environment_Value_Band_B**: The value band of Requirement 10. It replaces Spec A's Environment_Value_Band.
- **Reduce_Motion**: The shared setting in `game/settings/reduce-motion.ts`.
- **Seed**: The Stage's deterministic seed used by the existing maze and scene code.

## Requirements

### Requirement 1: Building data fetch and cache

**User Story:** As a developer, I want building footprints fetched once and cached beside the street preset, so that the game and the tests never touch the network.

#### Acceptance Criteria

1. WHEN `npm run fetch:preset` runs for a Stage, THE Fetch_Script SHALL send one additional Overpass query, after the street query, for `way["building"]`, `leisure=park`, `landuse=grass` and `leisure=plaza` inside the Stage bounding box, returning geometry and the `height` and `building:levels` tags.
2. WHEN the building query succeeds, THE Fetch_Script SHALL write only `maze/presets/<id>.buildings.json`.
3. THE Fetch_Script SHALL leave `maze/presets/gaslamp.json` byte-for-byte unchanged.
4. THE Buildings_File SHALL carry the attribution "© OpenStreetMap contributors" and the ODbL licence reference, in the same form as the Street_Preset.
5. THE Buildings_File SHALL store each polygon in the same local metre coordinate system as the Street_Preset of the same Stage.
6. THE Buildings_File SHALL list its entries in a stable order, so that the same Overpass response always produces a byte-identical file.
7. IF the building query fails or times out, THEN THE Fetch_Script SHALL report the error, leave any existing Buildings_File unchanged and exit with a non-zero code.
8. THE Fetch_Script SHALL use the existing `OVERPASS_ENDPOINT` setting and the existing request headers and rate-limit behaviour.
9. THE Fetch_Script tests SHALL run against a recorded fixture response and SHALL make no network call.
10. THE implementing agent SHALL NOT run the network fetch. Claude runs the fetch once and commits the resulting Buildings_File.
11. THE Renderer_3D and all tests SHALL read only the cached Buildings_File and SHALL make no Overpass call at run time.

### Requirement 2: Building data loading and validation

**User Story:** As a developer, I want the building data loaded with the Stage and validated, so that bad data never reaches the renderer.

#### Acceptance Criteria

1. WHEN a Stage is loaded, THE Renderer_3D data loader SHALL read the Buildings_File of that Stage as JSON, outside the JavaScript bundle.
2. THE Bundle_Budget SHALL hold with the Buildings_File excluded from bundled JavaScript.
3. WHEN the loader reads a Building_Footprint, THE loader SHALL drop the footprint if it has fewer than 3 distinct vertices, a zero or self-intersecting area, or a footprint area below 12 m².
4. WHEN the loader reads a Building_Footprint with a `height` tag, THE loader SHALL use that height in metres.
5. WHEN the loader reads a Building_Footprint with no `height` tag and a `building:levels` tag, THE loader SHALL use 3.5 m per level.
6. WHEN the loader reads a Building_Footprint with neither tag, THE loader SHALL assign a height from the Seed and the footprint's index, within 8 m and 18 m.
7. IF the Buildings_File for a Stage is missing or fails validation, THEN THE Renderer_3D SHALL draw the Stage with streets, Slab and Trees only, and SHALL log no console error.
8. THE loader SHALL return the same output for the same Buildings_File and Seed on every run.

### Requirement 3: Footprint clipping against streets

**User Story:** As a player, I want no building to cover a street, so that I can always see where I can run.

#### Acceptance Criteria

1. WHEN a Building_Footprint overlaps a Street_Corridor, THE Renderer_3D footprint stage SHALL clip the footprint to the part outside every Street_Corridor.
2. IF the clipped footprint area is below 12 m² or below 40% of the original area, THEN THE Renderer_3D footprint stage SHALL drop the footprint.
3. THE Renderer_3D footprint stage SHALL leave no Building_Footprint vertex inside any Street_Corridor.
4. THE Renderer_3D footprint stage SHALL produce the same clipped footprints for the same inputs and Seed on every run.
5. THE Renderer_3D footprint stage SHALL treat Green_Areas and Plaza_Areas with the same clipping against Street_Corridors.
6. THE footprint tests SHALL run on the real Gaslamp footprints and SHALL assert that no output footprint intersects a Street_Corridor.

### Requirement 4: Building geometry and heights

**User Story:** As a player, I want buildings with believable heights that never hide a street, so that the city looks real and the maze stays readable.

#### Acceptance Criteria

1. THE Renderer_3D SHALL extrude each remaining Building_Footprint into walls and a Roof_Cap.
2. THE Renderer_3D SHALL scale building heights so that no building hides any street segment from the play camera, and SHALL keep the relative height order of the buildings.
3. THE `render-3d-readability` occlusion tests SHALL run against the real Gaslamp Building_Footprints and the real play camera, at every Test_Viewport.
4. THE Renderer_3D SHALL draw each Wall_Segment with at most 12 triangles.
5. THE Renderer_3D SHALL draw each Roof_Cap as a flat cap with a lighter roof edge.
6. THE Renderer_3D SHALL merge all Building_Footprints of a Stage into one Building_Mesh per material, so that the building draw calls stay constant when the building count grows.
7. THE Renderer_3D SHALL use smooth vertex normals and a bevel or soft edge on Roof_Cap edges and building corners that does not exceed the 12 triangle limit of Requirement 4.4.
8. THE Renderer_3D SHALL write Baked_Lighting into the vertex colours of the Building_Mesh, with a top-to-bottom gradient that is lighter at the roof and darker at the base.

### Requirement 5: Building facades and colour

**User Story:** As a player, I want facades with brick, stucco, wood trim and windows, so that the buildings look like a real, lit old town.

#### Acceptance Criteria

1. THE Renderer_3D SHALL colour each building from the Gaslamp_Palette, choosing warm brick, cream stucco or dark wood trim deterministically from the Seed and the footprint index.
2. THE Renderer_3D SHALL draw a window grid on every Wall_Segment, with a lighter Roof_Cap and roof edge.
3. THE Renderer_3D SHALL draw lit windows on a deterministic subset of windows, chosen from the Seed.
4. WHERE a building's footprint area is below 40 m², THE Renderer_3D SHALL omit lit windows on that building.
5. WHEN a Wall_Segment faces the play camera, THE Renderer_3D SHALL light that wall with the key light so that its Wall_Luminance meets Requirement 10.
6. THE Renderer_3D SHALL use no photographic texture on buildings.
7. WHERE the Quality_Tier is `low`, THE Renderer_3D SHALL omit the lit-window texture and keep the building walls, Roof_Caps and Baked_Lighting.

### Requirement 6: Slab shape and edge

**User Story:** As a player, I want the map to sit on a plate that follows the real neighbourhood outline, so that it reads as a real place and not a square.

#### Acceptance Criteria

1. THE Renderer_3D SHALL build the Slab_Outline as the concave hull of all maze street points and all remaining Building_Footprint vertices, grown outward by a Slab_Margin that is a single value between 15 m and 25 m.
2. THE Renderer_3D SHALL draw the Slab as a raised plate whose top follows the Slab_Outline.
3. THE Renderer_3D SHALL give the Slab a bevelled top edge.
4. THE Renderer_3D SHALL give the Slab a Slab_Side 4 m thick, drawn in soil and stone colours from the Gaslamp_Palette with a vertex-colour gradient.
5. THE Slab_Outline SHALL contain every street point and every building vertex.
6. THE Slab_Outline SHALL be a simple polygon with no self-intersection.
7. THE Slab_Outline SHALL differ from the axis-aligned bounding rectangle of the Stage, in that the outline's area is at most 92% of the bounding rectangle's area on the Gaslamp_Stage.
8. THE Slab_Outline SHALL be the same for the same Stage and Seed on every run.
9. WHILE the Quality_Tier is `low`, `medium` or `high`, THE Renderer_3D SHALL draw the Slab with its bevelled edge and Slab_Side.
10. IF the Stage has no Buildings_File, THEN THE Renderer_3D SHALL build the Slab_Outline from the street points alone with the same Slab_Margin.

### Requirement 7: Fog and frame edge

**User Story:** As a player, I want the world to fade into the night beyond the diorama, so that no square edge shows anywhere.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw Fog_Beyond_Slab that fades the area outside the Slab_Outline into the night sky colour.
2. WHEN a Frame_Check renders the Gaslamp_Stage at 1536×864 and at 1920×1080, THE Outer_Ring SHALL contain only fog or sky colour.
3. WHEN a Frame_Check renders the Gaslamp_Stage at 1536×864 and at 1920×1080, THE Outer_Ring SHALL contain no straight slab edge touching the frame border.
4. THE Renderer_3D SHALL draw no square or rectangular ground plate beyond the Slab_Outline.
5. THE Renderer_3D SHALL keep the fog from hiding any street, Actor or pickup inside the Slab_Outline.

### Requirement 8: Camera framing

**User Story:** As a player, I want the whole slab in view with room for the HUD, so that I can see the entire maze.

#### Acceptance Criteria

1. THE Renderer_3D camera SHALL frame the Slab_Outline, so that every point of the Slab_Outline lies inside the view with the existing margins and the HUD band, at every Test_Viewport.
2. THE Renderer_3D camera SHALL keep the play-camera pitch of 35° from vertical.
3. WHEN the Stage changes, THE Renderer_3D camera SHALL reframe to the new Slab_Outline.
4. THE camera tests SHALL assert that every street point lies inside the view and outside the HUD band at every Test_Viewport.

### Requirement 9: Streets drawn as streets

**User Story:** As a player, I want streets that look like real streets, so that the maze edges read from the street itself.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw each street with an asphalt surface, a Kerb on each side and a Sidewalk outside each Kerb.
2. THE Renderer_3D SHALL draw a dashed Lane_Marking along the centre of each street segment longer than 12 m.
3. THE Renderer_3D SHALL draw a Crosswalk on each street arm at each junction where the arm is at least 12 m long.
4. THE Renderer_3D SHALL draw a gaslamp at each junction, and SHALL keep the existing gaslamp placement and Lamp_Pool behaviour.
5. THE Renderer_3D SHALL remove the Neon_Lane_Strip mesh, the `glow` edge material and the `EDGE_GLOW_3D` use from the street drawing.
6. THE Renderer_3D SHALL draw the maze edges only through Kerb and asphalt value contrast.
7. THE Renderer_3D SHALL write Baked_Lighting, with lamp light and ambient occlusion, into the vertex colours of the street, Kerb and Sidewalk meshes.
8. WHEN a Frame_Check renders the Gaslamp_Stage at 1536×864 and at 1920×1080, THE Kerb_Luminance SHALL be at least 1.3 times the Ground_Luminance.
9. WHERE the Quality_Tier is `low`, THE Renderer_3D SHALL keep Kerbs, Sidewalks, Crosswalks and the Slab edge, and MAY omit Trees.
10. THE Renderer_3D SHALL keep Kerbs, Sidewalks, Crosswalks, buildings and the Slab edge on every Quality_Tier.

### Requirement 10: Environment value band

**User Story:** As a player, I want visible walls and a calm ground with Actors on top, so that the city looks lit and I can still see Woody and the Monsters first.

#### Acceptance Criteria

1. THE Environment_Value_Band_B SHALL replace Spec A's Environment_Value_Band, and THE Spec A contrast and greyscale tests SHALL be updated to the Environment_Value_Band_B instead of being bypassed.
2. WHEN a Frame_Check renders the Gaslamp_Stage at 1536×864 and at 1920×1080, THE Wall_Luminance SHALL be at least 2 times the Ground_Luminance.
3. THE Environment_Value_Band_B SHALL set the target Ground_Luminance (asphalt) to 0.02 to 0.04, Kerb and Sidewalk luminance to 0.04 to 0.08, wall luminance to 0.08 to 0.16, and Roof_Cap luminance to 0.08 to 0.18, measured as relative luminance of the shaded colour under the key light in the CPU scene model. The lower wall bound of 0.08 is twice the upper asphalt bound of 0.04, so Requirement 10.2 holds at the band edges too.
4. THE Environment_Value_Band_B SHALL keep the Environment's HSL saturation at or below 0.40.
5. THE Renderer_3D SHALL take every Environment base colour from the Gaslamp_Palette.
6. THE Renderer_3D SHALL give the ground, the walls and the roofs a hue outside the range 240° to 300°, so that no lavender or violet cast remains.
7. THE Renderer_3D SHALL keep the Actors as the brightest band, so that the mean luminance of each Actor in a Frame_Check exceeds the 95th percentile luminance of the Environment pixels around the Actor.
8. WHEN the Greyscale_Test renders the Gaslamp_Stage with buildings present, THE Greyscale_Test SHALL find a Luminance_Ratio of at least 3:1 for each Actor against the ground around that Actor.
9. THE Greyscale_Test SHALL run at 1536×864 and at 1920×1080.
10. THE Environment_Value_Band_B numbers SHALL be named constants in one module, so that Forest can tune them after playing.

### Requirement 11: Bloom stays small

**User Story:** As a player, I want glow only on small bright things, so that the frame never washes out.

#### Acceptance Criteria

1. THE Renderer_3D SHALL keep asphalt, walls, Kerbs, Sidewalks, the Slab, Green_Areas and Plaza_Areas out of the Bloom_Set.
2. THE Renderer_3D MAY keep lit windows in the Bloom_Set at a reduced emissive intensity.
3. WHEN a Frame_Check renders the Gaslamp_Stage at 1536×864 and at 1920×1080, THE Bloom_Set pixels SHALL cover at most 2% of the frame pixels.
4. THE Bloom_Set tests SHALL assert, on the scene data, that no Environment mesh other than the lit-window mesh is in the Bloom_Set.
5. THE Renderer_3D SHALL keep the bloom strength and the existing Actor_Disc and Lamp_Pool exclusions from Spec A.

### Requirement 12: Parks, plazas and trees

**User Story:** As a player, I want green spaces and trees along the streets, so that the city feels alive.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw each Green_Area as a soft green surface and each Plaza_Area as a pale paved surface, both from the Gaslamp_Palette, with Baked_Lighting.
2. THE Renderer_3D SHALL draw Trees as one instanced mesh with rounded low-poly crowns.
3. THE Renderer_3D SHALL place Trees along streets wider than the narrowest street class, and inside Green_Areas, at positions chosen deterministically from the Seed.
4. THE Renderer_3D SHALL place no Tree inside a Street_Corridor or inside a Building_Footprint.
5. THE Renderer_3D SHALL draw all Trees in no more than 2 draw calls, whatever the tree count.
6. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw Trees without sway.
7. WHERE the Quality_Tier is `low`, THE Renderer_3D MAY omit Trees.
8. IF the Stage has no Buildings_File, THEN THE Renderer_3D SHALL still draw Trees along the streets.

### Requirement 13: Stage without building data

**User Story:** As a player, I want a Stage without building data to still look finished, so that any address I enter works.

#### Acceptance Criteria

1. IF the Stage has no Buildings_File, THEN THE Renderer_3D SHALL draw the streets, the Slab and Trees only.
2. THE Renderer_3D SHALL remove the synthetic grid building code in `game/render3d/buildings.ts` and the synthetic parts of `game/render3d/footprints.ts`.
3. THE Renderer_3D SHALL draw no synthetic building for any Stage.
4. THE `render-3d-readability` occlusion tests SHALL move to the real Building_Footprints, and THE tests that asserted on synthetic footprints SHALL be removed or rewritten.
5. IF the Buildings_File fails validation, THEN THE Renderer_3D SHALL behave as in Requirement 13.1 and SHALL log no console error.

### Requirement 14: Frame budget at every tier

**User Story:** As a player on an integrated GPU, I want the new city to cost no more than the budget, so that the game stays smooth.

#### Acceptance Criteria

1. THE Renderer_3D SHALL stay within the Frame_Budget at the `high`, `medium` and `low` Quality_Tiers, counting every render pass, including the second scene render of the GTAO pass.
2. IF the Gaslamp_Stage exceeds the Frame_Budget, THEN THE implementing agent SHALL take savings in the Triangle_Lever_Order.
3. IF the Frame_Budget still cannot be met after the full Triangle_Lever_Order, THEN THE implementing agent SHALL stop and report, and SHALL NOT raise the draw call cap or the triangle cap.
4. THE Renderer_3D SHALL keep the Intel UHD 630 within the Frame_Budget, using the same caps as for every other GPU.
5. THE budget test SHALL run on the Gaslamp_Stage with Woody, four Monsters, all pickups and the Actor_Discs, at every Quality_Tier.
6. THE Renderer_3D SHALL keep the building, Tree and Slab draw call counts constant when the building count or Tree count grows.

### Requirement 15: Triangle split measurement

**User Story:** As the product owner, I want to know where the triangles go, so that I can decide how to spend the budget.

#### Acceptance Criteria

1. THE implementation plan SHALL include a task that measures the Triangle_Split on the Gaslamp_Stage at each Quality_Tier, counting buildings, streets (including Kerbs, Sidewalks, markings and Crosswalks), Slab, Trees and Actors, including the GTAO second render.
2. THE measurement task SHALL record the Triangle_Split and the draw calls per category in the design document's Measured results section.
3. THE measurement task SHALL change no Actor geometry.

### Requirement 16: Bundle budget

**User Story:** As a developer, I want the new code to fit the bundle budget, so that the load stays fast.

#### Acceptance Criteria

1. THE build SHALL keep the sum of all built JavaScript at or below the Bundle_Budget of 250 KB gzip, measured with `npm run check:bundle`.
2. THE implementing agent SHALL record the measured size in the design document's Measured results section.
3. IF the build exceeds the Bundle_Budget, THEN THE implementing agent SHALL stop and report, and SHALL NOT raise the budget.

### Requirement 17: Determinism and motion

**User Story:** As a developer, I want the same city for the same seed, so that tests and players see the same result.

#### Acceptance Criteria

1. THE Renderer_3D scene-building code SHALL use no `Math.random`, and SHALL draw all random choices from the seeded PRNG.
2. THE Renderer_3D SHALL produce the same Building_Mesh, Slab, Tree positions, Green_Areas and Baked_Lighting for the same Stage and Seed.
3. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw gaslamp flicker, Tree sway and any new Environment animation as static.
4. THE existing no-random scan over `game/render3d` SHALL cover all new files.

### Requirement 18: Frame checks and test viewports

**User Story:** As the product owner, I want each visual rule checkable in a real browser frame, so that a passing CPU test can't hide a washed-out screen.

#### Acceptance Criteria

1. THE Test_Viewports SHALL include 1536×864 and 1920×1080 in addition to the three existing viewports.
2. THE Frame_Checks SHALL be defined for: Wall_Luminance at least 2 times Ground_Luminance (Requirement 10.2), Kerb_Luminance at least 1.3 times Ground_Luminance (Requirement 9.8), Outer_Ring free of slab edge (Requirements 7.2 and 7.3), Bloom_Set at most 2% of frame pixels (Requirement 11.3), and Actor Luminance_Ratio at least 3:1 (Requirement 10.8).
3. THE implementing agent SHALL provide a script or document that states how each Frame_Check is measured, including which pixels count as asphalt, wall, Kerb and Bloom_Set.
4. THE CPU tests SHALL still check the same rules on the scene data, in addition to the Frame_Checks.
5. THE implementing agent SHALL NOT start or stop the dev server on port 5173.

### Requirement 19: Scope guard and attribution

**User Story:** As the product owner, I want this spec to touch only the environment, so that the game rules and the Actors stay as approved.

#### Acceptance Criteria

1. THE implementation SHALL make no change to the simulation, the planner, the MCP server, the controls, Renderer_2D or any Actor model or Actor colour, including Wolfy's `#bd7f40`.
2. THE game SHALL show "© OpenStreetMap contributors" visibly in the game and in the README, and the README SHALL record the building data as ODbL-derived.
3. THE Fetch_Script SHALL respect the OSM and Overpass usage policies, with the result cached in the repository.
4. THE game SHALL make no Overpass or other external network request for building data at run time. The only request is a same-origin fetch of the static Buildings_File shipped with the game.
5. THE implementation SHALL change no file under `/.kiro` other than this spec's own documents.

### Requirement 20: Completion gate

**User Story:** As the product owner, I want every task checked by the full test suite and the type checker, so that no task leaves errors behind.

#### Acceptance Criteria

1. WHEN a task is marked done, THE implementing agent SHALL have run `npm test` and `npx tsc --noEmit` with both passing.
2. THE implementing agent SHALL leave no new TypeScript error in any file.
3. THE implementing agent SHALL write every new gameplay or rendering rule with a test.
4. THE npm scripts and the code SHALL use no OS-specific path or shell syntax.
5. IF a new dependency is added, THEN THE implementing agent SHALL pin its exact version and confirm a clean `npm ci` in Docker before the change is committed.

## Open Questions for Forest

Questions 1 to 15 were closed by Forest on 2026-11-14. The full list with resolutions is in `design.md`. The six questions that touch the requirements text are closed as proposed:

1. **Value-band numbers** (Requirement 10.3 and 10.4): closed. Asphalt 0.02 to 0.04, Kerb and Sidewalk 0.04 to 0.08, walls 0.08 to 0.16 (raised from 0.06 so that walls stay at least 2 times asphalt at the band edges), roofs 0.08 to 0.18, saturation at most 0.40.
2. **Parks and Plaza surfaces** (Requirement 12.1): closed as proposed, colours from the Gaslamp_Palette.
3. **Tree density** (Requirement 12.3): closed as proposed. The Triangle_Lever_Order reduces Trees first if the budget is tight.
4. **Footprint drop threshold** (Requirement 3.2): closed as proposed, 40% of the area or 12 m².
5. **Unknown-height buildings** (Requirement 2.6): closed as proposed, a seeded height of 8 m to 18 m.
6. **Slab_Margin value** (Requirement 6.1): closed as proposed, 20 m.
