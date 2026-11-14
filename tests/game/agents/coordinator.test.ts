import { afterEach, describe, expect, it, vi } from "vitest";
import { createMcpClient } from "../../../game/agents/mcp-client";
import { fakeClient, fakeClock, makeCoordinator, runWithCoordinator } from "../../support/plan-ahead-run";
import { playingRound, releaseCtx } from "../../support/release-maze";

const ctx = releaseCtx();
const TICKS = 60 * 12;
const noEvents = Array.from({ length: TICKS }, () => []);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function run(mode: "correct" | "none" | "slow" | "wrong", isDev = true) {
  const clock = fakeClock();
  const warn = vi.fn<(line: string) => void>();
  const client = fakeClient(mode, ctx, clock);
  const coordinator = makeCoordinator(ctx, client, clock, isDev, warn);
  const result = await runWithCoordinator(ctx, playingRound(ctx, 0), coordinator, noEvents);
  return { ...result, warn, client };
}

const releasedSources = (sources: readonly (string | null)[]) => sources.filter((s) => s !== null);

describe("Coordinator source labels", () => {
  it("reads server for every released monster when the server is correct and in time", async () => {
    const r = await run("correct");
    const last = releasedSources(r.sources[r.sources.length - 1] ?? []);
    expect(last.length).toBeGreaterThan(0);
    expect(last.every((s) => s === "server")).toBe(true);
    expect(r.client.requests.length).toBeGreaterThan(0);
  });

  it("keeps running and reads local when the server returns nothing", async () => {
    const r = await run("none");
    expect(r.states[r.states.length - 1]?.tick).toBe(TICKS);
    const last = releasedSources(r.sources[r.sources.length - 1] ?? []);
    expect(last.length).toBeGreaterThan(0);
    expect(last.every((s) => s === "local")).toBe(true);
  });

  it("keeps running and reads local when the answer is slower than the deadline", async () => {
    const slow = await run("slow");
    const last = releasedSources(slow.sources[slow.sources.length - 1] ?? []);
    expect(last.every((s) => s === "local")).toBe(true);
    expect(slow.warn).not.toHaveBeenCalled();
    const correct = await run("correct");
    expect(slow.states).toEqual(correct.states);
  });
});

describe("Coordinator fallback with the real client", () => {
  it("survives an HTTP 500 response and reads local", async () => {
    const fetchFn = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }) as unknown as Response);
    const clock = fakeClock();
    const coordinator = makeCoordinator(ctx, createMcpClient({ url: "http://x/mcp", fetchFn }), clock, true, vi.fn());
    const r = await runWithCoordinator(ctx, playingRound(ctx, 0), coordinator, noEvents);
    expect(fetchFn).toHaveBeenCalled();
    expect(r.states[r.states.length - 1]?.tick).toBe(TICKS);
    expect(releasedSources(r.sources[r.sources.length - 1] ?? []).every((s) => s === "local")).toBe(true);
  });

  it("calls no console.error with the server down", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchFn = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const clock = fakeClock();
    const coordinator = makeCoordinator(
      ctx,
      createMcpClient({ url: "http://x/mcp", fetchFn: fetchFn as unknown as typeof fetch }),
      clock,
      true,
      (line) => console.warn(line),
    );
    const r = await runWithCoordinator(ctx, playingRound(ctx, 0), coordinator, noEvents);
    expect(r.states[r.states.length - 1]?.tick).toBe(TICKS);
    expect(fetchFn).toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("Coordinator mismatch handling", () => {
  it("replaces a differing in-time server plan with the local plan and warns once per mismatch in Dev", async () => {
    const wrong = await run("wrong");
    const correct = await run("correct");
    expect(wrong.states).toEqual(correct.states);
    expect(wrong.warn).toHaveBeenCalled();
    const lines = wrong.warn.mock.calls.map((c) => c[0]);
    expect(new Set(lines).size).toBe(lines.length);
    expect(lines.every((l) => /^Plan mismatch: (wolfy|drac|mummie|franky) beat \d+$/.test(l))).toBe(true);
    expect(releasedSources(wrong.sources[wrong.sources.length - 1] ?? []).every((s) => s === "local")).toBe(true);
  });

  it("writes no warning in a production build", async () => {
    const r = await run("wrong", false);
    expect(r.warn).not.toHaveBeenCalled();
  });
});

describe("Coordinator without a server URL", () => {
  it("sends no request and reads local", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const coordinator = makeCoordinator(ctx, null, fakeClock(), true, vi.fn());
    const r = await runWithCoordinator(ctx, playingRound(ctx, 0), coordinator, noEvents);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(releasedSources(r.sources[r.sources.length - 1] ?? []).every((s) => s === "local")).toBe(true);
  });
});

describe("Coordinator epochs", () => {
  it("returns no plans off phase 0 or outside the playing Screen", () => {
    const coordinator = makeCoordinator(ctx, null, fakeClock(), false, vi.fn());
    const s = playingRound(ctx, 0);
    expect(coordinator.onTick({ ...s, beat: { index: 3, phase: 5 } })).toBeUndefined();
    expect(coordinator.onTick({ ...s, screen: "paused" })).toBeUndefined();
  });

  it("drops pending plans when resetEpoch changes", () => {
    const coordinator = makeCoordinator(ctx, null, fakeClock(), false, vi.fn());
    const s = { ...playingRound(ctx, 0), monsters: playingRound(ctx, 0).monsters.map((m, i) => (i === 0 ? { ...m, released: true } : m)) };
    coordinator.onTick(s);
    const next = coordinator.onTick({ ...s, beat: { index: 1, phase: 0 } });
    expect(next?.plans.some((p) => p !== null)).toBe(true);
    coordinator.onTick({ ...s, beat: { index: 2, phase: 0 } });
    expect(coordinator.onTick({ ...s, beat: { index: 3, phase: 0 }, resetEpoch: s.resetEpoch + 1 })).toBeUndefined();
  });
});
