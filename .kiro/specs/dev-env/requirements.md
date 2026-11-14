# Requirements Document

## Introduction

The project must build, test and run the same on Windows, macOS and Linux (Forest's platform-independence rule in `.kiro/steering/tech.md`). Today `npm ci` fails on a clean Linux machine because the Windows-made `package-lock.json` lacks the optional packages `@emnapi/core` and `@emnapi/runtime` (2.0.0-beta.2). Hosting builds, the MCP server host and judges' fresh clones run Linux or macOS.

This spec pins Node and npm, fixes the lock file, adds a Docker image and dev container as the one reference environment, defines environment-variable configuration, makes npm scripts OS-neutral, and documents how to run the project. It starts after maze-core (committed as a3ea646), so `package.json` and the lock file may change. Existing tests must keep passing.

### Facts gathered (2026-11-13)

- Forest's Windows machine: `node --version` is v24.11.1, `npm --version` is 11.6.2.
- Node release schedule ([schedule.json](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json)): v24 "Krypton" entered Maintenance LTS on 2026-10-20 (end of life 2028-04-30), so it is no longer Active LTS.
- Forest's decision: pin Node 24.11.1 and npm 11.6.2. Node 24 is Maintenance LTS until 2028-04-30, well past judging on 2027-01-29, and Forest needs no new install, so the native and container environments match exactly. This replaces the input note's "Active LTS" rule.
- Current state of configuration: a search of the code for `process.env` finds no matches. `maze/scripts/fetch-preset.ts` uses a default endpoint constant (`DEFAULT_ENDPOINT`) and the `--endpoint` command-line flag, so no environment variable is read today. `OVERPASS_ENDPOINT` is the only planned variable. `PORT` will be added with the MCP server spec, because nothing reads it yet.
- Existing npm scripts: `test`, `test:prop`, `typecheck`, `fetch:preset`, `stats`. Dependencies are already exact versions.

## Glossary

- **Project**: the repository "Woody's maze-chase game".
- **Node_Pin**: the one exact Node version string (`24.11.1`) used in `.nvmrc`, `package.json` `engines.node`, and the Docker base image tag.
- **Lock_File**: `package-lock.json`.
- **Container_Image**: the image built from the root `Dockerfile`.
- **Dev_Container**: the configuration in `.devcontainer/devcontainer.json`.
- **Env_Example**: the file `.env.example` at the repository root.
- **Config_Reader**: any Project source code that reads a configuration value from `process.env`.
- **Verify_Script**: the npm script `verify`, which runs the type check and then the tests.
- **README**: the `README.md` at the repository root.
- **Check_Record**: a written note of the command run, the machine or environment, the date, and the outcome (pass or fail), stored in `docs/dev-env-checks.md`.
- **Independent_Linux_Check**: a check run by Claude (not Kiro) on Linux from a clean copy of the repository.

## Requirements

### Requirement 1: Node and npm pinning

**User Story:** As a developer on any operating system, I want one pinned Node and npm version, so that builds and tests behave the same everywhere.

#### Acceptance Criteria

1. THE Project SHALL pin Node to version 24.11.1, recorded as the Node_Pin.
2. THE Project SHALL contain the identical Node_Pin string in `.nvmrc`, in `package.json` `engines.node`, and in the Docker base image tag (`node:24.11.1-slim`).
3. THE Project SHALL record in `docs/dev-env-checks.md` the Node_Pin and the reason for it: Node 24 is Maintenance LTS until 2028-04-30, well past judging on 2027-01-29, and Forest's machine already has it, so native and container environments match exactly. THE record SHALL state that this replaces the input note's "Active LTS" rule.
4. THE Project SHALL pin npm to version 11.6.2 through the `packageManager` field in `package.json`, and SHALL record that version in `docs/dev-env-checks.md`.
5. WHEN the Node_Pin is changed, THE Project SHALL update `.nvmrc`, `engines.node` and the Docker base image tag in the same change.
6. WHEN the `npm test` command runs, THE Project SHALL include a test that fails IF the Node_Pin strings in `.nvmrc`, `engines.node` and the `Dockerfile` base image tag differ.

### Requirement 2: Cross-platform lock file

**User Story:** As a judge or hosting build running Linux or macOS, I want `npm ci` to succeed from a fresh clone, so that I can run the project without errors.

#### Acceptance Criteria

1. THE Project SHALL regenerate the Lock_File so that it contains the OS-specific optional packages for Windows, macOS and Linux, including `@emnapi/core` and `@emnapi/runtime`.
2. THE Project SHALL keep every dependency in `package.json` at an exact version (no `^` or `~`).
3. THE Project SHALL commit the Lock_File.
4. WHEN `npm ci` runs on Windows with the Node_Pin, THE Project SHALL install without error, and the result SHALL be written to the Check_Record.
5. WHEN `npm ci` runs inside the Container_Image build, THE Project SHALL install without error, and the result SHALL be written to the Check_Record.
6. WHEN `npm test` runs after the Lock_File is regenerated, THE Project SHALL pass every test that passed before the change.
7. THE Project SHALL NOT install any package globally in any script, Dockerfile step or README instruction.

### Requirement 3: Dockerfile

**User Story:** As a developer or judge, I want a Docker image of the reference environment, so that tests run identically on any host.

#### Acceptance Criteria

1. THE Container_Image SHALL be based on the slim official Node image tagged with the Node_Pin.
2. THE Container_Image SHALL run its default command as a non-root user.
3. WHEN the Container_Image is built, THE Dockerfile SHALL copy the repository files and run `npm ci`.
4. WHEN a container starts from the Container_Image without a command override, THE Container_Image SHALL run `npm test`.
5. THE Project SHALL contain a `.dockerignore` that excludes `node_modules`, `.git`, `_to_delete` and `.env*`.
6. THE `.dockerignore` SHALL keep `.env.example` in the build context.
7. WHEN `docker build` and `docker run` (default command) are executed on Forest's Docker, THE Container_Image SHALL build and report all tests passing, and the result SHALL be written to the Check_Record.

### Requirement 4: Dev container

**User Story:** As a developer, I want to open the project in a dev container, so that my editor uses the reference environment.

#### Acceptance Criteria

1. THE Dev_Container SHALL build from the root `Dockerfile`.
2. THE Dev_Container SHALL forward port 5173 for the Vite dev server.
3. WHEN the Dev_Container opens, THE Dev_Container SHALL provide the Node_Pin and the pinned npm version.
4. THE Dev_Container SHALL run as a non-root user.

### Requirement 5: Environment variables

**User Story:** As a developer, I want all configuration to come from environment variables with documented defaults, so that the same code runs on every host without edits.

#### Acceptance Criteria

1. THE Project SHALL contain an Env_Example that lists every environment variable read by any Config_Reader, each with a safe default value and a one-line comment.
2. THE Env_Example SHALL list `OVERPASS_ENDPOINT` (default `https://overpass-api.de/api/interpreter`) as its only variable until another Config_Reader is added.
3. THE Config_Reader SHALL read configuration only from environment variables, and SHALL use the Env_Example default when a variable is unset.
4. WHEN `maze/scripts/fetch-preset.ts` resolves its endpoint, THE fetch script SHALL use the command-line `--endpoint` value if given, else the `OVERPASS_ENDPOINT` environment variable if set, else the default.
5. WHEN `npm test` runs, THE Project SHALL include a test that fails IF any `process.env.<NAME>` read in Project source code names a variable that Env_Example does not list.
6. THE Project SHALL exclude real `.env` files from version control through `.gitignore`, and SHALL NOT exclude `.env.example`.
7. THE Project SHALL contain no secrets in the Env_Example.

### Requirement 6: OS-neutral npm scripts

**User Story:** As a developer on Windows, macOS or Linux, I want every npm script to run unchanged on my machine, so that I do not need a specific shell.

#### Acceptance Criteria

1. THE Project SHALL define the Verify_Script so that `npm run verify` runs the type check and then the tests, and stops with a non-zero exit code IF the type check fails.
2. THE Project SHALL write every npm script, and every path inside code and scripts, without backslash path separators.
3. THE Project SHALL write every npm script without shell-specific syntax: no `&&`-only chaining, no PowerShell-only commands and no bash-only commands.
4. WHEN `npm run verify` runs natively on Windows with the Node_Pin, THE Project SHALL complete with exit code 0, and the result SHALL be written to the Check_Record.
5. WHEN `npm run verify` runs inside the Container_Image, THE Project SHALL complete with exit code 0, and the result SHALL be written to the Check_Record.
6. WHEN `npm test` and `npm run test:prop` are run, THE Project SHALL keep both scripts working with their current meaning.

### Requirement 7: README "Run it" section

**User Story:** As a judge with a fresh clone, I want clear run instructions, so that I can see the tests pass on my own machine.

#### Acceptance Criteria

1. THE README SHALL contain a "Run it" section with two paths: native and Docker.
2. THE native path SHALL tell the reader to install the Node version named in `.nvmrc`, then run `npm ci`, then run `npm test`.
3. THE Docker path SHALL give the exact `docker build` command and the exact `docker run` command, and SHALL end with the tests passing.
4. THE "Run it" section SHALL contain only commands that run unchanged on Windows, macOS and Linux.
5. THE README SHALL keep the existing "© OpenStreetMap contributors" attribution.

### Requirement 8: Verification and done criteria

**User Story:** As the product owner, I want each claim of platform independence checked and recorded, so that "verified" means checked.

#### Acceptance Criteria

1. THE Project SHALL record each check in the Check_Record with the command, the environment, the date and the outcome.
2. WHEN the spec is complete, THE Check_Record SHALL show `npm ci` and `npm run verify` passing natively on Windows.
3. WHEN the spec is complete, THE Check_Record SHALL show `docker build` and `docker run` (tests) passing on Forest's Docker.
4. WHEN the spec is complete, THE Check_Record SHALL include an Independent_Linux_Check entry showing `npm ci` and `npm test` passing from a clean copy, recorded as performed by Claude and not by Kiro.
5. IF any check has not been run, THEN THE Check_Record SHALL mark it "not run" and the spec SHALL NOT be reported as complete.
6. THE Project SHALL leave `docs/kiro-usage-log.md` unchanged by this spec.

### Requirement 9: Out of scope

**User Story:** As the product owner, I want the scope of this spec stated, so that later specs own the remaining work.

#### Acceptance Criteria

1. THE Project SHALL leave the choice of hosting provider to a later spec.
2. THE Project SHALL leave CI pipelines to the later `ship` spec.
3. THE Project SHALL leave the MCP server implementation to the later `monster-agents` spec.

## Open questions

None remain. Forest decided: Node 24.11.1 and npm 11.6.2; `PORT` is left out until the MCP server spec; `docs/dev-env-checks.md` is the Check_Record location.
