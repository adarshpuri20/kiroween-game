# Requirements: play-feel-review

## Introduction

Forest, 2026-12-02 23:30 PT: "first change the name and make sure everywhere in documentation naming is aligned, also change in .devcontainer, then assess the work Claude did."

Kiro ran out of credits at 22:25 PT, and Claude built the `play-feel` spec and finished `claude-work-review` directly (commit `31f7911`). Forest now has 50 Kiro credits. This spec spends them on two things, in order:
1. Make the name **Woody's Haunted Run** consistent in every living document, including `.devcontainer`.
2. Have Kiro review Claude's commit `31f7911`, read-only, and report findings.

Keep it tight: 50 credits.

## Glossary

- **Living document**: a document that describes the project as it is now: the README, `docs/KIRO.md`, `docs/demo-script.md`, `deploy/mcp-space/README.md`, `.kiro/steering/*.md`, and the requirements, design and tasks files of every spec.
- **Historical record**: a dated log of what happened: `docs/dev-env-checks.md`, `docs/kiro-usage-log.md`, any `check-log.md`, `docs/planning/`, `docs/spec-inputs/`, and quotes inside `docs/reviews/`.
- **Product name**: the game's name. The old names are "Woody's maze-chase game", "Woody's maze-chase" and "Woody's Maze Chase", plus the package and container names `woodys-maze-chase`.
- **Genre word**: "maze-chase" used for the kind of game ("a maze-chase game", "the maze-chase genre"). This is not the product name.

## Requirement 1: One name in every living document

1. EVERY Living document SHALL call the game **Woody's Haunted Run**, wherever it uses the Product name.
2. `.devcontainer/devcontainer.json` `name`, and every Docker tag or package name in a Living document, SHALL be `woodys-haunted-run`.
3. Genre words SHALL stay as they are.
4. Historical records SHALL NOT be rewritten. `docs/dev-env-checks.md` SHALL get one note line under its title saying the image was tagged `woodys-maze-chase` when those checks ran, and is now `woodys-haunted-run`.
5. `tests/docs/game-name.test.ts` SHALL also assert:
   - the `.devcontainer` and `package.json` names;
   - that no Living document contains "Woody's maze-chase", "Woody's Maze Chase" or `woodys-maze-chase`.

## Requirement 2: Kiro's review of Claude's commit 31f7911

1. THE review SHALL be read-only: no source or test edits.
2. THE review SHALL cover:
   - the Grid_Yaw camera (`game/sim/grid-yaw.ts`, `game/render3d/camera-yaw.ts`, the camera up vector in `game/render3d/gl-renderer.ts`) and its agreement with the compass;
   - the turn hints (`game/sim/turn-hints.ts`, `game/render/turn-hints-draw.ts`), including the per-frame cost of `turnHints`;
   - the audio unlock (`game/audio/audio-engine.ts`);
   - the Dead_End rule (`game/sim/woody-frame.ts`);
   - the steering default and storage-key change;
   - the 2D fallback rotation;
   - the 330-line limit;
   - the quality of the new tests.
3. EACH finding SHALL have an ID (P-n), a severity (blocker, major, minor or note), the file and line, what is wrong, how it was found, and a recommendation.
4. THE report SHALL be written to `docs/reviews/play-feel-review_2026.12.03.md`, and SHALL end with a count by severity.
5. `docs/KIRO.md` SHALL link this spec folder.
