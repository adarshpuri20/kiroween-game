// monster-agents, Property 21: Badge text and style follow the sources
// **Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6, 12.9**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { badgeView } from "../../../game/agents/badge-model";

const sourcesArb = fc.array(fc.constantFrom("server", "local", null), { maxLength: 4 });

describe("Property 21: badge text and style follow the sources", () => {
  it("shows MCP/green only for a set URL and all-server non-empty sources", () => {
    fc.assert(
      fc.property(fc.boolean(), sourcesArb, (urlSet, sources) => {
        const view = badgeView({ urlSet, sources });
        const released = sources.filter((s) => s !== null);
        const mcp = urlSet && released.length > 0 && released.every((s) => s === "server");
        expect(view.text).toBe(mcp ? "Agents: MCP" : "Agents: local");
        expect(view.tone).toBe(mcp ? "green" : "amber");
        expect(view.label).toContain(view.text);
      }),
      { numRuns: 200 },
    );
  });

  it("gives local for an unset URL, an empty list and an all-null list", () => {
    expect(badgeView({ urlSet: false, sources: ["server", "server"] }).text).toBe("Agents: local");
    expect(badgeView({ urlSet: true, sources: [] }).text).toBe("Agents: local");
    expect(badgeView({ urlSet: true, sources: [null, null] }).text).toBe("Agents: local");
  });
});
