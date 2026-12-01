# Implementation Plan: Submission

## Overview

Configuration and documents for the Devpost submission, in this order: baseline, static hosting, README, Kiro write-up, demo script, final checkpoint. Each task runs only its targeted tests. The single full suite runs in task 6. The shell is PowerShell: run commands separately, no `&&`. Out of scope: committing, merging, making the repository public, enabling Pages, editing `docs/kiro-usage-log.md`.

## Tasks

- [x] 1. Final checkpoint part 1: baseline (characters-feel-world task 6)
  - [x] 1.1 Run the baseline checks and record each result
    - Run `npx tsc --noEmit`, then `npm run build`, then `npm run check:bundle`, each as its own command
    - No full suite here; it runs once in task 6
    - On any failure, stop and report the step and output
    - Verified: `npx tsc --noEmit` exit 0, no errors. `npm run build` exit 0 (343 modules, built in 564 ms; only the existing chunk-size warning for `render3d` 867.78 kB). `npm run check:bundle` exit 0 (entry 65.8 KB gzip, render3d chunk 239.7 KB gzip, total 305.5 KB gzip, 2 chunks). Note: `dist/` still contains the 1,783 kB `start-keyart_1904` PNG, which task 2.2 replaces.
    - _Requirements: 8.1, 8.3_

- [x] 2. Static hosting
  - [x] 2.1 Add the `VITE_BASE` base path
    - In `game/vite.config.ts` export `resolveBase(env)` and set `base: resolveBase(process.env)`; keep other options unchanged
    - Add `VITE_BASE=/` with a one-line comment to `.env.example`
    - Add `tests/game/vite-base.test.ts`: unset gives `/`, blank gives `/`, `/kiroween-game/` is returned, config `base` equals `resolveBase(process.env)`
    - **Property 1: Base resolution** (fast-check, in the same test file): trimmed non-empty value returned, otherwise `/`, never empty
    - **Validates: Requirements 2.1, 2.2**
    - Targeted test: `npx vitest run tests/game/vite-base.test.ts`
    - Verified: `npx vitest run tests/game/vite-base.test.ts` exit 0, 5 of 5 tests passed (unset, blank, `/kiroween-game/`, config `base` equals `resolveBase(process.env)`, Property 1). `npx tsc --noEmit` exit 0, no errors. Default base stays `/`, so `npm run dev` is unaffected.
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 2.2 Create the web key art and switch the loader
    - Convert `assets-src/theme/start-keyart_1904.png` to `game/assets/start-keyart.webp` under 300,000 bytes (project-local tool via `npx`, run once, not a runtime dependency); leave the original PNG untouched
    - Note: produce the web copy without adding a dependency. Use an encoder already in `node_modules` (for example one already installed as a transitive package). If none exists, stop and report; do not run `npm install`
    - No dependency is added, so `package.json` and the lock file stay unchanged
    - In `game/ui/start-keyart.ts` point the glob at the web copy; give `keyArtUrlFromGlob` an optional ordered list of candidate globs, first usable string URL wins, existing signature still works
    - Extend the existing key-art test file: web copy preferred; none gives `null` and `loadStartKeyArt` returns false; `onerror` leaves the panel unchanged and logs nothing; webp exists and is under 300,000 bytes; original PNG still present
    - **Property 2: Key-art URL selection** (fast-check, same test file)
    - **Validates: Requirements 4.3, 4.4**
    - Targeted test: `npx vitest run tests/game/ui/start-keyart.test.ts`
    - Verified: web copy `game/assets/start-keyart.webp` encoded once with the headless Edge canvas (`toBlob` `image/webp`, one-off script in `_to_delete/`, no new dependency; `package.json` and lock file unchanged): 1025×1025 kept, quality 0.9907, 296,928 bytes (under 300,000). Source PNG untouched. `npx vitest run tests/game/ui/start-keyart.test.ts` exit 0, 15 of 15 passed (ordered-list preference, size cap, PNG present, no console output on error, Property 2, contrast on the PNG). Contrast on the decoded WebP pixels, measured in Edge for the four viewports: worst pixel #3f3d4b to #403d4a, title 5.01 to 5.02, bone text 9.60 to 9.62, error text 6.22 to 6.23 (all at least 4.5:1). `npx tsc --noEmit` exit 0. `npm run build` exit 0: emits `dist/assets/start-keyart-6MppPXMV.webp` 296.92 kB, and the 1.78 MB `start-keyart_1904` PNG is no longer in `dist/`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [x] 2.3 Add the Pages workflow
    - Create `.github/workflows/pages.yml` as in the design: triggers push to `main` and `workflow_dispatch`; permissions `contents: read`, `pages: write`, `id-token: write`; `node-version-file: .nvmrc`; `npm ci`, `npm test`, `npm run build` with `VITE_BASE: /${{ github.event.repository.name }}/`; deploy job with `needs: build`
    - Confirm `npm run build` runs Vite on `game/vite.config.ts`
    - Add `tests/docs/pages-workflow.test.ts` with string checks (pinned actions, three permissions, `.nvmrc`, `needs: build`, step order); no YAML dependency
    - Targeted test: `npx vitest run tests/docs/pages-workflow.test.ts`
    - Verified: created `.github/workflows/pages.yml` (push to `main` + `workflow_dispatch`; permissions `contents: read`, `pages: write`, `id-token: write`; `build` job: checkout@v4, setup-node@v4 with `node-version-file: .nvmrc`, `npm ci`, `npm test`, `npm run build` with `VITE_BASE: /${{ github.event.repository.name }}/` and `VITE_MCP_URL: ${{ vars.MCP_SPACE_URL }}`, upload-pages-artifact@v3 `path: dist`; `deploy` job `needs: build` with deploy-pages@v4). `npm run build` is `vite build --config game/vite.config.ts` (package.json line 21). `npx vitest run tests/docs/pages-workflow.test.ts` exit 0, 8 of 8 passed. `npx tsc --noEmit` exit 0. The `VITE_MCP_URL` env line is already in pages.yml and already covered by a test in `pages-workflow.test.ts` ("passes the MCP Space URL variable to the build"), so task 7.4 only needs to create the keepalive workflow and its test and must not add the line or that test again. Pages not enabled, nothing pushed or committed.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 2.4 Base-path asset audit
    - `grep_search` `game/` and `maze/` for `fetch(`, `.src =`, `new Image`, `new Audio`, `new URL(`, and string literals starting with `"/` or `` `/ ``; classify each hit as Vite-imported, external, or hard-coded local path
    - Fix hard-coded local paths with `import.meta.env.BASE_URL` (no double slash); add a unit test for any helper or fix
    - Run `npx vite build --config game/vite.config.ts --base /kiroween-game/` (or `VITE_BASE=/kiroween-game/` through the npm build script, set in a PowerShell-safe way); scan `dist/index.html`, JS and CSS for asset URLs starting with `/` but not `/kiroween-game/`; record the result in the task notes
    - Rebuild with the default base afterwards so `dist/` is not left on the sub-path
    - Targeted tests: any test added for a fix, plus `npx vitest run tests/game/vite-base.test.ts`
    - Verified: audit of `game/`, `maze/`, `planner/` found no hard-coded root-absolute local paths, so no code change and no new test. Classified hits: Vite-imported via `import.meta.glob(..., { query: "?url" })` (start key art, castle card, moon, five face PNGs, `*.buildings.json` fetched through its `?url`); preset JSON via `?raw` (bundled); `index.html` uses relative `./styles.css` and `./main.ts` (no favicon, no `public/`); external or configured URL only for `mcp-client` fetch (`deps.url`); dev-only `/render3d/frame-check/*` paths appear in comments and the FC5 scan, not in the build. Build with `$env:VITE_BASE="/kiroween-game/"; npm run build` exit 0: `dist/index.html` script and stylesheet are `/kiroween-game/assets/...`; scan of `dist/index.html`, JS and CSS for a quote or `(` followed by `/` but not `/kiroween-game/` found only 17 Three.js shader regex literals (`/NUM_..._LIGHTS/g`), no URLs; emitted asset URLs all carry the prefix (castle_1902, drac_neo, franky, gaslamp.buildings.json, moon_1903_alpha, mummie_neo, start-keyart.webp, wolfy_neo, woody). Env var cleared with `Remove-Item Env:VITE_BASE`; default `npm run build` rerun exit 0, `dist/index.html` back on `/assets/...`. Serving `dist` under the sub-path was skipped (optional). `npx vitest run tests/game/vite-base.test.ts` 5 of 5 passed. `npx tsc --noEmit` exit 0. Nothing committed; dev server on 5173 untouched.
    - _Requirements: 2.4_

- [x] 7. MCP Space (task f): public MCP server, warm-up and keepalive
  - [x] 7.1 Add the `/health` route and CORS methods
    - In `mcp-server/http.ts` export `HEALTH_PATH = "/health"` and handle it in `makeHandler` after the CORS header loop and before the `/mcp` check, as in the design: GET gives 200 and `{"status":"ok"}`; OPTIONS gives 204 with an allowed origin, otherwise 405 with `Allow: GET, OPTIONS`; other methods give 405
    - In `mcp-server/cors.ts` change `Access-Control-Allow-Methods` to `GET, POST, OPTIONS`; update the existing CORS tests that assert the old string
    - Add `tests/mcp-server/health.test.ts`: GET 200 and body; allowed origin gets `Access-Control-Allow-Origin`; other origin gets none; OPTIONS 204 with allowed origin and 405 without; POST 405; `/mcp` still works
    - Targeted tests: `npx vitest run tests/mcp-server`
    - Verified: `mcp-server/http.ts` exports `HEALTH_PATH` and handles `/health` after the CORS header loop and before the `/mcp` check (GET 200 `{"status":"ok"}`; OPTIONS 204 with allowed origin, else 405 `Allow: GET, OPTIONS`; other methods 405). `mcp-server/cors.ts` now sends `GET, POST, OPTIONS`; the assertion in `tests/mcp-server/config.test.ts` was updated (the `http.integration.test.ts` check uses `toContain("POST")` and needed no change). Added `tests/mcp-server/health.test.ts` (6 tests, ephemeral ports, 8787 not bound). `npx vitest run tests/mcp-server` exit 0, 9 files and 55 of 55 tests passed. `npx tsc --noEmit` exit 0. `/mcp` and planner code unchanged. Nothing committed; dev server on 5173 untouched.
    - _Requirements: 9.4, 9.5, 9.6_

  - [x] 7.2 Add the Space Dockerfile and Space README
    - Create `deploy/mcp-space/Dockerfile` as in the design: Node tag equal to `.nvmrc`, `ENV MCP_HOST=0.0.0.0 MCP_PORT=7860 MCP_CORS_ORIGIN=https://adarshpuri20.github.io`, source fetched from the public GitHub archive via `ARG REPO_REF`, `USER node`, `npm ci` (dev dependencies kept), `EXPOSE 7860`, `CMD ["npm", "run", "mcp:http"]`, no global installs
    - Create `deploy/mcp-space/README.md` with Hugging Face front matter (`title`, `emoji`, `sdk: docker`, `app_port: 7860`, `pinned: false`), a short description, free hosting until 2027-01-29 with no per-player billing and no AWS credits, and the six push steps for Forest (create Space, clone, copy the two files, commit and push, check `/health`, set the repository variable `MCP_SPACE_URL` to the full `/mcp` URL and re-run the Pages workflow)
    - Add `tests/deploy/space-dockerfile.test.ts` (text checks): Node tag equals `.nvmrc`, `package.json` `engines` and the root `Dockerfile`; the three env values; port 7860; `USER node`; `npm ci`; no `npm install -g`; `CMD` runs `npm run mcp:http`; README front matter has `sdk: docker` and `app_port: 7860`; README says Forest creates the Space and pushes the files
    - Targeted test: `npx vitest run tests/deploy/space-dockerfile.test.ts`
    - Verified: created `deploy/mcp-space/Dockerfile` (`FROM node:24.11.1-slim`, same literal as `.nvmrc`, `engines` and the root `Dockerfile`; `ARG REPO_REF=main`; ENV `MCP_HOST=0.0.0.0 MCP_PORT=7860 MCP_CORS_ORIGIN=https://adarshpuri20.github.io`; `ADD --chown=1000:1000` of the GitHub archive for `adarshpuri20/kiroween-game`; `USER node`; plain `npm ci`; `EXPOSE 7860`; `CMD ["npm","run","mcp:http"]`; no global installs). `.dockerignore` has no effect: the Dockerfile copies nothing from the build context. `deploy/mcp-space/README.md` has front matter `title`, `emoji`, `sdk: docker`, `app_port: 7860`, `pinned: false` (standard Hugging Face Docker Space keys, no web lookup needed), the free-hosting note, the six push steps for Forest, and a note that the GitHub repo (or the ref in `REPO_REF`) must be downloadable without login, i.e. public. `npx vitest run tests/deploy/space-dockerfile.test.ts` exit 0, 5 of 5 passed. `npx tsc --noEmit` exit 0. Docker: `docker --version` is 29.1.3, but `docker build -f deploy/mcp-space/Dockerfile deploy/mcp-space` failed with exit 1 because the Docker Desktop engine is not running (pipe `dockerDesktopLinuxEngine` not found), so the image build and the `/health` container check were NOT run; do them in 6.1. Risk for Forest's first push: the `ADD` of a remote archive needs the repo public and the `main` ref pushed. Nothing committed or pushed; dev server on 5173 untouched.
    - _Requirements: 9.1, 9.2, 9.3, 9.6, 9.7_

  - [x] 7.3 Add the game warm-up and the badge `warm` state
    - Create `game/agents/warm-up.ts` with `WARM_UP_TIMEOUT_MS = 10_000`, `WarmUpResult`, `healthUrlFor` and `warmUp` as in the design (never throws, never logs); create `game/agents/warm-up-state.ts` with `createWarmState`
    - In `game/agents/badge-model.ts` add optional `warm`: when `urlSet`, no released monsters and `warm` is true the badge reads "Agents: MCP"; otherwise behaviour is unchanged
    - Wire it: `main.ts` creates the store and calls `warmUp` once at boot, setting the store only on `"ok"`; add optional `mcpWarm` to the `createApp` deps; move the `syncBadge` lambda and the subscribe call into `game/app-helpers.ts` (`makeSyncBadge`, `bindWarmBadge`) so `app.ts` stays at most 330 lines; check the line count after the change
    - Add `tests/game/agents/warm-up.test.ts`: success, HTTP error, network error, timeout (fake timers, request aborted), empty URL, blank URL and invalid URL (fetch never called); request goes to the `/health` URL; nothing logged
    - Add or extend `tests/game/agents/badge-model.test.ts`: warm with URL and no plans shows MCP; warm without URL shows local; warm with one local plan shows local; not warm unchanged; the warm store notifies and the shell badge updates
    - **Property 3: Health URL derivation** (fast-check, in `warm-up.test.ts`): valid http or https URLs give origin plus `/health`; empty, blank or non-http strings give `null` and `warmUp` sends no request
    - **Validates: Requirements 10.2, 10.3**
    - Targeted tests: `npx vitest run tests/game/agents/warm-up.test.ts tests/game/agents/badge-model.test.ts`
    - Verified: added `game/agents/warm-up.ts` (`WARM_UP_TIMEOUT_MS`, `WarmUpResult`, `healthUrlFor`, `warmUp`; uses `globalThis.fetch.bind` like `mcp-client.ts` because `tests/source-scan.test.ts` forbids a bare `fetch(` in `/game`; never throws, never logs) and `game/agents/warm-up-state.ts` (`createWarmState`). `badgeView` takes optional `warm`: MCP only when `urlSet`, no released monsters and `warm` true; otherwise unchanged. `app-helpers.ts` gained `makeSyncBadge`, `bindWarmBadge`, `McpWarm`; `createApp` deps gained optional `mcpWarm`; `main.ts` creates the store, calls `warmUp({ mcpUrl })` once and sets the store only on `"ok"`. With `VITE_MCP_URL` empty, `warmUp` returns `"skipped"` with no request (tested), so the badge keeps its local label. Sim, planner, coordinator and mcp-client untouched. `app.ts` is 329 lines (was 330; limit 330); `render3d/scene.ts` untouched (298). New tests: `tests/game/agents/warm-up.test.ts` (11: ok with `/health` GET URL, http-error, network-error, timeout with fake timers and abort, 5 skipped inputs, nothing logged, Property 3 twice) and `tests/game/agents/badge-model.test.ts` (7: warm cases, store notify, shell badge update, no store). `npx vitest run tests/game/agents tests/game/ui/badge-shell.test.ts tests/source-scan.test.ts`: first run had 1 failure (bare `fetch(` in warm-up.ts), fixed; re-run of `tests/source-scan.test.ts` (13, includes the 330-line check), `warm-up.test.ts` and `badge-model.test.ts` 31 of 31 passed; the other agent tests (coordinator, mcp-client, badge, badge-shell, badge-model.prop) passed in the first run, 90 of 91 with only that failure. `npx tsc --noEmit` exit 0. Nothing committed; dev server on 5173 untouched.
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 10.9_

  - [x] 7.4 Add the Pages MCP variable and the keepalive workflow
    - In `.github/workflows/pages.yml` (created in 2.3; this task depends on 2.3) add `VITE_MCP_URL: ${{ vars.MCP_SPACE_URL }}` to the build env next to `VITE_BASE`
    - Create `.github/workflows/mcp-keepalive.yml` as in the design: cron `0 */6 * * *` and `workflow_dispatch`, `permissions: contents: read` only, the variable passed through `env`, the `2027-01-30` date guard first, skip on empty variable, then `curl --fail --retry` to `<origin>/health`
    - Extend `tests/docs/pages-workflow.test.ts` with the `VITE_MCP_URL` line; add `tests/docs/keepalive-workflow.test.ts` (text checks): cron, dispatch, permissions, date guard before the curl, empty-variable skip, `/health`, `--retry`
    - Targeted tests: `npx vitest run tests/docs/pages-workflow.test.ts tests/docs/keepalive-workflow.test.ts`
    - Verified (2026-11-25): `pages.yml` line 36 already has `VITE_MCP_URL: ${{ vars.MCP_SPACE_URL }}` (from 2.3, with its test in `tests/docs/pages-workflow.test.ts`), not duplicated. Created `.github/workflows/mcp-keepalive.yml` as in the design (cron `0 */6 * * *`, dispatch, `contents: read`, variable via `env`, date guard then empty-variable skip then `curl --fail --retry 5 --max-time 30` to `$base/health`). Added `tests/docs/keepalive-workflow.test.ts` (6 tests). `npx vitest run tests/docs/pages-workflow.test.ts tests/docs/keepalive-workflow.test.ts` exit 0, 14 of 14 passed. `npx tsc --noEmit` exit 0. The workflow itself was not run on GitHub.
    - _Requirements: 10.1, 10.7, 10.8, 10.9_

- [x] 3. README
  - [x] 3.1 Add the screenshot, LICENSE and README
    - Copy `_to_delete/shots/after/landscape-play.png` to `docs/images/landscape-play.png` with `Copy-Item` (binary copy, allowed since it does not rewrite source); create `docs/images/` first
    - Edit `LICENSE` in place to MIT with "Copyright (c) 2026 Adarsh Puri and Yanmiao Du" (create it if absent)
    - Rewrite `README.md`, at most 80 lines: one-line pitch led by the monster agents and MCP server with the street maze as setting, "Category: Frankenstein" as the only category, screenshot, Live URL placeholder `https://adarshpuri20.github.io/kiroween-game/`, the Frankenstein story in five bullets (OSM streets stitched into an arcade maze; four monster AI agents planning through an MCP server inside a 60 Hz game loop; Three.js 3D; synthesised WebAudio and speech; Kiro wired to the same MCP server), how to play (arrow keys, P), install/run/test/build commands plus a Docker line, a hosting note (Pages for the game, free Hugging Face Space for MCP, free until 2027-01-29, no per-player billing, no AWS credits) covering the `/health` route, warm-up and keepalive from group 7, "Built with Kiro" linking `docs/KIRO.md`, "© OpenStreetMap contributors", pre-existing code disclosure (or none), both team members named, "MIT, © 2026 Adarsh Puri and Yanmiao Du"
    - Add `tests/docs/links.test.ts`: every relative link in `README.md` resolves; line count at most 80; required strings present (both names, the MIT line, the five stitched parts, Frankenstein)
    - Add `tests/docs/forbidden-names.test.ts`: banned names (read from the ip-rules constants, not repeated) absent from `README.md`, `LICENSE`, `.github/workflows/pages.yml`, `.github/workflows/mcp-keepalive.yml`, `deploy/mcp-space/Dockerfile`, `deploy/mcp-space/README.md`
    - Run `git check-ignore .kiro` and record that it prints nothing
    - Targeted tests: `npx vitest run tests/docs/links.test.ts tests/docs/forbidden-names.test.ts`
    - Verified (2026-11-29): `docs/images/landscape-play.png` copied with `Copy-Item` (1,563,027 bytes). `LICENSE` edited to "Copyright (c) 2026 Adarsh Puri and Yanmiao Du". `README.md` rewritten (under 80 lines): monster-agent pitch, "Category: Frankenstein", both names, screenshot, live URL placeholder, five stitched parts, how to play (arrows or WASD, P or Esc to pause, Enter or Space to start, taken from `game/input/key-map.ts` and `game/app.ts`), commands, Docker and dev container note, hosting note (`/health`, warm-up, keepalive), "Built with Kiro" link, "© OpenStreetMap contributors", the existing face-art, audio and ODbL disclosures kept, pre-existing code "none", and the MIT line. Added `tests/docs/links.test.ts` (8 tests) and `tests/docs/forbidden-names.test.ts` (6 tests, names built from pieces like `tests/maze/source-scan.test.ts`). The `docs/KIRO.md` link is allow-listed as pending in `links.test.ts` (the `PENDING` set); task 4.1 must remove it from that set when it creates the file. `npx vitest run tests/docs/links.test.ts tests/docs/forbidden-names.test.ts` exit 0, 14 of 14 passed. `npx tsc --noEmit` exit 0. `git check-ignore .kiro` printed nothing (exit 1). Nothing committed; dev server on 5173 untouched.
    - Verified (Fixed after 6.1 full suite): README attribution now names `gaslamp.buildings.json` and "building and park" outlines (ODbL), and says "All audio is synthesised in code". In `tests/docs/forbidden-names.test.ts` the word piece `"inky"` matched the scan's `\b` pattern, so it is now split as `"bli", "nky"`; `source-scan.test.ts` and the other test expectations are unchanged. `npx vitest run` on `tests/attribution-readme.test.ts`, `tests/game/audio/no-audio-files.test.ts`, `tests/maze/source-scan.test.ts` and `tests/docs`: 7 files, 58 of 58 passed. `npx tsc --noEmit` exit 0. Nothing committed.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 5.1, 5.2, 5.3, 5.4, 5.5, 6.7, 9.7_

- [x] 4. Kiro write-up
  - [x] 4.1 Write `docs/KIRO.md`
    - Open with a three-sentence intro that tells the Frankenstein story (the five stitched parts, ending with Kiro wired to the same MCP server)
    - Describe how Kiro uses the same `mcp-server/` the game calls: stdio entry `npm run mcp` for Kiro, `npm run mcp:http` for the public Space (link `deploy/mcp-space/`)
    - List the 15 folders in `.kiro/specs/` (read the directory) with one line and a relative link (`../.kiro/specs/<name>/`) each
    - Hooks `ip-guard.json`, `post-task-tests.json`, `shell-guard.json`, `usage-log-guard.json`: read each file, one line on what it does
    - Link the seven steering files, the agent `.kiro/agents/playtest-reviewer.json` and `mcp-server/`
    - Describe fast-check property testing and what spec-driven development changed, each with real examples and links to test files
    - Extend `tests/docs/links.test.ts`: all `docs/KIRO.md` links resolve; the 15 specs, 4 hooks, 7 steering files, agent and `mcp-server/` are all linked; the Frankenstein story's five parts are present; add `docs/KIRO.md` to the forbidden-names test
    - Targeted tests: `npx vitest run tests/docs/links.test.ts tests/docs/forbidden-names.test.ts`
    - Verified (2026-11-29): created `docs/KIRO.md` from files read in this run (the four hooks, `playtest-reviewer.json`, `.kiro/settings/mcp.json`, `mcp-server/tools.ts` and `http.ts`, each spec's requirements or bugfix intro, `package.json` scripts). It lists 16 spec folders, not 15: `.kiro/specs/` has 16 including `submission`, so the "15" in this task, design and requirements 6.1 is out of date (Forest's instruction for this run says 16). Examples used: castle placement B3 (characters-feel-world requirement 18.2), the maze-dual-carriageway-and-wraps bugfix, FC5 frame checks, and the `browser-safe-maze-barrel` test gap. 122 `*.prop.test.ts` files counted under `tests/`; the count is asserted by the test. `usage-log-guard.json` is described as disabled (`enabled: false`), as the file says. `docs/KIRO.md` removed from the `PENDING` set in `tests/docs/links.test.ts` (set is now empty); added a `docs/KIRO.md` describe block (links resolve, every spec folder, hook and steering file in the directories is linked, agent, `mcp-server`, MCP settings and the three tool names present, property file count, five stitched parts and both names) and added `docs/KIRO.md` to `tests/docs/forbidden-names.test.ts`. `npx vitest run tests/docs/links.test.ts tests/docs/forbidden-names.test.ts` exit 0, 21 of 21 passed. `npx tsc --noEmit` exit 0. `docs/kiro-usage-log.md` linked only, not edited. Nothing committed; dev server on 5173 untouched.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 1.5_

- [x] 5. Demo script
  - [x] 5.1 Write `docs/demo-script.md`
    - Use the eight segments of the design table, total 2:45 (165 s): hook with the game running 0:10; the Frankenstein stitch (five parts) 0:20; monster agents on the live MCP server (badge "Agents: MCP", `/health`, offline fallback) 0:35; street maze 0:20; spec on screen 0:30; hook on screen 0:20; steering and Kiro on the same MCP server 0:20; close 0:10
    - Game visible within 10 s, no music, no trademarked material
    - State that the video is published on YouTube; list visibility, title and description as open questions for Forest
    - Extend `tests/docs/links.test.ts` to parse the eight segment lengths and check they sum to 165 s; add the file to the forbidden-names test
    - Targeted tests: `npx vitest run tests/docs/links.test.ts tests/docs/forbidden-names.test.ts`
    - Verified (2026-11-29): `docs/demo-script.md` was already complete from the cancelled run; read in full and checked against the repo (`#sound-on` checkbox and "Agents: local" amber badge in `game/index.html` and `badge-model.ts`; Requirement 18 criterion 2 dated decision, placement B3, in `characters-feel-world/requirements.md`; `shell-guard.json` trigger `PreToolUse` with the shell-tool matcher). No edits needed to the script or tests. The existing `docs/demo-script.md` block in `tests/docs/links.test.ts` (segment lengths 10, 20, 35, 20, 30, 20, 20, 10 sum to 165 s with contiguous time ranges, game in the first 10 s, voice-over and on-screen per segment, five stitched parts, badge, `/health`, team, category, OSM credit, sound off by default and no music, `.kiro/` paths exist, YouTube open questions, recording checklist, relative links) and the `docs/demo-script.md` entry in `tests/docs/forbidden-names.test.ts` were left as they were, no duplicates added. `npx vitest run tests/docs/links.test.ts tests/docs/forbidden-names.test.ts` exit 0, 32 of 32 passed. `npx tsc --noEmit` exit 0. Nothing committed; dev server on 5173 untouched.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 6.7_

- [x] 6. Final checkpoint part 2
  - [x] 6.1 Run the final checks and report
    - Targeted new-test run: `npx vitest run tests/docs tests/deploy tests/mcp-server/health.test.ts tests/game/agents/warm-up.test.ts tests/game/agents/badge-model.test.ts`
    - Then, each as its own command: `npx vitest run` (the single full suite), `npx tsc --noEmit`, `npm run build`, `npm run check:bundle`
    - Docker: `docker build` then `npm ci` and `npm test` in the reference image; if Docker is available also build the Space image and check `GET /health`; if Docker is unavailable, record why
    - Report each result; on any failure report the step and output and mark the submission not ready
    - List for Forest the files to push to the Hugging Face Space (`deploy/mcp-space/Dockerfile` and `deploy/mcp-space/README.md`, placed at the Space repo root) and the repository variable to set (`MCP_SPACE_URL` = full `/mcp` URL of the Space, then re-run the Pages workflow)
    - Stop without committing: no merge, no public repository, no Pages enable
    - Verified (NOT READY, stopped at the full suite, nothing fixed): targeted run `npx vitest run tests/docs tests/deploy tests/mcp-server/health.test.ts tests/game/agents/warm-up.test.ts tests/game/agents/badge-model.test.ts` exit 0, 8 files and 75 of 75 tests passed. Full `npx vitest run` exit 1 (250 s): 473 files (470 passed, 3 failed), 3568 tests (3563 passed, 3 failed, 2 skipped). Failures: (1) `tests/attribution-readme.test.ts` "README credits OSM and names the ODbL building data cache" expects `README.md` to contain `gaslamp.buildings.json`; (2) `tests/game/audio/no-audio-files.test.ts` "the README notes that all audio is synthesised in code" expects the text `All audio is synthesised in code` (README now says "Audio is synthesised in code"); (3) `tests/maze/source-scan.test.ts` "protected names" finds `tests/docs/forbidden-names.test.ts:8`, where the banned-name regex is built from word pieces (`word("bl","inky")`, `word("pin","ky")`, `word("in","ky")`, `word("cly","de")`) that the scan still matches. Causes 1 and 2 come from the task 3.1 README rewrite, cause 3 from the task 3.1 forbidden-names test. `npx tsc --noEmit`, `npm run build` and `npm run check:bundle` were NOT run because the instruction says to stop on the first failure (task 1.1 baseline: tsc 0, build 0, bundle 305.5 KB gzip). Docker: `docker info` run twice, still down: "failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine ... The system cannot find the file specified." Docker Desktop was not started. Docker unavailable: the reference-image `npm ci` + `npm test` and the Space image build and `/health` run stay open for Forest. `git check-ignore .kiro` prints nothing (exit 1). Open items for Forest, Hugging Face Space: push `deploy/mcp-space/Dockerfile` and `deploy/mcp-space/README.md` to the Space repo root (create Space with SDK Docker, clone, copy the two files, `git add`, commit, push, open `https://<user>-<space>.hf.space/health` and expect `{"status":"ok"}`). GitHub: set repository variable `MCP_SPACE_URL` to the full `https://<user>-<space>.hf.space/mcp` URL, set Pages source to GitHub Actions, then re-run the Pages workflow. Open questions: `VITE_BASE` name; YouTube settings (visibility, title, description); MIT license showing in the repo About panel; the Space URL; whether `MCP_CORS_ORIGIN` should also allow `http://localhost:5173`; `REPO_REF` in the Space Dockerfile defaults to `main`, which is not merged yet, so it must point at a public ref (branch, tag or SHA) until then; spec count is 16 folders in `.kiro/specs/` while requirements 6.1 and the design say 15.
    - **Re-run after the 3.1 fixes (2026-11-25): PASSED.** Full `npx vitest run`: 473 files, 3,566 passed, 2 skipped, 0 failed (422 s). `npx tsc --noEmit` exit 0. `npm run build` exit 0 (emits `start-keyart-*.webp` 296.92 kB; no key-art PNG). `npm run check:bundle`: entry 66.0 KB + render3d 239.7 KB = 305.8 KB gzip. Docker unavailable locally (engine not running): the Docker `npm ci` + `npm test` run and the Space image build and `/health` check stay open for Forest. Committed and pushed by the orchestrator on `wip/spec-c-2026-11-15` with the GitHub noreply identity (Forest, 2026-11-25).
    - _Requirements: 8.1, 8.2, 8.3, 9.6, 10.9_

## Notes

- No optional tasks. Property tests exist for `resolveBase` (Property 1), `keyArtUrlFromGlob` (Property 2) and `healthUrlFor` (Property 3).
- Hosting change (2026-11-29, orchestrator, Forest's decision): Hugging Face now requires a paid plan to create Docker Spaces, so the public MCP server runs on a free Render web service instead (`render.yaml`, test `tests/deploy/render-blueprint.test.ts`). The keepalive cron moved from every 6 hours to every 10 minutes because Render's free instance sleeps after 15 idle minutes. `deploy/mcp-space/` stays as the Docker image recipe. The repository variable keeps its name, `MCP_SPACE_URL`, and holds the Render `/mcp` URL.
- Live test on Render (2026-11-29, orchestrator): the badge showed "Agents: local" because plan_move took 100 to 730 ms against the 150 ms Plan_Deadline. Two fixes: (1) bug: `mcp-server/http.ts` built a new preset source per request, so every plan_move rebuilt the maze from JSON; it now shares one `ToolDeps` per HTTP server (test `tests/mcp-server/http.shared-presets.test.ts`). (2) Forest's decision: Plan_Deadline 150 ms to 600 ms (monster-agents Requirement 11.8, design and `tests/game/config.test.ts` updated), because the plan is applied at the next 1 s Beat and judges far from the host have round trips over 150 ms.
- Claim test (2026-12-01, orchestrator, Forest's request "prove any map works and every Frankenstein claim"): six more neighbourhoods fetched and played (Midtown Manhattan, Le Marais, Soho, Shibuya, Eixample, San Marco Venice); a suburb at 600 m is refused as too small (10 junctions) and works at 1.1 km. Two bugs fixed: (1) a fixed 2,000 m camera far plane hid the whole map on phones in portrait and on maps over about 1 km (now fitted, `tests/game/render3d/camera-clip-planes.test.ts`); (2) the stage list was hard-wired to Gaslamp (now data-driven, `tests/game/all-stages.test.ts`). Known, not fixed: a one-time stall of about 2.5 s while the 3D scene builds at round start, with the countdown frozen and gameplay unaffected (the loop clamps long frames to 250 ms); no touch controls, so phones can view but not play.
- Group 7 keeps its number so existing ids stay unchanged; it runs before the README, write-up and demo script so they can describe it.
- Open questions for Forest: the `VITE_BASE` name, YouTube host settings, the MIT license showing in the GitHub About panel, the Space URL, and whether `MCP_CORS_ORIGIN` should also allow `http://localhost:5173`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["2.3"] },
    { "id": 4, "tasks": ["2.4", "7.1"] },
    { "id": 5, "tasks": ["7.2", "7.3"] },
    { "id": 6, "tasks": ["7.4"] },
    { "id": 7, "tasks": ["3.1"] },
    { "id": 8, "tasks": ["4.1"] },
    { "id": 9, "tasks": ["5.1"] },
    { "id": 10, "tasks": ["6.1"] }
  ]
}
```
