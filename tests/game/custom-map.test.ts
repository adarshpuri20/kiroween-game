// "Your own neighbourhood" (2026-12-01): a pasted coordinate becomes a playable Stage in the browser.
// The OpenStreetMap download is faked with the bundled Soho preset's elements (same node/way shape as the OSM API
// `map` call), so these tests need no network and always give the same answer.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  bboxAround, CUSTOM_SIZES_M, customShortName, HOW_TO, loadCustomStage, mapUrl, noMazeMessage, parseLatLon, placeText,
  splitOsm, stageFromOsm,
  type FetchText,
} from "../../game/custom-map";
import { buildStageMaze, resolveStage } from "../../game/stages";
import { bindCustomMapField } from "../../game/ui/custom-map-field";
import type { StageEntry } from "../../game/stages";
import type { BuildingsFile } from "../../maze/buildings-file";

const SOHO = JSON.parse(readFileSync(fileURLToPath(new URL("../../maze/presets/soho.json", import.meta.url)), "utf8")) as {
  bbox: { south: number; west: number; north: number; east: number };
  elements: unknown[];
};
const CENTRE = { lat: (SOHO.bbox.south + SOHO.bbox.north) / 2, lon: (SOHO.bbox.west + SOHO.bbox.east) / 2 };
/** A closed building ring inside the box, in OSM API shape (way + node references). */
const BUILDING: unknown[] = [
  { type: "node", id: 9_000_001, lat: CENTRE.lat, lon: CENTRE.lon },
  { type: "node", id: 9_000_002, lat: CENTRE.lat + 0.0002, lon: CENTRE.lon },
  { type: "node", id: 9_000_003, lat: CENTRE.lat + 0.0002, lon: CENTRE.lon + 0.0003 },
  { type: "way", id: 9_000_010, nodes: [9_000_001, 9_000_002, 9_000_003, 9_000_001], tags: { building: "yes", "building:levels": "4" } },
];
const ok = (elements: unknown[]): Awaited<ReturnType<FetchText>> => ({ ok: true, status: 200, text: JSON.stringify({ elements }) });

describe("parseLatLon", () => {
  it("reads a copied pair, a space-separated pair and a map link", () => {
    expect(parseLatLon("51.5136, -0.1340")).toEqual({ lat: 51.5136, lon: -0.134 });
    expect(parseLatLon("  51.5136 -0.1340 ")).toEqual({ lat: 51.5136, lon: -0.134 });
    expect(parseLatLon("https://www.google.com/maps/@40.7505,-73.9934,17z")).toEqual({ lat: 40.7505, lon: -73.9934 });
  });
  it("refuses text without two numbers in range", () => {
    expect(parseLatLon("Soho, London")).toBeNull();
    expect(parseLatLon("95, 10")).toBeNull();
    expect(parseLatLon("10, 190")).toBeNull();
    expect(HOW_TO).toMatch(/51\.5136, -0\.1340/);
  });
});

describe("box and names", () => {
  it("the box is a square of the asked size (within a metre) centred on the point", () => {
    const b = bboxAround(CENTRE, 600);
    const h = (b.north - b.south) * 111_320;
    const w = (b.east - b.west) * 111_320 * Math.cos((CENTRE.lat * Math.PI) / 180);
    expect(Math.abs(h - 600)).toBeLessThan(2);
    expect(Math.abs(w - 600)).toBeLessThan(2);
    expect(mapUrl(b)).toBe(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${b.west},${b.south},${b.east},${b.north}`);
  });
  it("short names are valid preset names and the same for the same point", () => {
    const n = customShortName({ lat: -33.8688, lon: 151.2093 }, 1100);
    expect(n).toMatch(/^[a-z0-9-]{1,32}$/);
    expect(n).toBe(customShortName({ lat: -33.8688, lon: 151.2093 }, 1100));
    expect(customShortName({ lat: 51.5, lon: -0.1 }, 600)).not.toBe(customShortName({ lat: 51.5, lon: 0.1 }, 600));
  });
});

describe("splitOsm", () => {
  it("keeps highway ways and only their nodes for the streets, and gives every way its geometry", () => {
    const { streets, withGeometry } = splitOsm([...SOHO.elements, ...BUILDING]);
    const ways = streets.filter((e) => (e as { type: string }).type === "way") as { tags: Record<string, string> }[];
    expect(ways.length).toBeGreaterThan(0);
    expect(ways.every((w) => typeof w.tags["highway"] === "string")).toBe(true);
    expect(streets.some((e) => (e as { id: number }).id === 9_000_002)).toBe(false); // building node left out
    const b = withGeometry.find((e) => (e as { id: number }).id === 9_000_010) as { geometry: unknown[] };
    expect(b.geometry).toHaveLength(4);
  });
});

describe("stageFromOsm and loadCustomStage", () => {
  it("builds a playable Stage with street names and buildings, and the same Stage every time", () => {
    const a = stageFromOsm([...SOHO.elements, ...BUILDING], CENTRE, 600);
    const b = stageFromOsm([...SOHO.elements, ...BUILDING], CENTRE, 600);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.value.stageId).toBe(b.value.stageId);
    expect(a.value.entry.displayName).toBe(`Your spot (${CENTRE.lat.toFixed(4)}, ${CENTRE.lon.toFixed(4)})`);
    const resolved = resolveStage(a.value.entry);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    const maze = buildStageMaze(resolved.value.preset);
    expect(maze.ok).toBe(true);
    const names = JSON.parse(a.value.entry.loadNamesText!()) as { ways: { name: string }[] };
    expect(names.ways.length).toBeGreaterThan(10);
    expect(a.value.city?.buildings.map((x) => x.id)).toEqual([9_000_010]);
  });

  it("asks for 600 m first and uses it when it is big enough", async () => {
    const urls: string[] = [];
    const r = await loadCustomStage(CENTRE, async (url) => { urls.push(url); return ok(SOHO.elements); });
    expect(r.ok).toBe(true);
    expect(urls).toEqual([mapUrl(bboxAround(CENTRE, 600))]);
  });

  it("tries 1,100 m when 600 m is too small for a maze, and says so when both are", async () => {
    const tiny = SOHO.elements.slice(0, 40); // a few nodes, no ways: no streets
    const urls: string[] = [];
    const r = await loadCustomStage(CENTRE, async (url) => { urls.push(url); return ok(urls.length === 1 ? tiny : SOHO.elements); });
    expect(r.ok).toBe(true);
    expect(urls).toEqual(CUSTOM_SIZES_M.map((s) => mapUrl(bboxAround(CENTRE, s))));
    if (r.ok) expect(r.value.sizeM).toBe(1100);
    const none = await loadCustomStage(CENTRE, async () => ok(tiny));
    expect(none).toEqual({ ok: false, message: expect.stringMatching(/no streets there within 1,100 m/) });
  });

  it("turns download problems into plain messages and never throws", async () => {
    const busy = await loadCustomStage(CENTRE, async () => ({ ok: false, status: 503, text: "" }));
    expect(busy).toEqual({ ok: false, message: expect.stringMatching(/did not answer \(HTTP 503\)/) });
    const big = await loadCustomStage(CENTRE, async () => ({ ok: false, status: 400, text: "" }));
    expect(big).toEqual({ ok: false, message: expect.stringMatching(/too much map data/) });
    const offline = await loadCustomStage(CENTRE, async () => { throw new Error("offline"); });
    expect(offline).toEqual({ ok: false, message: expect.stringMatching(/Could not reach OpenStreetMap/) });
    const junk = await loadCustomStage(CENTRE, async () => ({ ok: true, status: 200, text: "<html>" }));
    expect(junk.ok).toBe(false);
  });
});

describe("no-maze message", () => {
  it("says where it looked and, for an east longitude, shows the minus sign the Americas need", async () => {
    // Forest typed San Diego as "32.7753, 117.1526" (no minus): that is farmland in eastern China.
    const r = await loadCustomStage({ lat: 32.7753, lon: 117.1526 }, async () => ok([]));
    expect(r).toEqual({
      ok: false,
      message: "No maze at 32.7753° N, 117.1526° E: OpenStreetMap has no streets there within 1,100 m. "
        + "If you meant the Americas, the second number needs a minus: 32.7753, -117.1526.",
    });
  });
  it("west and south points get the plain hint", () => {
    expect(noMazeMessage({ lat: -33.9, lon: -70.6 }, "x")).toBe("No maze at 33.9000° S, 70.6000° W: x. Try a spot with more streets.");
    expect(placeText({ lat: 51.5136, lon: -0.134 })).toBe("51.5136° N, 0.1340° W");
  });
});

describe("the start-panel field", () => {
  function fakeDoc() {
    const listeners: Record<string, ((e: { key?: string; preventDefault(): void; stopPropagation(): void }) => void)[]> = {};
    const mk = (id: string) => ({
      value: "", disabled: false, textContent: "", className: "",
      addEventListener: (type: string, fn: (e: { key?: string; preventDefault(): void; stopPropagation(): void }) => void) => {
        (listeners[`${id}:${type}`] ??= []).push(fn);
      },
    });
    const els: Record<string, ReturnType<typeof mk>> = {
      "custom-map-input": mk("input"), "custom-map-fetch": mk("button"), "custom-map-status": mk("status"),
    };
    const fire = (key: string, e: Partial<{ key: string }> = {}) => {
      for (const fn of listeners[key] ?? []) fn({ ...e, preventDefault: () => {}, stopPropagation: () => {} });
    };
    return { doc: { getElementById: (id: string) => els[id] ?? null }, els, fire };
  }
  const settle = () => new Promise((r) => setTimeout(r, 0));

  it("adds the Stage, keeps its buildings, selects it, and replaces it on a second fetch", async () => {
    const { doc, els, fire } = fakeDoc();
    const registry: StageEntry[] = [{ displayName: "Built-in", loadPresetText: () => "" }];
    const cities = new Map<string, BuildingsFile>();
    const selected: string[] = [];
    expect(bindCustomMapField({ doc, registry, cities, select: (id) => selected.push(id), fetchText: async () => ok([...SOHO.elements, ...BUILDING]) })).toBe(true);

    els["custom-map-input"]!.value = "nonsense";
    fire("button:click");
    await settle();
    expect(els["custom-map-status"]!.className).toContain("is-error");
    expect(registry).toHaveLength(1);

    els["custom-map-input"]!.value = `${CENTRE.lat}, ${CENTRE.lon}`;
    fire("input:keydown", { key: "Enter" });
    for (let i = 0; i < 50 && selected.length === 0; i++) await settle();
    expect(registry).toHaveLength(2);
    expect(selected).toHaveLength(1);
    expect(cities.size).toBe(1);
    expect(els["custom-map-status"]!.textContent).toMatch(/Press Play/);

    fire("button:click");
    for (let i = 0; i < 50 && selected.length === 1; i++) await settle();
    expect(registry).toHaveLength(2); // replaced, not added again
  });

  it("returns false on a page without the field", () => {
    expect(bindCustomMapField({ doc: { getElementById: () => null }, registry: [], cities: new Map(), select: () => {}, fetchText: async () => ok([]) })).toBe(false);
  });
});
