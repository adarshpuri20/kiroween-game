// submission task 7.3: the badge `warm` state, the warm store and the app helpers.
import { describe, expect, it, vi } from "vitest";
import { badgeView } from "../../../game/agents/badge-model";
import { createWarmState } from "../../../game/agents/warm-up-state";
import { bindWarmBadge, makeSyncBadge } from "../../../game/app-helpers";

describe("badgeView warm", () => {
  it("warm with a URL and no plans reads MCP", () => {
    expect(badgeView({ urlSet: true, sources: [], warm: true }).text).toBe("Agents: MCP");
    expect(badgeView({ urlSet: true, sources: [null, null], warm: true }).text).toBe("Agents: MCP");
  });
  it("warm without a URL stays local", () => {
    expect(badgeView({ urlSet: false, sources: [], warm: true }).text).toBe("Agents: local");
  });
  it("warm with one local plan stays local", () => {
    expect(badgeView({ urlSet: true, sources: ["server", "local"], warm: true }).text).toBe("Agents: local");
  });
  it("not warm is unchanged", () => {
    expect(badgeView({ urlSet: true, sources: [] }).text).toBe("Agents: local");
    expect(badgeView({ urlSet: true, sources: [], warm: false }).text).toBe("Agents: local");
    expect(badgeView({ urlSet: true, sources: ["server"] }).text).toBe("Agents: MCP");
  });
});

describe("warm store and badge wiring", () => {
  it("notifies on change only and unsubscribes", () => {
    const s = createWarmState();
    const cb = vi.fn();
    const off = s.subscribe(cb);
    s.set(false);
    expect(cb).not.toHaveBeenCalled();
    s.set(true);
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    s.set(false);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("the shell badge updates when the store turns warm", () => {
    const warm = createWarmState();
    const setBadge = vi.fn();
    const sync = makeSyncBadge({ mcpUrlSet: true, mcpWarm: warm }, () => ({ setBadge }), () => null);
    const off = bindWarmBadge(warm, sync);
    sync();
    expect(setBadge.mock.calls.at(-1)?.[0].text).toBe("Agents: local");
    warm.set(true);
    expect(setBadge.mock.calls.at(-1)?.[0].text).toBe("Agents: MCP");
    off();
  });

  it("without a store nothing is bound and the badge keeps the local label", () => {
    const setBadge = vi.fn();
    makeSyncBadge({ mcpUrlSet: false }, () => ({ setBadge }), () => null)();
    expect(setBadge.mock.calls[0]?.[0].text).toBe("Agents: local");
    expect(bindWarmBadge(undefined, () => undefined)()).toBeUndefined();
  });
});
