// Feature: game-street-names-fix, task 3.3: createApp wiring and badge integration (Requirements 2.2, 2.3, 3.7).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, type AppDeps } from "../../game/app";
import type { McpClient } from "../../game/agents/mcp-client";
import type { Renderer } from "../../game/render/renderer";
import { SHELL_IDS } from "../../game/ui/shell";
import type { ElementLike } from "../../game/ui/shell";
import { gaslampAvailable } from "../support/gaslamp";
import { serverPlan, setup } from "../support/street-names-setup";

const captured = vi.hoisted(() => ({ labels: [] as unknown[] }));
vi.mock("../../game/agents/coordinator", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../game/agents/coordinator")>();
  return {
    ...actual,
    createCoordinator: (deps: Parameters<typeof actual.createCoordinator>[0]) => {
      captured.labels.push(deps.labels);
      return actual.createCoordinator(deps);
    },
  };
});

class FakeElement implements ElementLike {
  hidden = false;
  textContent: string | null = "";
  className = "";
  value = "";
  checked = false;
  children: FakeElement[] = [];
  focus(): void {}
  setAttribute(): void {}
  appendChild(child: ElementLike): void {
    this.children.push(child as FakeElement);
  }
  addEventListener(): void {}
}

type Harness = { app: NonNullable<ReturnType<typeof createApp>>; badge: FakeElement; frame: (n: number) => Promise<void> };

function harness(client: McpClient | null): Harness {
  const els: Record<string, FakeElement> = {};
  for (const id of [...Object.values(SHELL_IDS), "attribution", "reduce-motion"]) els[id] = new FakeElement();
  const renderer: Renderer = {
    size: { width: 800, height: 600 },
    dpr: 1,
    draw: () => undefined,
    resize: () => undefined,
    monsterAnchors: () => [],
  };
  const storage = new Map<string, string>();
  let callback: ((ts: number) => void) | null = null;
  let ts = 0;
  const deps: AppDeps = {
    doc: {
      documentElement: { classList: { toggle: () => undefined } },
      getElementById: (id) => els[id] ?? null,
      createElement: () => new FakeElement(),
    },
    eventTarget: { addEventListener: () => undefined, removeEventListener: () => undefined },
    getStorage: () => ({ getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v) }),
    scheduler: {
      request: (cb) => {
        callback = cb;
        return 1;
      },
      cancel: () => {
        callback = null;
      },
    },
    ctx2d: { clearRect: () => undefined } as unknown as CanvasRenderingContext2D,
    measure: () => ({ cssWidth: 960, cssHeight: 640, dpr: 1 }),
    makeRenderer: () => renderer,
    agents: { client, now: () => 0, isDev: false, warn: () => undefined },
    mcpUrlSet: client !== null,
  };
  const app = createApp(deps)!;
  const frame = async (n: number): Promise<void> => {
    for (let i = 0; i < n; i++) {
      ts += 1000 / 60;
      callback?.(ts);
      for (let k = 0; k < 8; k++) await Promise.resolve();
    }
  };
  return { app, badge: els[SHELL_IDS.badge]!, frame };
}

const serverClient: McpClient = {
  planMove: (input) => Promise.resolve(serverPlan({ world: input.snapshot, name: input.monster })),
};

afterEach(() => vi.restoreAllMocks());

describe("createApp on Gaslamp", () => {
  it.skipIf(!gaslampAvailable || setup === null)("passes non-empty labels to the coordinator", () => {
    const h = harness(null);
    captured.labels.length = 0;
    h.app.startRound();
    expect(h.app.getAppState().screen).toBe("running");
    const labels = captured.labels[0] as Map<number, string>;
    expect(labels.size).toBeGreaterThan(0);
    h.app.dispose();
  });

  it.skipIf(!gaslampAvailable || setup === null)("badge reads Agents: MCP with a server returning the server-built plans", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const h = harness(serverClient);
    h.app.startRound();
    await h.frame(60 * 14);
    expect(h.badge.textContent).toBe("Agents: MCP");
    expect(error).not.toHaveBeenCalled();
    h.app.dispose();
  });

  it.skipIf(!gaslampAvailable || setup === null)("badge reads Agents: local without a client, with no console errors", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const h = harness(null);
    h.app.startRound();
    await h.frame(60 * 14);
    expect(h.badge.textContent).toBe("Agents: local");
    expect(error).not.toHaveBeenCalled();
    h.app.dispose();
  });
});
