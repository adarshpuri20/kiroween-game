# Design Document

## Overview

This spec prepares the Devpost submission (Frankenstein category only). It adds a sub-path base for the Vite build, a GitHub Pages workflow, a web-sized start key art, a public MCP server on a free Hugging Face Docker Space, a game warm-up that wakes that server, a keepalive workflow, and four documents (README, Kiro write-up, demo script, Space README). Game rules do not change. Committing, making the repository public, enabling Pages, creating the Space, setting the `MCP_SPACE_URL` variable and recording the video stay with Forest.

The Frankenstein story told in every document (Requirement 6.7): real OpenStreetMap streets stitched into an arcade maze; four monster AI agents planning through an MCP server inside a 60 Hz game loop; Three.js 3D; synthesised WebAudio and speech; and Kiro wired to the same MCP server.

## Architecture

```
GitHub Pages (static game, VITE_BASE, VITE_MCP_URL)  --POST /mcp, GET /health-->  HF Docker Space (mcp-server)
        ^ built by pages.yml (vars.MCP_SPACE_URL)                                      ^ pinged every 6 h by mcp-keepalive.yml
```

Build-time: Vite base, Pages workflow env. Runtime: key-art loader, warm-up module. Server: one new route. Everything else is files and documents.

## Components and Interfaces

### 1. Vite base config (`game/vite.config.ts`)

```ts
export function resolveBase(env: Record<string, string | undefined>): string {
  const raw = env.VITE_BASE?.trim();
  return raw ? raw : "/";
}
export default defineConfig({ base: resolveBase(process.env) /* ...existing options */ });
```

`.env.example` gains `VITE_BASE=/` (and a commented `VITE_MCP_URL=` line). `import.meta.env.BASE_URL` carries the value into the app.

### 2. Base-path asset audit

Vite-imported assets (`import`, `?url`, `import.meta.glob`, `index.html`, CSS `url()`) get the base automatically. Hard-coded root-absolute runtime strings (`fetch("/...")`, `.src = "/..."`, `new Audio("/...")`) become `` `${import.meta.env.BASE_URL}path` ``. Steps: `grep_search` `game/` and `maze/` for `fetch(`, `.src =`, `new Image`, `new Audio`, `new URL(` and string literals starting with `/`; classify and fix; build with `VITE_BASE=/kiroween-game/` and scan `dist/` for references starting with `/` but not `/kiroween-game/`. Record the result. `VITE_MCP_URL` is an absolute external URL and is left alone.

### 3. Pages workflow (`.github/workflows/pages.yml`)

Same shape as before: `build` job (checkout, setup-node with `node-version-file: .nvmrc`, `npm ci`, `npm test`, `npm run build`, `upload-pages-artifact`), `deploy` job with `needs: build`. Triggers: push to `main`, `workflow_dispatch`. Permissions: `contents: read`, `pages: write`, `id-token: write`. Build step env:

```yaml
env:
  VITE_BASE: /${{ github.event.repository.name }}/
  VITE_MCP_URL: ${{ vars.MCP_SPACE_URL }}
```

An unset variable expands to an empty string, which the game treats as unset (see 7). Note `MCP_SPACE_URL` holds the full MCP endpoint, for example `https://<user>-<space>.hf.space/mcp`, because `VITE_MCP_URL` is the POST `/mcp` URL the existing client uses. The health URL is derived from it (see 7), and the keepalive derives it the same way in bash.

### 4. Web key art

Unchanged from the earlier design: `game/assets/start-keyart.webp` (under 300,000 bytes, converted once from the 1025×1025 PNG, which stays in `assets-src/theme/`); `game/ui/start-keyart.ts` globs the web copy only, so the base path is applied by Vite; failure leaves the panel unchanged with no console output. `keyArtUrlFromGlob` accepts an ordered list of candidate globs and returns the first string URL.

### 5. Health route and CORS (`mcp-server/http.ts`, `mcp-server/cors.ts`)

Checked: no `/health` route exists today; `makeHandler` returns 404 for any path other than `/mcp`, and `corsHeaders` advertises `POST, OPTIONS` only.

Changes:
- `export const HEALTH_PATH = "/health";`
- In `makeHandler`, after the CORS header loop, before the `/mcp` check:

```ts
if (path === HEALTH_PATH) {
  if (req.method === "OPTIONS") return Object.keys(cors).length > 0 ? reply(res, 204, {}) : reply(res, 405, { Allow: "GET, OPTIONS" });
  if (req.method !== "GET") return reply(res, 405, { Allow: "GET, OPTIONS" });
  res.writeHead(200, { "Content-Type": "application/json" });
  return void res.end('{"status":"ok"}');
}
```

- `corsHeaders` changes `Access-Control-Allow-Methods` to `GET, POST, OPTIONS`. The existing CORS tests that assert the old string are updated in the same task.
- The route does no planning work, so it is cheap to ping. CORS headers appear only when the request `Origin` equals `MCP_CORS_ORIGIN`, as for `/mcp`. A disallowed origin still gets 200 with no CORS headers (the browser blocks reading it).

### 6. MCP Space files (`deploy/mcp-space/`)

Constraints checked: root `Dockerfile` is the test image (`node:24.11.1-slim`, user `node`, runs `npm test`); `.nvmrc` and `package.json` `engines` pin 24.11.1; `npm run mcp:http` runs `tsx mcp-server/http.ts`, and `tsx` is a pinned devDependency, so the image must keep dev dependencies (plain `npm ci`, no `--omit=dev`). The server reads `MCP_PORT`, `MCP_HOST`, `MCP_CORS_ORIGIN` only.

Push approach (simplest correct): a Hugging Face Docker Space builds from its own repo root, and the game repo's root `Dockerfile` would run tests, so the Space repo holds just two files, `Dockerfile` and `README.md`, and the Dockerfile downloads the public GitHub source at build time. Forest never copies project files, and the Space always builds the exact commit named by `REPO_REF`.

`deploy/mcp-space/Dockerfile`:

```dockerfile
FROM node:24.11.1-slim
ARG REPO_REF=main
ENV MCP_HOST=0.0.0.0 MCP_PORT=7860 MCP_CORS_ORIGIN=https://adarshpuri20.github.io
WORKDIR /home/node/app
ADD --chown=1000:1000 https://github.com/adarshpuri20/kiroween-game/archive/${REPO_REF}.tar.gz /tmp/src.tar.gz
RUN tar -xzf /tmp/src.tar.gz --strip-components=1 && rm /tmp/src.tar.gz && chown -R node:node /home/node/app
USER node
RUN npm ci
EXPOSE 7860
CMD ["npm", "run", "mcp:http"]
```

- Hugging Face runs Docker Spaces as uid 1000. The `node` user in the official image is uid 1000, so `USER node` with files owned by `node` satisfies this. No global installs; `npm ci` uses the committed lock file.
- The Node tag is the same literal as `.nvmrc`, `engines` and the root `Dockerfile`.
- If the `ADD` of a remote archive is not accepted by the Space builder, the fallback is `RUN` with `node -e` fetch; this is recorded as a risk for Forest's first push, not designed in.
- Requires the GitHub repository to be public (already needed for Devpost). A tag or commit SHA can be passed as `REPO_REF` by editing the `ARG` line.

`deploy/mcp-space/README.md` front matter:

```yaml
---
title: Woody MCP
emoji: 🐺
sdk: docker
app_port: 7860
pinned: false
---
```

Body (short): what the Space is, that Forest creates it and pushes, free to host until 2027-01-29 with no per-player billing and no AWS credits, and these exact steps:

1. On huggingface.co create a new Space, SDK Docker, blank template, public, free CPU basic.
2. `git clone https://huggingface.co/spaces/<user>/<space>`
3. Copy `deploy/mcp-space/Dockerfile` and `deploy/mcp-space/README.md` into the clone root.
4. `git add Dockerfile README.md`, `git commit -m "mcp server"`, `git push`.
5. Wait for the build, then open `https://<user>-<space>.hf.space/health` and expect `{"status":"ok"}`.
6. In the GitHub repository, Settings, Secrets and variables, Actions, Variables: set `MCP_SPACE_URL` to `https://<user>-<space>.hf.space/mcp`, then re-run the Pages workflow.

The repository README documents the same hosting facts (9.7).

### 7. Game warm-up (`game/agents/warm-up.ts`, `game/agents/warm-up-state.ts`)

Existing wiring (checked): `main.ts` reads `import.meta.env.VITE_MCP_URL`, creates `createMcpClient({ url })` or null, and passes `mcpUrlSet` and `agents` to `createApp`. `badgeView({ urlSet, sources })` shows "Agents: MCP" only when every released monster's last plan came from the server, so before the first round it always shows local. `shell.setBadge` caches by text, tone and label. `app.ts` (330 lines) calls `badgeView` in `syncBadge`.

New pure module `game/agents/warm-up.ts`:

```ts
export const WARM_UP_TIMEOUT_MS = 10_000;
export type WarmUpResult = "ok" | "http-error" | "network-error" | "timeout" | "skipped";

/** `https://h/x/mcp?a=1` gives `https://h/health`; empty, blank or invalid input gives null. */
export function healthUrlFor(mcpUrl: string | undefined): string | null;

export async function warmUp(args: {
  mcpUrl: string | undefined;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  setTimer?: typeof setTimeout; clearTimer?: typeof clearTimeout;
}): Promise<WarmUpResult>;
```

- `healthUrlFor` parses with `new URL`, accepts only `http:` and `https:`, returns `origin + "/health"`, otherwise null.
- `warmUp` returns `"skipped"` with no request when the health URL is null. Otherwise it calls `fetchFn(url, { method: "GET", signal })` with an `AbortController` aborted after `timeoutMs` (default 10 s). Status 200 gives `"ok"`, another status `"http-error"`, an abort gives `"timeout"`, any other throw `"network-error"`. It never throws and never logs.

Tiny store `warm-up-state.ts` (pure): `createWarmState(): { get(): boolean; set(v: boolean): void; subscribe(cb): () => void }`.

Wiring:
- `main.ts` (not `app.ts`) creates the store and calls `void warmUp({ mcpUrl }).then((r) => { if (r === "ok") store.set(true); })` once at boot, which is when the start screen is shown. The call is a no-op when `VITE_MCP_URL` is unset or empty (`mcpUrlSet` is already `Boolean(mcpUrl)`).
- `badgeView` gains an optional `warm?: boolean`. Rule: when `urlSet` is true and `released.length === 0` and `warm` is true, the result is "Agents: MCP" (green). When released monsters exist the existing rule decides, so a round where a monster fell back to local still shows local. `warm` false or absent leaves current behaviour unchanged.
- `createApp` deps gain one optional field `mcpWarm?: { get(): boolean; subscribe(cb: () => void): () => void }`. To stay within 330 lines, the `syncBadge` lambda and the subscribe call move into `game/app-helpers.ts` as `makeSyncBadge(...)` and `bindWarmBadge(...)`; `app.ts` loses at least as many lines as it gains. If the net count in `app.ts` is above 330 after the change, more extraction is required before the task is done.
- Failure paths leave the store false, so the badge keeps the local label and the local planner runs as before. `warmUp` logs nothing; the existing single `console.warn` (dev plan mismatch) is unchanged.

### 8. Keepalive workflow (`.github/workflows/mcp-keepalive.yml`)

The glossary names the file `keepalive.yml`; this design uses `mcp-keepalive.yml` as instructed by Forest's follow-up. The requirements glossary is updated to match in the tasks phase.

```yaml
name: mcp-keepalive
on:
  schedule:
    - cron: "0 */6 * * *"
  workflow_dispatch:
permissions:
  contents: read
jobs:
  ping:
    runs-on: ubuntu-latest
    steps:
      - name: Ping the MCP Space
        env:
          MCP_SPACE_URL: ${{ vars.MCP_SPACE_URL }}
        run: |
          if [[ "$(date -u +%F)" > "2027-01-30" ]]; then echo "Past 2027-01-30, skipping."; exit 0; fi
          if [[ -z "$MCP_SPACE_URL" ]]; then echo "MCP_SPACE_URL is not set, skipping."; exit 0; fi
          base="$(printf '%s' "$MCP_SPACE_URL" | sed -E 's#^(https?://[^/]+).*#\1#')"
          curl --fail --silent --show-error --retry 5 --retry-delay 20 --retry-all-errors --max-time 30 "$base/health"
```

The date guard runs first, so the ping stops after 2027-01-30 whatever the variable holds, and the job succeeds. The variable is passed through `env`, not interpolated into the script, so its value cannot inject shell. The steps use bash on Ubuntu, so the no-PowerShell rule applies only to repo code and npm scripts.

### 9. README, Kiro write-up, demo script

README (at most 80 lines): title; one-line pitch leading with the four monster agents planning through an MCP server, the OSM street maze as setting, and "Category: Frankenstein"; screenshot and Live URL; Frankenstein story in five bullets (the five stitched parts); how to play (arrows, P); install, run, test, build commands with a Docker line; hosting note (Pages for the game, free Hugging Face Space for MCP, free until 2027-01-29, no per-player billing, no AWS credits); "Built with Kiro" link; "© OpenStreetMap contributors"; pre-existing code disclosure; "MIT, © 2026 Adarsh Puri and Yanmiao Du" and both team members named. `LICENSE` is standard MIT with "Copyright (c) 2026 Adarsh Puri and Yanmiao Du".

`docs/KIRO.md`: three-sentence intro opening with the Frankenstein story; 15 specs one line each with relative links; the four hooks; the seven steering files; `playtest-reviewer` agent; the MCP server, and how Kiro uses the same `mcp-server/` the game calls (the stdio entry `npm run mcp` for Kiro, `npm run mcp:http` for the Space); fast-check examples (maze connectivity, determinism); what spec-driven development changed. Links relative to `docs/`.

`docs/demo-script.md` (no music, no trademarked material, YouTube, host settings as open questions):

| Segment | Time | Length | Content |
|---|---|---|---|
| Hook: game running | 0:00–0:10 | 0:10 | Woody chased through the Gaslamp maze; one-line pitch |
| The Frankenstein stitch | 0:10–0:30 | 0:20 | The five parts: OSM streets, MCP agents, 60 Hz loop, Three.js, WebAudio and speech |
| Monster agents on the live MCP server | 0:30–1:05 | 0:35 | Four monsters replanning on a beat; "Agents: MCP" badge; `/health` in the browser; offline fallback |
| Street maze | 1:05–1:25 | 0:20 | Real OpenStreetMap streets as the stage, attribution |
| Spec on screen | 1:25–1:55 | 0:30 | One spec (requirements, design, tasks), a task going green |
| Hook on screen | 1:55–2:15 | 0:20 | One hook firing (`ip-guard` or `post-task-tests`) |
| Steering and Kiro on the MCP server | 2:15–2:35 | 0:20 | Steering folder; Kiro calling the same MCP server |
| Close | 2:35–2:45 | 0:10 | Live URL, repo, Frankenstein category |

Lengths sum to 10 + 20 + 35 + 20 + 30 + 20 + 20 + 10 = 165 s = 2:45.

### 10. Final checkpoint

Each as its own command, results recorded: `npm run typecheck`, `npm test` (once), `npm run build`, `npm run check:bundle`, then `docker build` and `npm ci` plus `npm test` in the reference image (or record why Docker was unavailable). Also build the Space image if Docker is available, and run `GET /health`. A failure marks the submission not ready.

## Data Models

New environment variables: `VITE_BASE` (default `/`) and `VITE_MCP_URL` (already exists, full `/mcp` URL, unset means local only). New repository variable: `MCP_SPACE_URL`. Server variables are unchanged: `MCP_HOST`, `MCP_PORT`, `MCP_CORS_ORIGIN`.

## Error Handling

- `VITE_BASE` blank: base `/`. Key art missing: start screen renders without it, no logs.
- `VITE_MCP_URL` empty or invalid: no warm-up request, no client, local planner.
- Warm-up HTTP error, network error or 10 s timeout: badge stays local, no console output, the Space may still be waking and the planner client keeps its own deadline and fallback.
- `/health` with a wrong method: 405 with `Allow`. Disallowed origin: no CORS headers.
- Keepalive: skipped cleanly after 2027-01-30 or with an empty variable; a real outage fails the run after retries so Forest sees it.
- Pages build failure: no deploy.

## Testing Strategy

Targeted tests with each task and the narrowest command; the full suite runs once in the final checkpoint. Docs, workflows and Dockerfiles are checked by string tests (no YAML dependency).

| Test | File (under `tests/`) | Checks |
|---|---|---|
| Base config | `game/vite-base.test.ts` | `resolveBase` default, blank, set; config `base` equals it |
| Key art | `game/ui/start-keyart.test.ts` | web copy preferred; none gives null and false; no console output; size under 300,000 bytes; PNG still present |
| Health route | `mcp-server/health.test.ts` | GET `/health` gives 200 and body `{"status":"ok"}`; allowed origin gets `Access-Control-Allow-Origin`; other origin gets none; OPTIONS preflight 204 with allowed origin, 405 without; POST gives 405; `/mcp` still works |
| Warm-up | `game/agents/warm-up.test.ts` | success (`ok`); status 500 (`http-error`); fetch rejects (`network-error`); no response within 10 s with fake timers (`timeout`, and the request was aborted); empty, blank, invalid URL (`skipped`, fetch never called); request goes to the `/health` URL; nothing logged |
| Badge | `game/agents/badge-model.test.ts` | warm and URL set and no plans gives MCP; warm without URL gives local; warm with one local plan gives local; not warm unchanged; the warm store notifies and the shell badge updates |
| Space Dockerfile | `deploy/space-dockerfile.test.ts` | `MCP_HOST=0.0.0.0`, `MCP_PORT=7860`, CORS origin `https://adarshpuri20.github.io`, `USER node`, `npm ci`, no `npm install -g`, `CMD` runs `npm run mcp:http`; Node tag equals `.nvmrc`, `engines` and the root `Dockerfile` |
| Space README | same file | front matter has `sdk: docker` and `app_port: 7860`; text says Forest creates and pushes; contains the push steps |
| Pages workflow | `docs/pages-workflow.test.ts` | pinned actions, three permissions, `node-version-file: .nvmrc`, `needs: build`, `VITE_BASE` from the repository name, `VITE_MCP_URL: ${{ vars.MCP_SPACE_URL }}`, `npm ci` before `npm test` before build |
| Keepalive workflow | `docs/keepalive-workflow.test.ts` | cron `0 */6 * * *`, `workflow_dispatch`, `permissions: contents: read` only, `2027-01-30` guard before the curl, empty-variable skip, `/health`, `--retry` |
| Docs | `docs/links.test.ts`, `docs/forbidden-names.test.ts` | relative links resolve; the 15 specs, 4 hooks, 7 steering files, agent and `mcp-server/` are linked; README at most 80 lines with the OSM credit, "MIT, © 2026 Adarsh Puri and Yanmiao Du" and both names; LICENSE line; all three docs mention the five stitched parts; demo segments sum to 165 s; no banned names |
| app.ts size | `game/file-size.test.ts` (existing, if any) | `app.ts` at most 330 lines |

One-off checks recorded in task notes: `git check-ignore .kiro` prints nothing; the `VITE_BASE=/kiroween-game/` dist scan.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system, a formal statement about what the system should do.*

Documents, workflows and Dockerfiles are not a fit for property-based testing. Three small pure functions are.

### Property 1: Base resolution

For any environment map and any string value of `VITE_BASE`, `resolveBase` returns the trimmed value when it is non-empty and `/` otherwise, and never returns an empty string.

**Validates: Requirements 2.1, 2.2**

### Property 2: Key-art URL selection

For any ordered list of glob results with string and non-string values, `keyArtUrlFromGlob` returns the first string URL in the preferred order, and `null` when no entry is a string.

**Validates: Requirements 4.3, 4.4**

### Property 3: Health URL derivation

For any valid http or https MCP URL with any host, port, path and query, `healthUrlFor` returns that URL's origin followed by `/health`; for any string that is empty, blank or not an http or https URL it returns `null`, and `warmUp` then sends no request.

**Validates: Requirements 10.2, 10.3**

## Open Questions for Forest

- Is `VITE_BASE` the right name for the base-path environment variable?
- What are the video host settings (YouTube visibility, title, description)?
- Does the GitHub repository About panel show the MIT license? Forest confirms this on GitHub.
- What is the Space URL? Forest provides it. Proposed repository variable name: `MCP_SPACE_URL`, holding the full `/mcp` endpoint.
- Should `MCP_CORS_ORIGIN` also allow `http://localhost:5173` for local testing against the Space? The server accepts one origin, so allowing both needs a small change to a list, which this design does not make unless Forest asks.
- Is the keepalive file name `mcp-keepalive.yml` (this design) acceptable, given the requirements glossary says `keepalive.yml`?
