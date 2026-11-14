// Public planner API, shared by the game and the MCP server.
export { buildMazeIndex, positionToXY } from "./maze-index";
export type { MazeIndex, Incidence, IndexedCorridor } from "./maze-index";
export { planRoute } from "./plan-route";
export { planFlee } from "./plan-flee";
export { pathLength } from "./path-length";
export { distancesFrom } from "./distances";
export type { Vec, Position, Traversal, Plan, PlannerError, Result } from "./types";
