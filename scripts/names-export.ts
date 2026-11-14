// Writes maze/presets/<id>.names.json from the cached preset's OSM `name` tags.
// Derived data only: reads the cached preset, makes no network call. Node-only; never import from game/.
// Usage: npm run names:export            (Gaslamp)
//        npm run names:export -- <id>    (another cached preset)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readPresetText } from "../maze/node";
import { neighbourhoodId } from "../maze/neighbourhood-id";
import { parsePreset } from "../maze/preset";
import { makeProjection } from "../maze/projection";
import { selectWays } from "../maze/select-ways";
import type { NamedWay, NamesFile } from "../planner/labels-build";
import type { Preset } from "../maze/types";

/** Pure: kept street ways that carry a name, as Local_Plane polylines, sorted by way ID. */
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

/** Reads `maze/presets/<id>.json`, writes `maze/presets/<id>.names.json`. Returns an exit code. */
export function exportNames(id: string): number {
  const text = readPresetText(join("maze", "presets", `${id}.json`));
  if (!text.ok) {
    console.error(`names-export: cannot read preset "${id}" (${text.error.cause})`);
    return 1;
  }
  const preset = parsePreset(text.value);
  if (!preset.ok) {
    console.error(`names-export: invalid preset "${id}" (${preset.error.cause}: ${preset.error.detail})`);
    return 1;
  }
  const names = extractNames(preset.value);
  writeFileSync(join("maze", "presets", `${id}.names.json`), JSON.stringify(names, null, 2) + "\n", "utf8");
  console.log(`names-export: wrote ${names.ways.length} named ways for ${names.neighbourhoodId}`);
  return 0;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  process.exit(exportNames(process.argv[2] ?? "gaslamp"));
}
