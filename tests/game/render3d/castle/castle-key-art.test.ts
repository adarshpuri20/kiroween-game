// characters-feel-world task 17.2 (Requirement 18.1, 33.2), reopened for Forest's finding B: the castle matches the key art
// silhouette and, from the gameplay camera, stands up as a tall silhouette. Rocky crag below the keep, the keep's needle
// spire is the highest point (before the lean), five thin spired towers, magenta lit windows, navy body, cyan rim, at most
// 4,000 triangles, one draw call. The 55 degree lean is baked into the geometry. **Validates: Requirements 18.1, 33.2**
import { Color, type BufferGeometry, type Mesh, type MeshStandardMaterial } from "three";
import { describe, expect, it } from "vitest";
import { castleCorners, CASTLE_BOX } from "../../../../game/render3d/castle/castle-placement";
import { CRAG, KEEP, KEEP_SPIRE, TOWERS, towerTipY } from "../../../../game/render3d/castle/castle-layout";
import { LEAN_BASE, LEAN_DEG, leanPoint } from "../../../../game/render3d/castle/castle-lean";
import { castleScreenColour, WINDOW_GLOW } from "../../../../game/render3d/castle/castle-look";
import { buildCastle, castleTriangles, CASTLE_MAX_TRIANGLES, createCastleMaterial } from "../../../../game/render3d/castle/castle-mesh";
import { IDLE_OPACITY } from "../../../../game/render3d/castle/castle-state";
import { RIM_CYAN, STONE_HIGH, STONE_LOW, WINDOW_MAGENTA } from "../../../../game/render3d/castle/castle-palette";
import { fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG } from "../../../../game/render3d/camera";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { countScene } from "../../../../game/render3d/scene-stats";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";
import { gaslampAvailable, gaslampMaze } from "../../../support/gaslamp";
import { gaslampCity } from "../../../support/gaslamp-city";

const KEEP_TIP_Y = KEEP_SPIRE[KEEP_SPIRE.length - 1]![1];
/**
 * On-screen height:width of the castle structure (above the crag). Art: about 300 px by 220 px = 1.36. Task 17.2c (Forest,
 * 2026-11-24, option 1): the finding-B castle (1.25) broke the F4 H2 crosswalk check at 1536x864, so the castle was lowered
 * (needle tip y 60 -> 45) and the ratio is now about 0.97. The tallest height that passes F4 H2 was searched; this range
 * pins the chosen value on purpose and stops the castle growing back past the F4 limit.
 */
const RATIO_MIN = 0.9;
const RATIO_MAX = 1.05;
const VIEWPORTS = [
  { width: 1080, height: 1785 }, { width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1536, height: 864 },
] as const;

type V = { x: number; y: number; z: number; c: Color };

function vertices(g: BufferGeometry): V[] {
  const p = g.getAttribute("position");
  const col = g.getAttribute("color");
  const out = [];
  for (let i = 0; i < p.count; i++) {
    out.push({ x: p.getX(i), y: p.getY(i), z: p.getZ(i), c: new Color(col.getX(i), col.getY(i), col.getZ(i)) });
  }
  return out;
}

/** Undoes the lean: the vertex in the castle's upright local space. */
function upright(p: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  const a = (LEAN_DEG * Math.PI) / 180;
  return { x: p.x, y: p.y * Math.cos(a) - p.z * Math.sin(a), z: p.y * Math.sin(a) + p.z * Math.cos(a) };
}

function near(a: Color, hex: string): boolean {
  const b = new Color(hex);
  return Math.abs(a.r - b.r) < 1e-4 && Math.abs(a.g - b.g) < 1e-4 && Math.abs(a.b - b.b) < 1e-4;
}

const has = (v: V[], q: { x: number; y: number; z: number }, tol = 1e-3): boolean =>
  v.some((p) => Math.abs(p.x - q.x) < tol && Math.abs(p.y - q.y) < tol && Math.abs(p.z - q.z) < tol);

describe("castle key-art geometry", () => {
  const g = buildCastle(7).geometry;
  const v = vertices(g);
  const up = v.map((p) => ({ ...upright(p), c: p.c }));

  it("is one geometry within the triangle cap", () => {
    expect(castleTriangles(g)).toBeGreaterThan(300);
    expect(castleTriangles(g)).toBeLessThanOrEqual(CASTLE_MAX_TRIANGLES);
  });

  it("has a crag base well below the keep, on the box floor", () => {
    const minY = Math.min(...up.map((p) => p.y));
    expect(minY).toBeLessThan(KEEP.baseY - 10);
    expect(minY).toBeLessThan(CRAG.bottomY + 1);
    expect(Math.min(...v.map((p) => p.y))).toBeGreaterThanOrEqual(CASTLE_BOX.minY - 1e-4);
  });

  it("has the keep spire tip as the highest point (upright), on the keep axis", () => {
    const maxY = Math.max(...up.map((p) => p.y));
    expect(maxY).toBeCloseTo(KEEP_TIP_Y, 4);
    expect(has(v, leanPoint(0, KEEP_TIP_Y, 0))).toBe(true);
    expect(up.filter((p) => Math.abs(p.y - maxY) < 1e-4).every((p) => Math.abs(p.x) < 1e-4 && Math.abs(p.z) < 1e-4)).toBe(true);
  });

  it("has 4 to 5 tower spire tips, each lower than the keep spire", () => {
    const tips = TOWERS.filter((t) => has(v, leanPoint(t.x, towerTipY(t), 0)));
    expect(tips.length).toBeGreaterThanOrEqual(4);
    expect(tips.length).toBeLessThanOrEqual(5);
    for (const t of TOWERS) expect(towerTipY(t)).toBeLessThan(KEEP_TIP_Y);
  });

  it("has magenta window vertices and the navy body colour", () => {
    expect(v.filter((p) => near(p.c, WINDOW_MAGENTA)).length).toBeGreaterThanOrEqual(24 * 8);
    expect(v.some((p) => near(p.c, STONE_LOW))).toBe(true);
    expect(v.some((p) => near(p.c, STONE_HIGH))).toBe(true);
  });

  it("is deterministic in the seed", () => {
    expect(Array.from(buildCastle(3).geometry.getAttribute("position").array))
      .toEqual(Array.from(buildCastle(3).geometry.getAttribute("position").array));
  });

  it("fits CASTLE_BOX for several seeds", () => {
    for (const seed of [1, 7, 99, 4242, 123456]) {
      const gg = buildCastle(seed).geometry;
      gg.computeBoundingBox();
      const b = gg.boundingBox!;
      expect(b.min.x).toBeGreaterThanOrEqual(-CASTLE_BOX.halfX);
      expect(b.max.x).toBeLessThanOrEqual(CASTLE_BOX.halfX);
      expect(b.min.y).toBeGreaterThanOrEqual(CASTLE_BOX.minY);
      expect(b.max.y).toBeLessThanOrEqual(CASTLE_BOX.maxY);
      expect(b.min.z).toBeGreaterThanOrEqual(CASTLE_BOX.minZ);
      expect(b.max.z).toBeLessThanOrEqual(CASTLE_BOX.maxZ);
    }
  });
});

describe("castle lean (finding B)", () => {
  const v = vertices(buildCastle(7).geometry);

  it("leans by 90 - camera tilt = 55 degrees, top away from the camera, base centre planted at the pivot", () => {
    expect(LEAN_DEG).toBe(90 - TILT_DEG);
    expect(LEAN_DEG).toBe(55);
    expect(has(v, LEAN_BASE)).toBe(true); // the crag base centre sits exactly at the rotated pivot
    const tip = leanPoint(0, KEEP_TIP_Y, 0);
    expect(has(v, tip)).toBe(true);
    const angle = (Math.atan2(-(tip.z - LEAN_BASE.z), tip.y - LEAN_BASE.y) * 180) / Math.PI;
    expect(angle).toBeCloseTo(LEAN_DEG, 6);
    expect(tip.z).toBeLessThan(LEAN_BASE.z); // top toward -z (north), away from the camera, so the front face turns up to it
  });

  it("keeps the leap origin (the keep centre) at the local origin, inside the leaned keep", () => {
    const o = leanPoint(0, 0, 0);
    expect(Math.hypot(o.x, o.y, o.z)).toBeLessThan(1e-9);
    const k = v.filter((p) => Math.hypot(p.x, p.y, p.z) < 8);
    expect(k.length).toBeGreaterThan(8);
  });
});

/** Projected on-screen height:width of the structure (every vertex above the crag top) at a gameplay camera. */
function structureRatio(framePoints: Parameters<typeof fitCameraToPoints>[0], position: { x: number; y: number; z: number }, vp: { width: number; height: number }): number {
  const pose = fitCameraToPoints(framePoints, vp, slabFitMargins(vp), TILT_DEG);
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of vertices(buildCastle(1).geometry)) {
    if (upright(p).y < CRAG.topY + 3) continue; // structure only: keep, hall, towers, spires
    const q = projectToCanvas(pose, vp, { x: position.x + p.x, y: position.y + p.y, z: position.z + p.z });
    expect(q).not.toBeNull();
    minX = Math.min(minX, q!.x); maxX = Math.max(maxX, q!.x); minY = Math.min(minY, q!.y); maxY = Math.max(maxY, q!.y);
  }
  return (maxY - minY) / (maxX - minX);
}

describe("castle on screen: tall silhouette (finding B)", () => {
  const maze = gaslampAvailable && gaslampMaze ? gaslampMaze : buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const h = buildScene(maze, gaslampAvailable && gaslampMaze ? gaslampCity(gaslampMaze) : syntheticCity(maze));
  const { position, scale } = h.castle.placement;

  for (const vp of VIEWPORTS) {
    it(`${vp.width}x${vp.height}: structure height:width on screen is ${RATIO_MIN} to ${RATIO_MAX} (art 1.36)`, () => {
      const r = structureRatio(h.data.framePoints, position, vp);
      console.log(`CASTLE RATIO ${vp.width}x${vp.height}: ${r.toFixed(2)} (scale ${scale.toFixed(2)})`);
      expect(r).toBeGreaterThanOrEqual(RATIO_MIN);
      expect(r).toBeLessThanOrEqual(RATIO_MAX);
    });
  }

  it("the eight CASTLE_BOX corners are all in front of the camera", () => {
    const vp = VIEWPORTS[1];
    const pose = fitCameraToPoints(h.data.framePoints, vp, slabFitMargins(vp), TILT_DEG);
    for (const c of castleCorners(position, scale)) expect(projectToCanvas(pose, vp, c)).not.toBeNull();
    disposeScene(h);
  });
});

const BACKDROP = "#1a1040";
const hsl = (c: { r: number; g: number; b: number }): { h: number; s: number; l: number } => {
  const o = { h: 0, s: 0, l: 0 };
  new Color(c.r / 255, c.g / 255, c.b / 255).getHSL(o);
  return o;
};

describe("castle on-screen colour (CPU estimate over the backdrop)", () => {
  it("lit body (active) reads dark navy at both ends of the stone gradient", () => {
    for (const stone of [STONE_LOW, STONE_HIGH]) {
      const c = castleScreenColour({ vertexColour: stone, opacity: 1, glow: 1, backdrop: BACKDROP, fog: 0.7 });
      const k = hsl(c);
      console.log(`CASTLE BODY active ${stone}: rgb(${c.r.toFixed(0)}, ${c.g.toFixed(0)}, ${c.b.toFixed(0)}) hue ${(k.h * 360).toFixed(0)}`);
      expect(c.b).toBeGreaterThan(c.r * 1.5);
      expect(c.b).toBeGreaterThanOrEqual(c.g);
      expect(k.h * 360).toBeGreaterThan(205);
      expect(k.h * 360).toBeLessThan(245);
      expect(c.r).toBeLessThan(60); // dark: no red, so no lilac
      expect(c.b).toBeLessThan(150);
    }
  });

  it("idle is clearly dimmer than active (dim when idle, lit when active); idle colour is reported", () => {
    // Idle opacity is 0.4 on purpose (Forest, 2026-11-24; was 0.25).
    const idle = castleScreenColour({ vertexColour: STONE_HIGH, opacity: IDLE_OPACITY, glow: 0, backdrop: BACKDROP, fog: 0.7 });
    const active = castleScreenColour({ vertexColour: STONE_HIGH, opacity: 1, glow: 1, backdrop: BACKDROP, fog: 0.7 });
    const lum = (c: { r: number; g: number; b: number }): number => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    const win = (op: number, glow: number) => castleScreenColour({ vertexColour: WINDOW_MAGENTA, opacity: op, glow, backdrop: BACKDROP, window: true });
    console.log(`CASTLE BODY idle over ${BACKDROP}: rgb(${idle.r.toFixed(0)}, ${idle.g.toFixed(0)}, ${idle.b.toFixed(0)}) lum ${lum(idle).toFixed(1)}; active rgb(${active.r.toFixed(0)}, ${active.g.toFixed(0)}, ${active.b.toFixed(0)}) lum ${lum(active).toFixed(1)}; ratio active:idle ${(lum(active) / lum(idle)).toFixed(2)}; windows ratio ${(lum(win(1, 1)) / lum(win(IDLE_OPACITY, 0))).toFixed(2)}`);
    expect(lum(active)).toBeGreaterThan(lum(idle) * 1.2);
    expect(lum(win(1, 1))).toBeGreaterThan(lum(win(IDLE_OPACITY, 0)) * 1.3);
  });

  it("windows are magenta and the rim is cyan", () => {
    const w = castleScreenColour({ vertexColour: WINDOW_MAGENTA, opacity: 1, glow: 1, backdrop: BACKDROP, window: true });
    expect(w.r).toBeGreaterThan(200);
    expect(w.b).toBeGreaterThan(150);
    expect(w.g).toBeLessThan(120);
    const rim = castleScreenColour({ vertexColour: STONE_LOW, opacity: 1, glow: 1, backdrop: BACKDROP, rim: 1 });
    expect(rim.b).toBeGreaterThan(rim.r * 2);
    expect(rim.g).toBeGreaterThan(rim.r * 1.5);
  });
});

describe("castle material (key art)", () => {
  it("adds a cyan rim, a body lift, a lit-window term and a reduced fog share to the shader", () => {
    const m = createCastleMaterial();
    const shader = { fragmentShader: "#include <emissivemap_fragment>\n#include <fog_fragment>" } as unknown as Parameters<typeof m.onBeforeCompile>[0];
    m.onBeforeCompile(shader, null as never);
    const c = new Color(RIM_CYAN);
    expect(shader.fragmentShader).toContain(`${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}`);
    expect(shader.fragmentShader).toContain("vColor");
    expect(shader.fragmentShader).toContain(WINDOW_GLOW.toFixed(2));
    expect(shader.fragmentShader).toContain("fogFactor * 0.12");
    expect(m.fog).toBe(true);
    expect(m.transparent).toBe(false);
  });

  it("window colour meets the shader's lit-window test and no stone or cap colour does", () => {
    const w = new Color(WINDOW_MAGENTA);
    expect(w.r > 0.8 && w.g < 0.2 && w.b > 0.4).toBe(true);
    for (const hex of [STONE_LOW, STONE_HIGH, "#12214a", "#060a1c", "#2fd8f0", "#e03ad0"]) {
      const c = new Color(hex);
      expect(c.r > 0.8 && c.g < 0.2 && c.b > 0.4, hex).toBe(false);
    }
  });
});

describe("key-art castle in buildScene (live path)", () => {
  it("is one draw call, within the cap, with lit windows, a leaned spire as the top", () => {
    const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
    const h = buildScene(maze, syntheticCity(maze));
    try {
      const mesh = h.castle.mesh as Mesh;
      expect(countScene(mesh).drawCalls).toBe(1);
      expect(countScene(mesh).triangles).toBeLessThanOrEqual(CASTLE_MAX_TRIANGLES);
      const v = vertices(mesh.geometry);
      expect(v.some((p) => near(p.c, WINDOW_MAGENTA))).toBe(true);
      expect(has(v, leanPoint(0, KEEP_TIP_Y, 0))).toBe(true);
      expect((mesh.material as MeshStandardMaterial).transparent).toBe(false);
      expect(mesh.renderOrder).toBe(22);
    } finally {
      disposeScene(h);
    }
  });
});
