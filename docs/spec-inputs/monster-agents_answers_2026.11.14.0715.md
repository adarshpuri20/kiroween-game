# Answers to the `monster-agents` open questions

Answered by Claude on 2026-11-14 at 07:15 PT, under Forest's standing "approve for me". Items marked **(confirmed by Forest 2026-11-14 12:25)** are provisional and go ahead as written; Forest can overrule them later with a local change.

1. **Street names:** add a pure lookup derived from the preset's OSM `name` tags. It is shared by the browser and the server, and it is not in `maze-core`. A junction label is "A & B" (two distinct street names, sorted alphabetically); "A" when there is only one; otherwise "the next junction". Intents use the labels. This is the demo moment ("cutting you off at 5th Ave & Market St").
2. **IP, Franky and Drac (confirmed by Forest 2026-11-14 12:25):**
   - **Franky:** no green skin, no neck bolts and no flat-top head. Make him a patchwork figure with visible stitch seams, mismatched limb blocks and a small glowing spark at the chest, in electric blue.
   - **Drac:** the cape is fine, because it is a folklore element. Do not use a widow's peak hairline or a stand-up film collar. Use a hooded cape and a pale face.
   - **Mummie:** bandage wraps are folklore and are fine.
   - Record the review in design.md.
3. **Release clock:** use the provisional reading. It starts at the end of the Grace_Period, so Wolfy leaves at once and the others follow at 2 s intervals.
4. **Mode after a catch:** use the provisional reading. A caught monster is released in normal mode unless a new Power_Up was taken after the catch.
5. **Frightened catch and normal catch in one Tick:** use the provisional reading. A Tick with a frightened catch costs no life.
6. **Off-beat plans:** use the provisional reading. Use the Local_Plan from the current state at once, with no server call.
7. **Where a plan from S_k starts:** design picks a deterministic join. Recommended: plan from the monster's predicted position at Beat k+1, meaning S_k advanced along the monster's current plan by one Beat of travel. The game then applies the plan at that point. If the monster's actual position differs (because of a mode change), recompute the Local_Plan at once.
8. **Badge with mixed sources:** use the provisional reading. It shows MCP only when every plan applied at the last Beat came from the server.
9. **Personality numbers:** design proposes them and Claude reviews them. Suggested starting values:
   - Trail: 8 points sampled every 0.25 s, targeting the oldest point still ahead on the path.
   - Drac: looks ahead to Woody's next junction, or 60 m along his heading if that is closer.
   - Charge_Boost: 1.1× (changed from 1.25× after Kiro showed that 1.25× makes Franky faster than Woody; at 1.1× he tops out at 49.5 m/s against Woody's 50).
   - Franky: keeps charging until Woody is more than 1.5 × Charge_Range away, as hysteresis.
   - Mummie: "farthest" means the greatest distance from the nearest other monster.
10. **Colours:**
    - Wolfy: red `#e04848` (existing).
    - Drac: violet `#a35cff`.
    - Mummie: sand yellow `#e8c547`.
    - Franky: electric blue `#3f7bff`.
    - Woody `#fff1d6` and frightened `#7fe0d0` stay.
    - Design must check that each pair differs clearly. If a pair is too close, it adjusts within the same hue family.
11. **Console with the server down:** the bar excludes the browser's own failed-`fetch` network lines. Application code logs nothing else at error level.
12. **Bind address:** bind to `127.0.0.1` by default. Add the optional `MCP_HOST` and list it in `.env.example`.
13. **Server role (confirmed by Forest 2026-11-14 12:25):**
    - When `VITE_MCP_URL` is set and the reply arrives before the deadline, the server plan is the plan that is applied.
    - The local plan is computed from the same snapshot only to verify it and as the offline fallback. A mismatch is a bug: it is logged with `console.warn` in dev builds and the local plan is used.
    - Pitch wording: "the monsters plan through an MCP server, and the same planner runs locally as a verified offline fallback, so the game is deterministic and works offline."
14. **Bubbles:** 40-character limit. A bubble shows when the destination changes, not on every Beat.
15. **Frame budget:** stay within 40 draw calls and 120,000 triangles by merging or instancing. Raising the budget is Forest's decision, so stop and report if it can't fit.
16. **Frightened speed:** all four monsters share 0.5 × Woody_Speed.
