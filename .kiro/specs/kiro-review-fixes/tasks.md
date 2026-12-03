# Implementation Plan: kiro-review-fixes

Rules: PowerShell only, with no `&&`. Edit files with the editor tools. Never touch the dev server on 5173. Never edit `docs/kiro-usage-log.md`. No git commands that change the tree; Claude commits. Every file in `/game` stays at or under 330 lines.

- [ ] 1. Hint lead (P-1)
  - [ ] 1.1 `turnHintDistance: 150`; add the lead-time test to `tests/game/config.test.ts`; amend the play-feel glossary. Run `npx vitest run tests/game/config.test.ts tests/game/sim/turn-hints.test.ts`.
    - _Requirements: 1.1, 1.2, 1.3_
- [ ] 2. Dead ends (P-2)
  - [ ] 2.1 Write the screen-mode dead-end tests first (they must fail), then move the rule into `chooseOutgoing` and remove it from `chooseInWoodyFrame`. Run `npx vitest run tests/game/sim`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
- [ ] 3. Nudge (P-5)
  - [ ] 3.1 Nudge along the yawed screen-right in `nudgeCamera`.
    - _Requirements: 3.1, 3.2_
- [ ] 4. Castle check (P-6, P-10). Claude, in the browser.
  - [ ] 4.1 Screenshots of Eixample and Manhattan at two sizes, shown to Forest; record his call.
    - _Requirements: 4.1, 4.2_
- [ ] 5. Test gaps (P-8, P-9)
  - [ ] 5.1 Portal-hint check in the turn-hint test; the 2D fallback yaw test.
    - _Requirements: 5.1, 5.2_
- [ ] 6. Report and final check
  - [ ] 6.1 Update the finding statuses in the review report. Run `npm test`, then `npx tsc --noEmit -p .`, then `npm run build`, then `npm run check:bundle`.
    - _Requirements: 6.1_
