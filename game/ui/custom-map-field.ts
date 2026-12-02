// The "Your own neighbourhood" field on the start panel: a coordinate box, a Fetch button and a status line.
// On success the new Stage is added to the registry (replacing an earlier custom one), its buildings are kept for
// the 3D city, and it becomes the selected neighbourhood; the player then presses Play as usual.
import type { BuildingsFile } from "../../maze/buildings-file";
import { HOW_TO, loadCustomStage, parseLatLon, type FetchText } from "../custom-map";
import type { StageEntry } from "../stages";

export const CUSTOM_MAP_IDS = {
  group: "custom-map-group",
  input: "custom-map-input",
  button: "custom-map-fetch",
  status: "custom-map-status",
} as const;

type InputLike = {
  value: string;
  disabled: boolean;
  addEventListener(type: string, fn: (e: { key?: string; preventDefault(): void; stopPropagation(): void }) => void): void;
};
type TextLike = { textContent: string | null; className: string };

export type CustomMapDeps = {
  doc: { getElementById(id: string): unknown };
  fetchText: FetchText;
  /** The registry the app and the start preview read; custom Stages are appended here. */
  registry: StageEntry[];
  /** Building data for custom Stages, by Short_Name, read by the city loader. */
  cities: Map<string, BuildingsFile>;
  /** Selects the Stage on the start screen. */
  select: (stageId: string) => void;
};

/** Wires the field. Returns false when the page has no field (older pages and tests). */
export function bindCustomMapField(deps: CustomMapDeps): boolean {
  const input = deps.doc.getElementById(CUSTOM_MAP_IDS.input) as InputLike | null;
  const button = deps.doc.getElementById(CUSTOM_MAP_IDS.button) as InputLike | null;
  const status = deps.doc.getElementById(CUSTOM_MAP_IDS.status) as TextLike | null;
  if (!input || !button || !status) return false;
  let busy = false;
  let added: StageEntry | null = null;

  const say = (text: string, tone: "" | "error" | "ok" | "busy"): void => {
    status.textContent = text;
    status.className = `custom-map-status${tone ? ` is-${tone}` : ""}`;
  };

  const run = async (): Promise<void> => {
    if (busy) return;
    const point = parseLatLon(input.value);
    if (!point) return say(HOW_TO, "error");
    busy = true;
    input.disabled = true;
    button.disabled = true;
    say("Downloading streets and buildings from OpenStreetMap…", "busy");
    const result = await loadCustomStage(point, deps.fetchText);
    busy = false;
    input.disabled = false;
    button.disabled = false;
    if (!result.ok) return say(result.message, "error");
    const { entry, shortName, stageId, city, sizeM } = result.value;
    if (added) {
      const at = deps.registry.indexOf(added);
      if (at >= 0) deps.registry.splice(at, 1);
    }
    deps.registry.push(entry);
    added = entry;
    if (city) deps.cities.set(shortName, city);
    deps.select(stageId);
    say(`Ready: a ${sizeM} m square around ${point.lat.toFixed(4)}, ${point.lon.toFixed(4)}. Press Play.`, "ok");
  };

  button.addEventListener("click", () => { void run(); });
  input.addEventListener("keydown", (e) => {
    // Enter fetches; keys typed here never reach the game's own keyboard handling.
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      void run();
    }
  });
  return true;
}
