# Design Document

## Overview

Four monsters (Wolfy, Drac, Mummie, Franky) hunt Woody. Each has its own deterministic Personality in the shared `/planner`. The same `planMonster` function runs in the browser and behind an MCP server in `/mcp-server`. The browser calls the server once per monster per Beat. A Server_Plan that arrives in time is the plan that is applied, but only after the Local_Plan from the same snapshot has verified it, so a dead, slow or lying server leaves every Game_State identical (Q13, Forest to confirm). Pitch wording: "the monsters plan through an MCP server, and the same planner runs locally as a verified offline fallback, so the game is deterministic and works offline."

Design decisions in one place:

- **One planner API.** `planMonster(personality, index, self, world, labels?)` returns `Result<MonsterPlan, PlannerError>`. One module per Personality. The Simulation calls only this function for pathfinding.
- **Plan one beat ahead.** The plan used in Beat k+1 is computed from the World_Snapshot S_k taken at the start of Beat k. Each monster's start in that snapshot is its *predicted* Position at the end of Beat k, computed by the same pure movement function the Simulation uses, so the plan joins the monster's real Position at Beat k+1 without a jump (Q7). If the monster's actual Position differs at Beat k+1 (for example after a mode change), the plan is rejected and the Local_Plan is computed from the current state at once.
- **Simulation takes plans as data.** `step(state, ctx, events, beatPlans?)` receives applied plans like it receives input events. It does no network call and reads no clock. Off-beat events (release, Power_Up, mode end, reset) are planned inside the Simulation by calling `planMonster` locally.
- **Source stays out of Game_State.** Plan_Source (`server` or `local`) lives in the Coordinator at the edge. If it were in Game_State, requirement 11.7 (equal states with the server on, off and slow) could not hold.
- **Browser stays light.** The browser calls the server with plain `fetch` and JSON-RPC. It never imports the MCP SDK, so the SDK stays out of the bundle (requirements 7.12, 17.3).
- **Render budget.** Each monster is built from at most four merged meshes per visible form, and the ground discs stay one instanced mesh. A baseline measurement comes first (Q15) and a contingency is named in Rendering.

All 16 questions are resolved (see the table Resolved questions at the end). Only Q2 (Franky and Drac design) and Q13 (server role) are marked **Forest to confirm**. The Charge_Boost is 1.1, not the 1.25 of the answers file, so Franky stays below Woody's speed.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    Loop[game-loop / app] -->|beat start| Coord[Coordinator]
    Coord -->|snapshot + predicted starts| Local[planMonster local]
    Coord -->|plan_move fetch, 600 ms| Client[McpClient]
    Coord -->|BeatPlans as data| Sim[step]
    Sim -->|off-beat| Local
    Sim --> State[(GameState)]
    State --> Bubbles[Bubble model + layer]
    Coord --> Badge[Badge model + element]
    State --> R3[Renderer 3D / 2D]
  end
  Client -- "JSON-RPC over HTTP" --> Http[mcp-server http]
  Http --> Tools[tools: list_monsters, plan_move, describe_maze]
  Stdio[Kiro / stdio] --> Tools
  Tools --> Planner[/planner planMonster/]
  Local --> Planner
  Tools --> Node[maze/node.ts presets]
```

### Beat timeline

```mermaid
sequenceDiagram
  participant L as Loop
  participant C as Coordinator
  participant S as Server
  participant M as Sim
  Note over L,M: Beat k starts (phase 0)
  L->>C: onBeatStart(state)
  C->>M: plans chosen during beat k-1 (BeatPlans for k)
  M-->>C: applyPlans on a copy, then predict 60 ticks ahead
  C->>C: build S_k, Local_Plan per released monster
  C->>S: plan_move per monster (one in flight each)
  S-->>C: Server_Plan (kept if within 600 ms and equal)
  L->>M: step(state, events, BeatPlans for k)
  Note over L,M: Beat k+1 starts; chosen plans from S_k are applied
```

### Module layout (no file over about 300 lines)

| Area | New or changed file | Role |
|---|---|---|
| `/planner` | `monster-types.ts` | `MonsterName`, `Personality`, `MonsterView`, `WorldSnapshot`, `PlannerParams`, `MonsterPlan` |
| | `plan-monster.ts` | `planMonster`: validates references, dispatches by Personality, handles frightened |
| | `personality-wolfy.ts`, `personality-drac.ts`, `personality-mummie.ts`, `personality-franky.ts` | One module per Personality, each returns a destination and an Intent kind |
| | `woody-ahead.ts` | Woody's next Junction and the point 60 m ahead |
| | `intent.ts` | Fixed Intent templates, 40-character limit |
| | `labels.ts`, `labels-build.ts` | Junction_Label lookup type, `labelFor`, and the pure `buildJunctionLabels` (Q1; not in `maze-core`) |
| | `prng.ts` | Seeded `mulberry32` and `hashSeed` (planner-local; the planner may not import from `/game`) |
| | `plan-equal.ts` | `monsterPlansEqual`, strict deep equality |
| | `types.ts` (edit) | Add `PlannerError` kind `invalid-snapshot` |
| `/mcp-server` | `tools.ts` | Tool definitions, zod input schemas, handlers (pure functions of input and a preset loader) |
| | `server.ts` | `createServer(deps)`: registers tools on an SDK `McpServer` |
| | `stdio.ts`, `http.ts` | Entry points for the two transports |
| | `config.ts` | `parsePort`, `parseHost`, `parseOrigin`, `readConfig(env)` (pure) |
| | `cors.ts` | `corsHeaders(requestOrigin, allowed)` (pure) |
| | `presets.ts` | Loads cached presets by Neighbourhood_ID through `maze/node.ts`, caches the built index |
| `/game/sim` | `monster-state.ts` | `MonsterState`, `startingMonsters`, release helpers |
| | `monsters.ts` | `advanceMonster`, `moveAlongPlan`, speeds (replaces `wolfy.ts`) |
| | `apply-plans.ts` | `applyBeatPlans`, `planOffBeat`, Plan_Change detection |
| | `snapshot.ts` | `buildSnapshot(state, ctx, startOverrides)` shared by Simulation and Coordinator |
| | `trail.ts` | `recordTrail` (Woody_Trail) |
| | `catches.ts` | Per-monster catch and Catch_Chain (split from `screens.ts`) |
| | `state.ts`, `step.ts`, `screens.ts`, `catch.ts` (edit) | Four monsters, beat, release clock, chain |
| `/game/agents` | `beat-plans.ts` | Pure: `predictStarts`, `chooseSource` |
| | `coordinator.ts` | Edge object: pending plans, in-flight requests, clock, sources |
| | `mcp-client.ts` | `fetch` JSON-RPC call with `AbortController`, response validation |
| | `badge-model.ts`, `badge.ts` | Pure badge text and style; DOM element |
| | `bubble-model.ts`, `bubble-layer.ts` | Pure bubble list, clamp; DOM layer |
| `/game/render3d` | `monster-parts.ts` (shared types), `monster-drac.ts`, `monster-mummie.ts`, `monster-franky.ts` | Part lists per form |
| | `monster-rigs.ts` | Builds and updates four rigs (replaces the Wolfy rig in `actor-meshes.ts`) |
| | `actors.ts`, `scene.ts` (edit) | Generalised form, material, scale, disc colour |
| `/game/render` | `monster-sprites.ts`, `palette.ts`, `renderer.ts` (edit) | 2D sprites; `monsterAnchors` on the Renderer interface |
| Repo root | `.kiro/settings/mcp.json`, `.env.example`, `package.json` | Kiro config, env entries, scripts and pinned dependencies |

`scripts/` is untouched except `check-bundle` keeps its current job. The browser import graph reaches `/planner`, `/game/**` and `/maze` browser modules only. `/mcp-server` and `maze/node.ts` are never imported from `game/`.

## Components and Interfaces

### Planner types (`/planner/monster-types.ts`)

```ts
export type MonsterName = "wolfy" | "drac" | "mummie" | "franky";
export const MONSTER_ORDER: readonly MonsterName[] = ["wolfy", "drac", "mummie", "franky"];
export type Personality = "scentTracker" | "interceptor" | "ambusher" | "wandererCharger";
export const PERSONALITY_OF: Record<MonsterName, Personality> = {
  wolfy: "scentTracker", drac: "interceptor", mummie: "ambusher", franky: "wandererCharger",
};

export type PlannerParams = {
  chargeRange: number;      // metres, default 120
  chargeStopRange: number;  // metres, default 180 = 1.5 x chargeRange (hysteresis, Q9)
  lookAhead: number;        // metres, default 60 (Drac, Q9)
  trailReach: number;       // metres, default 8: a trail point within this path length counts as reached (Wolfy, Q9)
  wanderEpochBeats: number; // default 6
};

export type MonsterView = {
  name: MonsterName;
  pos: Position;            // for the monster being planned: its predicted start
  mode: "normal" | "frightened";
  charging: boolean;        // Franky only; false for the others
  last: Traversal | null;
  released: boolean;
};

export type WorldSnapshot = {
  neighbourhoodId: string;
  seed: number;
  beatIndex: number;
  woody: { pos: Position; dir: 1 | -1; heading: Vec };
  trail: readonly Position[];     // oldest first
  monsters: readonly MonsterView[]; // all four, in MONSTER_ORDER
  params: PlannerParams;
};

export type IntentKind =
  | "following" | "cutting" | "blocking" | "wandering" | "charging" | "fleeing";

export type MonsterPlan = {
  plan: Plan;
  destination: Position;
  mode: "normal" | "frightened"; // the mode the plan was made for
  charging: boolean;
  intentKind: IntentKind;
  intent: string;                // at most 40 characters
};

export type LabelLookup = ReadonlyMap<number, string>; // Junction_ID -> label
```

`WorldSnapshot` is plain JSON. The MCP `plan_move` input is the same shape plus the monster name, so the server path and the local path receive identical data.

### `planMonster`

```ts
export function planMonster(
  personality: Personality,
  index: MazeIndex,
  self: MonsterView,
  world: WorldSnapshot,
  labels?: LabelLookup,
): Result<MonsterPlan, PlannerError>;
```

Algorithm:

1. Validate that `self.pos`, `world.woody.pos`, every trail entry and every monster Position resolve in `index`. A bad reference returns `unknown-junction`, `unknown-corridor` or `distance-out-of-range` (existing kinds) or `invalid-snapshot` for structural faults (missing monsters, non-finite numbers). Nothing throws.
2. If `self.mode === "frightened"`: `planFlee(index, self.pos, world.woody.pos, self.last)`, intent kind `fleeing`, for all four Personalities (6.1).
3. Otherwise call the Personality module, which returns `{ target: Position, intentKind, charging }`.
4. `planRoute(index, self.pos, target)` gives the shortest route. Its tie-break by Corridor_ID is already `game-loop` 10.8 inside `planRoute`.
5. Build `MonsterPlan` with `intent = renderIntent(intentKind, labelFor(labels, junctionAt(target)))`.

No module reads a clock, `Math.random` or the DOM. Inputs are never mutated: Personality modules only read, and results are fresh objects.

### Personalities

**Wolfy, Scent_Tracker** (`personality-wolfy.ts`). Target is the first entry of `world.trail`, oldest first, whose `pathLength` from `self.pos` is greater than `trailReach` (8 m): the oldest point still ahead on the path (Q9). If no entry qualifies, or the trail is empty, the target is `world.woody.pos`. This covers 2.1, 2.2 and 2.4. The trail is recorded by the Simulation: Woody's Position is appended on every 15th Tick of the playing Screen (every 0.25 s), capped at the last 8 entries (2 s, about 100 m at 50 m/s). It is cleared on every reset.

**Drac, Interceptor** (`personality-drac.ts`, helper `woody-ahead.ts`). If `heading` is the zero vector the target is Woody's Position (3.2). Otherwise `nextJunctionAhead(index, woody)` gives J1: on a Corridor it is the end Junction in Woody's direction (`dir === 1` is `corridor.to`), at a Junction it is the Junction itself. Let d1 be the distance from Woody to J1. When d1 is at most `lookAhead` (60 m, Q9), the target is J1. When d1 is greater, the target is the Position `lookAhead` metres from Woody along his current Corridor in his direction of travel (a Corridor Position, always on the same Corridor because d1 > 60 m), which is nearer to Woody than J1 (3.1). The Intent label for a Corridor-Position target is the label of J1. There is no multi-block walk.

**Mummie, Ambusher** (`personality-mummie.ts`). Let N be Woody's next Junction (as above). Candidates are the Junctions adjacent to N except the one Woody comes from. For each candidate c the score is `min over other released monsters m of pathLength(m.pos, c)`; `distancesFrom` is run once per other monster, so at most three runs per call. The target is the candidate with the greatest score; ties go to the smaller Junction_ID (4.2). If there are no candidates (N is a Dead_End side) the target is N (4.3). If no other monster is released, all scores are equal and the smaller Junction_ID wins; this cannot occur in play because Mummie leaves the Den after Wolfy and Drac. "Farthest from the other monsters" is read as greatest distance to the nearest other monster (Q9).

**Franky, Wanderer_Charger** (`personality-franky.ts`). Let D be `pathLength(self.pos, woody.pos)`. Franky charges when `D <= chargeRange`, or when `self.charging` is true and `D <= chargeStopRange` (180 m, 1.5 x `chargeRange`: hysteresis, Q9). While charging the target is Woody's Position (5.3). Otherwise the target is a wander Junction: epoch `e = floor(beatIndex / wanderEpochBeats)`; generator `mulberry32(hashSeed(seed, e, nameCode("franky")))` draws a Junction from `index` Junction list sorted by id; up to 8 draws are skipped when the draw equals Franky's current Junction or is unreachable. The target stays the same for `wanderEpochBeats` (6) beats, so Franky does not zig-zag at the Beat rate (5.1, 5.2). Franky wanders again when Woody is farther than `chargeStopRange`. The Simulation reads `monsterPlan.charging` into `MonsterState.charging`, which the next snapshot carries.

### Intents (`intent.ts`)

Fixed templates, each at most 40 characters including the label:

| Kind | Template | Example |
|---|---|---|
| following | `tracking scent to {L}` | tracking scent to Market St |
| cutting | `cutting you off at {L}` | cutting you off at 5th Ave & Market |
| blocking | `blocking the way at {L}` | blocking the way at 5th Ave & Market |
| wandering | `wandering the streets` | |
| charging | `charging at you` | |
| fleeing | `running away!` | |

`{L}` is the Junction_Label. When the full text exceeds 40 characters, the label is shortened by `shortenLabel` (drop `Street`→`St`, `Avenue`→`Ave`, then truncate with `…`) until the line fits; the fixed part alone is at most 29 characters, so a fit is always possible. With no label, `{L}` is `the next junction` (6.6). The function is pure and takes no randomness.

### Junction labels (`labels.ts`, `labels-build.ts`, Q1)

The built Maze carries no street names, and `maze-core` stays unchanged. `LabelLookup` is an optional extra input of `planMonster`. The pure `buildJunctionLabels(maze, namedWays)` lives in `/planner`, not in `maze-core`, and derives it from a list of `{ name, points }` taken from the preset's OSM `name` tags. For each Junction it collects the distinct names of named ways with a point within 12 m and sorts them alphabetically. The label is `A & B` (the first two names) for two or more names, `A` for exactly one name, and no entry (so `the next junction`) for none. The preset's names are exported by a derived data file next to the preset (`maze/presets/<id>.names.json`) produced by a small script; the browser imports it and the server loads it through `maze/node.ts`. `describe_maze` returns street names from the same file or an empty list. Intents use the labels (the demo moment: "cutting you off at 5th Ave & Market St").

### Simulation changes (`/game/sim`)

```ts
export type MonsterState = {
  name: MonsterName;
  pos: Position;
  plan: readonly Traversal[];
  last: Traversal | null;
  mode: "normal" | "frightened";
  charging: boolean;
  denWait: number;            // ticks, 0 when not waiting
  released: boolean;          // false while held by the Release_Clock or Den_Wait
  frightenOnRelease: boolean; // Power_Up taken during Den_Wait (Q4)
  destKey: string | null;     // key of the applied plan's destination, for Plan_Change
  intent: string;             // last applied Intent ("" before the first plan)
  intentSeq: number;          // +1 on each Plan_Change; the bubble layer watches this
};

// GameState changes
monsters: readonly MonsterState[];  // replaces `wolfy`; MONSTER_ORDER
beat: { index: number; phase: number };  // phase counts Ticks 0..59 while the Screen is playing
chain: number;                      // next Catch_Chain step 0..3
releaseClock: number;               // Ticks since Grace ended; reset by reset and restart
woody.trail: readonly Position[];   // Woody_Trail
// Timers: `denWait` and `replan` are removed; `grace`, `frightened`, `countdown`, `stageClear` stay.
```

`step(state, ctx, events, beatPlans?)` keeps the existing order (events, held Screens, countdown, stage cleared, playing, high-score finalize, tick + 1). In `playing`:

1. Woody advances and sweeps (unchanged), the trail is updated, and a Power_Up sets every monster that is not in Den_Wait to `frightened` (Den_Wait monsters get `frightenOnRelease = true`), sets `frightened` to 8 s and `chain = 0`, and plans each affected released monster off-beat.
2. `applyBeatPlans` runs when `beat.phase === 0` and `beatPlans` is present with `beatPlans.beatIndex === state.beat.index` and `beatPlans.resetEpoch === state.resetEpoch`. For each released monster with a plan, the plan is applied only if `plan.steps[0]` starts at the monster's current Position and `plan.mode === monster.mode`. Otherwise the monster takes the off-beat Local_Plan (`planOffBeat`). A monster with no plan and no earlier plan stays where it is (11.11).
3. The release step: the `releaseClock` counts Ticks once `timers.grace` is 0 (Q3), so Wolfy leaves at once and the others follow at the Release_Interval. Monster i is released when `releaseClock >= i * ticks(releaseInterval)` and `denWait === 0`. A release plans off-beat at once from the Den, with no server call (Q6). Held monsters keep `pos = den Junction`.
4. Every released monster moves with `moveAlongPlan` at its own speed. A frightened monster whose plan runs out plans a new flee step locally at once (the existing behaviour), still through `planMonster`.
5. Catch pass (below), then timers: `grace`, `frightened`, each monster's `denWait`, `releaseClock`, `beat`. When `frightened` reaches 0 every frightened monster returns to normal mode and plans off-beat.

**Plan_Change.** When a plan is applied, `destKey = destination.kind === "junction" ? "j"+id : "c"+corridorId+"@"+distance`. If it differs from the stored `destKey`, `intent` is replaced and `intentSeq` increases (13.1). Equal destinations keep the old values.

**Speeds** (`config.ts`):

| Monster and mode | Speed (m/s, Woody = 50) |
|---|---|
| Wolfy, Drac, Franky normal | `woodySpeed × wolfySpeedRatio` = 45 |
| Mummie normal | `45 × mummieSpeedRatio (0.8)` = 36 |
| Franky charging | `45 × chargeBoost` with `chargeBoost = 1.1` = 49.5 (Q9; the answers file's 1.25 would give 56.25, above Woody) |
| Any monster frightened | `woodySpeed × 0.5` = 25 (Q16) |

49.5 is below Woody's 50, so Franky's charge never outruns him. `assertNoTunnelling` is updated to use the fastest monster speed.

**Catch pass** (`catches.ts`). Released monsters within `catchRadius` (existing `isCatch`) are split into frightened and normal.

- If any frightened monster is caught, each is handled in monster order: add `config.points.catchChain[min(chain, 3)]`, `chain += 1` (so it stays at 1600 after the fourth catch, 10.3), send it to the Den in normal mode, `denWait = ticks(3 s)`, `plan = []`. No life is lost in that Tick even if a normal monster is also in range (Q5).
- Otherwise, if one or more normal monsters are in range, `loseLife` runs once (10.8): lives − 1, all four monsters reset to the Den and unreleased, `releaseClock = 0`, `chain = 0`, frightened cleared, countdown restarted.
- A held monster (not released) is never tested (10.10).

When Den_Wait ends for a monster, it is released in `frightened` mode if `frightenOnRelease` is set and the Frightened_Timer still runs, otherwise in `normal` mode (Q4). The Catch_Chain values come from `config.points.catchChain = [200, 400, 800, 1600]` (10.12).

**Determinism.** `step` is a function of `(state, ctx, events, beatPlans)`. Nothing in it reads a clock, storage, DOM or network. Seeds reach `planMonster` through `ctx.maze.seed`.

### Coordinator and plan selection (`/game/agents`)

Pure helpers in `beat-plans.ts`:

```ts
export type Source = "server" | "local";

/** Predicted Position and last Traversal of each released monster after one Beat. */
export function predictStarts(state: GameState, ctx: SimContext): readonly MonsterView[];

/** Returns the server plan when it is in time and equals the local plan (Q13); otherwise the local plan. */
export function chooseSource(
  local: MonsterPlan,
  server: { plan: MonsterPlan; arrivedMs: number } | null,
  deadlineMs: number,
): { plan: MonsterPlan; source: Source; mismatch: boolean };
```

`chooseSource` returns `source: "server"` and the server plan only when a server result exists, `arrivedMs <= deadlineMs` and `monsterPlansEqual(local, server.plan)` (so the applied plan is the server plan and equals the verifying local plan). Otherwise it returns `source: "local"` and the local plan. `mismatch` is true when an in-time server result differs; that is a bug, the local plan is used and the Dev_Build warning is written (11.5). A late result is ignored (11.4).

`predictStarts` applies the current `beatPlans` to a copy with `applyBeatPlans`, then calls the same `moveAlongPlan` 60 times per monster at its speed for its current mode. It uses no planner. The Simulation uses the same `moveAlongPlan`, so a monster that is not interrupted is exactly at the predicted Position at the start of the next Beat.

`coordinator.ts` is the only stateful part of the feature:

```ts
export type Coordinator = {
  /** Call before step() on every Tick. Returns plans to apply on this Tick, or undefined. */
  onTick(state: GameState): BeatPlans | undefined;
  lastSources(): readonly (Source | null)[];   // for the badge
  dispose(): void;
};
export function createCoordinator(deps: {
  ctx: SimContext; labels?: LabelLookup; client: McpClient | null;
  now: () => number; isDev: boolean; warn: (line: string) => void;
}): Coordinator;
```

`onTick` acts only when `state.screen === "playing"` and `state.beat.phase === 0`. It (1) returns the plans stored for this Beat, (2) builds S_k with `buildSnapshot` from the state after applying them, (3) computes a Local_Plan for each released monster from its predicted start, (4) when `client` is set, sends one `plan_move` per monster unless one is still in flight, and (5) stores the results as `pending[k+1]` when the responses settle or the deadline passes. Pending entries and late responses are discarded when `resetEpoch` changes. `now` is injected, so tests use a fake clock, and the Simulation never sees it. `console.warn` is called once per mismatch, in a Dev_Build only, with the monster name and Beat_Index (`Plan mismatch: drac beat 12`).

`mcp-client.ts` posts `{"jsonrpc":"2.0","id":n,"method":"tools/call","params":{"name":"plan_move","arguments":{...}}}` to `VITE_MCP_URL` with headers `content-type: application/json` and `accept: application/json, text/event-stream`, using an `AbortController` aborted at the deadline. It validates the response shape (steps array, finite numbers, intent string) and returns `null` for any failure, so the Game never sees an exception (11.9). With `VITE_MCP_URL` unset, `createCoordinator` gets `client: null` and no request is ever made (11.12).

### MCP server

Built on the official MCP TypeScript SDK (exact version pinned at implementation time after `npm view`; the current stable v1 line with `McpServer`, `registerTool` and `StreamableHTTPServerTransport`). The input schemas use `zod`, pinned to the exact version the SDK requires.

| Tool | Input | Output |
|---|---|---|
| `list_monsters` | none | four `{ name, personality, description }` |
| `plan_move` | `{ monster, snapshot, self }` (the `WorldSnapshot` shape and a `MonsterView`) | `{ plan, destination, mode, charging, intentKind, intent }` as structured content and as a JSON text block |
| `describe_maze` | `{ neighbourhoodId }` | `{ junctions, corridors, streetNames }` |

`tools.ts` holds each handler as a pure function `(input, deps) => ToolResult`, so tests call it without a transport. `plan_move` loads the Maze by Neighbourhood_ID, builds (and caches) the `MazeIndex`, then calls `planMonster(PERSONALITY_OF[monster], index, self, snapshot, labels)`. Unknown monster or Neighbourhood_ID returns `{ isError: true, content: [{ type: "text", text: "unknown monster: x" }] }`. A zod failure returns an error that names the field path. A `PlannerError` returns an error carrying `error.kind`. No handler throws, and the server keeps running (7.7 to 7.9). The code that computes a plan contains no clock or `Math.random` (7.11).

**Transports.** `npm run mcp` runs `tsx mcp-server/stdio.ts` (stdio). `npm run mcp:http` runs `tsx mcp-server/http.ts`. On stdio, logging goes through `console.error` only; nothing else writes to stdout (8.4). The HTTP entry uses `node:http`, binds `MCP_HOST` (default `127.0.0.1`, Q12) on `MCP_PORT` (default 8787), serves `POST /mcp` with `StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })` created per request (stateless, 8.5), and returns 405 for other methods and 404 for other paths.

**CORS** (`cors.ts`):

```ts
export function corsHeaders(requestOrigin: string | undefined, allowed: string): Record<string, string>;
// requestOrigin === allowed  -> { "Access-Control-Allow-Origin": allowed, "Vary": "Origin",
//                                 "Access-Control-Allow-Methods": "POST, OPTIONS",
//                                 "Access-Control-Allow-Headers": "content-type, accept, mcp-protocol-version" }
// otherwise                   -> {}  (header omitted, 8.9)
```

A preflight `OPTIONS` from the allowed origin gets status 204, those headers and no body (8.8). A request with no `Origin` header (Kiro, curl, tests) is served and gets no CORS header.

**Configuration** (`config.ts`): `parsePort(value)` returns the default 8787 for `undefined`, the integer for a string of digits in 1 to 65535, and an error otherwise. The HTTP entry prints `MCP_PORT must be an integer from 1 to 65535` to standard error and exits with code 1 on error (8.10). `MCP_CORS_ORIGIN` defaults to `http://localhost:5173`. `parseHost(value)` returns `127.0.0.1` for `undefined` or an empty string and the trimmed value otherwise. A container that must publish the port sets `MCP_HOST=0.0.0.0`; the default stays loopback. `.env.example` gains `MCP_PORT=8787`, `MCP_HOST=127.0.0.1`, `MCP_CORS_ORIGIN=http://localhost:5173` and `VITE_MCP_URL=` (empty means off; the commented example is `http://localhost:8787/mcp`), each with a one-line comment. A stable test string follows the existing `env-example.test.ts` style.

**Kiro config** (`.kiro/settings/mcp.json`):

```json
{
  "mcpServers": {
    "monster-agents": {
      "command": "npm",
      "args": ["run", "--silent", "mcp"],
      "env": {}
    }
  }
}
```

`npm` resolves on all three OSs (Windows resolves `npm.cmd`), uses no absolute path, no shell syntax and no secret. `--silent` keeps npm's banner off stdout so the stdio stream carries only protocol messages. If the Windows launcher in Kiro cannot start `npm` directly, the task falls back to `"command": "npx", "args": ["tsx", "mcp-server/stdio.ts"]`, which has the same properties.

### Agents badge (`badge-model.ts`, `badge.ts`)

```ts
export type BadgeView = { text: "Agents: MCP" | "Agents: local"; tone: "green" | "amber"; label: string };
export function badgeView(args: { urlSet: boolean; sources: readonly (Source | null)[] }): BadgeView;
```

The text is `Agents: MCP` only when `urlSet` is true, `sources` is non-empty, and every released monster's source is `server` (Q8). Otherwise it is `Agents: local`. "No Beat applied yet" is the empty or all-null list (12.5). `tone` follows the text, and the text carries the state, so colour is never the only signal (12.6). The element is a plain `<span id="agents-badge">`, with no `role="status"` so it stays out of the live region, and its `aria-label` is set to `Agents: MCP, monsters plan through the server` or `Agents: local, monsters plan in the browser` (12.9). Colours are chosen from the palette so text on background is at least 4.5:1 (dark text on pale green `#a8f0b8`, dark text on amber `#ffcf70`), checked by `contrastRatio`.

Position: absolutely placed in `.stage` inside the HUD band, in the second row, right of the centre timer text and left of the lives hearts. `badgeRect(canvas)` in `layout` returns the CSS rectangle, and `hudRects(canvas)` returns the rectangles of score, high score, stage name, timers and lives drawn by `hud.ts`. A test asserts no overlap and full visibility at 1280×720, 1920×1080 and 1080×1729 (12.8). The badge is shown only while the Screen is `playing` or `paused`.

### Intent bubbles (`bubble-model.ts`, `bubble-layer.ts`)

```ts
export type BubbleView = {
  monster: MonsterName; text: string; x: number; y: number; // clamped CSS px, bubble centre
  ticksLeft: number;
};
export type BubbleModel = { seen: readonly number[]; shown: readonly (BubbleView | null)[] };
export function updateBubbles(
  model: BubbleModel, state: GameState, anchors: readonly (Anchor | null)[], canvas: CanvasSize,
): BubbleModel;
export function clampBubble(anchor: Anchor, bubble: { w: number; h: number }, canvas: CanvasSize): Anchor;
```

For each monster, when `state.monsters[i].intentSeq` differs from `model.seen[i]` and the Screen is `playing`, a bubble with `ticksLeft = 90` replaces any bubble of that monster (13.1, 13.2). Each update reduces `ticksLeft` by the Ticks elapsed. When the Screen is not `playing` all bubbles clear (13.8). `clampBubble` moves the bubble inside `[margin, canvas − margin]` on both axes so the whole bubble stays visible (13.6). The model reads Game_State and writes nothing to it (13.11).

`Anchor` comes from a new method on the Renderer interface, `monsterAnchors(state, alpha): readonly (Anchor | null)[]`. Renderer_3D projects the monster's head point (model height above the interpolated ground position) with `projectToCanvas`; Renderer_2D uses `toScreen` and the sprite radius. `null` means behind the camera or off screen.

`bubble-layer.ts` owns `<div id="bubble-layer" aria-hidden="true">` stacked above the canvas with `pointer-events: none`, one reusable `<div class="bubble">` per monster updated in place (no per-frame element creation). Text is 12 px or larger (13 px chosen), the border uses the monster's disc colour, the background is dark `rgba(26, 11, 46, 0.88)` with bone-white text (contrast far above 4.5:1). With Reduce_Motion on, bubbles appear and disappear by toggling `hidden`, with no transition (13.7). The layer is outside `#live-region` and `aria-hidden` (13.10).

### Rendering

**Renderer_3D.** `monster-rigs.ts` replaces the single Wolfy rig by `MonsterRig[4]`. A rig holds one group per form (`active`, `frightened`, `den`), each with at most four merged meshes (body, dark, accent, glow eyes), and an inner group scaled to the monster's model height. Only the visible form counts for draw calls. All geometry, materials and matrices are built once; the update path writes to existing objects only (14.12), as `applyWolfyForm` does today. The monster form function generalises `wolfyForm` to `monsterForm(state, i, config)` with the same four forms and the same flash and Reduce_Motion rules (14.6 to 14.8).

Designs (original, built from `box`, `sphere`, `cone`, `cylinder` parts, authored in the same unit style as the Wolfy lists and scaled by `heightOf`):

| Monster | Active form | Frightened | Den |
|---|---|---|---|
| Wolfy | existing hunched wolf | existing squashed form | existing curled form |
| Drac | tall, narrow body, pale oval face under a hood (a dark cone over the head), wide hooded cape (flat wedge boxes behind the body), two small fangs, lime glow eyes; no collar | shrunk, cape wrapped to the body, hood drooping | folded cape cocoon, low box |
| Mummie | rounded, slightly leaning body made of stacked wide discs (cylinders) in pale beige with a slightly offset dark band, one arm stub out front, lime glow eyes in a dark face gap | rounded bandage ball, one loose strip hanging | flat, wrapped lump |
| Franky | patchwork body of mismatched limb blocks (one arm block longer and a different size from the other, legs of unequal width), visible stitch seams drawn as thin dark boxes across the torso and limbs, a rounded (not flat-topped) head with an off-centre seam, a small glowing electric-blue spark (emissive sphere) at the chest, lime glow eyes | slumped, blocks askew, spark dimmed | seated block, head down |

**IP review (Q2, Forest to confirm).** Franky has no green skin, no neck bolts and no flat-top head. His read comes from mismatched limb blocks, stitch seams and the electric-blue chest spark. Drac keeps the cape, which is a folklore element, but has a hooded cape and a pale face, with no widow's-peak hairline and no stand-up collar. Mummie's bandage wraps are folklore and stay. The review of 14.10 is a task that compares each part list against these rules and scans part names and strings for `bolt`, `electrode`, `collar` and the forbidden names of the IP rules. The result is recorded in a comment block at the top of each model file and summarised here.

**Colours (Q10).** Disc and sprite colours: Wolfy red `#ff4040` (the existing `WOLFY_DISC_COLOUR` in `render3d/readability.ts`; the answers file names `#e04848` as "existing", but the code and the approved `render-3d-readability` spec use `#ff4040`, so the existing value is kept), Drac violet `#a35cff`, Mummie sand yellow `#e8c547`, Franky electric blue `#3f7bff`. Woody `#fff1d6` and the frightened teal `#7fe0d0` stay. Lime `#b6ff3c` stays reserved for eyes. A test checks pairwise colour distance (CIE76 ΔE of at least 25) among the four disc colours, Woody's `#fff1d6` and the frightened teal `#7fe0d0` (14.4). If a pair is too close (the violet and the blue are the nearest pair), the colour is adjusted within its own hue family until the test passes, and the final value is recorded in `readability.ts`.

**Size.** Each monster has a model height (Wolfy 22 m, Drac 24 m, Mummie 20 m, Franky 24 m) and a footprint width taken from the body part's z size, exactly as `footprintDiameter` does now. `actorFactor` from `render-3d-readability` scales each monster so its on-screen height is at least 28 CSS px, or at least 24 where the Actor_Footprint_Cap binds (14.5). Ground discs use slots 1 to 4 in the existing instanced mesh (Woody at slot 0), so draw calls from discs stay one.

**Budget.** The Frame_Budget is 40 draw calls and 120,000 triangles on Gaslamp. This design allots each monster at most 4 draw calls and 1,500 triangles in its visible form, so four monsters use at most 16 draw calls and 6,000 triangles; Wolfy already uses 3 of those. The task list starts by recording the current Gaslamp count from `scene-budget.test.ts`; if the new total would exceed 40, the contingency is to merge the accent parts into the body mesh using a vertex-colour attribute (extending `mergeGeometries` with a `color` attribute and using one `MeshStandardMaterial({ vertexColors: true })`), which cuts each monster to 2 draw calls (body, eyes). Raising the budget is not an option here (Q15).

**Renderer_2D.** `monster-sprites.ts` draws four original vector sprites with canvas path calls and no image: Wolfy (existing `drawWolfy`), Drac (hood triangle over a pale circle face, wedge cape), Mummie (rounded body with two horizontal bandage lines), Franky (rounded head, two unequal limb blocks, a zig-zag seam line and a small blue spark dot at the chest). Each sprite is drawn in its disc colour, so the existing Wolfy sprite colour (`palette.wolfy`) changes to the disc red `#ff4040` and the 2D tests that assert it are updated. A frightened sprite uses the existing frightened colour and a wavy lower edge. A waiting monster is drawn small with a dotted outline. Reduce_Motion draws everything without wobble. All other drawing is unchanged (15.8).

## Data Models

- **Wire format of `plan_move` input.** `{ monster: MonsterName, self: MonsterView, snapshot: WorldSnapshot }`. Positions are `{kind:"junction", junctionId}` or `{kind:"corridor", corridorId, distance}`. Numbers are IEEE doubles written by `JSON.stringify` (shortest round-trip form), so a plan that crosses the wire and comes back is bit-equal to the local one.
- **`monsterPlansEqual(a, b)`** compares steps (all fields), `length`, `destination`, `mode`, `charging`, `intentKind` and `intent` with strict equality.
- **Game config additions** (`config.ts`): `seconds.releaseInterval = 2`, `mummieSpeedRatio = 0.8`, `chargeBoost = 1.1`, `points.catchChain = [200, 400, 800, 1600]` (replacing `points.wolfyCatch`), `planDeadlineMs = 600` (was 150 until 2026-11-29), `planner: PlannerParams` (chargeRange 120, chargeStopRange 180, lookAhead 60, trailReach 8, wanderEpochBeats 6), `trail: { everyTicks: 15, max: 8 }`. `seconds.replan` stays at 1 and defines the Beat length. The Game passes `config.planner` inside every snapshot, so the server never needs its own copy of these values.
- **Preset names file** (Q1): `{ neighbourhoodId, ways: [{ name, points: [[x, y], ...] }] }` in the Local_Plane.
- **`.env.example`**: four new entries listed above (`MCP_PORT`, `MCP_HOST`, `MCP_CORS_ORIGIN`, `VITE_MCP_URL`).
- **`package.json`**: new exact-pinned dependencies `@modelcontextprotocol/sdk` and `zod`; scripts `"mcp": "tsx mcp-server/stdio.ts"` and `"mcp:http": "tsx mcp-server/http.ts"`. `tsx` is already pinned. After the install, a clean `npm ci` and `npm test` must pass in Docker before commit, and the lock file must keep the Linux optional packages.

## Error Handling

| Fault | Behaviour |
|---|---|
| Unknown reference in snapshot or monster | `planMonster` returns `PlannerError`; the Simulation keeps the monster's old plan for that Beat and the Coordinator marks the source `local`. Never thrown. |
| Server unreachable, HTTP error, bad JSON, invalid plan | `McpClient` returns `null`; the Local_Plan is applied; badge shows `Agents: local`. |
| Server slower than 600 ms (the Plan_Deadline; 150 ms before 2026-11-29) | The response is dropped when it arrives; Local_Plan applied. |
| Server plan differs from local | Local plan applied; `console.warn` in a Dev_Build only. |
| Plan does not start at the monster's Position (an off-beat event happened) | `applyBeatPlans` rejects it and the Simulation computes an off-beat Local_Plan from the current state. |
| Reset while requests are in flight | Pending entries and late responses are dropped by `resetEpoch`. |
| Unknown monster or Neighbourhood_ID, schema failure, `PlannerError` in a tool | Tool error result naming the value, field or error kind; the server keeps serving. |
| Invalid `MCP_PORT` | Message naming the variable on standard error, exit code 1. |
| Port in use | `listen` error is printed to standard error, exit code 1. |
| Request from another origin | Served without `Access-Control-Allow-Origin`; the browser refuses it. |
| Chrome logs a failed `fetch` when the server is down | Not suppressible by application code. The no-console-error bar also applies with `VITE_MCP_URL` set and the server down, and excludes the browser's own failed-`fetch` network lines (Q11). Application code logs nothing else at error level. |
| No label for a Junction | `the next junction`. |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection on the prework: it produced about forty testable criteria. Determinism of `planMonster` (1.2, 6.4, 5.2) and of `plan_move` (7.10) merge into the first and twelfth items below. Plan chain validity and length (1.3, 1.4) merge into one item. The route-personality shortest-path rules (2.3, 3.3) merge into one item. The Intent rules (2.5, 3.4, 4.5, 5.5, 6.2 to 6.6) merge into one item. The server-on, server-off and server-slow equality (11.7) covers the Simulation as a whole, and the plan-choice item stays as the unit that explains why. Catch-chain and life-loss rules stay separate because they fail independently.

### Property 1: planMonster is deterministic and does not mutate

*For any* Maze, Personality, Monster_State and World_Snapshot, calling `planMonster` twice with equal arguments returns equal results, and calling it on deeply frozen inputs does not throw and leaves the inputs equal to their copies.

**Validates: Requirements 1.2, 1.6, 5.2, 6.4**

### Property 2: Every Monster_Plan is a valid chain

*For any* synthetic Maze, any Personality and any valid snapshot, the returned Plan starts at the monster's Position, every Traversal lies on an existing Corridor, consecutive Traversals share a Junction, and the Plan length equals the sum of Traversal lengths within 0.001 m.

**Validates: Requirements 1.3, 1.4**

### Property 3: Bad references give typed errors

*For any* snapshot in which a Position, trail entry or monster Position names a Junction or Corridor that does not exist or a distance out of range, `planMonster` returns a `PlannerError` that names the reference and does not throw.

**Validates: Requirements 1.5**

### Property 4: Scent tracker follows the trail

*For any* Maze, Wolfy Position and non-empty trail containing an entry farther than `trailReach` from Wolfy, the destination is the oldest such entry; and for any empty trail or a trail with no such entry, the destination is Woody's Position.

**Validates: Requirements 2.1, 2.2, 2.4**

### Property 5: Interceptor aims at Woody's next Junction

*For any* Maze and Woody Position with a non-zero Heading, Drac's destination is Woody's next Junction when it is at most `lookAhead` from Woody, and otherwise the Position `lookAhead` metres ahead of Woody along his Corridor, and for a zero Heading the destination is Woody's Position.

**Validates: Requirements 3.1, 3.2, 3.3**

### Property 6: Route personalities use shortest paths

*For any* Maze and snapshot in normal mode, the Plan length of Wolfy, Drac, Mummie and Franky equals `pathLength` from the monster to the plan's destination, and when two equal-length routes exist the one chosen by `planRoute` is the same as `planRoute` called directly on the destination.

**Validates: Requirements 2.3, 3.3**

### Property 7: Ambusher picks the farthest adjacent Junction

*For any* Maze and snapshot with Mummie in normal mode, Mummie's destination equals the result of a brute-force model: among the Junctions adjacent to Woody's next Junction (excluding the one Woody comes from), the one with the greatest minimum Path_Length to the other released monsters, ties to the smaller Junction_ID; and Woody's next Junction when there is no candidate.

**Validates: Requirements 4.1, 4.2, 4.3**

### Property 8: Wanderer switches by range

*For any* Maze, snapshot and Franky Position, Franky targets Woody's Position when `D <= chargeRange`, or when it was charging and `D <= chargeStopRange`; otherwise (including a charging Franky with `D > chargeStopRange`, where the charge ends) it targets a Junction that exists in the Maze and is reachable from Franky, and the `charging` flag of the result is true exactly when Franky targets Woody.

**Validates: Requirements 5.1, 5.3, 5.6, 5.7**

### Property 9: Wander target depends only on seed, Beat and name

*For any* Maze, seed and Beat_Index, two calls with different Woody Positions (both beyond the Charge_Range) choose the same wander target, and the target changes only when `floor(beatIndex / wanderEpochBeats)` changes.

**Validates: Requirements 5.1, 5.2**

### Property 10: Frightened monsters flee, and Intents follow fixed templates

*For any* Maze, Personality and snapshot with the monster frightened, the Plan equals `planFlee` from the monster away from Woody and the Intent kind is `fleeing`; and *for any* Monster_Plan, the Intent is at most 40 characters, is equal across equal inputs, equals the template text for its kind (the "wandering" and "charging" texts differ), and uses `the next junction` when the label lookup has no entry.

**Validates: Requirements 2.5, 3.4, 4.5, 5.5, 6.1, 6.2, 6.3, 6.5, 6.6**

### Property 11: Tool errors never crash the server

*For any* `plan_move` or `describe_maze` call with an unknown monster name, an unknown Neighbourhood_ID, a payload that fails its schema, or a snapshot that makes `planMonster` return a `PlannerError`, the result is a tool error naming the value, field or error kind, and a following valid call still succeeds.

**Validates: Requirements 7.7, 7.8, 7.9**

### Property 12: plan_move equals local planMonster

*For any* Gaslamp or synthetic Maze and valid snapshot, the `plan_move` output (after a JSON round trip) equals `planMonster` called locally with the same input, and two equal calls give equal output.

**Validates: Requirements 7.4, 7.10, 13.9**

### Property 13: CORS and port parsing

*For any* request origin string and allowed origin, `corsHeaders` contains `Access-Control-Allow-Origin` equal to the allowed origin exactly when the two strings are equal, and *for any* string, `parsePort` accepts it exactly when it is the decimal text of an integer from 1 to 65535 (default 8787 when unset), and `parseHost` returns `127.0.0.1` when the value is unset or empty and the given host otherwise.

**Validates: Requirements 8.6, 8.7, 8.9, 8.10, 8.13**

### Property 14: Release schedule

*For any* Release_Interval, Grace_Period and number of Ticks since the start of the round, a monster is released exactly when the Release_Clock has reached its index times the interval and it is not in Den_Wait; held monsters sit at the Den Junction; a life loss or stage start returns all four to the Den and restarts the clock.

**Validates: Requirements 9.1, 9.3, 9.4, 9.5, 9.7**

### Property 15: The chosen plan always equals the local plan

*For any* local plan, any server result (absent, late, equal or different) and any deadline, `chooseSource` returns a plan equal to the local plan, returns the server plan with source `server` only when the result is in time and equal to the local plan, and reports a mismatch only when an in-time result differs.

**Validates: Requirements 11.3, 11.4, 11.9, 11.12**

### Property 16: Same game with server on, off or slow gives equal states

*For any* Maze, seed and input script, running the Simulation with a fake server that answers correctly, with no server, and with a server slower than the deadline produces equal Game_States after every Tick, and running any one of them twice gives equal results.

**Validates: Requirements 9.10, 11.7**

### Property 17: Monsters stay on the Maze and move at their speed

*For any* Maze, seed and input script, after every Tick each monster's Position resolves in the Maze and its Path_Length from the previous Position is at most one Tick of that monster's speed in its current mode (plus a 0.001 m tolerance), except for a send to the Den.

**Validates: Requirements 9.8, 4.4, 5.4**

### Property 18: Plans that do not start at the monster are replaced

*For any* state and applied plan whose first Traversal does not begin at the monster's Position or whose mode differs, `applyBeatPlans` leaves the monster on a plan made by `planMonster` from its current state, and a monster with no plan at all does not move.

**Validates: Requirements 11.10, 11.11**

### Property 19: Catch chain

*For any* sequence of frightened catches and Power_Ups, the n-th catch since the last Power_Up scores `[200, 400, 800, 1600][min(n, 3)]`, a new Power_Up restarts the chain, and the score rises by exactly the sum of those values.

**Validates: Requirements 10.1, 10.2, 10.3**

### Property 20: Lives and Den_Wait

*For any* arrangement of monsters within the Catch_Radius, one Tick in which one or more normal monsters (and no frightened monster) are in range reduces lives by exactly 1; a Tick with a frightened catch reduces no life; a held monster is never caught; and catching one monster leaves the other three unchanged apart from the shared timers, with the caught monster's Den_Wait started alone.

**Validates: Requirements 9.9, 10.4, 10.7, 10.8, 10.9, 10.10**

### Property 21: Badge text and style follow the sources

*For any* list of sources and URL setting, `badgeView` shows `Agents: MCP` with the green tone only when the URL is set, the list is non-empty and every entry is `server`, and `Agents: local` with the amber tone otherwise, with an `aria-label` that contains the text.

**Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6, 12.9**

### Property 22: Bubbles

*For any* sequence of states and anchors, at most one bubble exists per monster, a bubble appears when `intentSeq` changes and lasts 90 Ticks unless replaced, no bubble exists when the Screen is not `playing`, every shown bubble lies inside the canvas, the model never changes the state it reads, and with equal states and anchors the bubble list is equal.

**Validates: Requirements 13.1, 13.2, 13.4, 13.6, 13.8, 13.11**

### Property 23: Monster actors are readable

*For any* Test_Viewport and monster Position on the Gaslamp Maze, each monster's drawn height is at least 28 CSS pixels (24 where the footprint cap binds), the four disc colours (`#ff4040`, `#a35cff`, `#e8c547`, `#3f7bff`, adjusted within hue family if needed) differ pairwise by at least the threshold and differ from Woody's colour and the frightened teal, and the monster form is `frightened` or `frightenedFlash` exactly when its mode is frightened (with the flash only in the final 2 s and no flash under Reduce_Motion).

**Validates: Requirements 14.4, 14.5, 14.6, 14.7, 14.8**

## Testing Strategy

Two kinds of tests work together. Fast-check properties (at least 100 runs each, seeded) cover the pure logic; example tests cover wiring, files, DOM and the real server. Every property test carries a tag comment naming the feature `monster-agents`, the property number and the property title. `npm run test:prop` runs files named `*.prop.test.ts`.

**Property tests** (files under `tests/planner`, `tests/game/sim`, `tests/game/agents`, `tests/mcp-server`):

- Properties 1 to 10 on synthetic Mazes built by the existing maze test generators (connected graphs, random corridors), with a small `snapshotArb` generator that builds valid Positions, trails and four monster views.
- Properties 11 to 13 call the handlers and `corsHeaders`/`parsePort` in-process; Property 12 also runs on the Gaslamp preset (fails loudly when the preset is missing, as `tests/support/gaslamp.ts` does).
- Properties 14 to 20 run the Simulation on the synthetic and Gaslamp Mazes with generated input scripts; Property 16 uses a fake `McpClient` with three modes and a fake clock.
- Properties 21 to 23 are pure model tests.

**Example and integration tests:**

- One scenario test per Personality on a hand-built Maze (18.1): the tracker goes to the trail, the interceptor to Woody's next Junction on a straight within 60 m (and to the Position 60 m ahead on a longer block), the ambusher to the farthest adjacent Junction, and the wanderer wanders beyond 120 m, charges within it, keeps charging to 180 m and wanders again beyond.
- Stdio integration: spawn `tsx mcp-server/stdio.ts`, use the SDK client to list tools, call `list_monsters` and `plan_move` on Gaslamp, and check that every stdout line parses as JSON-RPC.
- HTTP integration: start `http.ts` on port 0-style ephemeral ports via `MCP_PORT`, check the default port constant, the default bind address `127.0.0.1` and `MCP_HOST`, the allowed origin, a refused origin, a preflight with status 204 and no body, and two stateless requests.
- Fallback test (18.9): server down, 500 response, slow response; the Game keeps running and the badge reads `Agents: local`.
- Dev warning test (18.11): a mismatching server plan gives one `console.warn` with monster and Beat_Index in a Dev_Build and none otherwise.
- Source scans: no `Math.random`, `Date.now`, `new Date` or `performance.now` in `/planner`, `/game/sim` and the plan code of `/mcp-server` (extends `tests/source-scan.test.ts`); no `node:` import and no `/mcp-server` module reachable from `game/main.ts` (existing Browser_Graph_Test, with the new directory added); no file over about 300 lines.
- Renderer tests: extend the actor size, Actor_Disc and Frame_Budget tests (`scene-budget.test.ts`, `scene-update.test.ts`) to four monsters, with an assertion that records the measured draw calls and triangles; 2D sprite drawing against a mock context; contrast checks of sprite, badge and bubble colours with `contrastRatio`.
- Badge and bubble DOM tests with happy-dom: text, style, accessible name, absence from `#live-region`, Reduce_Motion without transition, and badge rectangles against `hudRects` at the three Test_Viewports.
- File tests: `.env.example` entries, `.kiro/settings/mcp.json` content (no absolute path, no secret, not in `.gitignore`), exact-pinned dependencies, Node version agreement.
- Existing tests that read `Game_State.wolfy`, `timers.denWait`, `timers.replan` or `points.wolfyCatch` are updated (18.18). Old `game-loop` tests for Requirements 9, 11 and 12 are replaced by the four-monster versions.
- Manual and playtest checks (Requirement 19): two rounds in Chrome with `npm run mcp:http` and `VITE_MCP_URL` set, one without, one with `VITE_MCP_URL` set and the server down (no console error from application code; the browser's failed-`fetch` lines are excluded), the `?fps=1` meter over 60 s, and Kiro listing the three tools. The results are recorded for Claude to log. This design touches neither port 5173 nor `docs/kiro-usage-log.md`.

## Resolved questions

All 16 questions are resolved (answers of 2026-11-14 07:15 PT, with the Charge_Boost set to 1.1). Only Q2 and Q13 stay **Forest to confirm**; work goes ahead as written and Forest can overrule either with a local change.

| # | Question | Resolved value | Status |
|---|---|---|---|
| 1 | Street names for Intents and `describe_maze` | Pure lookup from the preset's OSM `name` tags, in `/planner`, shared by browser and server, not in `maze-core`. Label `A & B` (two names, sorted), `A` (one name), else `the next junction` | Resolved |
| 2 | IP: Franky and Drac | Franky: no green, no neck bolts, no flat-top head; patchwork with stitch seams, mismatched limb blocks, electric-blue chest spark. Drac: hooded cape, pale face, no widow's peak, no stand-up collar. Mummie bandages stay. Review recorded here | **Forest to confirm** |
| 3 | Release clock start | Starts when Grace ends; Wolfy leaves at once, the others at 2 s steps | Resolved |
| 4 | Mode after a catch | Released in normal mode unless a Power_Up was taken after the catch | Resolved |
| 5 | Frightened and normal catch in one Tick | A Tick with a frightened catch costs no life | Resolved |
| 6 | Off-beat plans | Local plan from the current state at once, no server call | Resolved |
| 7 | Joining a plan from S_k | Plan from the predicted Position at Beat k+1; Local_Plan at once if the actual Position differs | Resolved |
| 8 | Badge with mixed sources | `Agents: MCP` only when every plan applied at the last Beat came from the server | Resolved |
| 9 | Personality numbers | Trail 8 points every 0.25 s, target is the oldest point still ahead (beyond 8 m); Drac: next Junction or 60 m ahead, whichever is closer; `chargeBoost` 1.1 (49.5 m/s); Franky charges at 120 m and keeps charging to 180 m (1.5 x); Mummie scores by nearest other monster | Resolved |
| 10 | Colours | Wolfy `#ff4040` (the existing disc colour in code), Drac `#a35cff`, Mummie `#e8c547`, Franky `#3f7bff`; Woody `#fff1d6` and frightened `#7fe0d0` stay; pairwise test, adjust within hue family if too close | Resolved |
| 11 | Console errors with the server down | The bar also applies with the server down; the browser's failed-`fetch` lines are excluded; no other error-level logs | Resolved |
| 12 | Bind address | `127.0.0.1` by default; optional `MCP_HOST` listed in `.env.example` | Resolved |
| 13 | Server role | An in-time Server_Plan is applied once the Local_Plan verifies it; the Local_Plan is the offline fallback; a mismatch is a bug, logged with `console.warn` in a Dev_Build, and the Local_Plan is used | **Forest to confirm** |
| 14 | Bubbles | 40-character limit; a bubble shows when the destination changes | Resolved |
| 15 | Frame_Budget headroom | Within 40 draw calls and 120,000 triangles by merging or instancing; baseline measured first; stop and report if it cannot fit | Resolved |
| 16 | Frightened speed | 0.5 x Woody_Speed for all four | Resolved |
