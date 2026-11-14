import { describe, expect, it } from "vitest";
import { createMcpClient, parseMonsterPlan, type PlanMoveInput } from "../../../game/agents/mcp-client";
import type { MonsterPlan } from "../../../planner/monster-types";

const PLAN: MonsterPlan = {
  plan: {
    steps: [{ corridorId: "c1", fromDistance: 0, toDistance: 12.5, fromJunction: 1, toJunction: null }],
    length: 12.5,
  },
  destination: { kind: "corridor", corridorId: "c1", distance: 12.5 },
  mode: "normal",
  charging: false,
  intentKind: "following",
  intent: "following Woody's scent",
};

const view = (name: "wolfy" | "drac") => ({
  name,
  pos: { kind: "junction" as const, junctionId: 1 },
  mode: "normal" as const,
  charging: false,
  last: null,
  released: true,
});

function input(monster: "wolfy" | "drac" = "wolfy"): PlanMoveInput {
  const self = view(monster);
  return {
    monster,
    self,
    snapshot: {
      neighbourhoodId: "gaslamp",
      seed: 1,
      beatIndex: 3,
      woody: { pos: self.pos, dir: 1, heading: { x: 1, y: 0 } },
      trail: [],
      monsters: [self],
      params: { chargeRange: 120, chargeStopRange: 180, lookAhead: 60, trailReach: 8, wanderEpochBeats: 6 },
    },
  };
}

const okBody = (payload: unknown) => ({
  jsonrpc: "2.0",
  id: 1,
  result: { content: [{ type: "text", text: JSON.stringify(payload) }], structuredContent: payload },
});
const reply = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

/** A fetch that never answers on its own but honours the abort signal. */
const hangingFetch: typeof fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  });

describe("mcp-client", () => {
  it("posts a tools/call request and returns the plan", async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const fetchFn: typeof fetch = (url, init) => {
      seen = { url: String(url), init: init ?? {} };
      return reply(okBody(PLAN));
    };
    const client = createMcpClient({ url: "http://x/mcp", fetchFn });
    expect(await client.planMove(input(), 150)).toEqual(PLAN);
    expect(seen!.url).toBe("http://x/mcp");
    const headers = seen!.init.headers as Record<string, string>;
    expect(headers["content-type"]).toBe("application/json");
    expect(headers.accept).toBe("application/json, text/event-stream");
    const body = JSON.parse(String(seen!.init.body));
    expect(body.method).toBe("tools/call");
    expect(body.params.name).toBe("plan_move");
    expect(body.params.arguments.monster).toBe("wolfy");
  });

  it("falls back to the JSON text block when structuredContent is absent", async () => {
    const fetchFn: typeof fetch = () =>
      reply({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: JSON.stringify(PLAN) }] } });
    expect(await createMcpClient({ url: "u", fetchFn }).planMove(input(), 150)).toEqual(PLAN);
  });

  it("returns null on a network error", async () => {
    const fetchFn: typeof fetch = () => Promise.reject(new TypeError("down"));
    expect(await createMcpClient({ url: "u", fetchFn }).planMove(input(), 150)).toBeNull();
  });

  it("returns null on HTTP 500", async () => {
    const fetchFn: typeof fetch = () => reply(okBody(PLAN), 500);
    expect(await createMcpClient({ url: "u", fetchFn }).planMove(input(), 150)).toBeNull();
  });

  it("returns null on bad JSON", async () => {
    const fetchFn: typeof fetch = () => Promise.resolve(new Response("not json{", { status: 200 }));
    expect(await createMcpClient({ url: "u", fetchFn }).planMove(input(), 150)).toBeNull();
  });

  it("returns null on a tool error result", async () => {
    const fetchFn: typeof fetch = () =>
      reply({ jsonrpc: "2.0", id: 1, result: { isError: true, content: [{ type: "text", text: "bad" }] } });
    expect(await createMcpClient({ url: "u", fetchFn }).planMove(input(), 150)).toBeNull();
  });

  it("returns null on an invalid plan shape", async () => {
    const bad = { ...PLAN, plan: { steps: [{ corridorId: "c1" }], length: 1 } };
    const nan = { ...PLAN, plan: { ...PLAN.plan, length: null } };
    const long = { ...PLAN, intent: "x".repeat(41) };
    for (const payload of [bad, nan, long, { plan: 1 }, "str"]) {
      const fetchFn: typeof fetch = () => reply(okBody(payload));
      expect(await createMcpClient({ url: "u", fetchFn }).planMove(input(), 150)).toBeNull();
    }
    expect(parseMonsterPlan(PLAN)).toEqual(PLAN);
  });

  it("aborts at the deadline and returns null", async () => {
    let aborted = false;
    const fetchFn: typeof fetch = (url, init) => {
      init?.signal?.addEventListener("abort", () => (aborted = true));
      return hangingFetch(url, init);
    };
    const client = createMcpClient({ url: "u", fetchFn });
    expect(await client.planMove(input(), 20)).toBeNull();
    expect(aborted).toBe(true);
  });

  it("refuses a second request for the same monster while one is in flight", async () => {
    let calls = 0;
    let release: (() => void) | undefined;
    const fetchFn: typeof fetch = () => {
      calls++;
      return new Promise((resolve) => {
        release = () => resolve(new Response(JSON.stringify(okBody(PLAN)), { status: 200 }));
      });
    };
    const client = createMcpClient({ url: "u", fetchFn });
    const first = client.planMove(input("wolfy"), 1000);
    expect(await client.planMove(input("wolfy"), 1000)).toBeNull();
    expect(calls).toBe(1);
    release!();
    expect(await first).toEqual(PLAN);
    // free again afterwards, and other monsters are independent
    const again = client.planMove(input("wolfy"), 1000);
    const other = client.planMove(input("drac"), 1000);
    expect(calls).toBe(3);
    release!();
    await Promise.all([again, other]).catch(() => undefined);
  });
});
