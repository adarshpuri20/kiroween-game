// Server factory: registers the three tools on an SDK McpServer. Transport-free.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createPresetSource } from "./presets";
import {
  describeMaze,
  describeMazeInput,
  listMonsters,
  listMonstersInput,
  planMove,
  planMoveInput,
} from "./tools";
import type { ToolDeps } from "./tools";

export const SERVER_NAME = "monster-agents";
export const SERVER_VERSION = "1.0.0";

export function createServer(deps: ToolDeps = { presets: createPresetSource() }): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  server.registerTool(
    "list_monsters",
    { description: "List the four monsters with their personality.", inputSchema: listMonstersInput },
    () => listMonsters(),
  );
  server.registerTool(
    "plan_move",
    {
      description:
        "Plan one monster's route from a world snapshot. Same planner as the game. A step may use a map-edge wrap link; its corridorId then starts with 'portal:'.",
      inputSchema: planMoveInput,
    },
    (args) => planMove(args, deps),
  );
  server.registerTool(
    "describe_maze",
    {
      description:
        "Junction count, corridor count and street names of a cached neighbourhood, plus its map-edge wrap links (portals, portalLinks) and generatorVersion.",
      inputSchema: describeMazeInput,
    },
    (args) => describeMaze(args, deps),
  );
  return server;
}
