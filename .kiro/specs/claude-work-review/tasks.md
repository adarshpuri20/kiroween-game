# Implementation Plan: claude-work-review

## Overview

Review and fix pass over Claude's direct changes (see requirements.md). Every fix carries its own test. Each task ends with `npm test` green.

Rules for every task:
- PowerShell only. Run commands one per call or chain with `;`. Never use `&&`.
- Edit files with the editor tools. No `Set-Content`, `echo >` or scripts that write source files.
- Never stop the Vite dev server on port 5173.
- Never edit `docs/kiro-usage-log.md`.
- No `Math.random`, `Date.now`, `new Date` or `performance.now` in `/game/sim`, `/planner` or `/mcp-server` plan code.
- Every file in `/game` and `/planner` stays at or under 330 lines.
- The only git commands allowed are the two in task 1.1. Claude commits.

## Tasks

- [x] 1. Set up
  - [x] 1.1 Run `git fetch origin`, then `git reset --hard origin/main`, then `git status --short`, then `git log --oneline -1`; confirm HEAD is `822624a` or later
    - _Requirements: 1.1_
  - [x] 1.2 Check port 5173 with `Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue`; only if nothing is listening, start `npm run dev` in a new background terminal and leave it running
    - _Requirements: 1.2_

- [x] 2. Review (read only; no source edits in this task)
  - [x] 2.1 Review `9f11f74`, `eec430b` and `1c08638` (MCP server hosting, preset cache, deadline, seven stages, camera planes); write findings into `docs/reviews/claude-work-review_2026.12.02.md`
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 2.2 Review `942a73c` (loading panel, compact HUD, swipes); add findings
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 2.3 Review `da38e53` (screen compass); add findings
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 2.4 Review `d28e677` and `27f9b08` (custom maps); add findings; run `npm test` and record the result in the report
    - _Requirements: 2.1, 2.2, 2.3_

- [x] 3. Fixes
  - [x] 3.1 Fix every `blocker` and `major` finding, test-first (the new test fails before the fix); update each finding's status in the report
    - _Requirements: 3.1_
  - [x] 3.2 Fix the small, safe `minor` findings; mark the rest `open` with a reason
    - _Requirements: 3.2_
  - [x] 3.3 Dead ends in Woody's view: any buffered arrow turns Woody round at a Dead_End (design section "Dead-end rule"), with the tests named there
    - _Requirements: 4.1, 4.2, 4.3_

- [x] 4. Final check
  - [x] 4.1 Run `npm test`, then `npx tsc --noEmit -p .`, then `npm run build`, then `npm run check:bundle`; all must pass. End the report with a short summary: findings by severity, fixed versus open
    - _Requirements: 3.3_
