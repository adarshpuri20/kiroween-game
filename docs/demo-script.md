# Demo video script

Woody's maze-chase game, Kiroween 2026, **Category: Frankenstein**. Team: Adarsh Puri and Yanmiao Du.

Total length: 2:45 (165 s), under the 3-minute limit. The video is published on YouTube. Host settings are open questions for Forest (see the end).

## The story in one line

Real OpenStreetMap streets are stitched into an arcade maze. Four monster AI agents plan their moves through an MCP server inside a 60 Hz game loop. The scene is Three.js 3D, with synthesised WebAudio sound and speech. Kiro is wired to the same MCP server.

## Rules for the whole video

- No music track. The game's sounds are synthesised effects made in the browser with WebAudio; the video adds nothing on top. Sound is off by default, so turn it on with the on-screen Sound checkbox on the start screen before recording (the in-game toggle is `#sound-on` in `game/index.html`).
- No trademarks, no third-party logos, no studio or film names. Only the project's own original characters (Woody, Wolfy, Drac, Mummie, Franky). Never say or show the banned names listed in `.kiro/steering/ip-rules.md`.
- Keep "© OpenStreetMap contributors" visible on screen in segment 4 (the game shows it; also in `README.md`).
- Real gameplay only. No mock-ups.

## Segments

Lengths are in seconds. They sum to 165.

| # | Segment | Time | Length (s) |
|---|---|---|---|
| 1 | Hook: the game running | 0:00–0:10 | 10 |
| 2 | The Frankenstein stitch | 0:10–0:30 | 20 |
| 3 | Monster agents on the live MCP server | 0:30–1:05 | 35 |
| 4 | The street maze | 1:05–1:25 | 20 |
| 5 | One spec on screen | 1:25–1:55 | 30 |
| 6 | One hook on screen | 1:55–2:15 | 20 |
| 7 | Steering files and Kiro on the same MCP server | 2:15–2:35 | 20 |
| 8 | Close | 2:35–2:45 | 10 |

### 1. Hook: the game running (0:00–0:10, 10 s)

- **On screen:** the live game (`https://adarshpuri20.github.io/kiroween-game/`, or `npm run dev` on a local port) in the Gaslamp maze, already in play. Woody eats bones while Wolfy and Drac chase him. No title card, no logo.
- **Voice-over:** "Four monsters are hunting a puppy through a real city. Each monster is an AI agent, and they plan every move through an MCP server."

### 2. The Frankenstein stitch (0:10–0:30, 20 s)

- **On screen:** the game keeps running. Five short text captions appear in turn over the corner of the screen (one per part): "OpenStreetMap streets", "MCP agents", "60 Hz game loop", "Three.js 3D", "WebAudio and speech".
- **Voice-over:** "This is our Frankenstein. Real OpenStreetMap streets, stitched into an arcade maze. Four monster agents that plan through an MCP server, inside a sixty-hertz game loop. Three.js for the 3D night city, and sound and speech synthesised in the browser with WebAudio. And Kiro is wired to the same MCP server."

### 3. Monster agents on the live MCP server (0:30–1:05, 35 s)

- **On screen:**
  1. Zoom on the top badge: **"Agents: MCP"** (green). Point out that it reads "Agents: local" (amber) when the server is not reachable.
  2. Show the four monsters changing direction on the replan beat (about once a second); Wolfy follows Woody's trail, Drac heads where he is going, Mummie cuts off a junction, Franky charges when close.
  3. Open a second browser tab on the MCP Space `/health` URL (Forest supplies it: `https://<user>-<space>.hf.space/health`). It shows `{"status":"ok"}`. Do not show any host logo or account page; crop to the address bar and the JSON.
  4. Back in the game, briefly say what happens offline: close the tab on the server or disconnect the network and the badge turns to "Agents: local", the same shared planner runs in the browser, and the game keeps playing.
- **Voice-over:** "Look at the badge: Agents MCP. Wolfy tracks the scent trail. Drac heads where Woody is going. Mummie is slow but cuts him off at junctions. Franky wanders, then charges. Every beat, the game asks the server for a plan. The server's health check answers okay. If the server is down, the same planner runs in the browser, so the game never stops."

### 4. The street maze (1:05–1:25, 20 s)

- **On screen:** the full tilted 3D view of the maze. Open the neighbourhood picker on the start screen (Gaslamp is the built-in stage) and show the maze drawn from real streets; hold on the "© OpenStreetMap contributors" credit for at least 3 seconds. Show the Sound checkbox, tick it, and play a few seconds so the viewer sees the effect without any music.
- **Voice-over:** "The maze is made from real streets: Downtown San Diego's Gaslamp Quarter, from OpenStreetMap data. Each neighbourhood is its own stage with its own high score. Turn on the sound with the on-screen toggle. Every sound is generated live with WebAudio, and the monsters announce themselves with browser speech."

### 5. One spec on screen (1:25–1:55, 30 s)

- **On screen:** the spec `characters-feel-world`, castle placement. Open these files in order in Kiro:
  1. `.kiro/specs/characters-feel-world/requirements.md`: scroll to "Requirement 18: Hovering castle placement and appearance (H1)", acceptance criterion 2. Highlight the dated decision "orchestrator decision 2026-11-24 ... placement B3".
  2. `.kiro/specs/characters-feel-world/design.md`: scroll briefly to the castle section.
  3. `.kiro/specs/characters-feel-world/tasks.md`: show checked-off tasks, and one task running with its tests going green in the terminal.
- **Alternative if the castle section is hard to find on camera:** `.kiro/specs/maze-dual-carriageway-and-wraps/bugfix.md`, `design.md`, `tasks.md` (a bugfix spec).
- **Voice-over:** "Every feature was a Kiro spec: requirements, then design, then tasks. Here the castle that the monsters leap from. Requirement eighteen records a dated decision on where it hovers, and the task list shows the tests that prove it. The decision lives in the spec, not in anyone's head."

### 6. One hook on screen (1:55–2:15, 20 s)

- **On screen:** the hook `shell-guard`. Open `.kiro/hooks/shell-guard.json`. Show the trigger `PreToolUse` and the matcher for the shell tools.
- **Then show it firing:** in a Kiro chat, ask Kiro to run a command that uses `&&`. The hook stops it, and Kiro redoes the step with the editor tools. (Record this take beforehand; cut to the result.)
- **Alternative:** `.kiro/hooks/post-task-tests.json` firing after a task finishes, with the tests running.
- **Voice-over:** "Hooks keep the rules. This one watches every shell command. Windows PowerShell rejects the double ampersand, and files must be written with the editor tools. The hook blocks the bad command, and Kiro fixes it itself."

### 7. Steering files and Kiro on the same MCP server (2:15–2:35, 20 s)

- **On screen:**
  1. The folder `.kiro/steering/` in the explorer: `product.md`, `tech.md`, `structure.md`, `quality.md`, `look-and-feel.md`, `ip-rules.md`, `feedback-loop.md`. Open `product.md` for two seconds.
  2. Open `.kiro/settings/mcp.json`: the `monster-agents` server. In Kiro, call the tools `list_monsters`, `describe_maze` and `plan_move`; show a plan returned for a monster.
- **Voice-over:** "Seven steering files tell Kiro what the product is, the stack, the quality bar and the IP rules. And Kiro uses the same MCP server as the game: here it lists the monsters, reads the maze and plans a move, the same tools the monsters call."

### 8. Close (2:35–2:45, 10 s)

- **On screen:** the game, then a plain text card with the live URL, the GitHub repository and "Category: Frankenstein". Add "Adarsh Puri and Yanmiao Du". No logos.
- **Voice-over:** "Woody's maze chase, by Adarsh Puri and Yanmiao Du, for the Frankenstein category. Play it at the link below."

## Recording checklist

- Resolution: 1920×1080, 30 fps or 60 fps, recorded at 100% browser zoom.
- Browser: one current Chromium-based browser with WebGL on. The 3D renderer needs WebGL; the 2D fallback is not what the video should show.
- Reduce clutter: close other tabs and windows, hide bookmarks and extensions, turn on Do Not Disturb, use a clean browser profile, hide the desktop and taskbar, no personal data or tokens on screen (do not show the Hugging Face or GitHub account pages).
- Keep the dev server on a spare port if recording locally; use the live URL when it is up.
- Game state: sound ticked on, reduce motion off, a fresh round on the Gaslamp stage, "Agents: MCP" showing (wait for the Space to wake: open `/health` first).
- Rehearse once with a timer. Each segment must fit its length; trim the voice-over before extending a segment.
- Audio: voice-over only, recorded clean. Do not add a music track. Game sound effects may be heard at low level under the voice.
- No trademarked names or material, no third-party logos; check the final cut frame by frame near each caption.
- Export an MP4 no longer than 2:45 and check the length is under 3:00.

## Open questions for Forest

- YouTube visibility: public, or unlisted?
- Video title and description (and whether to put the live URL and repository link in the description)?
- Does the video need captions? If so, upload an `.srt` made from the voice-over lines above.
- Which person records the voice-over?
- What is the Space URL for the `/health` shot in segment 3?
