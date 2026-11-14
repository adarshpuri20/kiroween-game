// Feature: monster-agents, task 6.3: stdio transport (Requirements 8.1, 8.2, 8.4, 18.6)
import { spawn } from "node:child_process";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { DEFAULT_PARAMS } from "../support/snapshot-arb";
import { gaslampMaze } from "../support/gaslamp";

const TIMEOUT = 60_000;
const tsxCli = createRequire(import.meta.url).resolve("tsx/cli");
const ARGS = [tsxCli, "mcp-server/stdio.ts"];
const GASLAMP_ID = gaslampMaze?.neighbourhoodId ?? "";

function planInput(): Record<string, unknown> {
  const pos = { kind: "junction", junctionId: gaslampMaze?.junctions[0]?.id ?? 0 };
  const monsters = ["wolfy", "drac", "mummie", "franky"].map((name) => ({
    name,
    pos,
    mode: "normal",
    charging: false,
    last: null,
    released: true,
  }));
  return {
    monster: "wolfy",
    snapshot: {
      neighbourhoodId: GASLAMP_ID,
      seed: 0,
      beatIndex: 0,
      woody: { pos, dir: 1, heading: { x: 0, y: 0 } },
      trail: [],
      monsters,
      params: { ...DEFAULT_PARAMS },
    },
    self: monsters[0],
  };
}

describe("stdio transport", () => {
  let client: Client;
  let transport: StdioClientTransport;

  beforeAll(async () => {
    transport = new StdioClientTransport({ command: process.execPath, args: ARGS, cwd: process.cwd(), stderr: "pipe" });
    client = new Client({ name: "stdio-test", version: "1.0.0" });
    await client.connect(transport);
  }, TIMEOUT);

  afterAll(async () => {
    await client.close();
  }, TIMEOUT);

  it("lists the three tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["describe_maze", "list_monsters", "plan_move"]);
  }, TIMEOUT);

  it("calls list_monsters", async () => {
    const r = await client.callTool({ name: "list_monsters", arguments: {} });
    const list = (r.structuredContent as { monsters: { name: string }[] }).monsters;
    expect(list.map((m) => m.name)).toEqual(["wolfy", "drac", "mummie", "franky"]);
  }, TIMEOUT);

  it("calls plan_move on the Gaslamp preset", async () => {
    const r = await client.callTool({ name: "plan_move", arguments: planInput() });
    expect(r.isError).toBeFalsy();
    const out = r.structuredContent as { intent: string };
    expect(out.intent.length).toBeGreaterThan(0);
  }, TIMEOUT);
});

describe("stdio standard output", () => {
  let child: ChildProcessWithoutNullStreams;
  const lines: string[] = [];
  let buffer = "";

  beforeAll(() => {
    child = spawn(process.execPath, ARGS, { cwd: process.cwd(), stdio: "pipe" });
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      const parts = buffer.split("\n");
      buffer = parts.pop() ?? "";
      lines.push(...parts.filter((l) => l.trim() !== ""));
    });
    child.stderr.resume();
  });

  afterAll(() => {
    child.kill();
  });

  async function waitForLines(count: number): Promise<void> {
    const deadline = Date.now() + 30_000;
    while (lines.length < count && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50));
  }

  it("writes only JSON-RPC lines", async () => {
    const send = (m: unknown) => child.stdin.write(`${JSON.stringify(m)}\n`);
    send({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "raw", version: "1" } },
    });
    await waitForLines(1);
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "plan_move", arguments: planInput() } });
    await waitForLines(3);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    for (const line of lines) {
      const msg = JSON.parse(line) as Record<string, unknown>;
      expect(msg["jsonrpc"]).toBe("2.0");
      expect("result" in msg || "error" in msg || "method" in msg).toBe(true);
    }
  }, TIMEOUT);
});
