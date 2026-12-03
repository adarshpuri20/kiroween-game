# Requirements: play-feel (name, sound, movement, turn hints)

## Introduction

Play-test feedback from Forest on 2026-12-02. Everything here ships tonight, in this order: the name, then sound, then movement, then turn hints.

0. **Name (21:14):** the team chose the final name **Woody's Haunted Run** (decided by Yanmiao Du). The game page, README and docs still carried the earlier working titles at that time; the `play-feel-review` spec finishes renaming them in every living document.

1. **Sound (20:16):** sound sometimes never starts. `AudioEngine.unlock()` runs on the first `pointerdown`/`keydown`, even one without user activation (for example a synthetic key event). The AudioContext then stays `suspended`, and because the gesture listeners have already been removed, sound never starts.
2. **Left and Right flip (21:02):** "For Woody going top to bottom, Right makes Woody go left and Left makes him go right. Remember the user's point of view does not change." Woody's-view steering (spec `steering-and-home`) turns Left and Right into Woody's own sides, so they flip on screen when he runs downward.
3. **Up and Down on angled maps (21:05):** "When Steer is unchecked, the issue of direction comes with Up and Down instead of Left and Right. The maps are not aligned on the x and y axes; the streets have some angle between them." On a street grid that is rotated relative to the screen (Midtown Manhattan's grid is about 29° off north), streets run diagonally across the screen. Which arrow takes a street is then a coin-toss for the player, and mid-street the reverse key is not obvious.
4. **Visual (21:02):** "The arrow-key movement needs to be user friendly, with a visual."

**The fix:**
- Arrows always mean screen directions; the player's point of view never rotates.
- The camera turns each map so its main street grid lines up with the screen.
- Key-cap Turn_Hints show which key takes which street at the junction ahead.
- Woody's view stays as an opt-in.

## Glossary

- **Screen_Compass:** the existing arrow-to-street assignment (`assignArrows` in `game/sim/compass.ts`), used when `config.steering === "screen"`.
- **Grid_Yaw:** the camera's yaw for a stage, in degrees in (−45, 45]. It is chosen so the stage's dominant street directions run along the screen's horizontal and vertical axes.
- **Next_Junction:** the junction at the end of the corridor Woody is on, in his direction of travel.
- **Turn_Hint:** a key-cap marker (↑ ↓ ← →) drawn a few metres down a street leaving the Next_Junction. It shows the arrow key that takes that street.
- **Hint_Distance:** 150 m of path distance before the Next_Junction (`turnHintDistance` in `GameConfig`), 3 s at Woody's 50 m/s. Was 30 m (0.6 s) until spec `kiro-review-fixes` (Kiro's review P-1).

## Requirement 0: One name everywhere

1. THE game page SHALL show **Woody's Haunted Run**: the `<title>` in `game/index.html`, the `#panel-title` heading and `START_TITLE` in `game/ui/shell-model.ts`.
2. THE README heading SHALL read `# Woody's Haunted Run (Kiroween 2026)`. Every sentence in `README.md`, `docs/KIRO.md`, `docs/demo-script.md`, `deploy/mcp-space/README.md` and `.kiro/steering/product.md` that names the game SHALL use "Woody's Haunted Run".
3. THE technical identifiers SHALL follow: `package.json` `name` → `woodys-haunted-run`, `.devcontainer/devcontainer.json` `name` → `woodys-haunted-run`, and the Docker tag in the README → `woodys-haunted-run`. After changing `package.json`, run `npm install --package-lock-only` so the lock file's name matches. No dependency may change.
4. Historical records SHALL NOT be rewritten: the dated check logs (`docs/dev-env-checks.md`, `check-log.md` files), `docs/planning/` and the requirements of finished specs keep their old wording. Tests that assert the title SHALL be updated to the new name.
5. A test SHALL assert that `game/index.html`, `START_TITLE` and the README heading all contain "Woody's Haunted Run", and that none of them contains "Maze Chase".

## Requirement 1: Sound always starts on a real gesture

1. WHEN a gesture event fires and the AudioContext is missing or not `running`, THE AudioEngine SHALL create the context (if missing) and call `resume()`.
2. THE AudioEngine SHALL keep listening for gestures for the whole session, and SHALL resume the context on any gesture while it is not `running`, so a context the browser suspends later (a hidden tab, an iOS interruption) also comes back. (Changed 2026-12-03 after the Claude Code pass; the first version stopped listening once the context ran.) While the context is suspended, `play` SHALL start no sound, so nothing plays late in a burst on resume.
3. A context left `suspended` by an early, untrusted event SHALL resume on the next real click or key press, with no reload.
4. THE AudioEngine SHALL never throw, and SHALL stay silent when the browser has no AudioContext (existing behaviour).

## Requirement 2: Arrows mean screen directions by default

1. THE Steering setting SHALL default to `"screen"`. It SHALL read a new storage key `woody.steering.v2` and ignore the old `woody.steering`, so every player, including those who saved "woody", starts on screen steering once.
2. THE start-panel checkbox "Steer from Woody's view (Up = forward)" SHALL start unticked and SHALL remain an opt-in.
3. WHILE steering is `"screen"`, an arrow SHALL never change meaning because of Woody's heading. Right SHALL take the street that goes toward the screen's right, whether Woody is running up or down the screen.

## Requirement 3: The camera lines each map's grid up with the screen

1. FOR each stage, including custom maps, THE game SHALL compute a Grid_Yaw from the maze's corridor geometry. The computation SHALL be pure, deterministic and the same in the browser and in tests.
2. THE Grid_Yaw SHALL be the length-weighted dominant street direction modulo 90°, rotated so those streets point along the screen axes. WHEN the streets have no clear dominant direction (strength below 0.35), THE Grid_Yaw SHALL be 0.
3. THE 3D camera (including its idle drift) and the 2D fallback renderer SHALL use the stage's Grid_Yaw.
4. THE Screen_Compass, both at junctions and in the mid-street reverse rule, SHALL use the same Grid_Yaw. For every street at every junction, the arrow the compass assigns SHALL be the arrow that the street visibly points toward on screen, measured with `projectToCanvas` on the real camera pose.
5. ON Midtown Manhattan, Eixample and Gaslamp, at least 85% of corridor length (weighted) SHALL lie within 15° of a screen axis after alignment.
6. THE castle, moon, HUD and face cards SHALL stay in place and readable on all seven stages. The existing frame and readability checks SHALL pass with the new yaw.
7. THE Simulation's graph, the maze and the MCP snapshot SHALL NOT change. Only the camera and the arrow-to-street mapping change.

## Requirement 4: Turn_Hints at the junction ahead

1. WHILE Woody is on a corridor within the Hint_Distance of the Next_Junction, THE renderer SHALL show one Turn_Hint on each street leaving the Next_Junction that some arrow takes, except the street he'd take with no key pressed and the street back the way he came.
2. EACH Turn_Hint SHALL show the arrow(s) that the Simulation would use for that street. It SHALL be computed by calling the Simulation's own choice function, never a separate approximation.
3. WHEN an arrow is buffered and it takes a hinted street, THAT hint SHALL be highlighted (larger, full opacity) and the others dimmed.
4. Turn_Hints SHALL fade out within 0.2 s once Woody passes the junction or is beyond the Hint_Distance. With Reduce motion on, they SHALL appear and vanish with no animation.
5. Each key-cap SHALL be at least 18 CSS px on screen at 1920×1080 and in the compact layout (≤ 720 px wide), with ≥ 4.5:1 contrast against the street beneath it.
6. A start-panel checkbox "Show turn hints" (key `woody.turnHints`, default on) SHALL turn them on and off.
7. THE 2D fallback renderer SHALL draw the same hints.
8. Turn_Hints SHALL be render-only: no change to Simulation state, determinism or the MCP snapshot.

## Requirement 5: Docs

1. THE README controls section and `docs/KIRO.md` SHALL describe screen steering, the grid-aligned camera, the Turn_Hints and the Woody's-view opt-in.
2. `docs/KIRO.md` SHALL link this spec folder (the links test enforces it).
