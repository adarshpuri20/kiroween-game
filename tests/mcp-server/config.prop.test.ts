import fc from "fast-check";
import { describe, it } from "vitest";
import { DEFAULT_HOST, parseHost, parsePort } from "../../mcp-server/config";
import { corsHeaders } from "../../mcp-server/cors";

// Feature: monster-agents, Property 13: CORS and port parsing
// **Validates: Requirements 8.6, 8.7, 8.9, 8.10, 8.13**
describe("Property 13: CORS and port parsing", () => {
  it("allow-origin header present exactly when origins are equal", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (origin, allowed) => {
        const h = corsHeaders(origin, allowed);
        const has = "Access-Control-Allow-Origin" in h;
        return has === (origin === allowed) && (!has || h["Access-Control-Allow-Origin"] === allowed);
      }),
    );
    fc.assert(
      fc.property(fc.string(), (allowed) => Object.keys(corsHeaders(undefined, allowed)).length === 0),
    );
  });

  it("parsePort accepts exactly decimal integers 1..65535", () => {
    const expected = (s: string): number | undefined => {
      if (!/^[0-9]+$/.test(s)) return undefined;
      const n = Number(s);
      return n >= 1 && n <= 65535 ? n : undefined;
    };
    const inputs = fc.oneof(
      fc.string(),
      fc.integer({ min: -10, max: 70000 }).map(String),
      fc.double().map(String),
    );
    fc.assert(
      fc.property(inputs, (s) => {
        const r = parsePort(s);
        const e = expected(s);
        return e === undefined ? !r.ok : r.ok && r.port === e;
      }),
    );
    fc.assert(fc.property(fc.constant(undefined), () => {
      const r = parsePort(undefined);
      return r.ok && r.port === 8787;
    }));
  });

  it("parseHost defaults when unset or empty, else returns the host", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z0-9.:-]{1,20}$/), (h) => parseHost(h) === h),
    );
    fc.assert(fc.property(fc.constantFrom(undefined, ""), (v) => parseHost(v) === DEFAULT_HOST));
  });
});
