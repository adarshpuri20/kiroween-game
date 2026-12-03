---
inclusion: always
---
# Product

**Title:** Woody's Haunted Run (final, chosen by Yanmiao Du on 2026-12-02; it replaced the earlier working titles, recorded in `docs/kiro-usage-log.md`). The puppy is named **Woody**.
**Hackathon:** Kiroween 2026 (Devpost). **Category: Frankenstein** — "Stitch together a chimera of technologies into one app."

## One-line pitch
Four monsters, each an AI agent that plans its moves through an MCP server, hunt a puppy through a maze built from your real streets.

The monster agents lead the pitch. The street maze is not new on its own (Google Maps did a maze-chase on real streets in 2015), so never present it as the main innovation.

## Player
Casual web players and the hackathon judges, on desktop with a keyboard. Touch is a stretch goal.

## Core loop
- The puppy runs through a maze made from real OpenStreetMap streets, eating treats.
- A round lasts about 2–3 minutes; a level ends when all treats are eaten.
- 3 lives. A power-up lets the puppy chase the monsters for about 8 seconds.
- **Neighbourhoods are stages.** When starting a new game the player picks a neighbourhood (the built-in Gaslamp preset, or later any address they type) and the maze is built from it. Each neighbourhood has its own high score, kept in the browser and keyed by the maze's stable neighbourhood ID.
- Gaslamp (Downtown San Diego) is the built-in default stage and the offline fallback.
- Tone: menacing and refined for players 13 and up, no gore (Forest, 2026-11-16).

## Cast (all original designs)
- **Woody**, the puppy.
- **Wolfy** (werewolf): tracks the puppy's scent trail.
- **Drac** (vampire): heads for where the puppy is going.
- **Mummie** (mummy): slow, but cuts the puppy off at junctions.
- **Franky** (Frankenstein's creature): wanders until close, then charges.

## Monster planning
- Deterministic pathfinding behind an MCP server; the game also ships a local copy of the same planner so it works offline / with the server down.
- Monsters replan on a ~1 s beat; the game moves them smoothly between plans.
- No LLM in the game loop. Optional taunt lines with a fixed fallback may come later.

## Build order (one Kiro spec each)
1. `maze-core` 2. `game-loop` 3. `monster-agents` 4. `any-address` 5. `polish` 6. `ship`
