# Requirements Document

## Introduction

This is Spec A of the visual overhaul (`docs/spec-inputs/visual-overhaul_input_2026.11.14.1245.md`). Spec B, `visual-city-shape`, follows it. The game rules stay as they are. The look moves from the classic arcade maze to a crisp, smooth 2026 stylized night diorama. Nothing on screen should read as the classic arcade maze.

Spec A covers six things:

- A post-processing render pipeline for Renderer_3D: ambient occlusion, selective bloom, hardware multisample anti-aliasing (MSAA), ACES filmic tone mapping and sRGB output, with automatic quality tiers.
- Rebuilt, outlined, toon-shaded characters: Woody, Wolfy, Drac, Mummie and Franky, in all forms.
- New pickups: dog-bone treats and glowing jack-o'-lanterns, replacing the dot-like treats and the existing power-up pumpkins.
- The lighting that goes with the pipeline: a moon key light, a hemisphere fill and warm lamp pools, with ambient occlusion and the lamp pools baked into the static environment's vertex colours.
- A visibility hierarchy taken from the reference games League of Legends, Wild Rift and Dota 2: the environment is the quietest layer and the characters stand out from it, with a Fresnel rim light on every Actor.
- Readability tests that check the hierarchy: a greyscale luminance test and a silhouette distinctness test.

Spec B owns the street restyle (asphalt, kerbs, lane markings, crosswalks and the removal of neon lane strips), real OSM buildings and the non-square ground slab. Spec A removes the neon lane look only where it directly conflicts with the new pipeline. Requirement 15 states that rule and its outcome.

Scope boundaries:

- No changes to the simulation, the planner, the MCP server, the controls or Renderer_2D.
- The pickup behaviour and the events that remove an eaten pickup stay unchanged.
- No `Math.random` anywhere in the new code. Reduce_Motion is respected.
- Every requirement has at least one test. No task of this spec is optional.

Replaced limits. This spec replaces three earlier limits with the Frame_Budget below. Forest ratified the Frame_Budget (80 draw calls, 250,000 triangles) on 2026-11-14 at 12:28 to 12:29:

- the 40 draw call and 120,000 triangle limits in `tests/game/render3d/scene-budget.test.ts` and `tests/game/render3d/scene-update.test.ts`;
- the same limits in `render-3d-readability` Requirement 8.1 and its Glossary entry Frame_Budget;
- the per-form limits of 4 meshes and 1,500 triangles in the Drac, Franky and Mummie tests, replaced by Actor_Triangle_Cap.

## Glossary

- **Renderer_3D**: The Three.js WebGL renderer in `game/render3d/`, with the HUD drawn on the overlay 2D canvas.
- **Renderer_2D**: The 2D canvas fallback renderer. It is not changed by this spec.
- **Pipeline**: The EffectComposer chain used by Renderer_3D: RenderPass, GTAOPass, Selective_Bloom, OutputPass, with 4-sample MSAA render targets in place of a post-process anti-aliasing pass.
- **Selective_Bloom**: A bloom pass that brightens only objects in the Bloom_Set.
- **Bloom_Set**: Lamp heads (lamp glow), lit windows, glowing eyes, Franky's spark, power-up jack-o'-lanterns (carved faces) and treats at half emissive intensity. Actor_Discs and Lamp_Pools are not in the Bloom_Set.
- **Quality_Tier**: One of `high`, `medium` or `low`.
- **High_Tier**: All Pipeline passes at full resolution.
- **Medium_Tier**: The Pipeline without the GTAOPass, with Selective_Bloom at half resolution.
- **Low_Tier**: No EffectComposer. The scene is rendered directly with ACES filmic tone mapping and sRGB output.
- **Tier_Probe**: The measurement of frame times during the first 2 seconds of a round.
- **Tier_Selector**: A pure function that maps the Tier_Probe frame times to a Quality_Tier.
- **Quality_Override**: The URL query parameter `?quality=high|medium|low`.
- **Pixel_Ratio**: The WebGL buffer ratio, equal to the device pixel ratio capped at 2.
- **Actor**: Woody or one of the four Monsters (Wolfy, Drac, Mummie, Franky).
- **Form**: One of the three looks of a Monster: active, frightened or den. Woody has one Form.
- **Outline**: A dark inverted-hull shell around an Actor, merged per Actor, with a screen width of 2 to 3 CSS pixels.
- **Toon_Material**: A `MeshToonMaterial` with a gradient map of 3 or 4 bands.
- **Actor_Triangle_Cap**: At most 4,000 triangles for one Actor in one Form, including its Outline.
- **Frame_Budget**: At most 80 draw calls and at most 250,000 triangles per frame on the Gaslamp Stage with Woody, four Monsters, all pickups and the Actor_Discs present, counting every Pipeline pass.
- **Bundle_Budget**: 250 KB gzip for all built JavaScript summed over all chunks.
- **Asphalt_Colour**: The rendered colour of the street surface in the Gaslamp Stage under the key light.
- **Contrast_Ratio**: The WCAG relative-luminance contrast ratio.
- **Reduce_Motion**: The shared setting in `game/settings/reduce-motion.ts`.
- **Treat**: An edible pickup. Treats are drawn as Bone_Treats.
- **Bone_Treat**: A small 3D dog-bone object: a rounded shaft with a knob at each end, in bone white with a warm emissive tint.
- **Power_Up_Pumpkin**: A power-up pickup drawn as a glowing jack-o'-lantern: a ribbed pumpkin body, a stem and a carved face lit from inside.
- **Hover_Offset**: A vertical offset of a pickup above the street, with a gentle bob.
- **Pickup_Removal**: The existing rule in `game/render3d/pickups.ts` that a pickup marked eaten or taken in Game_State is not drawn.
- **Readability_Rules**: The occlusion, contrast and character-size rules of `render-3d-readability`.
- **Test_Viewports**: The viewports used by the render tests: the three existing ones plus 1536×864 and 1920×1080.
- **Gaslamp_Stage**: The built-in Gaslamp preset neighbourhood.
- **Render_Stats**: The `stats` property of Renderer_3D, with `drawCalls` and `triangles` for the last frame.
- **Lamp_Pool**: A warm emissive ground decal under a gaslamp, drawn without shadow maps.
- **Neon_Lane_Strip**: The existing glowing edge mesh along the streets (`glow` material, `EDGE_GLOW_3D`).
- **Reference_Machine**: Forest's 15-inch 1080p laptop.
- **Environment**: The static scene: ground, streets, buildings, kerbs and gaslamp posts. It excludes Actors, pickups and effects.
- **Visibility_Hierarchy**: The priority order of what the player sees first: HUD, then pickups and effects, then Actors, then streets, then buildings and ground.
- **Value**: The relative luminance of a colour.
- **Environment_Value_Band**: The range of Value allowed for Environment surfaces under the key light, from 0.01 to 0.12 relative luminance, with a maximum HSL saturation of 0.45.
- **Actor_Saturation_Floor**: The minimum HSL saturation of the main body colour of an Actor, which is 0.45.
- **Rim_Light**: A Fresnel term added to the Toon_Material of every Actor that brightens the Actor's edges against the night streets.
- **Ground_Ring**: The Environment pixels in a ring around an Actor in a rendered frame, from 1.2 to 2.0 times the Actor's on-screen radius, excluding other Actors and pickups.
- **Luminance_Ratio**: (mean Actor luminance + 0.05) divided by (mean Ground_Ring luminance + 0.05), with luminance computed from the greyscale conversion of the rendered frame.
- **Greyscale_Test**: The render test of Requirement 18.
- **Silhouette_Mask**: The binary top-down mask of one Actor in its active Form, rendered alone at a fixed scale from the play camera.
- **Mask_IoU**: The area of the intersection of two Silhouette_Masks divided by the area of their union, after centring both masks on their centroids.
- **Vertex_Colour_Gradient**: A smooth top-to-bottom change of vertex colour on one mesh: lighter and higher in contrast toward the top, darker and calmer toward the bottom.
- **Baked_Lighting**: Ambient occlusion and Lamp_Pool light written into the vertex colours of the Environment meshes when the scene is built.
- **Painted_Look**: Soft Vertex_Colour_Gradient shading, smooth normals and bevelled edges, with no photographic texture.

## Requirements

### Requirement 1: Post-processing pipeline

**User Story:** As a player, I want the 3D view to look sharp and modern, so that the game does not look like a classic arcade maze.

#### Acceptance Criteria

1. WHILE the Quality_Tier is `high`, THE Renderer_3D SHALL render each frame through the Pipeline in the order RenderPass, GTAOPass, Selective_Bloom, OutputPass.
2. WHILE the Quality_Tier is `medium`, THE Renderer_3D SHALL render each frame through RenderPass, Selective_Bloom at half resolution and OutputPass, without the GTAOPass.
3. WHILE the Quality_Tier is `low`, THE Renderer_3D SHALL render each frame directly with the WebGL renderer, with no EffectComposer and no post passes.
4. THE Renderer_3D SHALL apply ACES filmic tone mapping and sRGB output in every Quality_Tier.
5. WHEN the window or the device pixel ratio changes, THE Renderer_3D SHALL resize every Pipeline pass to the new buffer size.
6. WHEN the Renderer_3D is disposed, THE Renderer_3D SHALL dispose the EffectComposer, every Pipeline pass and every render target.
7. THE Renderer_3D SHALL keep the HUD on the overlay 2D canvas, so that HUD text is not processed by any Pipeline pass.
8. THE Renderer_3D SHALL keep the context-loss handling of `context-loss.ts`, so that a lost WebGL context still switches the game to Renderer_2D once.

### Requirement 2: Crisp output

**User Story:** As a player on a 1080p laptop, I want clean edges and no blur, so that shapes look sharp.

#### Acceptance Criteria

1. THE Renderer_3D SHALL set the WebGL buffer ratio to the device pixel ratio capped at 2, and SHALL use a ratio of 1 when the device pixel ratio is below 1 or is not a finite number.
2. WHILE the Quality_Tier is `high` or `medium`, THE Renderer_3D SHALL create the EffectComposer render targets with 4 samples (hardware MSAA, WebGL2, half-float type) and SHALL add no SMAAPass or other post-process anti-aliasing pass.
3. WHILE the Quality_Tier is `low`, THE Renderer_3D SHALL enable hardware multisample anti-aliasing on the WebGL renderer.
4. THE Renderer_3D SHALL build every curved Actor part, Bone_Treat part and Power_Up_Pumpkin part with smooth vertex normals and at least 16 radial segments, so that no facet is visible at 1920×1080.
5. WHEN the canvas is resized, THE Renderer_3D SHALL keep the overlay HUD canvas at the device pixel ratio so that HUD text stays sharp.

### Requirement 3: Quality tiers

**User Story:** As a player on a slow machine, I want the game to choose a lighter look automatically, so that it stays smooth.

#### Acceptance Criteria

1. WHEN a round starts, THE Renderer_3D SHALL collect, as the Tier_Probe, one render-cost time per frame for the first 2 seconds of that round. THE Renderer_3D SHALL measure each render-cost time as the duration of the frame's render work up to a GPU finish, and SHALL NOT use the interval between frames, because a 60 Hz display caps that interval at 16.7 ms and hides the real render cost.
2. WHEN the Tier_Probe ends, THE Tier_Selector SHALL map the collected render-cost times to one Quality_Tier, and THE Renderer_3D SHALL apply that Quality_Tier for the rest of the round.
3. THE Tier_Selector SHALL return `high` WHEN the 95th percentile of the Tier_Probe render-cost times is at most 14 ms, `medium` WHEN it is above 14 ms and at most 22 ms, and `low` WHEN it is above 22 ms. Forest approved these thresholds on 2026-11-14 and can tune them after playing on the Reference_Machine.
4. IF the Tier_Probe holds fewer than 10 frame times, THEN THE Tier_Selector SHALL return `medium`.
5. THE Tier_Selector SHALL be a pure function, so that the same frame times always give the same Quality_Tier.
6. THE Renderer_3D SHALL keep the Quality_Tier unchanged from the end of the Tier_Probe until the next round starts.
7. WHERE the URL carries a Quality_Override of `high`, `medium` or `low`, THE Renderer_3D SHALL use that Quality_Tier from the first frame and SHALL skip the Tier_Probe.
8. IF the URL carries a `quality` value other than `high`, `medium` or `low`, THEN THE Renderer_3D SHALL ignore the value and use the Tier_Probe.
9. THE Renderer_3D SHALL keep the Outline of every Actor in all three Quality_Tiers.
10. THE Renderer_3D SHALL expose the active Quality_Tier for tests and for the `?fps=1` meter.

### Requirement 4: Selective bloom

**User Story:** As a player, I want lamps, eyes, pumpkins and treats to glow, so that the night scene feels lit without washing out the maze.

#### Acceptance Criteria

1. WHILE the Quality_Tier is `high` or `medium`, THE Selective_Bloom SHALL brighten only the objects in the Bloom_Set.
2. THE Selective_Bloom SHALL leave asphalt, building walls, Actor bodies and Outlines at the same colour as without the pass.
3. THE Renderer_3D SHALL restore every material changed for the bloom pass before the next pass runs, so that the final image uses the original materials.
4. THE Renderer_3D SHALL tune the Selective_Bloom strength so that a glowing eye keeps a visible lime core (checked by sampling the eye colour after the pass), and SHALL set the strength to 0.45. THE Renderer_3D SHALL keep every Actor_Disc and every Lamp_Pool off the bloom layer, so that the discs and pools are never bloomed.
5. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw the Bloom_Set with constant emissive intensity.
6. THE Renderer_3D SHALL keep the `Readability_Rules` for occlusion, so that a bloomed object never hides a street, an Actor or an Actor_Disc.

### Requirement 5: Ambient occlusion

**User Story:** As a player, I want soft contact shadows where objects meet the ground, so that the diorama has depth.

#### Acceptance Criteria

1. WHILE the Quality_Tier is `high`, THE GTAOPass SHALL darken the pixels where Actors, pickups, gaslamp posts and building bases meet the ground, in addition to the Baked_Lighting of Requirement 21.
2. WHILE the Quality_Tier is `high`, THE Renderer_3D SHALL set the GTAOPass radius to a value of at most 4 metres, so that the Actor_Disc and the street surface keep their colour at 2 metres or more from an occluder.
3. THE Renderer_3D SHALL use no shadow maps.
4. WHILE the Quality_Tier is `medium` or `low`, THE Renderer_3D SHALL draw a soft dark contact blob under each Actor and each Power_Up_Pumpkin.

### Requirement 6: Lighting

**User Story:** As a player, I want soft night lighting with warm lamp pools, so that the scene feels like a lit city at night.

#### Acceptance Criteria

1. THE Renderer_3D SHALL light the scene with one directional moon key light and one hemisphere fill light that is raised above the horizon.
2. THE Renderer_3D SHALL draw one Lamp_Pool at each gaslamp, as an emissive decal on the asphalt that is not in the Bloom_Set.
3. THE Renderer_3D SHALL add no per-lamp dynamic light and no shadow-casting light.
4. WHILE Reduce_Motion is off, THE Renderer_3D SHALL keep the existing gaslamp flicker, limited to a change of at most 10 percent in Lamp_Pool intensity.
5. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw every Lamp_Pool at constant intensity.
6. THE Renderer_3D SHALL count at most 2 lights in the scene graph.
7. THE Renderer_3D SHALL write each Lamp_Pool's light into the Environment vertex colours as part of Baked_Lighting (Requirement 21), in addition to drawing the Lamp_Pool decal.

### Requirement 7: Character shapes and materials

**User Story:** As a player, I want clean, rounded characters with clear outlines, so that I can read each one at a glance.

#### Acceptance Criteria

1. THE Renderer_3D SHALL build every Actor part from capsule, sphere, lathe or rounded-box primitives with 16 to 24 radial segments for curved parts.
2. THE Renderer_3D SHALL shade every Actor with a Toon_Material.
3. THE Renderer_3D SHALL draw each Actor with one Outline that is merged into a single mesh per Actor and Form.
4. THE Renderer_3D SHALL size each Outline in screen space so that its width is at least 2 CSS pixels and at most 3 CSS pixels at each Test_Viewport.
5. THE Renderer_3D SHALL keep each Actor at or below the Actor_Triangle_Cap in every Form.
6. THE Renderer_3D SHALL build the Actor meshes once at scene creation and SHALL reuse them for every frame.
7. THE Renderer_3D SHALL draw the glowing eyes of every active Monster with materials in the Bloom_Set.
8. WHILE the Quality_Tier is `low`, THE Renderer_3D SHALL keep the Outline and the Toon_Material of every Actor.
9. THE Renderer_3D SHALL keep each Actor at or above the on-screen size required by the Readability_Rules at every Test_Viewport.

### Requirement 8: Woody

**User Story:** As a player, I want Woody to be a small friendly puppy that stands out from the street, so that I always find him.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw Woody with a tan body in `#f2c27b`, two floppy ears, a wagging tail and a collar.
2. WHILE Reduce_Motion is off and Woody moves, THE Renderer_3D SHALL animate a run cycle of the legs.
3. WHILE Reduce_Motion is off and Woody stands still, THE Renderer_3D SHALL animate a gentle idle bob and a tail wag.
4. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw Woody in a fixed pose with no run cycle, no idle bob and no tail wag.
5. THE Renderer_3D SHALL keep the HUD colour for Woody at `#fff1d6`.
6. THE Renderer_3D SHALL render the Woody body colour with a Contrast_Ratio of at least 3:1 against the Asphalt_Colour.

### Requirement 9: Monster designs

**User Story:** As a player, I want each monster to have its own clear silhouette and colour, so that I can tell them apart and read their behaviour.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw active Wolfy with a hunched grey-brown body, pointed ears, glowing eyes and a scarf in `#e04848`.
2. THE Renderer_3D SHALL draw active Drac in violet `#a35cff` with a hooded cape and a pale face.
3. THE Renderer_3D SHALL draw active Mummie in sand `#e8c547` with bandage bands.
4. THE Renderer_3D SHALL draw active Franky in electric blue `#3f7bff` with patchwork panels and stitch seams.
5. THE Renderer_3D SHALL draw the frightened Form and the den Form of each Monster with the new primitives, the Toon_Material and the Outline of Requirement 7.
6. THE Renderer_3D SHALL give each frightened Form a pale, wobbly look and a silhouette that differs from the active Form, so that the state is not shown by colour alone.
7. THE Renderer_3D SHALL draw each den Form low and flat, with no glowing eyes.
8. THE Renderer_3D SHALL draw Franky with no green skin, no neck bolts and no flat-top head, and Drac with no widow's-peak hairline and no stand-up collar.
9. THE Renderer_3D SHALL use no part, name, colour scheme or silhouette copied from a classic studio film design or from any arcade game character.
10. THE Renderer_3D SHALL render the body colour of each Monster in each Form with a Contrast_Ratio of at least 3:1 against the Asphalt_Colour.
11. THE Renderer_3D SHALL keep the HUD colour of each Monster as set by `monster-agents`, so that the HUD and the 2D fallback do not change.
12. THE design document SHALL record a review of the five Actor designs against the IP rules.

### Requirement 10: Actor animation

**User Story:** As a player, I want the monsters to move with a simple run cycle, so that the scene feels alive without distracting me.

#### Acceptance Criteria

1. WHILE Reduce_Motion is off and an active Monster moves, THE Renderer_3D SHALL animate a run cycle and a gentle idle bob for that Monster.
2. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw every Monster in a fixed pose per Form.
3. THE Renderer_3D SHALL derive each animation phase from the Game_State tick, with no call to `Math.random` and no wall-clock time.
4. WHEN a Monster moves, THE Renderer_3D SHALL keep turning that Monster to face its direction of movement.
5. THE Renderer_3D SHALL allocate no geometry, material, texture or vector per frame while animating.

### Requirement 11: Bone treats

**User Story:** As a player, I want treats that look like real dog bones, so that eating them feels rewarding and the game does not look like a dot maze.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw every Treat as a Bone_Treat, so that no round flat dot is drawn for a Treat.
2. THE Renderer_3D SHALL draw all Bone_Treats with one instanced mesh and one draw call.
3. THE Renderer_3D SHALL put the Bone_Treat in the Bloom_Set at half emissive intensity.
4. WHILE Reduce_Motion is off, THE Renderer_3D SHALL lift each Bone_Treat by the Hover_Offset and SHALL animate a bob of at most 0.6 metres with a phase derived from the Treat index and the Game_State tick.
5. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw each Bone_Treat at a fixed Hover_Offset with no bob and no rotation.
6. THE Renderer_3D SHALL size each Bone_Treat so that it is visible at each Test_Viewport and does not hide a street, an Actor or an Actor_Disc.
7. THE Renderer_3D SHALL keep Pickup_Removal unchanged, so that an eaten Treat is removed from the instanced mesh and the instance count equals the number of Treats not eaten.
8. THE Renderer_3D SHALL render the Bone_Treat colour with a Contrast_Ratio of at least 3:1 against the Asphalt_Colour.
9. THE design document SHALL record that the Bone_Treat shape is an original design with no likeness to a classic arcade pellet or character.
10. THE Renderer_3D SHALL draw the dog-bone shape for every Treat, as approved by Forest on 2026-11-14.

### Requirement 12: Jack-o'-lantern power-ups

**User Story:** As a player, I want power-ups that look like glowing jack-o'-lanterns, so that I can spot them from across the maze.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw every Power_Up_Pumpkin with a ribbed pumpkin body, a stem and a carved face, using at least 16 radial segments.
2. THE Renderer_3D SHALL draw all Power_Up_Pumpkins with instanced meshes and at most 2 draw calls in total.
3. THE Renderer_3D SHALL put the carved face and the inner glow of each Power_Up_Pumpkin in the Bloom_Set.
4. WHILE Reduce_Motion is off, THE Renderer_3D SHALL keep the existing pulse of `powerUpPulseScale` and SHALL apply the Hover_Offset with a gentle bob.
5. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw each Power_Up_Pumpkin at scale 1 with a fixed Hover_Offset and no bob.
6. THE Renderer_3D SHALL keep Pickup_Removal unchanged, so that a taken power-up is removed from the instanced meshes.
7. THE Renderer_3D SHALL render the Power_Up_Pumpkin body colour with a Contrast_Ratio of at least 3:1 against the Asphalt_Colour.
8. THE Renderer_3D SHALL draw each Power_Up_Pumpkin larger than a Bone_Treat, so that the two pickup types differ in size and silhouette.

### Requirement 13: Budgets

**User Story:** As a player on a mid-range laptop, I want the new look to stay light, so that the game keeps running smoothly.

#### Acceptance Criteria

1. THE Renderer_3D SHALL submit at most 80 draw calls and at most 250,000 triangles in one frame for the Gaslamp_Stage, counting every Pipeline pass, the vignette and all Actors. Forest ratified these limits on 2026-11-14.
2. THE Renderer_3D SHALL report in Render_Stats the sum of draw calls and triangles over all passes of the last frame, in every Quality_Tier.
3. THE Renderer_3D SHALL keep Render_Stats working when the Pipeline is active, by accumulating the renderer info across passes within one frame.
4. THE `scene-budget.test.ts`, `scene-update.test.ts` and `render-3d-readability` Requirement 8.1 SHALL use the Frame_Budget limits in place of the earlier limits of 40 draw calls and 120,000 triangles.
5. THE Game build SHALL fail its test run IF the Gaslamp_Stage scene with Woody, four Monsters, all pickups and the Actor_Discs exceeds the Frame_Budget.
6. THE built JavaScript SHALL stay at or below the Bundle_Budget.
7. IF the built JavaScript exceeds the Bundle_Budget, THEN THE work SHALL stop and report the measured size as an open question for Forest, and SHALL NOT raise the Bundle_Budget.
8. THE Renderer_3D SHALL import only the Three.js example modules that the Pipeline uses, so that unused modules are left out of the bundle.
9. THE design document SHALL record the current built size of 198.3 KB gzip and the size measured after this spec.
10. THE Renderer_3D SHALL write Baked_Lighting into existing Environment meshes without adding a draw call. Because Baked_Lighting replaces the GTAOPass outside the High_Tier, the Medium_Tier and Low_Tier frames carry the AO at no pass cost, which widens the draw-call margin to the Frame_Budget. The design SHALL record the measured draw-call count per Quality_Tier.

### Requirement 14: Performance and determinism

**User Story:** As a player, I want a smooth frame rate and the same game every time, so that the game is fair and repeatable.

#### Acceptance Criteria

1. THE Renderer_3D SHALL derive every new value from the Maze, the seed, the camera, the Quality_Tier and the Game_State tick, with no call to `Math.random`.
2. THE Renderer_3D SHALL perform no per-frame allocation of geometry, materials, textures, render targets or vectors in the draw path.
3. THE Tier_Selector SHALL return the same Quality_Tier for the same frame times, and a property test SHALL check this for generated frame-time lists.
4. THE usage log SHALL record, as a manual check by Claude, that the 95th percentile frame time is at most 16.7 ms on the Reference_Machine at the automatically chosen Quality_Tier, at 1536×864 and at 1920×1080.
5. THE Renderer_3D SHALL produce no console error during a full round at each Quality_Tier.

### Requirement 15: Neon lane strips

**User Story:** As a product owner, I want Spec A to stay within its scope, so that the street restyle is done once, in Spec B.

#### Acceptance Criteria

1. THE Renderer_3D SHALL keep the Neon_Lane_Strip in Spec A and SHALL leave the street restyle (asphalt, kerbs, lane markings, crosswalks and removal of Neon_Lane_Strips) to Spec B.
2. THE Renderer_3D SHALL exclude the Neon_Lane_Strip from the Bloom_Set, so that the Neon_Lane_Strip does not conflict with the Pipeline.
3. IF the Neon_Lane_Strip makes the Asphalt_Colour contrast test of Requirement 8.6 or 9.10 fail, THEN THE Renderer_3D SHALL dim the Neon_Lane_Strip colour until the test passes, and the design SHALL record the change as the only Spec A change to the neon lane look.

### Requirement 16: Compatibility and tests

**User Story:** As a developer, I want the existing behaviour and tests to stay valid, so that the visual change does not break the game.

#### Acceptance Criteria

1. THE Renderer_3D SHALL keep the Renderer contract used by the game loop, so that no change to the simulation, the planner, the MCP server, the controls or Renderer_2D is needed.
2. THE Renderer_3D SHALL keep the monster anchors of `anchors.ts` so that the bubble layer and the badges keep their positions within 1 CSS pixel of their previous values at each Test_Viewport.
3. WHEN the WebGL context is unavailable, THE game SHALL use Renderer_2D as before.
4. THE test suite SHALL include a test for each of: the Tier_Selector, the Quality_Override parsing, each Quality_Tier pass list, the Pixel_Ratio cap, Outline presence and width, Actor_Triangle_Cap, material contrast, Bone_Treat and Power_Up_Pumpkin instancing and removal, Reduce_Motion behaviour, the Frame_Budget with four Monsters, the Greyscale_Test, the silhouette Mask_IoU test, the Rim_Light, the Vertex_Colour_Gradient and the Baked_Lighting determinism.
5. THE test suite SHALL run the render tests at the Test_Viewports 1536×864 and 1920×1080 in addition to the existing three.
6. THE `npm test` command SHALL pass after each task of this spec, and every task SHALL include its tests.
7. THE Game build SHALL keep `npm ci` followed by `npm test` passing inside the Docker reference environment, with exact dependency versions and a cross-platform lock file.

### Requirement 17: Visibility hierarchy and rim light

**User Story:** As a player, I want the characters to stand out from a quiet city, so that I can find Woody and the monsters at a glance on a dark night street.

#### Acceptance Criteria

1. THE Renderer_3D SHALL render the Visibility_Hierarchy in this order of priority: HUD, then pickups and effects, then Actors, then streets, then buildings and ground.
2. THE Renderer_3D SHALL keep the rendered Value of every Environment surface under the key light within the Environment_Value_Band.
3. THE Renderer_3D SHALL keep the HSL saturation of every Environment base colour at or below 0.45.
4. THE Renderer_3D SHALL give the main body colour of every Actor an HSL saturation of at least the Actor_Saturation_Floor, and SHALL render each Actor's Value above the Environment_Value_Band.
5. THE Renderer_3D SHALL add a Rim_Light to the Toon_Material of every Actor in every Form.
6. THE Renderer_3D SHALL set the Rim_Light so that the edge of Drac and of Franky differs from the surrounding asphalt by a Contrast_Ratio of at least 3:1 in every Quality_Tier.
7. THE Renderer_3D SHALL compute the Rim_Light from the view direction and the surface normal in the material, with no additional light and no additional draw call.
8. WHILE Reduce_Motion is on, THE Renderer_3D SHALL draw the Rim_Light at constant intensity.
9. THE Renderer_3D SHALL accept the darker Asphalt_Colour needed by Requirements 8.6 and 9.10, as approved by Forest on 2026-11-14, and SHALL keep the Asphalt_Colour inside the Environment_Value_Band.

### Requirement 18: Greyscale readability test

**User Story:** As a player, I want to read the scene even without colour, so that every Actor stays visible regardless of my display or eyesight.

#### Acceptance Criteria

1. THE test suite SHALL render the Gaslamp_Stage at 1536×864 with Woody and four Monsters, convert the frame to luminance, and compute the Luminance_Ratio of each Actor.
2. WHEN the Greyscale_Test runs, THE test suite SHALL require a Luminance_Ratio of at least 3:1 for each of Woody, Wolfy, Drac, Mummie and Franky, with the Actor lighter than its Ground_Ring.
3. THE Greyscale_Test SHALL run at the High_Tier, the Medium_Tier and the Low_Tier.
4. THE Greyscale_Test SHALL place each Actor on a junction and on a straight street, so that the surrounding Environment differs between the two samples.
5. THE Greyscale_Test SHALL exclude other Actors, pickups and Lamp_Pools from each Ground_Ring.
6. IF an Actor's Luminance_Ratio is below 3:1, THEN THE Greyscale_Test SHALL fail and SHALL name the Actor, the Quality_Tier and the measured ratio.

### Requirement 19: Silhouette distinctness

**User Story:** As a player, I want each character to have its own outline and a visible facing, so that I can tell the five characters apart at first glance.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw the active Form of each Actor with a signature silhouette as seen from the play camera: Woody with floppy ears and a tail, Wolfy with pointed ears, Drac with a hood and cape, Mummie with banded wraps, and Franky with a blocky patchwork body.
2. THE Renderer_3D SHALL draw each Actor with a visible facing cue at the front: a snout or a face on the side of the movement direction.
3. THE test suite SHALL render the Silhouette_Mask of each Actor alone, at the same scale, from the play camera, and SHALL compute the Mask_IoU for all 10 pairs of the five Actors.
4. WHEN the silhouette test runs, THE test suite SHALL require a Mask_IoU of at most 0.8 for every pair.
5. THE silhouette test SHALL render each Silhouette_Mask facing four directions, and SHALL require that the front-cue side of the mask differs from the back side, so that the facing is visible.
6. IF a pair has a Mask_IoU above 0.8, THEN THE silhouette test SHALL fail and SHALL name the pair and the measured value.

### Requirement 20: Value gradient and painted look

**User Story:** As a player, I want characters and buildings to look softly painted, with detail near the head, so that they read cleanly and show no hard polygon edges.

#### Acceptance Criteria

1. THE Renderer_3D SHALL apply a Vertex_Colour_Gradient to every Actor mesh, with higher Value and higher local contrast at the head and upper body than at the feet.
2. THE test suite SHALL require, for each Actor, that the mean vertex-colour Value of the upper third of the mesh height exceeds the mean vertex-colour Value of the lower third.
3. THE Renderer_3D SHALL place accent details (eyes, scarf, collar, face, stitch seams) on the upper two thirds of each Actor's height, so that the lower third carries only the base colour and the Outline.
4. THE Renderer_3D SHALL shade Actors and buildings with the Painted_Look.
5. THE Renderer_3D SHALL use smooth vertex normals and bevelled edges on every Actor part and building mesh, with no hard polygon edge visible at 1920×1080.
6. THE Renderer_3D SHALL use no photographic texture. WHERE a texture is used (the window grid, the toon gradient map), THE Renderer_3D SHALL generate that texture in code.
7. THE test suite SHALL require that no Actor or building material references an image file.

### Requirement 21: Baked environment lighting

**User Story:** As a player on a mid-range laptop, I want soft shadows and lamp light baked into the city, so that the scene looks rich and runs smoothly at the Medium_Tier.

#### Acceptance Criteria

1. WHEN the scene is built, THE Renderer_3D SHALL bake ambient occlusion into the vertex colours of the ground, the streets and the buildings.
2. WHEN the scene is built, THE Renderer_3D SHALL bake the warm light of each Lamp_Pool into the vertex colours of the ground and the streets around that gaslamp.
3. THE Renderer_3D SHALL compute Baked_Lighting deterministically from the Maze, the seed and the building geometry, so that the same input gives byte-identical vertex colours, with no call to `Math.random`.
4. THE Renderer_3D SHALL compute Baked_Lighting once at scene build and SHALL perform no Baked_Lighting work per frame.
5. THE Renderer_3D SHALL use real-time lighting only for Actors and pickups.
6. WHILE the Quality_Tier is `medium` or `low`, THE Renderer_3D SHALL show the Baked_Lighting without the GTAOPass.
7. THE Renderer_3D SHALL keep the baked Environment Values inside the Environment_Value_Band of Requirement 17.2.
8. THE test suite SHALL include a determinism test that builds the Gaslamp_Stage scene twice and requires identical vertex colours, and a test that vertex colours near a gaslamp are brighter than vertex colours at the far side of the same block.
9. THE test suite SHALL include a test that the Baked_Lighting step adds no mesh and no draw call to the scene.

## Open Questions for Forest

Closed by Forest on 2026-11-14:

- **Frame_Budget.** Ratified at 80 draw calls and 250,000 triangles (Requirement 13.1).
- **Tier thresholds.** 14 ms and 22 ms accepted, with the render-cost probe wording of Requirement 3 (GPU finish, not the frame interval, because of the 60 Hz cap).
- **Treat shape.** Dog bone accepted (Requirement 11.10).
- **Woody colour.** `#f2c27b` accepted (Requirement 8.1).
- **Dark asphalt.** Accepted. The environment is the lowest in contrast and the characters sit on top, with a Rim_Light on every Actor so that Drac and Franky separate at night (Requirement 17).

Still open:

1. **Bundle_Budget.** The limit stays at 250 KB gzip, as ratified. The current size is 198.3 KB. If the Pipeline pushes the build over the limit, work stops and reports (Requirement 13.7).
2. **Wolfy body colour.** The requirement says grey-brown. The exact hex value is chosen in the design and must pass the 3:1 contrast check and the Greyscale_Test.
3. **Wall brightness.** Adding the colour-space include brightens walls and windows. Forest checks the result in the first playtest. Spec B owns the wall rule (walls at least 2 times the night-ground luminance), which must fit inside the Environment_Value_Band.
4. **Environment band numbers.** The Environment_Value_Band (0.01 to 0.12 luminance, saturation at most 0.45) and the Actor_Saturation_Floor (0.45) are Kiro's starting values. The design checks them against the Greyscale_Test, and Forest can tune them after playing.
