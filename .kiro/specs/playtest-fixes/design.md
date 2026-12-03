# Playtest Fixes Bugfix Design

## Overview

The first browser playtest found five defects in the HTML shell and the renderer. The panel stays over the maze during countdown and play. The game-over and stage-cleared panels show no visible result. The canvas is a fixed 960 × 640 buffer pinned to the top of the window. Woody and Wolfy draw at about 8 px. The attribution position is not guaranteed at other canvas sizes.

The fix has four parts.

1. **Panel model.** `shellModel` gains a `panel` field (visible, title, result lines). `shell.ts` applies it to three new elements in `game/index.html`. The panel is visible only on start, stage cleared and game over.
2. **CSS.** A global `[hidden] { display: none !important; }` replaces the dead `:has()` rule. `main` and `.stage` fill the window (`100dvh`, flex centre) and the canvas loses its fixed aspect ratio.
3. **Canvas overlay.** `drawOverlay` draws only the dim layer for `gameOver` and `stageCleared`, so the text is not drawn twice under the HTML panel. `drawGameOver` and `drawStageCleared` stay, with their tests.
4. **Sprite size.** A new pure module `game/render/sizes.ts` holds `streetCoreWidth(scale)` and `actorRadius(scale)`. `renderer.ts` and `static-layer.ts` both use it, so the sprite diameter is `max(16, 2 × street core)`.

Gameplay rules, balance, art, sound and the other monsters are out of scope. Tests are written first and confirmed failing on current code before any fix.

## Glossary

- **Bug_Condition (C)**: Any shell or render input where the panel shows during countdown, playing or paused; a game-over or stage-cleared panel lacks visible result text or shows the picker; the countdown is covered; the canvas does not fit the window or ignores `devicePixelRatio`; or a sprite is under 16 px on screen.
- **Property (P)**: The panel, canvas and sprites meet requirements 2.1 to 2.7.
- **Preservation**: Start screen content, gameplay rules, high-score storage, Play again, HUD and maze drawing, keyboard play, live-region announcements and determinism stay as they are.
- **shellModel**: Pure function in `game/ui/shell-model.ts` that maps `AppState` to visible controls, focus target, live message and the new `panel`.
- **applyShell (`Shell.apply`)**: Edge function in `game/ui/shell.ts` that writes the model to the DOM.
- **drawOverlay**: Function in `game/render/overlays.ts` that draws the overlay for the current screen.
- **streetCoreWidth(scale)**: Drawn street width in CSS pixels, `max(6, 9 × scale)`.
- **actorRadius(scale)**: Sprite radius in CSS pixels, `max(8, streetCoreWidth(scale))`. Diameter is therefore `max(16, 2 × street core)`.
- **Panel**: The `#panel` element holding title, result lines, picker and buttons.

## Bug Details

### Bug Condition

Cause 1: `.field { display: flex }` has the same specificity as the UA `[hidden]` rule and wins, so `#stage-picker-group` stays displayed. Cause 2: `.panel:not(:has(:not([hidden])))` never matches because the `<h1>` is never hidden, so the panel is never removed. Cause 3: `shellModel` returns an empty `visibleControls` list for countdown, playing and paused, but nothing hides the panel container or title. Cause 4: the game-over and stage-cleared text exists only in `liveMessage` and on the canvas, which the panel covers. Cause 5: `index.html` fixes the canvas at 960 × 640 and the CSS sets `aspect-ratio: 3 / 2` and `max-width: 960px`. Cause 6: `renderer.ts` uses `max(7, 6 × scale)` for the actor radius, and the Gaslamp fit gives a scale near 1, which yields about 8 px on screen.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type ShellOrRenderInput  // (screen, windowSize, devicePixelRatio, maze)
  OUTPUT: boolean

  RETURN (X.screen IN {countdown, playing, paused} AND panelDisplayed(X))
      OR (X.screen IN {gameOver, stageCleared} AND (NOT resultTextVisible(X) OR pickerDisplayed(X)))
      OR (X.screen = countdown AND NOT countdownVisible(X))
      OR (X.canvasSize != fit(X.windowSize, mazeAspect) OR X.bufferScale != X.devicePixelRatio)
      OR (spriteScreenSize(X, Woody) < 16 OR spriteScreenSize(X, Wolfy) < 16)
END FUNCTION
```

### Examples

- Press Play on the start screen. Expected: title, picker and buttons disappear. Actual: title and picker stay centred over Woody's start junction.
- Lose the third life with a score of 940 and stored high score 940. Expected: panel shows "Game over", "Final score 940", "High score 940", Play again and Change neighbourhood, with no picker. Actual: the picker shows and the text "Game over" exists only in the live region.
- Beat the stage. Expected: panel shows "Stage cleared!", the score and the stage name, with no picker. Actual: the picker shows.
- Open a 1080 × 1729 window. Expected: canvas fills the window and the maze is centred. Actual: canvas is 960 × 640 at the top, with 60 % empty space below.
- Draw Woody at 1280 × 720. Expected: Woody's head arc radius is at least 8 px and Wolfy's polygon is at least 16 px wide. Actual: radius is about 7 to 8 px.
- Edge case: score 0 on game over with high score 0. Expected: "New high score!" is not shown, because `score > highScoreAtStart` is false.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Start screen shows the title, picker, high score line and Play button, and Play starts the round.
- Woody steering, Wolfy chase and catch, treats, score, lives and the game-over and stage-cleared transitions.
- High score is saved in localStorage per neighbourhood ID, shown live in the HUD and shown after reload.
- Play again resets score and lives on the same stage.
- Maze glow, bones, pumpkins, HUD and no console errors.
- Keyboard-only play, live-region messages and focus moves (`play` on start, `playAgain` on game over).
- Same maze, seed and input give the same maze and monster moves.

**Scope:**
All inputs where the bug condition does not hold are unaffected. This includes:
- The start screen, and the error area when a stage fails to load.
- Simulation state and all `game/sim` modules.
- The canvas HUD, countdown and paused overlay drawing. (The canvas attribution label is removed; see Decisions.)
- Treat, pumpkin, frightened Wolfy and den-wait sprite shapes (only the shared radius changes).

## Hypothesized Root Cause

Most of the causes are confirmed by reading the code and the playtest. The renderer and CSS items still need the failing tests to confirm them.

1. **CSS specificity (confirmed by computed style in the playtest)**: `.field { display: flex }` overrides `hidden`.
2. **Dead selector (confirmed)**: `:has(:not([hidden]))` is always true because of the `<h1>`, so `display: none` never applies.
3. **Model gap**: `ShellModel` has no concept of the panel container or result text, so the edge cannot hide the panel or show results.
4. **Layout**: fixed canvas attributes and `aspect-ratio` in CSS. The renderer already measures via `measure()` and uses `devicePixelRatio`, but `main.ts` measures a canvas whose CSS box is pinned to 960 × 640 at most.
5. **Sprite sizing**: `renderer.ts` uses `max(7, 6 × scale)` for the actor radius and `static-layer.ts` uses `max(6, 9 × scale)` for the street, with the two constants defined separately. Nothing ties actor size to street width.

## Correctness Properties

Property 1: Bug Condition - Panel, canvas and sprites are correct on every screen

_For any_ input where the bug condition holds (isBugCondition returns true), the fixed code SHALL do all of the following. For countdown, playing and paused, it SHALL display no part of the panel. For game over and stage cleared, it SHALL display visible result text (heading, score, and for game over the stage high score and "New high score!" when set; for stage cleared the stage name) and no neighbourhood picker. For the countdown, it SHALL leave the 3-2-1 number uncovered and centred. It SHALL size the canvas to the window at the maze aspect ratio with the buffer scaled by `devicePixelRatio`. It SHALL draw Woody and Wolfy at least 16 px on screen and at least 2 × the street core width, and show the attribution in the bottom-right corner clear of the maze. A `[hidden]` rule with `display: none !important` SHALL win over any `display` rule.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7**

Property 2: Preservation - Everything outside the bug condition is unchanged

_For any_ input where the bug condition does NOT hold (isBugCondition returns false), the fixed code SHALL produce the same result as the original code, preserving the start screen, gameplay rules, high-score storage, Play again, HUD and maze drawing, keyboard play, live-region messages and determinism.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**

## Fix Implementation

### Changes Required

Assuming the root cause analysis holds:

**File**: `game/ui/shell-model.ts`

**Function**: `shellModel`

**Specific Changes**:
1. **Add `PanelModel`**: `{ visible: boolean; title: string; resultLines: readonly string[] }`, and add `panel: PanelModel` to `ShellModel`.
2. **Start screen**: `visible: true`, title "Woody's Haunted Run", no result lines. `visibleControls` is unchanged.
3. **Game over**: `visible: true`, title "Game over", result lines `Final score N`, `High score M` (M = `max(highScore, score)`, the same rule as `shownHighScore`), and "New high score!" when `score > highScoreAtStart`. `visibleControls` stays `playAgain`, `changeNeighbourhood`. The model reads `sim.score`, `sim.highScore` and `sim.highScoreAtStart` and does not import from `game/render`; the shared text constant "New high score!" is moved to a place both can import if needed (decision for the task list).
4. **Stage cleared**: `visible: true`, title "Stage cleared!", result lines `Score N` and the selected stage label. `visibleControls` is empty, so the picker is hidden. The model does not decide what happens next, so no button is added (see Open Questions).
5. **Countdown, playing, paused**: `visible: false`, empty title and lines.

**File**: `game/index.html`

**Specific Changes**:
1. Give the `<h1>` the id `panel-title`.
2. Add `<div id="result-lines"></div>` after the title. `Shell.apply` fills it with one `<p>` per line.
3. Remove the fixed `width` and `height` attributes from the canvas only if the renderer sets the buffer on first resize (it does, in `resize`). Keep `id="game"` and the `role` and `aria-label`.
4. Keep `#attribution` inside `.stage`.

**File**: `game/ui/shell.ts`

**Function**: `createShell` and `apply`

**Specific Changes**:
1. Add `panel`, `panelTitle` and `resultLines` to `SHELL_IDS`. `createShell` returns null if any is missing.
2. In `apply`, set `panel.hidden = !model.panel.visible`, set the title text, and rebuild the result lines with `createElement("p")` only when the lines change (same caching pattern as `renderOptions`).
3. Keep the focus logic. A hidden panel never receives focus because `focusTarget` is null for those screens.

**File**: `game/styles.css`

**Specific Changes**:
1. Add `[hidden] { display: none !important; }` near the top.
2. Remove the `.panel:not(:has(:not([hidden])))` rule.
3. `html, body { height: 100%; }`. `main` becomes `display: flex; align-items: center; justify-content: center; height: 100dvh; padding: 0; box-sizing: border-box`. `.stage` becomes `position: relative; width: 100%; height: 100%`, with the canvas filling it.
4. `canvas`: remove `aspect-ratio` and `height: auto`; use `width: 100%; height: 100%; display: block`.
5. Keep `.attribution` at `right: 12px; bottom: 8px` of `.stage`. The renderer's bottom margin (32 px) keeps the maze clear of it.
6. Add `.result-lines p { margin: 0 }` and a larger style for the title so results are readable.

**File**: `game/render/sizes.ts` (new, pure)

**Specific Changes**:
1. `STREET_METRES = 9`, `streetCoreWidth(scale) = max(6, STREET_METRES × scale)`.
2. `actorRadius(scale) = max(8, streetCoreWidth(scale))`.

**File**: `game/render/static-layer.ts` and `game/render/renderer.ts`

**Specific Changes**:
1. `static-layer.ts` uses `streetCoreWidth` instead of its own `max(6, STREET_METRES × t.scale)`.
2. `renderer.ts` uses `actorRadius(fit.scale)` instead of `max(7, 6 × fit.scale)`, and `streetCoreWidth` for the pickup `core`.
3. `renderer.ts` keeps `RENDER_MARGIN`, `resize` and the `devicePixelRatio` scaling unchanged. `main.ts` keeps measuring `getBoundingClientRect()` and refitting on resize. The fit now follows the larger CSS box.
4. `renderer.ts` no longer calls `drawAttribution`. `app.ts` `refresh()` no longer hides `#attribution`. The HTML element is the only attribution (Forest's decision).

**File**: `game/render/overlays.ts`

**Function**: `drawOverlay`

**Specific Changes**:
1. For `gameOver` and `stageCleared`, call only the dim step (export a small `drawDim`), not the text. Keep `drawGameOver`, `drawStageCleared` and `shownHighScore` and their tests.
2. Countdown and paused overlays are unchanged.

## Testing Strategy

### Validation Approach

Tests are written first. Each new test must be run on the current code and confirmed failing for the reason given, then pass after the fix. Failures and passes are recorded in the task log. The renderer test uses the real Gaslamp maze, not a fixture.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples on unfixed code and confirm or refute the root causes.

**Test Plan**: Load the real `game/index.html` and `game/styles.css` in happy-dom (`// @vitest-environment happy-dom` docblock), drive `createApp` or `createShell` with model values, and read the resulting `hidden` flags and text. Run the real renderer against a recording canvas context.

**Test Cases**:
1. **Panel after Play (DOM)**: after Play, `#panel` and `#stage-picker-group` are not displayed (will fail on unfixed code).
2. **Game-over text (DOM)**: the panel text contains "Game over", the final score, the high score and, when set, "New high score!", and the picker is not displayed (will fail).
3. **`[hidden]` rule (CSS text)**: the stylesheet contains a `[hidden]` rule with `display: none !important` (will fail).
4. **Sprite size**: with the real Gaslamp maze at 1080 × 1729 and at 1280 × 720, Woody's head arc radius is at least 8 and Wolfy's polygon spans at least 16 px (will fail; about 7 to 8 px now).
5. **Canvas fit (CSS text)**: no `aspect-ratio` on `canvas`, and `main` and `.stage` use `100dvh` and fill the window (will fail).
6. **Panel model**: `shellModel` returns `panel.visible = false` for countdown, playing and paused, and the expected title and lines for game over and stage cleared (will fail; `panel` does not exist).
7. **Overlay duplication**: `drawOverlay` on `gameOver` issues no `fillText` call (will fail).
8. **Single attribution**: the renderer draws no attribution text on any screen, and the HTML `#attribution` is not hidden after Play or during frames (will fail).

**Expected Counterexamples**:
- `#stage-picker-group` computed display stays `flex` after `hidden` is set.
- Actor radius is `max(7, 6 × scale)`, under 8 px.
- Possible causes: CSS specificity, the dead `:has()` selector, the missing panel model, the unlinked size constants.

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed code gives the expected behavior.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := fixedShellAndRenderer(input)
  ASSERT expectedBehavior(result)
END FOR
```

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold, the fixed code gives the same result as the original.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT originalFunction(input) = fixedFunction(input)
END FOR
```

**Testing Approach**: Property-based testing (fast-check) for `shellModel` and `sizes`, since both are pure and the input space is large.

**Test Plan**: Run the existing suite on the unfixed code first and record that it passes. Then add the properties below, confirm they pass on unfixed code where they describe unchanged behavior, and keep them after the fix.

**Test Cases**:
1. **Start-screen preservation**: for any registry, selection and error, `visibleControls`, `focusTarget`, `options`, `highScoreLine` and `errorMessage` equal the current values.
2. **Game-over controls preservation**: `visibleControls` is `playAgain`, `changeNeighbourhood`, focus is `playAgain`, `liveMessage` is "Game over".
3. **Existing overlay tests**: `drawGameOver` and `drawStageCleared` still draw their text.
4. **Determinism**: the existing same-seed property tests still pass.

### Unit Tests

- `shellModel` panel: visibility for each screen; game-over lines with and without a new high score; the high score shown is never below the score; stage-cleared lines include the stage label.
- `sizes`: `streetCoreWidth` and `actorRadius` at scale 0, small, and large values; diameter is `max(16, 2 × core)`.
- `drawOverlay`: only the dim fill for `gameOver` and `stageCleared`; countdown and paused unchanged.
- Fake-DOM `shell.ts` test: `apply` sets `panel.hidden`, title and result lines.
- CSS text tests: `[hidden]` rule, no `:has(`, `100dvh`, no canvas `aspect-ratio`, attribution at `right` and `bottom`.

### Property-Based Tests

- For any `AppState` with a screen in countdown, playing or paused, `panel.visible` is false and `visibleControls` is empty.
- For any score, high score and `highScoreAtStart`, the game-over lines contain "Game over" (title), the final score and `max(highScore, score)`, and "New high score!" exactly when `score > highScoreAtStart`.
- For any scale from 0 to 10, `2 × actorRadius(scale) >= 16` and `2 × actorRadius(scale) >= 2 × streetCoreWidth(scale)`.
- For any canvas size from 320 × 240 to 3840 × 2160 and any `devicePixelRatio` from 1 to 3, the renderer buffer equals `round(css × dpr)` and the fit stays inside the margins.

### Integration Tests

- **DOM, real page**: load `game/index.html` with `styles.css` in happy-dom, start a round with `createApp`, and assert the panel, title and picker are not displayed during countdown and play; reach game over with a stubbed store and assert the visible text and that only the two buttons show; assert the `[hidden]` rule.
- **Renderer, real Gaslamp maze**: draw one frame at 1080 × 1729 and at 1280 × 720 with a recording context; assert Woody's arc radius is at least 8 and Wolfy's polygon width is at least 16, and that both are at least 2 × the street core width where the floor does not apply.
- **Resize**: call `onResize` after changing the measured size and assert the buffer and fit update.
- **Final checks**: `npm test`, `npm run typecheck`, `npm run build` with no warnings. Claude replays two rounds in Chrome.

## Decisions (Forest, 2026-11-14)

- **Maximum canvas size:** none. Fill the window, keep the maze aspect ratio.
- **Letterbox colour:** the page background colour.
- **Paused screen:** no panel; the canvas keeps its current "Paused. Press P or Esc to resume." text.
- **Stage cleared:** keeps the automatic continue (the sim's `stageClear` timer). No button is added. The panel shows the message, score and stage name.
- **Attribution:** shown once. The HTML `#attribution` stays in the bottom-right corner on every screen, including while a round runs. The canvas stops drawing it. Consequences for the fix:
  - `renderer.ts`: remove the `drawAttribution(ctx, size)` call from `draw`. `drawAttribution` and `ATTRIBUTION_TEXT` may stay exported in `overlays.ts` (the text constant is still the single source for the string) or `drawAttribution` may be deleted with its tests.
  - `app.ts`: remove the line in `refresh()` that sets `attribution.hidden` and its comment. The element is never hidden by the app.
  - `RENDER_MARGIN.bottom` (32 px) stays, so the maze keeps clear of the HTML label.
  - The "Scope" note above that the canvas attribution label is unchanged no longer applies; the label is removed from the canvas.
  - Existing tests to update in the fix phase: `renderer.test.ts` "sets the DPR transform and draws the attribution", `attribution.prop.test.ts` (Property 28), `app.test.ts` hidden check while running, and `overlays.test.ts` "draws the attribution bottom-right…" if `drawAttribution` is removed. Listed in `check-log.md`.
  - New tests (task 1): `tests/game/render/attribution.single.test.ts` and the last case of `tests/game/ui/shell.dom.test.ts`.

## Open Questions (Forest's decision)

None remaining for this spec.
