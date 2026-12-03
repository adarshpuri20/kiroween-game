# Requirements Document: claude-work-review

## Introduction

Between 2026-11-29 and 2026-12-02 Claude changed the game directly, without a Kiro spec. Forest asked Kiro to go through that work so there are no gaps or bugs (2026-12-02 19:05: "suggest to kiro do a parse on the things you build, so there are no gaps and bugs"). This spec is a review-and-fix pass. It is not new features, apart from one small rule Forest's play-test found (dead ends in Woody's view).

Work under review, by commit on `main`:

| Commit | Change | Main files |
|---|---|---|
| `9f11f74`, `eec430b` | Public MCP server on Render; shared preset cache; 600 ms plan deadline | `mcp-server/*`, `game/agents/*` |
| `1c08638` | Seven built-in neighbourhoods; camera near/far planes fitted to the map | `game/stages.ts`, `game/render3d/camera.ts`, `game/render3d/gl-renderer.ts` |
| `942a73c` | Loading panel at round start; compact HUD below 720 px; swipe controls | `game/app.ts`, `game/ui/shell*.ts`, `game/styles.css`, `game/render/layout.ts`, `game/render/hud.ts`, `game/input/touch.ts`, `game/input/input.ts`, `game/round-prep.ts` |
| `da38e53` | Screen compass for Woody's turns | `game/sim/compass.ts`, `game/sim/turn.ts`, `game/sim/woody.ts`, `game/sim/apply-events.ts`, `game/config.ts` |
| `d28e677`, `27f9b08` | "Your own neighbourhood": load an OpenStreetMap spot in the browser | `game/custom-map.ts`, `game/ui/custom-map-field.ts`, `maze/names-extract.ts`, `game/main.ts`, `game/index.html` |

Constraints: the Simulation stays pure and deterministic; never edit `docs/kiro-usage-log.md`; every file in `/game` and `/planner` stays at or under 330 lines; PowerShell commands never use `&&`; the game rules (speeds, scores, timers, catch rules) do not change.

## Requirements

### Requirement 1: Working tree in sync

1. WHEN the review starts, THE working tree SHALL be at `origin/main`, using `git fetch origin` then `git reset --hard origin/main`. Untracked files stay. The commands are run one at a time, and no other git command that changes the tree is used anywhere in this spec.
2. THE Vite dev server SHALL be running on port 5173 for Claude's play-test. Start it with `npm run dev` in its own background terminal only if nothing is listening on 5173; never stop it.

### Requirement 2: Review report

1. FOR each commit in the table, THE review SHALL read the change and its tests and list, in `docs/reviews/claude-work-review_2026.12.02.md`:
   - every gap (a stated behaviour with no test);
   - every bug (behaviour that is wrong, inconsistent with the specs or steering, or fragile);
   - every risk to judges on the live site.
2. EACH finding SHALL give the file and line, what is wrong, how it was found (read, test, or reproduction), and a severity: `blocker` (breaks play or the live site), `major` (wrong behaviour a player can hit), or `minor`.
3. THE report SHALL check these points in particular:
   - the loading panel cannot get stuck, including on a failed city load and on Main menu during loading;
   - the compact HUD at 320 to 719 px and on resize during a round;
   - swipes never steer on menus, and a second finger is ignored;
   - the compass assignment at junctions with 5 or more streets, and at portals;
   - custom maps: invalid input, a slow or failed OpenStreetMap request, replacing a custom map, Main menu and Play again on a custom map, and the agents badge on a custom map;
   - the stage registry and start-preview cache when a custom stage is added;
   - the MCP client's fallback when the server rejects an unknown neighbourhood.

### Requirement 3: Fixes

1. FOR each `blocker` and `major` finding, THE fix SHALL come with a test that fails before the fix and passes after it.
2. `minor` findings SHALL be fixed when the fix is small and safe; otherwise they are listed as open in the report, with a reason.
3. THE full suite (`npm test`), `npx tsc --noEmit -p .`, `npm run build` and `npm run check:bundle` SHALL pass at the end.

### Requirement 4: Dead ends in Woody's view

**User Story:** As a player steering from Woody's view, I want any arrow to turn Woody round at a dead end, so that he never looks stuck.

1. WHILE Steering_Mode is `"woody"`, WHEN Woody is stopped at a Junction whose only Corridor is the one he arrived by (a Dead_End), THE Simulation SHALL take Up, Left, Right or Down as "turn round" and send him back along that Corridor.
2. WHILE Steering_Mode is `"screen"`, THE Dead_End behaviour SHALL stay as it is.
3. A buffered Up, Left or Right that reaches a Dead_End SHALL be used to turn round, so it is not left stuck in the buffer.
