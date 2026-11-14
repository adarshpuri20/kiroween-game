// Public API of maze-core. Internal graph modules are not exported.

export { generateMaze, generateMazeDetailed } from "./generate";
export { serializeMaze } from "./serialize";
export { parseMaze } from "./parse-maze";
export { parsePreset } from "./preset";
export { buildMazeFromFile } from "./build-from-file";
export { neighbourhoodId } from "./neighbourhood-id";
export { DEFAULT_OPTIONS, GENERATOR_VERSION, ATTRIBUTION } from "./options";

export type {
  Bbox,
  Corridor,
  GenerationReport,
  GeneratorOptions,
  Junction,
  Maze,
  OsmExtract,
  OsmNode,
  OsmWay,
  PowerUp,
  Preset,
  Treat,
} from "./types";
export type {
  GenerateError,
  InvalidSeedError,
  MazeTooSmallError,
  ParseError,
  PresetError,
  Result,
} from "./errors";
