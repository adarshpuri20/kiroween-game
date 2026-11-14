---
inclusion: always
---
# Structure

```
/.kiro/            steering, specs, hooks, agents (never gitignored)
/maze/             OSM → maze graph: parsing, simplification, treat & power-up placement
/maze/presets/     cached preset neighbourhoods (derived OSM data, attributed)
/game/             browser game: canvas renderer, input, game loop, UI
/planner/          shared deterministic monster planner (used by game and MCP server)
/mcp-server/       MCP server exposing the planner as tools
/tests/            unit and property-based tests, mirroring the folders above
/docs/             usage log, planning notes, write-up material
```
- One module per concern; no file over ~300 lines.
- Pure functions for maze and planner logic; rendering and I/O stay at the edges.
