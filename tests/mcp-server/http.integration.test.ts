import { createServer } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_PORT } from "../../mcp-server/config";
import { runHttpServer, startHttpServer } from "../../mcp-server/http";
import type { RunningHttpServer } from "../../mcp-server/http";

const ORIGIN = "http://localhost:5173";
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

async function start(extra: Record<string, string> = {}): Promise<RunningHttpServer> {
  const port = await freePort();
  const result = await startHttpServer({ MCP_PORT: String(port), ...extra });
  if (!result.ok) throw new Error(result.error);
  started.push(result.running);
  return result.running;
}

afterEach(async () => {
  await Promise.all(started.splice(0).map((s) => s.close()));
});

// Same request shape the browser client sends.
function toolCall(id: number, name: string, args: unknown, headers: Record<string, string> = {}) {
  return {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  };
}

describe("Streamable HTTP transport", () => {
  it("uses 8787 as the default port", () => {
    expect(DEFAULT_PORT).toBe(8787);
  });

  it("listens on the chosen port and binds 127.0.0.1 by default", async () => {
    const running = await start();
    expect(running.address).toBe("127.0.0.1");
    expect(running.port).toBeGreaterThan(0);
    expect(running.port).not.toBe(5173);
  });

  it("honours an MCP_HOST override", async () => {
    const running = await start({ MCP_HOST: "0.0.0.0" });
    expect(running.address).toBe("0.0.0.0");
  });

  it("answers a browser-shaped tools/call with a JSON body", async () => {
    const running = await start();
    const res = await fetch(
      `http://127.0.0.1:${running.port}/mcp`,
      toolCall(1, "list_monsters", {}, { origin: ORIGIN }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    const body = (await res.json()) as { id: number; result: { content: { text: string }[] } };
    expect(body.id).toBe(1);
    expect(body.result.content.length).toBeGreaterThan(0);
  });

  it("sends the allowed origin header, and none for a refused origin", async () => {
    const running = await start();
    const url = `http://127.0.0.1:${running.port}/mcp`;
    const allowed = await fetch(url, toolCall(1, "list_monsters", {}, { origin: ORIGIN }));
    expect(allowed.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const refused = await fetch(
      url,
      toolCall(2, "list_monsters", {}, { origin: "http://evil.example" }),
    );
    expect(refused.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("answers an allowed preflight with 204, methods, headers and no body", async () => {
    const running = await start();
    const res = await fetch(`http://127.0.0.1:${running.port}/mcp`, {
      method: "OPTIONS",
      headers: { origin: ORIGIN, "access-control-request-method": "POST" },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
    expect(res.headers.get("access-control-allow-headers")).toContain("content-type");
    expect(res.headers.get("access-control-max-age")).toBe("86400"); // R-2
    expect(await res.text()).toBe("");
  });

  it("answers 405 for other methods and refused preflight, 404 for other paths", async () => {
    const running = await start();
    const base = `http://127.0.0.1:${running.port}`;
    expect((await fetch(`${base}/mcp`, { method: "GET" })).status).toBe(405);
    expect((await fetch(`${base}/mcp`, { method: "OPTIONS" })).status).toBe(405);
    expect((await fetch(`${base}/other`, { method: "POST" })).status).toBe(404);
  });

  it("serves two stateless requests without a session", async () => {
    const running = await start();
    const url = `http://127.0.0.1:${running.port}/mcp`;
    const first = await fetch(url, toolCall(1, "list_monsters", {}));
    const second = await fetch(url, toolCall(2, "list_monsters", {}));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.headers.get("mcp-session-id")).toBeNull();
    expect(((await second.json()) as { id: number }).id).toBe(2);
  });

  it("returns an error naming MCP_PORT for an invalid or busy port", async () => {
    const bad = await startHttpServer({ MCP_PORT: "abc" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain("MCP_PORT");
    const running = await start();
    const busy = await startHttpServer({ MCP_PORT: String(running.port) });
    expect(busy.ok).toBe(false);
    if (!busy.ok) expect(busy.error).toContain("MCP_PORT");
  });

  it("exits with code 1 and names MCP_PORT on standard error for a bad or busy port", async () => {
    const codes: number[] = [];
    const lines: string[] = [];
    const io = { stderr: (t: string) => void lines.push(t), exit: (c: number) => void codes.push(c) };
    expect(await runHttpServer({ MCP_PORT: "abc" }, io)).toBeUndefined();
    const running = await start();
    expect(await runHttpServer({ MCP_PORT: String(running.port) }, io)).toBeUndefined();
    expect(codes).toEqual([1, 1]);
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).toContain("MCP_PORT");
  });
});
