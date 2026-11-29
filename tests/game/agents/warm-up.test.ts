// submission task 7.3: game warm-up (GET /health) and Property 3 (health URL derivation).
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { healthUrlFor, warmUp, WARM_UP_TIMEOUT_MS } from "../../../game/agents/warm-up";

const URL_OK = "https://u-s.hf.space/mcp";

function spyConsole(): Array<ReturnType<typeof vi.spyOn>> {
  return (["log", "warn", "error", "info", "debug"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined));
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("warmUp", () => {
  it("returns ok on 200 and requests the /health URL with GET", async () => {
    const spies = spyConsole();
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await warmUp({ mcpUrl: URL_OK, fetchFn: fetchFn as unknown as typeof fetch })).toBe("ok");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://u-s.hf.space/health");
    expect(init.method).toBe("GET");
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });

  it("returns http-error on a non-200 status", async () => {
    const fetchFn = async () => new Response("", { status: 503 });
    expect(await warmUp({ mcpUrl: URL_OK, fetchFn: fetchFn as unknown as typeof fetch })).toBe("http-error");
  });

  it("returns network-error when fetch rejects, without logging", async () => {
    const spies = spyConsole();
    const fetchFn = async () => {
      throw new TypeError("failed");
    };
    expect(await warmUp({ mcpUrl: URL_OK, fetchFn: fetchFn as unknown as typeof fetch })).toBe("network-error");
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });

  it("times out after 10 s and aborts the request", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const fetchFn = (_u: string, init: RequestInit) =>
      new Promise<Response>((_res, rej) => {
        signal = init.signal ?? undefined;
        signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
      });
    const pending = warmUp({ mcpUrl: URL_OK, fetchFn: fetchFn as unknown as typeof fetch });
    await vi.advanceTimersByTimeAsync(WARM_UP_TIMEOUT_MS - 1);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toBe("timeout");
    expect(signal?.aborted).toBe(true);
  });

  it.each([undefined, "", "   ", "not a url", "ftp://host/mcp"])("sends no request for %j", async (mcpUrl) => {
    const fetchFn = vi.fn();
    expect(await warmUp({ mcpUrl, fetchFn: fetchFn as unknown as typeof fetch })).toBe("skipped");
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("Property 3: health URL derivation", () => {
  it("valid http(s) URLs give origin plus /health", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("http", "https"),
        fc.domain(),
        fc.option(fc.integer({ min: 1, max: 65535 }), { nil: undefined }),
        fc.array(fc.stringMatching(/^[a-z0-9]{1,8}$/), { maxLength: 3 }),
        fc.option(fc.stringMatching(/^[a-z]{1,5}=[a-z0-9]{1,5}$/), { nil: undefined }),
        (scheme, host, port, segments, query) => {
          const origin = `${scheme}://${host}${port === undefined ? "" : `:${port}`}`;
          const full = `${origin}/${segments.join("/")}${query ? `?${query}` : ""}`;
          expect(healthUrlFor(full)).toBe(`${new URL(full).origin}/health`);
        },
      ),
    );
  });

  it("empty, blank and non-http strings give null and warmUp sends no request", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(fc.constant(""), fc.stringMatching(/^[ \t]{0,5}$/), fc.string().filter((s) => !/^\s*https?:\/\//i.test(s))),
        async (s) => {
          expect(healthUrlFor(s)).toBeNull();
          const fetchFn = vi.fn();
          expect(await warmUp({ mcpUrl: s, fetchFn: fetchFn as unknown as typeof fetch })).toBe("skipped");
          expect(fetchFn).not.toHaveBeenCalled();
        },
      ),
    );
  });
});
