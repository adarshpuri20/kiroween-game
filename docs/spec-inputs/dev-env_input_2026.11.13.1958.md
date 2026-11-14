# Input note: `dev-env` spec

**Prepared:** 2026-11-13 19:58 PT by Claude for Kiro. Decision by Forest: the project must be platform independent, kept consistent with containers and environment variables.
**Read with:** `.kiro/steering/tech.md` (section "Platform independence").
**Start only after the maze-core build is complete** (it changes `package.json` and the lock file).

## Problem found
`npm ci` on a clean Linux machine fails: the lock file made on Windows lacks `@emnapi/core` and `@emnapi/runtime` (2.0.0-beta.2), OS-specific optional packages. Hosting builds, the MCP server host and judges' clones all run Linux or macOS.

## Deliver
1. **Node pin:** `.nvmrc`, `package.json` `engines.node`, and the Docker base image use the same Node version. Use the Node major installed on Forest's Windows machine if it is an active LTS line; otherwise the current active LTS. Record the version and why. Pin npm with `packageManager`.
2. **Cross-platform lock file:** regenerate `package-lock.json` so it includes the optional packages for Windows, macOS and Linux. Verify with `npm ci` on Windows and inside the container.
3. **Dockerfile:** slim official Node image at the pinned version, non-root user, `npm ci` then a default command that runs the tests. A `.dockerignore` that keeps out `node_modules`, `.git`, `_to_delete`, `.env*`.
4. **Dev container:** `.devcontainer/devcontainer.json` using the Dockerfile, with port 5173 forwarded for the Vite dev server later.
5. **Environment:** `.env.example` listing every variable the project reads (none yet beyond optional `OVERPASS_ENDPOINT` for the fetch script and `PORT` for later servers), each with a safe default and a one-line comment. Code reads config only from env with those defaults.
6. **npm scripts are OS-neutral:** no backslash paths, no `&&`-only or PowerShell-only syntax. Add `npm run verify` = typecheck + tests.
7. **README "Run it" section:** two paths, native (Node version from `.nvmrc`) and Docker (`docker build` + `docker run`), each ending in `npm test` passing.

## Done when
- `npm ci` and `npm run verify` pass natively on Windows.
- `docker build` and `docker run` (tests) pass on Forest's Docker.
- Claude's independent Linux check passes `npm ci` + `npm test` from a clean copy.

## Out of scope
Hosting provider choice, CI pipelines (a later `ship` spec), the MCP server itself.
