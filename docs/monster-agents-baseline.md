# monster-agents: Frame_Budget baseline

Measured by `tests/game/render3d/scene-budget.test.ts` (test "baseline measurement (one monster)") on the Gaslamp preset, with the current one-monster scene (Woody and Wolfy), before any monster-agents change. Counts come from `countScene` in `game/render3d/scene-stats.ts`, without WebGL.

| Measure | Baseline | Frame_Budget | Headroom |
| --- | --- | --- | --- |
| Draw calls | 25 | 40 | 15 |
| Triangles | 88,294 | 120,000 | 31,706 |

The constants `BASELINE_DRAW_CALLS` and `BASELINE_TRIANGLES` in the test must equal these values. If the scene changes on purpose, update both the constants and this file.

The baseline is a one-monster fixture: the test builds the Gaslamp scene, hides monsters 1 to 3 and limits the disc mesh to 2 instances, which reproduces the original scene exactly. All three forms of Wolfy are counted in it (as built, before any form is chosen).

## Refresh for maze-dual-carriageway-and-wraps (task 6, generator 1.2.0)

Re-measured by `tests/game/render3d/scene-budget.test.ts` (run with `--disableConsoleIntercept` to see the logged numbers) on the regenerated Gaslamp maze (38 junctions, 59 corridors, 464 treats, 3 Portal_Links, 0 End_Caps). Nothing in `planner/` or `mcp-server/` changed.

| Measure | Old (monster-agents) | New (generator 1.2.0) |
| --- | --- | --- |
| One-monster baseline, draw calls | 25 | 24 |
| One-monster baseline, triangles | 88,294 | 58,108 |
| Four monsters as drawn, draw calls | 33 | 33 |
| Four monsters as drawn, triangles | 89,294 | 70,804 |
| Four monsters, all forms built, draw calls / triangles | 47 / 92,290 | 33 / 70,804 |

Notes:

- The old numbers are from the monster-agents spec. Since then the renderer changed many times (toon actors, bones, deck and mist, street detail, city buildings, one-form-per-monster rigs), so the difference is not caused by the maze fix alone. A measurement of the scene just before the maze fix was not taken, so the effect of the maze fix on its own is not separated out.
- The maze fix changes the scene through fewer junctions and corridors, 464 treats (was 471), 3 portal links (was 1) and the End_Cap barrier (none on Gaslamp, so no barrier is drawn).
- The test no longer has `BASELINE_DRAW_CALLS` and `BASELINE_TRIANGLES` constants. It logs the baseline and asserts the Frame_Budget (80 calls, 250,000 triangles), so there was nothing to update. The current numbers stay inside the budget: the other tests in the file pass (18 of 18).
- Per-tier all-pass totals (logged by "STAGE 12.1"): High 79 calls / 192,386 triangles, Medium 64 / 163,283, Low 36 / 94,618.
- Other monster-agents baselines: none depend on the maze. The spec records no chase-distance, catch-distance or planner-timing baseline. The 60 fps requirement is a manual `?fps=1` check.

## Interim four-monster numbers (task 10.1, all four use the Wolfy look)

Measured by the test "four-monster budget" in the same file.

| Measure | As drawn (one form per monster) | Worst case (all forms built and visible) | Frame_Budget |
| --- | --- | --- | --- |
| Draw calls | 31 | 43 | 40 |
| Triangles | 88,998 | 92,614 | 120,000 |

`updateScene` shows exactly one form per monster every frame, so the as-drawn row is what the renderer submits. The budget assertions (40 draw calls, 120,000 triangles) use the as-drawn scene, with 5 ground discs in one instanced mesh. The worst-case row is informational only. The earlier fit estimate below assumed 25 as the starting point; the real cost of a monster is 3 draw calls when drawn.

## Final four-monster numbers (task 10.6, real models wired)

Measured by `tests/game/render3d/scene-budget.test.ts` on Gaslamp, scene as drawn (one form per monster, 5 ground discs).

| Measure | Baseline (one monster) | As drawn, four real monsters | Worst case (all forms built and visible) | Frame_Budget |
| --- | --- | --- | --- | --- |
| Draw calls | 25 | 33 | 47 | 40 |
| Triangles | 88,294 | 89,294 | 92,290 | 120,000 |

Each monster uses at most 4 draw calls and 1,500 triangles in its visible form (Drac 4 active, Mummie 3, Franky 4). The vertex-colour contingency was not needed. Model heights: Wolfy 22, Drac 24, Mummie 20, Franky 24 m. Footprint is the body part's z size (Drac `body`, Mummie `discFoot`/`ball`/`lump`, Franky `torso`/`seat`). The worst-case row is informational only.

## Fit check for four monsters

The design allots each monster at most 4 draw calls and 1,500 triangles. Wolfy already uses 3 draw calls. Adding three monsters at 4 draw calls each gives at most 25 + 12 = 37 draw calls, and at most 88,294 + 3 x 1,500 = 92,794 triangles. Both fit within the budget, so no stop-and-report is needed at this point. Task 10.6 re-measures with the real models.

## IP review (task 10.5, Q2: Forest to confirm)

Drac, Mummie and Franky were reviewed against the IP rules and found original. Drac is a hooded wedge cape over a pale oval face with two small fangs, and has no high collar and no widow's-peak hairline. Franky has mismatched limb blocks, patchwork seams, a rounded head with an off-centre seam and an electric-blue chest spark, and has no neck bolts and no green skin. Mummie is a stack of bandage-wrapped discs, which is folklore and not a studio design. `tests/ip-monsters.test.ts` scans the new model, sprite, palette and test files for the forbidden names and for the banned part names, and checks the Franky and Drac part lists and the Franky colours. The reasoning is also recorded at the top of each model file.

## Full verification (task 11.2)

Run on Windows (Node 24.11.1) and in the Docker reference image. Each command was run separately.

| Command | Result |
| --- | --- |
| `npm test` | 216 files, 1251 tests passed (80 s). Includes the new `tests/monster-agents-checks.test.ts` (4 tests). |
| `npm run test:prop` | 84 files, 243 tests passed. |
| `npm run typecheck` | First run failed with 4 errors (see "Defects fixed"). After the fix: exit 0, no output. |
| `npm run build` | Passed, no warnings. 130 modules. |
| `npm run check:bundle` | Passed. Entry 51.4 KB gzip, `render3d` chunk 143.4 KB gzip, total 194.8 KB gzip (budget 250 KB). |
| `docker build --no-cache -t kiroween-ci .` | Exit 0. |
| `docker run --rm kiroween-ci npm ci` | Exit 0. 160 packages added, 0 vulnerabilities. |
| `docker run --rm kiroween-ci npm test` | 216 files, 1251 tests passed (53 s). |

### Build output sizes

| File | Size | Gzip |
| --- | --- | --- |
| `dist/index.html` | 1.78 kB | 0.73 kB |
| `dist/assets/index-D2fV9qZg.css` | 3.19 kB | 1.17 kB |
| `dist/assets/index-CuGOogkf.js` | 337.02 kB | 52.29 kB |
| `dist/assets/render3d-Diq89b4K.js` | 580.40 kB | 147.88 kB |

### Browser bundle contents

A text search of both built JavaScript files for `modelcontextprotocol`, `zod`, `ZodError`, `StdioServerTransport` and `McpServer` found no match. The Browser_Graph_Test (task 11.1) also passes inside `npm test`.

### Defects fixed

`npm run typecheck` reported TS2741 or TS2352 in four test files, because their fake `Renderer` objects lacked the `monsterAnchors` member added in task 9.3. Each fake now has `monsterAnchors: () => []`:

- `tests/game/app-idle.test.ts`
- `tests/game/app.test.ts`
- `tests/game/app-renderer-swap.test.ts` (the cast is now `as unknown as FakeRenderer`)
- `tests/game/ui/shell.dom.test.ts`

No game code changed. These edits were made after the local `npm test` run and before the Docker build. The Docker `npm test` (which includes them) passed with the same counts.

### Not done

Port 5173 was not touched. `docs/kiro-usage-log.md` was not edited. Requirement 19 (manual checks in Chrome and Kiro) is left to Claude, as the tasks file says.
