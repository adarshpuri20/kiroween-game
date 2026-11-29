import { createServer } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { HEALTH_PATH, startHttpServer } from "../../mcp-server/http";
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

async function baseUrl(): Promise<string> {
  const port = await freePort();
  const result = await startHttpServer({ MCP_PORT: String(port) });
  if (!result.ok) throw new Error(result.error);
  started.push(result.running);
  return `http://127.0.0.1:${result.running.port}`;
}

afterEach(async () => {
  await Promise.all(started.splice(0).map((s) => s.close()));
});

describe("GET /health", () => {
  it("uses the /health path", () => {
    expect(HEALTH_PATH).toBe("/health");
  });

  it("answers 200 with the status body", async () => {
    const base = await baseUrl();
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.text()).toBe('{"status":"ok"}');
  });

  it("sends the allowed origin header, and none for another origin", async () => {
    const base = await baseUrl();
    const allowed = await fetch(`${base}/health`, { headers: { origin: ORIGIN } });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const other = await fetch(`${base}/health`, { headers: { origin: "http://evil.example" } });
    expect(other.status).toBe(200);
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("answers OPTIONS with 204 for the allowed origin and 405 otherwise", async () => {
    const base = await baseUrl();
    const ok = await fetch(`${base}/health`, { method: "OPTIONS", headers: { origin: ORIGIN } });
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-methods")).toContain("GET");
    const refused = await fetch(`${base}/health`, { method: "OPTIONS" });
    expect(refused.status).toBe(405);
    expect(refused.headers.get("allow")).toBe("GET, OPTIONS");
  });

  it("answers POST with 405 and an Allow header", async () => {
    const base = await baseUrl();
    const res = await fetch(`${base}/health`, { method: "POST" });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, OPTIONS");
  });

  it("leaves /mcp working", async () => {
    const base = await baseUrl();
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "list_monsters", arguments: {} },
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { id: number };
    expect(body.id).toBe(1);
  });
});
