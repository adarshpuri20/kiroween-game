# Review of Claude's direct changes, 2026-11-29 to 2026-12-02

Spec: `.kiro/specs/claude-work-review/`. Reviewer: Kiro. Status of this file: tasks 2.1, 2.2 and 2.3 written; task 2.4 adds their sections below.

## Summary

| Commit group | blocker | major | minor | note |
|---|---|---|---|---|
| `9f11f74`, `eec430b`, `1c08638` (task 2.1) | 0 | 0 | 12 | 4 |
| `942a73c` (task 2.2) | 0 | 1 | 9 | 1 |
| `da38e53` (task 2.3) | 0 | 0 | 6 | 2 |
| `d28e677`, `27f9b08` (task 2.4) | 0 | 0 | 5 | 5 |

## Scope

Commits reviewed in this section:

| Commit | Change |
|---|---|
| `9f11f74` | Public MCP server moves from a Hugging Face Space to Render (`render.yaml`, keepalive every 10 minutes) |
| `eec430b` | One shared preset source per HTTP server; Plan_Deadline 150 to 600 ms |
| `1c08638` | Seven bundled neighbourhoods; camera near and far planes fitted to the map |

## Method

- `git show <commit>` and `git show <commit> --stat` for each commit, and `git diff 1c08638 origin/main` on the touched files, to see what changed after.
- Read the current code in the working tree. Setup note below explains why the tree is trusted as `cde7ca1`.
- Read the tests that cover each change, and searched `tests/` for the behaviour each commit states.
- Compared against the steering rules (`tech`, `structure`, `quality`, `product`, `ip-rules`) and `.kiro/specs/monster-agents` (Plan_Deadline, requirement 11.8).
- Two read-only probes of the live server (below).
- `npm test` was not run in this task. Task 2.4 records it.

Each finding has an ID `R-<n>`, a severity (`blocker`: breaks play or the live site; `major`: wrong behaviour a player can hit; `minor`; `note`: checked, no defect or a remark), the file and line, what is wrong, how it was found (read, test, or reproduction) and a status.

## Setup

- Task 1.1: the hard reset was skipped. Kiro's safety layer blocked it, and Forest approved skipping it because the working tree matches `cde7ca1` for the files Claude checked. `git fetch origin` was done. `origin/main` is `cde7ca1`. Local `HEAD` is still `1c08638`.
- Task 1.2: the dev server was not running. It was started, and `http://localhost:5173/` answered 200.
- Consequence for this review: current code is read from the working tree; history from `git show`. `git diff 1c08638 origin/main` on the files in this section shows only two later edits, both in `game/render3d/camera.ts` and `game/stages.ts` (compact-HUD top margin; `resolveStage` memo). Both were read in their current form.

## Section A: MCP hosting, preset cache, deadline (`9f11f74`, `eec430b`)

### R-1 (minor) Design and task text still say `planDeadlineMs = 150`
- File: `.kiro/specs/monster-agents/design.md:407`; `.kiro/specs/monster-agents/tasks.md:109`.
- Commit `eec430b` updated the glossary, requirement 11.8 and the error table (`design.md:418`) but not the "Game config additions" bullet, which still lists `planDeadlineMs = 150`. `tasks.md:109` is the original task text (history).
- Found by: read, `grep` for `150` in specs and docs.
- Recommendation: change `design.md:407` to 600 with the same "was 150 until 2026-11-29" note. Leave `tasks.md:109` as history.
- Status: open.

### R-2 (minor) Preflight answers carry no `Access-Control-Max-Age`
- File: `mcp-server/cors.ts:9-14`.
- A browser POST with `content-type: application/json` from the Pages origin needs a preflight. The header set has no `Access-Control-Max-Age`, so the browser uses its own default (I believe 5 s in Chrome; not verified here). The game sends four `plan_move` requests a second, so a far-away judge pays a preflight round trip about every 5 s on top of the 600 ms deadline. A longer max-age would remove most of them.
- Found by: read, and a live probe: `OPTIONS https://woody-mcp.onrender.com/mcp` with `Origin: https://adarshpuri20.github.io` returned 204 in 156 ms from the reviewer machine with `access-control-allow-origin`, `-methods`, `-headers` and `vary: Origin`, and no `access-control-max-age`.
- Recommendation: add `"Access-Control-Max-Age": "600"` and a test next to the existing CORS tests.
- Status: fixed (task 3.2, Kiro): `corsHeaders` sends `Access-Control-Max-Age: 86400`; tests in `tests/mcp-server/config.test.ts`.

### R-3 (minor) A failed preset lookup is never cached, so a bad id costs a full maze build
- File: `mcp-server/presets.ts:73-79`.
- The cache stores only successes. An id with a safe short name that exists on disk but a wrong bbox (for example `gaslamp:0:0:0:0`) passes `SHORT_NAME_PATTERN`, builds the whole maze with `buildMazeFromFile`, then fails the id comparison at line 75 and returns null. Every such request repeats the build (100 to 700 ms on the free host, per `http.ts:35` comment). Node is single threaded, so a loop of such requests slows real players. The cache itself is bounded (only ids that equal a real preset id are stored, so at most seven entries).
- Found by: read. Not reproduced (no load test run).
- Recommendation: check the id against the preset file's own header (or cache a negative result per short name) before building. Add a test that two lookups of a wrong-bbox id build once.
- Status: open.

### R-4 (minor) The CORS origin match is exact and the live origin is set only in `render.yaml`
- File: `mcp-server/cors.ts:7`; `mcp-server/config.ts:25-28`; `render.yaml:21`.
- `requestOrigin !== allowed` is a strict string compare. `MCP_CORS_ORIGIN=https://adarshpuri20.github.io/` (trailing slash) or a different case would silently refuse every browser request; the game then shows "Agents: local" with no error. `readConfig` only trims. This is also why the dev site on `http://localhost:5173` cannot use the Render server (by design; not a defect).
- Found by: read.
- Recommendation: strip a trailing `/` in `parseOrigin`, with a unit test. Low priority.
- Status: fixed (task 3.2, Kiro): `parseOrigin` and `corsHeaders` drop a trailing slash, so `https://…github.io/` and `https://…github.io` match.

### R-5 (minor) Hugging Face instructions stay in `deploy/mcp-space/` and are locked in by a test
- File: `deploy/mcp-space/README.md:3-7,17-26`; `tests/deploy/space-dockerfile.test.ts:35-50`; `.github/workflows/mcp-keepalive.yml:12-13`; `.github/workflows/pages.yml:36`.
- `9f11f74` added a banner at the top of the Space README saying the live server is on Render. Below it, the README still has HF front matter, "Steps for Forest: create the Space and push" and the `<user>-<space>.hf.space` URLs. `tests/deploy/space-dockerfile.test.ts` still asserts those texts, so cleaning them up breaks a test. The repository variable keeps its old name `MCP_SPACE_URL` and holds the Render `/mcp` URL (recorded in `.kiro/specs/submission/tasks.md:146`), and `README.md` and `docs/KIRO.md` call the folder `mcp-space`. A judge opening `deploy/` sees a Space that does not exist.
- Found by: read, `grep` for `Space`, `hf.space`.
- Recommendation: either remove HF-only text (front matter, steps 1 to 6) and relax the test, or state at the top of the file that those steps are historical. Renaming `MCP_SPACE_URL` is not worth the risk before judging.
- Status: open.

### R-6 (minor) No test ties the 600 ms deadline to the 1 s beat
- File: `game/agents/mcp-client.ts:109-110`; `tests/game/config.test.ts:29`; `tests/game/agents/beat-plans.prop.test.ts:40`.
- The only test pinning 600 is `DEFAULT_CONFIG.planDeadlineMs` equals 600. The coordinator and client tests pass `deadlineMs` as a parameter, and the property test for `chooseSource` draws `deadlineMs` only from 0 to 400, so the real default is never exercised end to end. The client's one-request-per-monster guard (`inFlight`, line 109) only works because the deadline is shorter than the beat (`seconds.replan` = 1 s). If someone raises the deadline above 1 s, requests overlap and every second request returns null. Nothing checks that.
- Client and server agree: client aborts and drops at `deadlineMs` (`mcp-client.ts:87-93`), the coordinator passes the same value to `chooseSource` (`coordinator.ts:49,79`), and the server has no timeout of its own. No wiring defect found.
- Found by: read, `grep` of tests for `planDeadlineMs`, `deadline`.
- Recommendation: add one assertion `planDeadlineMs < seconds.replan * 1000` to the config test, and widen the property range to 0..1200 or add a case at 600.
- Status: open.

### R-7 (note) Shared preset cache: no cross-request mutation found
- File: `mcp-server/presets.ts:70-82`; `mcp-server/http.ts:36-39,81-85`; `planner/maze-index.ts:129-141`.
- `createServer(deps)` is called per request, but `deps` (one `createPresetSource()`) is shared. The cached `LoadedPreset` fields are `readonly` in the type. The only `.sort(` and `.set(` calls on index data are inside `buildMazeIndex` and `buildJunctionLabels`, which run once at build; the planner functions sort copies (`[...x].sort`). The cache key is the full Neighbourhood_ID (`short:bbox`), the seed is the constant `PRESET_SEED = 0`, and `makeLoadedPreset` is pure, so output is deterministic. Memory is bounded by the seven bundled presets plus nothing else (see R-3 for the uncached failure path). The commit's test (`tests/mcp-server/http.shared-presets.test.ts`) checks object identity across three requests.
- Found by: read and `grep`. Uncertainty: I did not read every planner function line by line for hidden mutation; the grep covers `.sort/.set/.push/.delete/.splice` on index or maze members.
- Status: no action.

### R-8 (note) Render service as read; live probes
- File: `render.yaml:1-21`; `tests/deploy/render-blueprint.test.ts`.
- `NODE_VERSION` equals `.nvmrc` (a test checks it). `MCP_HOST=0.0.0.0`, `MCP_PORT=10000` and the CORS origin are set. The file has no `region` and no `autoDeploy` key. As I understand Render's blueprint defaults, `autoDeploy` is on, so every push to `main` redeploys the live server; a broken commit would take the server down (the game would still play, with "Agents: local"). I did not verify the current Render default. The blueprint test is a text check only.
- Live probes (read-only): `GET https://woody-mcp.onrender.com/health` returned `{"status":"ok"}`; the CORS preflight in R-2 returned 204. `docs/demo-script.md:48` uses the same URL, so it is current.
- The keepalive is a GitHub scheduled workflow at `*/10 * * * *`. GitHub does not promise on-time scheduled runs; `README.md:60` also relies on an UptimeRobot monitor, which I cannot check from the repo.
- Hosting stays free with no per-player billing (steering `tech`); no AWS credits are used.
- Status: no action. Forest may want `autoDeploy: false` before the judging window.

## Section B: seven stages (`1c08638`)

### R-9 (minor) All seven presets are bundled eagerly, and nothing guards bundle size
- File: `game/stages.ts:25-35,81-87`; `scripts/check-bundle.ts:7,26-29`.
- `PRESET_TEXTS` and `NAMES_TEXTS` are `import.meta.glob(..., { eager: true })` with `?raw`, so every street preset and names file is in the entry chunk. Sizes read from `maze/presets/`: street JSON 263 KB (gaslamp), 536 KB (manhattan), 1,439 KB (marais), 665 KB (shibuya), 791 KB (soho), 471 KB (eixample), 733 KB (venice), about 4.9 MB, plus 0.4 MB of names. The built `dist/assets/index-*.js` on disk is 5,429,341 bytes (the `dist/` on disk, written 2026-12-02 18:21; I did not rebuild). That matches the 582 KB gzip entry in the task description. Building files are served as URLs, not bundled, which is right.
- `resolveStage` is called for every stage while the start screen draws; the memo added after this commit parses each preset once, but all seven are still parsed at first paint. I did not measure the parse time.
- `check:bundle` fails only when `WebGLRenderer` text is in the entry. It has no size budget, so growth like this (one commit added about 4 MB of raw JSON) passes silently.
- Recommendation: load a non-default preset on demand (dynamic `import()` of the `?raw` file when the player picks it), keeping Gaslamp eager as the offline default; or at least add a gzip budget to `check:bundle`. Forest's call: it changes the "offline fallback" promise only if the other stages are fetched at run time.
- Found by: read, `Get-ChildItem` on `maze/presets` and `dist/assets`.
- Status: open.

### R-10 (minor) The stage test does not prove the server and browser mazes are the same
- File: `tests/game/all-stages.test.ts:62-66`; `tests/maze/build-from-file.test.ts:9-13`.
- The server builds each maze from the file with `buildMazeFromFile`; the game builds it from bundled text with `generateMaze`. `build-from-file.test.ts` shows they are identical for Gaslamp only. For the six new stages `all-stages.test.ts` checks `server.get(stageId)` is not null, which proves the id matches, not that junction and corridor ids match. If they ever differed, plans would never verify and the badge would say "Agents: local" with no failing test. I expect them to match (same code, same seed) but did not check.
- Recommendation: in the same loop, compare `serializeMaze(server.get(id).maze)` with `serializeMaze(a.value)`.
- Status: open.

### R-11 (minor) Camera far-plane test covers Gaslamp only, and the renderer wiring is untested
- File: `tests/game/render3d/camera-clip-planes.test.ts:15-19,31-46`; `game/render3d/gl-renderer.ts:116-120`.
- The test builds the Gaslamp scene data and four canvas sizes, and a property test covers `clipPlanes` alone. It does not use the six new maps, which are larger (Marais 1.4 MB, Venice, Shibuya), and it does not test that `refit` assigns `camera.near` and `camera.far` (the renderer needs WebGL). A regression that drops lines 116-118 would pass all tests.
- Math check (read): `near = max(1, (d - r) * 0.3)`, `far = max(2000, (d + r) * 1.3)`. Idle drift only turns the camera about the target and grows the distance by at most 1%, so every frame point stays at least `d - r` away and at most `1.01 d + r`. Near and far hold with margin. Far/near is about 7 at Gaslamp desktop (d 1764, r 431), so depth precision is fine. For maps with d under about 570 m (tiny custom maps) the sky stars (radius 400 m around the map centre, `stars.ts:4`) can fall inside the near plane and be clipped; I did not look at it in the browser, and star placement is adjusted per view (`star-view.ts`), so the effect may be none.
- Recommendation: loop the clip-plane test over `STAGE_LIST` and add one renderer-level check that the camera planes follow `clipPlanes` (can use the existing three.js camera object without a WebGL context).
- Status: open.

### R-12 (minor) `game/render3d/camera.ts` is at 329 of 330 lines
- File: `game/render3d/camera.ts` (329 lines at the working tree).
- `1c08638` added 25 lines and `942a73c` added two. The structure rule is a limit of about 300 lines per file, and this spec says 330 for `/game`. One more line breaks it.
- Recommendation: move `clipPlanes`, `frameRadius` and their constants (about 25 lines) into `game/render3d/clip-planes.ts`. Pure move, no behaviour change.
- Status: open.

### R-13 (minor) Camera placement of the castle and moon on very large maps is unverified
- File: `game/render3d/world/moon-billboard.ts:129-140`; `game/render3d/lighting.ts:18`; `game/render3d/scene-data.ts:96`.
- The castle corners are part of `framePoints`, so the castle is inside the near/far range by construction. The moon sits at a fixed offset `(-190, 190, -285)` from the sky group (map centre) and is not in the frame points. By arithmetic (moon at most about 400 m from the map centre, so at most d + 400 from the camera) it stays under `far` whenever `max(2000, 1.3 (d + r))` exceeds `d + 400`: always for d up to 1,600 m, and for larger d once r is above about 210 m, which holds for any map that needs such a distance. This is my reasoning, not a measurement. I did not run the Marais or Venice maps in the browser to look at the moon, and no test places the moon on the new stages.
- Recommendation: add the moon centre to the clip-plane test's point set, per stage.
- Status: open (low priority; marked minor because it is unverified, not because I saw a defect).

### R-14 (minor) Stage tests assert connectivity but not the claims made in the commit about size
- File: `tests/game/all-stages.test.ts:37-50`.
- The commit message says all six maps are "play-tested in the browser". The test checks at least 20 junctions, connectivity, reachable treats and determinism, which match the quality bar. It does not pin junction counts, so a change to the generator that halves a map still passes. `tests/game/sim/compass-maps.test.ts` pins exit counts on the seven maps, which is a partial guard.
- Recommendation: none required; list as a gap.
- Status: open (accepted).

### R-15 (note) Attribution and IP for the six new maps
- File: `README.md:12,66-68`; `game/index.html:63`; `game/render/overlays.ts:10`.
- "© OpenStreetMap contributors" is in the game page and drawn on the 2D canvas; the README states ODbL and names `maze/presets/` as derived data. The presets are cached derived data, as the `ip-rules` steering requires, and the game makes no map request except for the player's own neighbourhood. I did not verify that the six fetches respected Overpass limits (no log of the fetch is in the repo). No forbidden names found in the new files by the existing `tests/docs/forbidden-names.test.ts` (not run here).
- Status: no action.

### R-16 (note) Preset size by stage
- Source: `maze/presets/*.json`, `*.names.json`, `*.buildings.json` (sizes from `Get-ChildItem`). Largest street file is Marais at 1.4 MB; largest buildings file is Soho at 568 KB (served as a static asset, not in the JS bundle). Names for Venice are 144 KB. See R-9 for the effect on load.
- Status: no action.

## Items checked with no finding

- `game/agents/mcp-client.ts` handles a server error result (`isError: true`, for example an unknown neighbourhood) by returning null (`extractPayload`, line 77), and `tests/game/agents/mcp-client.test.ts:98-102` covers it. The coordinator then keeps the local plan. This answers the requirement 2.3 point on unknown neighbourhoods at the client; the custom-map side is reviewed in task 2.4.
- `mcp-server/http.ts` `/health` path runs after the CORS headers and answers GET 200, OPTIONS 204 or 405, other methods 405; unchanged by these commits.
- No `Math.random`, clock or network call in `mcp-server/presets.ts`, `mcp-server/tools.ts` or `game/stages.ts`.

## Section C: loading panel, compact HUD, swipes (`942a73c`)

Scope: `git show 942a73c --stat` (21 files) and the diffs of `game/app.ts`, `game/app-helpers.ts`, `game/input/*`, `game/render/layout.ts`, `game/render/hud.ts`, `game/ui/shell*.ts`, `game/styles.css`, `game/round-prep.ts`, `game/stages.ts`. Current code read from the working tree (`app.ts` there also has the later steering and `input.push` changes). Tests read: `tests/game/loading-screen.test.ts`, `tests/game/render/hud-compact.test.ts`, `tests/game/input/touch.test.ts`, `tests/game/input/input.test.ts`, `tests/game/app-idle.test.ts`, `tests/game/app-renderer-swap.test.ts`, `tests/game/render3d/world/moon-placement.test.ts`. Nothing was run in a browser; "found by: read" means code and tests only.

### R-17 (major) The loading panel has no way out: no timeout, no cancel, and an error after it goes up leaves it stuck
- File: `game/app.ts:177-203` (`startRound`), `game/app-helpers.ts:127-136` (`loadCityThen`), `game/render3d/city/loader.ts:90-105` (`loadCityFile`), `game/main.ts:202-207`, `game/ui/shell-model.ts:117-128`.
- `startRound` now sets `appState.screen = "loading"` before any heavy work. In that state `shellModel` shows no controls (`visibleControls: []`, no Main menu or Cancel), `onKeyDown` ignores keys (`app.ts` returns unless `screen === "start"`), and `startRound` itself refuses (`screen !== "start"`). The only exits are `finishStart` (success) and `fail(...)`, and `fail` is reached only when the renderer promise rejects (`app.ts:197`). Three ways to never reach either:
  1. The buildings-file request never settles. `loadCityFile` calls `fetch` with no timeout or `AbortController` (`loader.ts:70-75`); a failed request resolves null (handled), but a stalled one on a slow phone connection (the file is up to 568 KB, R-16) or a stalled dynamic `import()` of the 3D chunk (`main.ts:204`) leaves the panel up for good. The player must reload the page.
  2. An exception inside the `next` callback. `loadCityThen` calls `load(shortName).then(next, ...)`: a throw in `next` (`makeRenderer` returning a sync 2D renderer that throws, `finishStart` with `renderer.resize`, `createRound`, `createCoordinator`) becomes an unhandled rejection, not a call to `fail`. When there is no loader (2D mode) `next` runs inside the second animation frame callback, where a throw is just a console error. In both cases `appState.screen` stays `"loading"`.
  3. Before this commit the screen stayed `"start"` until the renderer existed, so a throw left the Play button usable. The commit moved the state change earlier without adding a matching reset.
- Requirement 2.3 asks that the loading panel "cannot get stuck, including on a failed city load and on Main menu during loading". A failed city load (reject or non-ok response) is fine (returns null, round starts without buildings). Main menu is not reachable during loading at all, so the case cannot arise; but there is also no Cancel.
- Found by: read. Not reproduced in a browser. Uncertainty: I did not check whether `makeRenderer` or `createRound` can realistically throw; `render-select.ts:70-91` wraps the 3D path in try/catch and falls back to 2D, so case 2 is a low-probability path. Case 1 needs only a stalled network.
- Recommendation (test-first, task 3.1): wrap the callback body in try/catch that calls `fail("Could not start the game")`; add a load deadline (for example 8 s) that resolves the city as null and carries on without buildings, or goes back to start with a message; optionally show a Cancel button or let Esc return to the start screen.
- Fix (task 3.1): `loadCityThen` in `game/app-helpers.ts` now accepts an optional `onError` callback; it wraps every call to `next` in try/catch and calls `onError` on throw. The call site in `game/app.ts` passes `() => { starting = false; fail("Could not start the game"); }` as `onError`, so a synchronous throw inside the callback (e.g. `renderer.resize` or `createRound` throwing) resets `appState.screen` to `"start"` instead of leaving the loading panel up. Tests in `tests/game/loading-panel.test.ts` verified the bug (panel stuck on "loading") and pass green after the fix.
- Status: fixed.

### R-18 (minor) Focus is dropped when the loading panel replaces the start panel
- File: `game/ui/shell-model.ts:117-128`; `game/ui/shell.ts:178-184`.
- The loading model has `focusTarget: null` and hides every control, including the Play button the player just activated. A hidden element loses focus, so keyboard focus falls to `body` and stays there until the round starts. That is not a trap (there is nothing to tab to), but a screen-reader user hears only the polite live message "Loading <Stage>…" (`liveMessage`, `shell.ts:182`). That part is correct. The panel has no `aria-busy`, and the spinner is a CSS pseudo-element, so it is not exposed (good: nothing for assistive tech to read twice).
- Contrast: the panel text is `--bone` (#fff3d6) on `--panel` (#2a1347), well above 4.5:1 by my own estimate; I did not measure with a tool. When the key art class is on, the text sits on a 78% dark scrim (`styles.css:124-131`); same conclusion.
- Found by: read.
- Recommendation: low priority. Focus the panel title (add `tabindex="-1"`) so focus is not left on a hidden control; not needed if R-17 adds a Cancel button, which would take the focus.
- Status: open.

### R-19 (minor) The in-game Reduce motion toggle does not stop the loading spinner
- File: `game/styles.css:96-120` (spinner), `game/styles.css:352-357` (`.reduce-motion button, .reduce-motion .panel`).
- The spinner is `.panel.is-loading::before` with its own `animation: panel-spin`. Its only off switch is `@media (prefers-reduced-motion: reduce)` (OS setting). The game's own toggle puts class `reduce-motion` on the root (`app-helpers.ts:108`), and the existing rule turns animation off on `.reduce-motion .panel`, which is the panel element, not its `::before`. A pseudo-element has its own `animation` value, so it keeps spinning. A player who switched Reduce motion on in the game (and has no OS setting) still sees a rotating ring. The look-and-feel rule says the toggle turns off flashing and movement; a 0.9 s spin is small, but the comment in the CSS says "Reduced motion shows a still ring" and that holds only for the OS setting.
- Found by: read of the CSS cascade. Not checked in a browser.
- Recommendation: add `.reduce-motion .panel.is-loading::before { animation: none; }` and a test that reads `styles.css` (as `hud-compact.test.ts` does).
- Status: open.

### R-20 (minor) A swipe means "arrow key", so in Woody's view the swipe is relative to Woody, and no note or test says so
- File: `game/input/touch.ts:1-3,36-41`; `README.md:19-22`; `game/app.ts:178` (`deps.steering?.() ?? "woody"`); `game/sim/woody-frame.ts` (steering).
- `swipeDir` maps a drag to `up/down/left/right` of the screen, then `createTouch` queues the same `dir` event as an arrow key. With Steering_Mode `"woody"` (the player-facing default per the README) the sim reads that as Up = keep going, Down = turn round, Left/Right = Woody's own left and right. A swipe toward the screen's left does not move him to the screen's left unless he happens to be heading up the screen. A touch player who expects "drag where I want him to go" gets "drag relative to him". The commit predates the steering change and `touch.ts` knows nothing about the mode. That is consistent with "swipe makes the same event as an arrow key", but it is a usability call for Forest: with no keyboard and no on-screen arrows, the mode switch (start panel) is the only way to get screen-relative swipes, and nothing says that. No test covers a swipe together with either steering mode.
- Determinism: input mapping only. `touch.ts` has no clock or random call and the sim is untouched. Same event stream gives the same sim.
- Found by: read.
- Recommendation: Forest decides. Options: leave and add one sentence to the README and start panel ("on a phone, switch to Screen arrows"); or make touch default to screen steering when the first input is a touch (a sim-config change, so not done in this review). Add a test with `createPlayerInput` and a fake `PointerTarget` in each mode only if the behaviour is changed.
- Status: open (needs Forest's decision).

### R-21 (minor) Touch wiring has no test: `createPlayerInput` with a touch target, `main.ts` passing `.stage`, and `touch-action`
- File: `game/input/input.ts:17-23`; `game/main.ts:213`; `game/styles.css:62-67`; `tests/game/input/input.test.ts`; `tests/game/input/touch.test.ts`.
- `touch.test.ts` covers `swipeDir`, one drag over two corners, no steering on paused/gameOver/stageCleared, countdown, mouse and second finger ignored, and dispose. `input.test.ts` covers `push` only (never a touch target), so "keyboard events first, then swipe events" in `drain` is untested. No test reads `styles.css` for `touch-action: none`, and none checks that `main.ts` hands `canvas.parentElement` to the app. If the CSS rule or the `touchTarget` line goes, every test still passes and swipes silently stop (pointercancel from the browser's own pan) or the page scrolls.
- Checked by reading (correct as written): listeners are registered with `{ passive: false }`; one finger is followed (`active` id); a second finger's down and move are ignored, and when the first lifts, a later finger can start a new swipe; `pointercancel` clears the swipe; `dispose` removes all four listeners; `preventDefault` runs only while steering, so panels keep scrolling. `touch-action: none` is set on `.stage > canvas`; the overlay layers (`#bubble-layer`, `#face-pop-layer`, banner, intro prompt, badge) use `pointer-events: none`, so touches land on a canvas (this I only read in the CSS, not on a device). Note that `preventDefault()` on a pointer event does not by itself stop scrolling; the CSS rule does, so the call in `onMove` is harmless but not what prevents page scroll.
- Other small points: the 24 px threshold is fixed in CSS px, so a high-DPI phone and a tablet use the same distance (fine). A dominant-axis tie (`|dx| == |dy|`) goes vertical. A drag that moves under 24 px then lifts does nothing (a tap does not pause or start).
- Found by: read, `grep` of `tests/` for `touch-action`, `touchTarget`, `createPlayerInput`.
- Recommendation: add `drain` ordering to `input.test.ts` with a touch target; add a CSS-text test for `touch-action: none` next to `hud-compact.test.ts`.
- Status: open.

### R-22 (minor) Compact HUD is tested only at one canvas height and not across the 720 px boundary
- File: `tests/game/render/hud-compact.test.ts:35-37,54-90`; `game/render/layout.ts:57-63`; `game/render3d/camera.ts:244-252`.
- `WIDTHS = [320 … 719]` with `HEIGHT = 844`. The compact switch is by width only, so a phone held sideways (667×375, 568×320, 740×360 is wide) gets the compact stack on a short canvas. By arithmetic from the code: the timers row ends at y = 158, the map fit margin is `top: 166` and `bottom: 32`, leaving 177 px (at height 375) or 122 px (at 320) for the map, and the intro prompt box ends at y = 286. The test checks that boxes are inside the canvas at 844 only, so these cases fail no test. I did not open the game at those sizes, so how bad it looks is unverified.
- Also not tested: resizing across 720 during a round (`onResize` calls `renderer.resize`, and the HUD reads `isCompactHud(size)` every frame, so the 2D HUD should switch, but the CSS media query uses viewport width while the layout uses canvas width; they are equal while `.stage` is 100% wide). The tests that pin the CSS numbers (`hud-compact.test.ts:92-101`) are a good guard against drift.
- Other widths named in the task: 1080×1785, 1920×1080, 1280×720, 1536×864 are all above 720 and use the wide layout, which `hud-compact.test.ts:104-110` pins at 1536×864, and `moon-placement.test.ts:23-25` and `hud-layout.test.ts` cover at the four sizes.
- Found by: read, arithmetic.
- Recommendation: add heights 320 to 480 to the compact test (HUD plus prompt must leave the map a minimum height), or let the compact layout also depend on height.
- Status: open.

### R-23 (minor) Moon keep-outs ignore the compact banner position
- File: `game/render3d/world/moon-placement.ts:32-40`; `tests/game/render3d/world/moon-placement.test.ts:23-25`.
- `hudBoxes` takes the real layout rectangles (score, stage name, timers, lives, badge, intro prompt, castle card, face cards), which follow the compact layout, but the announcer banner box is a fixed `{ x: 0.2w, y: 72, width: 0.6w }` for the wide layout. In the compact layout the banner is at `top: 166px`, up to 92% wide (`styles.css:477-481`). The moon could be placed under it on a narrow screen. The test lists only the four wide viewports, none under 720 px, so the compact case is unchecked. The moon is decoration and the banner has an opaque background, so the cost is a banner over the moon, not an unreadable HUD.
- Found by: read.
- Recommendation: use `COMPACT_HUD.BANNER_Y` and 0.92w when `isCompactHud`, and add a 390×844 case to the moon test.
- Status: open.

### R-24 (minor) In compact mode the intro prompt is 80% wide, so it can overlap the face cards; the layout comment still says 40%
- File: `game/render/layout.ts:77-89`; `game/ui/face-pop/face-pop-placement.ts:20-37,52-60`; `game/ui/face-pop/face-pop-wiring.ts:57`.
- The wide layout keeps the prompt at 40% width "so it stays clear of the 25%-wide face cards". The compact branch uses 80% (x from 10% to 90%) at y 222 to 286. Face cards sit at the left and right edges (25% of the width at most, about 80 px at 320) at vertical centre or in the corners. At 390×844 the centre card is at y 382 to 462, below the prompt, so no overlap. On a short canvas (for example 667×375: card height min(82, 166) = 82, centre y 146 to 228) the card reaches into the prompt's y range and its x range (16 to 98 against a prompt starting at 67). `placeCard` keeps cards clear of `ctx.hud` rectangles; I read `face-pop-wiring.ts:57` as passing `hudRects` only (score, high score, lives, and possibly more), not the prompt or banner. Not confirmed by running it.
- Found by: read, arithmetic.
- Recommendation: add `introPromptRect` and the banner box to the face-card blockers in compact mode, or cap the compact prompt width. Test at 667×375.
- Status: open.

### R-25 (minor) `game/app.ts` is at 329 of 330 lines
- File: `game/app.ts` (329 lines in the working tree, counted with `(Get-Content f).Count`).
- The commit split `round-prep.ts` and `input.ts` out "to stay under the 330-line limit" and left one line of room; later steering and `input.push` changes took what was left. Other files the commit touched: `layout.ts` 141, `hud.ts` 94, `shell-model.ts` 174, `shell.ts` 187, `stages.ts` 161, `app-helpers.ts` 142, `main.ts` 248, `round-prep.ts` 44, `touch.ts` 95, `input.ts` 31. `camera.ts` is 329 too (R-12). Any fix for R-17 in `app.ts` needs room first.
- Found by: read, line count.
- Recommendation: move `finishStart` or the start path into a new `game/round-start.ts` before task 3.1 touches `app.ts`.
- Status: open.

### R-26 (minor) The failure paths of the loading state have no test
- File: `tests/game/app-idle.test.ts:139-150`; `tests/game/app-renderer-swap.test.ts:185-221`; `tests/game/loading-screen.test.ts`.
- Tests pin: the loading model (title, spinner flag, no controls, no focus target, live message), the `resolveStage` cache, that the screen is `"loading"` after `startRound`, that a second start or Enter is ignored while loading, and that a renderer that resolves after `dispose` is discarded. Searched `tests/game/app*.test.ts` for `Could not start the game`, `loadCity`, `reject`, `throws`: no match. So no test covers a city load that fails, a renderer promise that rejects (back to the start panel with the message), a throw during start, or leaving the loading state. These are the cases R-17 is about.
- Found by: `grep` of `tests/`.
- Recommendation: add them with the R-17 fix (test first).
- Status: open.

### R-27 (note) Items checked with no defect
- Loading panel shows only while `screen === "loading"` and hides again at `finishStart`; `starting` stops a second Play (tests above). The idle start-screen preview stops while loading: `syncIdle` wants `screen === "start"` and `startRound` calls `deps.releasePreview?.()` first.
- `afterPaint` waits two frames and runs at once without a scheduler, so tests stay synchronous. If the tab is hidden, rAF pauses and the load waits until it is visible again; that is fine.
- Swipes do not steer on menus: `getScreen` returns `"gameOver"` unless a round is running, and `touch.ts` only steers on `countdown` and `playing` (test at `touch.test.ts:62-69`).
- The compact HUD numbers in `layout.ts` and `styles.css` are tied by `hud-compact.test.ts:92-101`. `heartCapacity` gives 4 hearts at 320 px and falls back to the "Lives n" text, so no clipping. `fitText` shortens a long Stage name with an ellipsis. Castle card is hidden by CSS and its rect is 0×0, which keeps the moon and card tests consistent.
- `resolveStage` cache (`stages.ts:120-135`) is a `WeakMap` keyed by entry object; correct for fixed presets. How it behaves when a custom stage is added is for task 2.4.
- Every new rule has some test, except the gaps in R-19, R-21, R-22, R-23, R-24 and R-26.
- Rules: no `Math.random`, clock or network call was added to `/game/sim`, `/planner` or `/mcp-server` by this commit; the touch code is input mapping only.
- Status: no action.

## Section D: screen compass (`da38e53`)

Scope: `git show da38e53` (9 files: `game/sim/compass.ts` new, `turn.ts`, `woody.ts`, `apply-events.ts`, `config.ts`, the game-loop requirements text, and tests `compass.test.ts`, `reversal.prop.test.ts`, `treat-walk.prop.test.ts`). Current code read from the working tree, which also has the later Woody's-view code (`woody-frame.ts`, the `steering` branches in `woody.ts` and `apply-events.ts`). Tests read: `tests/game/sim/compass.test.ts`, `tests/game/sim/compass-maps.test.ts` (added after this commit). Nothing was run. "Found by: read" means code and tests only.

How it works, as read: `toScreen` scales a Local_Plane direction's north-south part by `compassNorthScale` (cos 35 degrees) and renormalises. `assignArrows` gives the arrival street the arrow(s) nearest straight back, then matches the other arrows to the other streets with an exhaustive one-to-one search (most streets covered, then smallest sum of squared angles, 90 degree cap), then lets an uncovered arrow take the nearest street within the 60 degree Turn_Tolerance. `chooseOutgoing` uses the result only for the four arrows; with no assigned street the press stays buffered. Mid-street, `isBackPress` in `apply-events.ts` reverses Woody only for the arrow(s) nearest to straight back on screen.

### R-28 (minor) After a wrap, the "drop the press that points back through the portal" check still uses the old 60 degree Local_Plane rule
- File: `game/sim/woody.ts:130-138`.
- In screen mode the junction choice now uses the compass, but the wrap code drops a buffered press when `dot(press, partner.heading) >= cos 60` on the unscaled plane. That drops every arrow within 60 degrees of the outward street, not just the arrow(s) the compass would give to "back". On a diagonal outward street (for example 50 degrees from east) both Up (40 degrees off) and Right (50 degrees off) are dropped, although only one of them is "back" at the partner junction and the other could be the arrow for a different street there. A player who pressed that arrow before the wrap loses the press and Woody takes the default street. Narrow case (a wrap, a press made before it, an outward street between 30 and 60 degrees from both axes). I did not reproduce it on a real map; no test combines wraps with the compass (`portal-walk*.test.ts` use pressed axis directions only, as far as I read).
- Found by: read.
- Recommendation: use `nearestArrows(toScreen(partner.heading, scale)).includes(input)` in screen mode, with a test on a diagonal portal street.
- Status: open.

### R-29 (minor) The real-map test skips every junction with five or more streets, and its counts are per arrival, not per street
- File: `tests/game/sim/compass-maps.test.ts:62` (`if (incs.length > 4) continue;`), `:59-84`; `game/sim/compass.ts:78-82`.
- Requirement 2.3 asks for the compass assignment at junctions with 5 or more streets. With five streets and one reserved for "back" there are three arrows (two on an exact diagonal) for four other streets, so at least one exit has no arrow for that arrival. The test excludes these junctions, so their misses are not in the pinned `MISSES` counts and no test shows what happens there. The code itself handles any count (the search is `(n+1)^4` leaves at most, so a 6 to 8 street junction is a few thousand steps, once per junction crossing with a press; I did not measure). Also, the counts are "exit has no arrow for this arrival". They do not show that some street can never be left in a given direction from any arrival, which is the player's real question. I did not count how many five-plus junctions the seven maps have.
- Found by: read.
- Recommendation: add a second pinned count for junctions with 5 or more streets (misses per arrival, and streets with no arrival that reaches them), or a short property over `assignArrows` with 5 to 8 streets that checks determinism and the 90 degree cap (the existing property in `compass.test.ts:96` goes up to 6 streets and already covers that).
- Status: open.

### R-30 (minor) The compass assumes the 3D camera; the 2D fallback and the perspective are not accounted for
- File: `game/config.ts:25-30`; `game/render3d/camera.ts:6,8,17-20`; `game/render/` (2D renderer).
- `compassNorthScale` is cos 35 degrees, the orthographic foreshortening of north-south lines for a camera 35 degrees from vertical. The camera has FOV 40 degrees (perspective), so the foreshortening varies across the screen (nearer streets are larger, and the tilt seen at the top and bottom edge differs by a few degrees), and idle drift yaws the view up to 2 degrees. The scale is therefore an approximation for the 3D view, and the commit message says so ("shortened by the camera tilt"). The test `compass.test.ts:41` ties the constant to `TILT_DEG`, which is the right guard. The 2D canvas fallback (used when WebGL is missing) has no `tilt` in `game/render/` (grep found none), so I read it as a flat top-down plan. There the compass skews diagonal streets by a few degrees with no reason. I did not open the 2D renderer file, so that part is unverified.
- The sim stays pure: the scale is a `GameConfig` field fixed in `prepareRound` (`round-prep.ts:37`, `{ ...DEFAULT_CONFIG, steering }`), so it never reads camera state at runtime and a round cannot change it.
- Found by: read, `grep`.
- Recommendation: none needed for judging. If Forest wants the 2D fallback exact, `prepareRound` could set `compassNorthScale: 1` when the renderer is 2D. That is a product call.
- Status: open (accepted).

### R-31 (minor) Round-start Dead_End (Soho start junction 25502540) is outside the "arrival" condition that task 3.3 describes
- File: `game/sim/woody.ts:101-115`; `game/sim/woody-frame.ts:24-38`; `.kiro/specs/claude-work-review/design.md` ("Dead-end rule").
- At the round start Woody stands at the start junction with `heading = (0,0)` and `arrivedBy = null`. `chooseInWoodyFrame` then falls back at once to `chooseOutgoing` with the screen compass and `northScale` (line 34: `intoWoodyFrame` returns null for a zero reference). With a single street at that junction (a Dead_End), the compass gives it the nearest arrow by matching, and every arrow within 60 degrees of it on screen by the left-over rule. An arrow more than 60 degrees away (for example the opposite one) gets no street, so the press stays buffered and Woody does not move until a fitting arrow comes. The design's rule for 3.3 says "that Incidence is the arrival one"; at the start it is not (there is no arrival), so the new rule would not cover the Soho start junction, although the design's real-map check names it as a Dead_End.
- Relevance to 3.3: decide what the real-map test for 25502540 expects. As designed, "turn round" has no meaning at the start; the useful behaviour is "any arrow starts Woody along the only street". If so, 3.3 needs the condition `incidences.length === 1` (arrival or not), with the arrival check dropped, and a test in each mode. If Forest wants the current behaviour at the start, the real-map check should assert "an arrow within 60 degrees starts him; the others stay buffered".
- Found by: read.
- Status: fixed (task 3.3, Claude): the Dead_End rule in `chooseInWoodyFrame` also covers the round start (`arrivedBy` null), so any arrow sets Woody off at Soho's start junction in Woody's view. Tests: `tests/game/sim/woody-dead-end.test.ts`.

### R-32 (note) How a Dead_End behaves today, for task 3.3
- File: `game/sim/turn.ts:43-63`; `game/sim/compass.ts:70-125`; `game/sim/woody.ts:114`.
- At a Dead_End reached by a corridor, `assignArrows` gives the arrival street only the arrow(s) nearest straight back (Down in Woody's frame, because the arrival street points straight down there). The other arrows have no street, the left-over loop has `streets = []`, so `chooseOutgoing` falls to `best(others, heading)` with `others` empty and returns null. Woody stops (`woody.ts:114`) and Up, Left, Right stay in the Input_Buffer for good, which is the stuck press Requirement 4.3 describes. The matching change in `chooseInWoodyFrame` is a short branch before the assignment (one Incidence, press present: return it with `usedPressed: true`), as the design says. Screen mode needs no change (Requirement 4.2): the `config.steering === "woody"` switch in `woody.ts:104` keeps it separate.
- One more case for the tests: a Dead_End reached over a wrap. After the wrap, `arrivedBy` is the portal incidence and `heading` is inward from the partner (`woody.ts:125-128`), so a one-street partner junction would be a Dead_End whose single Incidence is the portal one; check what the rule returns there (the portal branch then wraps back).
- Found by: read.
- Status: no action (information for 3.3).

### R-33 (minor) Tie handling mixes `acos` angles with `1e-9` and `1e-6` tolerances
- File: `game/sim/compass.ts:34,48-52,95-103`.
- Ties are meant to follow "arrow order up, down, left, right, then streets in canonical order". The code compares sums of squared `Math.acos` angles with `cost < bestCost - EPS` where `EPS = 1e-9`, but `acos` of a dot product close to 1 loses precision (an error near 1.5e-8 rad is possible at about 0.0002 degrees), and `nearestArrows` uses a separate `1e-6` tolerance. Two mirrored streets whose angles differ only by float noise can therefore be ordered by the noise rather than the documented order. It stays deterministic on one engine (same operations, same inputs), so the quality bar holds in tests, and I found no property that fails. Whether `Math.acos` and `Math.hypot` give identical last bits in Safari, Firefox and V8 is not guaranteed by the language; the MCP server does not use the compass, so a difference would only change which street a press picks in an exact-tie junction. Not verified in any other browser.
- Found by: read.
- Recommendation: if it is worth the change, compare dot products (cosines) instead of angles and use one tolerance constant, and add a mirrored-junction test. Low priority.
- Status: open.

### R-34 (minor) `compassNorthScale: null` is documented as "old rule", but Woody's view ignores it, and `woody.ts` hides the null with a cast
- File: `game/sim/woody.ts:111`; `game/sim/woody-frame.ts:33,35`; `game/config.ts:25-30`.
- `config.compassNorthScale as number` passes null through a cast. In Woody's view, `chooseInWoodyFrame` calls `chooseOutgoing(..., 1)` with a fixed scale 1, so the compass is on whatever the config says; only at the zero-heading round start does the null reach `chooseOutgoing` (old angle rule). The doc comment and the game-loop text say null restores the old rule. No game path sets null (the only user is `reversal.prop.test.ts:19`), so no player can hit it. The cast is the only place a type lie hides.
- Found by: read.
- Recommendation: either narrow the type (`number`) now that the old rule has no user, or make `chooseInWoodyFrame` take `number | null` and pass it on. Fix together with R-31 if 3.3 touches `woody-frame.ts`.
- Status: open.

### R-35 (note) Checked with no defect
- Determinism: `grep` for `Math.random`, `Date.now`, `new Date`, `performance.now` in `game/sim/` finds nothing. `compass.ts` uses only `Math.hypot`, `Math.acos`, `Math.min`, `Math.max`, fixed arrow and street order, and no module state. `tests/game/sim/compass.test.ts:96` asserts the same input gives the same assignment (up to six streets, with and without an arrival).
- Sim/render boundary: the sim imports nothing from `game/render3d`. The constant lives in `DEFAULT_CONFIG` and is copied into the round's config before the round starts. The test `compass.test.ts:41` imports `TILT_DEG` from the camera and checks the two stay equal, so a change to the tilt fails a test instead of silently skewing the arrows.
- Mid-street reversal: `isBackPress` gives one arrow, or two on an exact diagonal. `compass.test.ts:132` is a property over the synthetic mazes (every arrow, both directions), and `compass-maps.test.ts` checks 3 positions per corridor and both directions on all seven maps (0 wrong reversals). `tryReverse` returns null when Woody is at a junction, so a press there is buffered.
- Real maps: `compass-maps.test.ts` runs over `STAGE_REGISTRY` (the seven built-in stages) and builds the index with the default portal links, so wraps are in the junction counts. Pinned misses are small (largest: San Marco, Venice, 8 exits that share the back arrow and 1 with no arrow) and an exact `toEqual` makes any change deliberate. It does not cover custom maps (task 2.4 covers those).
- Oblique and dual-carriageway streets: the commit's own cases (`compass.test.ts:52-80`: the recorded diagonal, a fork 25 degrees either side of up) cover oblique streets. Dual carriageways are two nearly parallel corridors; on screen they give nearly equal directions, so one arrow takes one and the left-over rule may give the other to the same arrow. That is the "three streets leave in almost the same direction" case the test header says is pinned (`noArrow: 1` for Venice).
- Round start: `stoppedAtStart && !choice.usedPressed` still makes Woody wait at the start until a press is used (`woody.ts:115`); with the compass a press that no street accepts stays buffered, as before for the old rule (`compass.test.ts:81-88` checks the buffered case).
- Default modes: `DEFAULT_CONFIG.steering` is `"screen"` but the player default is `"woody"` (`settings/steering.ts:33`, `app.ts:178`). So the seven-map compass counts describe Screen arrows mode; in Woody's view the compass runs in Woody's frame with scale 1 (`woody-frame.ts`), covered by `woody-steering.test.ts` and `woody-reversal-maps.test.ts`, which I did not read line by line.
- File sizes: `compass.ts` 127, `turn.ts` 63, `woody.ts` 192, `apply-events.ts` 90, `woody-frame.ts` 39, `config.ts` 111, `compass.test.ts` 154, `compass-maps.test.ts` 97 lines. All at or under 330.
- Spec text: `.kiro/specs/game-loop/requirements.md` was updated in the same commit (the Screen_Compass term and criteria 2.3, 2.6, 2.7). Criterion 2.18 (the wrap press rule) still describes the Turn_Tolerance check, which matches the code in R-28 but not the compass.
- Status: no action.

## Section E: custom maps (`d28e677`, `27f9b08`)

Scope: `git show d28e677 --stat` (12 files, 532 insertions) and `git show 27f9b08 --stat` (2 files, 38 insertions). Files read in the working tree: `game/custom-map.ts`, `game/ui/custom-map-field.ts`, `game/main.ts`, `game/app.ts`, `game/stages.ts`, `game/round-prep.ts`, `game/agents/coordinator.ts`, `game/agents/badge-model.ts`, `game/storage/high-score-store.ts`, `game/render3d/city/loader.ts`, `mcp-server/presets.ts`, `mcp-server/tools.ts`, `maze/preset.ts`, `maze/buildings-file.ts`, `maze/neighbourhood-id.ts`, `maze/options.ts`, `maze/names-extract.ts`, `game/index.html`, `game/styles.css`. Tests read: `tests/game/custom-map.test.ts`. One live probe of the OSM API (see R-38, results recorded). Method: read and grep, no source edits.

### R-36 (minor) The OSM API request carries no `User-Agent` header; the OSM policy requires a valid identifying User-Agent
- File: `game/main.ts:242`; `game/custom-map.ts:19`.
- The OSM API usage policy (operations.osmfoundation.org/policies/api/) requires "valid User-Agent identifying application and version" and states that faking another app's User-Agent will get the client blocked. The game's `fetchText` sends `Accept: application/json` only (from the `fetch` default). No `User-Agent` is set in `custom-map.ts` or in `main.ts`'s `fetchText` injection, and the browser sends its own UA string (`Mozilla/5.0 …`). A live probe from this machine with no special UA got a 200 response, so the API serves generic browser requests today, but the policy explicitly addresses this and says it may block without notice.
- The policy also asks for "a valid HTTP Referer if known". The browser sends `Referer` on cross-origin fetches automatically when the `Referrer-Policy` is not `no-referrer`; the game's HTML has no explicit policy, so the default `strict-origin-when-cross-origin` sends the origin `https://adarshpuri20.github.io` as `Referer` on cross-origin requests (confirmed by the probe: OSM sent CORS headers accepting that origin). That part is fine.
- Found by: read, OSM policy page, and a live probe.
- Recommendation: add a `User-Agent` header to the `fetchText` call in `main.ts`, e.g. `Woody's Maze Chase / 1.0 (https://adarshpuri20.github.io)`, and test that the header is passed through. Low risk now but non-compliant.
- Status: open.

### R-37 (minor) No `loadNamesText` on the custom `StageEntry` when the preset text has been built in-browser; the display name in the entry loses its way names on `resolveStage` cache miss
- File: `game/custom-map.ts:109`; `game/stages.ts:138-150`; `game/round-prep.ts:30`.
- `stageFromOsm` creates the entry with `loadPresetText: () => presetText` and `loadNamesText: () => namesText` (line 109). That is correct. However, `resolveStage` caches by `WeakMap` keyed on the entry object. After `d28e677` a second fetch to the same coordinate replaces the entry in the registry (`custom-map-field.ts:57-62`): the old entry is spliced out and a new one is pushed. The `WeakMap` cache on the old object is unreachable and gets GC'd. The new entry object is not in the cache yet, so `resolveStage` calls `resolveStageUncached` again, which calls `entry.loadPresetText()` to re-parse the preset. That is correct and harmless. The only concern is whether the new entry object's `loadNamesText` is wired: it is (`stageFromOsm:109` always sets it). Checked. No defect.
- However: `start-preview.ts` holds a `Slot` whose `stageId` is the old entry's id. After replacement `selectStage` sets `selectedStageId` to the same id (same coordinate → same bbox → same `neighbourhoodId`), so `drawFrame` sees `slot.stageId === selected.id` and continues with the old preview renderer. The old entry's preset and maze are still in memory (the old `StageEntry` object is referenced by the slot closure). When the round starts, `prepareRound` resolves from the new entry, which produces the same maze (same coordinate, same seed). So there is no discrepancy. Marked note: no defect found.
- Found by: read, tracing the WeakMap key lifecycle, the slot id comparison, and the registry splice.
- Status: no action.

### R-38 (note) OSM API CORS and attribution: checked, no defect
- Live probe (read-only, one request): `GET https://api.openstreetmap.org/api/0.6/map.json?bbox=…` from this machine with `Origin: https://adarshpuri20.github.io` returned HTTP 200 with `Access-Control-Allow-Origin: https://adarshpuri20.github.io`. The OSM API serves cross-origin browser requests directly (not Overpass; the commit correctly uses the `api.openstreetmap.org/api/0.6/map` endpoint). No request is made at page load: `main.ts:241` wires `fetchText` and `bindCustomMapField` only calls it inside `run()`, which runs only on button press or Enter. Attribution "© OpenStreetMap contributors" is in `game/index.html:63` (always visible). The README was updated to describe the in-browser request. `README.md` already states the ODbL.
- Found by: read and live probe.
- Status: no action.

### R-39 (minor) No request size limit: a large bbox response (up to 50,000 nodes by OSM policy) is loaded into memory in one `res.text()` call, with no timeout or size cap
- File: `game/main.ts:242-244`; `game/custom-map.ts:143-153`.
- `loadCustomStage` calls `fetchText(url)` and returns the full response text. `main.ts` does `await res.text()` without checking `Content-Length`. The OSM API's own cap is 50,000 nodes and returns 509 when exceeded (handled: returns a "too much map data" message). But a dense 1,100 m box in a city like Manhattan could return several MB before hitting that limit, and the probe showed 64 KB for a small box. There is no timeout on the request either: `loadCustomStage` calls `fetchText` inside a try/catch that converts a thrown error to "Could not reach OpenStreetMap", but a stalled fetch (server keeps the connection open without sending a response) hangs the field for as long as the browser's default TCP timeout, which is several minutes. The UI disables the button and input during the fetch (correct), so only one request is in flight at a time, and the player is not stuck in a game loop. This is the same class of issue as R-17 (loading panel stuck on a stalled fetch), but only the custom-map field is frozen; the rest of the page is live and the player can reload.
- Found by: read. Not reproduced (no adversarial server available).
- Recommendation: add an `AbortController` with a 15 s timeout in `main.ts`'s `fetchText`, and re-enable the button on abort with the "OSM busy or unreachable" message. Low priority.
- Status: open.

### R-40 (minor) `parseLatLon` accepts coordinates outside the poles but only rejects `|lat| > 85`; a point at `lat=84.5` is at the edge of the Mercator projection and may produce a degenerate bbox
- File: `game/custom-map.ts:36-39`.
- `parseLatLon` returns null when `Math.abs(lat) > 85` or `Math.abs(lon) > 180`. This matches the OSM API's bounding box restriction (which also cuts off at ±85 or ±90 lat). `bboxAround` computes `dLon = sizeM / 2 / (M_PER_DEG * Math.cos(lat * π / 180))`; at `lat = 85` this is `600 / (111320 * cos(85°)) ≈ 600 / 9710 ≈ 0.062°`. At `lat = 85.0001` (just past the guard), `cos` is about the same value, so no division-by-zero risk. The bbox passed to `checkBbox` is validated for `south < north` and `west < east` before `buildPresetJson` runs; a geometry error would surface as a preset parse failure. No defect found.
- Note: the OSM API itself returns a 400 on a bbox whose `minlat` or `maxlat` is outside [-90, 90]; `downloadMessage(400)` already handles that correctly.
- Found by: read, arithmetic.
- Status: no action.

### R-41 (minor) The custom `StageEntry` has no `shortName` property, but the high-score store key requires the stable `Neighbourhood_ID`; the custom stage high score persists correctly per coordinate
- File: `game/storage/high-score-store.ts:1-50`; `game/app.ts:218`; `game/stages.ts:149`.
- `store.read(stageId)` and `store.write(stageId, score)` use the `stageId` from `resolveStage`, which calls `neighbourhoodId(preset.shortName, preset.bbox)`. For a custom stage, `preset.shortName` is `customShortName(p, sizeM)` (e.g. `my-517600n-1340w-600`), which is deterministic for the same coordinate and size (tested in `custom-map.test.ts:54-57`). The `neighbourhoodId` appends the five-decimal bbox, so the full key is unique per spot. The store key is `woody:highscore:v1:<neighbourhoodId>`. There is no size-limiting on the number of keys; each custom map presses adds one key to `localStorage`. A very active player could accumulate many keys, but each is about 60 bytes (key) plus the score string, so hundreds of plays are under 20 KB. The `setItem` call is wrapped in try/catch (store line 42): a full-storage exception silently degrades to in-memory scores. No defect found.
- Found by: read, tracing the stageId → store key path.
- Status: no action.

### R-42 (minor) The agents badge on a custom map is always "Agents: local": correct, but no test covers this claim
- File: `game/agents/badge-model.ts:28-38`; `game/agents/coordinator.ts:72-73`; `game/main.ts:198-213`; commit message: "Custom maps plan monsters in the browser (the MCP server knows the built-ins)".
- `createCoordinator` calls `client.planMove` with the monster's current snapshot, which includes `neighbourhoodId` from `ctx.maze` (the custom stage's id). The MCP server's `planMove` handler calls `deps.presets.get(id)` (tools.ts:127), which returns null for any id not in the server's preset cache (the seven bundled stages only), and returns `isError: true` with "unknown neighbourhood". `mcp-client.ts:77` returns null on `isError`, and the coordinator keeps the local plan and sets `source = "local"` (beat-plans.ts). `badgeView` sees at least one "local" source and shows "Agents: local". This is the designed behaviour. No test asserts that a custom-map stage's id is not in the server's preset cache, nor that the coordinator falls back to local for all four monsters. The badge behaviour under a custom map is covered only by a manual check and the commit message.
- Found by: read, tracing the custom stageId → MCP fallback path.
- Recommendation: add one `badgeView` unit test with `urlSet: true`, custom stageId, and all sources `"local"` to confirm the display says "Agents: local"; and if feasible, one coordinator test that returns `isError: true` from the client and verifies `lastSources()` is all `"local"`. Low effort.
- Status: open.

### R-43 (minor) The `loadCity` callback in `main.ts` checks `customCities` first; a custom stage that lacks a buildings file still falls through to `loadCityFile`, which looks for a static asset and finds none, returning null correctly — but the code makes an unnecessary 404 on a hypothetical URL
- File: `game/main.ts:198-213`.
- For a custom stage, `customCities.has(shortName)` is true only when `stageFromOsm` returned buildings (line 122 of `custom-map.ts`). When the city is null (a stage with no buildings), `customCities.set` is never called (`custom-map-field.ts:69`: only calls `deps.cities.set(shortName, city)` when `city` is truthy). Then `loadCity` falls through to `load3d().then((mod) => mod.loadCityFile(shortName, { urlFor: buildingsUrlFor }))`. `buildingsUrlFor` looks in `BUILDINGS_GLOB` for `../maze/presets/<shortName>.buildings.json`; a custom short name like `my-517600n-1340w-600` is not in that glob, so `buildingsUrlFor` returns `undefined`, and `loadCityFile` returns `null` immediately with no request. No 404 occurs. Marked note: checked, no defect.
- Found by: read, tracing the custom shortName → `buildingsUrlFor` → `BUILDINGS_GLOB` lookup.
- Status: no action.

### R-44 (minor) The `resolveStage` cache (`WeakMap`) and the start-preview `slot` both hold state that is not reset when the custom map is replaced; the old renderer preview continues until the first draw frame detects the stage id match, which it will because the stage id is the same
- File: `game/start-preview.ts:88-95`; `game/ui/custom-map-field.ts:57-62`.
- Fetching the same coordinate twice replaces the entry in the registry. `selected.id` is the same `neighbourhoodId` both times. `drawFrame` checks `slot.stageId !== selected.id`; because both are the same string, the slot is kept and the old renderer continues drawing. The new entry never enters the preview until something else changes the selection. This is cosmetically invisible (same point, same maze, same scene) but means the new entry's `loadNamesText` closure is not what the preview uses. The preview does not display street names, so this is not visible. No defect.
- Found by: read.
- Status: no action.

### R-45 (minor) No test for maze properties of a custom stage: connectivity, all treats reachable, no zero-length corridors, den and castle placement, portal presence
- File: `tests/game/custom-map.test.ts:76-96`.
- The test builds a custom stage from Soho elements and calls `buildStageMaze`, asserting `maze.ok`. It does not assert that the resulting maze satisfies the quality-bar properties: fully connected, every treat and power-up reachable from `puppyStart`, no zero-length corridors. Those properties are tested for the built-in presets in `tests/game/all-stages.test.ts` and `tests/maze/connectivity.test.ts`, and the same code path (`generateMaze`) is used for custom stages, so a regression would be caught by those tests. But the custom-stage test could also check that `maze.value.treats.length > 0`, `maze.value.powerUps.length === 4`, and `maze.value.portals !== undefined` (Soho has portals) to give a quick health-check specific to the custom flow. Currently any failure in those steps returns an `ok: false` from `buildStageMaze`, which the test only asserts is `ok: true`.
- Found by: read.
- Recommendation: add assertions on `treats`, `powerUps` and connectivity for the custom stage in the existing test. Low effort.
- Status: open.

### R-46 (note) Prototype-pollution and injection checks: no defect found
- `parseLatLon` extracts only two numbers from the input string with a regex; no object key assignment from user text. `customShortName` takes numbers only (rounded abs values) and a size constant. `buildPresetJson` and `extractNames` receive the already-parsed preset; they write JSON with `JSON.stringify`, which serialises safely. `splitOsm` iterates `elements` as an array of unknown objects; it checks `typeof e.type === "node"/"way"` and `typeof e.id === "number"` before reading other fields. Tags are read with `typeof tags["highway"] === "string"`, so `Object.prototype` injection would need `typeof Object.prototype.highway === "string"` to be true, which it is not by default. `buildBuildingsJson` follows the same pattern. `parseBuildingsFile` calls `JSON.parse` and then checks each field explicitly. No `innerHTML`, `insertAdjacentHTML`, `eval`, or `new Function` was found in any of the custom-map code paths. No defect.
- Found by: `grep` for `innerHTML`, `eval(`, `new Function`; read of the input-to-JSON pipeline.
- Status: no action.

## npm test result (task 2.4)

Run: `npm test` (Vitest 5.1.0) in `c:\Kiroween game`. Duration approximately 475 s (8 min). No test edits before the run; source tree is at `cde7ca1` (working tree matches `origin/main`).

| Metric | Value |
|---|---|
| Test files | 491 passed, 0 failed |
| Tests | 3,714 passed, 2 skipped, 0 failed |
| Exit code | 0 |

The two skipped tests are the Chrome-dependent scan (`scan:fc5`) entries which skip with exit 0 when Chrome is absent, consistent with earlier runs.

## Task 3.1 result

**R-17 fix verified** (2026-12-02, task 3.1 completion run):

- `game/app-helpers.ts:134-142` (`loadCityThen`): `safeNext` wraps every call to `next` in try/catch; a throw calls `onError?.()`.
- `game/app.ts:181` (`startRound`): passes `() => { starting = false; if (!disposed) fail("Could not start the game"); }` as `onError`, so a synchronous throw inside the city-load callback resets `appState.screen` to `"start"`.
- `tests/game/loading-panel.test.ts`: 2 tests that reproduce the bug (renderer.resize throws → panel stays on "loading") and confirm the fix (panel resets to "start"; second Play is accepted). This file was added by the previous sub-agent run.
- File sizes after the fix: `app.ts` 329 lines, `app-helpers.ts` 147 lines. Both within the 330-line limit.

**0 blockers, 1 major** in this review. The major (R-17) is now **fixed**.

**npm test (task 3.1 run):**

| Metric | Value |
|---|---|
| Test files | 492 passed, 0 failed |
| Tests | 3,716 passed, 2 skipped, 0 failed |
| Exit code | 0 |
| Duration | ~393 s |

Up from 491 files / 3,714 tests at task 2.4; the two new tests are the loading-panel error-recovery tests.

## Final summary (task 4.1)

Kiro's credits ran out at 22:25 PT on 2026-12-02, part-way through task 3.2. Forest asked Claude to finish the spec. Claude kept Kiro's finished 3.2 edits (R-2, R-4), dropped Kiro's unfinished R-11 test (it built a preset with the wrong shape and failed to load), and wrote task 3.3 (the Dead_End rule in Woody's view, which also closes R-31).

| Severity | Found | Fixed | Open | No action |
|---|---|---|---|---|
| blocker | 0 | 0 | 0 | 0 |
| major | 1 | 1 (R-17) | 0 | 0 |
| minor | 36 | 3 (R-2, R-4, R-31) | 28 | 5 |
| note | 9 | 0 | 0 | 9 |

The open minor findings are test-coverage gaps, doc drift and small robustness items; none breaks play or the live site. They stay open with the reasons given in each finding. The final suite, `tsc`, build and bundle check results are in the commit that closes this spec.
