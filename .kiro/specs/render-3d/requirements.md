# Requirements Document

## Introduction

The `render-3d` feature replaces the 2D canvas drawing with a tilted 3D diorama of the real neighbourhood at night, built with Three.js. The camera frames the whole maze at about 50° from vertical. City blocks rise between the streets, amber gaslamps mark junctions, and Woody, Wolfy, treats and power-ups are low-poly models built in code. The simulation, controls, scoring and all game rules stay exactly as they are. The existing 2D renderer remains as the fallback when WebGL is unavailable, when the WebGL context is lost during a round, or when the URL contains `?renderer=2d`. Three.js and the 3D renderer load as a separate lazy chunk only when WebGL works.

Sources: `docs/spec-inputs/render-3d_input_2026.11.14.0220.md`, the 3D direction section of `.kiro/steering/look-and-feel.md`, all steering files, the clarifying answers from Forest, and the existing code in `game/render`, `game/app.ts`, `game/main.ts` and `game/ui`.

Out of scope: a chase camera, sound, the other three monsters (the `monster-agents` spec), and any gameplay or balance change.

## Glossary

- **Game**: The browser application in `/game` that composes the simulation, input, renderers and HTML shell.
- **Simulation**: The pure, deterministic game logic in `game/sim`. It produces Game_State and sim events.
- **Game_State**: The immutable state object the Simulation produces on each tick.
- **Renderer_2D**: The existing Canvas 2D renderer in `game/render`.
- **Renderer_3D**: The new Three.js renderer under `game/render3d/`.
- **Renderer_Selector**: The module that decides, once per round start, whether the Game uses Renderer_3D or Renderer_2D.
- **WebGL_Available**: True when a WebGL rendering context can be created on a canvas without error.
- **Forced_2D_Switch**: The URL query parameter `renderer=2d`.
- **Three_Chunk**: The separately built JavaScript chunk that contains Three.js and Renderer_3D.
- **Local_Plane**: The Maze coordinate system in metres, with x pointing east and y pointing north.
- **Scene_Space**: The 3D coordinate system in metres, with x pointing east, z pointing south and y pointing up.
- **Maze**: The street graph (corridors, junctions, treats, power-ups) built from OpenStreetMap data.
- **Corridor_Polyline**: The ordered list of Local_Plane points that describes one corridor.
- **Street_Width**: 9 m, the drawn width of a street ribbon.
- **Street_Cell**: A cell of the Footprint_Grid whose centre lies within half of Street_Width plus Sidewalk_Width of any Corridor_Polyline.
- **Footprint_Grid**: A grid of square cells, about 4 m on a side, laid over the Maze bounding box.
- **Building_Footprint**: A group of connected non-street cells in the Footprint_Grid.
- **Building_Seed**: The integer derived from the Maze seed and a Building_Footprint identifier that drives deterministic height and window choices.
- **Gaslamp_Post**: An amber lamp post with an emissive glow sprite placed at a junction.
- **Interpolated_Position**: The position of an actor between the previous and the current Game_State, computed from the loop alpha. Renderer_2D and Renderer_3D use the same computation.
- **Frightened_State**: The state in which Wolfy flees from Woody after a power-up is taken.
- **Reduce_Motion**: One shared boolean setting that turns off the intro rise, lamp flicker, idle camera drift and, in later specs, shake, flashing and particles.
- **Reduce_Motion_Checkbox**: The checkbox on the start panel that sets Reduce_Motion.
- **Intro_Shot**: The camera ease from top-down to the tilt, with buildings rising from flat, during the round-start countdown.
- **Frame_Budget**: The maximum draw calls and triangles that Renderer_3D submits in one frame for the Gaslamp Stage: 80 draw calls and 250,000 triangles. The design may set lower limits.
- **Sidewalk_Width**: 2 m, the drawn width of the sidewalk edge on each side of a street ribbon.
- **Overlay_Canvas**: A transparent 2D canvas stacked over the WebGL canvas that the existing HUD and overlay drawing code draws on while Renderer_3D is active.
- **Reference_Machine**: Forest's laptop, the machine on which frame time is measured.
- **FPS_Meter**: The dev-only frame-time meter enabled by the URL query parameter `fps=1`.
- **Bat**: A small low-poly bat silhouette that drifts high above the Maze as an atmospheric element.
- **Bundle_Budget**: 250 KB gzip, the limit for all built JavaScript combined.
- **HUD_Layer**: The player-facing overlay that shows lives, score, high score, power-up timer, countdown, pause and game over text, and the attribution label above the 3D canvas.
- **Attribution_Label**: The visible text "© OpenStreetMap contributors".

## Requirements

### Requirement 1: Renderer selection

**User Story:** As a player, I want the game to use 3D when my browser supports it and fall back to the flat view otherwise, so that the game always works.

#### Acceptance Criteria

1. WHEN a round starts, WebGL_Available is true and the Forced_2D_Switch is absent, THE Renderer_Selector SHALL select Renderer_3D.
2. WHEN a round starts and WebGL_Available is false, THE Renderer_Selector SHALL select Renderer_2D.
3. WHEN a round starts and the Forced_2D_Switch is present in the page URL, THE Renderer_Selector SHALL select Renderer_2D regardless of WebGL_Available.
4. IF creating the Renderer_3D fails for any reason during a round start, THEN THE Renderer_Selector SHALL select Renderer_2D and start the round without showing an error message to the player.
5. THE Game SHALL provide the same Renderer interface contract (draw, resize, size, dpr) to the game loop for both Renderer_2D and Renderer_3D.
6. WHILE Renderer_2D is selected, THE Game SHALL render the Maze, actors, HUD and overlays exactly as it did before this feature.

### Requirement 2: Lazy loading and bundle budget

**User Story:** As a player on a slow connection, I want the 3D code to download only when it can be used, so that the page loads quickly.

#### Acceptance Criteria

1. THE Game build SHALL emit Three.js and Renderer_3D as the Three_Chunk, separate from the entry chunk.
2. WHEN WebGL_Available is true and the Forced_2D_Switch is absent, THE Game SHALL request the Three_Chunk.
3. WHILE the Forced_2D_Switch is present or WebGL_Available is false, THE Game SHALL complete a full round without requesting the Three_Chunk.
4. THE entry chunk and every chunk reachable from Renderer_2D SHALL contain no Three.js module.
5. THE Game SHALL import Three.js only from files under `game/render3d/`.
6. THE built JavaScript, summed over all chunks and measured as gzip, SHALL be at most 250 KB.
7. WHILE the Three_Chunk is loading, THE Game SHALL keep the start panel responsive to keyboard input.
8. IF the Three_Chunk fails to load, THEN THE Renderer_Selector SHALL select Renderer_2D and start the round without showing an error message to the player.
9. THE package manifest SHALL pin the Three.js dependency to an exact version with no `^` or `~` prefix and SHALL add no other 3D dependency.

### Requirement 3: WebGL context loss recovery

**User Story:** As a player, I want the game to keep running if the graphics context is lost, so that a driver hiccup does not end my round.

#### Acceptance Criteria

1. WHEN a `webglcontextlost` event fires on the canvas during a round, THE Game SHALL switch the active renderer to Renderer_2D on the same Game_State.
2. WHEN the switch to Renderer_2D happens, THE Game SHALL leave the game loop running with the same tick, score, lives, timers and Screen.
3. WHEN the switch to Renderer_2D happens, THE Game SHALL release the Renderer_3D resources (geometries, materials, textures, render targets and the WebGL renderer).
4. WHEN the switch to Renderer_2D happens, THE Game SHALL show no error message or dialog to the player.
5. WHEN a `webglcontextlost` event fires, THE Game SHALL call `preventDefault` on the event so the browser does not discard the context handling.
6. WHEN the switch to Renderer_2D happens, THE Game SHALL draw the next frame with Renderer_2D within one animation frame.
7. WHEN the round ends and a new round starts after a context loss, THE Renderer_Selector SHALL apply the selection rules of Requirement 1 again.
8. WHEN a `webglcontextrestored` event fires after the switch to Renderer_2D, THE Game SHALL keep Renderer_2D active until the current round ends.

### Requirement 4: Camera and world mapping

**User Story:** As a player, I want to see the whole maze at once from a pleasant tilted angle, so that I can plan my route.

#### Acceptance Criteria

1. THE Renderer_3D SHALL map Local_Plane metres to Scene_Space metres 1:1, with Scene x equal to Local_Plane x, Scene z equal to the negation of Local_Plane y, and Scene y pointing up.
2. THE Renderer_3D SHALL provide a mapping from Scene_Space back to Local_Plane such that mapping a Local_Plane point to Scene_Space and back returns the original point within 1e-9 m.
3. THE Renderer_3D SHALL use a perspective camera tilted 50° from vertical, with a tolerance of 1°, during play.
4. THE Renderer_3D SHALL frame the full Maze bounding box, including all Street_Width ribbons, inside the visible canvas area with a margin of at least 16 CSS pixels on each side, below the HUD_Layer top band.
5. WHEN the canvas size changes, THE Renderer_3D SHALL refit the camera so that the full Maze remains visible, using the new size.
6. THE Renderer_3D SHALL cap the device pixel ratio used for the WebGL drawing buffer at 2.
7. WHILE the Screen is playing, paused or game over, THE Renderer_3D SHALL keep the camera orientation constant.
8. WHILE the start screen is shown, WHERE Reduce_Motion is off, THE Renderer_3D SHALL apply a gentle idle camera drift that keeps the full Maze visible.
9. THE Renderer_3D SHALL place each actor and pickup from the same Interpolated_Position computation that Renderer_2D uses, so that the actor positions in Local_Plane are identical for both renderers on the same Game_State and alpha.
10. WHEN the Game_State `resetEpoch` differs between the previous and the current state, THE Renderer_3D SHALL place actors at the current position without interpolation.

### Requirement 5: Streets

**User Story:** As a player, I want streets to look like glowing asphalt ribbons, so that the maze paths are obvious.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw one asphalt ribbon of Street_Width along each Corridor_Polyline.
2. THE Renderer_3D SHALL draw a lighter sidewalk edge of Sidewalk_Width along both sides of each street ribbon.
3. THE Renderer_3D SHALL draw an emissive purple edge-glow strip along each street ribbon.
4. THE street ribbon builder SHALL produce vertices whose centreline lies within 1e-6 m of the Corridor_Polyline points.
5. WHEN a corridor has a Corridor_Polyline with fewer than two points, THE street ribbon builder SHALL produce no geometry for that corridor and raise no error.
6. THE street ribbon builder SHALL produce the same geometry for the same Maze on every run.
7. THE Renderer_3D SHALL keep the street ribbons clearly distinguishable from the building blocks by a luminance contrast ratio of at least 3:1 between the asphalt colour and the building wall colour.

### Requirement 6: Buildings

**User Story:** As a player, I want the blocks between streets to rise as lit buildings, so that the maze feels like a real city at night.

#### Acceptance Criteria

1. THE building builder SHALL rasterise the Maze bounding box into the Footprint_Grid using cells of 4 m, with a tolerance of 0.5 m.
2. THE building builder SHALL mark as Street_Cell every Footprint_Grid cell whose centre lies within half of Street_Width plus Sidewalk_Width of any Corridor_Polyline.
3. THE building builder SHALL group the remaining cells into Building_Footprints by edge connectivity.
4. THE building builder SHALL place every Building_Footprint cell inside the Maze bounding box.
5. THE building builder SHALL place no Building_Footprint cell on a Street_Cell.
6. THE building builder SHALL assign each Building_Footprint a height between 8 m and 30 m inclusive, derived deterministically from its Building_Seed.
7. THE building builder SHALL choose the set of lit windows deterministically from the Building_Seed, with a lit share of windows between 15% and 45%.
8. WHEN the building builder runs twice with the same Maze and seed, THE building builder SHALL produce identical footprints, heights and lit-window sets.
9. THE Renderer_3D SHALL draw lit windows as an emissive texture or shader pattern in a warm yellow colour.
10. THE Renderer_3D SHALL draw all buildings with merged geometry, so that the building mass uses a number of draw calls independent of the number of buildings.
11. THE building builder SHALL use only the Maze data and the seed as input and SHALL make no network request.
12. WHEN the Maze has no corridors, THE building builder SHALL produce no buildings and raise no error.

### Requirement 7: Night atmosphere

**User Story:** As a player, I want a spooky but friendly night sky, fog and lamp glow, so that the game feels like Halloween in a real city.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw a deep indigo sky background.
2. THE Renderer_3D SHALL draw a moon and a faint star dome.
3. THE Renderer_3D SHALL light the scene with one directional moonlight and a low ambient or hemisphere light.
4. THE Renderer_3D SHALL apply purple scene fog that leaves the whole Maze and all actors readable.
5. THE Renderer_3D SHALL draw a screen-space vignette that darkens only the outer edge of the view.
6. THE Renderer_3D SHALL place one Gaslamp_Post at each junction of the Maze.
7. THE Renderer_3D SHALL draw each Gaslamp_Post with an amber emissive glow sprite and no per-lamp real light.
8. THE Renderer_3D SHALL keep the number of real lights in the scene at 4 or fewer.
9. WHERE Reduce_Motion is off, THE Renderer_3D SHALL flicker the Gaslamp_Post glow with a deterministic function of the Game_State tick and the lamp index.
10. WHERE Reduce_Motion is off, THE Renderer_3D SHALL draw at most 6 Bats drifting high above the Maze, with positions that are a deterministic function of the seed and the Game_State tick.
11. WHERE Reduce_Motion is on, THE Renderer_3D SHALL draw each Gaslamp_Post glow at a constant intensity and draw no Bats.
12. THE Renderer_3D SHALL keep every Bat above the building tops and outside the screen-space area of Woody and Wolfy, so that no Bat covers a character.
13. THE Renderer_3D SHALL draw each Bat no larger than 3 m in wingspan.
14. THE Renderer_3D SHALL keep the text colours of the HUD_Layer at a contrast ratio of at least 4.5:1 against the atmosphere behind them.

### Requirement 8: Pickups

**User Story:** As a player, I want treats and power-ups to be easy to spot and to vanish the moment I eat them, so that I get clear feedback.

#### Acceptance Criteria

1. THE Renderer_3D SHALL draw each uneaten treat as a small bone-white bone mesh at the treat position.
2. THE Renderer_3D SHALL draw each untaken power-up as a glowing low-poly pumpkin at the power-up position.
3. THE Renderer_3D SHALL draw all treats with one instanced mesh and all power-ups with one instanced mesh.
4. WHEN the Game_State marks a treat as eaten, THE Renderer_3D SHALL stop drawing that treat on the next frame.
5. WHEN the Game_State marks a power-up as taken, THE Renderer_3D SHALL stop drawing that power-up on the next frame.
6. WHEN a new round starts, THE Renderer_3D SHALL draw every treat and power-up that the new Game_State marks as present.
7. WHERE Reduce_Motion is off, THE Renderer_3D SHALL pulse each power-up in size or glow.

### Requirement 9: Characters

**User Story:** As a player, I want Woody and Wolfy to be clearly readable at normal size, so that I always know where they are and what state they are in.

#### Acceptance Criteria

1. THE Renderer_3D SHALL build Woody from primitives in code, with a body, a head, floppy ears and a tail.
2. THE Renderer_3D SHALL build Wolfy from primitives in code, with a dark hunched body, pointed ears and glowing lime-green eyes.
3. THE Renderer_3D SHALL load no external model, texture or image file for characters.
4. WHEN a character moves, THE Renderer_3D SHALL turn that character to face the direction of movement.
5. WHEN the character heading is the zero vector, THE Renderer_3D SHALL keep the last non-zero facing of that character.
6. WHILE the Game_State has Wolfy in the Frightened_State, THE Renderer_3D SHALL draw Wolfy pale and translucent with a wobble that changes the silhouette.
7. WHILE the Game_State has Wolfy waiting in the den, THE Renderer_3D SHALL draw Wolfy in a state that differs in shape from the active and Frightened_State forms.
8. WHERE Reduce_Motion is on, THE Renderer_3D SHALL keep the Frightened_State shape cue as a static silhouette difference with no wobble animation.
9. WHEN the frightened timer is within its final 2 seconds, THE Renderer_3D SHALL flash or change the Wolfy Frightened_State appearance, and WHERE Reduce_Motion is on THE Renderer_3D SHALL use a non-flashing change instead.
10. WHILE the canvas size is 1920x1080, 1080x1729 or 1280x720 CSS pixels at the default camera, THE Renderer_3D SHALL draw each of Woody and Wolfy at least 16 CSS pixels tall on screen.
11. THE Renderer_3D SHALL use no character design, silhouette or name that imitates a classic studio film design or the ghost names listed in the IP rules.

### Requirement 10: Intro shot

**User Story:** As a player, I want a short cinematic start to each round, so that the city appears with a flourish.

#### Acceptance Criteria

1. WHEN the Screen becomes the countdown at round start and Reduce_Motion is off, THE Renderer_3D SHALL ease the camera from a top-down view to the 50° tilt over 1.5 s, with a tolerance of 0.3 s.
2. WHEN the Screen becomes the countdown at round start and Reduce_Motion is off, THE Renderer_3D SHALL raise every building from zero height to its full height over the same period as the camera ease.
3. WHEN the Intro_Shot finishes, THE Renderer_3D SHALL show the camera at the 50° tilt with every building at full height.
4. WHERE Reduce_Motion is on, THE Renderer_3D SHALL show the camera at the 50° tilt with every building at full height from the first frame of the round.
5. WHILE the Intro_Shot runs, THE Renderer_3D SHALL keep the whole Maze visible at the end of each frame once the camera tilt is within 10° of the final tilt.
6. THE Renderer_3D SHALL compute the Intro_Shot progress from the Game_State tick, so that the same tick always gives the same camera and building heights.
7. THE Renderer_3D SHALL make no change to Game_State, countdown length or input handling during the Intro_Shot.

### Requirement 11: HUD, panels and attribution over the 3D canvas

**User Story:** As a player, I want the HUD, menus and the map credit to stay readable and keyboard-operable over the 3D view, so that nothing about play changes.

#### Acceptance Criteria

1. WHILE Renderer_3D is active, THE Game SHALL show the HUD_Layer with the same information that game-loop Requirement 14 defines for Renderer_2D (score, high score, lives, power-up timer, countdown, pause and game over text).
2. WHILE Renderer_3D is active, THE Game SHALL draw the HUD_Layer on the Overlay_Canvas stacked directly over the WebGL canvas, using the existing HUD and overlay drawing code of Renderer_2D.
3. THE Game SHALL implement the HUD and overlay drawing logic once and share it between Renderer_2D and the Overlay_Canvas, with no duplicated HUD logic.
4. THE Game SHALL keep the start panel and game over panel as HTML elements.
5. WHILE Renderer_3D is active, THE Game SHALL show the Attribution_Label on every Screen.
6. THE Game SHALL style the start panel and game over panel with the Halloween palette: an orange-glow title, pumpkin-orange buttons and bone-white text.
7. THE Game SHALL keep every text and control in the start panel, game over panel and HUD_Layer at a contrast ratio of at least 4.5:1 against its background.
8. THE Game SHALL keep every panel control reachable and operable by keyboard alone, with a visible focus indicator.
9. THE Game SHALL render all text with system fonts, using a bold display font stack declared in CSS for titles and large numbers, and SHALL bundle no font file.
10. THE Game SHALL make no web-font network request.
11. WHEN the active renderer switches from Renderer_3D to Renderer_2D, THE Game SHALL remove the Overlay_Canvas and keep the HUD_Layer content correct for Renderer_2D without duplicate HUD text.

### Requirement 12: Reduce motion setting

**User Story:** As a player sensitive to motion, I want one setting that calms the animation, so that I can play comfortably.

#### Acceptance Criteria

1. THE Game SHALL provide the Reduce_Motion_Checkbox on the start panel, operable by keyboard.
2. WHEN the Game loads and localStorage holds no saved Reduce_Motion value, THE Game SHALL set Reduce_Motion to the result of the `prefers-reduced-motion: reduce` media query.
3. WHEN the Game loads and localStorage holds a saved Reduce_Motion value, THE Game SHALL set Reduce_Motion to the saved value.
4. WHEN the player changes the Reduce_Motion_Checkbox, THE Game SHALL save the new value to localStorage.
5. WHEN the player changes the Reduce_Motion_Checkbox, THE Game SHALL apply the new value to the next frame.
6. IF localStorage is unavailable or throws, THEN THE Game SHALL keep Reduce_Motion in memory for the session and raise no error to the player.
7. WHILE Reduce_Motion is on, THE Renderer_3D SHALL turn off the intro rise, the lamp flicker and the idle camera drift.
8. THE Game SHALL expose Reduce_Motion through one shared setting that later effects (shake, flashing, particles) read.
9. WHILE Reduce_Motion is on, THE Game SHALL keep every Game_State, rule and input behaviour identical to the behaviour while Reduce_Motion is off.
10. WHILE Reduce_Motion is on, THE Renderer_2D SHALL draw its existing animations (including the power-up pulse) as static, non-animated shapes.
11. THE Game SHALL read Reduce_Motion in Renderer_2D and Renderer_3D through the same shared setting.

### Requirement 13: Performance

**User Story:** As a player on a mid-range laptop, I want smooth 60 fps motion, so that the game feels responsive.

#### Acceptance Criteria

1. THE Renderer_3D SHALL submit at most 80 draw calls in one frame for the Gaslamp Stage.
2. THE Renderer_3D SHALL submit at most 250,000 triangles in one frame for the Gaslamp Stage.
3. THE Renderer_3D SHALL expose the draw-call and triangle counts of the last frame for automated tests, without requiring a real WebGL context in the test.
4. THE Renderer_3D SHALL perform no per-frame allocation of geometry, materials, textures or vectors in the draw path once the scene is built.
5. THE Game build SHALL fail its test run IF the Gaslamp built-in Stage scene exceeds the Frame_Budget.
6. WHILE a round is playing on the Reference_Machine in Chrome, THE Renderer_3D SHALL keep the 95th-percentile frame time at or below 16.7 ms over a 60 s round, as read from the FPS_Meter.
7. IF the Game has no FPS_Meter when the feature is built, THEN THE Game SHALL provide a minimal FPS_Meter that is enabled only by `?fps=1` and reports the 95th-percentile frame time.
8. WHILE `?fps=1` is absent, THE Game SHALL run no FPS_Meter code path and show no meter.
9. THE design document SHALL record the manual frame-time measurement procedure and the measured result.

### Requirement 14: Gameplay unchanged and determinism

**User Story:** As the product owner, I want the 3D view to change only how the game looks, so that all existing rules, balance and tests stay valid.

#### Acceptance Criteria

1. THE Renderer_3D SHALL read the Game_State and SHALL NOT write to it.
2. THE Game SHALL produce the same Game_State sequence for the same seed and inputs whether Renderer_3D, Renderer_2D or either renderer after a context loss is active.
3. THE Renderer_3D SHALL derive all building heights, window choices, lamp flicker and star placement from the Maze, the seed and the Game_State tick, and SHALL NOT call `Math.random`.
4. THE Game SHALL keep every existing test in the repository green, with no change to a Simulation file.
5. THE Game SHALL keep the browser-graph test green, so that no Node-only module enters the browser bundle.
6. WHEN the same Maze, seed and Game_State are given twice, THE Renderer_3D scene builders SHALL produce identical scene data.

### Requirement 15: Verification and build quality

**User Story:** As the product owner, I want the feature checked by tests and a real browser run, so that "done" is verified.

#### Acceptance Criteria

1. THE Game SHALL provide pure scene builders (street ribbons, building footprints, heights and lit windows, world mapping, camera fit, Intro_Shot progress) that run under Vitest without WebGL.
2. THE Game SHALL have property-based tests for: street ribbon geometry following Corridor_Polylines, Building_Footprints never overlapping Street_Cells and lying inside the bounding box, deterministic heights and lit windows for the same seed, and the Local_Plane to Scene_Space round trip.
3. THE Game SHALL have a unit test for the Renderer_Selector that covers WebGL available, WebGL unavailable and the Forced_2D_Switch, using happy-dom with a stubbed `getContext`.
4. THE Game SHALL have a unit test for the context-loss switch of Requirement 3.
5. THE Game SHALL have unit tests for Reduce_Motion default, persistence, and its effect on the intro and flicker.
6. THE Game SHALL have a test or script that fails IF the summed gzip size of all built JavaScript exceeds the Bundle_Budget, and a test that fails IF Three.js is imported outside `game/render3d/` or reachable from the entry chunk.
7. WHEN `npm test`, `npm run typecheck` and `npm run build` run, THE Game SHALL pass all three with no build warnings.
8. THE Game SHALL pass `npm ci` followed by `npm test` inside the Docker reference environment after the Three.js dependency is added, with a lock file that includes every OS-specific optional package.
9. WHEN Claude plays two rounds in Chrome, THE Game SHALL show the 3D Gaslamp at night with buildings and lamps, readable Woody and Wolfy, the whole maze visible, the intro rise at round start, smooth motion and no console errors.
10. WHEN Claude loads the Game with `?renderer=2d`, THE Game SHALL play a full round with Renderer_2D and no console errors.

## Decisions (approved by Forest)

1. **Frame_Budget:** at most 80 draw calls and 250,000 triangles per frame for Gaslamp; the design may set lower (Glossary, Requirement 13.1, 13.2).
2. **Frame-time target:** 95th-percentile frame time at or below 16.7 ms over a 60 s round; the Reference_Machine is Forest's laptop; Claude measures in Chrome with `?fps=1`; a minimal dev-only meter is added if none exists (Requirement 13.6 to 13.8).
3. **Sidewalk and windows:** Sidewalk_Width 2 m; lit-window share 15% to 45% (Requirements 5.2, 6.2, 6.7).
4. **HUD in 3D mode:** a transparent 2D Overlay_Canvas over the WebGL canvas, reusing the existing HUD and overlay drawing code; panels stay HTML; no duplicated HUD logic (Requirement 11.1 to 11.4, 11.11).
5. **Atmosphere:** Bats only, at most 6, small, drifting high, never over the characters (Requirement 7.10 to 7.13).
6. **Context loss:** no switch back to 3D mid-round; the next round applies the selection rules again (Requirement 3.7, 3.8).
7. **Reduce_Motion in 2D:** Renderer_2D also respects it for its existing animations, such as the power-up pulse (Requirement 12.10, 12.11).
8. **Fonts:** system fonts only, a bold display stack in CSS, no bundled font (Requirement 11.9, 11.10).
9. **Character size check:** Requirement 9.10 holds at 1920x1080, 1080x1729 (Forest's portrait window) and 1280x720.
