// Two generated (parseable) mazes with one wrap link each, plus Gaslamp, for portal tests in maze/ (task 8.19).
// The hand-built fixtures in tests/support are graphs for pairing and sim tests; they are not full parseable mazes.
import fc from "fast-check";
import { generateMaze } from "../../../maze/generate";
import type { Maze } from "../../../maze/types";
import { GASLAMP_PRESET } from "./gaslamp";
import { syntheticPresetArb } from "./synthetic-extract";

function degreeOneIds(m: Maze): number[] {
  const deg = new Map<number, number>();
  for (const c of m.corridors) {
    deg.set(c.from, (deg.get(c.from) ?? 0) + 1);
    deg.set(c.to, (deg.get(c.to) ?? 0) + 1);
  }
  return m.junctions.map((j) => j.id).filter((id) => deg.get(id) === 1).sort((a, b) => a - b);
}

/** Two synthetic mazes (fixed fast-check seed) with a west-east link on their first two dead-end junctions. */
export function syntheticPortalMazes(): { name: string; maze: Maze }[] {
  const out: { name: string; maze: Maze }[] = [];
  for (const preset of fc.sample(syntheticPresetArb, { seed: 8190, numRuns: 60 })) {
    const r = generateMaze(preset, 1);
    if (!r.ok) continue;
    // Generator 1.2.0 may report End_Caps on those dead ends; a forced link must not share an end with a cap.
    const { portals: _drop, endCaps: _dropCaps, ...base } = r.value;
    const ids = degreeOneIds(r.value);
    if (ids.length < 2) continue;
    out.push({
      name: `synthetic ${out.length + 1}`,
      maze: { ...base, portals: [{ from: ids[0] as number, to: ids[1] as number, fromSide: "west", toSide: "east" }] },
    });
    if (out.length === 2) break;
  }
  if (out.length < 2) throw new Error("need two synthetic mazes with dead ends");
  const g = generateMaze(GASLAMP_PRESET, 0);
  if (!g.ok) throw new Error("Gaslamp must generate");
  return [...out, { name: "Gaslamp", maze: g.value }];
}
