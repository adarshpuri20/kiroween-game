// MCP client over fetch: one JSON-RPC `tools/call` to `plan_move`. Never throws; any failure gives null.
// The browser never imports the MCP SDK. Only planner types are imported.
import type { MonsterName, MonsterPlan, MonsterView, WorldSnapshot } from "../../planner/monster-types";
import type { Position, Traversal } from "../../planner/types";

export type PlanMoveInput = { monster: MonsterName; self: MonsterView; snapshot: WorldSnapshot };

export type McpClient = {
  /** Resolves to the validated plan, or null on any failure, refusal or deadline. */
  planMove(input: PlanMoveInput, deadlineMs: number): Promise<MonsterPlan | null>;
};

export type McpClientDeps = { url: string; fetchFn?: typeof fetch };

const INTENT_KINDS: ReadonlySet<string> = new Set([
  "following",
  "cutting",
  "blocking",
  "wandering",
  "charging",
  "fleeing",
]);
const MODES: ReadonlySet<string> = new Set(["normal", "frightened"]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}
function isJunctionRef(v: unknown): boolean {
  return v === null || isNum(v);
}

function isPosition(v: unknown): v is Position {
  if (!isRecord(v)) return false;
  if (v.kind === "junction") return isNum(v.junctionId);
  if (v.kind === "corridor") return typeof v.corridorId === "string" && isNum(v.distance);
  return false;
}

function isTraversal(v: unknown): v is Traversal {
  return (
    isRecord(v) &&
    typeof v.corridorId === "string" &&
    isNum(v.fromDistance) &&
    isNum(v.toDistance) &&
    isJunctionRef(v.fromJunction) &&
    isJunctionRef(v.toJunction)
  );
}

/** Checks the MonsterPlan shape: steps array, finite numbers, intent string. */
export function parseMonsterPlan(v: unknown): MonsterPlan | null {
  if (!isRecord(v) || !isRecord(v.plan)) return null;
  const { steps, length } = v.plan;
  if (!Array.isArray(steps) || !steps.every(isTraversal) || !isNum(length)) return null;
  if (!isPosition(v.destination)) return null;
  if (typeof v.mode !== "string" || !MODES.has(v.mode)) return null;
  if (typeof v.charging !== "boolean") return null;
  if (typeof v.intentKind !== "string" || !INTENT_KINDS.has(v.intentKind)) return null;
  if (typeof v.intent !== "string" || v.intent.length > 40) return null;
  return v as unknown as MonsterPlan;
}

/** Pulls the plan payload from a tools/call result: structuredContent first, else the JSON text block. */
function extractPayload(body: unknown): unknown {
  if (!isRecord(body) || !isRecord(body.result)) return null;
  const result = body.result;
  if (result.isError === true) return null;
  if (result.structuredContent !== undefined) return result.structuredContent;
  const content = result.content;
  if (!Array.isArray(content)) return null;
  for (const block of content) {
    if (isRecord(block) && block.type === "text" && typeof block.text === "string") {
      try {
        return JSON.parse(block.text) as unknown;
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function createMcpClient(deps: McpClientDeps): McpClient {
  const inFlight = new Set<MonsterName>();
  let nextId = 1;

  async function run(input: PlanMoveInput, deadlineMs: number): Promise<MonsterPlan | null> {
    const doFetch = deps.fetchFn ?? globalThis.fetch.bind(globalThis);
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve(null);
      }, Math.max(0, deadlineMs));
    });
    const call = (async (): Promise<MonsterPlan | null> => {
      const res = await doFetch(deps.url, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: nextId++,
          method: "tools/call",
          params: { name: "plan_move", arguments: input },
        }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const body: unknown = await res.json();
      return parseMonsterPlan(extractPayload(body));
    })().catch(() => null);
    try {
      return await Promise.race([call, deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async planMove(input, deadlineMs) {
      if (inFlight.has(input.monster)) return null;
      inFlight.add(input.monster);
      try {
        return await run(input, deadlineMs);
      } catch {
        return null;
      } finally {
        inFlight.delete(input.monster);
      }
    },
  };
}
