# Kiroween 2026: Handoff to the New Project (Puppy Maze-Chase Game)

**Prepared:** 2026-11-13 17:22 PT
**Read with:** `kiroween26_rules-and-judging-brief_2026.11.13.1716.md` (rules, deliverables, judging criteria)

---

## 1. Decision so far

- **Lazarus has stopped.** It was an NFIRS-to-NERIS translator. Its repo `adarshpuri20/lazarus` stays private and nothing was deleted. It was dropped because it didn't fit Resurrection: it carries records out of the dead technology instead of bringing that technology back to life.
- **The new entry is an original maze-chase game in the Frankenstein category.** The official text is "Stitch together a chimera of technologies into one app. Bring together seemingly incompatible elements to build something unexpectedly powerful."
- **The concept:** a puppy runs through a maze made from **real streets** (OpenStreetMap), chased by four monsters. **Each monster is an AI agent that plans its moves through an MCP server.**
- **The cast:** the puppy (name to be decided); Wolfy (werewolf), Mummie (mummy), Drac (Dracula) and Franky (Frankenstein's creature).

---

## 2. Hard constraints

- **Don't reuse Pac-Man IP.** No "Pac-Man" name, its ghost names (Blinky, Pinky, Inky, Clyde), art, sounds or music, in the game or the video. The maze-chase genre is fine.
- **Design the monsters from scratch.** The literary and folklore figures are free to use; the classic film designs are studio-owned. The puppy must be original too.
- **OpenStreetMap:** credit it visibly in the game and the README. The public servers limit how much you can download, so check their usage policies, or cache a few preset neighborhoods for the demo and for judges.
- **Start a new repo.** The project must be created during the submission period, which it is. Don't copy Lazarus code. Any pre-existing code beyond frameworks, libraries and starter templates must be disclosed.
- **Keep the live URL up until Jan 29, 2027, 1:00 PM PT.** It must be free to test. Avoid dependencies that bill per judge's game.
- **Pay for hosting normally.** Don't use AWS promotional credits; AWS is the sponsor.
- **Keep `/.kiro` at the repo root, never gitignored.** The repo goes public with an open-source license that shows in GitHub's About section.

---

## 3. Design decisions to make early

1. **Tick rate.** Agents can't plan once per frame. The monsters replan on a slower beat (about 1 s), and the game moves them smoothly between plans.
2. **What plans.** Recommended: deterministic pathfinding behind the MCP server, with an LLM at most for taunts or strategy, and the game playable without it. The hosted game then never depends on a paid model.
3. **Personalities.** Each monster behaves visibly differently (for example, Wolfy tracks by scent, Drac cuts corners), so "four agents" shows on screen.
4. **From street to maze.** How OSM ways become corridors: intersections become junctions, and dead ends and long roads are trimmed. Treats go along the streets, and power-ups at landmarks or parks.
5. **Stack.** Browser game (canvas), the MCP server, and the hosting choice.

## 4. Suggested build order

1. **First slice, simple design:** one preset neighborhood as a playable maze, the puppy, one monster with one behavior, plus scoring and lives.
2. The MCP agent layer, then the other three monsters with their own behaviors.
3. "Type any address" maze generation.
4. Polish: art, sound, the start screen, and the spooky touches.
5. Hosting, video, write-up, submission.

**The video's first 20 seconds:** someone's real street turning into the maze. That's the Frankenstein moment.

---

## 5. Using Kiro, lessons from Lazarus (Technological Implementation is 20% of the score)

**Use Kiro's range from day one, not at the end.**
- **Specs:** requirements, then design, then tasks.
- **Steering:** product, tech, structure, IP rules.
- **Hooks:** run tests after each task; a guard hook that blocks risky shell scripts.
- **A custom agent:** a gameplay or balance reviewer, for example.
- **MCP:** the game's own server, which is also the monsters' brains, used from Kiro during development.
- **Property-based tests:** maze connectivity, no unreachable treats, determinism.
- **Kiro CLI:** for some real work, such as headless test runs.
- **Powers:** if one fits.

**Keep a usage log in `docs/kiro-usage-log.md` from the first prompt.** For each entry record the date, which Kiro surface was used, which feature, what it did, and the evidence. Also list every hand edit to Kiro-written files. This log becomes the write-up.

**What Lazarus taught us:**
- Kiro runs in Windows PowerShell, which rejects `&&`. Say so in steering.
- Use a project `.venv` and pinned versions. Never install globally.
- Kiro sometimes tries to rewrite files with shell scripts. A guard hook catches this.
- Work stalled for hours while Kiro waited for an approval nobody saw. Watch for prompts, or allow safe commands up front.
- Before trusting an output, check it against an independent measurement.

**Credits:** the 4,000 hackathon credits are on the same Kiro account, about 750 used by Nov 11 plus the first-slice work since. They expire Dec 31.

---

## 6. Working preferences (Forest)

- **Be deterministic.** No "maybe" or "likely". Check first, then state what was verified.
- **Documents are Markdown (.md) with a timestamp in the name.** Each change gets a new timestamp. Daily files go in a date folder (`yyyy.mm.dd`). Always confirm the working directory.
- **No .docx, .xlsx or .pptx** unless asked for by name.
- **Short, directive check-ins.** End with the decisions that are his to make.
- **Laptop setup:** projects live on the external drive, `D:\Kiroween\`, and a new project folder sits next to `lazarus`.

---

## 7. Gates to Dec 3 (proposed)

| By | Gate |
|---|---|
| Nov 16 | Repo, `/.kiro` steering, first spec approved |
| Nov 20 | First slice playable on localhost; Devpost draft saved |
| Nov 25 | All four monsters running as MCP agents; any-address mazes; feature freeze |
| Nov 27 | Hosted, with an uptime check |
| Dec 1 | Video on YouTube; description and write-up drafted; blog and social posts published |
| Dec 2 | Repo public; `main` tagged |
| Dec 3 | Submit (the deadline is Dec 4, 2:00 PM PT) |

## 8. Open items for Forest

- The puppy's name.
- Bonus prizes. Blog and Social Blitz are recommended; write the social post yourself. Startup only after asking the hackathon manager in writing.
- Hosting, and the budget through Jan 29.
- Confirm that no one in your immediate family or household works for AWS/Amazon or Devpost.
