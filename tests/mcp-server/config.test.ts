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

  // R-4: trailing slash in MCP_CORS_ORIGIN env var is stripped.
  it("parseOrigin strips a trailing slash from the configured origin", () => {
    expect(parseOrigin("https://adarshpuri20.github.io/")).toBe("https://adarshpuri20.github.io");
    expect(parseOrigin("https://adarshpuri20.github.io")).toBe("https://adarshpuri20.github.io");
    expect(parseOrigin("http://localhost:5173/")).toBe("http://localhost:5173");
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

  // R-2: preflight responses include Access-Control-Max-Age.
  it("includes Access-Control-Max-Age: 86400", () => {
    const allowed = "http://localhost:5173";
    const h = corsHeaders(allowed, allowed);
    expect(h["Access-Control-Max-Age"]).toBe("86400");
  });

  // R-4: a trailing slash on the request origin is tolerated.
  it("accepts a request origin with a trailing slash", () => {
    const allowed = "https://adarshpuri20.github.io";
    const withSlash = "https://adarshpuri20.github.io/";
    const h = corsHeaders(withSlash, allowed);
    expect(h["Access-Control-Allow-Origin"]).toBe(allowed);
  });

  it("still rejects an unrelated origin even if it ends with a slash", () => {
    const allowed = "https://adarshpuri20.github.io";
    expect(corsHeaders("https://evil.example/", allowed)).toEqual({});
  });
});
