# Implementation Plan

- [x] 1. Write bug condition exploration test (graph test first)
  - **Property 1: Bug Condition** - Browser graph has no Node built-in imports
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **GOAL**: Surface the counterexample chain from `game/main.ts` to `node:fs`
  - Create `tests/game/browser-graph.test.ts` (put the walker in `tests/game/support/import-graph.ts` if the file nears 300 lines)
  - Implement pure helper `findNodeImports(entry, root)`:
    - Extract specifiers from `import ... from`, `export ... from`, side-effect `import "x"` and `import("x")`
    - Resolve relative specifiers to `.ts`, `.tsx`, `.js`, `/index.ts`; skip CSS and assets; ignore bare non-built-in packages; report unresolved relative paths as errors
    - Node-only means the specifier starts with `node:` or its first segment is in `builtinModules` from `node:module`
    - Walk breadth-first from `game/main.ts` with a parent map and return sorted chains
  - Test 1: real graph yields no chains; the failure message is the chain list
  - Test 2 (self-check): fixture tree in `os.tmpdir()` built with `path.join`, with `node:fs`, bare `fs` and dynamic `import("node:path")`; assert the chains are reported and named
  - Test 3: graph contains `maze/index.ts` and does not contain `maze/node.ts`, `maze/preset-io.ts` or `maze/build-from-file.ts`
  - Add a barrel check: `maze/index.ts` exports neither `buildMazeFromFile` nor `readPresetText`
  - Run `npm test` on UNFIXED code
  - **EXPECTED OUTCOME**: Tests 1 and 3 and the barrel check FAIL, with chain `game/main.ts -> game/stages.ts -> maze/index.ts -> maze/build-from-file.ts -> maze/preset-io.ts -> node:fs`
  - Document counterexamples; if other chains appear, record them for the design
  - _Requirements: 1.1, 1.4, 2.2, 2.5_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Maze behaviour and Node tooling unchanged
  - **IMPORTANT**: Follow observation-first methodology
  - Observe on UNFIXED code: the existing determinism, serialize and maze-property suites, the `buildMazeFromFile` and `readPresetText` tests, the stats test and `source-scan.test.ts` all pass
  - Run `npm test` and `npm run test:prop` and record the passing baseline (729 existing tests, excluding the new graph test failures from task 1)
  - No new preservation tests are needed: the existing fast-check suites cover seeds and presets, and the file-reader unit tests cover `Result` values
  - **EXPECTED OUTCOME**: Existing tests PASS on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 3. Fix: move Node-only exports out of the browser-safe barrel

  - [x] 3.1 Add `maze/node.ts`
    - Header comment: Node-only entry, never import from browser code
    - `export { buildMazeFromFile } from "./build-from-file";`
    - `export { readPresetText } from "./preset-io";`
    - Leave `maze/preset-io.ts` and `maze/build-from-file.ts` unedited
    - _Bug_Condition: isBugCondition(X) where a module reachable from game/main.ts imports a node: or Node built-in specifier_
    - _Expected_Behavior: Node-only functions are available from maze/node.ts_
    - _Preservation: function bodies and Result values unchanged_
    - _Requirements: 2.3, 3.2_

  - [x] 3.2 Remove `buildMazeFromFile` from `maze/index.ts`
    - Delete `export { buildMazeFromFile } from "./build-from-file";`
    - Leave every other export untouched
    - _Bug_Condition: isBugCondition(X) from design_
    - _Expected_Behavior: barrel exports neither buildMazeFromFile nor readPresetText, and reaches no node: import_
    - _Preservation: generateMaze, generateMazeDetailed, serializeMaze, parseMaze, parsePreset, neighbourhoodId, DEFAULT_OPTIONS, GENERATOR_VERSION, ATTRIBUTION and public types still exported_
    - _Requirements: 2.1, 2.2, 3.1_

  - [x] 3.3 Update `maze/scripts/stats.ts`
    - Change the import to `import { buildMazeFromFile } from "../node";`
    - _Preservation: stats output unchanged_
    - _Requirements: 2.3, 3.4_

  - [x] 3.4 Update existing tests and the source scan
    - `tests/maze/build-from-file.test.ts`: import `buildMazeFromFile` from `../../maze/node`
    - `tests/maze/preset-io.test.ts`: import `readPresetText` from `../../maze/node`
    - `tests/maze/presets/gaslamp.test.ts`: import `readPresetText` from `../../../maze/node`
    - `tests/maze/support/gaslamp.ts`: import `readPresetText` from `../../../maze/node`
    - `tests/maze/source-scan.test.ts`: add `"node.ts"` to EDGE_MODULES; keep the `preset-io.ts` presence assertion
    - Search `tests/` (grep for `buildMazeFromFile`, `readPresetText` and `maze/index` / `../../maze"` imports) for any assertion on the barrel's export list; drop `buildMazeFromFile` from it and add a check that neither moved name is exported
    - _Requirements: 2.3, 3.5, 3.6_

  - [x] 3.5 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Browser graph has no Node built-in imports
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - Run `npm test`
    - **EXPECTED OUTCOME**: Graph tests and barrel check PASS
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 3.6 Verify preservation tests still pass
    - **Property 2: Preservation** - Maze behaviour and Node tooling unchanged
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - Run `npm run test:prop`
    - **EXPECTED OUTCOME**: Tests PASS (no regressions)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 4. Checkpoint - Final verification
  - Run each command separately (PowerShell rejects `&&`); do NOT start the dev server
  - [x] 4.1 Run `npm test`; all tests (729 existing plus new) pass
    - _Requirements: 3.5_
  - [x] 4.2 Run `npm run typecheck`; no errors
    - _Requirements: 3.6_
  - [x] 4.3 Run `npm run build`; output contains no "externalized" text
    - _Requirements: 1.3, 2.4_
  - Confirm no new dependencies and no file over ~300 lines; no Docker `npm ci` run needed
  - Opening the game in a browser is left to Forest
  - Ask the user if questions arise.

## Notes

- Task 1 must fail on unfixed code and task 2 must pass on unfixed code. Do not start task 3 until both results are recorded.
- No dependency changes, so no Docker `npm ci` run is required.
- Do not start the dev server. Forest opens the game in a browser.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2", "3.3", "3.4"] },
    { "id": 4, "tasks": ["3.5", "3.6"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["4.2"] },
    { "id": 7, "tasks": ["4.3"] }
  ]
}
```
