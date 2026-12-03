# Implementation Plan: dev-env

## Overview

Pin Node and npm, fix the lock file, add the Docker image and dev container, move configuration to environment variables, add an OS-neutral `verify` script, document "Run it", and record every check in `docs/dev-env-checks.md`. All code is TypeScript (run with `tsx`); config files are plain text or JSON. All test tasks are required (MVP option: no optional tasks). Work one group at a time and run `npm test` at the end of each group. Do not edit `docs/kiro-usage-log.md`. Use only the editor tools to create and change files.

Rule for every Check_Record entry: write the exact command, the environment, the date and the real outcome. A check that was not run stays "not run".

## Tasks

- [x] 1. Pin Node and npm, fix the lock file
  - [x] 1.1 Add the pins and create the Check_Record
    - Create `.nvmrc` containing `24.11.1`.
    - In `package.json` add `"engines": { "node": "24.11.1" }` and `"packageManager": "npm@11.6.2"`. Keep all dependency versions exact.
    - Create `docs/dev-env-checks.md` with: the pin record (Node 24.11.1, npm 11.6.2, the reason from requirements 1.3, and a note that it replaces the input note's "Active LTS" rule), and a table with columns check, command, environment, date, outcome. Rows, all starting as "not run": native `npm ci`, native `npm run verify`, `docker build` (includes container `npm ci`), `docker run` (tests), container `npm --version`, container `npm run verify`, Independent_Linux_Check (Claude).
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 8.1, 8.5_

  - [x] 1.2 Regenerate the cross-platform lock file
    - Follow the design's "Lock file" steps: delete `package-lock.json` and `node_modules`, run `npm install --package-lock-only`, then inspect the lock file for `@emnapi/core` and `@emnapi/runtime`. If either is missing, use the design's fallback (exact versions, project-local only, no global installs).
    - Confirm the lock file has entries for both packages and for Windows, macOS and Linux optional packages.
    - Run `npm ci`, then `npm test`. All previously passing tests must still pass.
    - Record native `npm ci` in `docs/dev-env-checks.md`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.6, 2.7, 8.1_

- [x] 2. Checkpoint - Run `npm test`
  - Run `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 3. Docker image and dev container
  - [x] 3.1 Create the Dockerfile, `.dockerignore` and dev container
    - Create `Dockerfile` as in the design (`FROM node:24.11.1-slim`, `node` user, manifests copied first, `npm ci`, `CMD ["npm", "test"]`).
    - Create `.dockerignore` with `node_modules`, `.git`, `_to_delete`, `.env*`, `!.env.example`.
    - Create `.devcontainer/devcontainer.json` as in the design (build from `../Dockerfile`, context `..`, forward port 5173, `remoteUser` `node`).
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.1, 4.2, 4.4_

  - [x] 3.2 Write the pin consistency test
    - Create `tests/dev-env/pin.test.ts`. Read `.nvmrc`, `package.json` `engines.node` and the Dockerfile `FROM node:<version>-slim` tag, and fail with a message naming all three values if they differ. Also assert `packageManager` is `npm@11.6.2`. Use `node:path` joins and `import.meta.url`, no backslashes.
    - Run `npm test`.
    - _Requirements: 1.2, 1.4, 1.5, 1.6_

- [x] 4. Checkpoint - Run `npm test`
  - Run `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 5. Environment variables
  - [x] 5.1 Add `env.ts`, `.env.example` and the fetch script change
    - Create `.env.example` with `OVERPASS_ENDPOINT=https://overpass-api.de/api/interpreter` and a one-line comment.
    - Create `maze/scripts/env.ts` with `DEFAULT_OVERPASS_ENDPOINT` and `resolveEndpoint(flag, env)` exactly as in the design.
    - Read `maze/scripts/fetch-preset.ts` and `maze/scripts/fetch-args.ts` first. Make `fetch-preset.ts` call `resolveEndpoint(parsedFlag, process.env)`, remove its own `DEFAULT_ENDPOINT`, and keep the `--endpoint` flag working.
    - Add `.env`, `.env.*` and `!.env.example` to `.gitignore`.
    - Run `npm test` and `npm run typecheck`.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.6, 5.7_

  - [x] 5.2 Write property test for endpoint resolution
    - Create `tests/dev-env/endpoint.prop.test.ts` with fast-check, at least 100 runs, tag `Feature: dev-env, Property 1: Endpoint resolution order`.
    - **Property 1: Endpoint resolution order**
    - **Validates: Requirements 5.3, 5.4**

  - [x] 5.3 Write the `.env.example` test
    - Create `tests/dev-env/env-example.test.ts`. Scan `**/*.ts` outside `node_modules` and `tests` for `process.env.NAME` and `process.env["NAME"]`; fail naming any variable missing from `.env.example`. Assert `.env.example` lists `OVERPASS_ENDPOINT` with a value equal to `DEFAULT_OVERPASS_ENDPOINT`, and that no value looks like a secret (no key, token, password or secret in the name).
    - Run `npm test`.
    - _Requirements: 5.1, 5.2, 5.5, 5.7_

- [x] 6. Checkpoint - Run `npm test`
  - Run `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 7. OS-neutral verify script
  - [x] 7.1 Add `scripts/verify.ts` and the npm script
    - Create `scripts/verify.ts` as in the design (`STEPS`, `runSteps`, `npmRunner` using `process.execPath` and `npm_execpath`, no shell).
    - Add `"verify": "tsx scripts/verify.ts"` to `package.json` scripts. Keep `test` and `test:prop` unchanged.
    - Make sure the direct-run guard works on Windows (use `pathToFileURL(process.argv[1]).href` if the design's comparison does not). Make sure `tsc --noEmit` covers the new file.
    - Run `npm run verify` natively; it must exit 0. Record it in `docs/dev-env-checks.md`.
    - _Requirements: 6.1, 6.3, 6.4, 6.6, 8.1_

  - [x] 7.2 Write property test for verify stop-on-failure
    - Create `tests/dev-env/verify.prop.test.ts` with fast-check, at least 100 runs, tag `Feature: dev-env, Property 2: Verify stops at the first failure`. Use a fake runner that records which steps ran.
    - **Property 2: Verify stops at the first failure**
    - **Validates: Requirements 6.1**

  - [x] 7.3 Write the static config test
    - Create `tests/dev-env/scripts.test.ts`. Assert: no `package.json` script contains `&&` or a backslash; every dependency version is exact (no `^`, `~`); `.gitignore` ignores `.env` and `.env.*` and keeps `.env.example`; `.dockerignore` has the required entries; the Dockerfile has no `npm install -g` or `npm i -g`; `test`, `test:prop` and `verify` scripts exist.
    - Run `npm test`.
    - _Requirements: 2.2, 2.7, 3.5, 3.6, 5.6, 6.2, 6.3, 6.6_

- [x] 8. Checkpoint - Run `npm test`
  - Run `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 9. README "Run it"
  - [x] 9.1 Add the "Run it" section
    - Read `README.md` first. Add a "Run it" section with two subsections. Native: install the Node version in `.nvmrc`, `npm ci`, `npm test`. Docker: `docker build -t woodys-haunted-run .` then `docker run --rm woodys-haunted-run`, ending with tests passing.
    - Use only commands that run unchanged on Windows, macOS and Linux. No global installs. Keep the existing "© OpenStreetMap contributors" attribution.
    - Run `npm test`.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 2.7_

- [x] 10. Docker verification
  - [x] 10.1 Build the image and run the tests in it
    - First run `docker --version` and `docker info`. If Docker is not installed or the daemon is not running, STOP this task. Do not skip it, do not mark it done and do not mark later tasks done. Write "not run: Docker not available" with the error text in `docs/dev-env-checks.md`, report the situation to Forest and wait for him to start Docker.
    - If Docker is available, run `docker build -t woodys-haunted-run .` and then `docker run --rm woodys-haunted-run`. Both must succeed, with all tests passing.
    - Record `docker build` (this covers container `npm ci`) and `docker run` in `docs/dev-env-checks.md` with the command, environment, date and real outcome. If either fails, record the failure, fix the cause in the Dockerfile or lock file, and run again.
    - _Requirements: 2.5, 3.7, 8.1, 8.3_

  - [x] 10.2 Check npm version and `verify` inside the container
    - Same Docker rule as 10.1: if Docker is not available, stop and report to Forest instead of skipping.
    - Run `docker run --rm woodys-haunted-run npm --version`; it must print `11.6.2`. If it differs, add a Dockerfile step that installs the pinned npm locally in the image (not a global tool install in project scripts), rebuild, and rerun.
    - Run `docker run --rm woodys-haunted-run npm run verify`; it must exit 0.
    - Record both checks in `docs/dev-env-checks.md`.
    - _Requirements: 4.3, 6.5, 8.1, 8.3_

- [x] 11. Final checkpoint - Run `npm test`
  - Run `npm ci`, `npm run verify` and `npm test` natively one last time and update the native rows in `docs/dev-env-checks.md`. Confirm `docs/kiro-usage-log.md` is unchanged (`git status`). Leave the Independent_Linux_Check row as "not run". Do not report the spec as complete until Claude fills that row. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 8.2, 8.5, 8.6_

## Notes

- All test tasks are required in this plan; there are no optional tasks.
- Tasks 10.1 and 10.2 need a running Docker. If it is missing, they stop and wait for Forest.
- Handoff to Claude (not a Kiro task): the Independent_Linux_Check. Claude runs `npm ci` and `npm test` on Linux from a clean copy of the repository and fills the Independent_Linux_Check row in `docs/dev-env-checks.md`, recorded as performed by Claude. The spec is complete only after that row passes (Requirements 8.4, 8.5).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2", "5.1"] },
    { "id": 4, "tasks": ["5.2", "5.3", "7.1"] },
    { "id": 5, "tasks": ["7.2", "7.3", "9.1"] },
    { "id": 6, "tasks": ["10.1"] },
    { "id": 7, "tasks": ["10.2"] }
  ]
}
```
