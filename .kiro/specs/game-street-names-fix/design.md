# Game Street Names Fix Bugfix Design

## Overview

The MCP_Server builds Junction_Labels from `maze/presets/gaslamp.names.json` through `buildJunctionLabels`. The Game never does, so `createCoordinator` receives no `labels` and every local Intent reads "the next junction". Because `monsterPlansEqual` compares `intent`, a server plan with street names never equals the Local_Plan, `chooseSource` flags a mismatch, and the Agents_Badge cannot show "Agents: MCP" on Gaslamp.

The fix gives the Game the same labels the server uses. It changes only where labels come from. Planner routes, Game_State movement and the MCP tools stay as they are.

Four changes:

1. Move the names-file parsing out of `mcp-server/presets.ts` into a pure shared module `planner/names-parse.ts` (`parseNamedWays(text)`). The server and the Game both call it, so the two sides cannot disagree on which ways are valid.
2. Load the names file in the browser as raw text with the same eager `?raw` glob that `game/stages.ts` already uses for `gaslamp.json`.
3. Build the labels once per round in the Game (`parseNamedWays` then `buildJunctionLabels(maze, ways)`) and pass them to `createCoordinator`.
4. Add a parity test: server `planMove` and the Game's local `planMonster` give equal plans, and the Intent contains a real street name from the names file.

### Decision: how the names file reaches the browser

| Option | Result |
|---|---|
| Vite JSON import (`import names from "../maze/presets/gaslamp.names.json"`) | Static and typed, but the build fails if the file is missing (breaking requirement 3.3). Vite also converts the JSON into a JS object literal, and the shape is unvalidated, so `parseNamedWays` could not be reused as is. |
| Static asset fetched at runtime (`public/`) | Adds a network request and an async path to `startRound`, which is synchronous today. It needs a second copy of the file or a copy step, and it breaks the offline fallback. |
| **Eager `?raw` glob (chosen)** | Same mechanism as `loadGaslampText` in `game/stages.ts`. A missing file gives an empty record, not a failed import (3.3). The text goes through the same `parseNamedWays` as the server, which validates it. The load is synchronous, offline, and uses no `node:` import. |

Bundle size: `maze/presets/gaslamp.names.json` is 30,787 bytes raw. As a string inside the entry chunk it gzips to a small fraction of that (about 8 KB expected; the actual figure is measured, not assumed). The last `dist/` build has an entry chunk of 337,027 bytes raw and a lazy `render3d` chunk of 580,407 bytes raw. Task 4 runs `npm run build` and `scripts/check-bundle.ts` and records the new gzip total against the 250 KB (256,000 bytes) budget. If the total would exceed the budget, the fallback is a lazy chunk: use a non-eager glob and `await` it in `startRound`. That fallback is not planned unless the measurement requires it.

`import.meta.glob` is Vite-only. Vitest runs under Vite, so the same glob works in tests, as it does for `gaslamp.json` today.

## Glossary

- **Bug_Condition (C)**: The Game plans locally on a preset whose names file exists and a Junction has a known street name, so the Local_Plan's Intent says "the next junction".
- **Property (P)**: Server and local plans for the same snapshot are equal, and the Intent names the real street(s).
- **Preservation**: Behaviour for Junctions without names, presets without a names file, routes, Game_State, Intent length and determinism, and the server's file-based loading.
- **Junction_Label**: The text for a Junction in an Intent: one name, "A & B" for two or more, or "the next junction".
- **Local_Plan / server plan**: The Monster_Plan from `planMonster` in the browser, or from `planMove` in `mcp-server/tools.ts`.
- **parseNamedWays**: New pure function in `planner/names-parse.ts` that turns names-file text into `NamedWay[]`. Malformed input gives `[]`.
- **buildStageLabels**: New function in `game/stage-labels.ts` that returns a `LabelLookup` for a Maze and the names text.
- **loadNamesText**: New optional member of `StageEntry` returning the raw names text, or `""` when none exists.
- **createCoordinator**: In `game/agents/coordinator.ts`; already accepts `labels?: LabelLookup`.
- **monsterPlansEqual**: In `planner/plan-equal.ts`; compares route, mode, charging, `intentKind` and `intent`.

## Bug Details

### Bug Condition

The bug manifests whenever the Game plans on a preset that has a names file. `game/app.ts` (`finishStart`) calls `createCoordinator({ ctx, ...deps.agents })` and `deps.agents` (built in `game/main.ts`) has no `labels`, so `planMonster(..., deps.labels)` gets `undefined` and `labelFor` returns `NO_LABEL`.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type { neighbourhood: Neighbourhood, planner: "local" | "server" }
  OUTPUT: boolean

  RETURN X.planner = "local"
         AND namesFileExists(X.neighbourhood)
         AND junctionHasKnownStreetName(X.neighbourhood)
END FUNCTION
```

### Examples

- Gaslamp, Wolfy's first Beat. Server: "tracking scent to 5th Avenue & Market Street". Local before the fix: "tracking scent to the next junction". Plans unequal, server plan dropped. Expected: both read the street names and are equal.
- Gaslamp, Mummie cutting off at a named junction. Before: "cutting you off at the next junction". After: "cutting you off at 5th Avenue & Market Street" (shortened by `shortenLabel` if needed to stay within 40 characters).
- Server running and in time, all four monsters released. Before: Plan_Source `local` for all, badge "Agents: local". After: `server`, badge "Agents: MCP".
- Edge: a Junction with no known name. Both sides give "the next junction". No change.
- Edge: a preset with no names file. `loadNamesText` returns `""`, labels are an empty map, and planning proceeds with the fallback without throwing.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Junctions with no known street name keep "the next junction" (3.1).
- One name gives that name; two or more give "A & B" from the first two in alphabetical order (3.2). `buildJunctionLabels` is not edited.
- Presets with no names file, or Mazes with no labels, plan with the fallback and do not throw (3.3).
- Equal Game_States after every Tick for server on, off and slower than the Plan_Deadline (3.4). Labels change Intent text only.
- Intent stays at 40 characters or fewer and deterministic (3.5).
- The MCP_Server still loads presets through `maze/node.ts` and answers `plan_move` and `describe_maze` the same way (3.6). Only its names parsing moves to the shared function, with identical behaviour.
- Server unset or down: "Agents: local", no console errors, `npm test` and the Docker check green (3.7).

**Scope:**
All inputs other than "local planning on a preset with a names file and a named Junction" are unaffected. This includes:
- Unnamed Junctions and presets without names files
- Route, step and mode content of every plan
- Server-side planning and tool output

## Hypothesized Root Cause

The cause is confirmed by reading the code rather than hypothesized:

1. **Missing wiring in the Game**: `createCoordinator` supports `labels`, but nothing in `game/app.ts` or `game/main.ts` builds or passes them. `grep` for `buildJunctionLabels` finds it only in `mcp-server/presets.ts`.
2. **Node-only parsing**: The names-file parsing (`readNamedWays`) lives in `mcp-server/presets.ts`, which imports `node:url`, `node:path` and `maze/node.ts`. The browser graph test forbids those, so the Game could not reuse the code and nobody ported it.
3. **Intent in the equality check**: `monsterPlansEqual` compares `intent`. This is correct and stays. It turns the missing labels into a visible mismatch instead of a cosmetic difference.
4. **Spec gap**: Requirement 6.8 says the lookup is shared, but no test compared a server plan with a local plan on a named preset, so the gap was not caught.

## Correctness Properties

Property 1: Bug Condition - Local plans use the real street names and equal the server plan

_For any_ preset with a names file and any World_Snapshot and Monster on that preset's Maze (isBugCondition returns true), the fixed Game SHALL build its labels from the names file with `parseNamedWays` and `buildJunctionLabels`, and `monsterPlansEqual(localPlan, serverPlan)` SHALL hold, including equal Intent text. When the destination Junction has a known street name, the Intent SHALL contain that name (or the first two, as "A & B"), subject to the 40-character limit.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

Property 2: Preservation - Everything outside named-junction local planning is unchanged

_For any_ input where the bug condition does NOT hold (an unnamed Junction, a preset with no names file, a Maze with no labels, or any route or Game_State content), the fixed code SHALL produce the same result as the original code: the same "the next junction" fallback, the same routes and Game_States for server on, off and slow, Intents of at most 40 characters that are equal for equal arguments, and the same MCP_Server tool output.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**

## Fix Implementation

### Changes Required

**File**: `planner/names-parse.ts` (new, pure, no I/O)

- Export `parseNamedWays(text: string): NamedWay[]`. It is the body of `readNamedWays` after the file read: `JSON.parse`, require `ways` to be an array, keep entries with a string `name` and an array `points`, filter points with `isPoint`, and return `[]` on any parse error.
- Import only the `NamedWay` type from `./labels-build`. No `node:` import, no `Math.random`, no clock.
- Export it from `planner/index.ts` next to `buildJunctionLabels`.

**File**: `mcp-server/presets.ts`

- Replace the local `isPoint` and the JSON handling in `readNamedWays` with `parseNamedWays(text.value)`. Keep the `readPresetText` call and the missing-file `[]` result. Behaviour is identical; existing server tests must stay green without edits.

**File**: `game/stage-labels.ts` (new)

- `buildStageLabels(maze: Maze, namesText: string): LabelLookup` returns `buildJunctionLabels(maze, parseNamedWays(namesText))`. An empty string gives an empty map. It never throws.

**File**: `game/stages.ts`

- Add `loadNamesText?: () => string` to `StageEntry`.
- Add `loadGaslampNames()` using the literal `import.meta.glob("../maze/presets/gaslamp.names.json", { query: "?raw", import: "default", eager: true })`, returning `""` when absent. Wire it into the Gaslamp `STAGE_REGISTRY` entry. Keep the glob call literal, as Vite requires.

**File**: `game/app.ts` (`startRound`, `finishStart`)

- After `buildStageMaze`, compute `labels = buildStageLabels(maze, safeNamesText(entry))`, where `safeNamesText` calls `entry.loadNamesText?.()` inside a `try` and returns `""` on error or when the member is absent.
- Pass `labels` through to `finishStart` and call `createCoordinator({ ctx, labels, ...deps.agents })`. Put `labels` before the spread so a test can still override it through `deps.agents`.
- `SimContext`, the sim, and `createRound` are not touched, so Game_State cannot depend on labels (3.4).

**File**: `game/main.ts`

- No change expected. If task 3 shows `deps.agents` needs a `labels` field for tests, add it as optional in `AppDeps`, but the default path goes through `startRound`.

**Browser-safety**: new browser-side files import only `planner/*` (pure) and `maze/types`. `tests/game/browser-graph.test.ts` stays unchanged and must stay green; it already forbids `node:` specifiers, `mcp-server/*` and `maze/node.ts` from `game/main.ts`.

### Server/local plan-equality test

**File**: `tests/game/street-names-parity.test.ts` (new). It uses `tests/support/gaslamp.ts` (`gaslampAvailable`, `gaslampName`) and skips with the existing reason if the preset is missing.

Setup:
- Game side: `resolveStage(STAGE_REGISTRY[0])`, `buildStageMaze(preset)`, `buildStageLabels(maze, entry.loadNamesText())`, `buildMazeIndex(maze)`.
- Server side: `createPresetSource()` then `get(stageId)`. First assert that the Game's `stageId` equals the server's `LoadedPreset.id` and that both Mazes have the same junction ids, so both sides plan on the same graph.
- Names text: the test reads the file from disk with `node:fs` (tests may use `node:` imports) and also checks that `entry.loadNamesText()` equals it, so the Vite `?raw` path and the disk path agree.

Cases:
1. **Labels equal**: Game labels and `LoadedPreset.labels` have the same entries (same size, same text per Junction id).
2. **Equal plans with a real street name**: for each of Wolfy, Drac, Mummie and Franky, build a World_Snapshot at the start state with `worldAt` and `heldMonsters` (from `tests/support`), call `planMove({ monster, snapshot, self }, { presets })` and parse the JSON from `content[0].text`. Compute the Local_Plan with `planMonster(PERSONALITY_OF[name], index, self, snapshot, gameLabels)`. Assert `monsterPlansEqual(local, server)`.
3. **Intent contains a real street name**: take the names set from the file (distinct trimmed `name` values). Pick a snapshot where the destination Junction has a label (choose a Junction id with an entry in `labels` and place Woody so Wolfy's anchor is that Junction; if the anchor cannot be forced, scan Junctions in id order for the first plan whose label is not "the next junction"). Assert the local `intent` contains at least one name from the file, or its `shortenLabel` form when the combined text would pass 40 characters. This is the explicit "Intent text with a real street name" check and it also asserts `intent !== "tracking scent to the next junction"`.
4. **Property test** (`fast-check`, `propConfig`, at least 100 runs): for a generated Woody Position (junction or corridor offset) and monster placement, `monsterPlansEqual(local, server)` holds for all four personalities, and `intent.length <= 40`. The generator draws only from existing Junction ids and Corridor lengths.
5. **Negative control**: with `labels` undefined, the local intent for the case-3 snapshot is not equal to the server plan. This shows the test would have caught the bug.

### Other tests

- `tests/planner/names-parse.test.ts`: valid file, missing `ways`, non-array `ways`, entries with a non-string name or missing points, non-finite points dropped, invalid JSON gives `[]`, and a round-trip with `buildJunctionLabels` equals what `createPresetSource` produced before the refactor (use the real Gaslamp file).
- `tests/game/stage-labels.test.ts`: empty text gives an empty map; real Gaslamp text gives a non-empty map; same input twice gives equal maps (determinism).
- `tests/game/stages.test.ts` (extend): `loadNamesText` for Gaslamp returns non-empty text; an entry without it is accepted.
- `tests/game/app*.test.ts` (extend one): on a started Gaslamp round, `createCoordinator` receives non-empty `labels` (spy through `deps.agents` or assert a bubble Intent contains a street name), and with a stub entry lacking `loadNamesText` the round still starts without throwing.
- Server tests in `tests/mcp-server/` run unchanged.

## Testing Strategy

### Validation Approach

First write the parity tests and run them on the unfixed code to see the failures. Then apply the fix and see them pass. Run the full suite and the Docker check at the end.

### Exploratory Bug Condition Checking

**Goal**: Show that the Game builds no labels and that the plans differ only in Intent, which confirms the root cause.

**Test Plan**: Write `tests/game/street-names-parity.test.ts` cases 2 and 3 first. Because `buildStageLabels` does not exist yet, write a small temporary harness that uses the unfixed wiring (`labels` undefined) to produce the local plan. Run it on the unfixed code.

**Test Cases**:
1. **Wolfy first Beat**: server Intent has street names, local says "the next junction" (will fail on unfixed code).
2. **All four monsters**: `monsterPlansEqual` is false for each, and the route fields are equal while `intent` differs (will fail on unfixed code).
3. **Coordinator wiring**: `createCoordinator` called from `startRound` receives `labels === undefined` (will fail on unfixed code).
4. **Unnamed Junction**: both sides give "the next junction" (should pass on unfixed code; confirms the difference is limited to named Junctions).

**Expected Counterexamples**:
- Equal `plan`, `mode`, `charging`, `intentKind`; unequal `intent`.
- Cause confirmed: no code path in `game/` builds labels. If routes also differ, the cause is wrong and this must be re-hypothesized.

### Fix Checking

**Goal**: For all inputs where the bug condition holds, the fixed Game's plan equals the server plan and names the street.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  local  := planMonster(p, index, self, snapshot, buildStageLabels(maze, namesText))
  server := planMove({ monster, snapshot, self }, { presets })
  ASSERT monsterPlansEqual(local, server)
  ASSERT local.intent contains a street name from the names file OR the fallback for an unnamed Junction
END FOR
```

### Preservation Checking

**Goal**: For all inputs where the bug condition does NOT hold, the fixed code matches the original.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT original(input) = fixed(input)
END FOR
```

**Testing Approach**: Property-based testing fits because Game_State equality must hold across many seeds and event sequences, and label fallback must hold for any Junction.

**Test Plan**: The existing suites (`tests/game/agents/*`, the plan-ahead server on/off/slow tests, `tests/planner/labels-build.test.ts`, `tests/mcp-server/*`) already encode the preserved behaviour. Run them before the change to record a baseline, and after it unchanged.

**Test Cases**:
1. **Server on/off/slow equality**: Game_States equal after every Tick (3.4). With labels now passed, the existing plan-ahead property test must still pass.
2. **Fallback**: an unnamed Junction and a Maze with no names file give "the next junction" and no throw (3.1, 3.3).
3. **Label shape**: one name, "A & B", alphabetical order (3.2) through the existing `labels-build` tests.
4. **Intent limit and determinism**: length at most 40 and equal for equal arguments (3.5).
5. **Server tools**: existing `tests/mcp-server` tests pass without edits after the `parseNamedWays` refactor (3.6).
6. **Badge**: server unset gives "Agents: local" and no console error (3.7).

### Unit Tests

- `parseNamedWays` valid and malformed input
- `buildStageLabels` empty, real and repeated input
- `StageEntry.loadNamesText` presence and absence
- Coordinator receives labels from `startRound`

### Property-Based Tests

- Local plan equals server plan for generated snapshots on Gaslamp, for all four personalities
- Intent length is at most 40 for every generated plan
- Labels are deterministic: the same names text and Maze give equal maps
- Game_State after N Ticks is equal with the server on, off and slow, with labels wired

### Integration Tests

- Full `createApp` start on Gaslamp with a fake MCP client that returns the server-built plan: Plan_Source is `server` and the badge reads "Agents: MCP".
- Same round with the client absent: "Agents: local", no console errors.
- `tests/game/browser-graph.test.ts` stays green.
- `npm run build` plus `scripts/check-bundle.ts`: total gzip at or below 250 KB; the new figure is recorded in the task notes and the PR.
- `docker build -t woody-ref .` then `docker run --rm woody-ref npm test`.

## Open Questions

None for Forest. One measurement decides the loading mode: if the gzip total after the change is over 250 KB, switch to the lazy-chunk fallback described above and report it.
