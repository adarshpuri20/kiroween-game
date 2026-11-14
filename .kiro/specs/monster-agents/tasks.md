# Implementation Plan: monster-agents

## Overview

Language: TypeScript (Node.js pinned in `.nvmrc`, Vite for the browser, Vitest and fast-check for tests). Every task is required, carries its own tests, and ends with `npm test` green. Property tests live in `*.prop.test.ts` files so `npm run test:prop` picks them up, and each carries a tag comment `monster-agents, Property N: <title>`.

Order: baseline and dependency pins first, then the shared planner, the four-monster Simulation, the MCP server, the client with plan-ahead and fallback, the badge, the bubbles, the 3D and 2D looks, and last the browser-graph test and full verification.

Rules for every task:
- PowerShell only. Run commands one per call or chain with `;`. Never use `&&`.
- Edit files with the editor tools. No `Set-Content`, `echo >` or scripts that write source files.
- Never start, stop or touch the Vite dev server on port 5173. Tests use ephemeral ports or `MCP_PORT` values other than 5173.
- Never edit `docs/kiro-usage-log.md`.
- No `Math.random`, `Date.now`, `new Date` or `performance.now` in `/planner`, `/game/sim` or `/mcp-server` plan code.
- No file over about 300 lines. No `^` or `~` in `package.json`.
- Existing tests that read `Game_State.wolfy`, `timers.denWait`, `timers.replan` or `points.wolfyCatch` are updated in the task that changes the shape (Requirement 18.18).
- Requirement 19 (Chrome play, Kiro listing the tools, the `?fps=1` meter) is checked by Claude by hand and is not a coding task.

## Tasks

- [x] 1. Baseline and dependency pins
  - [x] 1.1 Record the baseline Frame_Budget for the Gaslamp scene
    - Extend `tests/game/render3d/scene-budget.test.ts` so it measures draw calls and triangles for the current one-monster Gaslamp scene and prints them
    - Write the measured numbers into `docs/monster-agents-baseline.md` (not the usage log) and add constants `BASELINE_DRAW_CALLS` and `BASELINE_TRIANGLES` in the test, asserting that the measured values equal them
    - Keep the existing 40 draw call and 120,000 triangle limits asserted
    - Run `npm test`
    - If the later four-monster scene cannot fit in the budget, stop and report; raising the budget is Forest's decision (Q15)
    - _Requirements: 14.11, 18.15_

  - [x] 1.2 Pin the MCP SDK and zod, add scripts, prove a clean `npm ci` in Docker
    - Run `npm view @modelcontextprotocol/sdk version` and `npm view @modelcontextprotocol/sdk dependencies` to pick the current stable v1 version and the exact zod version it needs
    - Run `npm install --save-exact @modelcontextprotocol/sdk@<version> zod@<version>` (local, never global)
    - Add scripts `"mcp": "tsx mcp-server/stdio.ts"` and `"mcp:http": "tsx mcp-server/http.ts"` to `package.json`; add `mcp-server` to `tsconfig` includes and to the Vitest include globs if needed
    - Add `tests/package-pins.test.ts`: every dependency version in `package.json` has no `^` or `~`, the two scripts exist and contain no backslash, `&&` or OS-specific syntax, and Node agrees across `.nvmrc`, `engines` and the Dockerfile base tag
    - Check the lock file keeps Linux optional packages: `Select-String -Path package-lock.json -Pattern "rollup-linux-x64-gnu","esbuild/linux-x64"` must match, and `package-lock.json` must still contain the win32 packages
    - Docker proof (Docker is available on this machine), run as separate commands: `docker build --no-cache -t kiroween-ci .` then `docker run --rm kiroween-ci npm ci` then `docker run --rm kiroween-ci npm test`; all three must pass before the change counts as done
    - Run `npm test`
    - _Requirements: 17.1, 17.2, 17.4, 17.5, 7.1_

- [x] 2. Planner: four Personalities behind one function
  - [x] 2.1 Planner types, seeded PRNG, strict plan equality, labels type and Intent templates
    - Create `planner/monster-types.ts` (`MonsterName`, `MONSTER_ORDER`, `Personality`, `PERSONALITY_OF`, `PlannerParams`, `MonsterView`, `WorldSnapshot`, `IntentKind`, `MonsterPlan`, `LabelLookup`)
    - Create `planner/prng.ts` (`mulberry32`, `hashSeed`, `nameCode`), `planner/plan-equal.ts` (`monsterPlansEqual`), `planner/labels.ts` (`labelFor` with fallback `the next junction`), `planner/intent.ts` (`renderIntent`, `shortenLabel`, 40-character limit)
    - Add `invalid-snapshot` to the `PlannerError` kinds in `planner/types.ts`
    - Add `tests/planner/intent.prop.test.ts` (Property 10, Intent part: at most 40 characters, equal for equal input, template text per kind, "wandering" differs from "charging", fallback text with no label) and unit tests for `prng`, `monsterPlansEqual` and `labelFor`
    - Run `npm test`
    - _Requirements: 1.8, 1.10, 5.5, 6.3, 6.4, 6.5, 6.6_

  - [x] 2.2 Woody look-ahead helpers
    - Create `planner/woody-ahead.ts` with `nextJunctionAhead(index, woody)` and `lookAheadTarget(index, woody, lookAhead)` (next Junction J1 when its distance is at most 60 m, otherwise the Corridor Position 60 m ahead of Woody)
    - Add `tests/planner/woody-ahead.test.ts`: next Junction on a Corridor in both directions, at a Junction, J1 within 60 m is the target, a longer block gives the Position exactly 60 m ahead, the label anchor for a Corridor Position is J1
    - Run `npm test`
    - _Requirements: 3.1, 4.1_

  - [x] 2.3 Wolfy, the scent tracker
    - Create `planner/personality-wolfy.ts`: target is the oldest trail entry farther than `trailReach` (8 m) from Wolfy by `pathLength` (the oldest point still ahead), else Woody's Position; Intent kind `following`
    - Add `tests/planner/personality-wolfy.test.ts` with the scenario test (plans to the trail, not to Woody's current Position; points within 8 m are skipped; empty trail goes to Woody; end of trail goes to Woody)
    - Add `tests/planner/personality-wolfy.prop.test.ts` for Property 4
    - Run `npm test`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 18.1_

  - [x] 2.4 Drac, the interceptor
    - Create `planner/personality-drac.ts`: zero Heading goes to Woody's Position; otherwise Woody's next Junction, or the Position 60 m ahead when that is closer; Intent kind `cutting` (label of the next Junction)
    - Add `tests/planner/personality-drac.test.ts` with the scenario test (destination is Woody's next Junction on a straight within 60 m; the Position 60 m ahead on a longer block; zero Heading case)
    - Add `tests/planner/personality-drac.prop.test.ts` for Property 5
    - Run `npm test`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 18.1_

  - [x] 2.5 Mummie, the ambusher
    - Create `planner/personality-mummie.ts`: candidates adjacent to Woody's next Junction except the one Woody comes from, score by minimum `pathLength` to the other released monsters, smaller Junction_ID on ties, Woody's next Junction when no candidate; Intent kind `blocking`
    - Add `tests/planner/personality-mummie.test.ts` with the scenario test (farthest adjacent Junction from the other monsters, tie-break, dead-end side)
    - Add `tests/planner/personality-mummie.prop.test.ts` for Property 7 against a brute-force model
    - Run `npm test`
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 18.1_

  - [x] 2.6 Franky, the wanderer and charger
    - Create `planner/personality-franky.ts`: charge when `D <= chargeRange` (120 m), or when charging and `D <= chargeStopRange` (180 m, 1.5 x); otherwise a seeded wander Junction that stays fixed for `wanderEpochBeats` beats; Intent kinds `wandering` and `charging`
    - Add `tests/planner/personality-franky.test.ts` with the scenario test (wanders beyond 120 m, charges within it, keeps charging between 120 m and 180 m, wanders again beyond 180 m, same wander target on repeat runs)
    - Add `tests/planner/personality-franky.prop.test.ts` for Property 8 and Property 9
    - Run `npm test`
    - _Requirements: 5.1, 5.2, 5.3, 5.5, 5.6, 5.7, 18.1_

  - [x] 2.7 `planMonster`: validation, frightened rule, dispatch and public exports
    - Create `planner/plan-monster.ts`: validate every reference in `self`, the snapshot, trail and monsters (typed `PlannerError`, never throw); frightened mode uses `planFlee` with Intent kind `fleeing`; otherwise dispatch by Personality, `planRoute` to the target, build `MonsterPlan`
    - Export the new API from `planner/index.ts`
    - Add `tests/support/snapshot-arb.ts` (synthetic Maze and valid snapshot generator)
    - Add `tests/planner/plan-monster.prop.test.ts` for Property 1 (deterministic, frozen inputs unchanged), Property 2 (valid chain and length within 0.001 m, all four Personalities), Property 3 (bad references give typed errors), Property 6 (shortest path routes) and Property 10 (frightened flee part)
    - Run `npm test`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 6.1, 6.2_

  - [x] 2.8 Junction labels from the preset names file
    - Create `planner/labels-build.ts` with the pure `buildJunctionLabels(maze, namedWays)` (distinct names of ways within 12 m, sorted alphabetically: `A & B` for the first two of two or more names, `A` for one name, no entry for none); no change to `maze-core`
    - Create the small script `scripts/names-export.ts` and its npm script entry (cross-platform, no shell syntax) that writes the derived data file `maze/presets/<id>.names.json` from the cached preset OSM `name` tags, and commit the Gaslamp names file
    - Add `tests/planner/labels-build.test.ts` (one name gives `A`, two names give `A & B` in sorted order, three names give the first two, no names gives no entry and `the next junction` in the Intent, determinism) and a test that the Gaslamp names file parses and its ways have names
    - Run `npm test`
    - _Requirements: 2.5, 3.4, 4.5, 6.6, 6.7, 6.8, 7.5_

  - [x] 2.9 Source-scan and size guard for the planner
    - Extend `tests/source-scan.test.ts` so it scans every file under `/planner`, `/game/sim` and the plan code of `/mcp-server` for `Math.random`, `Date.now`, `new Date`, `performance.now` and `console.`
    - Add a check that no file in `/planner` has more than about 300 lines and that `/planner` imports nothing from `/game` or `node:`
    - Run `npm test`
    - _Requirements: 1.7, 1.8, 1.10, 7.11, 17.6, 18.4_

- [x] 3. Checkpoint - planner complete
  - Run `npm test` and `npm run test:prop`. Ensure all tests pass, ask the user if questions arise.

- [x] 4. Simulation: four monsters
  - [x] 4.1 Game_State shape, config and migration off `wolfy`
    - Add config values in `game/config.ts`: `seconds.releaseInterval = 2`, `mummieSpeedRatio = 0.8`, `chargeBoost = 1.1`, `points.catchChain = [200, 400, 800, 1600]` (replaces `points.wolfyCatch`), `planDeadlineMs = 150`, `planner` params (chargeRange 120, chargeStopRange 180, lookAhead 60, trailReach 8, wanderEpochBeats 6), `trail = { everyTicks: 15, max: 8 }`
    - Create `game/sim/monster-state.ts` (`MonsterState`, `startingMonsters`) and change `GameState` to `monsters`, `beat`, `chain`, `releaseClock`, `woody.trail`, `resetEpoch`; remove `timers.denWait` and `timers.replan`
    - Keep the game playable at this step: all four monsters start held at the Den, the existing Wolfy movement drives monster 0, and Renderer_2D, Renderer_3D and the HUD read the `monsters` list (the other three draw with the Wolfy look until task 10)
    - Update every existing test and source file that reads `wolfy`, `timers.denWait`, `timers.replan` or `points.wolfyCatch`
    - Add `tests/game/sim/state.test.ts` (four monsters in order, held at the Den Junction, trail empty, chain 0)
    - Run `npm test`
    - _Requirements: 9.1, 9.2, 9.6, 9.7, 10.12, 11.8, 18.18_

  - [x] 4.2 Per-monster movement and speeds
    - Create `game/sim/monsters.ts` (`moveAlongPlan`, `advanceMonster`, speed by name and mode: normal 45, Mummie 36, charging 49.5, frightened 25) replacing `game/sim/wolfy.ts`; update `assertNoTunnelling` for the fastest monster speed
    - A frightened monster whose plan runs out plans a new flee step through `planMonster`; the Simulation contains no pathfinding of its own
    - Add `tests/game/sim/monsters.test.ts` (speeds per monster and mode, Mummie ratio, Franky boost 1.1 gives 49.5 m/s, below Woody's 50 m/s, all four frightened at 25 m/s) and `tests/game/sim/monsters.prop.test.ts` for Property 17
    - Run `npm test`
    - _Requirements: 1.9, 4.4, 5.4, 9.8, 10.13_

  - [x] 4.3 Snapshot, trail and applied beat plans
    - Create `game/sim/trail.ts` (`recordTrail`: append Woody's Position every 15th Tick (0.25 s) of the playing Screen, keep the last 8, clear on reset), `game/sim/snapshot.ts` (`buildSnapshot` shared by Simulation and Coordinator), `game/sim/apply-plans.ts` (`BeatPlans` type, `applyBeatPlans`, `planOffBeat`, Plan_Change detection with `destKey`, `intent`, `intentSeq`)
    - `applyBeatPlans` accepts a plan only when it starts at the monster's Position, its mode matches and `beatIndex` and `resetEpoch` match; otherwise the monster takes the off-beat local plan; a monster with no plan stays put
    - Add `tests/game/sim/trail.test.ts`, `tests/game/sim/apply-plans.test.ts` (Plan_Change only on a new destination, equal destination keeps `intentSeq`) and `tests/game/sim/apply-plans.prop.test.ts` for Property 18
    - Run `npm test`
    - _Requirements: 2.1, 11.6, 11.10, 11.11, 13.1, 13.9_

  - [x] 4.4 Release clock, beat counter and `step` with plans as data
    - Change `step(state, ctx, events, beatPlans?)` in `game/sim/step.ts`: beat phase counter, `applyBeatPlans` at phase 0, release clock that starts when Grace ends, releases at 0, 1, 2 and 3 times the Release_Interval, off-beat plan at release, Power_Up and frightened end
    - Restart the release clock and hold all four at the Den on life loss and stage start
    - Add `tests/game/sim/release.test.ts` (staggered release times, Den hold, restart after life loss and stage start, config values used) and `tests/game/sim/release.prop.test.ts` for Property 14
    - Run `npm test`
    - _Requirements: 9.1, 9.3, 9.4, 9.5, 9.6, 9.7, 11.10_

  - [x] 4.5 Per-monster catches, escalating scores and separate Den_Wait
    - Create `game/sim/catches.ts` and edit `game/sim/screens.ts` and `game/sim/catch.ts`: Catch_Chain values from `config.points.catchChain`, chain stays at 1600, a new Power_Up restarts it; one life lost for any number of normal catches in a Tick; a frightened catch costs no life in that Tick; held monsters are never caught; Den_Wait per monster; release frightened only when a Power_Up was taken after the catch and the timer still runs
    - Emit the catch value in the existing catch Effect or event so the score pop-up shows 200, 400, 800 or 1600, and keep the `highScore` Effect on every score rise
    - Replace the old `game-loop` tests for Requirements 9, 11 and 12 with four-monster versions
    - Add `tests/game/sim/catches.test.ts` (a catch of each monster, chain 200 / 400 / 800 / 1600 then 1600, restart at a new Power_Up, simultaneous normal catches cost one life, separate Den_Wait, pop-up value, `highScore` Effect) and `tests/game/sim/catches.prop.test.ts` for Property 19 and Property 20
    - Run `npm test`
    - _Requirements: 9.9, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12, 18.12_

  - [x] 4.6 Four-monster determinism
    - Add `tests/game/sim/four-monsters.prop.test.ts`: same Maze, seed and Input_Events give equal Game_States after every Tick on synthetic Mazes and on Gaslamp
    - Add `tests/game/sim/four-monsters.test.ts`: a full scripted round with all four released, each monster caught once while frightened, and the stage cleared
    - Run `npm test`
    - _Requirements: 9.10, 18.12_

- [x] 5. Checkpoint - Simulation complete
  - Run `npm test` and `npm run test:prop`. Ensure all tests pass, ask the user if questions arise.

- [x] 6. MCP server
  - [x] 6.1 Configuration and CORS (pure)
    - Create `mcp-server/config.ts` (`parsePort`, `parseHost`, `parseOrigin`, `readConfig(env)`, defaults 8787, `127.0.0.1` and `http://localhost:5173`) and `mcp-server/cors.ts` (`corsHeaders`)
    - Add `tests/mcp-server/config.test.ts` (default port constant 8787, default host `127.0.0.1`, `MCP_HOST` override, empty host gives the default, invalid port values `0`, `65536`, `abc`, `80.5`, empty) and `tests/mcp-server/config.prop.test.ts` for Property 13
    - Run `npm test`
    - _Requirements: 8.6, 8.7, 8.9, 8.10, 8.12, 8.13_

  - [x] 6.2 Presets, tools and server factory
    - Create `mcp-server/presets.ts` (load cached presets through `maze/node.ts`, cache the built index and labels), `mcp-server/tools.ts` (zod input schemas and pure handlers for `list_monsters`, `plan_move`, `describe_maze`, with tool error results for unknown monster, unknown Neighbourhood_ID, schema failure and `PlannerError`) and `mcp-server/server.ts` (`createServer(deps)` registering the tools on `McpServer`)
    - Add `tests/mcp-server/tools.test.ts` (list returns four monsters with name, personality and description; describe returns counts and street names; unknown names, schema errors and PlannerErrors return `isError` results naming the value, field or kind)
    - Add `tests/mcp-server/tools.prop.test.ts` for Property 11 (errors never crash, a valid call afterwards still works) and Property 12 (`plan_move` equals local `planMonster` after a JSON round trip, on Gaslamp and synthetic Mazes, equal calls give equal output)
    - Run `npm test`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 18.5, 18.8_

  - [x] 6.3 Stdio transport entry and integration test
    - Create `mcp-server/stdio.ts`; log only to standard error
    - Add `tests/mcp-server/stdio.integration.test.ts`: spawn `npx tsx mcp-server/stdio.ts` with Node's `child_process` using an argument array (no shell syntax, no backslash paths), connect with the SDK client, list the three tools, call `list_monsters` and `plan_move` on the Gaslamp preset, and assert every standard output line parses as JSON-RPC; close the child in `afterAll`
    - Run `npm test`
    - _Requirements: 8.1, 8.2, 8.4, 18.6_

  - [x] 6.4 Streamable HTTP transport entry and integration test
    - Create `mcp-server/http.ts`: `node:http`, bind `MCP_HOST` (default `127.0.0.1`), `POST /mcp` with a per-request `StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })`, 204 for allowed preflight, 405 and 404 otherwise, invalid `MCP_PORT` or port in use prints a message naming the variable to standard error and exits with code 1; export `startHttpServer(env)` so tests can start it in-process
    - Add `tests/mcp-server/http.integration.test.ts` using ephemeral ports through `MCP_PORT` (never 5173): default port constant, chosen port, default bind address `127.0.0.1` (the server's reported address) and a `MCP_HOST` override, allowed origin header, refused origin without the header, preflight status 204 with methods, headers and no body, two stateless requests, bad `MCP_PORT` exit
    - Run `npm test`
    - _Requirements: 8.1, 8.3, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.13, 18.7_

  - [x] 6.5 Kiro MCP config and `.env.example`
    - Create `.kiro/settings/mcp.json` with server `monster-agents`, command `npm`, args `["run", "--silent", "mcp"]`, empty `env`; if Kiro on Windows cannot start `npm` directly, use command `npx` with args `["tsx", "mcp-server/stdio.ts"]` instead
    - Add `MCP_PORT=8787`, `MCP_HOST=127.0.0.1`, `MCP_CORS_ORIGIN=http://localhost:5173` and `VITE_MCP_URL=` (comment shows `http://localhost:8787/mcp`) to `.env.example`, each with a one-line comment
    - Extend `tests/env-example.test.ts` and add `tests/kiro-mcp-config.test.ts`: valid JSON, no absolute path, no drive letter, no secret, no shell operators, the script it names exists in `package.json`, and `.kiro/settings/mcp.json` is not matched by `.gitignore`
    - Run `npm test`
    - _Requirements: 8.11, 8.12, 16.1, 16.2, 16.3, 16.4, 16.5, 18.17_

- [x] 7. Game client: plan ahead, deadline and local fallback
  - [x] 7.1 Beat plan helpers (pure)
    - Create `game/agents/beat-plans.ts`: `predictStarts` (applies current plans to a copy and calls `moveAlongPlan` for 60 Ticks) and `chooseSource` (returns the server plan with source `server` only when it is in time and strictly equal to the local plan, otherwise the local plan with source `local`; reports a mismatch when an in-time server plan differs)
    - Add `tests/game/agents/beat-plans.test.ts` (prediction equals the Simulation position after 60 Ticks for an uninterrupted monster) and `tests/game/agents/beat-plans.prop.test.ts` for Property 15
    - Run `npm test`
    - _Requirements: 11.1, 11.3, 11.4, 11.9_

  - [x] 7.2 MCP client over `fetch`
    - Create `game/agents/mcp-client.ts`: JSON-RPC `tools/call` to `VITE_MCP_URL` with `AbortController` at the deadline, one in-flight request per monster, response validation, `null` for any failure; the browser never imports the MCP SDK
    - Add `game/vite-env.d.ts` entry for `VITE_MCP_URL`
    - Add `tests/game/agents/mcp-client.test.ts` with a fake `fetch`: success, network error, HTTP 500, bad JSON, invalid plan shape, abort at the deadline, second request refused while one is in flight
    - Run `npm test`
    - _Requirements: 11.2, 11.4, 11.9, 11.13_

  - [x] 7.3 Coordinator, app wiring and fallback behaviour
    - Create `game/agents/coordinator.ts` with an injected clock, client, `isDev` flag and `warn` function: acts at beat phase 0, builds the snapshot from predicted starts, computes local plans, sends one request per released monster, stores pending plans for the next Beat, drops entries on `resetEpoch` change, records sources, and calls `warn("Plan mismatch: <monster> beat <n>")` once per in-time mismatch in a Dev_Build only
    - Wire it into `game/app.ts` and `game/main.ts`: with `VITE_MCP_URL` unset, `client` is `null` and no request is sent; the only `console` call in the game client is the Dev_Build warning
    - Add `tests/game/agents/coordinator.test.ts` for the fallback (server down, 500 response, slower than the deadline: the game keeps running and sources read local), the mismatch replacement and the Dev-only `console.warn`, no request when the URL is unset, and no `console.error` call from application code with the URL set and the server down (a spy on `console.error` stays empty; the browser's own failed-`fetch` lines are not part of the test)
    - Add `tests/game/agents/plan-ahead.prop.test.ts` for Property 16 with a fake client in three modes (correct, none, slower than the deadline): equal Game_States after every Tick
    - Run `npm test`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.9, 11.10, 11.12, 17.6, 18.9, 18.10, 18.11_

- [x] 8. Agents badge
  - [x] 8.1 Badge model, element and layout rectangles
    - Create `game/agents/badge-model.ts` (`badgeView`: `Agents: MCP` green only when the URL is set and every released monster's source is `server`, otherwise `Agents: local` amber; `aria-label` contains the text), `game/agents/badge.ts` (`<span id="agents-badge">`, no `role="status"`, sets text, class and `aria-label`), and `badgeRect` and `hudRects` in `game/render/layout.ts`
    - Add colours to `game/render/palette.ts` (dark text on `#a8f0b8` and on `#ffcf70`)
    - Add `tests/game/agents/badge-model.prop.test.ts` for Property 21, and `tests/game/agents/badge.test.ts` (happy-dom: text, tone class, accessible name, not inside `#live-region`, contrast at least 4.5:1 with `contrastRatio`, no overlap with score, lives and timers and fully visible at 1280×720, 1920×1080 and 1080×1729)
    - Run `npm test`
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 18.13_

  - [x] 8.2 Show the badge in the shell
    - Add the badge to `game/index.html`, `game/styles.css` and `game/ui/shell.ts`; show it only while the Screen is `playing` or `paused`; feed it from `coordinator.lastSources()` and `Boolean(import.meta.env.VITE_MCP_URL)`
    - Add `tests/game/ui/badge-shell.test.ts`: hidden on the menu, shown while playing, "Agents: local" before the first Beat and with the URL unset, "Agents: MCP" when every source is `server`
    - Run `npm test`
    - _Requirements: 12.1, 12.4, 12.5, 18.9, 18.13_

- [x] 9. Intent bubbles
  - [x] 9.1 Bubble model (pure)
    - Create `game/agents/bubble-model.ts` (`updateBubbles`, `clampBubble`): new bubble when `intentSeq` changes, 90-Tick lifetime, one per monster, cleared when the Screen is not `playing`, clamped inside the canvas, never writes to Game_State
    - Add `tests/game/agents/bubble-model.prop.test.ts` for Property 22 and `tests/game/agents/bubble-model.test.ts` (lifetime of exactly 90 Ticks, replacement, edge clamp on all four sides)
    - Run `npm test`
    - _Requirements: 13.1, 13.2, 13.6, 13.8, 13.11, 18.14_

  - [x] 9.2 Bubble layer (HTML)
    - Create `game/agents/bubble-layer.ts`: `<div id="bubble-layer" aria-hidden="true">` over the canvas with `pointer-events: none`, one reusable element per monster updated in place, 13 px text, border in the monster's colour, background `rgba(26, 11, 46, 0.88)`, `hidden` toggle with no transition under Reduce_Motion; add styles in `game/styles.css`
    - Add `tests/game/agents/bubble-layer.test.ts` (happy-dom: font size at least 12 px, contrast at least 4.5:1, outside `#live-region`, no element creation per update, Reduce_Motion has no transition)
    - Run `npm test`
    - _Requirements: 13.3, 13.5, 13.7, 13.10, 18.14_

  - [x] 9.3 Anchors from both renderers and wiring
    - Add `monsterAnchors(state, alpha)` to the Renderer interface; Renderer_3D projects each monster's head point with `projectToCanvas`, Renderer_2D uses `toScreen` and the sprite radius; `null` when behind the camera or off screen
    - Wire the bubble model and layer into `game/app.ts` so Intents come from the Game_State
    - Add `tests/game/render3d/anchors.test.ts` and `tests/game/render/anchors.test.ts` (anchor above the head, equals the projection of the monster's interpolated position, `null` off screen) and `tests/game/agents/bubble-wiring.test.ts` (a Plan_Change shows a bubble, the same text for a server plan and a local plan)
    - Run `npm test`
    - _Requirements: 13.1, 13.4, 13.9, 13.11, 18.14_

- [x] 10. Monster looks in 3D and 2D
  - [x] 10.1 Generalise the rig to four monsters
    - Create `game/render3d/monster-parts.ts` (shared part types) and `game/render3d/monster-rigs.ts` (`MonsterRig[4]`, `monsterForm(state, i, config)` with the existing active, frightened, flash and den rules and the Reduce_Motion non-flashing change); keep Wolfy's parts unchanged and let slots 1 to 3 reuse the Wolfy look for now; edit `actor-meshes.ts`, `actors.ts` and `scene.ts` to use the rig list
    - Disc colours exported from `game/render3d/readability.ts` and used by `game/render/palette.ts`: Wolfy `#ff4040` (existing `WOLFY_DISC_COLOUR`, unchanged), Drac `#a35cff`, Mummie `#e8c547`, Franky `#3f7bff`; discs use instanced slots 1 to 4
    - Add `tests/game/render3d/monster-form.test.ts` (form per mode and timer, flash only in the final 2 s, no flash under Reduce_Motion, den form differs) and extend `tests/game/render3d/actor-disc.test.ts` for Property 23 (disc colours pairwise ΔE at least 25 and different from Woody `#fff1d6` and frightened `#7fe0d0`; if a pair fails, adjust that colour within its hue family and record the final value)
    - Run `npm test`
    - _Requirements: 14.3, 14.4, 14.6, 14.7, 14.8, 14.9, 14.12, 14.13_

  - [x] 10.2 Drac model
    - Create `game/render3d/monster-drac.ts`: active (tall narrow body, pale oval face under a hood, hooded wedge cape, fangs, lime eyes; no collar part, no widow's-peak part), frightened (shrunk, wrapped cape, drooping hood) and den (cape cocoon) part lists, built in code only
    - Add `tests/game/render3d/monster-drac.test.ts`: at most 4 merged meshes and 1,500 triangles per visible form, no external asset, silhouette bounds differ from Wolfy, a hood part exists and no part is named like a collar
    - Run `npm test`
    - _Requirements: 14.1, 14.2, 14.3, 14.6, 14.8_

  - [x] 10.3 Mummie model
    - Create `game/render3d/monster-mummie.ts`: stacked beige discs with offset dark band, arm stub, lime eyes in a dark gap; frightened (bandage ball, loose strip) and den (flat wrapped lump) forms
    - Add `tests/game/render3d/monster-mummie.test.ts` with the same budget and silhouette checks
    - Run `npm test`
    - _Requirements: 14.1, 14.2, 14.3, 14.6, 14.8_

  - [x] 10.4 Franky model
    - Create `game/render3d/monster-franky.ts`: patchwork body of mismatched limb blocks (unequal arms and legs), visible stitch seams, a rounded off-centre-seam head, a small glowing electric-blue chest spark, lime eyes; **no green skin, no neck bolts, no flat-top head**; frightened (slumped, spark dimmed) and den (seated block) forms
    - Add `tests/game/render3d/monster-franky.test.ts` with the same budget and silhouette checks, plus: limb blocks differ in size, a seam part and a chest spark part exist, the body material is not green, the head part is not a flat-topped box
    - Run `npm test`
    - _Requirements: 14.1, 14.2, 14.3, 14.6, 14.8, 14.10_

  - [x] 10.5 IP review test for the three new designs
    - Add `tests/ip-monsters.test.ts`: scan every new monster file, test, palette and string for the forbidden names (Pac-Man, Blinky, Pinky, Inky, Clyde) and for part names such as `bolt`, `electrode`, `neckBolt`, `collar` and `widow`; assert the Franky part lists contain no neck-bolt part and no green body colour, and the Drac part lists contain no collar part
    - Record the review reasoning (Q2, Forest to confirm) for Drac's hooded cape and pale face, Franky's patchwork seams and blue spark, and Mummie's bandage wraps in a short comment block at the top of each model file, and add a short "IP review" paragraph with the same result to `docs/monster-agents-baseline.md`
    - Run `npm test`
    - _Requirements: 14.10_

  - [x] 10.6 Wire the three models into the scene, sizes and Frame_Budget
    - Use the new part lists in `monster-rigs.ts`; set model heights (Wolfy 22, Drac 24, Mummie 20, Franky 24) and footprints; apply `actorFactor` per monster; turn each monster to face its movement
    - If the new total exceeds 40 draw calls, apply the contingency: add a `color` vertex attribute to `mergeGeometries` and one `MeshStandardMaterial({ vertexColors: true })` per monster so each uses 2 draw calls
    - Extend `tests/game/render3d/scene-budget.test.ts` (all four monsters, Woody, pickups and discs: at most 40 draw calls and 120,000 triangles, measured values recorded against `BASELINE_DRAW_CALLS`), `tests/game/render3d/actor-size.test.ts` (each monster at least 28 CSS px, 24 where the footprint cap binds, at the three Test_Viewports) and `tests/game/render3d/scene-update.test.ts` (no per-frame allocation of geometry, materials, textures or vectors; facing follows movement)
    - Run `npm test`
    - _Requirements: 14.2, 14.5, 14.9, 14.11, 14.12, 14.13, 18.15_

  - [x] 10.7 Renderer_2D sprites
    - Create `game/render/monster-sprites.ts`: Drac (hood triangle over a pale face, wedge cape), Mummie (rounded body, two bandage lines), Franky (rounded head, two unequal limb blocks, zig-zag seam line, small blue spark dot), Wolfy's shape as before but drawn in the disc red `#ff4040` instead of `palette.wolfy` (update the existing 2D tests that assert the old colour); frightened sprite with the existing colour and a wavy lower edge; waiting sprite small with a dotted outline; no wobble under Reduce_Motion; draw with canvas path calls only; edit `game/render/renderer.ts` to draw all four, leaving all other drawing unchanged
    - Add `tests/game/render/monster-sprites.test.ts` with a mock context: each sprite issues different path calls, colours match the disc colours, contrast at least 3:1 against the street colour, frightened and waiting differ in shape, Reduce_Motion has no animation, no image drawn
    - Run `npm test`
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8_

- [x] 11. Browser graph, bundle and full verification
  - [x] 11.1 Browser-graph test covers `/mcp-server` and `node:`
    - Extend the existing Browser_Graph_Test so it walks the import graph from `game/main.ts` and fails on any `node:` module, any module under `/mcp-server`, any import of `@modelcontextprotocol/sdk`, `zod` or `maze/node.ts`; add a deliberate failing-fixture case to prove the check detects each one
    - Run `npm test`
    - _Requirements: 7.12, 17.3, 18.16_

  - [x] 11.2 Full verification and bundle size
    - Run these as separate PowerShell commands and fix every failure: `npm test`, `npm run test:prop`, `npm run typecheck`, `npm run build`, `npm run check:bundle`; the gzip total must stay at or below 250 KB and the build must print no warnings
    - Re-run the Docker proof (Docker is available on this machine) as separate commands: `docker build --no-cache -t kiroween-ci .` then `docker run --rm kiroween-ci npm ci` then `docker run --rm kiroween-ci npm test`
    - Add `tests/monster-agents-checks.test.ts` asserting the five npm scripts exist, no `^` or `~` pins, and the `.kiro/settings/mcp.json` and `.env.example` files are present
    - Do not touch port 5173 and do not edit `docs/kiro-usage-log.md`
    - _Requirements: 17.3, 17.4, 17.5, 18.19_

- [x] 12. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- All tasks and sub-tasks are required. There are no optional tasks.
- Each task adds its own tests, and `npm test` must pass at the end of each one.
- Property tests carry the tag `monster-agents, Property N: <title>`, run at least 100 cases with a fixed seed, and live in `*.prop.test.ts` files for `npm run test:prop`.
- All 16 former open questions are resolved in `requirements.md` (Resolved Questions) and `design.md` (Resolved questions). Only Q2 (Franky and Drac design) and Q13 (server role) are marked Forest to confirm; work goes ahead as written.
- If the four-monster scene cannot fit in 40 draw calls and 120,000 triangles after the vertex-colour contingency, stop and report; raising the budget is Forest's decision (Q15).
- Requirement 19 (two rounds in Chrome, Kiro listing the three tools, the `?fps=1` meter) is checked by Claude by hand and recorded in the usage log by Claude.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1"] },
    { "id": 2, "tasks": ["2.2", "2.8", "6.1"] },
    { "id": 3, "tasks": ["2.3", "2.4", "2.5", "2.6"] },
    { "id": 4, "tasks": ["2.7"] },
    { "id": 5, "tasks": ["2.9", "4.1", "6.2", "7.2"] },
    { "id": 6, "tasks": ["4.2", "6.3", "6.4", "8.1", "9.1", "10.1"] },
    { "id": 7, "tasks": ["4.3", "6.5", "9.2", "10.2", "10.3", "10.4", "10.7"] },
    { "id": 8, "tasks": ["4.4", "7.1", "10.5"] },
    { "id": 9, "tasks": ["4.5", "10.6"] },
    { "id": 10, "tasks": ["4.6", "7.3"] },
    { "id": 11, "tasks": ["8.2"] },
    { "id": 12, "tasks": ["9.3"] },
    { "id": 13, "tasks": ["11.1"] },
    { "id": 14, "tasks": ["11.2"] }
  ]
}
```
