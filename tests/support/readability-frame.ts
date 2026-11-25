// The Greyscale_Test frame (visual-pipeline-characters task 6.4, Requirement 18).
// Builds the real scene with `buildScene`, `applyView` and `updateScene`, rasterises it on the CPU at the real camera
// pose, and shades it with the production constants. No GL context, no randomness.
//
// Shading model (mirrors contrast-actors.test.ts and shading-model.ts):
//   environment  radiance = lambertRadiance(baked vertex colour); the neon lane strip is unlit
//   actors       radiance = lambertRadiance(albedo) * toon band + albedo * ACTOR_LIFT + RIM_COLOUR * rimTerm(N.V),
//                shaded per vertex and interpolated; the rig swing is not applied (all rig angles are 0 here)
//   pickups      lit Lambert plus the material emissive; pools add their gradient on top (additive)
// Not modelled: fog, bloom spill, the outline hull, the Actor_Disc, lit windows, the sky dome, SMAA.
// Tier code (contact darkening) is applied to the luminance buffer afterwards, see readability-math.ts.
import { Color, Matrix4, type BufferGeometry, type InstancedMesh, type Mesh, type MeshLambertMaterial } from "three";
import { DEFAULT_CONFIG } from "../../game/config";
import type { CanvasSize } from "../../game/render/layout";
import { createRound, type GameState } from "../../game/sim/state";
import { fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG, type CameraPose } from "../../game/render3d/camera";
import { syntheticCity } from "./synthetic-city";
import type { CityInput } from "../../game/render3d/city/loader";
import { RIM_COLOUR, RIM_STRENGTH, rimTerm } from "../../game/render3d/characters/rim";
import { ACTOR_LIFT, GRADIENT_BANDS } from "../../game/render3d/characters/toon";
import { KEY_DIR } from "../../game/render3d/lighting";
import { BLOB_ACTOR_SCALE_BY_TIER } from "../../game/render3d/contact-blobs";
import { POOL_PEAK_ALPHA } from "../../game/render3d/ground-discs";
import { hexToLinear, lambertRadiance, NORMAL_SOUTH, WALL_SHADE_SOUTH } from "../../game/render3d/pipeline/shading-model";
import type { QualityTier } from "../../game/render3d/quality/tier-selector";
import { applyView, buildScene, disposeScene, updateScene, type SceneHandle } from "../../game/render3d/scene";
import { buildMazeIndex } from "../../planner/maze-index";
import { MONSTER_ORDER } from "../../planner/monster-types";
import type { Maze } from "../../maze/types";
import {
  ID, createRaster, drawMesh, perspectiveCamera, unproject, type Camera, type PixelId, type Raster, type Vec3t,
} from "./cpu-raster";
import type { ActorName, Cell } from "./readability-cells";
import {
  contactFactor, groundRing, luminanceRatio, meanLuminanceOf, meanLuminanceOfId, radianceToLuminance,
} from "./readability-math";

export * from "./readability-cells";
export * from "./readability-math";

export const ACTOR_IDS: Readonly<Record<ActorName, PixelId>> = {
  woody: ID.WOODY, wolfy: ID.WOLFY, drac: ID.DRAC, mummie: ID.MUMMIE, franky: ID.FRANKY,
};

const GROUND_HEIGHT_MAX_M = 0.5;
const BODY_RADIUS_OF_BLOB = 0.5;

export type Frame = {
  raster: Raster;
  camera: Camera;
  pose: CameraPose;
  size: CanvasSize;
  handle: SceneHandle;
  cells: Record<ActorName, Cell>;
  base: Float32Array | null;
  /** Contact blob placements of this frame, copied from the (shared) scene at build time. */
  sources: Source[];
  /** `blobs.actorScale` the sources were written with (the shared scene's tier at build time); see `blobRadiusFor`. */
  blobScale: number;
  /** Actor discs and Tracking_Spotlight pools of this frame, copied at build time (task 12.2, fc5-terms.ts). */
  discs: DiscCapture;
  /** Ground rings per Actor id, filled by measureActor. */
  rings?: Map<PixelId, ReturnType<typeof groundRing>>;
};

const mat = new Matrix4();
const col = new Color();

function colourOf(geo: BufferGeometry, mesh: Mesh): { attr: ArrayLike<number> | null; flat: Color } {
  const a = geo.getAttribute("color");
  const m = mesh.material as { color?: Color };
  const attr = new Float32Array(a ? a.count * 3 : 0);
  if (a) for (let v = 0; v < a.count; v++) attr.set([a.getX(v), a.getY(v), a.getZ(v)], v * 3);
  return { attr: a ? attr : null, flat: m.color ?? col.set("#ffffff") };
}

/** Lit radiance of `albedo` (linear) plus an optional emissive, as three floats. */
function lit(albedo: Vec3t, emissive: Vec3t = [0, 0, 0], wall = false): Vec3t {
  // Walls are drawn by the wall shader: south-facing light times its shade (shading-model.ts WALL_SHADE_SOUTH).
  const l = wall ? lambertRadiance(albedo, NORMAL_SOUTH) : lambertRadiance(albedo);
  const g = wall ? WALL_SHADE_SOUTH : 1;
  return [l[0] * g + emissive[0], l[1] * g + emissive[1], l[2] * g + emissive[2]];
}

function perVertexLit(attr: ArrayLike<number>, emissive?: Vec3t, wall = false): Float32Array {
  const out = new Float32Array(attr.length);
  for (let v = 0; v < attr.length; v += 3) out.set(lit([attr[v]!, attr[v + 1]!, attr[v + 2]!], emissive, wall), v);
  return out;
}

const meshColours = new WeakMap<Mesh, Map<string, ArrayLike<number>>>();

function drawLitMesh(raster: Raster, cam: Camera, mesh: Mesh, id: PixelId, unlit = false, bias = 0, wall = false): void {
  const geo = mesh.geometry;
  // Vertex colours, material colour and emissive never change between frames of one scene: light them once per mesh.
  const cacheKey = `${unlit}|${wall}`;
  let perMesh = meshColours.get(mesh);
  if (!perMesh) meshColours.set(mesh, (perMesh = new Map()));
  let colours = perMesh.get(cacheKey);
  if (!colours) {
    const { attr, flat } = colourOf(geo, mesh);
    const e = (mesh.material as MeshLambertMaterial).emissive;
    const emissive: Vec3t = e ? [e.r, e.g, e.b] : [0, 0, 0];
    colours = attr
      ? (unlit ? attr : perVertexLit(attr, emissive, wall))
      : unlit ? [flat.r, flat.g, flat.b] : lit([flat.r, flat.g, flat.b], emissive, wall);
    perMesh.set(cacheKey, colours);
  }
  const pos = geo.getAttribute("position").array;
  const idx = geo.getIndex()?.array ?? null;
  const instanced = (mesh as InstancedMesh).isInstancedMesh === true;
  const count = instanced ? (mesh as InstancedMesh).count : 1;
  for (let k = 0; k < count; k++) {
    if (instanced) (mesh as InstancedMesh).getMatrixAt(k, mat);
    const model = instanced ? mat.clone().premultiply(mesh.matrixWorld) : mesh.matrixWorld;
    drawMesh(raster, cam, model.elements, pos, idx, colours, { id, depthBias: bias });
  }
}

// The key light direction (Band B: from above, behind the camera, slightly west).
const MOON_DIR = KEY_DIR;
const RIM_LINEAR = hexToLinear(RIM_COLOUR);

/** Per-tier body boost (characters/tier-boost.ts): the lift and the rim strength of the toon shader. */
export type ActorBoost = {
  lift: number; rim: number;
  /** Per-monster albedo gain and rim multiplier (task 15.10), keyed by the MONSTER_ORDER index. Missing = 1. */
  gainBy?: Readonly<Partial<Record<number, number>>>;
  rimMulBy?: Readonly<Partial<Record<number, number>>>;
};
const DEFAULT_BOOST: ActorBoost = { lift: ACTOR_LIFT, rim: RIM_STRENGTH };

/** Toon radiance per vertex of an Actor body: band from the moon, lift, rim from the view direction. */
function toonColours(geo: BufferGeometry, world: Matrix4, eye: Vec3t, boost: ActorBoost, gain = 1, rimMul = 1): Float32Array {
  const pos = geo.getAttribute("position"), nor = geo.getAttribute("normal"), colr = geo.getAttribute("color");
  const e = world.elements;
  const out = new Float32Array(pos.count * 3);
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    const px = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
    const py = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
    const pz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
    const nx0 = nor.getX(v), ny0 = nor.getY(v), nz0 = nor.getZ(v);
    let nx = e[0]! * nx0 + e[4]! * ny0 + e[8]! * nz0;
    let ny = e[1]! * nx0 + e[5]! * ny0 + e[9]! * nz0;
    let nz = e[2]! * nx0 + e[6]! * ny0 + e[10]! * nz0;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const nDotL = nx * MOON_DIR[0] + ny * MOON_DIR[1] + nz * MOON_DIR[2];
    const band = GRADIENT_BANDS[Math.min(GRADIENT_BANDS.length - 1, Math.floor((nDotL * 0.5 + 0.5) * GRADIENT_BANDS.length))]! / 255;
    const vx = eye[0] - px, vy = eye[1] - py, vz = eye[2] - pz;
    const cosNV = (nx * vx + ny * vy + nz * vz) / (Math.hypot(vx, vy, vz) || 1);
    const rim = (rimTerm(cosNV) * boost.rim * rimMul) / RIM_STRENGTH;
    // The shader's diffuseColor is material.color (the gain) times the vertex colour; the lift term uses it too.
    const albedo: Vec3t = [colr.getX(v) * gain, colr.getY(v) * gain, colr.getZ(v) * gain];
    const l = lambertRadiance(albedo);
    for (let k = 0; k < 3; k++) out[v * 3 + k] = l[k]! * band + albedo[k]! * boost.lift + RIM_LINEAR[k]! * rim;
  }
  return out;
}

export function drawActors(raster: Raster, cam: Camera, h: SceneHandle, boost: ActorBoost = DEFAULT_BOOST): void {
  const rigs = [h.woody, ...h.monsters];
  const names: readonly ActorName[] = ["woody", ...MONSTER_ORDER];
  rigs.forEach((rig, i) => {
    const id = ACTOR_IDS[names[i]!];
    for (const child of rig.forms.active.children) {
      const mesh = child as Mesh;
      const geo = mesh.geometry;
      if (!geo || mesh.name.endsWith("-outline")) continue;
      const colours = mesh.name.endsWith("-glow")
        ? Float32Array.from(geo.getAttribute("color").array as ArrayLike<number>)
        : toonColours(geo, mesh.matrixWorld, cam.eye, boost, i === 0 ? 1 : boost.gainBy?.[i - 1] ?? 1, i === 0 ? 1 : boost.rimMulBy?.[i - 1] ?? 1);
      drawMesh(raster, cam, mesh.matrixWorld.elements, geo.getAttribute("position").array, geo.getIndex()?.array ?? null, colours, { id });
    }
  });
}

/** Lamp_Pool decals: additive, centre bright, rim black, drawn last with the depth test on. */
function drawPools(raster: Raster, cam: Camera, h: SceneHandle): void {
  const mesh = h.discs.mesh; // the lamp pools are the first `base` instances of the merged mesh
  const geo = mesh.geometry;
  const pos = geo.getAttribute("position");
  const aPool = geo.getAttribute("aPool");
  for (let k = 0; k < h.discs.base; k++) {
    mesh.getMatrixAt(k, mat);
    mesh.getColorAt(k, col);
    const colours = new Float32Array(pos.count * 3);
    // vertex 0 is the circle centre; centre alpha = POOL_PEAK_ALPHA * aPool.y, the old additive intensity
    const s = aPool.getY(k) * POOL_PEAK_ALPHA;
    colours.set([col.r * s, col.g * s, col.b * s], 0);
    drawMesh(raster, cam, mat.elements, pos.array, geo.getIndex()?.array ?? null, colours, { id: ID.POOL, additive: true });
  }
}

/** State with every Actor on its cell, all monsters active, Reduce_Motion semantics (tick 0, no motion). */
function stateFor(maze: Maze, cells: Record<ActorName, Cell>): GameState {
  const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
  return {
    ...base,
    woody: { ...base.woody, pos: cells.woody.position },
    monsters: base.monsters.map((m, i) => ({ ...m, pos: cells[MONSTER_ORDER[i]!].position, denWait: 0, released: true })),
  };
}

// buildScene costs ~0.75 s for the Gaslamp Stage and everything in it except the Actors is the same for every
// frame of one (maze, city), so the handle is built once and only `updateScene` moves the Actors per frame.
// A frame reads the handle only inside buildFrame (the contact sources are copied into the Frame), so sharing is safe.
const SYNTHETIC = {};
const sceneCache = new WeakMap<Maze, WeakMap<object, SceneHandle>>();

/** Disposes and forgets every cached scene (for tests that need a cold build). */
export function resetFrameScenes(maze: Maze): void {
  const byCity = sceneCache.get(maze);
  if (!byCity) return;
  sceneCache.delete(maze);
  // WeakMaps cannot be iterated; the keys are the ones sceneFor stored, tracked in `cachedHandles`.
  for (const h of cachedHandles.get(maze) ?? []) disposeScene(h);
  cachedHandles.delete(maze);
}
const cachedHandles = new WeakMap<Maze, SceneHandle[]>();

function sceneFor(maze: Maze, city: CityInput | undefined): SceneHandle {
  let byCity = sceneCache.get(maze);
  if (!byCity) sceneCache.set(maze, (byCity = new WeakMap()));
  const key: object = city ?? SYNTHETIC;
  let handle = byCity.get(key);
  if (!handle) {
    // Synthetic blocks unless the caller passes a city (the real-footprint Greyscale_Test, task 17.3).
    handle = buildScene(maze, city ?? syntheticCity(maze));
    byCity.set(key, handle);
    cachedHandles.set(maze, [...(cachedHandles.get(maze) ?? []), handle]);
  }
  return handle;
}

/** Builds and rasterises the Gaslamp (or any) Maze at `size` with the Actors on `cells`. */
export function buildFrame(maze: Maze, size: CanvasSize, cells: Record<ActorName, Cell>, city?: CityInput): Frame {
  const handle = sceneFor(maze, city);
  const pose = fitCameraToPoints(handle.data.framePoints, size, slabFitMargins(size), TILT_DEG);
  applyView(handle, pose, size);
  const state = stateFor(maze, cells);
  updateScene(handle, state, state, 0, true, 0);
  handle.scene.updateMatrixWorld(true);
  const camera = perspectiveCamera(pose, size.width, size.height);
  const raster = createRaster(size.width, size.height);
  const world = handle.scene.getObjectByName("world")!;
  const named = (n: string): Mesh => world.getObjectByName(n) as Mesh;
  for (const n of ["deck", "asphalt", "sidewalk", "roofs"]) if (world.getObjectByName(n)) drawLitMesh(raster, camera, named(n), ID.ENV);
  if (world.getObjectByName("walls")) drawLitMesh(raster, camera, named("walls"), ID.ENV, false, 0, true);
  drawLitMesh(raster, camera, handle.props.lampPosts, ID.ENV);
  drawActors(raster, camera, handle);
  drawLitMesh(raster, camera, handle.props.treats.mesh, ID.PICKUP);
  drawLitMesh(raster, camera, handle.props.powerUps.mesh, ID.PICKUP);
  drawPools(raster, camera, handle);
  return { raster, camera, pose, size, handle, cells, base: null, sources: contactSources(handle), blobScale: handle.blobs.actorScale, discs: captureDiscs(handle) };
}

/** `slot` is the blob instance: 0 Woody, 1 to 4 the monsters (actor blobs, scaled per tier), 5 up (pumpkins). */
type Source = { x: number; z: number; radius: number; slot: number };

/**
 * Radius of a blob source at `tier` (task 12.3). The shared scene is built at one tier, so its actor blobs carry that
 * tier's scale; the model re-scales them to the tier it measures (contact-blobs.ts BLOB_ACTOR_SCALE_BY_TIER).
 */
export function blobRadiusFor(frame: Frame, s: { slot: number; radius: number }, tier: QualityTier): number {
  return s.slot < 5 ? (s.radius * (blobScaleOverride[tier] ?? BLOB_ACTOR_SCALE_BY_TIER[tier])) / frame.blobScale : s.radius;
}

const blobScaleOverride: Partial<Record<QualityTier, number>> = {};
/** Runs `fn` with `tier`'s actor blob scale replaced (the fails-before record of the pre-fix Medium blob, task 12.3). */
export function withBlobScale<T>(tier: QualityTier, scale: number, fn: () => T): T {
  const saved = blobScaleOverride[tier];
  blobScaleOverride[tier] = scale;
  try { return fn(); } finally { if (saved === undefined) delete blobScaleOverride[tier]; else blobScaleOverride[tier] = saved; }
}

/** One ground circle: centre (x, z) and radius in metres. A pool also has its clear inner fraction and intensity. */
export type DiscCircle = { x: number; z: number; r: number };
export type PoolCircle = DiscCircle & { inner: number; intensity: number };
/** Actor discs and spotlight pools in `ACTOR_IDS` order (woody, wolfy, drac, mummie, franky). */
export type DiscCapture = { discs: DiscCircle[]; pools: PoolCircle[] };

/** Reads the five actor discs and their spotlight pools from the scene's ground-disc mesh (set by `updateScene`). */
function captureDiscs(h: SceneHandle): DiscCapture {
  const { mesh, base, capacity, pool } = h.discs;
  const out: DiscCapture = { discs: [], pools: [] };
  for (let k = 0; k < 5; k++) {
    mesh.getMatrixAt(base + k, mat);
    out.discs.push({ x: mat.elements[12]!, z: mat.elements[14]!, r: Math.hypot(mat.elements[0]!, mat.elements[1]!, mat.elements[2]!) });
    const at = base + capacity + k;
    mesh.getMatrixAt(at, mat);
    out.pools.push({
      x: mat.elements[12]!, z: mat.elements[14]!, r: Math.hypot(mat.elements[0]!, mat.elements[1]!, mat.elements[2]!),
      inner: pool.getX(at), intensity: pool.getY(at),
    });
  }
  return out;
}

/** Contact blob placements (actors and pumpkins), read from the scene's own blob instances. */
function contactSources(h: SceneHandle): Source[] {
  const out: Source[] = [];
  for (let i = 0; i < h.blobs.mesh.count; i++) {
    h.blobs.mesh.getMatrixAt(i, mat);
    const e = mat.elements;
    const radius = Math.hypot(e[0]!, e[1]!, e[2]!);
    if (radius > 1e-6) out.push({ x: e[12]!, z: e[14]!, radius, slot: i });
  }
  return out;
}

/**
 * Luminance of every pixel for `tier`: the tone-mapped frame with the tier's contact darkening on ground pixels
 * near each Actor and pumpkin. Bones are left out, which can only make the ring brighter (the stricter case).
 */
export function frameLuminance(frame: Frame, tier: QualityTier): Float32Array {
  frame.base ??= radianceToLuminance(frame.raster);
  const lum = Float32Array.from(frame.base);
  const { raster, camera, size, pose } = frame;
  for (const src of frame.sources) {
    const s = { ...src, radius: blobRadiusFor(frame, src, tier) };
    const a = projectToCanvas(pose, size, { x: s.x, y: 0, z: s.z });
    const b = projectToCanvas(pose, size, { x: s.x + 1, y: 0, z: s.z });
    const c = projectToCanvas(pose, size, { x: s.x, y: 0, z: s.z + 1 });
    if (!a || !b || !c) continue;
    const perMetre = Math.max(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - a.x, c.y - a.y));
    const half = Math.ceil((4 + 2 * s.radius) * perMetre) + 2;
    const x0 = Math.max(0, Math.floor(a.x - half)), x1 = Math.min(size.width - 1, Math.ceil(a.x + half));
    const y0 = Math.max(0, Math.floor(a.y - half)), y1 = Math.min(size.height - 1, Math.ceil(a.y + half));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const p = y * size.width + x;
        if (raster.id[p] !== ID.ENV) continue;
        const w = unproject(camera, x + 0.5, y + 0.5, size.width, size.height, raster.depth[p]!);
        if (w[1] > GROUND_HEIGHT_MAX_M) continue;
        const centre = Math.hypot(w[0] - s.x, w[2] - s.z);
        const edge = Math.max(0, centre - s.radius * BODY_RADIUS_OF_BLOB);
        lum[p] = lum[p]! * contactFactor(tier, edge, centre, 2 * s.radius);
      }
    }
  }
  return lum;
}

export type ActorMeasure = { actorMean: number; ringMean: number; ratio: number; ringPixels: number; actorPixels: number };

/** Mean Actor luminance, mean Ground_Ring luminance and their Luminance_Ratio for one Actor at one tier. */
export function measureActor(frame: Frame, tier: QualityTier, name: ActorName, lum = frameLuminance(frame, tier)): ActorMeasure {
  const id = ACTOR_IDS[name];
  // The ring depends on the id buffer only, not on the tier: compute it once per frame and Actor.
  const rings = (frame.rings ??= new Map());
  let ring = rings.get(id);
  if (!ring) rings.set(id, (ring = groundRing(frame.raster, id)));
  const actorMean = meanLuminanceOfId(lum, frame.raster, id);
  const ringMean = meanLuminanceOf(lum, ring.pixels);
  return { actorMean, ringMean, ratio: luminanceRatio(actorMean, ringMean), ringPixels: ring.pixels.length, actorPixels: ring.actorPixels };
}
