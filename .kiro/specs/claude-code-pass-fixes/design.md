# Design: claude-code-pass-fixes (written after the code)

- **Sound** (`game/audio/audio-engine.ts`): the gesture listeners stay for the whole session (they come off in `dispose`). `unlock` creates the context once, and on any gesture while the state is not "running" it calls `resume()`. `play` returns early while the state is "suspended" or "interrupted".
- **Portal hints** (`game/sim/turn-hints.ts`): `hintPoint(ctx, junctionId, inc)`. For a street with no corridor in the index (a portal), the hint goes to the junction position plus `HINT_OFFSET_M` × the street's heading.
- **Docs:** an "As built" section in `.kiro/specs/play-feel/design.md`, Requirement 1.2 amended in `.kiro/specs/play-feel/requirements.md`, and the README steering paragraph.
