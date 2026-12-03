# Implementation Plan: claude-code-pass-fixes (written after the code)

- [x] 1. Sound
  - [x] 1.1 Keep the listeners for the session, resume on any gesture while not running, skip `play` while suspended. Tests: a later suspend resumes on the next gesture; nothing plays while suspended; the listeners come off on dispose.
    - _Requirements: 1.1, 1.2_
- [x] 2. Portal hints
  - [x] 2.1 `hintPoint` for portal streets, with a test.
    - _Requirements: 2.1_
- [x] 3. Docs
  - [x] 3.1 "As built" in the play-feel design, the amended Requirement 1.2, the README.
    - _Requirements: 3.1, 3.2_
- [x] 4. Checks
  - [x] 4.1 Full suite (498 files, 3,802 passed), tsc, build and check:bundle passed; pushed as `3d6deb0`.
