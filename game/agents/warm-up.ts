// Wakes the public MCP server (a free Space may be asleep) with one GET /health at boot. Never throws, never logs.

export const WARM_UP_TIMEOUT_MS = 10_000;

export type WarmUpResult = "ok" | "http-error" | "network-error" | "timeout" | "skipped";

/** `https://h/x/mcp?a=1` gives `https://h/health`; empty, blank, invalid or non-http input gives null. */
export function healthUrlFor(mcpUrl: string | undefined): string | null {
  const raw = mcpUrl?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return `${url.origin}/health`;
  } catch {
    return null;
  }
}

export async function warmUp(args: {
  mcpUrl: string | undefined;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  setTimer?: typeof setTimeout;
  clearTimer?: typeof clearTimeout;
}): Promise<WarmUpResult> {
  const url = healthUrlFor(args.mcpUrl);
  if (url === null) return "skipped";
  const fetchFn = args.fetchFn ?? globalThis.fetch.bind(globalThis);
  const setTimer = args.setTimer ?? setTimeout;
  const clearTimer = args.clearTimer ?? clearTimeout;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimer(() => {
    timedOut = true;
    controller.abort();
  }, args.timeoutMs ?? WARM_UP_TIMEOUT_MS);
  try {
    const response = await fetchFn(url, { method: "GET", signal: controller.signal });
    return response.status === 200 ? "ok" : "http-error";
  } catch {
    return timedOut ? "timeout" : "network-error";
  } finally {
    clearTimer(timer);
  }
}
