# Requirements Document

## Introduction

The `characters-feel-world` spec covers four groups of work for Woody's maze-chase game (Kiroween 2026):

- **C – Characters:** redesign all five actors to be menacing, full-body, and readable at gameplay zoom, absorbing the unfinished Drac work from Spec C (tasks 13–15).
- **H – Castle Home:** a map-agnostic gothic castle prefab attached deterministically to the maze boundary, replacing the in-maze den position for every neighbourhood.
- **M – Motion and death:** smooth turning, arc cornering, and a readable death beat.
- **S – Chase tension, light and sound:** brighter monster lighting, proximity tension effects, and the full WebAudio sound layer.
- **W – World:** city surroundings that extend past the playable maze, a refined 3D moon, and varied stars.

The spec absorbs Spec C tasks 13 (final budget), 14 (final checkpoint), and 15 (Drac D1 readability). Two tests are currently red on branch `wip/spec-c-2026-11-15` (HEAD `47497a6`) and must be fixed as part of group C: `tests/game/render3d/footprint-table.test.ts` and `tests/game/render3d/readability/silhouette.test.ts`. Group H follows group C. The final checkpoint for this spec merges to `main` only after all frame checks pass.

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

### Requirement 2: Wolfy–Woody distinction (C3)

**User Story:** As a player, I want Wolfy and Woody to look clearly different, so that I never mistake the monster for the character I control.

#### Acceptance Criteria

1. THE Renderer SHALL produce Wolfy and Woody meshes whose active-form Mask_IoU at Gameplay_Zoom is at most 0.35.
2. THE Renderer SHALL produce Wolfy and Woody materials that are separated by lightness: Woody's body colour SHALL have an HSL lightness of at least 0.60, and Wolfy's fur colour SHALL have an HSL lightness of at most 0.35, so the two characters read as clearly different in both darkness and saturation at gameplay zoom.
3. Wolfy's fur colour SHALL remain in the red-amber family (HSL hue in the range 10°–40°) as approved by Forest; the separation from Woody (warm white/tan, lightness ≥ 0.60) is achieved through lightness and saturation contrast, not a hue shift.
4. THE silhouette IoU test in `tests/game/render3d/readability/silhouette.test.ts` SHALL pass the thresholds defined in criteria 1 and 2.

### Requirement 3: Contrast and readability (C5)

**User Story:** As a player, I want every character to stand out clearly from the street, so that I can track them without strain.

#### Acceptance Criteria

1. WHEN the game is in the playing state with all monsters out of the den, THE Renderer SHALL produce an FC5 ratio of at least 3:1 for every Actor at every Rendering_Tier.
2. THE Renderer SHALL produce an FC5 ratio of at least 3.3:1 for every Actor at every Rendering_Tier (minimum margin proposed by Kiro; Drac's current measured ratio is 3.04).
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

## Open Questions

None.
