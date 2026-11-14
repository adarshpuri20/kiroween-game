// Node-only entry for maze-core. These modules import `node:fs`.
// MUST NEVER be imported from browser code (game/, planner/ or anything reachable from game/main.ts).
// Node scripts and tests import from here; browser code uses `./index`.

export { buildMazeFromFile } from "./build-from-file";
export { readPresetText } from "./preset-io";
