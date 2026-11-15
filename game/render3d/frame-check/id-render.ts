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
import type { BufferGeometry, Material, Mesh, Object3D } from "three";
import { DetailClass } from "../city/strip";
import { GREEN, PLAZA } from "../city/palette";
import { DECK_AREA_Y } from "../city/slab-mesh";
import { MAIN } from "../pipeline/layers";
import { CITY_WALL_FRAGMENT_SHADER, CITY_WALL_VERTEX_SHADER } from "../window-texture";
import { ACTOR_CLASSES, CLASS_ID } from "./classes";
import type { ClassName } from "./classes";
import type { FrameCheckTarget } from "./target";

/** Meshes with one class for the whole mesh. Walls, the deck and street detail are handled apart. */
const BY_NAME: Readonly<Record<string, ClassName>> = {
  mist: "mist",
  sidewalk: "sidewalk",
  asphalt: "asphalt",
  roofs: "roof",
  trees: "tree",
  lampPosts: "lamp",
  lampGlow: "lamp",
  treats: "pickup",
  powerUps: "pickup",
  powerUpFace: "pickup",
  lampPools: "lampPool",
  groundDiscs: "actorDisc",
};

/** Atmosphere that counts as sky: left undrawn so the clear colour (class 0) shows. */
const HIDDEN_NAMES = ["sky", "bats"] as const;

const DETAIL_CLASS: Record<number, ClassName> = {
  [DetailClass.KERB_TOP]: "kerb",
  [DetailClass.KERB_FACE]: "kerb",
  [DetailClass.MARKING]: "laneMarking",
  [DetailClass.CROSSWALK]: "crosswalk",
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
    polygonOffset: orig.polygonOffset,
    polygonOffsetFactor: orig.polygonOffsetFactor,
    polygonOffsetUnits: orig.polygonOffsetUnits,
  });
  m.color = perVertex ? new Color().setRGB(1, 1, 1) : new Color().setRGB(id / 255, 0, 0);
  m.vertexColors = perVertex;
  return m;
}

/** Wall shader that writes `window` or `wall` as its red channel. Shares the real material's uniforms. */
function idWallMaterial(real: ShaderMaterial): ShaderMaterial {
  const fragment = CITY_WALL_FRAGMENT_SHADER.replace(
    "gl_FragColor = vec4(colour, 1.0);",
    `gl_FragColor = vec4((inWindow ? ${CLASS_ID.window}.0 : ${CLASS_ID.wall}.0) / 255.0, 0.0, 0.0, 1.0);`,
  ).replace(/#include <(tonemapping|colorspace|fog)_fragment>/g, "");
  return new ShaderMaterial({
    uniforms: real.uniforms,
    defines: { ...(real.defines ?? {}) },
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

/** Renders the ID frame at `width` x `height` and returns the red channel (class id) of every pixel, rows bottom-up. */
export function renderIdFrame(t: FrameCheckTarget, width: number, height: number): Uint8Array {
  const { gl, scene, camera } = { gl: t.gl, scene: t.handle.scene, camera: t.camera };
  const roots = actorRoots(t);
  const saved: Saved[] = [];
  const made: (Material | BufferGeometry)[] = [];
  const hidden: Object3D[] = [];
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
  try {
    for (const name of HIDDEN_NAMES) {
      const o = scene.getObjectByName(name);
      if (o?.visible) { o.visible = false; hidden.push(o); }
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
    for (const o of hidden) o.visible = true;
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
