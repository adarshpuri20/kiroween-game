# Browser-Safe Maze Barrel Bugfix Design

## Overview

`game/stages.ts` imports from the maze barrel `maze/index.ts`. The barrel re-exports `buildMazeFromFile`, which imports `maze/preset-io.ts`, which imports `node:fs`. Vite externalizes `node:fs` for the browser, so `npm run dev` throws at load and the game never starts. `npm run build` only warns, and every test runs in Node, so nothing caught it.

The fix removes the two Node-only exports (`buildMazeFromFile`, `readPresetText`) from the barrel and exposes them from a new Node-only entry, `maze/node.ts`. Node scripts and tests import from there. A new test walks the static and dynamic import graph from `game/main.ts` and fails, naming the chain, when any reachable module imports a `node:` or bare Node built-in specifier. No new dependencies, no behaviour change in maze generation.

## Glossary

- **Bug_Condition (C)**: Some module reachable from `game/main.ts` imports a `node:` specifier (or a bare Node built-in name).
- **Property (P)**: The browser module graph contains no Node built-in import, and the game loads, fills the picker and starts.
- **Preservation**: Maze generation output, `Result` values from the file readers, the stats script output, the existing tests and the file-size and path conventions stay the same.
- **Barrel**: `maze/index.ts`, the public browser-safe API of maze-core.
- **Node entry**: `maze/node.ts`, the new entry that re-exports `buildMazeFromFile` and `readPresetText`. Only Node code may import it.
- **Browser graph**: All modules reachable from `game/main.ts` through static `import`/`export ... from` and dynamic `import()`.
- **EDGE_MODULES**: The set in `tests/maze/source-scan.test.ts` of `/maze/*.ts` files allowed to touch the file system.

## Bug Details

### Bug Condition

The bug manifests when the browser graph includes a module that imports `node:fs`. Today the chain is created by the barrel re-export of `buildMazeFromFile`.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type ModuleGraphFromEntry (modules reachable from game/main.ts)
  OUTPUT: boolean

  RETURN EXISTS module M IN X.reachableModules
         WHERE M imports a specifier S
           AND (S starts with "node:" OR S IN NODE_BUILTIN_NAMES)
END FUNCTION
```

### Examples

- `game/main.ts` -> `game/stages.ts` -> `maze/index.ts` -> `maze/build-from-file.ts` -> `maze/preset-io.ts` -> `node:fs`. Expected: no such chain. Actual: the browser logs `Module "node:fs" has been externalized` and the picker stays empty.
- `npm run build`. Expected: no externalized-module warning. Actual: warning for `node:fs`.
- A future change adds `import { join } from "node:path"` to a module used by the game. Expected: the graph test fails and prints the chain. Actual: all tests pass.
- Edge case: `maze/scripts/stats.ts` imports `node:path` and `node:url` but is not reachable from `game/main.ts`. Expected: no failure.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- `generateMaze`, `generateMazeDetailed`, `serializeMaze`, `parseMaze`, `parsePreset`, `neighbourhoodId`, `DEFAULT_OPTIONS`, `GENERATOR_VERSION`, `ATTRIBUTION` and the public types stay exported from `maze/index.ts` with the same behaviour.
- `buildMazeFromFile` and `readPresetText` keep their implementations, `Result` values and `Preset_Error` mapping for missing and unreadable files.
- The same preset and seed give the same Maze, byte for byte after `serializeMaze`.
- `maze/scripts/stats.ts` prints the same results.
- The existing 729 tests pass, apart from import-path updates and the EDGE_MODULES list.
- Line limits, no OS-specific paths, no new dependencies.

**Scope:**
Everything except the module location and export surface of the two Node-only functions is unaffected. The function bodies in `maze/preset-io.ts` and `maze/build-from-file.ts` are not edited.

## Hypothesized Root Cause

1. **Barrel mixes browser and Node exports**: `maze/index.ts` re-exports `buildMazeFromFile` next to pure functions. This is the confirmed cause, shown by the error location `maze/preset-io.ts:1` and the import chain.
2. **No guard on the browser graph**: Tests run in Node, where `node:fs` resolves, and Vite's build only warns. No test inspects what the browser bundle imports.
3. **Other leaks (to rule out)**: `game/` or `planner/` modules may import another Node-only module. The new graph test will surface any such chain.

## Correctness Properties

Property 1: Bug Condition - Browser graph has no Node built-in imports

_For any_ module graph rooted at `game/main.ts` where the bug condition holds (isBugCondition returns true), the fixed code SHALL have a graph with no module importing a `node:` or Node built-in specifier, `maze/index.ts` SHALL NOT export `buildMazeFromFile` or `readPresetText`, `npm run build` SHALL emit no externalized-module warning, and the graph test SHALL fail with the offending module and import chain whenever such an import is present.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

Property 2: Preservation - Maze behaviour and Node tooling unchanged

_For any_ input where the bug condition does NOT hold, the fixed code SHALL produce the same result as the original code, preserving barrel exports other than the two moved functions, `Result` values of `buildMazeFromFile` and `readPresetText`, byte-identical serialized mazes for the same preset and seed, stats script output, and the passing state of the existing tests.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

## Fix Implementation

### Changes Required

**File**: `maze/index.ts`
- Remove `export { buildMazeFromFile } from "./build-from-file";`. Leave all other exports.

**File**: `maze/node.ts` (new)
- Header comment: Node-only entry, never import from browser code.
- `export { buildMazeFromFile } from "./build-from-file";`
- `export { readPresetText } from "./preset-io";`
- `maze/preset-io.ts` and `maze/build-from-file.ts` stay where they are, so their internals and relative imports do not change.

**File**: `maze/scripts/stats.ts`
- Change the import to `import { buildMazeFromFile } from "../node";`.

**Tests (import updates only)**
- `tests/maze/build-from-file.test.ts`: import `buildMazeFromFile` from `../../maze/node`.
- `tests/maze/preset-io.test.ts`: import `readPresetText` from `../../maze/node`.
- `tests/maze/presets/gaslamp.test.ts`: import `readPresetText` from `../../../maze/node`.
- `tests/maze/support/gaslamp.ts`: import `readPresetText` from `../../../maze/node`.
- `tests/maze/source-scan.test.ts`: add `"node.ts"` to EDGE_MODULES (it re-exports file-system modules, so it is an edge). The `preset-io.ts` presence assertion stays valid.
- Any test that asserts the barrel's export list must drop `buildMazeFromFile` and gain a check that the barrel exports neither moved name. Search `tests/` for `maze/index` imports of `buildMazeFromFile` while implementing.

**File**: `tests/game/browser-graph.test.ts` (new; place beside the other game tests)
- Pure helper `findNodeImports(entry, root)` that:
  1. Reads a file and extracts specifiers from `import ... from "x"`, `export ... from "x"`, side-effect `import "x"` and `import("x")` using a regex over the source.
  2. Resolves relative specifiers (`./`, `../`) to `.ts`, `.tsx`, `.js`, `/index.ts`; skips CSS and other assets; ignores bare package names that are not Node built-ins.
  3. Treats a specifier as Node-only when it starts with `node:` or its first path segment is in `builtinModules` from `node:module`.
  4. Walks breadth-first from `game/main.ts` with a parent map, so each hit reports the chain, for example `game/main.ts -> game/stages.ts -> maze/index.ts -> ... -> node:fs`.
  5. Returns a sorted list of chains; resolution failures for relative paths are reported as errors, not skipped.
- Test 1: the real graph yields no chains. The failure message is the chain list.
- Test 2 (self-check): run the helper on a temporary fixture tree in `os.tmpdir()` (using `path.join`) where a module imports `node:fs`, and on one using a bare `fs` and a dynamic `import("node:path")`. Assert the chains are reported and named.
- Test 3: the graph contains `maze/index.ts` and does not contain `maze/node.ts`, `maze/preset-io.ts` or `maze/build-from-file.ts`.
- Keep the file under about 300 lines; put the walker in `tests/game/support/import-graph.ts` if it grows.

**Verification commands (run separately, PowerShell)**: `npm test`, `npm run typecheck`, `npm run build`. Check the build output for no "externalized" text. Do not start the dev server. Because no dependency changes, no Docker `npm ci` run is required.

## Testing Strategy

### Validation Approach

First write the graph test and run it on the unfixed code to see it fail with the expected chain. Then apply the fix and check the property and preservation results.

### Exploratory Bug Condition Checking

**Goal**: Show the bug on unfixed code and confirm the root cause.

**Test Plan**: Add `tests/game/browser-graph.test.ts` first and run `npm test` before touching `maze/index.ts`.

**Test Cases**:
1. **Real graph walk**: fails on unfixed code with the chain `game/main.ts -> game/stages.ts -> maze/index.ts -> maze/build-from-file.ts -> maze/preset-io.ts -> node:fs`.
2. **Build warning**: `npm run build` on unfixed code prints the externalized warning.
3. **Barrel exports**: a check that `maze/index.ts` does not export `buildMazeFromFile` fails on unfixed code.

**Expected Counterexamples**:
- The single chain above. If other chains appear, the root cause has more than one source and the design needs a further move.

### Fix Checking

**Goal**: For all browser graphs where the bug condition holds, the fixed code has no Node import.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := browserGraph_fixed(input)
  ASSERT noNodeImports(result) AND barrelLacksMovedExports(result)
END FOR
```

### Preservation Checking

**Goal**: Behaviour outside the module move is identical.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT original(input) = fixed(input)
END FOR
```

**Testing Approach**: The existing property tests for determinism and maze properties already cover generation over many seeds and presets, so they serve as the preservation property tests. The unit tests for the file readers cover the `Result` values.

**Test Cases**:
1. **Determinism**: existing seed and serialize property tests pass unchanged.
2. **File readers**: existing `buildMazeFromFile` and `readPresetText` tests pass with only the import path changed.
3. **Stats script**: the existing stats test passes with identical output.
4. **Conventions scan**: `source-scan.test.ts` passes with `node.ts` in EDGE_MODULES.

### Unit Tests

- Import-graph helper: extraction of static, re-export, side-effect and dynamic specifiers; Node built-in detection (`node:fs`, `fs`, `path/posix`, not `fsevents-like` package names); chain reporting.
- Barrel export check: the moved names are absent from `maze/index.ts` and present in `maze/node.ts`.

### Property-Based Tests

- Existing fast-check suites for determinism and maze properties run unchanged (`npm run test:prop`).
- Optional: generate small random fixture graphs (acyclic and cyclic) with one injected Node import and assert the walker terminates and reports a chain ending at that import.

### Integration Tests

- Full `npm test` (all 729 plus the new tests), `npm run typecheck`, and `npm run build` with no externalized warning.
- The real-graph test on `game/main.ts` acts as the integration check that the browser bundle is Node-free. Opening the game in a browser is left to the user, since the dev server is not started here.
