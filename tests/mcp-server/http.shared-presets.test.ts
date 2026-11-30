import { createServer } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { startHttpServer } from "../../mcp-server/http";
import type { RunningHttpServer } from "../../mcp-server/http";
import { createPresetSource } from "../../mcp-server/presets";
import type { LoadedPreset, PresetSource } from "../../mcp-server/presets";

// The HTTP entry creates one McpServer per request (stateless transport). The preset cache must not be per request:
// rebuilding the maze for every plan_move made the free Render host miss the plan deadline.

const GASLAMP_ID = "gaslamp:32.70900:-117.16370:32.71440:-117.15730";
const started: RunningHttpServer[] = [];

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const port = (probe.address() as { port: number }).port;
      probe.close(() => resolve(port));
    });
  });
}

function describeMazeCall(id: number) {
  return {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name: "describe_maze", arguments: { neighbourhoodId: GASLAMP_ID } },
    }),
  };
}

afterEach(async () => {
  await Promise.all(started.splice(0).map((s) => s.close()));
});

describe("HTTP entry shares one preset source across requests", () => {
  it("serves every request from the same ToolDeps, so the built maze is reused", async () => {
    const real = createPresetSource();
    const results: (LoadedPreset | null)[] = [];
    const presets: PresetSource = {
      get(neighbourhoodId) {
        const r = real.get(neighbourhoodId);
        results.push(r);
        return r;
      },
    };
    const port = await freePort();
    const result = await startHttpServer({ MCP_PORT: String(port) }, { presets });
    if (!result.ok) throw new Error(result.error);
    started.push(result.running);

    for (const id of [1, 2, 3]) {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, describeMazeCall(id));
      expect(res.status).toBe(200);
      const body = (await res.json()) as { result: { isError?: boolean } };
      expect(body.result.isError ?? false).toBe(false);
    }

    expect(results).toHaveLength(3);
    expect(results[0]).not.toBeNull();
    // Same object each time: the cache inside the shared source built the maze once.
    expect(results[1]).toBe(results[0]);
    expect(results[2]).toBe(results[0]);
  });
});
