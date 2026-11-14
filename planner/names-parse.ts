// Parses a preset names file (`<id>.names.json`) into named ways. Pure: no I/O, no clock, no randomness.
// Shared by the MCP server and the game so both build the same Junction_Labels.
import type { NamedWay } from "./labels-build";

function isPoint(p: unknown): p is [number, number] {
  return Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
}

/** Turns names-file text into named ways. Malformed input gives `[]`; never throws. */
export function parseNamedWays(text: string): NamedWay[] {
  try {
    const json = JSON.parse(text) as { ways?: unknown } | null;
    if (json === null || typeof json !== "object" || !Array.isArray(json.ways)) return [];
    const out: NamedWay[] = [];
    for (const w of json.ways as unknown[]) {
      const rec = w as { name?: unknown; points?: unknown } | null;
      if (rec === null || typeof rec !== "object" || typeof rec.name !== "string") continue;
      if (!Array.isArray(rec.points)) continue;
      out.push({ name: rec.name, points: rec.points.filter(isPoint) });
    }
    return out;
  } catch {
    return [];
  }
}
