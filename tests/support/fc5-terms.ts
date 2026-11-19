// characters-feel-world task 12.2 (Requirements 35.2 to 35.5): the terms the CPU FC5 model was missing, each read
// from the code that the browser frame check measures. fc5-model.ts uses them in its calibrated path.
//   tier terms      Low has no window table (scene.ts applyTier: `setWindowTable(wall, null)`), no bloom and no grade;
//                   Medium has lit windows, half-scale bloom and the grade; High the same at full scale plus GTAO.
//   wall layer      the wall shader's window grid (wall-shader.ts): `inWindow`, the lit table byte, the dark colour.
//   exclusions      the frame check leaves the actor discs and the actor's own Tracking_Spotlight pool out of the ring
//                   (classes.ts `ringExcluded`, id-render.ts `writeDiscClasses`), so the ground under and around the
//                   actor, which holds the contact darkening, is not in the ring.
//   bloom           lit windows are the Bloom_Set (wall-shader.ts `uBloomOnly`), blurred as in fc5-bloom.ts.
//   display         ACES, then the grade at Medium and High (grade-pass.ts), then the vignette (vignette.ts).
// Not modelled (each moves the ratio the stated way): fog (darkens far walls: ratio up), shadow-map receive on walls
// (darkens shadowed walls by at most 25%: ratio up), facade brick pattern (mean 1), window tint (mean about 1), lamp
// glow, eye and treat emitters in the Bloom_Set (small and local: ratio down near them), SMAA/MSAA edges.
import { Matrix4, type Mesh } from "three";
import { BAY_WIDTH, FLOOR_HEIGHT, LIT_BASE, WINDOW_BLOOM_GAIN } from "../../game/render3d/city/windows";
import { gradeColour } from "../../game/render3d/pipeline/grade";
import { acesFilmic, hexToLinear, lambertRadiance, linearToSrgb, srgbToLinear } from "../../game/render3d/pipeline/shading-model";
import type { QualityTier } from "../../game/render3d/quality/tier-selector";
import { DISC_Y, POOL_PEAK_ALPHA } from "../../game/render3d/ground-discs";
import { POOL_ALPHA_CUT as OWN_POOL_ALPHA_CUT } from "../../game/render3d/frame-check/own-disc-mask";
import { VIGNETTE_COLOUR, VIGNETTE_MAX_ALPHA, VIGNETTE_START } from "../../game/render3d/vignette";
import { WINDOW_LIT_RGB } from "../../game/render3d/window-texture";
import { relativeLuminance, type Vec3 } from "../../game/render3d/visibility";
import { bloomAt, bloomField, type BloomField } from "./fc5-bloom";
import { ID, createRaster, drawMesh, type Raster } from "./cpu-raster";
import type { Frame } from "./readability-frame";

export type TierTerms = { litWindows: boolean; bloomScale: number; grade: boolean };
/** pass-list.ts: High bloom scale 1, Medium 0.5, Low no composer. */
export const TIER_TERMS: Readonly<Record<QualityTier, TierTerms>> = {
  high: { litWindows: true, bloomScale: 1, grade: true },
  medium: { litWindows: true, bloomScale: 0.5, grade: true },
  low: { litWindows: false, bloomScale: 0, grade: false },
};

/** materials.ts `uWindowDark`. */
const WINDOW_DARK: Vec3 = hexToLinear("#1a1030");
const LIT: Vec3 = [WINDOW_LIT_RGB[0], WINDOW_LIT_RGB[1], WINDOW_LIT_RGB[2]];
/** Pool alpha below this is dropped by the ID frame's alpha test (id-render.ts `idDiscMaterial`). */
const POOL_ALPHA_CUT = OWN_POOL_ALPHA_CUT;

export type WallLayer = {
  /** 0 not a wall pixel, 1 plain wall, 2 window. */
  kind: Uint8Array;
  /** Table byte of a lit window (128 to 255), 0 for a dark window or a plain wall. */
  litByte: Uint8Array;
  /** Lit window bytes as the Bloom_Set sees them: walls behind an actor still emit (actors are not in that render). */
  bloomByte: Uint8Array;
};

/** materials.ts `lampGlow`: `#ffb347`, additive, opacity 0.85, depth test on, no depth write. */
export const LAMP_GLOW_LINEAR: Vec3 = hexToLinear("#ffb347");
export const LAMP_GLOW_OPACITY = 0.85;

export type LampLayer = {
  /** 1 where the glow is the front-most surface in the colour frame (ID class `lamp`, actor pixels included). */
  visible: Uint8Array;
  /** 1 where the glow reaches the Bloom_Set: hidden by buildings only (actors are not drawn in the bloom render). */
  emits: Uint8Array;
};
const lampLayers = new WeakMap<Frame, LampLayer>();

/**
 * The gaslamp glow spheres (scene-props.ts `lampGlow`: one per junction, layers MAIN | BLOOM, placed by
 * `updateLamps`). The CPU frame does not draw them; here they are rastered on their own and compared with the frame
 * depth. The ID frame classes them `lamp` (id-render.ts BY_NAME), which the FC5 ring keeps, and, being transparent,
 * they are drawn after the actors, so a glow in front of an actor takes those pixels out of the actor class.
 */
export function lampLayer(frame: Frame): LampLayer {
  const cached = lampLayers.get(frame);
  if (cached) return cached;
  const { width: w, height: h } = frame.raster;
  const out: LampLayer = { visible: new Uint8Array(w * h), emits: new Uint8Array(w * h) };
  lampLayers.set(frame, out);
  const mesh = frame.handle.props.lampGlow;
  const r = createRaster(w, h);
  const pos = mesh.geometry.getAttribute("position").array, idx = mesh.geometry.getIndex()?.array ?? null;
  const m = new Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    m.premultiply(mesh.matrixWorld);
    drawMesh(r, frame.camera, m.elements, pos, idx, [1, 1, 1], { id: ID.ENV });
  }
  const { id, depth } = frame.raster;
  for (let p = 0; p < w * h; p++) {
    if (r.id[p] === 0) continue;
    const front = r.depth[p]! < depth[p]!;
    if (front) out.visible[p] = 1;
    if (front || (id[p] !== ID.ENV && id[p] !== ID.SKY && id[p] !== ID.PICKUP && id[p] !== ID.POOL)) out.emits[p] = 1;
  }
  return out;
}

export type EnvOverlay = {
  /** 1 where street detail or a tree is the front-most surface (ID classes kerb, laneMarking, crosswalk, tree). */
  mask: Uint8Array;
  /** Lit radiance of those pixels, 3 floats per pixel. */
  radiance: Float32Array;
};
const overlays = new WeakMap<Frame, Map<boolean, EnvOverlay>>();
/** NDC depth pull of the street detail, standing in for its polygon offset (materials.ts `streetDetail`). */
const DETAIL_DEPTH_BIAS = 2e-5;

/** Per-vertex lit radiance (up-facing Lambert, as readability-frame.ts lights the street) of a vertex-coloured mesh. */
function litVertexColours(mesh: Mesh): Float32Array {
  const c = mesh.geometry.getAttribute("color");
  const out = new Float32Array(c.count * 3);
  for (let v = 0; v < c.count; v++) out.set(lambertRadiance([c.getX(v), c.getY(v), c.getZ(v)]), v * 3);
  return out;
}

/**
 * The meshes the CPU frame leaves out but the browser draws in the ring classes: `streetDetail` (kerbs, lane marking,
 * crosswalk stripes; every tier) and the `trees` (Medium and High; scene.ts `setCityTier` hides them at Low).
 * Rastered against the frame depth, so a tree crown in front of an actor takes those pixels, as in the ID frame.
 */
export function envOverlay(frame: Frame, withTrees: boolean): EnvOverlay {
  let byTrees = overlays.get(frame);
  if (!byTrees) overlays.set(frame, (byTrees = new Map()));
  const cached = byTrees.get(withTrees);
  if (cached) return cached;
  const { width: w, height: h } = frame.raster;
  const r = createRaster(w, h);
  r.depth.set(frame.raster.depth);
  const world = frame.handle.scene.getObjectByName("world");
  const detail = world?.getObjectByName("streetDetail") as Mesh | undefined;
  const m = new Matrix4();
  if (detail) {
    const g = detail.geometry;
    drawMesh(r, frame.camera, detail.matrixWorld.elements, g.getAttribute("position").array, g.getIndex()?.array ?? null, litVertexColours(detail), { id: ID.ENV, depthBias: DETAIL_DEPTH_BIAS });
  }
  const trees = withTrees ? frame.handle.trees : null;
  if (trees) {
    const g = trees.geometry, colours = litVertexColours(trees);
    for (let i = 0; i < trees.count; i++) {
      trees.getMatrixAt(i, m);
      m.premultiply(trees.matrixWorld);
      drawMesh(r, frame.camera, m.elements, g.getAttribute("position").array, g.getIndex()?.array ?? null, colours, { id: ID.ENV });
    }
  }
  const out: EnvOverlay = { mask: new Uint8Array(w * h), radiance: new Float32Array(w * h * 3) };
  for (let p = 0; p < w * h; p++) {
    if (r.id[p] === 0) continue;
    out.mask[p] = 1;
    out.radiance.set(r.colour.subarray(p * 3, p * 3 + 3), p * 3);
  }
  byTrees.set(withTrees, out);
  return out;
}

const wallVertexData = new WeakMap<Mesh, Float32Array>();
const wallLayers = new WeakMap<Frame, WallLayer>();

/** Per-vertex (u metres, v metres, window offset) of the wall mesh, so one raster pass yields the wall shader's inputs. */
function wallVertexColours(mesh: Mesh): Float32Array {
  let c = wallVertexData.get(mesh);
  if (c) return c;
  const uv = mesh.geometry.getAttribute("uv"), win = mesh.geometry.getAttribute("aWin");
  c = new Float32Array(uv.count * 3);
  for (let v = 0; v < uv.count; v++) c.set([uv.getX(v), uv.getY(v), win.getX(v)], v * 3);
  wallVertexData.set(mesh, c);
  return c;
}

/** The wall shader's window cell test (wall-shader.ts): a rectangle in the lower part, a half-ellipse above it. */
export function inWindowCell(u: number, v: number): boolean {
  const bx = u / BAY_WIDTH, fy = v / FLOOR_HEIGHT;
  const cx = bx - Math.floor(bx), cy = fy - Math.floor(fy);
  const spring = 0.25 + 0.55 * 0.5;
  if (cx > 0.2 && cx < 0.8 && cy > 0.25 && cy <= spring) return true;
  const px = (cx - 0.5) / 0.3, py = (cy - spring) / (0.75 - spring);
  return cy > spring && px * px + py * py < 1;
}

/** Window state of every wall pixel visible in the frame (the wall depth equals the frame depth). */
export function wallLayer(frame: Frame): WallLayer {
  const cached = wallLayers.get(frame);
  if (cached) return cached;
  const { width: w, height: h } = frame.raster;
  const out: WallLayer = { kind: new Uint8Array(w * h), litByte: new Uint8Array(w * h), bloomByte: new Uint8Array(w * h) };
  wallLayers.set(frame, out);
  const mesh = frame.handle.scene.getObjectByName("world")?.getObjectByName("walls") as Mesh | undefined;
  const table = frame.handle.data.city?.windows;
  if (!mesh || !table) return out;
  const grid = new Map<number, [number, number]>();
  for (let i = 0; i < table.segments.length; i += 3) if (table.segments[i + 1]! > 0) grid.set(table.segments[i]!, [table.segments[i + 1]!, table.segments[i + 2]!]);
  const r: Raster = createRaster(w, h);
  const geo = mesh.geometry;
  drawMesh(r, frame.camera, mesh.matrixWorld.elements, geo.getAttribute("position").array, geo.getIndex()?.array ?? null, wallVertexColours(mesh), { id: ID.ENV });
  const fid = frame.raster.id;
  for (let p = 0; p < w * h; p++) {
    if (r.id[p] === 0) continue;
    const visible = r.depth[p]! <= frame.raster.depth[p]!;
    const behindActor = !visible && fid[p] !== ID.ENV && fid[p] !== ID.SKY && fid[p] !== ID.PICKUP && fid[p] !== ID.POOL;
    if (!visible && !behindActor) continue;
    const u = r.colour[p * 3]!, v = r.colour[p * 3 + 1]!;
    const cell = inWindowCell(u, v);
    if (visible) out.kind[p] = cell ? 2 : 1;
    if (!cell) continue;
    const g = grid.get(Math.round(r.colour[p * 3 + 2]!));
    if (!g) continue;
    const bay = Math.floor(u / BAY_WIDTH), fl = Math.floor(v / FLOOR_HEIGHT);
    if (bay < 0 || bay >= g[0] || fl < 0 || fl >= g[1]) continue;
    const byte = table.flags[Math.round(r.colour[p * 3 + 2]!) + fl * g[0] + bay]!;
    if (byte < LIT_BASE) continue;
    out.bloomByte[p] = byte;
    if (visible) out.litByte[p] = byte;
  }
  return out;
}

/** Window brightness of a lit table byte: wall-shader.ts `0.7 + 0.6 * (litV - 0.5)`. */
export const windowBright = (byte: number): number => 0.7 + 0.6 * (byte / 255 - 0.5);

/** The Bloom_Set terms that can be switched off one at a time to see what each one moves (task 12.2 ablation). */
export type BloomTerms = { windows: boolean; lamps: boolean };
export const ALL_BLOOM: BloomTerms = { windows: true, lamps: true };

type FramePair = { windows: BloomField; lamps: BloomField };
const bloomFields = new WeakMap<Frame, Map<number, FramePair>>();

/** The tier's bloom fields of the frame's lit windows and lamp glows, or null where the tier has no bloom. */
export function frameBloom(frame: Frame, tier: QualityTier): FramePair | null {
  const t = TIER_TERMS[tier];
  if (t.bloomScale === 0) return null;
  let byScale = bloomFields.get(frame);
  if (!byScale) bloomFields.set(frame, (byScale = new Map()));
  let pair = byScale.get(t.bloomScale);
  if (pair) return pair;
  const { width: w, height: h } = frame.raster;
  const layer = wallLayer(frame), lamps = lampLayer(frame);
  const win = new Float32Array(w * h), lamp = new Float32Array(w * h);
  for (let p = 0; p < win.length; p++) {
    if (layer.bloomByte[p]) win[p] = WINDOW_BLOOM_GAIN * windowBright(layer.bloomByte[p]!);
    if (lamps.emits[p]) lamp[p] = LAMP_GLOW_OPACITY;
  }
  pair = { windows: bloomField({ data: win, w, h }, t.bloomScale), lamps: bloomField({ data: lamp, w, h }, t.bloomScale) };
  byScale.set(t.bloomScale, pair);
  return pair;
}

/** Radiance the Bloom_Set adds at pixel (x, y): each emitter's hue times its blurred scalar. */
export function bloomRadiance(frame: Frame, tier: QualityTier, x: number, y: number, terms: BloomTerms = ALL_BLOOM): Vec3 {
  const f = frameBloom(frame, tier);
  if (!f) return [0, 0, 0];
  const sw = terms.windows ? bloomAt(f.windows, x, y) : 0;
  const sl = terms.lamps ? bloomAt(f.lamps, x, y) : 0;
  return [LIT[0] * sw + LAMP_GLOW_LINEAR[0] * sl, LIT[1] * sw + LAMP_GLOW_LINEAR[1] * sl, LIT[2] * sw + LAMP_GLOW_LINEAR[2] * sl];
}

/**
 * The lamp glow's own contribution to a pixel it covers. Medium and High render into a linear target with no
 * material tone mapping, so the glow adds `0.85 x colour` as radiance. Low renders to the screen, where the material
 * tone maps and encodes first, so the glow adds `0.85 x sRGB(ACES(colour))` to the encoded pixel.
 */
export function lampGlowAdd(tier: QualityTier): { radiance: Vec3; encoded: Vec3 } {
  const s = LAMP_GLOW_OPACITY;
  if (tier !== "low") return { radiance: [LAMP_GLOW_LINEAR[0] * s, LAMP_GLOW_LINEAR[1] * s, LAMP_GLOW_LINEAR[2] * s], encoded: [0, 0, 0] };
  const t = acesFilmic(LAMP_GLOW_LINEAR);
  return { radiance: [0, 0, 0], encoded: [linearToSrgb(t[0]) * s, linearToSrgb(t[1]) * s, linearToSrgb(t[2]) * s] };
}

/** Radiance of a wall pixel at `tier`: a window is lit (table byte) or dark, a plain wall keeps its shaded radiance. */
export function wallRadiance(layer: WallLayer, p: number, tier: QualityTier, shaded: Vec3): Vec3 {
  if (layer.kind[p] !== 2) return shaded;
  const byte = layer.litByte[p]!;
  if (!byte || !TIER_TERMS[tier].litWindows) return WINDOW_DARK;
  const b = windowBright(byte);
  return [LIT[0] * b, LIT[1] * b, LIT[2] * b];
}

const edgeGrey = ((): number => {
  const lin = VIGNETTE_COLOUR.map(srgbToLinear) as unknown as Vec3;
  return linearToSrgb(relativeLuminance(lin));
})();
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Display luminance of a pixel with linear radiance `rad` at (x, y) of a `w` x `h` frame: ACES, grade, vignette.
 * `encodedAdd` is added to the sRGB-encoded colour before the vignette (the Low tier's additive lamp glow).
 */
export function displayLum(rad: Vec3, tier: QualityTier, x: number, y: number, w: number, h: number, encodedAdd?: Vec3): number {
  let c = acesFilmic(rad);
  if (TIER_TERMS[tier].grade) c = gradeColour(c) as unknown as Vec3;
  if (encodedAdd) c = c.map((v, i) => srgbToLinear(Math.min(1, linearToSrgb(v) + encodedAdd[i]!))) as unknown as Vec3;
  const l = relativeLuminance(c);
  const a = smooth(VIGNETTE_START, 1, Math.hypot((x + 0.5) / w - 0.5, (y + 0.5) / h - 0.5) / 0.7071) * VIGNETTE_MAX_ALPHA;
  return a === 0 ? l : srgbToLinear((1 - a) * linearToSrgb(l) + a * edgeGrey);
}

/** Ground point (x, z) where the ray through pixel (px, py) meets the plane y = `planeY`, or null above the horizon. */
export function groundPoint(frame: Frame, px: number, py: number, planeY: number): [number, number] | null {
  const { camera: c, raster: r } = frame;
  const kx = ((px + 0.5) / r.width * 2 - 1) * c.tanHalfY * c.aspect, ky = (1 - (py + 0.5) / r.height * 2) * c.tanHalfY;
  const dy = c.f[1] + c.r[1] * kx + c.u[1] * ky;
  const t = (planeY - c.eye[1]) / dy;
  if (!(t > 0)) return null;
  return [c.eye[0] + (c.f[0] + c.r[0] * kx + c.u[0] * ky) * t, c.eye[2] + (c.f[2] + c.r[2] * kx + c.u[2] * ky) * t];
}

/**
 * True when pixel (x, y) is left out of actor `k`'s ring by its disc class: any actor disc (actorDisc), or the actor's
 * own spotlight pool (where its alpha passes the ID frame's alpha test; the disc and the pool ring form one circle).
 */
export function inDiscClasses(frame: Frame, k: number, x: number, y: number): boolean {
  const g = groundPoint(frame, x, y, DISC_Y);
  if (!g) return false;
  for (const d of frame.discs.discs) if (d.r > 0 && Math.hypot(g[0] - d.x, g[1] - d.z) <= d.r) return true;
  const pool = frame.discs.pools[k]!;
  if (pool.r <= 0 || pool.intensity <= 0) return false;
  const tMax = 1 - Math.sqrt(POOL_ALPHA_CUT / (POOL_PEAK_ALPHA * pool.intensity));
  const outer = pool.inner + (1 - pool.inner) * Math.max(0, tMax);
  return Math.hypot(g[0] - pool.x, g[1] - pool.z) <= pool.r * outer;
}
