# Implementation Plan: start-hint-text

Rules: PowerShell only, with no `&&`. Edit files with the editor tools. Never touch the dev server on 5173. No git commands that change the tree; Claude commits. Every file in `/game` stays at or under 330 lines.

- [x] 1. Test first
  - [x] 1.1 Add `tests/docs/no-map-brand.test.ts`; change the `HOW_TO` expectation in `tests/game/custom-map.test.ts`. Both must fail before the text changes.
    - Checkpoint (2026-12-03 15:55 PT): both new brand tests failed on the old text (2 failed); the changed `HOW_TO` test passed, since the old text already held the example.
    - _Requirements: 3.1, 3.2, 3.3_
- [x] 2. Text
  - [x] 2.1 New `#custom-map-status` text in `game/index.html` and new `HOW_TO` in `game/custom-map.ts`; neutral doc comment. Run `npx vitest run tests/game/custom-map.test.ts tests/docs`.
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 2.2 README line 25.
    - _Requirements: 2.1_
- [x] 3. Kiro index
  - [x] 3.1 `docs/KIRO.md` (23 folders, new row) and a usage-log row. Run `npx vitest run tests/docs`.
    - _Requirements: 4.1, 4.2_
- [x] 4. Checkpoint
  - [x] 4.1 tsc, build, check:bundle; commit and push; check the live start panel in Chrome.
    - Checkpoint (2026-12-03 16:05 PT): tests/docs + custom-map + tests/game: 371 files, 3,009 passed, 2 skipped, 0 failed; tsc clean; build OK; check:bundle 823.9 KB gzip. Live check recorded after the push.
