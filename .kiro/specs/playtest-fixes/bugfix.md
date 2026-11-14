# Bugfix Requirements Document

## Introduction

The first real browser playtest (Chrome, 1080 × 1729 window, DPR 1) found defects in the HTML shell, the screen panels and the renderer. The start panel stays over the maze during the countdown and play, so the player cannot see Woody at round start or the 3-2-1 countdown. The game-over panel shows no visible result. The canvas is a fixed 960 × 640 buffer pinned to the top of the window. Woody and Wolfy are about 8 px on screen and hard to tell apart. Gameplay rules and balance are out of scope.

Source: `docs/spec-inputs/playtest-fixes_input_2026.11.14.0135.md`. Related game-loop requirements: 1, 7.2, 13.1, 13.6, 13.7, 14.2, 14.3, 14.4, 14.10, 14.19.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the player presses Play and the screen is countdown, playing or paused THEN the system keeps the panel (title and neighbourhood picker) displayed over the centre of the maze, because `.field { display: flex }` overrides the `hidden` attribute on `#stage-picker-group` and the `.panel:not(:has(:not([hidden])))` rule never matches while the `<h1>` is never hidden.

1.2 WHEN the screen is game over THEN the system shows no visible "Game over" heading, final score, stage high score or "New high score!" message (the text exists only in the screen-reader live region), and the neighbourhood picker is displayed in the panel.

1.3 WHEN the screen is stage cleared THEN the system shows the same panel defects as 1.1 and 1.2: no visible "stage cleared" message, score or stage name is guaranteed, and the neighbourhood picker is displayed.

1.4 WHEN the countdown runs THEN the system does not show the 3-2-1 numbers clearly, because the panel covers the centre of the play area.

1.5 WHEN the browser window is larger or smaller than 960 × 640 THEN the system draws the canvas at a fixed 960 × 640 buffer pinned to the top of the window, leaves unused space below, does not refit on window resize and does not scale the buffer by `devicePixelRatio`.

1.6 WHEN Woody and Wolfy are drawn on the Gaslamp maze THEN the system draws them about 8 px on screen, below the 16 px minimum and hard to tell apart.

1.7 WHEN the canvas size changes THEN the system gives no guarantee that "© OpenStreetMap contributors" stays readable in the bottom-right corner of the play area without overlapping the maze. WHEN a round runs THEN the system hides the HTML attribution and draws the same text on the canvas, so the attribution is shown by two different mechanisms (Forest's decision 2026-11-14: show it once, as HTML).

### Expected Behavior (Correct)

2.1 WHEN the screen is countdown, playing or paused THEN the system SHALL display no part of the panel, including the title and the neighbourhood picker, and SHALL show the panel only on the start, stage cleared and game over screens. A global `[hidden] { display: none !important; }` rule SHALL win over any `display` rule.

2.2 WHEN the screen is game over THEN the system SHALL display a visible "Game over" heading, the final score and the stage high score, SHALL display "New high score!" when a new high score was set, and SHALL display only the Play again and Change neighbourhood buttons, without the neighbourhood picker.

2.3 WHEN the screen is stage cleared THEN the system SHALL display a visible stage cleared message, the score and the stage name, and SHALL NOT display the neighbourhood picker.

2.4 WHEN the countdown runs THEN the system SHALL display the numbers 3, 2 and 1 large and centred in the play area, with nothing covering them, and Woody's start position SHALL be visible.

2.5 WHEN the window is opened or resized THEN the system SHALL size the canvas to the available window while keeping the maze aspect ratio, SHALL centre the play area, SHALL refit on every resize, and SHALL scale the canvas buffer by `devicePixelRatio`.

2.6 WHEN Woody and Wolfy are drawn THEN the system SHALL draw each at least 16 px on screen and at least about 2× the drawn street width, for the Gaslamp maze at 1080 × 1729 and at 1280 × 720, and SHALL keep them clearly different in shape and colour.

2.7 WHEN the play area is shown at any canvas size THEN the system SHALL display "© OpenStreetMap contributors" in the bottom-right corner of the play area, readable and not overlapping the maze. The attribution SHALL be shown once, by the HTML `#attribution` element, which SHALL stay visible on every screen including while a round runs (the app SHALL NOT set it hidden). The canvas renderer SHALL NOT draw the attribution text on any screen.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN the screen is start THEN the system SHALL CONTINUE TO show the title, neighbourhood picker, high score line and Play button, and Play SHALL CONTINUE TO start the round.

3.2 WHEN the player plays a round THEN the system SHALL CONTINUE TO apply all gameplay rules unchanged: Woody steering, Wolfy chase and catch, treats, score, lives 3 → 0, and game-over and stage-cleared transitions.

3.3 WHEN a high score is set or the page is reloaded THEN the system SHALL CONTINUE TO save the stage high score in localStorage keyed by neighbourhood ID, show it live in the HUD and show it after reload.

3.4 WHEN Play again is pressed THEN the system SHALL CONTINUE TO reset score and lives and start a new round on the same stage.

3.5 WHEN the game runs THEN the system SHALL CONTINUE TO render the maze with glow, bones and pumpkins, the HUD (score, high score, stage name, hearts) and no console errors.

3.6 WHEN the player uses only the keyboard THEN the system SHALL CONTINUE TO allow full play and screen-reader announcements through the live region, with focus moved to the correct control on each screen.

3.7 WHEN the same maze, seed and input are used THEN the system SHALL CONTINUE TO produce the same maze and monster moves.

## Bug Condition

```pascal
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

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← render'(X)
  ASSERT NOT panelDisplayed(result) WHEN X.screen IN {countdown, playing, paused}
     AND resultTextVisible(result) AND NOT pickerDisplayed(result) WHEN X.screen IN {gameOver, stageCleared}
     AND countdownVisible(result) WHEN X.screen = countdown
     AND canvasSize(result) = fit(X.windowSize, mazeAspect) AND bufferScale(result) = X.devicePixelRatio
     AND spriteScreenSize(result, Woody) >= 16 AND spriteScreenSize(result, Wolfy) >= 16
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR
```

## Tests Required (written first, confirmed failing on current code, then the fix)

- A DOM-level test (happy-dom 21.0.4, exact-pinned) of the HTML shell: after Play, the panel and picker are not displayed; on game over the visible panel text includes "Game over", the final score and the high score; a global `[hidden]` rule wins over `display` rules.
- A renderer test that sprite size on screen is at least 16 px for the Gaslamp maze at 1080 × 1729 and at 1280 × 720.
- Tests for stage cleared panel text, canvas fit and `devicePixelRatio` scaling, and attribution placement.
- A renderer test that no attribution text is drawn on the canvas on any screen, and a DOM test that the HTML `#attribution` is not hidden during a round.

## Decisions (Forest, 2026-11-14)

These answer the earlier open questions and override the spec where they differ.

- **Maximum canvas size:** none. The canvas fills the window and keeps the maze aspect ratio.
- **Letterbox colour:** the page background colour (`--bg`).
- **Paused screen:** keeps its current text on the canvas ("Paused. Press P or Esc to resume."). No panel.
- **Stage cleared:** keeps the automatic continue. No button is added. The panel shows the message, score and stage name only.
- **Attribution:** shown once. The HTML attribution stays in the bottom-right corner on every screen, including while a round runs. The canvas no longer draws it. See 1.7 and 2.7.

## Open Questions (Forest's decision)

None remaining for this spec.

## Existing tests that assert the old attribution behaviour (update in the fix phase)

- `tests/game/render/renderer.test.ts`, "sets the DPR transform and draws the attribution".
- `tests/game/render/attribution.prop.test.ts` (Property 28).
- `tests/game/app.test.ts`, the check that `#attribution` is hidden while a round runs.
- `tests/game/render/overlays.test.ts`, "draws the attribution bottom-right…" (only if `drawAttribution` is removed).

Details are in `check-log.md`.

## Process Notes

- A clean `npm ci` in Docker must pass before commit (happy-dom 21.0.4 was added as an exact-pinned devDependency).
- Final checks: `npm test`, `npm run typecheck`, `npm run build`.
- `docs/kiro-usage-log.md` is not edited. The dev server on port 5173 is not started or stopped.
