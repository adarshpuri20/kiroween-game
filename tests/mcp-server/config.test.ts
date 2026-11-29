import { describe, expect, it } from "vitest";
import {
  DEFAULT_HOST,
  DEFAULT_ORIGIN,
  DEFAULT_PORT,
  parseHost,
  parseOrigin,
  parsePort,
  readConfig,
} from "../../mcp-server/config";
import { corsHeaders } from "../../mcp-server/cors";

describe("mcp-server config", () => {
  it("uses the documented defaults", () => {
    expect(DEFAULT_PORT).toBe(8787);
    expect(DEFAULT_HOST).toBe("127.0.0.1");
    expect(DEFAULT_ORIGIN).toBe("http://localhost:5173");
    expect(readConfig({})).toEqual({
      ok: true,
      port: 8787,
      host: "127.0.0.1",
      origin: "http://localhost:5173",
    });
  });

  it("honours MCP_HOST and treats an empty host as the default", () => {
    expect(parseHost("0.0.0.0")).toBe("0.0.0.0");
    expect(readConfig({ MCP_HOST: "0.0.0.0" })).toMatchObject({ host: "0.0.0.0" });
    expect(parseHost("")).toBe("127.0.0.1");
    expect(parseHost(undefined)).toBe("127.0.0.1");
  });

  it("reads port and origin overrides", () => {
    expect(parsePort("1")).toEqual({ ok: true, port: 1 });
    expect(parsePort("65535")).toEqual({ ok: true, port: 65535 });
    expect(parseOrigin("https://example.test")).toBe("https://example.test");
    expect(parseOrigin("")).toBe(DEFAULT_ORIGIN);
  });

  it.each(["0", "65536", "abc", "80.5", ""])("rejects port %j", (value) => {
    expect(parsePort(value).ok).toBe(false);
    expect(readConfig({ MCP_PORT: value }).ok).toBe(false);
  });
});

describe("corsHeaders", () => {
  it("adds headers only for the allowed origin", () => {
    const allowed = "http://localhost:5173";
    const h = corsHeaders(allowed, allowed);
    expect(h["Access-Control-Allow-Origin"]).toBe(allowed);
    expect(h["Access-Control-Allow-Methods"]).toBe("GET, POST, OPTIONS");
    expect(corsHeaders("http://evil.test", allowed)).toEqual({});
    expect(corsHeaders(undefined, allowed)).toEqual({});
  });
});
