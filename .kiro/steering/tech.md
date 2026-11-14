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

## Rules
- Pin exact dependency versions (no `^` or `~`) and commit the lock file.
- Never install anything globally. Use project-local tools via `npx` / npm scripts.
- **The shell is Windows PowerShell. It rejects `&&`.** Run commands separately or chain with `;`.
- Never rewrite or create source, spec or test files through shell scripts (e.g. `Set-Content`, `echo >`, `python -c`). Edit files with the editor tools.
- Test commands: `npm test` (all), `npm run test:prop` (property tests). Keep them fast enough to run after every task.
- Same input + same seed ⇒ same output. No `Math.random()` in maze or planner code; use a seeded PRNG.
