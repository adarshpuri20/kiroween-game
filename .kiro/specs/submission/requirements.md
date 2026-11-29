# Requirements Document

## Introduction

This spec prepares Woody's maze-chase game for the Kiroween 2026 Devpost submission (Frankenstein category, deadline Friday December 4, 2026, 2:00 PM PT). The Devpost rules require a public GitHub repository with an open source license, `/.kiro` at the root and not ignored, all source and setup instructions, a working live URL, a demo video under 3 minutes on YouTube, and a Kiro write-up. This spec covers the repository, hosting configuration, README, write-up and video script. Forest completes the steps that need his accounts.

Out of scope: committing, merging to main, making the repository public, enabling GitHub Pages, and editing `docs/kiro-usage-log.md`.

Forest's decisions (Forest, 2026-11-25 14:57):
1. Category: Frankenstein only, no backup category.
2. Team credit: the LICENSE is edited to "Copyright (c) 2026 Adarsh Puri and Yanmiao Du" (this replaces any earlier "keep the existing LICENSE unchanged" criterion), and the README names both team members.
3. The README, `docs/KIRO.md` and the demo script tell the Frankenstein story: real OpenStreetMap streets stitched into an arcade maze; four monster AI agents planning through an MCP server inside a 60 Hz game loop; Three.js 3D; synthesised WebAudio and speech; and Kiro wired to the same MCP server.
4. The stitch must work for judges on the live URL, so the MCP HTTP server is deployed publicly as a free Hugging Face Docker Space. Forest creates the Space and pushes to it; Kiro prepares the files. A free Space meets the tech steering hosting rule (free to test until 2027-01-29, no per-player billing, no AWS credits).

Open questions for Forest (not tasks):
- Is `VITE_BASE` the right name for the base-path environment variable?
- What are the video host settings (YouTube visibility, title, description)?
- Does the GitHub repository About panel show the MIT license? Forest confirms this on GitHub.
- What is the Space URL? Forest provides it. Proposed repository variable name: `MCP_SPACE_URL`.
- Should `MCP_CORS_ORIGIN` also allow `http://localhost:5173` for local testing against the Space?

## Glossary

- **Repository**: The GitHub repository `kiroween-game` (origin `git@github.com:adarshpuri20/kiroween-game.git`).
- **Game_Build**: The static site produced by `npm run build` into `dist/` from `game/vite.config.ts`.
- **Base_Path**: The URL path prefix the Game_Build is served from, set by the environment variable `VITE_BASE` (default `/`).
- **Pages_Workflow**: The new GitHub Actions workflow `.github/workflows/pages.yml`.
- **Live_URL**: The public address of the deployed game, placeholder `https://adarshpuri20.github.io/kiroween-game/` until Forest enables GitHub Pages.
- **Start_Screen**: The game's title screen shown before a new game starts.
- **Key_Art**: The start screen image `assets-src/theme/start-keyart_1904.png` (1,783,386 bytes, 1025×1025 px).
- **Web_Key_Art**: A WebP or JPEG copy of the Key_Art compressed for web delivery, stored with the game's public assets.
- **README**: The file `README.md` at the repository root.
- **Kiro_Writeup**: The file `docs/KIRO.md`.
- **Demo_Script**: The file `docs/demo-script.md`.
- **Final_Checkpoint**: The verification run of `tsc`, the full test suite, `npm run build` and `check:bundle`.
- **MCP_Server**: The MCP HTTP server in `mcp-server/`, started by `npm run mcp:http`.
- **MCP_Space**: The free Hugging Face Docker Space that hosts the MCP_Server. Forest creates it and pushes the prepared files.
- **Space_Files**: The files under `deploy/mcp-space/`: the Space `Dockerfile` and the Space `README.md`.
- **MCP_URL**: The public address of the MCP_Space, passed to the Game_Build as `VITE_MCP_URL` from the GitHub repository variable `MCP_SPACE_URL`.
- **Warm_Up**: A request from the game to `MCP_URL/health` made on the Start_Screen.
- **Agents_Badge**: The in-game label showing which planner the monster agents use.
- **Keepalive_Workflow**: The new GitHub Actions workflow `.github/workflows/mcp-keepalive.yml`.

## Requirements

### Requirement 1: Open source compliance

**User Story:** As a judge, I want the repository to meet the Devpost open source rules, so that the submission is eligible.

#### Acceptance Criteria

1. THE Repository SHALL contain a `LICENSE` file with the MIT license text and the line "Copyright (c) 2026 Adarsh Puri and Yanmiao Du" (Forest, 2026-11-25 14:57).
2. THE README SHALL state "MIT, © 2026 Adarsh Puri and Yanmiao Du" in a license section and name both team members (Forest, 2026-11-25 14:57).
3. THE Repository SHALL track the `/.kiro` directory at its root with steering, specs, hooks and agents included.
4. WHEN the command `git check-ignore .kiro` runs in the Repository, THE command SHALL return no output.
5. THE Repository SHALL contain no occurrence of the name "Pac-Man" or the four ghost names listed in the ip-rules steering file, in any tracked file other than the ip-rules steering file and the ip-guard hook that define the ban.

### Requirement 2: Sub-path base configuration

**User Story:** As a judge, I want the game to load correctly from a sub-path, so that the live URL works on GitHub Pages.

#### Acceptance Criteria

1. THE `game/vite.config.ts` file SHALL set the Vite `base` option from the environment variable `VITE_BASE`.
2. WHEN `VITE_BASE` is not set, THE Game_Build SHALL use the Base_Path `/`.
3. THE `.env.example` file SHALL list `VITE_BASE` with the default value `/`.
4. WHEN the Game_Build is produced with `VITE_BASE` set to `/kiroween-game/`, THE Game_Build SHALL reference every script, stylesheet, image and data asset URL under the prefix `/kiroween-game/`.

### Requirement 3: Pages deploy workflow

**User Story:** As Forest, I want a deploy workflow, so that the game is published to GitHub Pages from a tested build.

#### Acceptance Criteria

1. THE Pages_Workflow SHALL run `npm ci`, then `npm test`, then the build, then deploy `dist/` to GitHub Pages.
2. THE Pages_Workflow SHALL derive the build Base_Path as `/<repository name>/` from the repository name provided by the workflow context.
3. IF `npm ci` or `npm test` fails in the Pages_Workflow, THEN THE Pages_Workflow SHALL stop before the deploy step.
4. THE Pages_Workflow SHALL run on pushes to `main` and on manual dispatch.
5. THE Pages_Workflow SHALL use the Node version pinned in `.nvmrc`.

### Requirement 4: Web-sized start key art

**User Story:** As a player opening the live URL, I want the start screen to load fast, so that the first impression is the game and not a loading wait.

#### Acceptance Criteria

1. THE Repository SHALL contain the Web_Key_Art and keep the original Key_Art file in `assets-src/theme/` unchanged.
2. THE Web_Key_Art SHALL be smaller than 300,000 bytes.
3. THE Start_Screen SHALL load the Web_Key_Art through a URL that respects the Base_Path.
4. IF the Web_Key_Art fails to load or is absent, THEN THE Start_Screen SHALL render the existing start screen without the image and without console errors.

### Requirement 5: README

**User Story:** As a judge with 30 seconds, I want a short README, so that I understand and can run the project immediately.

#### Acceptance Criteria

1. THE README SHALL open with a one-line pitch that leads with the monster agents planning their moves through an MCP server and describes the street maze as the setting, not the main innovation, and SHALL state the Frankenstein category as the only category (Forest, 2026-11-25 14:57).
2. THE README SHALL include a screenshot, how to play (arrow keys to move, P to pause), the Live_URL, the commands to install, run, test and build, and a "Built with Kiro" section linking to the Kiro_Writeup.
3. THE README SHALL display "© OpenStreetMap contributors".
4. THE README SHALL disclose any pre-existing code beyond frameworks, libraries and starter templates, or state that there is none.
5. THE README SHALL be readable in 30 seconds, at no more than 80 lines.

### Requirement 6: Kiro write-up

**User Story:** As a judge, I want a Kiro write-up with real examples, so that I can see how Kiro shaped the project.

#### Acceptance Criteria

1. THE Kiro_Writeup SHALL describe each of the 15 specs under `.kiro/specs/` in one line each, with a relative link to each spec folder.
2. THE Kiro_Writeup SHALL link to the hooks `ip-guard.json`, `post-task-tests.json`, `shell-guard.json` and `usage-log-guard.json` and say what each does.
3. THE Kiro_Writeup SHALL link to the steering files `feedback-loop.md`, `ip-rules.md`, `look-and-feel.md`, `product.md`, `quality.md`, `structure.md` and `tech.md`.
4. THE Kiro_Writeup SHALL link to the custom agent `.kiro/agents/playtest-reviewer.json` and the MCP server in `mcp-server/`.
5. THE Kiro_Writeup SHALL describe the property-based testing with fast-check and state what spec-driven development changed, each with at least one real example from the Repository.
6. THE Kiro_Writeup SHALL contain only links that resolve to existing files or folders in the Repository.
7. THE README, THE Kiro_Writeup and THE Demo_Script SHALL each tell the Frankenstein story: real OpenStreetMap streets stitched into an arcade maze, four monster AI agents planning through an MCP server inside a 60 Hz game loop, Three.js 3D, synthesised WebAudio and speech, and Kiro wired to the same MCP server (Forest, 2026-11-25 14:57).

### Requirement 7: Demo video script

**User Story:** As Forest, I want a demo video script, so that I can record a video under 3 minutes that fits the judging criteria.

#### Acceptance Criteria

1. THE Demo_Script SHALL total 2 minutes 45 seconds of timed segments.
2. THE Demo_Script SHALL show the working game within the first 10 seconds.
3. THE Demo_Script SHALL show one spec, one hook and the steering files on screen, each in a timed segment.
4. THE Demo_Script SHALL specify no music and no trademarked names or material.
5. THE Demo_Script SHALL state that the video is published on YouTube and list the host settings as open questions for Forest.

### Requirement 8: Final checkpoint

**User Story:** As Forest, I want a final verification, so that I submit a build that passes.

#### Acceptance Criteria

1. WHEN all other requirements are complete, THE Final_Checkpoint SHALL run `tsc`, the full test suite once, `npm run build` and `check:bundle`, and record each result.
2. THE Final_Checkpoint SHALL also pass `npm ci` followed by `npm test` inside the Docker reference environment, or record why Docker was unavailable.
3. IF any Final_Checkpoint step fails, THEN THE Final_Checkpoint SHALL report the failing step and output, and the submission SHALL remain marked not ready.

### Requirement 9: Public MCP server on a Hugging Face Space

**User Story:** As a judge on the live URL, I want the monsters to plan through the real MCP server, so that the Frankenstein stitch works without any setup.

#### Acceptance Criteria

All criteria in this requirement are (Forest, 2026-11-25 14:57).

1. THE Space_Files SHALL include `deploy/mcp-space/Dockerfile` that runs `npm run mcp:http` with `MCP_HOST=0.0.0.0`, `MCP_PORT=7860` and `MCP_CORS_ORIGIN=https://adarshpuri20.github.io`.
2. THE Space `Dockerfile` SHALL use a Node base image tag equal to the version in `.nvmrc` and `package.json` `engines`, install dependencies with `npm ci`, and make no global installs.
3. THE Space_Files SHALL include `deploy/mcp-space/README.md` whose front matter contains `sdk: docker` and `app_port: 7860`, and which states that Forest creates the MCP_Space and pushes these files.
4. WHEN a client sends GET `/health` to the MCP_Server, THE MCP_Server SHALL respond with status 200 and a JSON body containing `{"status":"ok"}`.
5. WHEN a request to `/health` carries the allowed origin, THE MCP_Server SHALL include CORS headers for that origin in the response.
6. THE Repository SHALL contain tests for the `/health` route, the Space `Dockerfile` environment values and base image tag, and the Space README front matter.
7. THE Space_Files SHALL be documented in the README as free to host until 2027-01-29, with no per-player billing and no AWS credits.

### Requirement 10: Game connection, warm-up and keepalive

**User Story:** As a judge, I want the game to wake and use the MCP server automatically, so that the first round already shows MCP agents.

#### Acceptance Criteria

All criteria in this requirement are (Forest, 2026-11-25 14:57).

1. THE Pages_Workflow SHALL build the Game_Build with `VITE_MCP_URL` set from the GitHub repository variable `MCP_SPACE_URL`.
2. WHERE `MCP_SPACE_URL` is empty or unset, THE Game_Build SHALL use the local planner only.
3. WHEN the Start_Screen is shown and `VITE_MCP_URL` is set, THE game SHALL send the Warm_Up request with a timeout of 10 seconds.
4. IF the Warm_Up request fails or times out, THEN THE game SHALL keep the local planner fallback and log no console error.
5. WHEN the MCP_Server answers the Warm_Up request with status 200, THE Agents_Badge SHALL show "Agents: MCP".
6. WHILE the MCP_Server has not answered, THE Agents_Badge SHALL show the local planner label.
7. THE Keepalive_Workflow SHALL run on a schedule every 6 hours and send a GET request to `<MCP_SPACE_URL>/health`.
8. WHEN the current date is after 2027-01-30, THE Keepalive_Workflow SHALL skip the ping and finish successfully.
9. THE Repository SHALL contain tests for the `VITE_MCP_URL` wiring, the Pages_Workflow and Keepalive_Workflow files including the date guard, and the Warm_Up behaviour for success, failure and timeout.
