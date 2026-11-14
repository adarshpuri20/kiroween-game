# Bugfix Requirements Document

## Introduction

Under `npm run dev` the game does not start. The browser console shows `Module "node:fs" has been externalized for browser compatibility. Cannot access "node:fs.readFileSync" in client code (at maze/preset-io.ts:1)`. The start screen HTML renders, but the neighbourhood picker stays empty and nothing runs.

Root cause: `game/stages.ts` imports from the maze barrel `maze/index.ts`, which re-exports `buildMazeFromFile`. That module imports `maze/preset-io.ts`, which imports `node:fs`, so the browser bundle pulls in a Node-only module. The production build only warns about this, and all tests run in Node, so nothing caught it.

Bug condition and properties:

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type ModuleGraphFromEntry (modules reachable from game/main.ts)
  OUTPUT: boolean

  RETURN EXISTS module M IN X.reachableModules
         WHERE M imports a specifier starting with "node:"
END FUNCTION

// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result <- loadInBrowser'(X)
  ASSERT no_externalized_module_error(result) AND no_node_import_in(result.reachableModules)
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR
```

Counterexample: `game/main.ts` -> `game/stages.ts` -> `maze/index.ts` -> `maze/build-from-file.ts` -> `maze/preset-io.ts` -> `node:fs`.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the game is loaded in the browser under `npm run dev` THEN the system throws the "node:fs has been externalized" error from `maze/preset-io.ts` and the game never starts
1.2 WHEN the game fails to load THEN the system shows the start screen HTML with an empty neighbourhood picker and runs nothing
1.3 WHEN `npm run build` bundles the game THEN the system emits an externalized-module warning for `node:fs` instead of failing or staying clean
1.4 WHEN a module reachable from `game/main.ts` imports a `node:` module THEN the system's test suite reports no failure, because no test checks the browser module graph

### Expected Behavior (Correct)

2.1 WHEN the game is loaded in the browser under `npm run dev` THEN the system SHALL load without a Node-module error, populate the neighbourhood picker and start the game
2.2 WHEN the game is loaded in the browser THEN the system SHALL expose `maze/index.ts` as a browser-safe barrel that does not export `buildMazeFromFile` or `readPresetText` and does not reach any `node:` import
2.3 WHEN Node scripts or tests need `buildMazeFromFile` or `readPresetText` THEN the system SHALL provide them from a separate Node-only entry `maze/node.ts`, and the scripts and tests that use them SHALL import from there or from their own modules
2.4 WHEN `npm run build` bundles the game THEN the system SHALL finish with no externalized-module warning
2.5 WHEN any module reachable from `game/main.ts` (following static and dynamic imports) imports a specifier starting with `node:` or a bare Node built-in name THEN the test suite SHALL fail and name the offending module and import chain

### Unchanged Behavior (Regression Prevention)

3.1 WHEN `generateMaze`, `generateMazeDetailed`, `serializeMaze`, `parseMaze`, `parsePreset`, `neighbourhoodId`, `DEFAULT_OPTIONS`, `GENERATOR_VERSION`, `ATTRIBUTION` and the public types are imported from `maze/index.ts` THEN the system SHALL CONTINUE TO export them with the same behavior
3.2 WHEN `buildMazeFromFile` or `readPresetText` is called from Node THEN the system SHALL CONTINUE TO read the preset, return the same `Result` values and report the same `Preset_Error` for missing and unreadable files
3.3 WHEN the same preset and seed are given THEN the system SHALL CONTINUE TO generate the same Maze, byte for byte after `serializeMaze`
3.4 WHEN the maze stats script (`maze/scripts/stats.ts`) runs THEN the system SHALL CONTINUE TO print the same results
3.5 WHEN the existing 729 tests run THEN the system SHALL CONTINUE TO pass, apart from import path updates and the source-scan edge-module list needed for the move
3.6 WHEN source files are checked THEN the system SHALL CONTINUE TO keep each file under the line limit, use no OS-specific paths and add no new dependencies
