# Design: play-feel-review

## Task 1: names

Search the repo for `maze-chase`, `Maze Chase` and `woodys-maze-chase`, ignoring `node_modules` and `dist`. For each hit:
- **Product name in a Living document:** change it to "Woody's Haunted Run". For package, container or Docker names, use `woodys-haunted-run`.
- **Genre word:** leave it. Examples: "a spooky-but-friendly puppy maze-chase game" in `.kiro/agents/playtest-reviewer.json`, `.kiro/steering/ip-rules.md`, and `.kiro/steering/product.md` line 12.
- **Historical record:** leave it.

The known Living-document hits (Claude's search, 23:35 PT):
- `.devcontainer/devcontainer.json` (on the laptop it still says `woodys-maze-chase`)
- `.kiro/specs/characters-feel-world/requirements.md` line 5
- `.kiro/specs/dev-env/requirements.md` line 19
- `.kiro/specs/dev-env/design.md` lines 81, 170, 199
- `.kiro/specs/dev-env/tasks.md` lines 88, 96, 102, 103
- `.kiro/specs/game-loop/design.md` line 5
- `.kiro/specs/game-loop/requirements.md` line 5
- `.kiro/specs/game-loop/tasks.md` line 5
- `.kiro/specs/playtest-fixes/design.md` line 113
- `.kiro/specs/playtest-fixes/tasks.md` line 81
- `.kiro/specs/submission/requirements.md` line 5

The name test reads those files with `readFileSync` and globs the spec folders with `readdirSync`, with no new dependencies.

## Task 2: review

Read `git show 31f7911 --stat`, the `play-feel` spec, and the files named in Requirement 2.2. Check by reading, and run single test files where useful (`npx vitest run <file>`). Do not run the full suite more than once. Write the findings in the format of `docs/reviews/claude-work-review_2026.12.02.md`.
