# Kiroween 2026 — progress note, 2026-11-13 19:36 PT (supersedes 1838)

**Project folder:** `C:\Kiroween game` · **Repo:** `adarshpuri20/kiroween-game`, **PRIVATE**, branch `main`.

## Since 18:38
- Forest accepted all: build maze-core, allow read-only commands, create repo + license.
- Repo created with `gh` (private), MIT LICENSE, `.gitignore`, README (OSM attribution; pre-existing code: none). Commits: `302d4ea` kickoff, `a4b8cf0` maze-core checkpoint 3.
- Spec refinement before code: maze-core generator works on any preset; fetch script takes `--name/--bbox`; stats takes a preset path; Gaslamp build must reach Min_Junctions. 0 broken requirement references after the change.
- Kiro has no trusted-commands setting in this version; "Approve for me" auto-approved npm/test commands, shell-guard hook checked each one.
- maze-core build running ("Run all required tasks"). Groups 1–4.2 done. Independent Linux check at checkpoint 3: 63/63 tests, typecheck clean.
- Overpass returned 502 on first fetch; one retry approved (fallback: overpass.kumi.systems). Gaslamp preset fetched 03:34Z: 363 ways, 927 nodes, 263 KB.

## Findings to fix
1. `npm ci` fails on Linux: Windows-made lock file lacks `@emnapi/core`, `@emnapi/runtime`. Must fix before hosting (ship spec).
2. Git warns LF→CRLF on Windows. Add `.gitattributes` (`* text=auto eol=lf`) so generated JSON stays byte-identical across machines.

## Next
1. Finish maze-core build; commit at checkpoints; independent check each time.
2. `npm run stats` → confirm Woody_Speed for game-loop.
3. Build game-loop; Forest plays the first round.
