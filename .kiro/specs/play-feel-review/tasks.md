# Implementation Plan: play-feel-review

## Overview

Two tasks, in order. 50 credits in total, so be brief: no extra summaries, no re-reading files you have already read.

Rules for every task:
- PowerShell only. Run commands one per call, or chain them with `;`. Never use `&&`.
- Edit files with the editor tools. No `Set-Content`, `echo >` or scripts that write files.
- Never start, stop or touch the Vite dev server on port 5173.
- Never edit `docs/kiro-usage-log.md`.
- Do not run git commands that change history or the working tree (no commit, reset, checkout or stash). Claude commits.

## Tasks

- [x] 1. One name everywhere
  - [ ] 1.1 Rename the Product name to "Woody's Haunted Run", and package, container or Docker names to `woodys-haunted-run`, in every Living document listed in the design, including `.devcontainer/devcontainer.json`. Add the note line to `docs/dev-env-checks.md`. Add the row for this spec to `docs/KIRO.md`. Extend `tests/docs/game-name.test.ts` as in Requirement 1.5, then run `npx vitest run tests/docs`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.5_

- [ ] 2. Review Claude's commit 31f7911 (read-only)
  - [-] 2.1 Review the areas in Requirement 2.2 and write `docs/reviews/play-feel-review_2026.12.03.md` (findings P-1 onward, with a count by severity at the end). No source or test edits.
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
