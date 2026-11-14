# Design Document

## Overview

`game-loop` is the first playable version of Woody's maze-chase game. It runs in the browser (TypeScript, HTML5 canvas, Vite) and plays one round on the Gaslamp Maze that `maze-core` builds from the cached preset. Woody eats treats, takes power-ups, loses lives and reaches game over, while one monster, Wolfy, hunts Woody with routes from a pure planner in `/planner`.

The design splits into a pure core and thin edges:

```
                        EDGES (browser)                         PURE CORE (Node and browser)
 keydown/blur --> input/keyboard.ts --InputEvent[]--+
 rAF time ------> loop/game-loop.ts  --ticks-------+--> sim/step.ts --> GameState + Effect[]
 localStorage <-- storage/high-score-store.ts <-----+        |  uses
 DOM shell <----- ui/shell.ts                                +--> /planner (MazeIndex, planRoute, planFlee, pathLength)
 canvas <-------- render/*.ts  <-- (prevState, state, alpha)
```

Principles:

- The Simulation is one pure function: `step(state, ctx, events) -> { state, effects }`. It reads no clock, storage, DOM or network and never calls `Math.random`.
- All time is counted in integer Ticks (60 Hz default). Durations in seconds are converted once, by `Math.round(seconds * tickRate)`, so a 2 s grace is exactly 120 Ticks and no float timer drifts.
- All path lengths that decide a rule (shortest path, ties) use integer millimetres. Ties break by Corridor_ID in UTF-16 order, never by array order.
- The Maze is read-only. The Game builds a `MazeIndex` (Junction-to-Corridor lookup and Corridor_End_Headings) from it once per round start.
- Errors are values (`Result`). No logic throws, and no module in `/game` or `/planner` calls `console`.

The Maze comes from `maze-core`: `parsePreset(text)` then `generateMaze(preset, seed)`. The preset JSON is bundled by Vite (`import text from "../maze/presets/gaslamp.json?raw"`), so no network request happens in play (Requirement 17.11). The seed is fixed at 0, which is also the seed of the stats script; the seed does not change the Maze (Assumption 9).

## Decisions made in this design

### Woody_Speed

**Formula.** Woody must cover the Corridors that hold Treats. A route that visits every Corridor at least once has a length of at least L_total. Retracing (dead ends, loops, reversals) multiplies this by a route factor k. With a target clear time T:

```
Woody_Speed = round( k * L_total / T )          (metres per second)
```

Fixed inputs: `T = 150 s` (middle of the 2 to 3 minute window of Requirement 4.9) and `k = 1.25`. A perfect Chinese-postman route has k near 1.0; a human with reversals and fleeing needs about 1.25.

**Provisional L_total from the design Bbox.** The Gaslamp Bbox is 0.00540 by 0.00640 degrees, about 601 m by 600 m (maze-core design). The Gaslamp street grid has a street about every 100 m in each direction:

```
East-west streets:   6 lines x 600 m = 3,600 m
North-south streets: 6 lines x 600 m = 3,600 m
Raw grid                             = 7,200 m
After clipping, dead-end removal and merging (x 0.90) = 6,480 m
Provisional L_total (rounded)        = 6,500 m
Provisional Treat count N_treats: 6,500 / 100 = 65 Corridors of about 100 m;
   floor(100 / 12) = 8 Treats each (maze-core spacing 12 m) = 520 Treats
```

**Provisional value.**

```
Woody_Speed = round(1.25 * 6500 / 150) = round(54.17) = 54 m/s
Clear time  = k * L_total / Woody_Speed = 8125 / 54 = 150.5 s
```

Per Tick, Woody moves 54 / 60 = 0.90 m. The shortest Corridor is at least 8 m (Merge_Distance), so a Corridor takes at least 8 Ticks to cross.

With k = 1.25 and a speed of 54 m/s, the clear time stays inside 120 to 180 s for any L_total from 5,184 m to 7,776 m. With L_total fixed at 6,500 m, the clear time stays inside the window for any k from 1.0 to 1.5.

**Confirmation.** The value is provisional. It is confirmed once the `maze-core` stats script (`npm run stats`) has run on the fetched Gaslamp preset. The two numbers that the stats script supplies are the **Treat count** (`Treats:` line) and the **total Corridor length** (`Total corridor length (m):` line). The confirmation step:

1. Read L_total and N_treats from the stats output.
2. Compute `round(1.25 * L_total / 150)` and set `WOODY_SPEED` in `game/config.ts` to it.
3. Cross-check: `N_treats * 12` (length that holds Treats) must be at most `L_total`, and `1.25 * L_total / WOODY_SPEED` must be inside 120 to 180 s.
4. Record L_total, N_treats and the final speed in `docs/` and in the comment above `WOODY_SPEED`.

`config.ts` marks the constant `WOODY_SPEED_IS_PROVISIONAL = true` until step 4 is done. A unit test (`tests/game/config.test.ts`) checks the clear-time window against the real Maze once the preset file exists.

### Other design values

| Value | Setting | Reason |
| --- | --- | --- |
| Tick rate | 60 Hz, `dt = 1/60 s` | Requirement 3.1 |
| Wolfy normal speed | `0.9 * 54 = 48.6 m/s` (0.81 m per Tick) | Requirement 9.3, 9.4 |
| Wolfy Frightened speed | `0.5 * Woody_Speed = 27 m/s` (0.45 m per Tick) | Config `frightenedSpeedRatio`. Woody gains 27 m/s on a fleeing Wolfy, so he closes 100 m in about 3.7 s, inside the 8 s window. |
| Catch radius | 3.0 m (config `catchRadius`) | See below |
| Turn_Tolerance | 60 degrees (`cos >= 0.5`) | Requirement 5.3 |
| Reverse test | Pressed_Direction within 60 degrees of the reverse of Woody's Heading | Requirement 5.7 leaves "opposite" open; it matches the Turn_Tolerance |
| Tie epsilon | `1e-9` on cosines | Float noise must not decide a tie |
| Countdown | 3 numbers of 60 Ticks (180 Ticks) | Requirement 15.4 |
| Grace_Period | 120 Ticks | Requirement 11.8 |
| Frightened | 480 Ticks | Requirement 8.3 |
| Den_Wait | 180 Ticks | Requirement 12.3 |
| Stage clear wait | 180 Ticks | Requirement 7.3 |
| Replan_Interval | 60 Ticks | Requirement 9.2 |
| Scores | Treat 10, Power_Up 50, Wolfy catch 200 | Requirements 6.2, 8.2, 12.1 |
| Lives | 3 | Requirement 11.1 |

**Catch radius.** The catch test runs once per Tick. Two movers on the same Corridor, heading towards each other, close by at most `(54 + 48.6) / 60 = 1.71 m` per Tick. A catch test with radius `r` cannot step over the other mover when `r >= closing_step / 2`, because the gap shrinks by less than the width `2r` of the catch zone. With `r = 3.0 m` the safety margin is `3.0 / 0.855 = 3.5` times. `config.ts` exports `assertNoTunnelling(config)` which checks `catchRadius >= (woodySpeed + maxWolfySpeed) * dt / 2` and is tested for the defaults. The catch radius is 3.3 Ticks of Woody travel (about 0.06 s), small enough to feel fair and below the 8 m minimum Corridor length.

A catch needs a Path_Length, which is never less than the straight distance. The sim therefore first compares straight distance with `r` (cheap) and calls the planner only when that passes.

### Corridor_End_Heading derivation

Defined in `planner/geometry.ts` and built into the `MazeIndex`. For a Corridor with polyline points `p[0..n-1]`:

```
startHeading = unit( p[i+1] - p[i] )   for the first i with p[i+1] != p[i]
endHeading   = unit( p[j-1] - p[j] )   for the last  j with p[j-1] != p[j]
```

- At the Corridor's `from` Junction the Corridor_End_Heading is `startHeading` (travel direction leaving the Junction).
- At the `to` Junction it is `endHeading`, which is the reverse of the last segment's direction (the direction leaving the Junction along the Corridor).
- A Corridor with `from == to` (self-loop) gives two Incidences at the same Junction, one `start` with `startHeading` and one `end` with `endHeading` (Assumption 3).
- The scan skips zero-length segments, because merging can leave a repeated point. A Corridor length is greater than 0, so a non-zero segment always exists.
- The unit vector is `(dx, dy) / hypot(dx, dy)` in the Local_Plane (x east, y north).

Woody's current Heading while travelling at distance `d` in direction `dir` is the unit direction of the segment under him, in the travel direction. For `dir = +1` it is the segment whose cumulative range `[a, b)` holds `d` (the last segment at `d = L`). For `dir = -1` it is the reverse of the segment whose range `(a, b]` holds `d` (the first segment at `d = 0`).

### Junction-to-Corridor lookup

The Maze has no per-Junction Corridor list (Assumption 2). `buildMazeIndex(maze)` in `planner/maze-index.ts` builds it in O(J + C):

```ts
export type Incidence = {
  corridorId: string;
  end: "start" | "end";      // which end of the Corridor touches this Junction
  other: number;             // Junction_ID at the far end
  length: number;            // Corridor length in metres
  lengthMm: number;          // integer millimetres, Math.round(length * 1000)
  heading: Vec;              // Corridor_End_Heading at this Junction
};

export type MazeIndex = {
  maze: Maze;                                         // read-only reference
  junctions: ReadonlyMap<number, Junction>;
  corridors: ReadonlyMap<string, IndexedCorridor>;   // polyline + cumulative lengths + scale
  incident: ReadonlyMap<number, readonly Incidence[]>; // sorted by (corridorId, end)
  treatsByCorridor: ReadonlyMap<string, readonly number[]>; // Treat indexes sorted by distance
  powerUpAt: ReadonlyMap<number, number>;            // Junction_ID -> Power_Up index
};
```

- Each Corridor adds one Incidence at `from` (`end: "start"`) and one at `to` (`end: "end"`). A loop adds two at the same Junction. The sum of all list lengths is `2 * corridors.length`.
- Lists are sorted by `corridorId` (UTF-16 order, plain `<`), then `start` before `end`. This is the canonical order used by every tie-break, so results never depend on the array order of the Maze.
- Junction degree is the list length. A Dead_End Junction has one Incidence.
- `IndexedCorridor` stores cumulative polyline lengths and `scale = polylineLength / length`. Positions are measured in the Corridor's `length` units; `positionToXY` maps `d` to `d * scale` on the polyline. The scale is within 0.001 m of 1, so speed measured in either unit is the same to 0.001 m.

### Deterministic simulation (no `Math.random`)

- Tick counters are integers. Positions are floats advanced by a fixed `stepMetres = speed / tickRate`, so the same float operations happen in the same order on every run and on every engine.
- No `Math.random`, `Date.now`, `new Date`, `performance.now` in `/game/sim` or `/planner`. The source-scan test enforces it. Time enters only through the Tick count.
- Every choice is a function of the state and the Maze: nearest angle, then smaller `(corridorId, end)`; shortest length in mm, then smaller Corridor_ID sequence; greatest distance, then smaller ID.
- Iteration over `Map` uses insertion order, and every Map is built from a sorted list.
- The Simulation never mutates its inputs. It copies the changed parts and shares the rest (`treatsEaten` and `powerUpsTaken` are new arrays only on a tick that changes them).
- Frame timing (`requestAnimationFrame` timestamps) is converted to a Tick count only in `loop/game-loop.ts`, which is an edge module.

## Architecture

### Module layout

One module per concern, each under about 300 lines. Modules marked (edge) do I/O or read the DOM. All others are pure.

`/planner`

| File | Concern |
| --- | --- |
| `types.ts` | `Vec`, `Position`, `Traversal`, `Plan`, `PlannerError`, `Result` |
| `geometry.ts` | Unit vectors, Corridor_End_Heading, polyline interpolation, `headingAt`, angle by cosine |
| `maze-index.ts` | `buildMazeIndex`, Incidence lists, treat and power-up lookups |
| `heap.ts` | Binary min-heap ordered by `(distanceMm, junctionId)` |
| `distances.ts` | Dijkstra from a `Position` over integer millimetres, `distancesFrom` |
| `plan-route.ts` | `planRoute(index, start, target)` |
| `plan-flee.ts` | `planFlee(index, from, threat, last)` |
| `path-length.ts` | `pathLength(index, a, b)` |
| `index.ts` | Public exports |

`/game`

| File | Concern |
| --- | --- |
| `config.ts` | `GameConfig`, defaults, `WOODY_SPEED`, tick conversion, `assertNoTunnelling` |
| `stages.ts` | `StageRegistry`, `resolveStage`, `buildStageMaze` (preset text to Maze) |
| `sim/state.ts` | `GameState`, `WoodyState`, `WolfyState`, `Effect`, `createRound`, `restartStage` |
| `sim/events.ts` | `InputEvent`, `Dir`, direction vectors |
| `sim/apply-events.ts` | Buffering, reversal, pause, play again |
| `sim/turn.ts` | Junction turn choice (`chooseOutgoing`) |
| `sim/woody.ts` | Woody advance, carry-over, treat sweep, power-up take |
| `sim/wolfy.ts` | Wolfy replan, move along plan, held states |
| `sim/catch.ts` | Catch test and outcome |
| `sim/screens.ts` | Countdown, stage clear, life loss, game over transitions |
| `sim/step.ts` | `step`: one Tick, in the fixed order below |
| `storage/high-score-store.ts` | `createHighScoreStore(getStorage)` over a `KeyValueStorage` interface |
| `loop/accumulator.ts` | Pure `advance(acc, frameMs)` giving a Tick count |
| `loop/game-loop.ts` (edge) | `requestAnimationFrame`, runs Ticks, applies Effects, calls the Renderer |
| `input/key-map.ts` | Pure `mapKey(code, screen, repeat)` to an `InputEvent` or none |
| `input/keyboard.ts` (edge) | `keydown`/`blur` listeners, `preventDefault`, event queue |
| `render/palette.ts` | Colours and `contrastRatio` |
| `render/layout.ts` | Pure `fitTransform(extent, canvasSize, margin)` |
| `render/static-layer.ts` | Streets with glow, drawn once into an offscreen canvas |
| `render/sprites.ts` | Woody, Wolfy, frightened Wolfy, bone, pumpkin |
| `render/hud.ts` | Score, high score, lives, stage name, frightened bar |
| `render/overlays.ts` | Countdown, paused, stage cleared, game over text, attribution |
| `render/renderer.ts` (edge) | `draw(ctx, prev, state, alpha)` orchestration, DPR scaling, resize |
| `ui/shell-model.ts` | Pure model of the HTML controls per Screen (visibility, focus target, messages) |
| `ui/shell.ts` (edge) | DOM controls, live region, focus management |
| `app.ts` (edge) | Wires stage picker, store, loop, renderer; screen `start` |
| `main.ts` (edge) | Entry |
| `index.html`, `vite.config.ts` | Vite root is `/game`; `server.fs.allow` includes the repo root so `/maze` and `/planner` import |

Dependencies point one way: `game` imports `planner` and `maze`; `planner` imports only `maze` types; `sim` never imports `render`, `ui`, `loop`, `input` or `storage`.

`/tests` mirrors it:

```
tests/planner/<module>.test.ts, <module>.prop.test.ts
tests/game/sim/<module>.test.ts, <module>.prop.test.ts
tests/game/{storage,loop,input,render,ui}/...
tests/support/synthetic-maze.ts   Synthetic_Maze_Arbitrary
tests/support/oracles.ts          Floyd-Warshall distances, position-to-node expansion, reference turn choice
tests/support/prop-config.ts      numRuns: 100, shared fast-check parameters
tests/support/gaslamp.ts          loads the real Maze once (test edge)
tests/support/fake-storage.ts     KeyValueStorage with injectable failures
tests/support/recording-ctx.ts    fake CanvasRenderingContext2D that records calls
tests/source-scan.test.ts         forbidden calls, console, fetch, file length
```

### npm scripts and dependencies

```json
{
  "scripts": {
    "dev": "vite --config game/vite.config.ts",
    "build": "vite build --config game/vite.config.ts",
    "test": "vitest run",
    "test:prop": "vitest run .prop.test.ts",
    "typecheck": "tsc --noEmit"
  }
}
```

- The only new dependency is `vite`, installed with `npm install --save-exact --save-dev vite` so no `^` or `~` appears; the lock file is committed. Nothing is installed globally.
- Tests run under Node (Vitest `environment: "node"`). The Renderer is tested with `recording-ctx.ts`, so no `jsdom` is needed.
- Commands are written for PowerShell: separate lines or `;`, never `&&`.

## Components and Interfaces

### Planner types (`planner/types.ts`)

```ts
export type Vec = { x: number; y: number };

export type Position =
  | { kind: "junction"; junctionId: number }
  | { kind: "corridor"; corridorId: string; distance: number }; // 0 < distance < length

export type Traversal = {
  corridorId: string;
  fromDistance: number;           // distance along the Corridor where the step starts
  toDistance: number;             // where it ends; fromDistance > toDistance means travel towards `from`
  fromJunction: number | null;    // Junction_ID if the step starts on a Junction, else null
  toJunction: number | null;
};

export type Plan = { steps: readonly Traversal[]; length: number }; // length in metres, sum of |to - from|

export type PlannerError =
  | { kind: "unknown-junction"; junctionId: number }
  | { kind: "unknown-corridor"; corridorId: string }
  | { kind: "distance-out-of-range"; corridorId: string; distance: number };

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
```

A Position with `distance` equal to 0 or the Corridor length is canonicalised to the end Junction (`canonical(index, pos)`) before any planning, so a Position has one form. A self-loop's `from` and `to` are the same Junction; the `end` (distance 0 or L) tells the two ends apart.

### Planner functions

```ts
export function buildMazeIndex(maze: Maze): MazeIndex;
export function planRoute(index: MazeIndex, start: Position, target: Position): Result<Plan, PlannerError>;
export function planFlee(index: MazeIndex, from: Position, threat: Position, last: Traversal | null): Result<Plan, PlannerError>;
export function pathLength(index: MazeIndex, a: Position, b: Position): Result<number, PlannerError>;
export function distancesFrom(index: MazeIndex, source: Position): Result<Map<number, number>, PlannerError>; // mm
export function positionToXY(index: MazeIndex, pos: Position): Vec;
```

The planner imports only the `Maze` type from `/maze`, uses no DOM and holds no state, so the later MCP server can host the same functions (Requirement 10.15).

### Planner algorithm (`plan-route.ts`, `distances.ts`)

All distances are integers in millimetres: `lengthMm = Math.round(length * 1000)`; a partial distance is `Math.round(d * 1000)`.

1. **Seeds.** A Position expands to Junction seeds with a cost: a Junction gives `{junction: 0}`; a Corridor Position at `d` on a Corridor from `a` to `b` of length `L` gives `{a: d, b: L - d}` (for a self-loop both seeds are the same Junction; keep the smaller cost).
2. **Backward Dijkstra from the target.** Run Dijkstra with the target's seeds and the heap ordered by `(distanceMm, junctionId)`. This gives `toTarget[j]`, the shortest length from Junction `j` to the target.
3. **Best start option.** The candidates are the start's seeds (leave through Junction `j` at cost `c`, total `c + toTarget[j]`) and, when start and target lie on the same Corridor, the direct route of length `|d_start - d_target|`. The shortest total wins. On an exact tie the direct route wins; otherwise the lowest `(corridorId, direction)` wins, with the direction from `fromDistance = 0` first.
4. **Forward reconstruction with tie-break.** From the chosen Junction, walk forward. At each Junction `j` that is not the target Junction, look at its Incidences in canonical order and take the first one for which `lengthMm + toTarget[other] == toTarget[j]`. Because the list is sorted by Corridor_ID, the first match is the smallest, so the final route is the smallest Corridor_ID sequence among all shortest routes (Requirement 10.8). A target on a Corridor is reached by the entry seeds the same way, with the last step ending at `toDistance = d_target`.
5. **Plan.** The first step starts at the start Position (a partial step if the start is mid-Corridor), each later step starts at the Junction where the last one ended, and `length` is the sum of the step lengths rounded to millimetres, divided by 1000.

Equal start and target gives `{ steps: [], length: 0 }`. Unknown references give a `PlannerError` and never throw. The planner copies nothing from the Maze and mutates nothing (Requirement 10.14).

Complexity is O((J + C) log J) per call. The Gaslamp Maze has a few hundred Junctions, so a call costs well under 1 ms.

### Flee rule (`plan-flee.ts`)

Requirement 9.9 asks for the Corridor that "leads to the greatest Path_Length from Woody". The exact rule:

1. `dW = distancesFrom(index, threat)` (millimetres from Woody to every Junction).
2. If Wolfy is on a Junction `J`: the options are the Incidences at `J`, except the one that Wolfy just arrived by (`last` gives the arrival Corridor and end). If that leaves none (a Dead_End), all Incidences are options. The score of an option is `dW[other]`.
3. If Wolfy is between Junctions on Corridor `c` at `d`: the options are leaving through the `from` Junction or through the `to` Junction. The score of an option is `dW` of that Junction.
4. Choose the highest score. Ties go to the smaller `(corridorId, end)` for a Junction, or to the smaller Junction_ID for a mid-Corridor option.
5. The Plan has exactly one step: from Wolfy's Position along the chosen Corridor to the far Junction.

When a frightened Wolfy finishes its step it is on a Junction with no further step, so `wolfy.ts` calls `planFlee` again at once (the rule applies "at each Junction"). The call is deterministic and costs one Dijkstra.

### Game configuration (`game/config.ts`)

```ts
export type GameConfig = {
  tickRate: number;                 // 60
  woodySpeed: number;               // 54 (provisional)
  wolfySpeedRatio: number;          // 0.9
  frightenedSpeedRatio: number;     // 0.5 of woodySpeed
  catchRadius: number;              // 3.0 m
  turnToleranceDeg: number;         // 60
  lives: number;                    // 3
  seconds: { countdownStep: 1; countdownSteps: 3; grace: 2; frightened: 8; denWait: 3; stageClear: 3; replan: 1 };
  points: { treat: 10; powerUp: 50; wolfyCatch: 200 };
  seed: number;                     // 0
};
export function ticks(config: GameConfig, seconds: number): number; // Math.round(seconds * tickRate)
export function stepMetres(config: GameConfig, speed: number): number; // speed / tickRate
export function assertNoTunnelling(config: GameConfig): boolean;
```

### Game_State and events (`sim/state.ts`, `sim/events.ts`)

```ts
export type Dir = "up" | "down" | "left" | "right";
export type InputEvent =
  | { type: "dir"; dir: Dir }
  | { type: "pause" }          // P or Esc
  | { type: "blur" }           // window lost focus
  | { type: "playAgain" };     // game over action

export type Screen = "countdown" | "playing" | "paused" | "stageCleared" | "gameOver";

export type WoodyState = {
  pos: Position;               // junction kind means Woody is stopped there
  dir: 1 | -1;                 // travel direction along the Corridor (meaningful on a Corridor)
  heading: Vec;                // unit Heading, kept while stopped
  arrivedBy: { corridorId: string; end: "start" | "end" } | null; // Incidence he arrived through
};

export type WolfyState = {
  pos: Position;
  plan: readonly Traversal[];  // remaining steps; steps[0] is in progress
  last: Traversal | null;      // last completed step, used by planFlee
};

export type GameState = {
  screen: Screen;
  tick: number;                // Ticks run since the round began
  resetEpoch: number;          // +1 on every reset, so the Renderer does not interpolate across a jump
  score: number;
  highScore: number;           // live value shown in the HUD
  highScoreAtStart: number;    // high score when the round began, for the "new high score" message
  lives: number;
  woody: WoodyState;
  wolfy: WolfyState;
  treatsEaten: readonly boolean[];
  powerUpsTaken: readonly boolean[];
  treatsLeft: number;
  input: Dir | null;           // Input_Buffer
  timers: { countdown: number; grace: number; frightened: number; denWait: number; replan: number; stageClear: number };
};

export type Effect = { kind: "highScore"; neighbourhoodId: string; value: number };

export type SimContext = { maze: Maze; index: MazeIndex; config: GameConfig };
export function createRound(ctx: SimContext, highScore: number): GameState;       // screen "countdown"
export function step(state: GameState, ctx: SimContext, events: readonly InputEvent[]): { state: GameState; effects: Effect[] };
export function applyEvents(state: GameState, ctx: SimContext, events: readonly InputEvent[]): GameState; // no time passes
```

`wolfy` is "frightened" when `timers.frightened > 0`, and "held" when `timers.grace > 0` or `timers.denWait > 0`. These are derived, not stored, so there is one source of truth. The pre-round `start` Screen belongs to `app.ts` (`AppState = { screen: "start" | "running"; selectedStageId; startError; sim: GameState | null }`), because it has no Maze yet.

### One Tick (`sim/step.ts`)

```
step(state, ctx, events):
  1. s = applyEvents(state, ctx, events)             // buffer, reverse, pause, blur, playAgain
  2. switch s.screen:
       paused, gameOver:   return s unchanged (no time passes)
       countdown:          timers.countdown -= 1
                           if 0: screen = playing; timers.grace = ticks(grace)
       stageCleared:       timers.stageClear -= 1; if 0: s = restartStage(s)   // -> countdown
       playing:            see below
  3. finalize: if s.score > s.highScore: s.highScore = s.score, effects += highScore effect
  4. s.tick += 1 (only when a Tick ran)

playing:
  a. Woody advances stepMetres(woodySpeed). Sweep treats and power-ups.
  b. If treatsLeft == 0: screen = stageCleared, stageClear = ticks(3 s). Return (Wolfy does not move or catch this Tick).
  c. Wolfy: if held (grace or denWait): stays at the Den. Else replan if timers.replan == 0, move along plan
     at its speed (normal or frightened).
  d. Catch test (skipped while grace > 0 or denWait > 0):
       frightened:  +200, Wolfy to Den, frightened = 0, denWait = ticks(3 s)         (no life lost this Tick)
       normal:      lives -= 1; if 0: screen = gameOver; else reset + countdown
  e. Timers: grace -1, frightened -1 (also during denWait), denWait -1, replan -1 (all clamped at 0).
     When denWait reaches 0, replan = 0 so Wolfy replans at once, in frightened mode if frightened > 0.
```

Order notes:

- Eating the last Treat (step b) wins over a catch in the same Tick, because Woody reached the Treat first in the Tick order. The player is never punished for a Tick in which the stage was already won.
- A taken Power_Up sets `frightened = ticks(8 s)` (a fresh value, never added) and `replan = 0`, so Wolfy switches to fleeing in the same Tick. When `frightened` runs out, `replan = 0` so Wolfy resumes chasing at once. This is the one place where a replan happens off the 1 s beat; it avoids a full second of the wrong mode.
- Wolfy's Frightened catch ends Frightened_Mode (`frightened = 0`), as Requirement 12.2 and Assumption 7 state. A Power_Up taken during Den_Wait sets `frightened` again, and release at the end of Den_Wait is in frightened mode if the timer still runs (Requirement 12.5).
- A frightened catch skips the normal catch in the same Tick (Requirement 12.8) because the outcome is chosen by one `if` on the mode.
- On a life loss the sim sets `frightened = 0`, `denWait = 0`, `input = null`, places Woody at the Puppy_Start and Wolfy at the Den, increments `resetEpoch` and enters `countdown`. Score, `treatsEaten` and `powerUpsTaken` stay. When the countdown ends, the grace timer starts (every countdown end starts Grace, which covers the new round, a stage restart and a life loss: Requirement 15.3).
- `restartStage` restores all Treats and Power_Ups, resets positions, ends frightened mode, cancels Den_Wait, clears the buffer, keeps score and lives, and enters `countdown`.

### Woody movement (`sim/woody.ts`, `sim/turn.ts`)

```ts
export function advanceWoody(s: WoodyInput, ctx: SimContext, budget: number): WoodyAdvance;
// returns { woody, treatsEaten, powerUpsTaken, scoreGain, travelled, tookPowerUp }
export function chooseOutgoing(
  incidences: readonly Incidence[], pressed: Vec | null, heading: Vec,
  arrivedBy: Arrival | null, toleranceCos: number,
): { incidence: Incidence; usedPressed: boolean } | null;
```

`advanceWoody` runs this loop with `budget = stepMetres(woodySpeed)`:

1. If Woody is stopped on a Junction: try `chooseOutgoing`. If nothing qualifies, he stays; `travelled = 0`.
2. On a Corridor: `remaining = dir > 0 ? L - d : d`. If `budget < remaining`, move `budget`, sweep Treats over the travelled interval, and finish.
3. Otherwise move to the end, sweep Treats, subtract `remaining` from the budget, and arrive at the Junction `J` through an Incidence `arrivedBy`.
4. At `J`: if a Power_Up is available there, take it (+50, set frightened). Then choose the outgoing Incidence, enter the new Corridor at its end (`distance = 0, dir = +1` for `start`; `distance = L, dir = -1` for `end`), clear the buffer if the buffered direction was used, and continue the loop with the leftover budget. If no Corridor can be chosen (a Dead_End with no qualifying press) Woody stops at `J` and the leftover budget is discarded.

The loop runs at most `budget / minCorridorLength + 1` times, because every pass consumes at least a whole Corridor (8 m or more) while the budget is about 1 m. `travelled` is the total path distance, so `travelled == budget` on every Tick in which Woody is not stopped (the constant-speed property).

**Turn choice (`chooseOutgoing`).** With `cos(a) = dot(pressed, heading_i)`:

- With a buffered press: candidates are all Incidences at the Junction, including the one he arrived by (this lets a stopped Woody at a Dead_End turn back, and lets a press that is within 60 degrees of the reverse take the arrival Corridor). Only candidates with `cos >= cos(60 deg) - 1e-9` qualify. The one with the largest cosine wins; a cosine within `1e-9` of the best is a tie and goes to the smaller `(corridorId, end)`. Scanning the canonical list and replacing the best only when `cos > best + 1e-9` implements both rules.
- With no press, or no qualifying Corridor (kept in the buffer, Requirement 5.6): candidates are all Incidences except the one he arrived by, ranked by `cos` against Woody's current Heading, same tie rule. If there are none, he stops (Requirement 4.7).
- When Woody starts a round, he is stopped at the Puppy_Start with `heading = (0, 0)` and waits for the first qualifying press. The buffered press from the countdown is taken on the first Tick of play (Requirement 15.2).

**Reversal (`apply-events.ts`).** A `dir` event with Woody on a Corridor: let `c = dot(pressedVec, heading)`. If `c <= -cos(60 deg)` (the press is within 60 degrees of the reverse), set `dir = -dir`, recompute `heading = headingAt(corridor, d, dir)`, and do not store the press (Requirement 5.8). Otherwise store it in `input` (the newer press replaces the older). The movement of the same Tick then uses the new direction, so the reversal takes effect in the Tick that handled the event. If Woody is stopped at a Junction, the press goes into the buffer. Repeated key events never reach the sim (`event.repeat` is dropped in `key-map.ts`).

**Treat sweep.** For one Corridor and a travelled interval `[a, b]` (or `[b, a]`), `treatsByCorridor` gives Treat indexes sorted by distance. Binary search finds those with distance in the closed interval; those not yet eaten are marked and `+10` each is added. A Treat never lies on a Junction (maze-core), so a Treat is never counted from two Corridors. Because the whole interval is tested, no Treat is skipped at any speed.

### Wolfy (`sim/wolfy.ts`)

- Speed: `0.9 * woodySpeed` normally, `frightenedSpeedRatio * woodySpeed` while `frightened > 0`.
- Replan when `timers.replan == 0` (every 60 Ticks, or forced by a mode change or release). Normal mode calls `planRoute(index, wolfy.pos, woody.pos)`. Frightened mode calls `planFlee(index, wolfy.pos, woody.pos, wolfy.last)`. `replan` is then reset to `ticks(1 s)`.
- Movement consumes `budget = stepMetres(speed)` along `plan[0]`: move towards `toDistance`; when a step ends, record it in `last`, set the Position (a Junction if `toJunction != null`), drop it, and continue with leftover budget. When the plan is empty in normal mode Wolfy holds at the end (Requirement 9.6); in frightened mode it calls `planFlee` again at once.
- The first step of a new plan starts at Wolfy's exact Position, so Wolfy never jumps.
- A `PlannerError` (only possible for a Position that is not in the Maze) leaves Wolfy where it is with an empty plan. The Simulation never throws.

### Catch (`sim/catch.ts`)

```ts
export function isCatch(index: MazeIndex, a: Position, b: Position, radius: number): boolean;
```

If the straight distance of the two `positionToXY` points exceeds `radius`, return false. Otherwise return `pathLength(index, a, b) <= radius` (comparison in millimetres). Because both movers move at most `stepMetres` per Tick and `radius >= (vW + vWolfy) * dt / 2`, two opposing movers on one Corridor cannot swap places between two tests without one test falling inside the zone (Requirement 11.4).

### High_Score_Store (`storage/high-score-store.ts`)

```ts
export interface KeyValueStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }
export type HighScoreStore = {
  read(neighbourhoodId: string): number;
  write(neighbourhoodId: string, score: number): void;
};
export function createHighScoreStore(getStorage: () => KeyValueStorage): HighScoreStore;
```

- Key: `woody:highscore:v1:` + Neighbourhood_ID. Value: the decimal string of a non-negative integer.
- `memory: Map<string, number>` holds every score written in this session. `failed: boolean` starts false.
- `read`: if `failed`, return `memory.get(id) ?? 0`. Otherwise `try { raw = getStorage().getItem(key) } catch { failed = true; return memory.get(id) ?? 0 }`. A value that does not match `/^(0|[1-9][0-9]*)$/` or is not a safe integer reads as 0 (Requirement 2.11). `null` reads as 0.
- `write`: `memory.set(id, score)`; then `try { getStorage().setItem(key, String(score)) } catch { failed = true }`. Nothing is thrown, nothing is logged.
- `getStorage` is called inside the `try`, so a `localStorage` getter that throws (blocked cookies) is handled like any other failure. In the browser `app.ts` passes `() => window.localStorage`.
- Once `failed` is set, every read of every Stage comes from `memory` (Requirement 2.12).
- The Game_Loop applies each `highScore` Effect with `store.write(...)`. The Simulation only emits it.

### Loop, accumulator and input

**Accumulator (`loop/accumulator.ts`).**

```ts
export function advance(acc: number, frameMs: number, dtMs: number, maxFrameMs = 250): { acc: number; ticks: number };
// frame = min(frameMs, maxFrameMs); total = acc + frame; ticks = floor(total / dtMs); acc = total - ticks * dtMs
```

`dtMs = 1000 / 60`. The loop runs `ticks` Ticks per frame, passing the queued events to the first Tick and none to the rest, then draws once with `alpha = acc / dtMs`. A 144 Hz display gets 0 or 1 Ticks per frame and a 60 Hz display about 1, so the Tick count per real second is the same. The loop keeps `prev` (the state before the last Tick) and `state` for interpolation.

While the Screen is `paused`, the loop does not call `step`; it calls `applyEvents` only, so a pause toggle or `playAgain` is handled without a Tick running (Requirement 5.13).

**Keys (`input/key-map.ts`).** `mapKey(code, screen, repeat)`:

- `repeat` true gives nothing (Requirement 5.10).
- Arrows and W, A, S, D give `dir` events in `countdown` and `playing`; in other Screens they give nothing.
- `KeyP` and `Escape` give `pause` in `playing` and `paused`; in `stageCleared`, `countdown` and others they give nothing (Requirements 7.9, 15.7).
- `Enter` and `Space` start the round on the `start` Screen (handled in `app.ts`); everywhere else they are left to the focused button.
- In `stageCleared` every key gives nothing (Requirement 7.10).
- `keyboard.ts` calls `preventDefault` for arrows, Space and Esc while the Game has focus, and sends `blur` on `window` blur.

### Renderer and HUD

- **Layout (`layout.ts`).** `fitTransform(extent, canvasCss, margin)` returns `{ scale, offsetX, offsetY }` with `scale = min((W - 2m) / w, (H - m_top - m) / h)`, centred, y flipped (Local_Plane y is north). The aspect ratio is kept. On resize the Renderer recomputes the transform and rebuilds the static layer; the Game_State is not touched.
- **Canvas size.** Drawing buffer = CSS size times `devicePixelRatio`, with `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`.
- **Static layer.** Streets are drawn once per resize into an offscreen canvas: a wide dim stroke for the glow (`shadowBlur`), then a dark core stroke along each polyline. `shadowBlur` is costly per frame, so it never runs in the frame loop.
- **Per-frame layer.** Treats (bones), Power_Ups (pumpkins, pulsing with `tick`), Woody, Wolfy, HUD, overlays. Positions are interpolated: `p = lerp(prevXY, xy, alpha)`, except when `prev.resetEpoch != state.resetEpoch` (draw the current position).
- **Sprites.** Original vector shapes from canvas paths. Woody: round tan head, floppy ear, dark nose, eye. Wolfy: angular grey-blue head with pointed ears and red eyes. Frightened Wolfy: a round pale-teal body with a wavy hem, X eyes and a dashed outline, and a depleting bar above it; in the last 2 s the dash pattern flashes. The frightened state therefore differs by shape and pattern, not by colour alone (Requirement 14.15). During Den_Wait, Wolfy is drawn at the Den with "Zzz" text.
- **HUD.** Top row: `Score`, `High`, lives as heart shapes plus a number (so it is not colour alone), Stage name. While frightened, a text `Frightened 5.2 s` and the bar.
- **Overlays.** Countdown: large `3`, `2`, `1`. Paused: text `Paused. Press P or Esc to resume.` Stage cleared: `Stage cleared`, the score and the Stage name. Game over: the final score, the high score, the Stage name and a `New high score!` message when `score > highScoreAtStart`. The buttons of the game over and start Screens are real HTML buttons from the shell, positioned so they leave the bottom-right corner free.
- **Attribution.** `drawAttribution(ctx)` is called by `renderer.draw` on every Screen, bottom-right, 14 px, in the palette text colour. A test draws every Screen into the recording context and checks that `© OpenStreetMap contributors` was drawn.
- **Palette (`palette.ts`).** Background `#1a0b2e` (deep purple), text `#f5eefc`, street core `#0b0516`, street glow `#8e5fd1`, bone `#fff3d6`, pumpkin `#ff9a3c`, Woody `#f2c27b`, Wolfy `#8aa0c8`, frightened Wolfy `#7fe0d0`. `contrastRatio(a, b)` uses the WCAG relative-luminance formula; a unit test requires at least 4.5 for every text colour and at least 3 for every sprite colour against the background it is drawn on.
- **IP.** All shapes and the names (Woody, Wolfy) are original; no protected character, art or audio is used.

### Shell and accessibility (`ui/shell-model.ts`, `ui/shell.ts`)

- The HTML holds a `<main>`, a `<canvas>` with `role="img"` and an `aria-label` that names the Stage, a `<select>` Stage picker labelled `Neighbourhood`, a `Play` button, `Play again` and `Change neighbourhood` buttons, a start-screen high score line, an error message area, and a visually hidden `<div role="status" aria-live="polite">` live region.
- The Stage picker's `<option>` list is built from the Stage_Registry only (Requirement 1.4). The first entry is preselected.
- `shell-model.ts` is a pure function `shellModel(appState) -> { visibleControls, focusTarget, liveMessage, errorMessage }`. The edge `shell.ts` applies it. Focus goes to the Play button (start) and to `Play again` (game over). The live region receives `Stage cleared` and `Game over` messages on the Screen change.
- Every control has an accessible name from its label or `aria-label`. Focus rings come from CSS `:focus-visible` with a 3 px outline that meets 3:1 against the background.
- `Enter` and `Space` on the start Screen call the same `startRound` function as the Play button, except while the select or button has focus and handles the key itself.

### Start, build failure and Stage_Registry (`stages.ts`)

```ts
export type StageEntry = { displayName: string; loadPresetText: () => string };
export const STAGE_REGISTRY: readonly StageEntry[] = [
  { displayName: "Gaslamp Quarter, San Diego", loadPresetText: () => gaslampPresetText },
];
export function resolveStage(entry: StageEntry): Result<{ stageId: string; displayName: string; preset: Preset }, StageError>;
export function buildStageMaze(preset: Preset, seed: number): Result<Maze, StageError>;
```

`resolveStage` calls `parsePreset` and computes `stageId = neighbourhoodId(shortName, bbox)`, which matches the Maze's `neighbourhoodId` and so keys the high score before the Maze is built. A `Preset_Error`, `Invalid_Seed_Error` or `Maze_Too_Small_Error` becomes a `StageError` with a plain message (for example `Could not build the maze: the map data is missing`). `app.ts` shows it on the start Screen and stays there. No exception reaches the page.

### Frame-rate check (Requirement 15.6)

- Static streets are cached; per frame the Renderer draws about 520 bones, 4 pumpkins, 2 sprites and a few text lines. No `shadowBlur`, no allocation of arrays per frame beyond one `prev/state` pair.
- `step` costs one Woody advance, one Wolfy advance, and a Dijkstra (a few hundred Junctions) once per second or per Frightened Junction, so a Tick costs well under 1 ms.
- The check: open `http://localhost:5173/?fps=1`, which shows a frame-time meter (average and worst of the last 120 frames, computed from `requestAnimationFrame` timestamps in the loop edge). Play a full round on the target laptop class; the meter must stay at about 16.7 ms average. The same check is repeated in the Chrome DevTools Performance panel. The result is logged by Claude in `docs/kiro-usage-log.md`; this spec does not edit that file.

## Data Models

| Data | Where | Form |
| --- | --- | --- |
| Maze | `maze-core` | Read only; never copied or changed |
| MazeIndex | `planner/maze-index.ts` | Built once per round; read only |
| GameState | `sim/state.ts` | Plain JSON-serialisable object, no class instances, no functions |
| High score | `localStorage` | `woody:highscore:v1:<neighbourhoodId>` as a decimal string |
| Positions | everywhere | `Position` (Corridor_ID plus distance, or Junction_ID) |
| Treat and Power_Up status | `GameState` | Boolean arrays indexed like `maze.treats` and `maze.powerUps` |

Orders that decide results:

| Source of order | Rule |
| --- | --- |
| Incidences at a Junction | sorted by `(corridorId, end)` |
| Ties in turn choice | cosine within `1e-9`, then smaller `(corridorId, end)` |
| Ties in shortest route | smaller Corridor_ID sequence in traversal order |
| Ties in flee choice | smaller `(corridorId, end)`, or smaller Junction_ID mid-Corridor |
| Dijkstra heap | `(distanceMm, junctionId)` |

## Error Handling

| Condition | Result |
| --- | --- |
| Preset missing or invalid, Maze too small | `StageError`; the start Screen stays and shows a message; no console output |
| Planner given an unknown Corridor_ID or Junction | `PlannerError` value naming the reference; no throw |
| Planner error inside the sim | Wolfy holds its Position with an empty plan |
| `localStorage` unavailable, blocked, full, throwing, or holding junk | In-memory fallback, junk reads as 0, nothing thrown or logged |
| Key with no function on this Screen | Ignored |
| Frame time over 250 ms | Clamped to 250 ms |
| Window loses focus while playing | `blur` event pauses |
| Woody at a Dead_End with no qualifying press | Woody stops until a qualifying press |

The Simulation and Planner contain no `throw` and no `try/catch`. Only `high-score-store.ts` and the edge modules catch exceptions, and they convert them to values.

## Testing Strategy

### Dual approach

Unit tests cover fixed examples and edge cases; property tests cover universal rules. Every property runs at least 100 cases (`numRuns: 100`, set once in `tests/support/prop-config.ts`). The shared config leaves fast-check's default failure report in place, which prints the vitest test name, the shrunk counterexample and the seed (Requirement 18.14). Property test files end in `.prop.test.ts` so that `npm run test:prop` selects them, and no unit test does. Each property carries the comment `Feature: game-loop, Property N: <title>`.

Simulation and Planner tests run under Node with no browser, no DOM and no network (Requirement 18.15).

### Inputs

- **Synthetic_Maze_Arbitrary** (`tests/support/synthetic-maze.ts`): builds a valid `Maze` object directly from fast-check values: a grid of 3 to 7 by 3 to 7 Junctions with spacing 10 to 80 m, random removal of edges while keeping the graph connected, polylines with 0 to 3 bends, parallel Corridors, self-loops, Dead_Ends, Treats placed by the maze-core formula (spacing 12 m), 1 to 3 Power_Ups, Puppy_Start and Den. Junction IDs and Corridor_IDs are shuffled so the array order is random.
- **Event sequences:** arrays of 1 to 600 Ticks, each with 0 to 2 events from `dir` (any of 4), `pause`, `blur`.
- **Real Maze:** `tests/support/gaslamp.ts` loads the Gaslamp Maze (seed 0). Properties 1 to 3, 6, 8 and 11 run a second time on it. Until the preset is fetched, those runs are skipped with a visible skip reason; they are listed in tasks so the skip cannot be forgotten.
- **Oracles** (`tests/support/oracles.ts`): Floyd-Warshall all-pairs distances over `lengthMm`; a position expansion to seed costs; a reference turn choice written straight from Requirement 5.3 and 5.4.

### Unit tests

- Turn choice: 60 degree boundary (59 and 61 degrees), no Corridor within 60 degrees, tie between two Corridors, no buffered press, Dead_End stop, self-loop Junction.
- Treat and Power_Up: 10 and 50 points; the last Treat leads to `stageCleared`; 180 Ticks later the Stage restarts with score and lives kept.
- Catch: three lives to game over; reset positions; Grace of 120 Ticks.
- Frightened: 480 Ticks; second Power_Up restarts; 200-point catch; Den_Wait of 180 Ticks; release.
- High score: no stored value, write then read after a simulated reload (new store, same fake storage), two IDs, failure on read, failure on write, unavailable `localStorage`, junk values.
- HUD high score updates live: a run where the score passes the stored high score shows the new value in the same Tick.
- Planner: unknown references give `PlannerError`; equal Positions give an empty Plan.
- Wolfy reaches a static target on a connected Maze.
- Config: `assertNoTunnelling` for the defaults; the formula `round(1.25 * L / 150)`; clear-time window on the real Maze once present.
- Renderer: every Screen draws the Attribution_Label; frightened Wolfy uses a different path pattern from normal Wolfy; contrast of every palette pair.
- Shell model: focus target per Screen, live-region messages, registry-driven option list, build-failure message.
- Source scan (`tests/source-scan.test.ts`): no `Math.random`, `Date.now`, `new Date`, `performance.now` in `/game/sim` or `/planner`; no `console.` in `/game` or `/planner`; no `fetch(` or `XMLHttpRequest` in `/game`; no `node:` import in `/planner` or `/game/sim`; no source file over 330 lines.
- Manual check: the 60 fps meter (above), a full keyboard-only walkthrough, and a console check during a full round.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection notes: staying on the Maze (a Position is valid) and constant speed (the distance moved is right) fail for different reasons and stay separate. Planner validity and planner optimality stay separate because a valid route need not be shortest. Planner determinism and order independence are one property. High-score round trip and independence are one property; failure tolerance is separate. The awards of 10, 50 and 200 points and the no-double-award rule are merged into one score accounting property. The frightened timer and the frightened catch are separate because they involve different state. Properties 1, 2, 3, 6 and 8 also run on the real Gaslamp Maze.

### Property 1: Movers stay on the Maze

For any Maze from the Synthetic_Maze_Arbitrary or the Gaslamp Maze, and any sequence of Input_Events, in every Tick Woody's and Wolfy's Positions name an existing Corridor with a distance from 0 to its length, or an existing Junction, and their coordinates from `positionToXY` lie on the Corridor polyline.

**Validates: Requirements 4.1, 4.11, 9.5, 9.8, 18.1**

### Property 2: Woody's speed is constant

For any Maze and any sequence of Input_Events, in every playing Tick in which Woody is not stopped, the path distance that Woody travels equals `woodySpeed / tickRate` within 1e-9 m, including Ticks in which he crosses one or more Junctions, and in every Tick of any other Screen his Position is unchanged.

**Validates: Requirements 4.2, 4.3, 4.5, 4.12, 6.3**

### Property 3: Junction turn choice follows the angle rule

For any list of Incidences with unit headings, any Pressed_Direction and any order of the list, the chosen Corridor is the one with the smallest angle to the Pressed_Direction among those at most 60 degrees away, a tie goes to the smaller `(Corridor_ID, end)`, no Corridor is chosen when none qualifies (the press stays buffered), and with no press the Corridor with the least deviation from Woody's Heading is chosen, excluding the Corridor he arrived by unless it is the only one.

**Validates: Requirements 4.6, 4.7, 4.8, 5.3, 5.4, 5.6, 5.16, 18.2**

### Property 4: Opposite press reverses at once

For any Corridor, any distance strictly inside it, any travel direction and any Pressed_Direction, if the press is within 60 degrees of the reverse of Woody's Heading then after the Tick-processing step Woody is on the same Corridor, has moved from the same distance in the opposite direction, and the Input_Buffer holds no press; otherwise his direction is unchanged until the next Junction.

**Validates: Requirements 5.7, 5.8, 5.9, 18.3**

### Property 5: Treat sweep collects exactly the swept Treats

For any Corridor, any travelled interval on it (including one that turns back at a reversal point) and any set of already eaten Treats, the Treats newly eaten are exactly the uneaten Treats whose distance lies in the interval, each adds 10 to the score, and a Treat already eaten is never awarded again.

**Validates: Requirements 6.2, 6.3, 6.4, 6.6, 18.4**

### Property 6: Score accounting

For any Maze and any sequence of Input_Events, the score never decreases, and in every Tick it rises by exactly 10 for each Treat newly eaten, plus 50 for each Power_Up newly taken, plus 200 for each Wolfy catch, and by nothing else; no Treat or Power_Up is awarded twice within one stage start; Wolfy never changes the Treat status.

**Validates: Requirements 6.2, 6.4, 6.5, 8.2, 8.10, 8.11, 12.1, 12.6, 18.4**

### Property 7: Determinism and purity of the Simulation

For any Maze and any sequence of Input_Events per Tick, running the Simulation twice from the same initial state gives identical Game_States after every Tick, and the inputs (previous state, Maze, MazeIndex, events) are unchanged afterwards, even when deeply frozen.

**Validates: Requirements 3.5, 3.7, 3.9, 9.13, 18.12**

### Property 8: Stage clear and restart

For any Maze, once the last Treat is eaten the Screen is `stageCleared`, Woody and Wolfy do not move and no points are awarded for the next 180 Ticks regardless of any key events, and on the 180th Tick the Stage restarts: the score and the lives equal their values at the clear, every Treat and Power_Up is restored, Woody is at the Puppy_Start, Wolfy is at the Den, Frightened_Mode and Den_Wait are cleared, the buffer is empty, and the Screen is `countdown`.

**Validates: Requirements 7.1, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.10, 18.5**

### Property 9: Frightened timer restarts and never stacks

For any Maze, any Tick gap `g` from 0 to 479 between two Power_Up takes, and any moves in between, the Frightened_Timer is 480 Ticks right after the second take (not 480 plus the remainder); after a single take, Wolfy is frightened for exactly 480 Ticks, including Ticks of Den_Wait, and then returns to normal behaviour.

**Validates: Requirements 8.3, 8.4, 8.5, 8.6, 12.5, 18.7**

### Property 10: Normal catch costs one life and resets

For any state in which Wolfy is in normal mode, not in Grace_Period and not in Den_Wait, and Woody and Wolfy are within the catch radius, the next Tick reduces the lives by exactly 1, keeps the score, eaten Treats and taken Power_Ups, ends Frightened_Mode, cancels Den_Wait, and, if lives remain, puts Woody at the Puppy_Start and Wolfy at the Den with an empty buffer and a 2 s Grace_Period after the countdown, otherwise the Screen is `gameOver`; while the Grace_Period or the Den_Wait is active, or Wolfy is frightened, no life is lost.

**Validates: Requirements 11.2, 11.3, 11.5, 11.6, 11.7, 11.8, 11.10, 11.11, 11.13, 11.14, 18.6**

### Property 11: No tunnelling

For any Corridor, any two start distances on it, and any Woody and Wolfy speeds not above the configured speeds, when the two move towards each other each Tick, a catch is reported in the first Tick in which their gap is at most the catch radius, and they never swap sides without a catch being reported.

**Validates: Requirements 11.3, 11.4, 18.6**

### Property 12: Frightened catch scores 200 once

For any state in which Wolfy is frightened, not held, and within the catch radius of Woody, the next Tick adds exactly 200 to the score, sends Wolfy to the Den, ends Frightened_Mode, starts a Den_Wait of 180 Ticks, and reduces the lives by 0; after 180 Ticks Wolfy is released and resumes replanning in frightened mode if a Power_Up restarted the timer meanwhile, otherwise in normal mode.

**Validates: Requirements 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.8, 18.7**

### Property 13: Pause and resume preserve the state

For any playing state, any pause (`pause` or `blur`) followed by any number of paused frames and a resume, the state after resuming equals the state before pausing in every field except `screen`, and the Frightened_Timer, Grace_Period, Den_Wait and Replan timers keep their values.

**Validates: Requirements 5.11, 5.12, 5.13, 5.14**

### Property 14: Wolfy moves continuously and holds when it should

For any Maze and any run, in every Tick Wolfy's path distance moved is at most `stepMetres(speed)` of its current mode, Wolfy stays at the Den while the Grace_Period or the Den_Wait is active, and with a plan that has ended in normal mode Wolfy holds its Position until the next replan.

**Validates: Requirements 9.3, 9.5, 9.6, 9.10, 9.11, 12.4**

### Property 15: Flee rule picks the farthest option

For any Maze, any Wolfy Position (on a Junction or between Junctions) and any Woody Position, the single step returned by `planFlee` has the option score equal to the maximum `dW` among the options of the rule (all Incidences except the one just used, or the two ends of the current Corridor), ties go to the smaller `(Corridor_ID, end)` or Junction_ID, and the result equals an oracle that uses all-pairs distances.

**Validates: Requirements 9.9, 9.12**

### Property 16: Planner plans are valid chains

For any Maze from the Synthetic_Maze_Arbitrary and any start and target Positions (on Junctions, mid-Corridor, on the same Corridor, or equal), `planRoute` returns a Plan whose every step runs along a Corridor that exists in the Maze, whose consecutive steps share a Junction (the end of one is the start of the next), whose first step starts at the start Position and last step ends at the target Position, whose `length` equals the sum of its step lengths within 0.001 m, and which has zero steps and length 0 when start equals target.

**Validates: Requirements 10.4, 10.5, 10.6, 10.10, 10.11, 18.10, 18.13**

### Property 17: Planner plans are shortest

For any Maze and any start and target Positions, the Plan length equals the shortest Path_Length computed by the Floyd-Warshall oracle over the position expansion, within 0.001 m, including the direct route on a shared Corridor and routes that leave a Corridor through either end, and `pathLength` returns the same value as the Plan length.

**Validates: Requirements 10.7, 10.9, 10.11, 18.10, 18.13**

### Property 18: Planner is deterministic and independent of array order

For any Maze and any start and target Positions, calling `planRoute` twice gives equal Plans; for any permutation of the Junction and Corridor arrays of the Maze the Plan is equal; among routes of equal length the Plan has the smallest Corridor_ID sequence; and the Maze is deep-equal to a copy taken before the call.

**Validates: Requirements 10.2, 10.3, 10.8, 10.14, 18.10**

### Property 19: Wolfy reaches a static target

For any connected Maze and any start Position and static target Position, a Wolfy that replans every 60 Ticks and moves at its normal speed arrives at the target in at most `ceil(planLength / stepMetres) + replanCount` Ticks.

**Validates: Requirements 10.13, 18.11**

### Property 20: Unknown references give an error value

For any Maze and any Position that names a Corridor_ID or a Junction that is not in the Maze (or a distance outside the Corridor), the Planner returns a `PlannerError` that names the reference and does not throw.

**Validates: Requirements 10.12**

### Property 21: Junction lookup and headings

For any Maze, every Corridor appears in the Incidence list of each of its end Junctions (twice at one Junction for a self-loop), the lists sum to twice the Corridor count, each list is sorted by `(corridorId, end)`, and every Corridor_End_Heading is a unit vector equal to the direction of the first or reversed last non-zero polyline segment.

**Validates: Requirements 4.6, 5.3, 5.16, 9.12**

### Property 22: Interpolation follows the polyline

For any Corridor polyline and any distance from 0 to its length, the interpolated point lies on the polyline, its distance along the polyline equals the requested distance scaled by `polylineLength / length`, and the distance is monotone along the polyline.

**Validates: Requirements 4.11, 14.16**

### Property 23: High score round trip and independence

For any set of Neighbourhood_IDs and any non-negative integer scores written to a store, a new store over the same storage (a reload) reads the last score written for each ID, a write for one ID leaves every other ID's read unchanged, and an ID with nothing written reads 0.

**Validates: Requirements 2.2, 2.3, 2.6, 2.7, 18.8**

### Property 24: High score store survives storage failure

For any sequence of reads and writes and any point at which the storage starts throwing on `getItem`, on `setItem`, or on access to `localStorage` itself, no operation throws, and every read returns the last value written in the session (or 0 if none), for every ID, from the moment of failure; any stored value that is not a non-negative integer reads as 0.

**Validates: Requirements 2.8, 2.9, 2.10, 2.11, 2.12, 18.8**

### Property 25: Live high score

For any Maze, any initial high score and any run, in every Tick `highScore` equals the maximum of the initial high score and every score so far, never lower than the score, an Effect is emitted in each Tick in which it rises with the new value, and `highScore` shown at game over is at least the final score.

**Validates: Requirements 2.4, 2.5, 3.10, 13.7, 18.9**

### Property 26: Fixed timestep accumulation

For any list of frame times (each from 0 to 1000 ms) and any way of splitting the same total into frames, the number of Ticks run equals the floor of the clamped total divided by the Tick duration, with each frame clamped to 250 ms first, so the Tick count per real second is the same at 60 Hz and 144 Hz, and the leftover accumulator is from 0 up to one Tick duration.

**Validates: Requirements 3.1, 3.2, 3.3**

### Property 27: Maze fits the Canvas

For any Maze extent and any Canvas size larger than the margins, every Junction and polyline point maps inside the Canvas within the margin, the aspect ratio of the Maze is unchanged, and resizing changes only the transform.

**Validates: Requirements 14.2, 14.3**

### Property 28: Attribution on every Screen

For any Screen (start, countdown, playing, paused, stageCleared, gameOver) and any Game_State of that Screen, drawing it into the recording context calls `fillText` with `© OpenStreetMap contributors`, and the Game_State is deep-equal to its copy afterwards.

**Validates: Requirements 3.4, 14.12, 18.17**
