// A small Chrome DevTools Protocol client on Node's built-in WebSocket and fetch (task 13.3, design.md F5.3).

export type Cdp = {
  send: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  /** Evaluates an expression (awaiting promises) and returns its JSON-able value; throws on a page exception. */
  evaluate: <T = unknown>(expression: string) => Promise<T>;
  close: () => void;
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Connects to the first page target of Chrome's remote-debugging port, retrying while Chrome starts. */
export async function connectCdp(port: number, attempts = 80): Promise<Cdp> {
  let url: string | null = null;
  for (let i = 0; i < attempts && url === null; i++) {
    try {
      const list = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      url = list.find((p) => p.type === "page")?.webSocketDebuggerUrl ?? null;
    } catch { /* Chrome is not up yet */ }
    if (url === null) await sleep(250);
  }
  if (url === null) throw new Error(`Chrome did not open a page on port ${port}`);
  const ws = new WebSocket(url);
  await new Promise<void>((res, rej) => { ws.onopen = () => res(); ws.onerror = () => rej(new Error("DevTools socket failed")); });
  let id = 0;
  const pending = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void }>();
  ws.onmessage = (m) => {
    const d = JSON.parse(String(m.data)) as { id?: number; result?: unknown; error?: { message: string } };
    const p = d.id === undefined ? undefined : pending.get(d.id);
    if (!p || d.id === undefined) return;
    pending.delete(d.id);
    if (d.error) p.rej(new Error(d.error.message));
    else p.res(d.result);
  };
  ws.onclose = () => { for (const p of pending.values()) p.rej(new Error("DevTools socket closed")); pending.clear(); };
  const send: Cdp["send"] = (method, params = {}) =>
    new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate: Cdp["evaluate"] = async <T,>(expression: string) => {
    const r = (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })) as {
      result: { value: T }; exceptionDetails?: unknown;
    };
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 1500));
    return r.result.value;
  };
  return { send, evaluate, close: () => { try { ws.close(); } catch { /* ignore */ } } };
}

export { sleep };
