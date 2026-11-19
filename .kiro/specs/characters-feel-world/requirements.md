# Requirements Document

## Introduction

The `characters-feel-world` spec covers these groups of work for Woody's maze-chase game (Kiroween 2026). The order of work (Forest, 2026-11-17) is **C, M, P, R, H, S, W**. Group C is done and has passed gate C.

- **C – Characters (done, gated):** redesign all five actors to be menacing, full-body, and readable at gameplay zoom, absorbing the unfinished Drac work from Spec C (tasks 13–15).
- **M – Motion and death:** starts with bigger characters (M0), then smooth turning (M1, M2; top priority, Forest's "choppy turning" complaint) with arc cornering, then the distance-driven walk cycle (M4), measured smoothness (M5), and last the readable death beat (M3).
- **P – Pickups and street clarity:** bones read cleaner than the street, lie exactly on Woody's path, and the screen stays free of visual noise.
- **R – Edge wrap:** streets that end at the playable map edge become wrap portals, visible to the sim, the planner and the MCP agents.
- **H – Castle Home:** a map-agnostic gothic castle prefab attached deterministically to the maze boundary, replacing the in-maze den position for every neighbourhood.
- **S – Chase tension, light and sound:** brighter monster lighting, proximity tension effects, and the full WebAudio sound layer.
- **W – World:** city surroundings that extend past the playable maze, a refined 3D moon, and varied stars.

The spec absorbs Spec C tasks 13 (final budget), 14 (final checkpoint), and 15 (Drac D1 readability). Two tests were red on branch `wip/spec-c-2026-11-15` (HEAD `47497a6`) and are fixed in group C: `tests/game/render3d/footprint-table.test.ts` and `tests/game/render3d/readability/silhouette.test.ts`. The final checkpoint for this spec merges to `main` only after all frame checks pass.

Art direction for every group (Forest, 2026-11-17): clarity over complexity; stylised, hand-crafted, cosy-but-menacing 3D (Lo-Fi calm 3D, 2D + 3D hybrid feel), not hyper-realistic. Requirement numbers are stable: new requirements are appended from Requirement 22 onward.

## Glossary

- **Actor**: Any of the five game characters: Woody, Wolfy, Drac, Mummie, or Franky.
- **Active_Form**: The normal (non-frightened) state of a monster while it is out of the den.
- **Frightened_Form**: The temporary state a monster enters after a power-up is collected; colour is cyan.
- **FC1–FC5**: Frame checks defined in `docs/frame-checks.md`. FC1 ≥ 2.0, FC2 ≥ 1.3, FC4 ≤ 2%, FC5 ≥ 3:1 at every rendering tier.
- **Frame_Budget**: 80 draw calls and 250,000 triangles at every rendering tier.
- **Gameplay_Zoom**: The camera pose and viewport used during the playing state, with the whole maze visible.
- **Mask_IoU**: The intersection-over-union of two binary silhouette masks produced by projecting actor meshes at Gameplay_Zoom onto a fixed viewport.
- **Reduce_Motion**: The accessibility flag that disables animations, shakes, flashes, and particles.
- **Rendering_Tier**: One of the quality tiers (Low, Medium, High) enumerated in the renderer configuration.
- **Spectral_Trail**: A per-monster glow or particle trail rendered behind the actor in the monster's signature colour.
- **WebAudio_Module**: The audio subsystem built on the browser Web Audio API, initialised on first user gesture.
- **buildScene**: The Three.js scene-graph construction function called by the renderer; used in live-path tests.
- **Footprint_Table**: The frozen reference table of actor footprint sizes checked by `footprint-table.test.ts`.
- **Death_Beat**: The brief animated pause after Woody is caught, before positions reset.
- **Countdown**: The step countdown displayed after the Death_Beat ends, before player control resumes.
- **Path_Distance**: The shortest distance in metres between two positions measured along maze corridors.
- **Proximity_Tension**: The screen-space visual effect driven by the nearest active monster's Path_Distance to Woody.
- **Castle**: The gothic Castle_Prefab that floats in the sky beside the maze, off the slab and in the background. It is the same asset for every neighbourhood. Its position is derived from the map bounds and the Den_Entry junction. It is not a ground-level building.
- **Den_Entry**: The maze junction that serves as the landing point when a monster leaps from the Castle to the streets. It is the boundary junction nearest to the Castle (by default `maze.den`, which the maze generator already places at the junction with the greatest path distance from the Puppy_Start and therefore typically near a map edge; if `maze.den` is interior rather than boundary, the nearest boundary junction is used instead). The Den_Entry is a normal part of the maze graph with no structural change.
- **Leap_Arc**: The parabolic or arc path a monster follows when jumping from the Castle to the Den_Entry, or when drifting/flying back up to the Castle after being eaten. The arc is a render-only animation; the sim treats the monster as being at `maze.den` (den form) for the entire duration.
- **Castle_State**: One of three states the Castle visual is in: `idle` (faded and dim, blending into the night background), `active` (brightened, glowing, lit — when a monster is being released or is returning), or `hidden` (not yet needed, before round start).
- **Introduction_Prompt**: A floating label above a monster showing its name and original tagline, displayed as the monster first emerges in a round.
- **Castle_Prefab**: The single reusable gothic castle asset that is the same for every neighbourhood. It is positioned at scene-build time, requires no maze-specific data beyond the boundary attachment point, and makes no network request.
- **Sim**: The pure, deterministic game simulation under `game/sim`.
- **Planner**: The shared deterministic monster planner in `/planner`.
- **MCP_Agents**: The monster agents that plan moves through the MCP server tools (`describe_maze`, `list_monsters`, `plan_move`).
- **Maze_Generator**: The maze builder under `/maze` that turns OSM data into a Maze.
- **Maze**: The maze graph produced by the Maze_Generator.
- **Renderer**: The 3D renderer under `game/render3d` and its HUD overlays.
- **Portal**: A boundary dead-end street end at the playable map edge that links to its paired Portal on the opposite side of the map. Moving through a Portal moves an actor to the paired Portal.
- **Portal_Pair**: Two Portals on opposite map sides, paired by position along the edge.
- **Portal_Link**: An entry in the optional `portals` list of the Maze that records one Portal_Pair as a graph edge.
- **Wrap**: The act of an actor leaving through one Portal and appearing at the paired Portal.
- **Bone**: A treat pickup, rendered as a bone, that Woody eats.
- **Lane_Paint**: Street-surface markings: centreline dashes, crosswalks, and kerb paint (`street-paint.ts`).
- **Pickup_Line**: The row of positions along a street where Bones sit, which is Woody's actual path along that street.
- **Gait_Phase**: The phase angle of an actor's leg cycle.
- **Turn_Sample**: A per-frame record of an actor's rendered yaw and render position at 60 fps across a junction turn.
- **Digitigrade**: A leg form with a backward-bent hock joint, standing on the toes.
- **Gate_C_Measurements**: FC5 ratios measured at gate C on the High tier with all monsters out: Woody 3.54, Wolfy 3.28, Drac 3.53, Mummie 6.43, Franky 5.55.
- **Face_Atlas**: The single texture holding all Actor face images, with normal and frightened cells, built from `assets-src/faces/*_neo.png`.
- **Head_Quad**: A camera-facing quad on an Actor's head that shows the Actor's face from the Face_Atlas.
- **Vector_Fallback_Face**: A code-drawn face used when an Actor's face image is missing or fails to load.
- **Painterly_Neon_Theme**: The look defined in the steering section "Painterly-neon theme": soft hand-painted illustration crossed with cyberpunk neon.
- **Boundary_Node**: The junction in the maze whose position is closest to the slab boundary on the side that maximises clearance from the Puppy_Start. This is the attachment point for the Gate_Road and the Castle. It corresponds to `maze.den` as computed by the maze generator (the junction with the greatest path distance from the Puppy_Start), since that junction is typically near the map edge.

## Requirements

### Requirement 1: Monster silhouettes and character design (C1, C2, C4)

**User Story:** As a player, I want each monster to look menacing and distinct, so that I can tell them apart and feel the threat at a glance.

#### Acceptance Criteria

1. WHEN the game is in the playing state with all monsters in their Active_Form and out of the den, THE Renderer SHALL display each monster with a recognisable full-body silhouette at Gameplay_Zoom: Wolfy as a hunched werewolf with a muzzle, pointed ears, claws, and a crouched stance; Drac as a gaunt vampire with a high-collar cape; Mummie as a bandaged figure with trailing wrap geometry; Franky as a wide-shouldered stitched brute with bolt geometry on the head.
2. WHEN a monster is in its Active_Form and out of the den, THE Renderer SHALL render each monster's body as a solid, opaque form that reads first as its monster archetype (hunched werewolf, gaunt vampire, bandaged mummy, stitched brute); ghost-like qualities (Spectral_Trail, glowing eyes, edge glow, slight translucency at trailing edges only) are permitted as accents.
3. THE Renderer SHALL NOT render any monster in a way that causes the monster to read primarily as a ghost or translucent spirit; the monster archetype silhouette SHALL dominate the visual.
4. WHEN a monster is in its Active_Form and out of the den, THE Renderer SHALL display glowing eyes on the monster.
5. WHEN a monster is in its Frightened_Form, THE Renderer SHALL display the monster without glowing eyes and with a distinct frightened silhouette cue that does not rely on colour change alone.
6. WHEN a monster is in the den, THE Renderer SHALL display the monster without glowing eyes.
7. THE Renderer SHALL display a Spectral_Trail or glow for each Actor in the Actor's signature colour: Woody warm white/tan, Wolfy red-amber, Drac violet, Mummie sand gold, Franky electric blue, any monster in Frightened_Form cyan.
8. THE Renderer SHALL NOT use a plain full-height bell-shaped body for any monster. Rounded cone, cape, or shoulder geometry that produces an articulated silhouette with limb or feature cues is permitted.
9. WHEN the game is in the playing state, THE Renderer SHALL display Woody as a hero puppy with floppy ears and a readable puppy silhouette that does not resemble any monster silhouette at Gameplay_Zoom.
10. THE Drac redesign SHALL replace the existing bell-shaped lathe cape body with a gaunt humanoid figure: a torso, articulated arms or wings, a high-collar raised behind the head, and a long flowing coat or divided cape below — producing a silhouette with a visible head, neck, shoulders, and body mass, not a featureless bell. The cape may flare at the base, but the top half of the silhouette SHALL show the vampire's head, shoulders, and collar above the cape, not just a smooth bell curve.
11. THE Drac mesh MAY contain raised collar parts named `collar*` (for example `collarLeft` and `collarRight`); THE Drac mesh SHALL NOT contain a widow's-peak or hairline part or any other trait specific to a classic studio film design, and THE IP test `tests/ip-monsters.test.ts` and criterion 10 SHALL agree on this rule (collar names allowed for Drac; `widow*` and `hairline*` names rejected).
12. THE Renderer SHALL produce a Drac front/back silhouette Mask_IoU of at most 0.90 at Gameplay_Zoom (accepted by Forest at gate C; the earlier 0.35 target was unrealistic).
13. THE Wolfy legs SHALL be Digitigrade (a hock joint with a backward bend); this change is delivered with the walk-cycle work in Requirement 22, not in group C.

### Requirement 2: Wolfy–Woody distinction (C3)

**User Story:** As a player, I want Wolfy and Woody to look clearly different, so that I never mistake the monster for the character I control.

#### Acceptance Criteria

1. THE Renderer SHALL produce Wolfy and Woody meshes whose active-form Mask_IoU at Gameplay_Zoom is at most 0.35 for the side views (east and west) and at most 0.8 for the north and south views (no pair can get below about 0.5 in those views).
2. THE Renderer SHALL produce Woody's body colour with an sRGB HSL lightness of at least 0.60, and Wolfy's fur colour with an sRGB HSL lightness of at most 0.45 (changed from 0.35: measured, no red-amber colour at or below 0.35 reaches the FC5 contrast target).
3. THE Renderer SHALL produce Wolfy's fur colour in the red-amber family with an HSL hue between 5° and 30°, visibly redder than the pumpkin orange used for rewards (hue about 28° to 33°); the Wolfy colour SHALL be shifted about 10° to 15° redder than `#e06900` (for example near `#d0400c`) while keeping the Wolfy FC5 ratio at or above 3.3.
4. THE silhouette IoU test in `tests/game/render3d/readability/silhouette.test.ts` SHALL pass the thresholds defined in criteria 1 to 3 and Requirement 1 criterion 12.
5. THE Renderer SHALL produce shape-language silhouettes (task 3.23, Forest 2026-11-17 21:54: each character may have its own height and build) in which every Woody pair has a side-view (east, west) Mask_IoU of at most 0.35, every monster-versus-monster pair has a side-view Mask_IoU with a target of at most 0.50, and every pair has a north/south Mask_IoU of at most 0.8. The monster pairs did not all reach the 0.50 target in the single second pass; the measured worst, Mummie–Franky 0.5978 (west), sets the regression ceiling `MONSTER_SIDE_CEILING = 0.60` in `tests/game/render3d/readability/shape-language.test.ts`, and the remaining difference SHALL be judged by eye at gate M.

### Requirement 3: Contrast and readability (C5)

**User Story:** As a player, I want every character to stand out clearly from the street, so that I can track them without strain.

#### Acceptance Criteria

1. WHEN the game is in the playing state with all monsters out of the den, THE Renderer SHALL produce an FC5 ratio of at least 3:1 for every Actor at every Rendering_Tier.
2. THE Renderer SHALL produce an FC5 ratio of at least 3.3:1 for every Actor at every Rendering_Tier. The Gate_C_Measurements are Woody 3.54, Wolfy 3.28, Drac 3.53, Mummie 6.43 and Franky 5.55; Wolfy at 3.28 is below 3.3, so the Wolfy colour change in Requirement 2 criterion 3 SHALL raise the Wolfy ratio to at least 3.3.
3. THE Footprint_Table in `tests/game/render3d/footprint-table.test.ts` SHALL be updated to reflect the new Drac mesh footprint, with the change and the previous frozen value both recorded in the task report.

### Requirement 4: Actor animations (C6)

**User Story:** As a player, I want characters to move with life, so that the game feels polished rather than static.

#### Acceptance Criteria

1. THE Renderer SHALL play an idle animation for each Actor when the Actor is stationary.
2. THE Renderer SHALL play a run-cycle animation for each Actor when the Actor is moving.
3. WHEN a monster is in its Active_Form and moving, THE Renderer SHALL play a chase-lean animation layered over or replacing the run cycle.
4. WHILE Reduce_Motion is enabled, THE Renderer SHALL display each Actor in a fixed pose with no animated frames.

### Requirement 5: Red-test fixes (C7)

**User Story:** As a developer, I want the failing tests fixed intentionally, so that the test suite is green before further work starts.

#### Acceptance Criteria

1. WHEN the character work for group C is complete, `tests/game/render3d/footprint-table.test.ts` SHALL pass with the updated Footprint_Table reflecting the new Drac mesh.
2. WHEN the character work for group C is complete, `tests/game/render3d/readability/silhouette.test.ts` SHALL pass the IoU and hue thresholds defined in Requirement 2.
3. THE task report for group C SHALL record the previous frozen footprint value and the new value.

### Requirement 18: Hovering castle placement and appearance (H1)

**User Story:** As a player, I want the monsters to emerge from a visibly distinct gothic castle floating in the sky, so that the game has a dramatic atmospheric focal point that works for every neighbourhood.

#### Acceptance Criteria

1. THE system SHALL implement the Castle as a Castle_Prefab: one asset, the same for every neighbourhood, that requires no maze-specific geometry and no network request.
2. WHEN the scene is built for any maze, THE system SHALL position the Castle in the sky beside the maze (off the slab, elevated above the roofline) at a location derived deterministically from the map bounds and the Den_Entry junction of that maze.
3. THE Castle position SHALL keep the Castle visible from the gameplay camera without obscuring the playable maze.
4. WHEN no monster is being released or returning, THE Renderer SHALL display the Castle in its `idle` Castle_State: faded, dim, blending into the night background, fading with the background fog.
5. WHEN a monster is being released or returning, THE Renderer SHALL transition the Castle to its `active` Castle_State: brightened, with a glow and light emission, for the duration of the release or return animation, then return to `idle`.
6. THE Castle geometry SHALL keep the total draw-call count and triangle count within the Frame_Budget (80 draw calls, 250,000 triangles) at every Rendering_Tier.
7. THE Castle SHALL NOT harm FC1–FC5: it is off-slab, in the background, and fades with fog; it SHALL NOT add bloom pixels that push FC4 above 2% when in its `idle` state.
8. THE Castle placement SHALL be tested on the Gaslamp preset and at least two other mazes (generated or test fixtures), confirming the Castle is off-slab and visible from the gameplay camera in each case.
9. WHEN the scene is built, THE system SHALL include at least one live-path `buildScene` test asserting that the Castle mesh is present in the scene graph and positioned off the slab.
10. THE maze generator SHALL NOT be modified; the Castle position is computed entirely at scene-build time from `maze.den` and the slab bounds.
11. THE scene build with the Castle SHALL complete within the existing 1,500 ms ceiling; no extra network fetch is permitted.

### Requirement 19: Monster release leap (H2)

**User Story:** As a player, I want each monster to leap dramatically from the castle to the streets one at a time, so that the opening of each round feels like a staged reveal.

#### Acceptance Criteria

1. AT round start, THE Sim SHALL release each of the four monsters one at a time in MONSTER_ORDER (Wolfy, Drac, Mummie, Franky), with a staggered gap between releases (gap duration proposed by Kiro in the design).
2. THE release schedule SHALL be driven by the existing Release_Clock mechanism in `release.ts`; no new sim field is required for the scheduling.
3. WHEN a monster is released, THE Renderer SHALL play a Leap_Arc animation: the monster appears at the Castle, travels along a parabolic arc, and lands at the Den_Entry junction with a visible landing beat (a brief impact pose or ground ring).
4. THE sim SHALL treat the monster as being at `maze.den` (den form, not released) for the entire duration of the Leap_Arc; the arc is render-only.
5. THE Leap_Arc SHALL NOT clip badly through tall buildings; if the arc path intersects building geometry, the Castle position or arc height SHALL be adjusted so the arc passes above or beside the tallest buildings along the route.
6. WHILE a monster has not yet been released, THE Renderer SHALL show the monster inside or at the Castle (den form), not on the street grid.
7. WHILE Reduce_Motion is enabled, THE Renderer SHALL skip the arc animation and show the monster appearing at the Den_Entry directly.
8. THE existing release-schedule tests SHALL remain valid; the Leap_Arc is render-only and does not affect any sim timing.

### Requirement 20: Monster introduction prompts (H3)

**User Story:** As a player, I want each monster to be introduced with its name and a tagline when it first emerges, so that I learn their personalities and feel the escalating threat.

#### Acceptance Criteria

1. WHEN a monster leaves the Castle gate for the first time in a round, THE Renderer SHALL display a floating Introduction_Prompt above the monster showing the monster's name and an original tagline.
2. THE taglines SHALL be original wording only (no Pac-Man names or studio film lines). Kiro proposes the full set in the design.
3. THE Introduction_Prompt SHALL be displayed at full duration only on the first life and first stage of a round; it SHALL be shorter or skipped on later lives or later stages.
4. WHILE Reduce_Motion is enabled, THE Renderer SHALL skip the animated entry of the Introduction_Prompt but MAY still display the name and tagline as a static label.
5. THE announcer (Requirement 7, criterion 7) MAY speak the tagline when the Introduction_Prompt is shown; the announcer on/off toggle (Requirement 7, criterion 10) controls this.

### Requirement 21: Eaten monsters fly back to the castle (H4)

**User Story:** As a player, I want eaten monsters to drift back up to the castle and re-emerge later, so that the castle feels alive and the game loop is complete.

#### Acceptance Criteria

1. WHEN a monster in Frightened_Form is caught by Woody, THE Renderer SHALL play a return animation: the monster drifts or flies upward from the catch position along a curved path back to the Castle.
2. THE sim SHALL treat the returning monster as it does today (den form, Den_Wait countdown running at `maze.den`); the return flight is render-only.
3. WHEN the return animation is playing, THE Castle SHALL transition to its `active` Castle_State (brightened, glowing) and return to `idle` once the monster is inside.
4. AFTER the Den_Wait expires, THE Renderer SHALL play a new Leap_Arc from the Castle to the Den_Entry, as defined in Requirement 19 criterion 3.
5. THE monster SHALL NOT be catchable by Woody at any point during the return flight or the subsequent Leap_Arc; this is already guaranteed because the sim keeps the monster in den form throughout.
6. WHILE Reduce_Motion is enabled, THE Renderer SHALL skip both the return flight and the Leap_Arc animations; the monster SHALL appear at the Den_Entry directly when the Den_Wait expires.
7. THE Maze type, Maze_Generator, maze-core serialiser, and all maze-core tests SHALL remain valid and unchanged; the Castle is a render-only feature that reads `maze.den` as a plain junction ID and adds no new field to the Maze type.

### Requirement 6: Smooth facing and arc cornering (M1, M2)

**User Story:** As a player, I want characters to turn smoothly through junctions, so that movement feels fluid rather than mechanical.

#### Acceptance Criteria

1. WHEN an Actor changes facing direction, THE Renderer SHALL interpolate the facing angle so that a 90° turn completes in 80 ms to 150 ms.
2. WHILE Reduce_Motion is enabled, THE Renderer SHALL snap Actor facing to the new direction instantly with no interpolation frames.
3. WHEN an Actor passes through a junction turn, THE Renderer SHALL move the Actor's render position along a short arc rather than a hard corner.
4. THE Sim SHALL NOT be modified by the arc cornering or facing interpolation; collision detection and grid positions SHALL remain unchanged.
5. WHILE Reduce_Motion is enabled, THE Renderer SHALL snap Actor render positions to grid positions with no arc interpolation.

### Requirement 7: Death and respawn sequence (M3)

**User Story:** As a player, I want a clear, cinematic death and respawn sequence so that each catch feels impactful and the restart feels satisfying.

#### Acceptance Criteria

1. WHEN Woody is caught by a monster, THE Renderer SHALL apply a brief hit-stop (a few frames of pause), play Woody's death animation, and desaturate the screen to greyscale with a dark vignette.
2. WHILE in the death and respawn sequence, THE Renderer SHALL display a large "Respawning in 3 … 2 … 1" countdown on screen.
3. WHEN the countdown reaches zero and a life remains, THE Renderer SHALL restore colour, end the vignette, and return player control.
4. THE total time from catch to player regaining control SHALL NOT exceed the total time measured before this spec.
5. WHEN Woody is caught on the last life, THE Renderer SHALL play the same catch beat and show a "defeat"-style banner with original in-game text; there SHALL be no additional dead-wait pause after the banner appears.
6. WHILE Reduce_Motion is enabled, THE Renderer SHALL skip the hit-stop, greyscale transition, and vignette flash, but SHALL still display the respawn countdown and "defeat" banner.
7. THE system SHALL play an in-game announcer line for each of the following events: Woody caught, last life, game over, stage clear, and eating a monster.
8. THE announcer SHALL be implemented using the browser's SpeechSynthesis API with the pitch lowered and a WebAudio crackle/distortion layer applied, plus an on-screen banner as fallback when SpeechSynthesis is unavailable. If Kiro knows a better in-code voice approach, Kiro should propose it in the design.
9. THE announcer SHALL use original lines only. Example lines: "Woody has fallen.", "Last life.", "The hunt is over." (These are examples; the design may propose different lines.)
10. THE settings UI SHALL include an announcer on/off toggle.
11. THE announcer SHALL NOT speak before the first user gesture on the page.

### Requirement 8: Monster lighting (S1)

**User Story:** As a player, I want each monster to emit strong, atmospheric light, so that the game feels like a menacing ghost hunt rather than a flat cartoon.

#### Acceptance Criteria

1. WHEN a monster is in its Active_Form and out of the den, THE Renderer SHALL display a tracking spotlight and eye glow that are visibly brighter than those produced by the render-3d-readability spec.
2. THE bloom contribution of all monster lights combined SHALL keep FC4 at or below 2% at every Rendering_Tier.

### Requirement 9: Proximity tension effect (S2)

**User Story:** As a player, I want the screen to react when a monster is close, so that I feel rising danger without looking at a number.

#### Acceptance Criteria

1. WHILE the game is in the playing state, THE Renderer SHALL display a vignette that tints and pulses in intensity as a function of the nearest active monster's Path_Distance to Woody.
2. WHILE the game is in the playing state, THE Renderer SHALL display a heartbeat visual effect that grows stronger as the nearest active monster's Path_Distance to Woody decreases.
3. WHILE Reduce_Motion is enabled, THE Renderer SHALL suppress the vignette pulse and heartbeat animation, keeping only a static tint proportional to distance.
4. THE Proximity_Tension effect SHALL respect all other active accessibility settings.
5. THE Proximity_Tension effect SHALL be driven only by read-only sim state; it SHALL NOT modify any simulation value.

### Requirement 10: Sound effects (S3)

**User Story:** As a player, I want audio feedback for every game event, so that the game communicates state through sound as well as visuals.

#### Acceptance Criteria

1. THE WebAudio_Module SHALL play distinct sound effects for each of the following events: treat pickup, power-up pickup, monster-near (a rising sting that tracks the Proximity_Tension intensity defined in Requirement 9), catch or death, entering Frightened_Form, eating a monster, stage clear, and game over.
2. THE WebAudio_Module SHALL NOT start the AudioContext or play any sound before the first user gesture on the page.
3. WHEN a player activates the mute toggle in settings, THE WebAudio_Module SHALL silence all audio output immediately and resume from silence when muted again.
4. WHEN a player adjusts the volume control in settings, THE WebAudio_Module SHALL apply the new level to all subsequent audio output.
5. ALL sound effects SHALL be generated entirely in code using WebAudio synthesis. THE system SHALL ship NO audio asset files (no .mp3, .ogg, .wav, .flac or similar binary audio files). THE README SHALL note that all audio is synthesised in code.
6. IF the browser does not support the Web Audio API, THEN THE WebAudio_Module SHALL fail silently with no console errors and no effect on gameplay.
7. THE volume control and mute toggle SHALL be visible in the settings UI.

### Requirement 11: City surroundings (W1)

**User Story:** As a player, I want the maze to sit in a recognisable city context, so that the neighbourhood feels like a real place rather than a floating puzzle piece.

#### Acceptance Criteria

1. WHEN the scene is built, THE Renderer SHALL extend the city geometry past the playable maze boundary with darker low-detail city blocks, roads, or terrain that fade into fog toward the horizon.
2. THE city surroundings geometry SHALL keep the draw-call count and triangle count within the Frame_Budget at every Rendering_Tier.
3. THE surrounding geometry SHALL be tested with at least one live-path `buildScene` test that confirms the extended geometry is present in the scene graph.

### Requirement 12: Refined moon (W2)

**User Story:** As a player, I want a realistic moon in the sky, so that the night-time scene looks polished rather than primitive.

#### Acceptance Criteria

1. THE Renderer SHALL display the moon as a 3D sphere with a surface texture applied to the mesh.
2. THE Renderer SHALL display a soft halo and a light glow around the moon.
3. THE Renderer SHALL NOT display the moon as a flat disc or a billboard.

### Requirement 13: Refined stars (W3)

**User Story:** As a player, I want a realistic starfield, so that the sky looks like a real night and not a placeholder.

#### Acceptance Criteria

1. THE Renderer SHALL display stars with varied point sizes; a subset of stars SHALL be noticeably larger and brighter than the rest.
2. THE Renderer SHALL display stars with a soft twinkle animation.
3. WHILE Reduce_Motion is enabled, THE Renderer SHALL display stars at fixed brightness with no twinkle animation.
4. THE Renderer SHALL NOT display any star as a single-pixel dot.

### Requirement 14: Cross-cutting definition of done (X1)

**User Story:** As a developer, I want every task to meet a consistent completion bar, so that code that passes tests but changes nothing on screen does not ship.

#### Acceptance Criteria

1. WHEN a task is complete, `npx tsc --noEmit` SHALL produce no errors.
2. WHEN a task is complete, `npm test` SHALL pass with no failures.
3. WHEN a task is complete, the triangle count and draw-call count per Rendering_Tier SHALL be within the Frame_Budget.
4. WHEN a task introduces a visual change, the task SHALL include at least one live-path test that calls `buildScene` and asserts the new geometry or material is present in the scene graph.
5. THE Frame_Budget cap SHALL stay at 80 draw calls and 250,000 triangles at every Rendering_Tier.
6. THE Renderer SHALL use at most 78 draw calls on the High tier, reached by merging the `lampPools` draw into the `groundDiscs` draw so lamp pools draw with the discs; the roofs draw and the treat AO proxy draw SHALL stay as they are.

### Requirement 15: Final checkpoint (X2)

**User Story:** As a team, I want this spec's work to merge only when every frame check passes, so that main stays in a known-good state.

#### Acceptance Criteria

1. THE final merge to `main` SHALL occur only after all frame checks (FC1 ≥ 2.0, FC2 ≥ 1.3, FC4 ≤ 2%, FC5 ≥ 3:1 for every Actor at every Rendering_Tier) pass simultaneously.
2. THE final checkpoint SHALL absorb Spec C tasks 13 (final budget) and 14 (final checkpoint).

### Requirement 16: Browser pixel-diff gate (X3)

**User Story:** As a reviewer, I want an independent visual comparison after each group, so that regressions or no-op changes are caught before the next group starts.

#### Acceptance Criteria

1. WHEN each group (C, M, S, W) is complete, Claude SHALL run a browser pixel-diff comparison against the previous gate screenshot and record the result.

### Requirement 17: Scratch probes (X4)

**User Story:** As a developer, I want temporary diagnostic probes isolated and listed, so that they are never accidentally committed.

#### Acceptance Criteria

1. THE Renderer SHALL place any scratch diagnostic probes under the `_to_delete/` directory, which is gitignored.
2. WHEN a group is complete, the task report SHALL list every file placed in `_to_delete/` during that group's work.

### Requirement 22: Walk cycle driven by distance travelled (M4)

**User Story:** As a player, I want Woody's legs and the monsters' gaits to move smoothly, so that walking looks natural rather than choppy.

#### Acceptance Criteria

1. THE Renderer SHALL advance the Gait_Phase of Woody and of every monster in proportion to the distance the actor has travelled, and independent of tick count and frame count.
2. WHEN an Actor changes between idle and run, THE Renderer SHALL ease the leg pose and amplitude over the transition with no visible pop.
3. WHEN an Actor passes through a junction turn, THE Renderer SHALL keep the Gait_Phase continuous, with no reset and no jump.
4. THE Wolfy legs SHALL be Digitigrade, as stated in Requirement 1 criterion 13.
5. WHILE Reduce_Motion is enabled, THE Renderer SHALL hold each Actor in a fixed pose with no Gait_Phase advance.
6. THE Renderer SHALL include a test that moves an actor at two different frame rates over the same distance and asserts the same Gait_Phase.

### Requirement 23: Measured turning smoothness (M5)

**User Story:** As a player, I want turns to look smooth, so that the choppy turning I reported no longer occurs.

#### Acceptance Criteria

1. THE team SHALL treat choppy turning as the top-priority complaint of this spec, and Requirement 6 (smooth facing and arc cornering, M1 and M2) SHALL be implemented before this requirement's test is written.
2. THE test suite SHALL include a test that records Turn_Samples at 60 fps across a junction turn for each Actor (Woody, Wolfy, Drac, Mummie and Franky).
3. WHEN the Turn_Samples of an Actor are analysed, THE test SHALL assert that no per-frame yaw step exceeds 15°.
4. WHEN the Turn_Samples of an Actor are analysed, THE test SHALL assert that the direction of the render path changes by no more than a bounded angle per frame (the bound is proposed in the design), so no position kink occurs.
5. WHEN an Actor changes heading, THE test SHALL assert that the rendered yaw reaches the new heading within 150 ms.
6. WHILE Reduce_Motion is enabled, THE test SHALL assert that the rendered yaw and position snap to the new heading and grid position in the first frame.

### Requirement 24: Bones read cleaner than the street (P1)

**User Story:** As a player, I want bones to stand out from the street markings, so that I can tell which is which.

#### Acceptance Criteria

1. THE Renderer SHALL draw no Lane_Paint under or across any Bone.
2. THE frame-check ID frame test (or a CPU projection of the scene) SHALL assert that no Bone pixel is adjacent to a Lane_Paint pixel.
3. THE frame-check test SHALL assert a minimum contrast ratio between Bone pixels and the nearest Lane_Paint pixels; the ratio is proposed in the design.
4. THE Renderer MAY satisfy criteria 1 to 3 by dropping centreline dashes on stretches that hold Bones, moving Lane_Paint off the Pickup_Line, dimming the dashes, or giving Bones a raised, outlined, stylised look.
5. THE Renderer SHALL keep the draw-call and triangle counts within the Frame_Budget at every Rendering_Tier after the change.
6. THE system SHALL include a live-path `buildScene` test asserting that the changed Lane_Paint or Bone geometry is present in the scene graph.

### Requirement 25: Bones lie on Woody's path (P2)

**User Story:** As a player, I want every bone I can see to be one I can eat, so that I never chase a bone I cannot collect.

#### Acceptance Criteria

1. THE Renderer SHALL place every visible Bone exactly on the Pickup_Line of its street, which is Woody's real path.
2. WHEN Woody travels a street in either direction, THE Sim SHALL let Woody collect every Bone on that street.
3. THE Renderer SHALL show one clean row of Bones per street, with no second row, lane offset, or duplicate Bone on a two-way street.
4. THE task report for this requirement SHALL record the investigated cause of Forest's report that two-way street bones were not eatable on one-way streets, and the fix.
5. THE test suite SHALL include a test over the Gaslamp preset and at least two other mazes that asserts every rendered Bone position equals a position Woody passes through and that Woody collects it from both travel directions.

### Requirement 26: Clarity rule (P3)

**User Story:** As a player, I want a clean screen, so that I always know what I can eat and where I can go.

#### Acceptance Criteria

1. THE Renderer SHALL display no overlapping HUD elements and no visual effect that hides a Bone, a street, or an Actor at Gameplay_Zoom.
2. THE Renderer SHALL make edible items (Bones and power-ups) distinguishable from every non-edible street feature by shape or contrast at Gameplay_Zoom.
3. THE art direction of every group SHALL be stylised, hand-crafted, and cosy-but-menacing 3D, and SHALL NOT use generic hyper-realistic rendering that strains performance.
4. WHEN a new visual effect is added by any group, THE effect SHALL be checked against criteria 1 and 2 in that group's browser gate.

### Requirement 27: Wrap portals in the maze graph (R1)

**User Story:** As a player, I want to run off one end of the map and appear on the other side, so that edge streets lead somewhere.

#### Acceptance Criteria

1. WHERE a street reaches the playable map edge and ends there, THE Maze SHALL mark that end as a Portal.
2. WHEN Woody moves through a Portal, THE Sim SHALL place Woody at the paired Portal and continue Woody's movement in the direction leading away from that Portal.
3. WHEN a monster moves through a Portal, THE Sim SHALL place the monster at the paired Portal in the same way.
4. THE Maze SHALL record each Portal_Pair as a Portal_Link in the maze graph, so that the Sim, the Planner and the MCP agents all read the same links.
5. THE Planner SHALL count a Portal_Link as a graph edge in path distances, flee logic, and ambush logic.
6. THE MCP agents' view of the maze (`describe_maze`, `plan_move`) SHALL include the Portal_Links.

### Requirement 28: Portal pairing is map-agnostic and deterministic (R2)

**User Story:** As a developer, I want portals found from the maze alone, so that every neighbourhood gets correct wraps with no hand placement.

#### Acceptance Criteria

1. THE Maze_Generator SHALL find Portal candidates as boundary dead-end streets and pair them on opposite map sides by position along the edge.
2. IF a maze has no suitable Portal_Pair, THEN THE Maze_Generator SHALL produce a maze with no Portal_Links and no wrap.
3. WHEN the same maze input and seed are given twice, THE Maze_Generator SHALL produce identical Portal_Links.
4. THE test suite SHALL test Portal pairing on the Gaslamp preset and at least two other mazes, including a property test for determinism and for each Portal_Pair joining two distinct Portals on opposite sides.
5. THE maze-core property that every treat and power-up is reachable from the Puppy_Start SHALL hold when Portal_Links are counted as edges, and SHALL also hold when they are not counted.

### Requirement 29: Maze-core rules stay valid (R3)

**User Story:** As a developer, I want the portal change to keep existing maze guarantees, so that no earlier spec breaks.

#### Acceptance Criteria

1. THE Maze type SHALL gain an optional `portals` list; WHEN a Maze JSON without a `portals` field is parsed, THE parser SHALL accept it and treat the maze as having no Portals.
2. WHEN a Maze with Portals is serialised and parsed again, THE serialiser SHALL produce byte-identical output.
3. WHERE a boundary dead-end street shorter than 40 m is a Portal candidate, THE dead-end removal in `maze/dead-ends.ts` SHALL keep that stub.
4. THE task report SHALL list every maze-core rule that changes, with the reason, and SHALL state "no rule changed" for every rule that stays as it was.
5. THE MCP server tool schemas SHALL stay backward compatible: existing fields keep their names and meaning, and Portal_Links appear only as added optional fields.
6. THE existing maze-core tests, planner tests and MCP server tests SHALL pass without changes other than additions, except the edits that criterion 7 lists.
7. THE following maze-core rule changes on purpose: maze-core Requirement 6.1 and 6.2 (a Dead_End shorter than the Dead_End_Threshold is removed) no longer applies to a Dead_End whose Degree-1 Junction lies within `BOUNDARY_TOLERANCE_M` (25 m) of the Bbox edge. The reason is that the 40 m rule removes the only Portal candidates on the Gaslamp preset. Tests that pin the old Gaslamp result (junction, corridor and treat counts, total corridor length, and the dead-end invariant of Property 3) are edited on purpose to the new values and are listed in the task report. WHEN no Portal candidate exists, THE Maze_Generator SHALL produce the same maze as before.
8. THE following maze-core rule also changes on purpose (Forest's decision, 2026-11-18, "place power-ups after portals"): maze-core Requirement 9.2 and 9.3 (power-up candidates are every Junction except Puppy_Start and Den) now also exclude the Junctions that are Portal ends. THE Maze_Generator SHALL choose Portals first (excluding only Puppy_Start and Den), then place power-ups by the same farthest-point rule and tie-breaks, with distances measured as before. Power-ups SHALL stay reachable and distinct from Puppy_Start and Den. IF excluding Portal ends leaves fewer candidates than Power_Up_Count, THEN THE Maze_Generator SHALL return Maze_Too_Small. WHEN no Portal exists, THE power-up placement SHALL be identical to before. Tests that pin Gaslamp power-up junctions or the power-up limit are edited on purpose and listed in the task report.

### Requirement 30: Portal visual (R4)

**User Story:** As a player, I want a clear visual cue when I wrap, so that the jump across the map makes sense.

#### Acceptance Criteria

1. WHEN an Actor wraps, THE Renderer SHALL show a short fade or glow effect at both the exit Portal and the entry Portal, with the camera unchanged.
2. THE Renderer SHALL show each Portal as a visible marker at the street end, so the player can see where a wrap is possible.
3. WHILE Reduce_Motion is enabled, THE Renderer SHALL apply the wrap instantly with no fade or glow animation.
4. THE Renderer SHALL show no Actor or Bone jumping across the map without the effect in criterion 1 or, under Reduce_Motion, the marker in criterion 2.
5. THE system SHALL include a live-path `buildScene` test asserting that the Portal markers are present in the scene graph for a maze with Portals.
6. THE Renderer SHALL keep the draw-call and triangle counts within the Frame_Budget at every Rendering_Tier with Portal markers present.

### Requirement 31: Bigger characters (M0, first item of group M)

**User Story:** As a player, I want Woody and the monsters drawn larger, so that the menacing detail of the redesigned actors reads at Gameplay_Zoom (Forest, 2026-11-17 16:50: actors are only about 25 to 40 px tall at gate D-C).

#### Acceptance Criteria

1. THE Renderer SHALL scale Woody and all four monsters by a common factor between 1.4 and 1.6 relative to the gate-C sizes (the design picks the value), applied through the actor scale path and not by editing each part list.
2. THE scaled footprint of every Actor in every Form SHALL stay within the street corridor width at Gameplay_Zoom, so that no Actor overlaps a building footprint while on its street (the design defines the corridor width measure); WHERE a street is too narrow for the chosen factor, THE Renderer SHALL limit the factor for all Actors equally, with no per-street size change.
3. THE camera pose, framing and the whole-maze-visible rule SHALL remain unchanged.
4. THE Footprint_Table and the frozen actor heights SHALL be updated on purpose to the scaled values, and THE task report SHALL list the old and new value of every changed entry.
5. AFTER scaling, THE Renderer SHALL produce an FC5 ratio of at least 3.3:1 for every Actor at every Rendering_Tier, SHALL keep the Wolfy–Woody Mask_IoU limits of Requirement 2 and the Drac front/back Mask_IoU limit of Requirement 1, SHALL keep each Actor at or below 4,000 triangles, and SHALL keep every Rendering_Tier within the Frame_Budget (High tier at most 78 draw calls).
6. THE scaled Actors SHALL reach a measured screen height of at least 1.4 times the gate-C value at the test viewports, THE task report SHALL record the heights in px before and after, and THE test suite SHALL include at least one live-path `buildScene` test asserting the scaled Actors.
7. THE Sim SHALL keep catch and pickup gameplay unchanged: the scale is render-only, and the Sim's catch distance and eat window SHALL NOT change.

### Requirement 32: Faces (group F)

**User Story:** As a player, I want big, clean, painted monster faces, so that each face is the striking read of its character. Forest's direction (2026-11-18 01:23), verbatim: "The face of these mosnter is the striking feature, make sure faces as bigger than then body itself and clean drawn likely drawn using Ai tools similar to a world modal tool not just code, captured the faces and loaded directly, what do you think?" Forest accepted the painterly-neon style for the faces at 01:41 and 01:44. Group F runs after group R and before groups H and W.

#### Acceptance Criteria

1. WHEN the game is in the playing state, THE Renderer SHALL display the head of Woody and the head of each monster larger than that Actor's body at Gameplay_Zoom, while the bodies keep the shape-language heights and builds.
2. THE Renderer SHALL build one Face_Atlas from the accepted painterly-neon images in `assets-src/faces/*_neo.png` (Wolfy, Drac and Mummie now; Franky and Woody when available).
3. IF a face image is missing or fails to load, THEN THE Renderer SHALL draw that Actor's face with the code-drawn Vector_Fallback_Face and SHALL write no console error.
4. THE Renderer SHALL draw each face on a camera-facing Head_Quad that uses the Face_Atlas texture, adding at most one draw call.
5. THE Renderer SHALL keep every Rendering_Tier within 80 draw calls and 250,000 triangles with the faces present, and the High tier within 80 draw calls.
6. WHEN the Death_Beat plays, THE Renderer SHALL draw every face in greyscale.
7. WHILE a monster is in its Frightened_Form, THE Renderer SHALL draw that monster's face from the frightened cells of the Face_Atlas.
8. WHILE Reduce_Motion is enabled, THE Renderer SHALL draw each face as a static image with no animated face effect.
9. THE Renderer SHALL keep the bloom contribution of the faces within the FC4 limit of 2% at every Rendering_Tier.
10. THE file `docs/face-assets.md` SHALL record the model id, the licence, the prompts, the generation date and who generated each face image, and THE README SHALL credit the face art.
11. THE face art SHALL consist of original designs only, and THE Kiro agent SHALL NOT type or store any Hugging Face access token.
12. THE Renderer SHALL produce an FC5 ratio of at least 3.0:1 for every Actor at every Rendering_Tier at every sampled position, including Medium and Low, where Forest's gate D-R browser check measured Wolfy 2.66, Mummie 2.90 and Franky 2.77 at some positions.
13. WHERE the Rendering_Tier is Medium or Low, THE Renderer SHALL draw a stronger monster rim or emissive outline within the draw-call and triangle caps.
14. THE test suite SHALL include a CPU test that samples several positions per monster and asserts the FC5 ratio of requirement 12 at every Rendering_Tier.
15. THE all-pairs silhouette test SHALL be updated on purpose for the new heads, and THE task report SHALL record the old and new value of every changed threshold or measurement.
16. THE test suite SHALL include a live-path `buildScene` test asserting that the Head_Quads and the Face_Atlas material (or the Vector_Fallback_Face material) are present in the scene graph.

### Requirement 33: Painterly-neon theme (groups H and W)

**User Story:** As a player, I want the map, start screen, moon, stars, castle and surroundings to share one painterly-neon look, so that the game feels like one hand-made world. This follows Forest's art-direction decision (2026-11-18 01:41 and 01:44) and the steering section "Painterly-neon theme".

#### Acceptance Criteria

1. THE Renderer SHALL apply the Painterly_Neon_Theme to the map palette, the start screen, the moon, the stars, the Castle and the city surroundings.
2. THE Painterly_Neon_Theme SHALL consist of soft hand-painted illustration shading with warm painterly texture, magenta and cyan rim light, faint glowing circuit lines, deep night blue and violet colours, and clean dark outlines with bold shapes.
3. WHERE a 2D layer (start-screen key art, moon disc, Castle backdrop or sky) uses generated image art, THE system SHALL generate that art with the open-licence model used for the faces and SHALL record the model id, licence, prompts, date and generator in `docs/face-assets.md`.
4. THE 3D geometry of the Castle and the surroundings SHALL keep the Frame_Budget and take its palette from the Painterly_Neon_Theme.
5. THE theme prompts, documents and code comments SHALL describe the theme by its qualities and SHALL NOT name any studio or film; every design SHALL be original.
6. THE Renderer SHALL keep FC1 to FC5 and the clarity rule of Requirement 26 satisfied with the theme applied, so that readability wins over decoration.

### Requirement 34: Face close-up pop and gate F2 follow-ups (F3)

**User Story:** As a player, I want a large painted face of a monster to pop in at the screen edge when it is close, caught me or turned frightened, so that I can read the faces that are only about 30 to 40 px tall at the play camera. This follows Forest's decision (2026-11-18 13:58, "face close-up pop") and the browser gate D-F2 result (PARTIAL: High and Low pass; Medium Mummie FC5 2.69 and 2.996 in 2 of 5 samples; scene build time 2,119 ms under load against the 1,500 ms ceiling). Source: `docs/spec-inputs/characters-feel-world_input_2026.11.16.1640.md`, last section.

Terms used here: **Face_Card** is a large 2D picture of one monster's face, drawn from the Face_Atlas art (the Vector_Fallback_Face for Franky and Woody until their images exist), shown in the HUD layer and not as the 3D quad. **Near_Distance_N** is the number of cells within which a monster counts as near Woody; the proposal is `N = 4` cells (path or grid distance), a tunable constant. **Proposal, Forest to confirm:** N = 4, the exit distance N + 1, the 0.8 s minimum show time and the card size in the design.

#### Acceptance Criteria

1. WHEN the nearest monster outside the den is within Near_Distance_N cells of Woody, THE Face_Pop_Layer SHALL slide in a Face_Card of that monster at a screen edge, drawn from the Face_Atlas art (painterly-neon; the Vector_Fallback_Face for Franky and Woody until their images land) and shown large and clean.
2. WHEN a monster with a visible Face_Card moves beyond Near_Distance_N + 1 cells from Woody (hysteresis, so the card does not flicker at the boundary), THE Face_Pop_Layer SHALL slide that Face_Card out.
3. WHEN a monster catches Woody, THE Face_Pop_Layer SHALL show the Face_Card of the catching monster.
4. WHEN a monster turns frightened, THE Face_Pop_Layer SHALL show the Face_Card of that monster with the frightened art.
5. THE Renderer SHALL keep the play camera and the maze view unchanged by the Face_Pop_Layer.
6. THE Face_Pop_Layer SHALL show at most two Face_Cards at the same time, and WHEN more than two monsters qualify, THE Face_Pop_Layer SHALL keep the cards of the two nearest monsters.
7. WHEN two monsters qualify at equal distance, THE Face_Pop_Layer SHALL choose between them by the lower monster index, so that the choice is deterministic.
8. THE Face_Pop_Layer SHALL place each Face_Card at a screen edge or corner so that the card does not cover Woody's on-screen position, the score or the lives.
9. WHILE Reduce_Motion is on, THE Face_Pop_Layer SHALL fade each Face_Card in and out instead of sliding it.
10. THE Face_Card SHALL be a 2D HUD-layer element over the 3D canvas and SHALL add no draw call and no triangle to the 3D scene, so that the Frame_Budget at every Rendering_Tier is unchanged.
11. THE Face_Pop_Layer SHALL leave keyboard play unaffected and SHALL NOT take focus.
12. WHERE a Face_Card shows text, THE Face_Pop_Layer SHALL render that text with a contrast ratio of at least 4.5:1.
13. THE Face_Pop_Layer trigger logic SHALL be a pure, deterministic function that reads simulation state and events, runs in the Renderer only, and never changes gameplay.
14. THE Renderer SHALL keep FC5 for Mummie at the Medium tier at or above 3.0 at every sample in the CPU model, with the orchestrator's browser frame check as the authority.
15. THE real Gaslamp `buildScene` SHALL complete in under about 1,300 ms on the developer machine, run alone and quiet, and THE scene-build-time test ceiling of 1,500 ms SHALL stay unchanged.

### Requirement 35: Gate F3 follow-ups: Medium Mummie FC5 and a deterministic default suite (F4)

**User Story:** As the product owner, I want Mummie to read clearly at the Medium tier in the real browser and the default test run to give the same result every time, so that the quality tiers hold in play and a loaded machine cannot fail the suite.

Source: browser gate D-F3 (orchestrator, Chrome on a portrait monitor, 1080x1729, DPR 1, commit `e0a170e`). High and Low pass (browser FC5 ranges: High 5.13 to 7.59, Low 3.17 to 6.05). Medium fails: Mummie FC5 was 2.61, 2.77 and 2.80 in 3 of 4 samples. Task 11.2 (Mummie Medium outline mix 1, CPU `MEDIUM_BLOOM_HALO` 0.4) did not lift it in the browser, although the CPU model predicted a pass (Medium Mummie minimum 4.86). The face pop works in live play. A clean-clone run of `e0a170e` was good apart from the known timing test: `scene-build-time.test.ts` failed under full-suite load and passed alone (the fourth such failure).

Terms used here: **Calibrated_Model** is the CPU FC5 model (`tests/support/fc5-model.ts`) after it is fitted to the recorded browser numbers. **Portrait_Viewport** is 1080x1729 at DPR 1. **Perf_Check** is the `scene-build-time` CPU timing test. Values marked "proposal" are for Forest to confirm.

#### Acceptance Criteria

1. WHILE the quality tier is Medium, THE Renderer SHALL keep FC5 for Mummie at or above 3.0 in every orchestrator browser frame-check sample, and THE threshold of 3.0 SHALL stay unchanged.
2. THE Calibrated_Model SHALL include the Portrait_Viewport in its viewports, in addition to the existing test viewports.
3. THE Calibrated_Model SHALL return a Medium Mummie FC5 below 3.0 for the configuration of commit `e0a170e`, so that the model fails where the browser fails (browser samples 2.61 to 2.80).
4. THE Calibrated_Model SHALL return an FC5 of at least 3.0 for every actor at the High tier (browser range 5.13 to 7.59) and at the Low tier (browser range 3.17 to 6.05) for the configuration of commit `e0a170e`.
5. THE calibration SHALL record the fitted terms and the residual (model minus browser) for each recorded browser range per tier, in the task report and in `design.md`.
6. WHEN the Medium Mummie fix is applied, THE Calibrated_Model SHALL return a Medium Mummie FC5 of at least 3.3 at every sample and every viewport including the Portrait_Viewport (proposal: margin of 0.3 over the 3.0 threshold).
7. WHEN the Medium Mummie fix is applied, THE Renderer SHALL keep the High and Low per-tier uniform values identical to those of commit `e0a170e`, and THE Calibrated_Model SHALL return unchanged High and Low CPU values.
8. WHEN the Medium Mummie fix is applied, THE Renderer SHALL keep FC1, FC2, FC4 and F4 no worse than their gate D-F3 values.
9. THE Renderer SHALL keep draw calls at or below 80 and triangles at or below 250,000 at every Rendering_Tier, and the fix SHALL use shared uniforms and add no draw call.
10. THE default test run (`npm test` and `npx vitest run`) SHALL exclude the Perf_Check.
11. THE project SHALL provide an npm script `test:perf` that runs the Perf_Check alone, with no operating-system-specific shell syntax.
12. THE Perf_Check SHALL keep its ceiling of 1,500 ms, and THE ceiling SHALL NOT be raised.
13. THE definition of done for every task of group F4 from task 12.1 on SHALL include `npm run test:perf` run alone, in addition to `npm test`.
14. THE orchestrator's browser frame check SHALL be the authority for criterion 1, and a CPU model result alone SHALL NOT close the requirement.

### Requirement 36: Gate F4 follow-ups: frame-check correctness and a junction-scan FC5 gate (F5)

**User Story:** As the product owner, I want the FC5 measurement to match its definition and a repeatable scan of every junction, so that a near-threshold dip is found by a script before I play, not by chance in a sample.

Source: browser gate D-F4 (orchestrator, portrait 1080x1729, GPU Chrome, F4 checkpoint commit `0ffdb44`). High passed. Medium Mummie improved (1 of 9 samples below 3.0, against 3 of 4 before). Near-threshold dips remain and follow placements, for any monster: Medium Mummie 2.98 (ringP95 still 0.60), Medium Franky 2.74, Medium Wolfy 2.97 (each 1 of 9 samples), Low Franky 2.90 (1 of 3; F4 did not change Low). Task 12.3 found that each actor's ground disc under its contact blob is classed `other` in the ID render (`contactBlobs` is not in `id-render.ts` `BY_NAME`), so the own disc counts in the ring, and that `run({ actorsOut: true })` does not move the actors (`placeActorsOut` passes the same tick, so `stepMotion` keeps the smoothed positions). Task 12.3 also changed the Medium contact-blob actor scale from 1.3 to 0.78 (`contact-blobs.ts` `BLOB_ACTOR_SCALE_BY_TIER`) and built a headless Chrome harness in `_to_delete/cdp-*.mjs`.

Terms used here: **Own_Disc** is an actor's ground disc, and **Own_Pool** is its spotlight pool (both are in `ringExcluded` in `classes.ts`). **Junction_Scan** is the dev script `npm run scan:fc5`. **Portrait_Viewport** is 1080x1729 at DPR 1 (Requirement 35). **Blob_Scale** is `BLOB_ACTOR_SCALE_BY_TIER`. Values marked "proposal" are for Forest to confirm.

#### Acceptance Criteria

1. THE frame check SHALL exclude each actor's Own_Disc and Own_Pool from that actor's FC5 ring, including the pixels where the actor's contact blob or any other overlay covers the Own_Disc.
2. THE frame check SHALL keep the FC5 threshold of 3.0 and the ring of 12 px Chebyshev distance unchanged.
3. THE frame check SHALL count the ground disc and pool of another actor as ring pixels for this actor, as the FC5 definition states.
4. WHEN `run({ actorsOut: true })` is called, THE frame check SHALL place every monster at its chosen out-of-den spot before sampling.
5. THE test suite SHALL include a test that shows the sampled monster positions after `run({ actorsOut: true })` equal the chosen out-of-den spots.
6. THE project SHALL provide a Junction_Scan as a dev script outside the default test suite, run with `npm run scan:fc5`, kept in the repository and not in `_to_delete/`.
7. THE Junction_Scan SHALL render the real game in headless Chrome at the Portrait_Viewport.
8. THE Junction_Scan SHALL place every monster at every junction of the Gaslamp maze at the High, Medium and Low tiers.
9. THE Junction_Scan SHALL report the minimum FC5 per monster per tier together with the placement of each minimum.
10. THE Junction_Scan SHALL pass when every reported minimum is at least 3.0, and at least 3.1 for Wolfy where that floor applies.
11. THE Junction_Scan SHALL run on Windows, macOS and Linux and SHALL add no new dependency.
12. IF Chrome is not installed, THEN THE Junction_Scan SHALL report "skipped" and exit without failing.
13. THE Junction_Scan SHALL write a JSON report under a gitignored folder and print a console table of the minimums.
14. THE Medium Blob_Scale SHALL be decided on looks: after the measurement fix, THE Junction_Scan minimums SHALL be reported with a Blob_Scale of 1.3 and with 0.78.
15. THE Renderer SHALL keep the Medium Blob_Scale at 1.3 unless 0.78 is needed to pass the Junction_Scan.
16. IF neither Blob_Scale value passes the Junction_Scan, THEN THE Renderer SHALL be changed at the failing placements by darkening or tightening the bright surroundings and SHALL NOT brighten any actor, and the FC5 threshold SHALL stay at 3.0.
17. WHEN the F5 changes are applied, THE Renderer SHALL keep the High and Low results no worse than at commit `0ffdb44`.
18. THE Renderer SHALL keep draw calls at or below 80 and triangles at or below 250,000 at every Rendering_Tier.
19. THE orchestrator's browser frame check SHALL be the authority, and THE Junction_Scan SHALL be the gate tool the orchestrator can rerun.

## Open Questions

None.
