# Requirements Document

## Introduction

The `monster-agents` feature is the headline of the pitch: four monsters, each an AI agent that plans its moves through an MCP server, hunt Woody through a maze built from real streets. The feature adds three monsters (Drac, Mummie and Franky) next to Wolfy, gives each monster its own deterministic personality in the shared `/planner`, and puts the planner behind a Model Context Protocol server in `/mcp-server`. The game calls that server once per monster per replan beat. The game stays fully playable, and its state stays identical, when the server is off, slow or broken.

The feature covers the planner API and four personalities, the MCP server (tools, two transports, CORS, environment variables), the Kiro MCP configuration, the game-side client with a deadline and a local fallback, the plan-one-beat-ahead rule that keeps the Simulation deterministic, the Agents badge, HTML intent bubbles, the four-monster Simulation (staggered release, per-monster catch, escalating frightened scores), the 3D and 2D looks of the three new monsters, and the tests for all of it.

Sources: `docs/spec-inputs/monster-agents_input_2026.11.14.0158.md`, `docs/spec-inputs/monster-agents_addendum_2026.11.14.0635.md` (the addendum wins where the two differ), all steering files, the clarify answers for this spec, the approved `game-loop`, `render-3d` and `render-3d-readability` specs, and the current code in `/planner`, `/game/sim` and `/game/render3d`.

Clarify answers carried into this document: the Streamable HTTP transport is stateless and listens on the port in the environment variable `MCP_PORT` (default 8787) at the address in `MCP_HOST` (default `127.0.0.1`). The allowed browser origin comes from the environment variable `MCP_CORS_ORIGIN` (default `http://localhost:5173`). These variables are listed in `.env.example`. The frightened-catch score chain is 200, 400, 800, 1600; it restarts at 200 with each new Power_Up and stays at 1600 after the fourth catch of one chain.

This feature changes existing behaviour in these places. Where this document and an earlier spec disagree on a listed point, this document wins and the affected tests are updated:

- `game-loop` Requirement 9 (one Wolfy that replans at once from Woody's current Position) is replaced by Requirements 9 and 11 of this document (four Monsters with staggered release, and plan one Beat ahead). The Wolfy target rule of `game-loop` 9.2 is replaced by the trail rule in Requirement 2 of this document.
- `game-loop` Requirements 11 and 12 (one monster, a flat 200-point catch, one shared Den_Wait) are replaced by Requirements 9 and 10 of this document.
- `Game_State.wolfy` becomes a list of four Monster_States. Renderer_2D, Renderer_3D, the HUD code and their tests are updated to read the list.
- The `render-3d-readability` Frame_Budget of 40 draw calls and 120,000 triangles stays in force and now applies with all four monsters on screen.

Constraints on this work: the Vite dev server on port 5173 is left running and untouched, and `docs/kiro-usage-log.md` is not edited (Claude keeps it). Every test listed here is a required deliverable. The 16 former Open Questions are resolved in the section Resolved Questions at the end of this document. Questions 2 (Franky and Drac design) and 13 (server role) stay marked "confirmed by Forest 2026-11-14 12:25" and go ahead as written until Forest overrules them with a local change.

Out of scope: typed addresses (`any-address`), hosting (`ship`), any LLM text or taunts, final character art (the character polish cycle restyles all four monsters), sound, touch controls, and changes to `maze-core`.

## Glossary

- **Game**: The browser application in `/game` that composes the Simulation, input, renderers and HTML shell.
- **Simulation**: The pure, deterministic game logic in `game/sim`. It reads no clock, storage, DOM or network and never calls `Math.random`.
- **Planner**: The pure deterministic module in `/planner`, shared by the Game and the MCP_Server.
- **Maze**, **Junction**, **Corridor**, **Corridor_ID**, **Position**, **Neighbourhood_ID**, **Traversal**, **Plan**, **Path_Length**, **Den**, **Replan_Interval**, **Frightened_Mode**, **Frightened_Timer**, **Den_Wait**, **Grace_Period**, **Start_Countdown**, **Power_Up**, **Tick**, **Woody_Speed**, **Catch_Radius**: As defined in `game-loop` and `maze-core`.
- **Woody**: The puppy, the player character.
- **Monster**: One of the four enemy characters: Wolfy, Drac, Mummie or Franky.
- **Personality**: The planning behaviour of one Monster. The four Personalities are Scent_Tracker (Wolfy), Interceptor (Drac), Ambusher (Mummie) and Wanderer_Charger (Franky).
- **Monster_State**: The Simulation record of one Monster: name, Position, current Plan, last completed Traversal, mode (normal or frightened), Den_Wait remaining and release state.
- **Woody_Trail**: The list of the last 8 Positions that Woody occupied at 0.25 s (15 Tick) intervals, oldest first.
- **Trail_Reach**: The Path_Length of 8 m within which Wolfy counts a Woody_Trail point as reached.
- **Look_Ahead**: The distance of 60 m along Woody's Heading that Drac looks ahead.
- **Beat**: One Replan_Interval of 1 s (60 Ticks at 60 Hz). Beats are numbered from 0 by the Beat_Index.
- **World_Snapshot**: The input of one planning call: Neighbourhood_ID, Maze seed, Beat_Index, Woody's Position, Woody's Heading, the Woody_Trail, and the name, Position, mode and last Traversal of every Monster.
- **Monster_Plan**: The result of one planning call: a Plan plus an Intent.
- **Intent**: A short English line, built from a fixed template and the data of the Monster_Plan, that says what a Monster is doing, for example "cutting you off at 5th Avenue & Market Street".
- **Junction_Label**: The text that names a Junction in an Intent: "A & B" for two distinct street names (sorted alphabetically), "A" for one street name, or the text "the next junction" when no street name is known for the Junction.
- **Street_Name_Lookup**: A pure lookup from Junction to street names, derived from the OSM `name` tags of a cached preset. It lives outside `maze-core` and is shared by the Game and the MCP_Server.
- **Plan_Change**: The event that the destination Junction or Position of the Plan applied to a Monster differs from the destination of the Plan that the same Monster applied before.
- **Plan_Source**: Where an applied Monster_Plan came from: `server` or `local`.
- **Local_Plan**: A Monster_Plan computed in the browser by the shared Planner.
- **Server_Plan**: A Monster_Plan returned by the MCP_Server `plan_move` tool.
- **MCP_Server**: The Node.js and TypeScript server in `/mcp-server`, built on the official MCP TypeScript SDK, that exposes the Planner as MCP tools.
- **MCP_Tool**: One of `list_monsters`, `plan_move` and `describe_maze`.
- **Stdio_Transport**: The MCP transport over standard input and output, used by Kiro and local tools.
- **Http_Transport**: The MCP Streamable HTTP transport, used by the browser Game, run in stateless mode.
- **MCP_Client**: The browser module that calls `plan_move` over the Http_Transport.
- **Plan_Deadline**: The time allowed for a Server_Plan to arrive, measured from the start of the Beat in which the request was sent. The default is 600 ms (was 150 ms until 2026-11-29; raised by Forest for the public host, see the note under Requirement 11).
- **Agents_Badge**: The HTML element in the HUD band that shows "Agents: MCP" or "Agents: local".
- **Bubble_Layer**: The HTML container, stacked over the canvas, that holds the Intent_Bubbles.
- **Intent_Bubble**: One HTML speech-bubble element that shows the Intent of one Monster.
- **Release_Interval**: The time between the releases of consecutive Monsters from the Den. The default is 2 s and the value is configurable in the Game configuration.
- **Catch_Chain**: The sequence of frightened catches scored since the last Power_Up was taken.
- **Release_Clock**: The timer that counts Ticks from the start of the release schedule of a round, a life or a stage start, and decides when each Monster leaves the Den.
- **Charge_Range**: The Path_Length from Franky to Woody within which Franky charges. The default is 120 m.
- **Charge_Stop_Range**: The Path_Length of 1.5 times the Charge_Range (180 m by default). A charging Franky keeps charging until Woody is farther away than this.
- **Charge_Boost**: The speed multiplier that Franky has while charging. The default is 1.1, so that Franky's charging speed (49.5 m/s) stays below Woody_Speed (50 m/s).
- **MCP_Host**: The address on which the Http_Transport listens, from the environment variable `MCP_HOST`. The default is `127.0.0.1`.
- **Mummie_Speed_Ratio**: The ratio of Mummie's normal speed to Wolfy's normal speed. The default is 0.8.
- **Kiro_MCP_Config**: The file `.kiro/settings/mcp.json`.
- **Env_Example**: The file `.env.example`.
- **Dev_Build**: A build served by the Vite dev server or run under Vitest, where `import.meta.env.DEV` is true.
- **Renderer_3D**, **Renderer_2D**, **Actor**, **Actor_Disc**, **Actor_Height_Px**, **Actor_Footprint_Cap**, **Frame_Budget**, **Test_Viewports**, **Reduce_Motion**: As defined in `render-3d` and `render-3d-readability`.
- **Browser_Graph_Test**: The existing test that checks that no `node:` module is reachable from `game/main.ts`.
- **Test_Suite**: The Vitest and fast-check tests in `/tests`.

## Requirements

### Requirement 1: One planner API for four Personalities

**User Story:** As a developer, I want one pure function that plans every Monster's move, so that the browser and the MCP server produce identical plans.

#### Acceptance Criteria

1. THE Planner SHALL export `planMonster`, a pure function from a Personality, a maze index, a Monster_State and a World_Snapshot to a result that holds either a Monster_Plan or a typed PlannerError.
2. WHEN `planMonster` is called twice with equal arguments, THE Planner SHALL return equal results.
3. THE Planner SHALL return a Plan in which every Traversal runs along an existing Corridor and consecutive Traversals share a Junction.
4. THE Planner SHALL return a Plan whose length equals the sum of its Traversal lengths within 0.001 m.
5. IF the World_Snapshot or the Monster_State names a Junction or Corridor that does not exist in the Maze, THEN THE Planner SHALL return a typed PlannerError that names the unresolved reference and SHALL NOT throw an exception.
6. THE Planner SHALL NOT mutate the Maze, the maze index, the Monster_State or the World_Snapshot.
7. THE Planner SHALL contain no call to `Math.random`, `Date.now`, `new Date` or `performance.now`.
8. THE Planner SHALL keep its public input and output types free of DOM and Node.js dependencies.
9. THE Simulation SHALL obtain every Monster_Plan from `planMonster` and SHALL contain no pathfinding of its own.
10. THE Planner SHALL keep every source file at or below about 300 lines, with one module per Personality.

### Requirement 2: Wolfy, the scent tracker

**User Story:** As a player, I want Wolfy to follow the trail I have run, so that Wolfy catches up with me on long streets.

#### Acceptance Criteria

1. WHILE Wolfy is in normal mode and the Woody_Trail holds a point that is farther than the Trail_Reach from Wolfy by Path_Length, THE Planner SHALL plan Wolfy's route to the oldest such point.
2. WHILE Wolfy is in normal mode and the Woody_Trail holds no point that is farther than the Trail_Reach from Wolfy, THE Planner SHALL plan Wolfy's route to Woody's current Position.
3. THE Planner SHALL plan the route of the Scent_Tracker by shortest Path_Length, with the Corridor_ID tie-break of `game-loop` Requirement 10.8.
4. WHEN the Scent_Tracker has reached every point of the Woody_Trail, THE Planner SHALL plan the next route to Woody's current Position.
5. THE Planner SHALL produce an Intent for Wolfy that names the Junction_Label of the destination of the Plan, for example "tracking scent to 5th Avenue & Market Street".

### Requirement 3: Drac, the interceptor

**User Story:** As a player, I want Drac to head for where I am going, so that I have to think about my route and not only run away.

#### Acceptance Criteria

1. WHILE Drac is in normal mode and Woody has a non-zero Heading, THE Planner SHALL plan Drac's route to the Junction that Woody reaches next when Woody keeps his current direction of travel, or to the Position at the Look_Ahead along that direction when that Position is nearer to Woody than the Junction.
2. WHILE Drac is in normal mode and Woody has a zero Heading, THE Planner SHALL plan Drac's route to Woody's current Position.
3. THE Planner SHALL plan the route of the Interceptor by shortest Path_Length, with the Corridor_ID tie-break of `game-loop` Requirement 10.8.
4. THE Planner SHALL produce an Intent for Drac that names the Junction_Label of the destination of the Plan, for example "cutting you off at 5th Avenue & Market Street".

### Requirement 4: Mummie, the ambusher

**User Story:** As a player, I want Mummie to be slow but to block my escape at junctions, so that a slow monster is still a threat.

#### Acceptance Criteria

1. WHILE Mummie is in normal mode, THE Planner SHALL plan Mummie's route to the Junction, among the Junctions adjacent to Woody's next Junction, that has the greatest Path_Length to the nearest other Monster.
2. WHEN two or more candidate Junctions tie for the greatest Path_Length, THE Planner SHALL choose the candidate with the smaller Junction_ID.
3. IF Woody's next Junction has no adjacent Junction other than the Junction that Woody comes from, THEN THE Planner SHALL plan Mummie's route to Woody's next Junction.
4. THE Simulation SHALL move Mummie in normal mode at the Mummie_Speed_Ratio multiplied by Wolfy's normal speed.
5. THE Planner SHALL produce an Intent for Mummie that names the Junction_Label of the destination of the Plan, for example "blocking the way at 5th Avenue & Market Street".

### Requirement 5: Franky, the wanderer and charger

**User Story:** As a player, I want Franky to wander until I come close and then charge, so that I get a warning and a sudden threat.

#### Acceptance Criteria

1. WHILE Franky is in normal mode, is not charging and the Path_Length from Franky to Woody is greater than the Charge_Range, THE Planner SHALL plan Franky's route to a wander target chosen from the Maze, the Maze seed, the Beat_Index and Franky's name by a seeded pseudo-random generator.
2. WHEN the Maze, the seed and the World_Snapshot are equal, THE Planner SHALL choose the same wander target on every run.
3. WHILE Franky is in normal mode and the Path_Length from Franky to Woody is at most the Charge_Range, THE Planner SHALL plan Franky's route to Woody's current Position by shortest Path_Length.
4. WHILE Franky charges, THE Simulation SHALL move Franky at the Charge_Boost multiplied by Franky's normal speed.
5. THE Planner SHALL produce an Intent for Franky that differs between wandering and charging, for example "wandering the streets" and "charging at you".
6. WHILE Franky is in normal mode and charging, and the Path_Length from Franky to Woody is at most the Charge_Stop_Range, THE Planner SHALL plan Franky's route to Woody's current Position by shortest Path_Length.
7. WHEN Franky is charging and the Path_Length from Franky to Woody becomes greater than the Charge_Stop_Range, THE Planner SHALL end the charge and plan a wander target as in criterion 1.

### Requirement 6: Frightened behaviour and Intent templates

**User Story:** As a player, I want every monster to run away when I take a power-up, and I want every monster's line to match what it does.

#### Acceptance Criteria

1. WHILE a Monster is in frightened mode, THE Planner SHALL plan one step by the existing flee rule (`planFlee`) away from Woody's Position, for all four Personalities.
2. THE Planner SHALL produce an Intent for a Monster in frightened mode that says the Monster is fleeing.
3. THE Planner SHALL build every Intent from a fixed template and the data of the Monster_Plan, with no random choice, no clock and no language model.
4. WHEN two calls receive equal arguments, THE Planner SHALL return equal Intent strings.
5. THE Planner SHALL return an Intent of at most 40 characters.
6. IF no street name is known for a Junction named in an Intent, THEN THE Planner SHALL use the text "the next junction" for that Junction_Label.
7. WHEN two or more distinct street names are known for a Junction, THE Street_Name_Lookup SHALL give the Junction_Label "A & B" built from the first two names in alphabetical order, and WHEN exactly one street name is known, THE Street_Name_Lookup SHALL give that name as the Junction_Label.
8. THE Street_Name_Lookup SHALL be a pure function of the Maze and the OSM `name` tags of the cached preset, shared by the Game and the MCP_Server, and SHALL NOT be part of `maze-core`.

### Requirement 7: MCP server tools

**User Story:** As a developer, I want the planner exposed as MCP tools, so that Kiro, the browser and other tools can call the same monster agents.

#### Acceptance Criteria

1. THE MCP_Server SHALL live in `/mcp-server`, run on Node.js, be written in TypeScript and use the official MCP TypeScript SDK.
2. THE MCP_Server SHALL expose the MCP_Tools `list_monsters`, `plan_move` and `describe_maze`, each with a declared input schema.
3. WHEN `list_monsters` is called, THE MCP_Server SHALL return the four Monsters with their name, Personality and a one-line description.
4. WHEN `plan_move` is called with a monster name, a Neighbourhood_ID, the Monster_State fields, Woody's Position, Heading and Woody_Trail, and the other Monsters' Positions, THE MCP_Server SHALL call the shared `planMonster` function and return the Plan and the Intent.
5. WHEN `describe_maze` is called with a Neighbourhood_ID, THE MCP_Server SHALL return the Junction count, the Corridor count and the street names of the cached preset for that Neighbourhood_ID.
6. THE MCP_Server SHALL load cached presets through `maze/node.ts`.
7. IF an MCP_Tool receives a monster name or Neighbourhood_ID that is unknown, THEN THE MCP_Server SHALL return a tool error result that names the unknown value and SHALL keep running.
8. IF an MCP_Tool receives input that fails its schema, THEN THE MCP_Server SHALL return a tool error result that names the invalid field and SHALL keep running.
9. IF `planMonster` returns a PlannerError, THEN THE MCP_Server SHALL return a tool error result that carries the error kind.
10. WHEN `plan_move` is called twice with equal input, THE MCP_Server SHALL return equal output.
11. THE MCP_Server SHALL contain no call to `Math.random`, `Date.now`, `new Date` or `performance.now` in the code that computes a plan.
12. THE Game build SHALL contain no module of `/mcp-server` and no module that imports `node:` built-ins, so that the Browser_Graph_Test stays green.

### Requirement 8: Transports, port and CORS

**User Story:** As a developer, I want the server reachable from Kiro over stdio and from the browser over HTTP, so that one server serves both.

#### Acceptance Criteria

1. THE MCP_Server SHALL support the Stdio_Transport and the Http_Transport.
2. WHEN a developer runs `npm run mcp`, THE MCP_Server SHALL start on the Stdio_Transport.
3. WHEN a developer runs `npm run mcp:http`, THE MCP_Server SHALL start on the Http_Transport.
4. WHILE the MCP_Server runs on the Stdio_Transport, THE MCP_Server SHALL write nothing to standard output except MCP protocol messages, and SHALL write log lines to standard error.
5. THE Http_Transport SHALL run in stateless mode, so that each request is handled without a stored session.
6. THE Http_Transport SHALL listen on the port given by the environment variable `MCP_PORT`, with the default 8787 when the variable is unset.
7. THE Http_Transport SHALL send an `Access-Control-Allow-Origin` header equal to the value of the environment variable `MCP_CORS_ORIGIN`, with the default `http://localhost:5173` when the variable is unset.
8. WHEN the Http_Transport receives a CORS preflight request from the allowed origin, THE MCP_Server SHALL answer with the allowed methods and headers and no body.
9. IF a request carries an `Origin` header that differs from the value of `MCP_CORS_ORIGIN`, THEN THE Http_Transport SHALL omit the `Access-Control-Allow-Origin` header from the response.
10. IF the value of `MCP_PORT` is not an integer from 1 to 65535, THEN THE MCP_Server SHALL exit with a message on standard error that names the variable.
11. THE Env_Example SHALL list `MCP_PORT`, `MCP_HOST`, `MCP_CORS_ORIGIN` and `VITE_MCP_URL`, each with a safe default and a one-line comment.
12. THE MCP_Server SHALL read all configuration from environment variables and SHALL commit no real `.env` file.
13. THE Http_Transport SHALL bind to the address given by the environment variable `MCP_HOST`, with the default `127.0.0.1` when the variable is unset.

### Requirement 9: Four Monsters in the Simulation, with staggered release

**User Story:** As a player, I want the four monsters to leave the den one after another, so that the pressure builds and I can learn each behaviour.

#### Acceptance Criteria

1. WHEN a round begins, THE Simulation SHALL place all four Monsters at the Den and SHALL hold them there until their release.
2. THE Game_State SHALL hold one Monster_State for each of Wolfy, Drac, Mummie and Franky, in that order.
3. WHEN the Release_Clock reaches 0 s, THE Simulation SHALL release Wolfy, and WHEN the Release_Clock reaches 1, 2 and 3 times the Release_Interval, THE Simulation SHALL release Drac, Mummie and Franky in that order.
4. THE Release_Clock SHALL start at the end of the Grace_Period of the round, so that Wolfy leaves the Den at that moment.
5. WHEN the Start_Countdown follows a life loss or a stage start, THE Simulation SHALL hold all four Monsters at the Den and SHALL restart the Release_Clock.
6. THE Game configuration SHALL expose the Release_Interval, the Mummie_Speed_Ratio, the Charge_Range and the Charge_Boost.
7. WHILE a Monster is held at the Den, THE Simulation SHALL keep that Monster's Position at the Den Junction.
8. THE Simulation SHALL keep every Monster on a Corridor or a Junction in every Tick, with a change of Position of at most one Tick of that Monster's speed.
9. THE Simulation SHALL run each Monster's Den_Wait separately, so that catching one Monster leaves the other three Monsters unchanged.
10. WHEN the same initial Game_State, Maze and Input_Events are given twice, THE Simulation SHALL produce equal Game_States after every Tick.

### Requirement 10: Catches and escalating frightened scores

**User Story:** As a player, I want each monster to be catchable when it is frightened, and I want each further catch in one power-up to be worth more, so that taking a power-up pays off.

#### Acceptance Criteria

1. WHEN Woody takes a Power_Up, THE Simulation SHALL set the Frightened_Timer to 8 s, set every Monster that is not held in the Den after a catch to frightened mode, and restart the Catch_Chain at its first step.
2. WHEN Woody and a Monster in frightened mode are within the Catch_Radius, THE Simulation SHALL add the next Catch_Chain value to the score, where the values are 200, 400, 800 and 1600 in order.
3. WHEN the Catch_Chain has reached 1600, THE Simulation SHALL add 1600 for each further frightened catch until Woody takes the next Power_Up.
4. WHEN Woody catches a frightened Monster, THE Simulation SHALL send that Monster to the Den, end frightened mode for that Monster only, and start that Monster's Den_Wait of 3 s.
5. WHEN Den_Wait of a Monster ends, THE Simulation SHALL release that Monster in frightened mode when a Power_Up was taken after the catch and the Frightened_Timer is still running, and in normal mode otherwise.
6. WHEN the Frightened_Timer reaches 0, THE Simulation SHALL return every frightened Monster to normal mode.
7. WHEN Woody and a Monster in normal mode are within the Catch_Radius, THE Simulation SHALL reduce the lives by 1, reset Woody, send all four Monsters to the Den, end frightened mode, restart the Release_Clock and start the Start_Countdown, as in `game-loop` Requirement 11.
8. WHEN two or more Monsters in normal mode are within the Catch_Radius in the same Tick, THE Simulation SHALL reduce the lives by 1 and not by more.
9. WHEN Woody catches a frightened Monster in a Tick, THE Simulation SHALL reduce no life in that Tick, including when a Monster in normal mode is also within the Catch_Radius.
10. WHILE a Monster is held at the Den, THE Simulation SHALL not count a catch for that Monster.
11. WHEN the score rises through a catch, THE Simulation SHALL report the high-score change through the existing `highScore` Effect.
12. THE Game configuration SHALL hold the Catch_Chain values 200, 400, 800 and 1600 in one list.
13. WHILE a Monster is in frightened mode, THE Simulation SHALL move that Monster at 0.5 times the Woody_Speed, for all four Monsters.

### Requirement 11: Plan one beat ahead, with a local fallback

**User Story:** As a player and as a developer, I want the game to stay deterministic and never wait for the network, so that the server cannot change or stall a round.

#### Acceptance Criteria

1. WHEN Beat k starts, THE Game SHALL take the World_Snapshot S_k and compute the Local_Plan of every released Monster from S_k.
2. WHERE `VITE_MCP_URL` is set, WHEN Beat k starts, THE MCP_Client SHALL send one `plan_move` request per released Monster with the contents of S_k.
3. WHEN Beat k+1 starts, THE Game SHALL apply the Server_Plan of a Monster if that Server_Plan arrived before the Plan_Deadline and equals the Local_Plan of the same Monster (the Local_Plan verifies the Server_Plan), and SHALL apply the Local_Plan otherwise.
4. WHEN a Server_Plan arrives after the Plan_Deadline, THE MCP_Client SHALL drop that Server_Plan.
5. WHERE the build is a Dev_Build, WHEN a Server_Plan that arrived in time differs from the Local_Plan of the same Monster, THE Game SHALL write one `console.warn` line that names the Monster and the Beat_Index.
6. THE Simulation SHALL receive the applied Monster_Plans as data and SHALL perform no network call, wait or timer read.
7. WHEN the same Maze, seed and Input_Events are given with the server on, the server off and the server slower than the Plan_Deadline, THE Game SHALL produce equal Game_States after every Tick.
8. THE Game configuration SHALL hold the Plan_Deadline with the default 600 ms. (Changed from 150 ms on 2026-11-29, Forest's decision: on the free public host, plan_move answers took 100 to 730 ms and network round trips from outside the US West Coast exceed 150 ms. A Server_Plan is applied only at the start of the next Beat, 1 s after the request, so 600 ms leaves 400 ms spare and does not change determinism.)
9. IF the MCP_Server is unreachable, returns an error or returns an invalid Plan, THEN THE Game SHALL apply the Local_Plan for that Monster in that Beat and SHALL continue the round.
10. WHEN a mode change happens off the Beat (a Power_Up is taken, the Frightened_Timer ends, a Monster is released, a Den_Wait ends or a reset happens), THE Game SHALL compute the Local_Plan from the Game_State of that Tick and apply it at once, without a server call.
11. IF a Monster has no Monster_Plan from an earlier Beat and no off-Beat Local_Plan, THEN THE Simulation SHALL keep that Monster at its current Position until a Monster_Plan is applied.
12. WHERE `VITE_MCP_URL` is unset, THE Game SHALL send no network request and SHALL apply the Local_Plan of every Monster.
13. THE MCP_Client SHALL send no more than one in-flight request per Monster at a time.

### Requirement 12: Agents badge

**User Story:** As a viewer of the demo, I want to see whether the monsters are planning through the server, so that the MCP part of the pitch is visible.

#### Acceptance Criteria

1. THE Game SHALL show the Agents_Badge as an HTML element in the HUD band while a round is running.
2. WHEN every Monster_Plan applied at the last Beat came from the server, THE Agents_Badge SHALL show the text "Agents: MCP" with a green style.
3. WHEN at least one Monster_Plan applied at the last Beat came from the Local_Plan, THE Agents_Badge SHALL show the text "Agents: local" with an amber style.
4. WHERE `VITE_MCP_URL` is unset, THE Agents_Badge SHALL show "Agents: local".
5. WHEN no Beat has been applied yet in a round, THE Agents_Badge SHALL show "Agents: local".
6. THE Agents_Badge SHALL signal its state by its text and not by colour alone.
7. THE Agents_Badge SHALL keep a contrast ratio of at least 4.5:1 between its text and its background.
8. THE Agents_Badge SHALL stay fully visible, without overlapping the score, lives or timers, at each of the Test_Viewports of 1280×720, 1920×1080 and 1080×1729 CSS pixels.
9. THE Agents_Badge SHALL set an accessible name that states the current text.

### Requirement 13: Intent bubbles

**User Story:** As a viewer of the demo, I want each monster to say what it is planning, so that the AI agents are visible on screen.

#### Acceptance Criteria

1. WHEN a Plan_Change happens for a Monster while the Screen is playing, THE Game SHALL show that Monster's Intent in an Intent_Bubble for about 1.5 s (90 Ticks at 60 Hz).
2. THE Game SHALL show at most one Intent_Bubble per Monster at a time, and a new Intent for the same Monster SHALL replace the Intent_Bubble of that Monster.
3. THE Bubble_Layer SHALL be an HTML container stacked over the canvas, with each Intent_Bubble an HTML element.
4. THE Game SHALL anchor each Intent_Bubble to the projected screen position of the head of its Monster, above the head, in both Renderer_3D and Renderer_2D.
5. THE Game SHALL draw the text of an Intent_Bubble at 12 CSS pixels or larger, with a soft border in the colour of its Monster, and a contrast ratio of at least 4.5:1 between the text and the bubble background.
6. THE Game SHALL keep each Intent_Bubble inside the visible canvas area by moving the bubble inward when the projected position is near an edge.
7. WHERE Reduce_Motion is on, THE Game SHALL show and remove each Intent_Bubble without animation.
8. WHILE the Screen is anything other than playing, THE Game SHALL show no Intent_Bubble.
9. THE Game SHALL produce the same Intent text for the same Monster_Plan whether the plan came from the server or from the Local_Plan.
10. THE Game SHALL keep the Intent_Bubbles out of the live region that announces Screen changes to assistive technology.
11. THE Game SHALL read Intents from the Game_State and the applied Monster_Plans, and SHALL write nothing to the Game_State.

### Requirement 14: Three new monsters in Renderer_3D

**User Story:** As a player, I want Drac, Mummie and Franky to look different from Wolfy and from each other, so that I can tell them apart at a glance.

#### Acceptance Criteria

1. THE Renderer_3D SHALL build Drac, Mummie and Franky from primitives in code, with no external model, texture or image file.
2. THE Renderer_3D SHALL give Drac a hooded cape and a pale face, Mummie a bandage-wrapped body in pale beige, and Franky a patchwork body with visible stitch seams, mismatched limb blocks and a small glowing electric-blue spark at the chest, so that the four silhouettes differ in shape as well as in colour.
3. THE Renderer_3D SHALL give each of the four Monsters glowing eyes.
4. THE Renderer_3D SHALL draw one Actor_Disc under each of the four Monsters in its own colour: Wolfy the existing disc red `#ff4040`, Drac violet `#a35cff`, Mummie sand yellow `#e8c547` and Franky electric blue `#3f7bff`, with each pair of the four colours, Woody's `#fff1d6` and the frightened `#7fe0d0` differing clearly.
5. WHILE the canvas size is any of the Test_Viewports, THE Renderer_3D SHALL draw each of the four Monsters with an Actor_Height_Px of at least 28 CSS pixels, or at least 24 CSS pixels where the Actor_Footprint_Cap binds, with the scale rule of `render-3d-readability` Requirement 4.
6. WHILE a Monster is in frightened mode, THE Renderer_3D SHALL draw that Monster with the frightened Actor_Disc colour `#7fe0d0` and a frightened shape that differs from its normal shape.
7. WHEN the Frightened_Timer is within its final 2 s, THE Renderer_3D SHALL flash or change the appearance of every frightened Monster, and WHERE Reduce_Motion is on, THE Renderer_3D SHALL use a non-flashing change.
8. WHILE a Monster waits in Den_Wait or is held at the Den, THE Renderer_3D SHALL draw that Monster in a form that differs in shape from its active and frightened forms.
9. WHEN a Monster moves, THE Renderer_3D SHALL turn that Monster to face its direction of movement.
10. THE Renderer_3D SHALL draw Franky with no green skin, no neck bolts and no flat-top head, and Drac with no widow's-peak hairline and no stand-up collar, and the design SHALL record a review of the three designs against the IP rules.
11. THE Renderer_3D SHALL submit at most 40 draw calls and at most 120,000 triangles in one frame for the Gaslamp Stage with all four Monsters, Woody, the pickups and the Actor_Discs present.
12. THE Renderer_3D SHALL use merged or instanced meshes per model part, and SHALL perform no per-frame allocation of geometry, materials, textures or vectors in the draw path.
13. THE Renderer_3D SHALL derive all new values from the Maze, the seed, the camera and the Game_State tick, with no call to `Math.random`.

### Requirement 15: Four monsters in Renderer_2D

**User Story:** As a player whose browser has no WebGL, I want to see and tell apart all four monsters, so that the 2D fallback still plays.

#### Acceptance Criteria

1. THE Renderer_2D SHALL draw Wolfy, Drac, Mummie and Franky as simple original vector sprites, each in the colour of its Actor_Disc in Renderer_3D.
2. THE Renderer_2D SHALL draw the four sprites so that they differ from each other and from Woody by shape and by colour.
3. THE Renderer_2D SHALL keep a contrast ratio of at least 3:1 between each sprite colour and the street colour it is drawn on.
4. WHILE a Monster is in frightened mode, THE Renderer_2D SHALL draw that Monster with the existing frightened colour and a shape cue that differs from its normal shape.
5. WHILE a Monster is held at the Den or in Den_Wait, THE Renderer_2D SHALL draw that Monster so that the player can tell that the Monster is waiting.
6. WHERE Reduce_Motion is on, THE Renderer_2D SHALL draw the Monsters without animation.
7. THE Renderer_2D SHALL draw the sprites with canvas drawing calls and no image file.
8. THE Renderer_2D SHALL keep all other drawing as before this feature.

### Requirement 16: Kiro MCP configuration

**User Story:** As a developer, I want Kiro to start the monster server by itself, so that I can list and call the monster tools while I build.

#### Acceptance Criteria

1. THE Game repository SHALL contain the Kiro_MCP_Config at `.kiro/settings/mcp.json`.
2. THE Kiro_MCP_Config SHALL start the MCP_Server on the Stdio_Transport through a command that works on Windows, macOS and Linux without a shell-specific syntax.
3. THE Kiro_MCP_Config SHALL contain no secret and no absolute path.
4. WHEN Kiro loads the Kiro_MCP_Config, THE MCP_Server SHALL list the tools `list_monsters`, `plan_move` and `describe_maze`.
5. THE Kiro_MCP_Config SHALL be committed and SHALL NOT be listed in `.gitignore`.

### Requirement 17: Dependencies, scripts and platform independence

**User Story:** As a maintainer, I want the new server to build and run the same everywhere, so that a judge's fresh clone works.

#### Acceptance Criteria

1. THE package manifest SHALL pin the official MCP TypeScript SDK and every other new dependency to an exact version with no `^` or `~`.
2. THE package manifest SHALL define the scripts `mcp` and `mcp:http`, written without OS-specific paths or shell syntax.
3. THE Game build SHALL contain no module of the MCP TypeScript SDK server code, and the summed gzip size of all built JavaScript SHALL stay at or below 250 KB, as checked by `npm run check:bundle`.
4. WHEN a new dependency is added, THE lock file SHALL include every OS-specific optional package, and `npm ci` followed by `npm test` SHALL pass inside the Docker reference environment.
5. THE project SHALL keep the Node version identical in `.nvmrc`, `package.json` `engines` and the Docker base image tag.
6. THE Game SHALL write no `console` call from `/planner`, `/game/sim` or `/mcp-server` plan computation, except the Dev_Build warning of Requirement 11.5 in the Game client module.

### Requirement 18: Tests

**User Story:** As the product owner, I want every rule of this feature covered by a test, so that "done" is verified.

#### Acceptance Criteria

1. THE Test_Suite SHALL contain one scenario test per Personality: the tracker plans to the trail and not to Woody's current Position, the interceptor's destination is Woody's next Junction on a straight within the Look_Ahead and the Position 60 m ahead on a longer block, the ambusher's destination is the adjacent Junction that is farthest from the other Monsters, and the wanderer wanders beyond the Charge_Range, charges within it, keeps charging up to the Charge_Stop_Range and wanders again beyond it.
2. THE Test_Suite SHALL contain a fast-check property that every Monster_Plan is a valid Corridor chain with a correct length, for all four Personalities, on synthetic Mazes.
3. THE Test_Suite SHALL contain a fast-check property that `planMonster` is deterministic.
4. THE Test_Suite SHALL contain a source-scan test that no file in `/planner` or `/game/sim` calls `Math.random`, `Date.now`, `new Date` or `performance.now`, covering the new files.
5. THE Test_Suite SHALL contain a fast-check property that the MCP_Server `plan_move` output equals the local `planMonster` output for the same input.
6. THE Test_Suite SHALL contain an integration test that starts the MCP_Server over the Stdio_Transport, lists the tools, and calls `plan_move` on the Gaslamp preset.
7. THE Test_Suite SHALL contain an integration test for the Http_Transport that checks the default port, `MCP_PORT`, the default bind address `127.0.0.1`, `MCP_HOST`, the allowed origin, a refused origin and a preflight request.
8. THE Test_Suite SHALL contain tests that unknown names, schema errors and PlannerErrors return tool error results.
9. THE Test_Suite SHALL contain a fallback test: with the server down, with an error response and with a response slower than the Plan_Deadline, the Game keeps running and the Agents_Badge shows "Agents: local".
10. THE Test_Suite SHALL contain a plan-ahead determinism test that runs the same game with the server on, off and slow and asserts equal Game_States after every Tick.
11. THE Test_Suite SHALL contain a test that a mismatching Server_Plan is replaced by the Local_Plan and logged with `console.warn` in a Dev_Build only.
12. THE Test_Suite SHALL contain four-monster Simulation tests for determinism, a catch of each Monster, the staggered release times, the Catch_Chain of 200, 400, 800, 1600 with the value staying at 1600, the restart of the chain at a new Power_Up, a single life lost for simultaneous normal catches, and the separate Den_Wait of each Monster.
13. THE Test_Suite SHALL contain Agents_Badge tests for the text, the style, the three Test_Viewports and the accessible name.
14. THE Test_Suite SHALL contain Intent_Bubble tests for the projected anchor position, the minimum text size, one bubble per Monster, the 90-Tick lifetime, the edge clamp, and the Reduce_Motion behaviour.
15. THE Test_Suite SHALL extend the actor size and Actor_Disc tests of `render-3d-readability` to all four Monsters, and SHALL extend the Frame_Budget test to the scene with four Monsters.
16. THE Test_Suite SHALL contain a test that the Browser_Graph_Test finds no `node:` module reachable from `game/main.ts` and no module of `/mcp-server`.
17. THE Test_Suite SHALL contain tests for the Env_Example entries and for the Kiro_MCP_Config content.
18. THE Test_Suite SHALL update every existing test that reads `Game_State.wolfy` or asserts the single-Monster rules that this document replaces.
19. WHEN `npm test`, `npm run test:prop`, `npm run typecheck`, `npm run build` and `npm run check:bundle` run, THE Game SHALL pass all five with no build warnings.

### Requirement 19: Verified in the real game

**User Story:** As the product owner, I want the finished feature played and checked, so that the pitch moment works for real.

#### Acceptance Criteria

1. WHEN Claude plays two rounds in Chrome with `npm run mcp:http` running and `VITE_MCP_URL` set, THE Game SHALL show the Agents_Badge as "Agents: MCP" and four distinct monster behaviours.
2. WHEN Claude plays one round in Chrome with the server not running or `VITE_MCP_URL` unset, THE Game SHALL show the Agents_Badge as "Agents: local" and play identically.
3. WHEN Claude plays a round with `VITE_MCP_URL` unset, with the server running or with `VITE_MCP_URL` set and the server down, THE Game SHALL write no console error from application code, where the failed-`fetch` network lines that the browser writes on its own are excluded from the check.
4. WHEN Kiro loads the Kiro_MCP_Config, THE MCP_Server SHALL list the three tools in Kiro, and the result SHALL be recorded for Claude to log.
5. THE Game SHALL keep 60 fps at the 95th-percentile frame time of 16.7 ms or less over a 60 s round with four Monsters, as read from the `?fps=1` meter.

## Resolved Questions

The 16 questions that this spec raised were answered by Claude on 2026-11-14 at 07:15 PT under Forest's standing "approve for me" (`docs/spec-inputs/monster-agents_answers_2026.11.14.0715.md`). One value differs from that file: the Charge_Boost is 1.1, not 1.25, so that Franky's charging speed stays below Woody_Speed. Questions 2 and 13 are marked **confirmed by Forest 2026-11-14 12:25**: work goes ahead as written and Forest can overrule either with a local change.

1. **Street names (resolved).** A pure Street_Name_Lookup derived from the preset's OSM `name` tags, shared by the Game and the MCP_Server and not part of `maze-core`. Junction_Label is "A & B" for two distinct names sorted alphabetically, "A" for one name, otherwise "the next junction". See Requirements 6.6 to 6.8.
2. **IP, Franky and Drac (resolved, confirmed by Forest 2026-11-14 12:25).** Franky has no green skin, no neck bolts and no flat-top head. He is a patchwork figure with stitch seams, mismatched limb blocks and a small glowing electric-blue spark at the chest. Drac keeps the cape but has a hooded cape, a pale face, no widow's-peak hairline and no stand-up collar. Mummie's bandage wraps are folklore and stay. The design records the review. See Requirements 14.2 and 14.10.
3. **Release clock (resolved).** The Release_Clock starts at the end of the Grace_Period. Wolfy leaves at once and the others follow at Release_Interval spacing. See Requirement 9.4.
4. **Mode after a catch (resolved).** A caught Monster is released in normal mode unless a Power_Up was taken after the catch. See Requirement 10.5.
5. **Frightened and normal catch in one Tick (resolved).** A Tick with a frightened catch costs no life. See Requirement 10.9.
6. **Off-beat plans (resolved).** The Game uses the Local_Plan from the current state at once, with no server call. See Requirement 11.10.
7. **Where a plan from S_k starts (resolved).** The plan is made from the Monster's predicted Position at Beat k+1, that is S_k advanced along the current plan by one Beat of travel. If the actual Position differs, for example after a mode change, the Game computes the Local_Plan at once. The design records the join. See Requirements 11.1, 11.3 and 11.10.
8. **Badge with mixed sources (resolved).** The badge shows "Agents: MCP" only when every plan applied at the last Beat came from the server. See Requirement 12.2 and 12.3.
9. **Personality numbers (resolved).** The Woody_Trail holds 8 points sampled every 0.25 s, and Wolfy targets the oldest point still ahead on the path. Drac looks ahead to Woody's next Junction, or 60 m along his Heading if that is closer. The Charge_Boost is 1.1 (changed from 1.25 in the answers file). Franky keeps charging until Woody is more than 1.5 times the Charge_Range away. Mummie's "farthest" means the greatest distance from the nearest other Monster. See Requirements 2, 3, 4 and 5.
10. **Colours (resolved).** Wolfy red (existing disc `#ff4040`), Drac violet `#a35cff`, Mummie sand yellow `#e8c547`, Franky electric blue `#3f7bff`. Woody `#fff1d6` and frightened `#7fe0d0` stay. The design checks every pair and adjusts within the same hue family if a pair is too close. See Requirement 14.4.
11. **Console with the server down (resolved).** The no-console-error bar also applies with `VITE_MCP_URL` set and the server down, excluding the browser's own failed-`fetch` network lines. Application code logs nothing else at error level. See Requirement 19.3.
12. **Bind address (resolved).** The Http_Transport binds to `127.0.0.1` by default, with the optional environment variable `MCP_HOST` listed in `.env.example`. See Requirements 8.11 and 8.13.
13. **Server role (resolved, confirmed by Forest 2026-11-14 12:25).** When `VITE_MCP_URL` is set and the reply arrives before the deadline, the Server_Plan is the plan that is applied. The Local_Plan is computed from the same snapshot to verify it and as the offline fallback. A mismatch is a bug: the Game logs it with `console.warn` in a Dev_Build and applies the Local_Plan. Pitch wording: "the monsters plan through an MCP server, and the same planner runs locally as a verified offline fallback, so the game is deterministic and works offline." See Requirements 11.3, 11.5 and 11.9.
14. **Bubbles (resolved).** The Intent limit is 40 characters. A bubble shows when the destination changes (a Plan_Change), not on every Beat. See Requirements 6.5 and 13.1.
15. **Frame_Budget (resolved).** The scene stays within 40 draw calls and 120,000 triangles by merging or instancing. Raising the budget is Forest's decision, so work stops and reports if the four Monsters cannot fit. See Requirement 14.11.
16. **Frightened speed (resolved).** All four Monsters share a frightened speed of 0.5 times Woody_Speed. See Requirement 10.13.
