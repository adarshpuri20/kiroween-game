// Writes maze/presets/<id>.names.json from the cached preset's OSM `name` tags.
// Derived data only: reads the cached preset, makes no network call. Node-only; never import from game/.
// Usage: npm run names:export            (Gaslamp)
//        npm run names:export -- <id>    (another cached preset)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readPresetText } from "../maze/node";
import { extractNames } from "../maze/names-extract";
import { parsePreset } from "../maze/preset";

export { extractNames };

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
