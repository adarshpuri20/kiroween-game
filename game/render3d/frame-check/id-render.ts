// ID frame for the frame-check hook: the same camera, drawn with one flat class id per mesh (or per
// vertex for the deck and the street detail). Development-only: imported by the hook only.
// Classes come from mesh names and the scene handle, so production meshes carry no tags and the
// wall shader gets no id mode: the hook builds its own id wall material from the shader strings.

import {
  BufferAttribute,
  Color,
  MeshBasicMaterial,
  NearestFilter,
  NoBlending,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
} from "three";
import type { BufferGeometry, InstancedMesh, Material, Mesh, Object3D } from "three";
import { patchPoolShader } from "../ground-discs";
import type { GroundDiscs } from "../ground-discs";
import { DetailClass } from "../city/strip";
import { GREEN, PLAZA } from "../city/palette";
import { DECK_AREA_Y } from "../city/slab-mesh";
import { MAIN } from "../pipeline/layers";
import { CITY_WALL_FRAGMENT_SHADER, CITY_WALL_VERTEX_SHADER } from "../window-texture";
import { ACTOR_CLASSES, CLASS_ID, SPOTLIGHT_CLASSES } from "./classes";
import type { ClassName } from "./classes";
import type { FrameCheckTarget } from "./target";

/** Meshes with one class for the whole mesh. Walls, the deck and street detail are handled apart. */
export const BY_NAME: Readonly<Record<string, ClassName>> = {
  mist: "mist",
  sidewalk: "sidewalk",
  asphalt: "asphalt",
  roofs: "roof",
  roofDetail: "roof",
  trees: "tree",
  lampPosts: "lamp",
  lampGlow: "lamp",
  treats: "pickup",
  powerUps: "pickup",
  powerUpFace: "pickup",
  groundDiscs: "actorDisc",
};

/** Atmosphere that counts as sky: left undrawn so the clear colour (class 0) shows. */
// `actorFaces` (task 9.3) is left out of the ID frame until its class pass exists (design F3); the 3D head still shows.
const HIDDEN_NAMES = ["sky", "bats", "actorFaces"] as const;

const DETAIL_CLASS: Record<number, ClassName> = {
  [DetailClass.KERB_TOP]: "kerb",
  [DetailClass.KERB_FACE]: "kerb",
  [DetailClass.MARKING]: "laneMarking",
  [DetailClass.CROSSWALK]: "crosswalk",
  [DetailClass.PORTAL]: "portal",
};

function idColumn(count: number, classOfVertex: (i: number) => ClassName): BufferAttribute {
  const a = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) a[i * 3] = CLASS_ID[classOfVertex(i)] / 255;
  return new BufferAttribute(a, 3);
}

function idMaterial(orig: Material, id: number, perVertex: boolean): MeshBasicMaterial {
  const m = new MeshBasicMaterial({
    fog: false,
    toneMapped: false,
    blending: NoBlending,
    side: orig.side,
    transparent: orig.transparent,
    depthTest: orig.depthTest,
    depthWrite: orig.depthWrite,
    depthFunc: orig.depthFunc,
    polygonOffset: orig.polygonOffset,
    polygonOffsetFactor: orig.polygonOffsetFactor,
    polygonOffsetUnits: orig.polygonOffsetUnits,
  });
  m.color = perVertex ? new Color().setRGB(1, 1, 1) : new Color().setRGB(id / 255, 0, 0);
  m.vertexColors = perVertex;
  return m;
}

/** Defines the ID wall material drops: shadow receive (no lights) and the see-through fade (buildings stay opaque). */
export const ID_DROPPED_DEFINES: readonly string[] = ["WALL_SHADOW_RECEIVE", "USE_FADE"];

/** Class ids of the five Tracking_Spotlight pools, by Actor index. */
const SPOTLIGHT_IDS = SPOTLIGHT_CLASSES.map((c) => CLASS_ID[c]);

/**
 * The merged through-wall silhouette in the ID frame: same vertex placement as the real material (shared
 * `uModels` and `uBias` uniforms), flat class of the Actor by `aActor`, so hidden pixels count as that Actor.
 */
function idSilhouetteMaterial(real: ShaderMaterial): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uModels: real.uniforms.uModels!,
      uBias: real.uniforms.uBias!,
      uIds: { value: ACTOR_CLASSES.map((c) => CLASS_ID[c] / 255) },
    },
    vertexShader: `
attribute float aActor;
uniform mat4 uModels[5];
uniform float uIds[5];
uniform float uBias;
varying float vId;
void main() {
  int k = int(aActor + 0.5);
  vec4 p = viewMatrix * uModels[k] * vec4(position, 1.0);
  vec3 v = normalize(-p.xyz);
  vId = uIds[k];
  p.xyz += v * uBias;
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: `
varying float vId;
void main() { gl_FragColor = vec4(vId, 0.0, 0.0, 1.0); }`,
    depthFunc: real.depthFunc,
    depthTest: real.depthTest,
    depthWrite: real.depthWrite,
    blending: NoBlending,
    transparent: real.transparent,
  });
}

/** Ground discs: pool shader kept so a pool is clear inside its disc edge; alpha test drops those pixels. */
function idDiscMaterial(orig: Material): MeshBasicMaterial {
  const m = idMaterial(orig, 0, false);
  m.color = new Color().setRGB(1, 1, 1);
  m.alphaTest = 0.01;
  m.onBeforeCompile = patchPoolShader;
  m.customProgramCacheKey = () => "groundDiscsPoolId";
  return m;
}

/** Writes the class id of every ground-disc instance into `instanceColor`; returns the saved array. */
function writeDiscClasses(discs: GroundDiscs): Float32Array | null {
  const ic = discs.mesh.instanceColor;
  if (!ic) return null;
  const saved = Float32Array.from(ic.array as Float32Array);
  const { base, capacity, lamps } = discs;
  for (let i = 0; i < discs.mesh.count; i++) {
    const id = i < lamps ? CLASS_ID.lampPool : i < base ? CLASS_ID.portal : i < base + capacity ? CLASS_ID.actorDisc : SPOTLIGHT_IDS[(i - base - capacity) % SPOTLIGHT_IDS.length]!;
    ic.setXYZ(i, id / 255, 0, 0);
  }
  ic.needsUpdate = true;
  return saved;
}

/** `pools` ablation: zero the lamp-pool intensities so the alpha test drops them; returns the saved values. */
function hideLampInstances(discs: GroundDiscs): Float32Array {
  const saved = new Float32Array(discs.lamps).map((_, i) => discs.pool.getY(i));
  saved.forEach((_, i) => discs.pool.setY(i, 0));
  discs.pool.needsUpdate = true;
  return saved;
}

/** Wall shader that writes `window` or `wall` as its red channel. Shares the real material's uniforms. */
export function idWallFragment(): string {
  return CITY_WALL_FRAGMENT_SHADER.replace(
    "gl_FragColor = vec4(colour, 1.0);",
    `gl_FragColor = vec4((inWindow ? ${CLASS_ID.window}.0 : ${CLASS_ID.wall}.0) / 255.0, 0.0, 0.0, 1.0);`,
  ).replace(/#include <(tonemapping|colorspace|fog)_fragment>/g, "");
}

function idWallMaterial(real: ShaderMaterial): ShaderMaterial {
  const fragment = idWallFragment();
  return new ShaderMaterial({
    uniforms: real.uniforms,
    defines: Object.fromEntries(Object.entries(real.defines ?? {}).filter(([k]) => !ID_DROPPED_DEFINES.includes(k))),
    vertexShader: CITY_WALL_VERTEX_SHADER,
    fragmentShader: fragment,
    fog: false,
  });
}

function actorRoots(t: FrameCheckTarget): Map<Object3D, ClassName> {
  const m = new Map<Object3D, ClassName>();
  m.set(t.handle.woody.root, ACTOR_CLASSES[0]);
  t.handle.monsters.forEach((rig, i) => m.set(rig.root, ACTOR_CLASSES[i + 1] ?? "other"));
  return m;
}

function classOfObject(o: Object3D, roots: Map<Object3D, ClassName>): ClassName {
  for (let p: Object3D | null = o; p; p = p.parent) {
    const c = roots.get(p);
    if (c) return c;
  }
  return BY_NAME[o.name] ?? "other";
}

/** Class of every deck vertex: top surface, park or plaza patch (by colour), or bevel and side. */
function deckClasses(t: FrameCheckTarget): (i: number) => ClassName {
  const d = t.handle.data.slab.deck;
  const green = new Color(GREEN);
  const dist = (i: number, c: Color): number =>
    (d.colors[i * 3]! - c.r) ** 2 + (d.colors[i * 3 + 1]! - c.g) ** 2 + (d.colors[i * 3 + 2]! - c.b) ** 2;
  const plaza = new Color(PLAZA);
  return (i) => {
    if (i < d.topVertexCount) return "slabTop";
    if (Math.abs(d.positions[i * 3 + 1]! - DECK_AREA_Y) > 1e-4) return "slabSide";
    return dist(i, green) <= dist(i, plaza) ? "green" : "plaza";
  };
}

type Saved = { mesh: Mesh; material: Material | Material[]; geometry: BufferGeometry };

/** Ablations for the F4 cause search (design.md, F4 section). Each removes or moves one thing in the ID frame only. */
export type Ablation = "pools" | "pickups" | "discs" | "lift";
export const ABLATIONS: readonly Ablation[] = ["pools", "pickups", "discs", "lift"];

/** Mesh names an ablation hides in the ID frame. */
const ABLATION_HIDES: Readonly<Record<Exclude<Ablation, "lift" | "pools">, readonly string[]>> = {
  pickups: ["treats", "powerUps", "powerUpFace"],
  discs: ["groundDiscs"],
};

/** `lift` raises the street detail by this many metres. */
export const LIFT_M = 0.1;

/** Renders the ID frame at `width` x `height` and returns the red channel (class id) of every pixel, rows bottom-up. */
export function renderIdFrame(
  t: FrameCheckTarget,
  width: number,
  height: number,
  ablate: readonly Ablation[] = [],
): Uint8Array {
  const { gl, scene, camera } = { gl: t.gl, scene: t.handle.scene, camera: t.camera };
  const roots = actorRoots(t);
  const saved: Saved[] = [];
  const made: (Material | BufferGeometry)[] = [];
  const hidden: Object3D[] = [];
  const lifted: Object3D[] = [];
  const target = new WebGLRenderTarget(width, height, {
    type: UnsignedByteType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, samples: 0,
  });
  const clear = new Color();
  const savedMask = camera.layers.mask;
  const savedBackground = scene.background;
  const savedFog = scene.fog;
  const savedTarget = gl.getRenderTarget();
  const savedAutoClear = gl.autoClear;
  const savedAlpha = gl.getClearAlpha();
  gl.getClearColor(clear);
  const [r, g, b] = [clear.r, clear.g, clear.b];
  const out = new Uint8Array(width * height * 4);
  let discColours: { mesh: InstancedMesh; colours: Float32Array } | null = null;
  let lampIntensities: Float32Array | null = null;
  try {
    for (const name of HIDDEN_NAMES) {
      const o = scene.getObjectByName(name);
      if (o?.visible) { o.visible = false; hidden.push(o); }
    }
    for (const a of ablate) {
      if (a === "lift" || a === "pools") continue; // pools: the lamp instances are zeroed below (merged mesh)
      for (const name of ABLATION_HIDES[a]) {
        scene.traverse((o) => { if (o.name === name && o.visible) { o.visible = false; hidden.push(o); } });
      }
    }
    if (ablate.includes("lift")) {
      scene.traverse((o) => { if (o.name === "streetDetail") { o.position.y += LIFT_M; lifted.push(o); } });
    }
    camera.layers.mask = MAIN;
    const detail = t.handle.data.streets.detail;
    const realWall = t.handle.materials.wall as ShaderMaterial;
    const wallId = idWallMaterial(realWall);
    made.push(wallId);
    scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || !o.layers.test(camera.layers)) return;
      const original = mesh.material;
      const first = Array.isArray(original) ? original[0]! : original;
      saved.push({ mesh, material: original, geometry: mesh.geometry });
      if (o.name === "walls") { mesh.material = wallId; return; }
      if (o.name === "actorSilhouettes") {
        mesh.material = idSilhouetteMaterial(first as ShaderMaterial);
        made.push(mesh.material);
        return;
      }
      if (o.name === "groundDiscs") {
        const prev = writeDiscClasses(t.handle.discs);
        if (prev) discColours = { mesh: mesh as InstancedMesh, colours: prev };
        if (ablate.includes("pools")) lampIntensities = hideLampInstances(t.handle.discs);
        mesh.material = idDiscMaterial(first);
        made.push(mesh.material);
        return;
      }
      if (o.name === "deck" || o.name === "streetDetail") {
        const geo = mesh.geometry.clone();
        const count = geo.getAttribute("position").count;
        geo.setAttribute("color", idColumn(count, o.name === "deck" ? deckClasses(t) : (i) => DETAIL_CLASS[detail.classes[i] ?? 0] ?? "kerb"));
        made.push(geo);
        mesh.geometry = geo;
        mesh.material = idMaterial(first, 0, true);
      } else {
        mesh.material = idMaterial(first, CLASS_ID[classOfObject(o, roots)], false);
      }
      if (mesh.material !== wallId) made.push(mesh.material as Material);
    });
    scene.background = null;
    scene.fog = null;
    gl.autoClear = false;
    gl.setRenderTarget(target);
    gl.setClearColor(0x000000, 1);
    gl.clear();
    gl.render(scene, camera);
    gl.readRenderTargetPixels(target, 0, 0, width, height, out);
  } finally {
    for (const s of saved) { s.mesh.material = s.material; s.mesh.geometry = s.geometry; }
    const restored = discColours as { mesh: InstancedMesh; colours: Float32Array } | null;
    if (restored?.mesh.instanceColor) {
      (restored.mesh.instanceColor.array as Float32Array).set(restored.colours);
      restored.mesh.instanceColor.needsUpdate = true;
    }
    (lampIntensities as Float32Array | null)?.forEach((y, i) => t.handle.discs.pool.setY(i, y));
    t.handle.discs.pool.needsUpdate = true;
    for (const o of hidden) o.visible = true;
    for (const o of lifted) { o.position.y -= LIFT_M; o.updateMatrixWorld(true); }
    for (const x of made) x.dispose();
    scene.background = savedBackground;
    scene.fog = savedFog;
    camera.layers.mask = savedMask;
    gl.setClearColor(clear.setRGB(r, g, b), savedAlpha);
    gl.setRenderTarget(savedTarget);
    gl.autoClear = savedAutoClear;
    target.dispose();
  }
  const ids = new Uint8Array(width * height);
  for (let i = 0; i < ids.length; i++) ids[i] = out[i * 4]!;
  return ids;
}
