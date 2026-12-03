# Design Document

## Overview

This spec makes the project build, test and run the same on Windows, macOS and Linux. It adds no game code. The work is configuration, one small helper script, a few small tests (two property tests, three file-check tests), and documentation.

Decisions:

- Node `24.11.1` and npm `11.6.2` are pinned (Forest's decision, see requirements).
- The Docker image and dev container are the one reference environment.
- `npm run verify` uses a small Node script instead of `&&`, because Requirement 6.3 forbids `&&`-only chaining. No new dependency is added. `npm-run-all2` 9.0.4 was rejected: its `engines` field needs Node `^24.15.0` or newer, which is above the pin.
- `OVERPASS_ENDPOINT` is the only environment variable. `PORT` waits for the MCP server spec.

## Architecture

```
.nvmrc                     "24.11.1"
package.json               engines.node, packageManager, scripts.verify
package-lock.json          regenerated, cross-platform
Dockerfile                 node:24.11.1-slim, non-root, npm ci, CMD npm test
.dockerignore
.devcontainer/devcontainer.json
.env.example
.gitignore                 ignores .env and .env.*, keeps .env.example
README.md                  "Run it" section
scripts/verify.ts          runs typecheck, then test, stops on first failure
maze/scripts/env.ts        resolveEndpoint(args, env) (pure)
docs/dev-env-checks.md     Check_Record
tests/dev-env/             pin, env-example, scripts, verify, endpoint tests
```

`scripts/verify.ts` is the only new executable code. It runs under `tsx`, which is already a pinned dev dependency.

## Components and Interfaces

### Node and npm pin (Req 1)

- `.nvmrc` contains `24.11.1`.
- `package.json`: `"engines": { "node": "24.11.1" }` and `"packageManager": "npm@11.6.2"`.
- `Dockerfile` begins with `FROM node:24.11.1-slim`.
- `docs/dev-env-checks.md` records the pin, the reason, and that it replaces the input note's "Active LTS" rule.

### Lock file (Req 2)

Regenerate with project-local npm only:

1. Delete `package-lock.json` and `node_modules`.
2. Run `npm install --package-lock-only` so npm resolves optional packages for all platforms.
3. If `@emnapi/core` and `@emnapi/runtime` are still missing from the lock file, run `npm install --no-save --force --os=linux --cpu=x64 @emnapi/core@2.0.0-beta.2 @emnapi/runtime@2.0.0-beta.2`, then `npm install --package-lock-only` again. If the packages must be listed explicitly, add them to `devDependencies` at exact versions. This fallback is for the task step to decide after inspecting the lock file.
4. Check that the lock file contains entries for both packages, then run `npm ci` and `npm test` natively.

### Dockerfile (Req 3)

```dockerfile
FROM node:24.11.1-slim
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci
COPY --chown=node:node . .
CMD ["npm", "test"]
```

The `node` user ships with the official image. Copying the manifests first lets Docker cache the `npm ci` layer. Nothing is installed globally.

`.dockerignore`:

```
node_modules
.git
_to_delete
.env*
!.env.example
```

### Dev container (Req 4)

```json
{
  "name": "woodys-haunted-run",
  "build": { "dockerfile": "../Dockerfile", "context": ".." },
  "forwardPorts": [5173],
  "remoteUser": "node"
}
```

It builds from the root Dockerfile, so Node and npm come from the image. The Dockerfile `CMD` is not used by the dev container. npm `11.6.2` is bundled with Node 24.11.1, so the image has it; the pin check task confirms this with `npm --version` in the container, and adds a Dockerfile step only if the version differs.

### Environment variables (Req 5)

`.env.example`:

```
# Overpass API endpoint used by `npm run fetch:preset`.
OVERPASS_ENDPOINT=https://overpass-api.de/api/interpreter
```

`maze/scripts/env.ts` holds the pure resolver, so the order is testable:

```ts
export const DEFAULT_OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter";

export function resolveEndpoint(
  flag: string | undefined,
  env: Record<string, string | undefined>,
): string {
  if (flag !== undefined && flag !== "") return flag;
  const fromEnv = env["OVERPASS_ENDPOINT"];
  if (fromEnv !== undefined && fromEnv !== "") return fromEnv;
  return DEFAULT_OVERPASS_ENDPOINT;
}
```

`maze/scripts/fetch-preset.ts` calls `resolveEndpoint(parsedFlag, process.env)` and drops its own `DEFAULT_ENDPOINT` constant. The task step reads the file first and keeps the existing flag parsing in `fetch-args.ts`. The default must equal the value in `.env.example`; a test checks this.

`.gitignore` gains `.env` and `.env.*` followed by `!.env.example`.

### Verify script (Req 6)

`package.json` scripts:

```json
"verify": "tsx scripts/verify.ts"
```

`scripts/verify.ts`:

```ts
import { spawnSync } from "node:child_process";

export type Step = { name: string; args: string[] };
export type Runner = (step: Step) => number;

export const STEPS: Step[] = [
  { name: "typecheck", args: ["run", "typecheck"] },
  { name: "test", args: ["test"] },
];

export function runSteps(steps: Step[], run: Runner): number {
  for (const step of steps) {
    const code = run(step);
    if (code !== 0) return code;
  }
  return 0;
}

function npmRunner(step: Step): number {
  const npmCli = process.env["npm_execpath"];
  if (npmCli === undefined) {
    console.error("Run this through npm: npm run verify");
    return 1;
  }
  const result = spawnSync(process.execPath, [npmCli, ...step.args], { stdio: "inherit" });
  return result.status ?? 1;
}

if (import.meta.url === new URL(process.argv[1] ?? "", "file:").href) {
  process.exit(runSteps(STEPS, npmRunner));
}
```

Running `node <npm-cli.js>` through `process.execPath` needs no shell, so it behaves the same on cmd, PowerShell, sh and bash. The direct-run guard keeps the module importable by tests. The task step checks the guard on Windows, because `process.argv[1]` is a path and `import.meta.url` is a file URL; it may use `pathToFileURL(process.argv[1]).href` instead.

### README "Run it" (Req 7)

Two subsections under "Run it", using only commands that are identical on every OS:

- Native: install the Node version in `.nvmrc`, `npm ci`, `npm test`.
- Docker: `docker build -t woodys-haunted-run .` then `docker run --rm woodys-haunted-run`.

The existing "© OpenStreetMap contributors" attribution stays.

### Check record (Req 8)

`docs/dev-env-checks.md` has the pin record and a table with columns: check, command, environment, date, outcome. Rows start as "not run": native `npm ci`, native `npm run verify`, `docker build`, `docker run`, container `npm --version`, container `npm run verify` (container `npm ci` is covered by the `docker build` row), Independent_Linux_Check (Claude). Kiro fills the rows it ran. The Independent_Linux_Check row stays "not run" until Claude fills it. `docs/kiro-usage-log.md` is not touched.

## Data Models

The only structured data are small and typed above: `Step` (name, npm arguments) in the verify script and the `resolveEndpoint` inputs. The pin tests parse three text files into a version string each.

## Error Handling

- `verify` returns the first non-zero exit code and skips later steps, so a failed type check never reaches the tests.
- `verify` run outside npm prints a one-line message and exits 1.
- `resolveEndpoint` treats an empty string as unset, so an empty `OVERPASS_ENDPOINT=` line falls back to the default.
- The pin test fails with a message naming the three values it found.
- The env test fails with the names of variables read in source but missing from `.env.example`.

## Testing Strategy

Tests live in `tests/dev-env/` and run under `npm test`. Property tests use fast-check with at least 100 runs, tagged `Feature: dev-env, Property N: ...`.

- **Property tests:** the `resolveEndpoint` order (Property 1) and the `runSteps` stop-on-failure behaviour (Property 2). Both are pure functions with a varied input space.
- **Example tests (file checks, not suited to PBT):**
  - `pin.test.ts`: `.nvmrc`, `engines.node` and the Dockerfile `FROM` tag carry the same version, and `packageManager` is `npm@11.6.2` (Req 1.2, 1.4, 1.6).
  - `env-example.test.ts`: every `process.env.NAME` or `process.env["NAME"]` in `**/*.ts` outside `node_modules` and `tests` is listed in `.env.example`; the file lists `OVERPASS_ENDPOINT` with the default; no listed value looks like a secret (Req 5.1, 5.2, 5.5, 5.7).
  - `scripts.test.ts`: no `package.json` script contains `&&` or a backslash; every dependency version is exact; `.gitignore` and `.dockerignore` contain the required entries; the Dockerfile has no `npm install -g` or `npm i -g` (Req 2.2, 2.7, 3.5, 3.6, 5.6, 6.2, 6.3).
- **Manual checks, recorded in the Check_Record (not automatable here):** native `npm ci` and `npm run verify`, `docker build`, `docker run`, container `npm run verify` (via `docker run --rm woodys-haunted-run npm run verify`), the Linux lock-file check, and the Independent_Linux_Check.
- Existing maze tests must keep passing (Req 2.6, 6.6).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Prework reflection: most criteria are configuration or file-content checks (example or smoke tests). Two criteria vary meaningfully with input and are pure logic. The `.nvmrc`/`engines`/Dockerfile match (1.6) is a fixed-file check and is covered by an example test.

### Property 1: Endpoint resolution order

For any optional flag value and any environment mapping, `resolveEndpoint` returns the flag if it is a non-empty string; otherwise the `OVERPASS_ENDPOINT` value if it is a non-empty string; otherwise the default endpoint.

**Validates: Requirements 5.3, 5.4**

### Property 2: Verify stops at the first failure

For any list of steps and any assignment of exit codes to those steps, `runSteps` returns the exit code of the first step with a non-zero code and runs no step after it; if every code is 0 it runs all steps in order and returns 0.

**Validates: Requirements 6.1**
