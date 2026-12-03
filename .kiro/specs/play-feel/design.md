# Design: play-feel

## As built (2026-12-03), where the code differs from the plan below

A read-only Claude Code pass compared this design with the code. These are the differences:
- **Sound:** the listeners stay for the whole session; a gesture resumes the context whenever it is not running, and `play` skips while the context is suspended (Requirement 1.2 as amended).
- **Camera:** `fitCameraToPoints` is unchanged. The yaw goes through `fitCameraToPointsYawed` in `game/render3d/camera-yaw.ts`, which fits the turned points and turns the pose back. The camera's up vector is `cameraUp(yaw)`; a fixed north-up vector made `lookAt` roll the view back and undo the turn.
- **2D fallback:** points turn about the Local_Plane origin in `toScreen` (`game/render/layout.ts`), and the extent is measured after turning (`game/render/extent.ts`), not about the maze centre.
- **Key tests:** the projection test and the 85% test are in `tests/game/sim/grid-yaw.test.ts`, together with a test that three.js's camera projects like `projectToCanvas` at every yaw.
- **Turn hints:** `turnHints(state: GameState, ctx)` returns `HintModel | null`. The key-caps are drawn on the HUD canvas by `game/render/turn-hints-draw.ts` in both renderers; there is no `render3d/turn-hints.ts` or `turn-hints-2d.ts`. A hint on a portal street sits beside its junction (`hintPoint`).
- **Hint property test:** runs on the seven stages in both modes (not random mazes) and skips portal streets, whose step continues past the wrap.
- **Known limit:** at junctions with five or more streets, four arrow keys cannot reach every street from every approach (Eixample, Venice, Shibuya). Those streets are reached from another side. This predates play-feel.

## 1. Sound unlock (`game/audio/audio-engine.ts`)

Today `unlock()` calls `stopListening()` first and returns early if `this.ctx` exists. Change it:

```ts
private unlock(): void {
  if (!this.ctx) { /* create ctx + master as today; on failure stay silent */ }
  const ctx = this.ctx;
  if (!ctx) return;
  if (ctx.state === "running") { this.stopListening(); return; }
  void ctx.resume?.()?.then?.(() => { if (ctx.state === "running") this.stopListening(); })?.catch?.(() => undefined);
}
```

Also listen for `statechange` on the context, and stop listening once the state is `running`. Prewarm runs once, after the first successful creation.

Tests (fake context): a context stuck `suspended` after the first gesture resumes on the second one. Listeners stay attached until the state is `running`, then come off. There is no AudioContext constructor, so the engine stays silent and never throws.

## 2. Steering default (`game/settings/steering.ts`, `game/index.html`)

- `STEERING_KEY = 'woody.steering.v2'`, with default `'screen'`. The old key is never read.
- Remove `checked` from `#steering-woody`.

## 3. Grid_Yaw

**Computation** (pure, new `game/sim/grid-yaw.ts`):

```ts
export function gridYawDeg(maze: Maze): number
```

1. For every corridor polyline segment, take its bearing θ (radians, in the Local_Plane) and its length w.
2. Compute S = Σ w·sin 4θ, C = Σ w·cos 4θ, and strength = √(S² + C²) / Σ w.
3. If strength < 0.35, return 0.
4. Otherwise φ = atan2(S, C) / 4 is the dominant street angle mod 90°. The yaw is the camera rotation that brings φ onto the nearest screen axis, normalised to (−45, 45]. Pin the sign with the test in 3.4 below; don't reason it out by hand.

**Where it goes:**
- Add `gridYawDeg: number` to the round's `GameConfig` (DEFAULT 0). Set it in `prepareRound` (`game/round-prep.ts`) from the stage's maze, so the Simulation and the renderer read one value.
- **Camera** (`game/render3d/camera.ts`, which is at 329 lines, so put helpers in a new file):
  - `fitCameraToPoints(..., tiltDeg, yawDeg)` passes the yaw into `poseAt`.
  - `gl-renderer.ts` passes `config.gridYawDeg`.
  - Idle drift stays ± around it.
- **2D fallback:** rotate the static layer and the actor positions by the same yaw around the maze centre (`game/render/extent.ts` / `static-layer.ts`).
- **Compass:**
  - `toScreen(v, northScale)` becomes `toScreen(v, northScale, yawDeg = 0)`: rotate v by the yaw, then squash y by `northScale`.
  - Thread `config.gridYawDeg` through `assignArrows`, `chooseOutgoing`, the Woody-frame path and `isBackPress` in `apply-events.ts`.
  - With yaw 0, behaviour is byte-for-byte unchanged (the existing compass tests must pass untouched).

**Key test** (`tests/game/sim/grid-yaw-camera.test.ts`):
- For all seven stages, build the real camera pose with the stage's yaw.
- For each junction and each street leaving it, project the junction and a point 5 m down the street with `projectToCanvas`.
- The screen-space direction's nearest arrow must equal the arrow `assignArrows` gives that street, wherever the street is within 40° of an arrow.
- This is the test that ties what the player sees to what the keys do.

## 4. Turn_Hints

**Model** (pure, `game/sim/turn-hints.ts`):

```ts
export type TurnHint = { incidence: Incidence; arrows: Arrow[]; at: Vec };
export type HintModel = { junctionId: number; hints: TurnHint[]; buffered: Arrow | null } | null;
export function turnHints(state: SimState, ctx: SimContext): HintModel
```

1. Return null unless Woody is on a corridor within `config.turnHintDistance` (30) of the junction ahead.
2. Build the arrival `advanceWoody` will see there: `arrivedBy`, plus the inward `heading`.
3. For each arrow, call the Simulation's own choice function (`chooseOutgoing`, or `chooseInWoodyFrame` in Woody's view) with that arrow pressed, keeping the result when `usedPressed` is true. Group the arrows by street.
4. Drop the no-press street and the arrival street.
5. `at` is 4 m down each street (clamped to half its length).

**Property test:** for every arrival on the seven maps and on random mazes, in both modes, with yaw applied, each hinted street must equal a real `advanceWoody` step taken with that arrow buffered. Also check determinism and that `turnHints` never mutates its input.

**3D** (as built: drawn on the 3D renderer's HUD canvas at `projectToCanvas` of the point 1.2 m up, with `game/render/turn-hints-draw.ts`, shared with the 2D renderer; the sprite plan below was the original design):
- Camera-facing key-cap sprites: a rounded square with an arrow glyph on a CanvasTexture, so no fonts are needed.
- Placed at `at`, 1.2 m up.
- Highlight: ×1.3 scale and full opacity. Others: 0.45 opacity.
- 0.2 s fade, none under Reduce motion.
- Size from the camera's metres-per-pixel, so each cap is ≥ 18 CSS px.

**2D:** the same glyphs at the projected points (`game/render/turn-hints-2d.ts`).

**Setting:** `game/settings/turn-hints.ts`, like `steering.ts` (key `woody.turnHints`, default true, checkbox `#turn-hints`).

## 5. Constraints

- No file in `/game` over 330 lines. `app.ts` and `camera.ts` are at 329: add new modules rather than grow them.
- Nothing in `/game/sim` uses time, randomness or the DOM.
- `npm run check:bundle` stays green.
- The MCP server code and protocol are untouched.
