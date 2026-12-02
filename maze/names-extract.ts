// Street names from a preset's OSM `name` tags, as Local_Plane polylines. Pure and browser-safe, so both the
// `names:export` script and the in-game "Your own neighbourhood" loader (game/custom-map.ts) use it.
import type { NamedWay, NamesFile } from "../planner/labels-build";
import { neighbourhoodId } from "./neighbourhood-id";
import { makeProjection } from "./projection";
import { selectWays } from "./select-ways";
import type { Preset } from "./types";

/** Kept street ways that carry a name, as Local_Plane polylines, in way order. */
export function extractNames(preset: Preset): NamesFile {
  const projection = makeProjection(preset.bbox);
  const nodes = new Map(preset.extract.nodes.map((n) => [n.id, n]));
  const ways: NamedWay[] = [];
  for (const way of selectWays(preset.extract.ways).kept) {
    const name = way.tags["name"]?.trim();
    if (name === undefined || name === "") continue;
    const points: [number, number][] = [];
    for (const id of way.nodes) {
      const node = nodes.get(id);
      if (node?.lat === undefined || node.lon === undefined) continue;
      const p = projection.project(node.lat, node.lon);
      points.push([p.x, p.y]);
    }
    if (points.length > 0) ways.push({ name, points });
  }
  return { neighbourhoodId: neighbourhoodId(preset.shortName, preset.bbox), ways };
}
