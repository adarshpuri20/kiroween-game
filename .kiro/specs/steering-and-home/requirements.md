# Requirements Document: steering-and-home

## Introduction

Two changes Forest asked for after play-testing on 2026-12-02, both wanted in the demo video:

1. **Woody's-view steering.** Woody is the centre: the way he faces is forward. Up keeps him going forward, Down turns him round, Left and Right are his own left and right, not the screen's. Today the arrows are screen directions (the screen compass, `game/sim/compass.ts`). Both modes stay available; Woody's view is the default.
2. **Back to the start screen without refreshing.** Today the only way back to the neighbourhood picker during a round is to refresh the page. Pausing must offer a clean way out.

Sources: Forest's messages of 2026-12-02 16:06 ("woody movement should be directional in the sense that woody is center and whatever way woody face becomes forward, and left and right to woody not fixed"; "when someone want to reset the game back to home page they have to refresh which is not smooth and clean"), the `game-loop` spec (Screen_Compass, Requirements 4 and 7), and the current code.

Constraints: the Simulation stays pure and deterministic (no clock, storage, DOM or randomness in `game/sim`); the Vite dev server on port 5173 is left running and untouched; `docs/kiro-usage-log.md` is not edited (Claude keeps it); every file in `/game` stays at or under 330 lines (`tests/source-scan.test.ts`); PowerShell commands never use `&&`.

## Glossary

- **Steering_Mode**: `"woody"` (Woody's view) or `"screen"` (screen compass, the behaviour before this spec). Chosen on the start panel, saved in browser storage, fixed for a round when the round starts.
- **Woody_Frame**: directions measured relative to Woody: his current Heading is forward (Up), its opposite is Down, a quarter turn to his left is Left, a quarter turn to his right is Right. "Left" means counter-clockwise in the Local_Plane (x east, y north).
- **Reference_Heading**: the Heading used to build the Woody_Frame: Woody's current Heading; while he is stopped at a Junction, the Heading he arrived with.
- **Main_Menu**: the start screen with the neighbourhood picker and Play.
- **Pause_Panel**: the HTML panel shown while the Screen is `paused`.

## Requirements

### Requirement 1: Steering setting

**User Story:** As a player, I want to choose whether the arrows steer from Woody's view or from the screen, so that the controls match how I think.

#### Acceptance Criteria

1. THE start panel SHALL show a checkbox labelled "Steer from Woody's view (Up = forward)", checked by default.
2. WHEN the player changes the checkbox, THE Game SHALL save the choice under the storage key `woody.steering` (`"woody"` or `"screen"`) and use it from the next round on.
3. IF storage cannot be read or written, THEN THE Game SHALL use `"woody"` and keep the choice for the session without an error.
4. WHEN a round starts, THE Game SHALL put the Steering_Mode into the round's Game_Config (`steering`), so a round never changes mode while it runs.
5. `DEFAULT_CONFIG.steering` SHALL be `"screen"` so existing Simulation tests keep their meaning; the Game passes the player's choice.

### Requirement 2: Woody's-view steering in the Simulation

**User Story:** As a player, I want Up to mean "keep going" and Left/Right to mean Woody's own left and right, so that steering never depends on where the camera is.

#### Acceptance Criteria

1. WHILE Steering_Mode is `"woody"` AND Woody is between two Junctions, WHEN the player presses Down, THE Simulation SHALL reverse Woody at once, at the same Corridor and distance.
2. WHILE Steering_Mode is `"woody"` AND Woody is between two Junctions, WHEN the player presses Up, Left or Right, THE Simulation SHALL keep the press in the Input_Buffer and SHALL NOT reverse Woody.
3. WHILE Steering_Mode is `"woody"`, WHEN Woody reaches a Junction with a buffered press and has a Reference_Heading, THE Simulation SHALL turn every Corridor_End_Heading at that Junction into the Woody_Frame and SHALL choose the Corridor with the same assignment the Screen_Compass uses (`assignArrows` in `game/sim/compass.ts`) with no screen tilt (north scale 1): back is Down, the other arrows are matched one-to-one.
4. WHILE Steering_Mode is `"woody"`, WHEN Woody has no Reference_Heading (the round start, Heading zero), THE Simulation SHALL interpret the press with the Screen_Compass, so the first press works as it does today.
5. WHILE Steering_Mode is `"woody"`, WHEN Woody wraps through a Portal, THE Simulation SHALL keep a buffered press (the drop rule of `game-loop` criterion 2.18 applies to `"screen"` only, because in Woody's view a back press never stays buffered).
6. WHILE Steering_Mode is `"screen"`, THE Simulation SHALL behave exactly as before this spec.
7. THE Simulation SHALL stay deterministic: the same Maze, Game_Config and input sequence give the same states.

### Requirement 3: Pause panel with Main menu

**User Story:** As a player, I want to leave a round and go back to the neighbourhood picker without refreshing, so that changing city is smooth.

#### Acceptance Criteria

1. WHILE the Screen is `paused`, THE Game SHALL show the Pause_Panel with the title "Paused", the line "Press P or Esc to resume.", a "Resume" button and a "Main menu" button, with focus on "Resume".
2. WHEN the player activates "Resume", THE Game SHALL resume the round exactly as pressing P does.
3. WHEN the player activates "Main menu", THE Game SHALL end the round (stop the loop, dispose the agent coordinator and the renderer, clear bubbles and pops) and show the Main_Menu with the round's neighbourhood selected, with no page reload; the start preview and key art come back as on first load.
4. WHILE the Screen is `paused`, THE canvas SHALL dim only; the pause text moves to the Pause_Panel so the two never overlap.
5. P and Esc SHALL keep pausing and resuming as before, including while the Pause_Panel has focus.
6. After Main menu, WHEN the player presses Play, THE Game SHALL start a fresh round with the selected neighbourhood, including a custom neighbourhood fetched earlier.
