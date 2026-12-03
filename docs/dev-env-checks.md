# Dev environment checks

> **Note:** The Docker image was tagged `woodys-maze-chase` when the checks below ran; the current name is `woodys-haunted-run`.

## Pin record

- **Node:** 24.11.1 (recorded in `.nvmrc`, `package.json` `engines.node`, and the Docker base image tag `node:24.11.1-slim`).
- **npm:** 11.6.2 (recorded in `package.json` `packageManager`).
- **Reason:** Node 24 is Maintenance LTS until 2028-04-30, well past judging on 2027-01-29. Forest's machine already has this version, so native and container environments match exactly.
- **Replaces:** this pin replaces the input note's "Active LTS" rule.

## Check record

| Check | Command | Environment | Date | Outcome |
| --- | --- | --- | --- | --- |
| Native `npm ci` (final checkpoint, task 11) | `npm ci` | Windows, Node v24.11.1, npm 11.6.2 | 2026-11-14 00:06 | passed, exit 0: added 48 packages, audited 49, 0 vulnerabilities. |
| Native `npm run verify` (final checkpoint, task 11) | `npm run verify` | Windows, Node v24.11.1, npm 11.6.2 | 2026-11-14 00:06 | passed, exit 0: `tsc --noEmit` clean, then 121 files / 728 tests passed. |
| Native `npm test` (final checkpoint, task 11) | `npm test -- --reporter=dot --silent` | Windows, Node v24.11.1, npm 11.6.2 | 2026-11-14 00:06 | FAILED, exit 1: 120 files passed / 1 failed, 727 tests passed / 1 failed. The failure is the game-loop Property 12 test, filed as a bug below (see "Known bugs filed (other specs)"). Not a dev-env defect. |
| Independent_Linux_Check (final checkpoint), performed by Claude (not Kiro) | `npm ci`, `npm test`, `npx tsc --noEmit`, `vite build` | Linux, clean copy | 2026-11-14 | passed: clean `npm ci` exit 0; `npm test` 121 files / 728 tests passed; `tsc --noEmit` clean; `vite build` OK. |
| Native `npm ci` (earlier follow-up run, 2026-11-13 23:5x; superseded by the final checkpoint row) | `npm ci` after adding `@emnapi/core` and `@emnapi/runtime` 2.0.0-beta.2 to devDependencies, moving `package-lock.json` and `node_modules` to `_to_delete/2026-11-13-2330/`, and running `npm install --package-lock-only` | Windows, Node 24.11.1, npm 11.6.2 | 2026-11-13 | passed, exit 0: added 48 packages, audited 49, 0 vulnerabilities. Lock file has both `@emnapi` entries at 2.0.0-beta.2 and Windows, macOS and Linux optional packages (esbuild, rolldown, `@typescript/typescript-*`). After it: `npm test` 121 files / 728 tests passed (exit 0), `npm run test:prop` 53 files / 127 tests passed (exit 0), `npm run verify` 121 files / 728 tests passed (exit 0). |
| Native `npm ci` (first run) | `npm ci` (after moving `package-lock.json` and `node_modules` to `_to_delete/` and running `npm install --package-lock-only`) | Windows, Node 24.11.1, npm 11.6.2 | 2026-11-13 | passed: added 44 packages, audited 45, 0 vulnerabilities, exit 0. Lock file has `@emnapi/core` and `@emnapi/runtime` (both 2.0.0-beta.2) and Windows, macOS and Linux optional packages (esbuild, rolldown, typescript). `npm test` after it: 360 of 361 tests passed; `tests/maze/treats.prop.test.ts` "treatDistances matches the integer-mm oracle for whole-millimetre L and S" timed out at 5000 ms in two full runs, and passed (5 of 5) when run alone. |
| Native `npm run verify` | `npm run verify` | Windows, Node 24.11.1, npm 11.6.2 | 2026-11-13 | passed, exit 0: `tsc --noEmit` clean (tsconfig now includes `scripts`), then `vitest run`: 55 files, 368 tests passed. |
| Docker build (includes container `npm ci`) | `docker build -t woodys-maze-chase .` | Windows host, Docker 29.1.3 (Docker Desktop, context `desktop-linux`, server on WSL2 Linux x86_64), image base `node:24.11.1-slim` | 2026-11-13 | passed, exit 0: `RUN npm ci` step (5/6) completed and the image was tagged `woodys-maze-chase:latest`. (An earlier attempt the same day was not run because the daemon was down; `docker info` now reports the server running.) |
| Container Node version | `docker run --rm woodys-maze-chase node --version` | Windows host, Docker 29.1.3 (Docker Desktop, WSL2) | 2026-11-13 | passed, exit 0: `v24.11.1`, matches the pin. |
| Docker run (tests) | `docker run --rm woodys-maze-chase` (default CMD `npm test`) | Windows host, Docker 29.1.3 (Docker Desktop, WSL2), Node 24.11.1 in container, vitest v5.1.0 | 2026-11-13 | passed, exit 0: 121 test files passed (121), 728 tests passed (728), duration 16.23 s. Same counts as native. |
| Container `npm --version` | `docker run --rm woodys-maze-chase npm --version` | Windows host, Docker 29.1.3 (Docker Desktop, WSL2) | 2026-11-13 | passed, exit 0: printed `11.6.2`, matches the pin. No Dockerfile change needed. |
| Container `npm run verify` | `docker run --rm woodys-maze-chase npm run verify` | Windows host, Docker 29.1.3 (Docker Desktop, WSL2), Node 24.11.1 in container, vitest v5.1.0 | 2026-11-13 | passed, exit 0: `tsc --noEmit` clean, then `vitest run`: 121 test files passed (121), 728 tests passed (728), duration 16.98 s. Same counts as native and as the container `npm test` run. |
| Independent_Linux_Check (Claude), earlier run, superseded by the final checkpoint row: `npm ci` and `npm test` from a clean copy | `npm ci`, `npm test`, `npx tsc --noEmit` | Linux VM, Node 22.23.4 / npm 10.9.9, clean copy without `node_modules` or `.git` | 2026-11-13 22:53 PT | passed: `npm ci` exit 0 (added 46 packages), `vitest run` 57 files / 377 tests passed, `tsc --noEmit` exit 0. Before the lock-file fix the same `npm ci` failed (missing `@emnapi/core`, `@emnapi/runtime`). Note: this VM has Node 22, not the 24.11.1 pin; the Docker rows cover the pinned version. |

## Known bugs filed (other specs)

### game-loop: Property 12 frightened catch fails on a real counterexample

- **File:** `tests/game/sim/catch-frightened.prop.test.ts` (assert at line 32; reported via `tests/support/prop-config.ts:25`).
- **Test:** "Property 12: Frightened catch scores 200 once > a frightened catch adds 200 once, sends Wolfy to the Den for 180 Ticks, costs no life, then releases in the right mode".
- **Error:** expected '2-25' to be '8-25' (Object.is equality).
- **fast-check seed:** 1776253171.
- **Path:** `49:43:1:1:1`, confirmed by replaying seed 1776253171 in the Bug Fix session (`49:63` in the filing message was a misreading).
- **Counterexample:** synthetic maze with corridor `15-22`, gap 0.5, refillAt 0, refill 1.
- **Status:** Resolved, 2026-11-14. Root cause was the test oracle, not game code: when Woody takes a Power_Up in the release Tick, `step.ts` starts a fresh Frightened_Timer before Wolfy replans, so Wolfy is correctly released frightened (Requirement 8.3, 12.5); the test expected a normal-mode route. The oracle now also treats a Power_Up taken in the release Tick as frightened; every assertion is kept.
- **Regression test:** `tests/game/sim/catch-frightened.regression.test.ts` pins seed 1776253171 and path `49:43:1:1:1`; the shared check lives in `tests/support/frightened-catch-property.ts`. Claude verified that the pinned seed fails with the old oracle and passes with the corrected one.
- **Decision:** Forest, 2026-11-14: file as a game-loop bug and finish dev-env task 11 with the failure recorded.
- **Decision:** Forest (via Claude), 2026-11-14: keep the game behaviour (it matches the spec) and the corrected oracle; no spec change.

## Cross-spec changes

- **File and test:** `tests/maze/treats.prop.test.ts`, "treatDistances matches the integer-mm oracle for whole-millimetre L and S".
- **Change:** per-test timeout raised from the 5 s default to 20 s (third argument `20_000`). No other test, source file or global config changed.
- **Superseded:** the per-test `20_000` override was removed on 2026-11-13 and replaced by the 30 s `*.prop.test.ts` timeout below.
- **Reason:** the test passes alone in about 4.5 s and times out only under the full Windows run (52 files in parallel). There is no fast-check counterexample.
- **Approval:** Forest, 2026-11-13.

- **Files:** `vitest.config.ts`, `tests/maze/treats.prop.test.ts`.
- **Change:** `vitest.config.ts` now uses two Vitest projects: `unit` (all `*.test.ts` except `*.prop.test.ts`, `testTimeout` 60 000 ms as before) and `prop` (all `*.prop.test.ts`, `testTimeout` 30 000 ms). The per-test `20_000` override in `treats.prop.test.ts` was removed; nothing else in that file changed.
- **Reason:** `tests/maze/treats.prop.test.ts` (Windows full run) and `tests/maze/parse-maze.prop.test.ts` Property 23 (Docker full run) exceed 5 s only under full parallel load. Both pass alone, with no counterexample.
- **Approval:** Forest, 2026-11-13.

- **File:** `package.json` (and `package-lock.json`).
- **Change:** `@emnapi/core` and `@emnapi/runtime` added to `devDependencies`, both exact `2.0.0-beta.2`. The lock file was refreshed as in task 1.2. New test `tests/dev-env/lockfile.test.ts` fails if the lock file lacks either entry.
- **Reason:** Finding 1 in `docs/spec-inputs/dev-env-followup_input_2026.11.13.2330.md`. A Windows `npm install` in game-loop pruned the `@emnapi` entries again, which breaks Linux `npm ci`. As direct devDependencies, npm no longer prunes them.
- **Approval:** Forest, 2026-11-13.

- **File and test:** `tests/maze/source-scan.test.ts`, "mentions overpass only in scripts/fetch-preset.ts and preset.ts".
- **Change:** `"maze/scripts/env.ts"` added to the `allowed` set (line 77). Nothing else in the file changed.
- **Reason:** `env.ts` is the fetch script's own config, so the rule that only the fetch script touches Overpass still holds.
- **Approval:** Forest, 2026-11-13.

- **File:** `tests/maze/scripts/fetch-preset.test.ts`.
- **Change:** one-line import change. `fetch-preset.ts` no longer exports `DEFAULT_ENDPOINT`; the test now imports `DEFAULT_OVERPASS_ENDPOINT` (aliased) from `maze/scripts/env`.
- **Reason:** `DEFAULT_ENDPOINT` was removed from `fetch-preset.ts` when the default moved to `env.ts`.
- **Approval:** Forest, 2026-11-13.
