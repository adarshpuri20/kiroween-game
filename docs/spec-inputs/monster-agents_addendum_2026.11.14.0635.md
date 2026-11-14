# Addendum: `monster-agents` after the 3D switch

Prepared on 2026-11-14 at 06:35 PT by Claude. Read this together with `monster-agents_input_2026.11.14.0158.md`; where the two differ, this addendum wins. Since that input was written, the game has gained a Three.js renderer (`render-3d`) and the readability pass (`render-3d-readability`). The 2D renderer is now the fallback.

## Rendering the four monsters
1. **3D:** Drac, Mummie and Franky get low-poly models built in code, like Wolfy's. Each has a distinct silhouette and colour (Drac has a cape and pale face; Mummie is bandage-wrapped in pale beige; Franky is green and boxy with neck bolts). Each has glowing eyes and a ground disc in its own colour, using the `render-3d-readability` rules: actor scale and footprint cap measured across the street, at least 28 px (24 px where the cap binds), the frightened disc colour, and the shape cue. Detailed character polish comes later (cycle 3); these models only need to be distinct and readable.
2. **2D fallback:** use simple distinct sprites in the same four colours.
3. **Budget:** at most 40 draw calls and 120,000 triangles on Gaslamp with all four monsters. Use one instanced or merged mesh per model part where needed.

## Intent bubbles and the badge
4. Intent bubbles are HTML elements in the existing HUD layer, anchored to each monster's projected screen position (above its head), with at least 12 px text and a soft border in the monster's colour. A bubble shows for about 1.5 s when that monster's plan changes, and no more than one bubble per monster at a time. With Reduce motion on, bubbles appear and disappear without animation.
5. The **Agents: MCP / Agents: local** badge sits in the HTML HUD band and stays readable at all three test viewports.

## Determinism with a network planner (decision)
6. The simulation never waits on the network and stays deterministic. Plan one beat ahead:
   - At replan beat *k*, the game takes the snapshot S_k. It sends `plan_move(S_k)` to the server and also computes the local plan from S_k.
   - At beat *k+1*, each monster uses the **server plan** if it arrived before the deadline and equals the local plan. Otherwise it uses the local plan, and a mismatch is logged with `console.warn` in dev builds only.
   - Both paths compute from S_k, so the game state is identical whichever source wins, and replays stay deterministic.
   - The badge shows MCP when the last beat's plans came from the server.
7. The deadline is 150 ms by default, measured from the beat. Late replies are dropped.
8. **CORS:** the Streamable HTTP server allows the dev origin (`http://localhost:5173`, configurable by env). This is documented in `.env.example`.

## Tests (in addition to the input)
- An HTML bubble anchor test: projected position, a minimum size, one bubble per monster, and Reduce motion behaviour.
- A plan-ahead determinism test: the same run with the server on, off, and slow (past the deadline) gives an identical game state.
- The 3D actor size and disc tests extended to all four monsters, and the budget test with four monsters.
