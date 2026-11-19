---
inclusion: always
---
# Tech

## Stack
- **Game:** TypeScript, HTML5 canvas, bundled with Vite. Runs in the browser.
- **MCP server:** Node.js + TypeScript using the official MCP TypeScript SDK. Hosts the monster planner.
- **Shared planner:** one TypeScript module used by both the MCP server and the browser (offline fallback), so plans are identical.
- **Tests:** Vitest for unit tests, fast-check for property-based tests.
- **Hosting:** a static host for the game plus one small server host for the MCP server. Must stay free to test until Jan 29, 2027 and must not bill per player. No AWS promotional credits.

## Platform independence (Forest's rule)
- The project must build, test and run the same on Windows, macOS and Linux.
- **One reference environment:** a Docker image (`Dockerfile`) and a dev container (`.devcontainer/`) on a pinned Node version. Hosting, the MCP server and any judge's fresh clone use it. `npm ci` followed by `npm test` must pass inside it.
- Node is pinned in three places that must agree: `.nvmrc`, `package.json` `engines`, and the Docker base image tag. npm is pinned with `packageManager`.
- The lock file must be cross-platform: it must include every OS-specific optional package, and `npm ci` must pass on Linux as well as Windows.
- After any dependency change (`npm install …`), a clean `npm ci` must pass in Docker before the change is committed. npm on Windows has dropped Linux-only optional packages from the lock file before.
- Configuration comes from environment variables only. `.env.example` lists every variable with a safe default; real `.env` files are never committed.
- No OS-specific paths or shell syntax in code or npm scripts (no backslashes, no PowerShell-only or bash-only commands).

## Rules
- Pin exact dependency versions (no `^` or `~`) and commit the lock file.
- Never install anything globally. Use project-local tools via `npx` / npm scripts.
- **The shell is Windows PowerShell. It rejects `&&`.** Run commands separately or chain with `;`.
- Never rewrite or create source, spec or test files through shell scripts (e.g. `Set-Content`, `echo >`, `python -c`). Edit files with the editor tools.
- Test commands: `npm test` (all), `npm run test:prop` (property tests), `npm run test:perf` (timing check, run alone), `npm run scan:fc5` (dev-only headless-Chrome junction scan of FC5, about 15 minutes, not part of `npm test`; skips with exit 0 when Chrome is missing). Keep them fast enough to run after every task.
- Same input + same seed ⇒ same output. No `Math.random()` in maze or planner code; use a seeded PRNG.
