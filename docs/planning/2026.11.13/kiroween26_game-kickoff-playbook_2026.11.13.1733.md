# Kiroween 2026: Game Kickoff Playbook (requirements, specs, feedback loop)

**Prepared:** 2026-11-13 17:33 PT, for the new project chat
**Read first:** `kiroween26_rules-and-judging-brief_2026.11.13.1716.md` (the rules) and `kiroween26_new-project-handoff_2026.11.13.1722.md` (concept, constraints, preferences)

---

## 1. Roles

| Who | Does | Doesn't |
|---|---|---|
| **Forest** | Product owner: approves each requirements, design and tasks doc, makes the decisions marked for him, plays the builds | Hand-write code |
| **Kiro** (IDE, CLI) | Writes the specs, the code and the tests, and runs the tasks | Edit the usage log, or decide anything marked as Forest's |
| **Claude** (chat) | Gathers requirements, writes research and input notes for Kiro, reviews every Kiro output line by line, checks independently, keeps the usage log and progress notes | Write the product code (Kiro does) |

Steering, research notes and the usage log are written by Forest and Claude. Everything else comes from Kiro, and every hand edit to a Kiro file is logged.

---

## 2. Requirements gathering: questions for Forest (recommended defaults in **bold**)

**Product**
1. Who is the player? **Casual web players and the judges, on desktop with keyboard; touch is a stretch goal.**
2. How long is a round? **About 2–3 minutes; a level ends when all treats are eaten.**
3. Win, lose and score: **3 lives; a power-up lets the puppy chase the monsters for about 8 s; a high score kept in the browser.**
4. The puppy's name and look: Forest decides.
5. Tone: **spooky but friendly, suitable for all ages.**

**Maze from streets**
6. First slice: **one preset neighborhood, cached in the repo as derived data with OSM attribution.**
7. Later, "type any address": **geocode, take a fixed-size area around it, and build the maze. If the area has too few streets, fall back to a preset.**
8. Rules for turning streets into corridors: **intersections become junctions; dead ends shorter than a set length and isolated pieces are removed; the maze must be fully connected.**

**Monster agents**
9. Planning: **deterministic pathfinding behind an MCP server; the game works offline with a local copy of the same planner.**
10. Replanning beat: **every 1 s; the game moves the monsters smoothly between plans.**
11. Personalities: **Wolfy tracks the puppy's scent trail; Drac goes for where the puppy is heading; Mummie is slow but cuts the puppy off at junctions; Franky wanders until close, then charges.** Forest confirms or changes these.
12. LLM: **none in the game loop. Optional taunt lines, with a fixed fallback, can come later.**

**Platform**
13. Stack: **a TypeScript browser game (canvas), a small MCP server, and a static host plus one small server host.** Decide by Nov 15.
14. Hosting budget through Jan 29, 2027: Forest decides.

Whatever Forest answers goes into the first steering files and the first spec.

---

## 3. Steering files to write before the first spec (`.kiro/steering/`)

| File | Contents |
|---|---|
| `product.md` | The concept, the player, the category (Frankenstein) and the one-line pitch. Monster agents lead the pitch; the street maze isn't new (Google Maps Pac-Man, 2015) |
| `ip-rules.md` | No Pac-Man names, ghost names, art, sounds or music. Original designs for all characters. OSM attribution. No copyrighted music |
| `tech.md` | The stack, exact version pins and a lock file, the Windows PowerShell rule (no `&&`), test commands, no global installs |
| `structure.md` | Folder layout: `game/`, `mcp-server/`, `maze/`, `tests/`, `docs/` |
| `quality.md` | Same input and seed give the same maze and the same monster moves; 60 fps target on a mid-range laptop; no console errors; every gameplay rule covered by a test |
| `feedback-loop.md` | Section 5 below, so Kiro knows the review process |

---

## 4. Spec plan (Kiro specs, requirements first, EARS-style requirements)

| # | Spec | Delivers | Done when |
|---|---|---|---|
| 1 | `maze-core` | The preset neighborhood turned into a connected maze graph, with treats and power-up spots placed | Property tests pass: connected, every treat reachable, same seed gives the same maze |
| 2 | `game-loop` | The puppy, movement, treats, lives, score, one monster with one behavior, playable on localhost | Forest plays one full round; the tests pass |
| 3 | `monster-agents` | The MCP server with plan, observe and status tools, all four personalities, the 1 s beat and an offline fallback | Each personality has a test showing its own behavior; the game runs with the server down |
| 4 | `any-address` | Geocoding, an area around the address, the maze build, the preset fallback | Ten test addresses all give playable mazes |
| 5 | `polish` | Art, sound, the start screen, spooky touches, accessibility (keyboard, contrast) | Design review against the Design criterion |
| 6 | `ship` | Hosting, a health check, README run steps | A fresh clone runs following only the README; the hosted URL is live |

**Kiro features to use** (each gets a usage-log entry):
- **Specs:** all six above.
- **Steering:** the six files in section 3.
- **Hooks:** tests after every task (Post Task Execution); a shell guard (Pre Tool Use) that blocks scripts which rewrite files; a usage-log guard.
- **Custom agent:** a `playtest-reviewer` that reads a spec and the code and reports gameplay and balance issues.
- **MCP:** the game's own monster server, also used from Kiro during development to try plans.
- **Property-based testing:** maze properties and the determinism of monster moves.
- **Kiro CLI:** headless test runs.
- **Powers:** if one fits the stack.

---

## 5. The feedback loop (each spec, each task group)

1. **Input note.** Claude writes the facts, measurements and decisions Kiro needs for the spec.
2. **Kiro drafts** the requirements.
3. **Claude reviews** them line by line and sends corrections in one message.
4. **Forest approves.**
5. Repeat steps 2–4 for the design, then the tasks.
6. **Kiro builds** one task group at a time. The test hook runs after each task.
7. **Claude checks independently:** runs the tests on a second machine, reads the diff, and measures what the spec claims (fps, determinism, connectivity).
8. **Kiro self-reviews** in a fresh session, not told about known issues, once per spec. Claude compares its findings with its own.
9. **Forest plays** the build at the end of each spec and gives feedback. That feedback becomes the next revision.
10. **Log it.** A usage-log entry for each step, and a dated progress note at the end of the day.

**Working rules:**
- One message per revision; no drip-feeding corrections.
- Measure before claiming: "verified" means checked, with the check recorded.
- Deny any shell script that rewrites a spec or test file; ask Kiro to edit the file instead.
- Watch for approval prompts, since an unseen prompt stalled Lazarus for hours. Allow known-safe commands up front.
- Keep `main` playable. Merge only after the tests pass.

---

## 6. First 48 hours

| When | Step |
|---|---|
| Today, Nov 13 | Forest answers the questions in section 2 (or accepts the defaults) |
| Nov 14 | Create the repo and the folder on `D:\Kiroween\`, add the license and `.kiro/steering/`, start the usage log; Claude writes the `maze-core` input note |
| Nov 14–15 | Kiro: the `maze-core` requirements, design and tasks; review; Forest approves |
| Nov 15–16 | Kiro builds `maze-core`; independent check; the hooks are added before task 1 |

Gates after that are in the handoff file. Freeze features on Nov 25 and submit on Dec 3.
