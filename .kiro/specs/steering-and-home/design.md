# Design Document: steering-and-home

## Overview

Two small, separate changes:

- **Woody's-view steering**: a new Steering_Mode in Game_Config. It lives in the pure Simulation (`game/sim`), behind one new pure module, `game/sim/woody-frame.ts`. The screen compass (`game/sim/compass.ts`) is reused unchanged: in Woody's view, the Junction's Corridor headings are rotated into the Woody_Frame first, then assigned to arrows with north scale 1.
- **Pause panel with Main menu**: the HTML shell shows a panel while paused, with Resume and Main menu. Main menu reuses the existing `changeNeighbourhood()` path in `game/app.ts`, which already ends a round cleanly and returns to the start screen.

## Woody's-view steering

### Config and setting

- `game/config.ts`: add `steering: "screen" | "woody"` to `GameConfig`, with `DEFAULT_CONFIG.steering = "screen"`, so existing tests keep their meaning (Requirement 1.5).
- New `game/settings/steering.ts`, modelled on `game/settings/reduce-motion.ts`:
  - storage key `woody.steering` with values `"woody"` and `"screen"`;
  - default `"woody"` when nothing is saved or storage throws;
  - `get()`, `set()`, `subscribe()`; never throws.
- `game/index.html`: under the Reduce motion field, add `<div class="field"><label for="steering-woody"><input type="checkbox" id="steering-woody" checked /> Steer from Woody's view (Up = forward)</label></div>`.
- `game/main.ts`:
  - create the setting and bind the checkbox. A small `bindSteering(doc, steering)` helper goes in `game/settings/steering.ts`, not in app.ts.
  - pass `steering: steering.get` to `createApp`.
- `game/app.ts` passes `deps.steering?.() ?? "woody"` to `prepareRound`. `game/round-prep.ts` takes a `steering` argument and uses `config: { ...DEFAULT_CONFIG, steering }` for both the SimContext and the RendererOptions (Requirement 1.4).
- **app.ts is at 329 of 330 lines.** Keep the change to one or two lines and move code out if needed; do not raise the limit.

### Woody_Frame (pure)

`game/sim/woody-frame.ts`:

```ts
/** Rotates a Local_Plane vector so `reference` points up (0, 1). Null when `reference` is zero. */
export function intoWoodyFrame(v: Vec, reference: Vec): Vec | null
// reference angle a = atan2(ref.y, ref.x); rotation by (pi/2 - a):
// x' = v.x * cos(t) - v.y * sin(t); y' = v.x * sin(t) + v.y * cos(t), with t = pi/2 - a.
// Unit check: intoWoodyFrame(reference, reference) = (0, 1);
// the vector a quarter turn counter-clockwise from reference maps to (-1, 0) = Left.
```

### Mid-street (`game/sim/apply-events.ts`)

`isBackPress(dir, heading, ctx)` gains a first branch: `if (ctx.config.steering === "woody") return dir === "down";` (Requirement 2.1, 2.2). Up, Left and Right fall through to buffering, as today.

### At a Junction (`game/sim/woody.ts`)

Where `chooseOutgoing` is called, when `config.steering === "woody"` and `woody.heading` is non-zero:
1. Map each Incidence at the Junction to a copy whose `heading` is `intoWoodyFrame(heading, woody.heading)`. Keep the originals in the same order.
2. Call `chooseOutgoing(framed, pressed, framedHeading = (0,1), arrivedBy, toleranceCos, 1)`. North scale 1: no screen tilt in Woody's frame.
3. Map the chosen framed Incidence back to the original by index (same order), and use the original for movement.

With a zero heading (round start), call `chooseOutgoing` exactly as today (Requirement 2.4). The portal drop rule after a wrap runs only when `config.steering === "screen"` (Requirement 2.5). Keep `woody.ts` under 330 lines; put the mapping helper in `woody-frame.ts` (`chooseInWoodyFrame(...)`).

### Why this is safe

- Down is always the arrow nearest straight back in the Woody_Frame (back is exactly (0, -1)). So the Junction assignment and the mid-street rule agree: Down reverses mid-street, and Down takes the way back at a Junction.
- Up, Left and Right are matched one-to-one to the other Corridors, at most 90 degrees apart (the existing `assignArrows`).
- Everything is pure; Game_Config is fixed per round.

## Pause panel with Main menu

- `game/index.html`: next to `change-neighbourhood`, add `<button type="button" id="resume" hidden>Resume</button>` and `<button type="button" id="main-menu" hidden>Main menu</button>`.
- `game/ui/shell-model.ts`:
  - `ControlId` gains `"resume"` and `"mainMenu"`.
  - New branch for `screen === "paused"`: panel visible, title `"Paused"`, `resultLines: ["Press P or Esc to resume."]`, `visibleControls: ["resume", "mainMenu"]`, `focusTarget: "resume"`, `liveMessage: "Paused"`, badge visible as today.
- `game/ui/shell.ts`:
  - control ids `resume: "resume"` and `mainMenu: "main-menu"`;
  - `ShellHandlers` gains `onResume` and `onMainMenu`, wired like `onPlayAgain`.
- `game/input/input.ts`: `PlayerInput` gains `push(event: InputEvent)`, which queues an event so it is drained with keyboard and swipe events. `game/app.ts`:
  - `onResume: () => input.push({ type: "pause" })` (the pause event toggles back to playing);
  - `onMainMenu: changeNeighbourhood`.
- `game/render/overlays.ts`: in the `paused` case, draw the dim only (as `gameOver` does). Keep `PAUSED_TEXT` exported for the panel line, and update the two overlay tests that expect the canvas text (Requirement 3.4).
- Keyboard: P and Esc reach the window listener even when the Resume button has focus. Check `controlNeedsKey` in `game/input/keyboard.ts` and keep it that way (Requirement 3.5).

## Testing

- `tests/game/settings/steering.test.ts`: default `"woody"`, save and read, throwing storage.
- `tests/game/sim/woody-frame.test.ts`:
  - rotation unit cases;
  - mid-street: only Down reverses, Up/Left/Right buffer, on a synthetic maze and the seven real maps;
  - at a Junction: a T-junction approached from the south takes the left street on Left and the right street on Right, whatever the Heading; a property test that rotating the whole maze leaves the chosen Corridor unchanged in Woody's view;
  - round start uses the screen compass.
- `tests/game/ui/pause-panel.test.ts`: the paused shell model, the buttons, Resume pushes a pause event, Main menu returns to the start screen (fake app wiring as in the existing app tests).
- Existing tests: all pass unchanged except the two overlay tests named above.
