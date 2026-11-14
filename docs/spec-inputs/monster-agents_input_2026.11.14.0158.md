# Input note: `monster-agents` spec — the headline of the pitch

**Prepared:** 2026-11-14 01:58 PT by Claude for Kiro. Forest asked for this spec after the first polish cycles (his message 01:53). Defaults below were accepted by Forest at kickoff ("accept all"); anything new is marked as a decision.
**Read with:** `.kiro/steering/*.md` (incl. `look-and-feel.md`), `.kiro/specs/game-loop/{requirements,design}.md`, the current `/planner` and `/game/sim` code.
**Pitch line (product.md):** four monsters, each an AI agent that plans its moves through an MCP server, hunt a puppy through a maze built from your real streets.

## Goal
Add Drac, Mummie and Franky alongside Wolfy, each with its own visible behaviour, and put the planner behind a real **MCP server** that the game (and Kiro during development) can call. The game must stay fully playable offline with the same plans.

## Decisions (fixed for this spec)
1. **Four personalities, all deterministic, all in `/planner`:**
   - **Wolfy — scent tracker:** follows Woody's recent trail (a short history of positions Woody passed), so it chases where Woody *has been*, catching up on long streets.
   - **Drac — interceptor:** targets the junction Woody is heading toward (a short distance ahead along Woody's current direction), so it cuts him off.
   - **Mummie — ambusher:** slow (about 80 % of Wolfy's speed) but plans to the junction that blocks Woody's most likely escape (the junction adjacent to Woody's next junction that is farthest from the other monsters).
   - **Franky — wanderer/charger:** wanders deterministically (seeded, replayable) until within a set path distance of Woody (default 120 m), then charges by shortest path at a short speed boost.
   - All four flee in frightened mode with the existing flee rule.
2. **One planner API**: `planMonster(personality, maze index, monster state, world snapshot) → Plan`, pure and deterministic. The game's local planner and the MCP server call the same function, so plans are identical (property test).
3. **MCP server** in `/mcp-server`, Node + TypeScript, official MCP TypeScript SDK, exact version pin. Transports: **stdio** (for Kiro and local tools) and **Streamable HTTP** (for the browser game). Tools:
   - `list_monsters` → names, personalities, one-line descriptions.
   - `plan_move` → input: monster name, Neighbourhood_ID, monster position/mode, Woody's position/heading/trail, other monsters' positions; output: the plan plus a short `intent` string (e.g. "cutting you off at 5th Ave & Market St").
   - `describe_maze` → junction/corridor counts and street names for a Neighbourhood_ID (from the cached preset).
   The server loads presets with `maze/node.ts` (Node-only); the browser never imports it.
4. **Game ↔ server:** the game calls `plan_move` over Streamable HTTP once per monster per replan beat (1 s), with a deadline (default 150 ms). If the server is unreachable, slow or returns an error, that monster uses the local planner for that beat. A small HUD badge shows **"Agents: MCP"** (green) or **"Agents: local"** (amber). Server URL comes from env (`VITE_MCP_URL`, default unset = local only); add it to `.env.example`.
5. **Visible agency (the demo moment):** each monster shows its current `intent` as a short speech-bubble line for ~1.5 s when its plan changes. Same text from server or local planner.
6. **Den release:** Wolfy leaves at once, then Drac, Mummie and Franky at 2 s intervals (configurable). Frightened mode and den-wait apply per monster.
7. **Scoring (decision):** catching frightened monsters during one power-up scores 200, 400, 800, 1600 in order (genre convention, no IP). Lives and catches otherwise as today, per monster.
8. **Kiro MCP config:** add `.kiro/settings/mcp.json` that starts the server over stdio so Kiro can call `list_monsters` / `plan_move` during development. Log every Kiro use of it in the usage log (Claude does the logging).
9. **No LLM in the game loop.** Intent strings are templated from plan data. (Optional LLM taunts stay out of scope.)

## Must be tested
- Each personality: a scenario test showing its distinct behaviour (tracker follows the trail; interceptor reaches Woody's next junction first on a straight; ambusher blocks the escape junction; wanderer wanders until in range then charges).
- Property: every plan is a valid corridor chain; deterministic; no `Math.random`/clock in `/planner`.
- Property: server `plan_move` output equals the local planner output for the same input (parity).
- Fallback: with the server down or slower than the deadline, the game keeps running and the badge shows "local".
- MCP: an integration test starts the server over stdio, lists tools, calls `plan_move` on the Gaslamp preset.
- Browser-graph test stays green (no `node:` import reachable from `game/main.ts`).
- Four-monster simulation: determinism, catch per monster, escalating frightened scores, staggered release.

## Done when
`npm test`, `npm run typecheck`, `npm run build` pass; `npm run mcp` (stdio) and `npm run mcp:http` start the server; Kiro lists the tools through `.kiro/settings/mcp.json`; Claude plays 2 rounds with the server on (badge green) and 1 round with it off (badge amber), and sees four distinct behaviours.

## Out of scope
Typed addresses (`any-address`), hosting (`ship`), LLM text, new art beyond simple distinct sprites for the three new monsters (the character polish cycle restyles all four).
