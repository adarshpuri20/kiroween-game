// Start-screen preview: lazy creation, per-stage rebuild, release, 2D no-op.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Renderer } from "../../game/render/renderer";
import { createStartPreview } from "../../game/start-preview";
import type { StageEntry } from "../../game/stages";

const text = readFileSync(new URL("../../maze/presets/gaslamp.json", import.meta.url), "utf8");
const registry: StageEntry[] = [
  { displayName: "Gaslamp", loadPresetText: () => text },
  { displayName: "Broken", loadPresetText: () => "not json" },
];

function fakeRenderer(log: string[], idle: boolean): Renderer {
  const base = {
    size: { width: 1, height: 1 }, dpr: 1,
    draw() {}, resize() { log.push("resize"); },
    dispose() { log.push("dispose"); },
  };
  return (idle ? { ...base, drawIdle: (_c: unknown, s: { screen: string }, t: number) => log.push(`idle${t}:${s.screen}`) } : base) as unknown as Renderer;
}

function make(idle: boolean, selected: { id: string }) {
  const log: string[] = [];
  let made = 0;
  const p = createStartPreview({
    registry,
    getSelectedStageId: () => selected.id,
    makeRenderer: () => { made++; return fakeRenderer(log, idle); },
    ctx2d: {} as CanvasRenderingContext2D,
    measure: () => ({ cssWidth: 100, cssHeight: 50, dpr: 1 }),
    reduceMotion: () => false,
  });
  return { p, log, made: () => made };
}

describe("createStartPreview", () => {
  it("creates lazily, resizes once, and draws idle frames on a fresh state", () => {
    const { p, log, made } = make(true, { id: "" });
    expect(made()).toBe(0);
    p.drawFrame(1);
    p.drawFrame(2);
    expect(made()).toBe(1);
    expect(log.filter((l) => l === "resize")).toHaveLength(1);
    expect(log.filter((l) => l.startsWith("idle"))).toHaveLength(2);
    expect(log.find((l) => l.startsWith("idle1:"))).not.toBe("idle1:playing");
  });

  it("release disposes, and a later frame rebuilds", () => {
    const { p, log, made } = make(true, { id: "" });
    p.drawFrame(1);
    p.release();
    p.release();
    expect(log.filter((l) => l === "dispose")).toHaveLength(1);
    p.drawFrame(2);
    expect(made()).toBe(2);
  });

  it("rebuilds when the selected neighbourhood changes", () => {
    const sel = { id: "" };
    const { p, log, made } = make(true, sel);
    p.drawFrame(1);
    expect(made()).toBe(1);
    sel.id = "stage-1"; // unresolvable entry: old preview is disposed, no new one is built
    p.drawFrame(2);
    expect(made()).toBe(1);
    expect(log.filter((l) => l === "dispose")).toHaveLength(1);
    expect(log.filter((l) => l.startsWith("idle"))).toHaveLength(1);
    sel.id = "";
    p.drawFrame(3);
    expect(made()).toBe(2);
  });

  it("does nothing visible in 2D (no drawIdle) and disposes the renderer", () => {
    const { p, log, made } = make(false, { id: "" });
    p.drawFrame(1);
    p.drawFrame(2);
    expect(made()).toBe(1);
    expect(log.some((l) => l.startsWith("idle"))).toBe(false);
    expect(log).toContain("dispose");
  });

  it("discards a renderer that arrives after release", async () => {
    const log: string[] = [];
    let resolve: (r: Renderer) => void = () => undefined;
    const p = createStartPreview({
      registry, getSelectedStageId: () => "",
      makeRenderer: () => new Promise<Renderer>((r) => { resolve = r; }),
      ctx2d: {} as CanvasRenderingContext2D,
      measure: () => ({ cssWidth: 1, cssHeight: 1, dpr: 1 }),
      reduceMotion: () => false,
    });
    p.drawFrame(1);
    p.release();
    resolve(fakeRenderer(log, true));
    await Promise.resolve();
    expect(log).toEqual(["dispose"]);
  });
});
