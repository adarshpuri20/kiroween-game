# Input note: dev-env follow-up (lock-file guard + property-test timeout)

**Prepared:** 2026-11-13 23:30 PT by Claude for Kiro. Run in the dev-env session **after game-loop's build is complete** (both touch `package.json`).

## Finding 1 — the lock file loses Linux packages on every Windows install (regression)
- dev-env regenerated `package-lock.json` with `@emnapi/core` and `@emnapi/runtime` (2.0.0-beta.2); a clean Linux `npm ci` passed (commit `b921252`).
- game-loop then ran `npm install --save-exact --save-dev vite` on Windows. npm removed both `@emnapi` entries again (−27 lines). A clean Linux `npm ci` fails again: "Missing: @emnapi/core@2.0.0-beta.2 from lock file".
- So regenerating once does not hold; any future Windows install re-breaks it.

**Fix (keep it simple):**
1. Add `@emnapi/core` and `@emnapi/runtime` as exact devDependencies (`2.0.0-beta.2`) so npm never prunes them. Then refresh the lock file the same way dev-env task 1.2 did.
2. Add a unit test that fails if `package-lock.json` lacks `node_modules/@emnapi/core` or `node_modules/@emnapi/runtime`, with a message pointing to this note.
3. Add one line to `tech.md`'s Platform independence section (Claude/Forest edit, not Kiro): after any dependency change, `npm ci` must pass in Docker before commit.

## Finding 2 — property tests time out under full parallel load
- `tests/maze/treats.prop.test.ts` (Windows full run) and `tests/maze/parse-maze.prop.test.ts` Property 23 (Docker full run, 12 CPUs, 65 files) each exceed Vitest's 5 s default only when every file runs at once; both pass alone (no counterexample).
- **Fix:** one `testTimeout` for all `*.prop.test.ts` files in the Vitest config (30 s), and remove the per-test 20 s override in treats.prop.test.ts. Record as a cross-spec change in `docs/dev-env-checks.md`.

## Then
Resume dev-env task 10.1: `docker build`, then in the container `node --version` (v24.11.1), `npm --version` (11.6.2), `npm test`, `npm run verify`; fill the Docker rows in `docs/dev-env-checks.md`.

## Done when
Clean `npm ci` passes on Windows, in Docker, and in Claude's Linux check; full `npm test` passes in all three.
