// Builds the Junction_Labels for a Stage Maze from the preset names text.
// Same parser and builder as the MCP server, so local and server Intents agree.
// Pure and browser-safe: imports only planner/* and maze types.

import type { Maze } from "../maze/types";
import { buildJunctionLabels, parseNamedWays } from "../planner";
import type { LabelLookup } from "../planner";

/** Empty or malformed text gives an empty map. Never throws. */
export function buildStageLabels(maze: Maze, namesText: string): LabelLookup {
  return buildJunctionLabels(maze, parseNamedWays(namesText));
}
