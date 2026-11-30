# Built with Kiro

Woody's maze-chase game is a Frankenstein build: real OpenStreetMap streets stitched into an arcade maze, four monster AI agents planning their moves through an MCP server inside a 60 Hz game loop, Three.js 3D, and synthesised WebAudio and speech. Kiro is wired to the same MCP server the game calls, so the agents that hunt Woody are also tools Kiro can use while it works. Kiro wrote the specs, the code and the tests; the team is Adarsh Puri and Yanmiao Du.

## The MCP server, shared by the game and Kiro

[`mcp-server/`](../mcp-server/) exposes the deterministic monster planner as three tools: `list_monsters`, `describe_maze` and `plan_move` ([`mcp-server/tools.ts`](../mcp-server/tools.ts)).

- **Kiro:** [`.kiro/settings/mcp.json`](../.kiro/settings/mcp.json) registers a server named `monster-agents` that runs `npm run --silent mcp`, the stdio entry ([`mcp-server/stdio.ts`](../mcp-server/stdio.ts)).
- **The public game:** `npm run mcp:http` runs the Streamable HTTP entry ([`mcp-server/http.ts`](../mcp-server/http.ts)): stateless `POST /mcp` with JSON responses, plus a cheap `GET /health`. A free Render web service hosts it ([`render.yaml`](../render.yaml)); [`deploy/mcp-space/`](../deploy/mcp-space/) packages the same server as a Docker image.
- **Offline:** the planner lives in one module, [`planner/`](../planner/), used by the MCP server and by the browser. When the server is off, slow or broken, the game plans locally and the plans are identical (see [`game/agents/mcp-client.ts`](../game/agents/mcp-client.ts) and [`game/agents/coordinator.ts`](../game/agents/coordinator.ts)).

## Specs

Every piece of work went through a Kiro spec (requirements, design, tasks; bugfix specs use `bugfix.md`). There are 16 folders under `.kiro/specs/`, in rough build order:

| Spec | What it covers |
| --- | --- |
| [maze-core](../.kiro/specs/maze-core/) | Turns a cached OpenStreetMap neighbourhood (Gaslamp, San Diego) into a connected maze graph with treats and power-ups. |
| [game-loop](../.kiro/specs/game-loop/) | First playable round: Woody against one monster, lives, score, per-neighbourhood high score. |
| [dev-env](../.kiro/specs/dev-env/) | Make `npm ci`, build and test work the same on Windows, macOS and Linux. |
| [monster-agents](../.kiro/specs/monster-agents/) | Four monsters with their own personalities, planning through the MCP server, with a local fallback. |
| [playtest-fixes](../.kiro/specs/playtest-fixes/) | Bugfix from the first real browser playtest: panels over the maze, unreadable game-over, tiny sprites. |
| [browser-safe-maze-barrel](../.kiro/specs/browser-safe-maze-barrel/) | Bugfix: the game did not start under `npm run dev` because the browser bundle reached `node:fs`. |
| [game-street-names-fix](../.kiro/specs/game-street-names-fix/) | Bugfix: the game never passed street-name labels to its coordinator, so intents said "the next junction". |
| [render-3d](../.kiro/specs/render-3d/) | Tilted Three.js diorama of the neighbourhood at night, with the 2D renderer kept as the fallback. |
| [render-3d-readability](../.kiro/specs/render-3d-readability/) | Delta on `render-3d` so streets, treats and characters are obvious at a glance. |
| [visual-pipeline-characters](../.kiro/specs/visual-pipeline-characters/) | Spec A of the visual overhaul: render pipeline, quality tiers, rebuilt characters. |
| [visual-city-shape](../.kiro/specs/visual-city-shape/) | Spec B: replaces the synthetic city around the maze with a real one. |
| [visual-gothic-tracking](../.kiro/specs/visual-gothic-tracking/) | Spec C: gothic look and tracking spotlights, done only when the browser frame checks pass at every quality tier. |
| [characters-feel-world](../.kiro/specs/characters-feel-world/) | Characters, pickups, edge wrap, the castle home, chase tension and sound, and the world around the map. |
| [maze-dual-carriageway-and-wraps](../.kiro/specs/maze-dual-carriageway-and-wraps/) | Bugfix: parallel one-way streets collapse into one corridor, and every edge road wraps. |
| [readability-occlusion-test-timeout-fix](../.kiro/specs/readability-occlusion-test-timeout-fix/) | Bugfix: a property test was too slow in the Docker reference image; the test, not the renderer, was the defect. |
| [submission](../.kiro/specs/submission/) | This submission: Pages hosting, the public MCP server, README, this write-up and the demo script. |

### Examples of spec-driven changes

- **A recorded design decision (castle placement).** Requirement 18.2 in [characters-feel-world](../.kiro/specs/characters-feel-world/requirements.md) records the castle rule as "placement B3", dated 2026-11-24, and says it replaces the earlier rule of placing the castle 80 m outward from the den entry. The pure function `castlePlacement` and its tests follow the criterion: [`tests/game/render3d/castle/castle-placement.test.ts`](../tests/game/render3d/castle/castle-placement.test.ts).
- **A bugfix spec from a playtest.** Forest's playtest on 2026-11-19 found streets mapped as two one-way carriageways and edge roads that ended as dead ends. [`bugfix.md`](../.kiro/specs/maze-dual-carriageway-and-wraps/bugfix.md) states the bug conditions and Forest's decisions (merge junctions within about 12 m, every edge road wraps). The permanent checks are in [`tests/maze/dual-carriageway.prop.test.ts`](../tests/maze/dual-carriageway.prop.test.ts).
- **Frame checks as an acceptance gate.** The visual-gothic-tracking spec starts from a failed browser gate (FC1, FC2, FC5 and F4 failed at the High tier) and defines FC5 as a luminance ratio of at least 3.0 between each character and the ring around it. How a frame is measured is in [`frame-checks.md`](frame-checks.md); the dev-only junction scan is [`scripts/scan-fc5/scan.ts`](../scripts/scan-fc5/scan.ts) (`npm run scan:fc5`).

## Agent hooks

Four hooks live in `.kiro/hooks/`.

- [`ip-guard.json`](../.kiro/hooks/ip-guard.json): on file save under `game/`, `maze/`, `planner/`, `mcp-server/` or `README.md`, an agent checks the file against the protected names in the IP rules and warns with file, line and a replacement. `docs/` is excluded on purpose.
- [`post-task-tests.json`](../.kiro/hooks/post-task-tests.json): after every spec task, runs `npm test`, reports each failing test and says the task is not done until tests pass.
- [`shell-guard.json`](../.kiro/hooks/shell-guard.json): before any shell command, blocks `&&` (Windows PowerShell rejects it) and commands that create or rewrite files through the shell, so files are edited with the editor tools.
- [`usage-log-guard.json`](../.kiro/hooks/usage-log-guard.json): blocks agent edits to [`docs/kiro-usage-log.md`](kiro-usage-log.md), which Claude maintains. It is currently disabled (`enabled: false`) because an agent call on every file write costs too many credits; the feedback-loop steering rule covers it instead.

## Steering

Seven files in `.kiro/steering/` are loaded into every session.

- [`product.md`](../.kiro/steering/product.md): the pitch, the cast, the core loop and the build order of the specs.
- [`tech.md`](../.kiro/steering/tech.md): TypeScript, Vite, Vitest and fast-check, plus Forest's platform-independence rule (one Docker reference environment, pinned Node, a cross-platform lock file, no `&&`, a seeded PRNG instead of `Math.random()`). That rule is what [dev-env](../.kiro/specs/dev-env/) implements.
- [`structure.md`](../.kiro/steering/structure.md): the folder layout, one module per concern, pure functions for maze and planner logic.
- [`quality.md`](../.kiro/steering/quality.md): determinism, maze connectivity and reachability, 60 fps, no console errors, a test for every gameplay rule.
- [`look-and-feel.md`](../.kiro/steering/look-and-feel.md): the art direction, recorded as dated decisions from Forest: the 3D diorama (2026-11-14), the 13+ audience and monster-first design (2026-11-16), clarity over complexity (2026-11-17 14:37), shape language (2026-11-17 19:20) and the painterly-neon theme (2026-11-18 01:44).
- [`ip-rules.md`](../.kiro/steering/ip-rules.md): hard constraints on names, art, audio and OpenStreetMap attribution. The cast is original and the audio is synthesised.
- [`feedback-loop.md`](../.kiro/steering/feedback-loop.md): who approves what, requirements in EARS style, and "verified means checked, with the check recorded".

## Custom agent

[`.kiro/agents/playtest-reviewer.json`](../.kiro/agents/playtest-reviewer.json) is a read-only reviewer. It has only the `read`, `grep` and `glob` tools, reads a named spec and the code, and returns a numbered list of gameplay, balance and fairness findings with severity and file or requirement citations. It never edits files.

## Property-based testing with fast-check

There are 122 `*.prop.test.ts` files under [`tests/`](../tests/), covering the maze, planner, simulation, renderer maths and MCP server. Examples:

- **Maze connectivity:** "Maze graph is connected" holds for synthetic presets and for the Gaslamp preset under any seed ([`tests/maze/connected.prop.test.ts`](../tests/maze/connected.prop.test.ts)).
- **Determinism:** the same preset and seed give byte-identical output ([`tests/maze/determinism.prop.test.ts`](../tests/maze/determinism.prop.test.ts)); the planner gives equal plans on repeated calls and for any permutation of the maze arrays ([`tests/planner/plan-route.determinism.prop.test.ts`](../tests/planner/plan-route.determinism.prop.test.ts)).
- **Castle off the slab:** "castle is off-slab for any valid maze" ([`tests/game/render3d/castle/castle-placement.test.ts`](../tests/game/render3d/castle/castle-placement.test.ts)).

## What spec-driven development changed

- **Decisions have dates and owners.** Rules such as the B3 castle placement, the 12 m junction merge and the art-direction changes carry a date and the person who decided them, so a later change replaces a recorded rule instead of silently drifting.
- **Browser gates found what unit tests could not.** The `browser-safe-maze-barrel` bugfix records that the game failed to start in the browser while all tests, which run in Node, passed. The fix added a test that walks the browser module graph from `game/main.ts` and fails on any `node:` import: [`tests/game/browser-graph.test.ts`](../tests/game/browser-graph.test.ts). The visual specs likewise did not count as done until the frame checks passed in a real browser.
- **A platform bug became a spec.** The [dev-env](../.kiro/specs/dev-env/) requirements start from `npm ci` failing on a clean Linux machine because the Windows-made lock file lacked two optional packages.
- **Tests were treated as code that can be wrong.** In [readability-occlusion-test-timeout-fix](../.kiro/specs/readability-occlusion-test-timeout-fix/) the slow property test was the defect, and the spec states that the test's strength must not drop.
- **Hooks keep the rules in the loop.** Tests run after each task, and the shell guard stops the two mistakes most likely on Windows.

The running log of how each spec went is in [`kiro-usage-log.md`](kiro-usage-log.md).
