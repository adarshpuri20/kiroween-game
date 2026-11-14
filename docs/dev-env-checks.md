# Dev environment checks

## Pin record

- **Node:** 24.11.1 (recorded in `.nvmrc`, `package.json` `engines.node`, and the Docker base image tag `node:24.11.1-slim`).
- **npm:** 11.6.2 (recorded in `package.json` `packageManager`).
- **Reason:** Node 24 is Maintenance LTS until 2028-04-30, well past judging on 2027-01-29. Forest's machine already has this version, so native and container environments match exactly.
- **Replaces:** this pin replaces the input note's "Active LTS" rule.

## Check record

| Check | Command | Environment | Date | Outcome |
| --- | --- | --- | --- | --- |
| Native `npm ci` | `npm ci` (after moving `package-lock.json` and `node_modules` to `_to_delete/` and running `npm install --package-lock-only`) | Windows, Node 24.11.1, npm 11.6.2 | 2026-11-13 | passed: added 44 packages, audited 45, 0 vulnerabilities, exit 0. Lock file has `@emnapi/core` and `@emnapi/runtime` (both 2.0.0-beta.2) and Windows, macOS and Linux optional packages (esbuild, rolldown, typescript). `npm test` after it: 360 of 361 tests passed; `tests/maze/treats.prop.test.ts` "treatDistances matches the integer-mm oracle for whole-millimetre L and S" timed out at 5000 ms in two full runs, and passed (5 of 5) when run alone. |
| Native `npm run verify` | `npm run verify` | Windows, Node 24.11.1, npm 11.6.2 | 2026-11-13 | passed, exit 0: `tsc --noEmit` clean (tsconfig now includes `scripts`), then `vitest run`: 55 files, 368 tests passed. |
| Docker build (includes container `npm ci`) | `docker build -t woodys-maze-chase .` | Windows, Docker client 29.1.3 (Docker Desktop, context `desktop-linux`) | 2026-11-13 | not run: Docker not available. `docker info` error: `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine; check if the path is correct and if the daemon is running: open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.` Forest needs to start Docker Desktop. |
| Docker run (tests) | `docker run --rm woodys-maze-chase` | Windows, Docker client 29.1.3 (Docker Desktop, context `desktop-linux`) | 2026-11-13 | not run: Docker not available. Same `docker info` error as the build row (daemon not running). |
| Container `npm --version` | `docker run --rm woodys-maze-chase npm --version` | Forest's Docker | - | not run |
| Container `npm run verify` | `docker run --rm woodys-maze-chase npm run verify` | Forest's Docker | - | not run |
| Independent_Linux_Check (Claude): `npm ci` and `npm test` from a clean copy | `npm ci`, `npm test`, `npx tsc --noEmit` | Linux VM, Node 22.23.4 / npm 10.9.9, clean copy without `node_modules` or `.git` | 2026-11-13 22:53 PT | passed: `npm ci` exit 0 (added 46 packages), `vitest run` 57 files / 377 tests passed, `tsc --noEmit` exit 0. Before the lock-file fix the same `npm ci` failed (missing `@emnapi/core`, `@emnapi/runtime`). Note: this VM has Node 22, not the 24.11.1 pin; the Docker rows cover the pinned version. |

## Cross-spec changes

- **File and test:** `tests/maze/treats.prop.test.ts`, "treatDistances matches the integer-mm oracle for whole-millimetre L and S".
- **Change:** per-test timeout raised from the 5 s default to 20 s (third argument `20_000`). No other test, source file or global config changed.
- **Reason:** the test passes alone in about 4.5 s and times out only under the full Windows run (52 files in parallel). There is no fast-check counterexample.
- **Approval:** Forest, 2026-11-13.

- **File and test:** `tests/maze/source-scan.test.ts`, "mentions overpass only in scripts/fetch-preset.ts and preset.ts".
- **Change:** `"maze/scripts/env.ts"` added to the `allowed` set (line 77). Nothing else in the file changed.
- **Reason:** `env.ts` is the fetch script's own config, so the rule that only the fetch script touches Overpass still holds.
- **Approval:** Forest, 2026-11-13.

- **File:** `tests/maze/scripts/fetch-preset.test.ts`.
- **Change:** one-line import change. `fetch-preset.ts` no longer exports `DEFAULT_ENDPOINT`; the test now imports `DEFAULT_OVERPASS_ENDPOINT` (aliased) from `maze/scripts/env`.
- **Reason:** `DEFAULT_ENDPOINT` was removed from `fetch-preset.ts` when the default moved to `env.ts`.
- **Approval:** Forest, 2026-11-13.
