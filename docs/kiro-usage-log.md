# Kiro usage log

One entry per use of Kiro. Records which Kiro surface and feature was used, what it did, and the evidence. Every hand edit to a Kiro-written file is listed too. This log becomes the hackathon write-up.

| Date (PT) | Surface | Feature | What it did | Evidence |
|---|---|---|---|---|
| 2026-11-13 | — (Claude, chat) | Steering | Six steering files written by Forest/Claude: product, ip-rules, tech, structure, quality, feedback-loop | `.kiro/steering/*.md` |
| 2026-11-13 | IDE, Spec (requirements-first → Quick Spec) | Specs | `maze-core` requirements drafted from `docs/spec-inputs/maze-core_input_2026.11.13.1742.md`; Claude review sent 11 corrections in one message; Kiro revised; approved by Forest (via Claude) | `.kiro/specs/maze-core/requirements.md`; 7.62 + 3.38 credits |
| 2026-11-13 | IDE, second chat session | Hooks, custom agent | Wrote post-task-tests, shell-guard, usage-log-guard, ip-guard hooks and `playtest-reviewer` agent; Kiro's built-in migration converted hooks to the new `.json` format; cleanup narrowed matchers, left usage-log-guard disabled (credit cost) | `.kiro/hooks/*.json`, `.kiro/agents/playtest-reviewer.json`; 0.66 + 0.68 credits |
| 2026-11-13 | — (Forest) | Steering | Decisions: puppy is Woody; neighbourhoods are stages with per-neighbourhood high scores; Gaslamp is the default stage | `.kiro/steering/product.md` |
| 2026-11-13 | IDE, Quick Spec | Specs | `maze-core` requirements amended (Neighbourhood_ID, open questions resolved), then design and tasks generated; MVP task option with all property tests and the stats script required (2 optional tasks) | `.kiro/specs/maze-core/{requirements,design,tasks}.md`; design bbox ≈ 601 m × 599 m checked independently by Claude |
| 2026-11-13 | IDE, third chat session (Quick Spec) | Specs | `game-loop` spec requested from `docs/spec-inputs/game-loop_input_2026.11.13.1801.md`; queued behind maze-core (one agent runs at a time per window) | `.kiro/specs/game-loop/` |
| 2026-11-13 | IDE, Quick Spec | Specs | `game-loop` requirements (18 reqs) → Claude review answered 9 open questions for Forest + 1 fix (pre-aim during countdown) → design (Woody_Speed formula, provisional 54 m/s, confirmed after maze-core stats) → tasks (15 groups, all required, 28 properties). Kiro asked 3 clarifying questions: stage-clear auto-continue 3 s; save high score whenever passed; power-up restarts 8 s timer | `.kiro/specs/game-loop/{requirements,design,tasks}.md` |
| 2026-11-13 | IDE, game-loop session | Specs (guard rule) | Kiro tried a PowerShell script to rewrite requirement numbers in design.md/tasks.md; Claude denied it (tech.md rule) and asked for editor edits; Kiro re-checked and found no fix needed. Claude's independent check: maze-core 463 refs / 151 criteria, game-loop 580 refs / 212 criteria, 0 broken | chat transcript; check script output |
| 2026-11-13 | IDE | Hooks, steering | Window reloaded: ip-guard, post-task-tests, shell-guard active; usage-log-guard disabled; six workspace steering files listed | Kiro panel |
| 2026-11-13 | — (Claude, Kiro terminal) | Repo | Private GitHub repo `adarshpuri20/kiroween-game` created with `gh`; `git init -b main`; MIT LICENSE, .gitignore, README (OSM attribution, pre-existing code: none) | `gh repo view` → visibility PRIVATE |
| 2026-11-13 | IDE, maze-core session | Specs | Refinement: generator works on any Preset_File (Gaslamp = shipped default stage); fetch script takes --name/--bbox; stats script takes a preset path; Req 15.1 requires ≥ Min_Junctions | `.kiro/specs/maze-core/*` |
| 2026-11-13 | IDE, orchestrator ("Run all required tasks") | Spec task execution, hooks | maze-core groups 1–3 built by Kiro; post-task-tests hook ran after each task; shell-guard allowed `npm install` | Independent check by Claude on a separate Linux VM: 63/63 tests pass, `tsc --noEmit` exit 0, no Math.random/Date in `/maze`. **Finding:** `npm ci` fails on Linux — Windows-made lock file lacks `@emnapi/core`, `@emnapi/runtime` (2.0.0-beta.2); must fix before hosting |
| 2026-11-13 | — (Claude) | Repo | Added `.gitattributes` (`* text=auto eol=lf`) so files keep LF on Windows; Forest approved. Lock-file fix scheduled after maze-core finishes (before game-loop adds Vite) | `.gitattributes` |
| 2026-11-13 | — (Forest, Claude) | Steering | Forest's rule: platform independent via containers and env. Added "Platform independence" to `tech.md`; wrote `docs/spec-inputs/dev-env_input_2026.11.13.1958.md` for a `dev-env` spec to run after maze-core | `.kiro/steering/tech.md` |
| 2026-11-13 | IDE, orchestrator | Spec task execution, hooks | maze-core groups 1–12 done (52 tasks). Real Gaslamp maze: 38 junctions, 60 corridors, 6,049.6 m, 475 treats. shell-guard hook blocked a command using `2>&1`; Kiro re-ran it as two commands | Independent Linux check: 298/298 tests in 33 files, `tsc` exit 0, no clock/random in `/maze`, no protected names. Commit `59dc0d6` (private) |
| 2026-11-13 | IDE, orchestrator | Spec task execution | **maze-core complete**: 80/80 required tasks (2 optional skipped) | Independent Linux check: 361/361 tests in 52 files, `tsc` exit 0, `npm run stats` identical to Windows (38 junctions, 60 corridors, 6,049.6 m, 475 treats). Woody_Speed fixed at 50 m/s (151 s clear) in the game-loop input note |

## Hand edits to Kiro-written files

| Date (PT) | File | Edit | Why |
|---|---|---|---|
