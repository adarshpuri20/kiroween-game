/**
 * Tree geometry and the instanced mesh (visual-city-shape task 13.4, Requirements 12.2, 12.5, 12.6, 12.7).
 * One merged geometry of 26 triangles (a 20-triangle squashed icosahedron crown plus a 6-triangle
 * three-sided trunk), one InstancedMesh on the MAIN layer only: not in AO, not in the Bloom_Set.
 * Sway runs in the vertex shader from one shared uniform pair (tick, motion on/off); no per-instance CPU work.
 */
import { BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from "three";
import { MAIN } from "../pipeline/layers";
import { hexToLinear } from "../pipeline/shading-model";
import type { QualityTier } from "../quality/tier-selector";
import { toScene } from "../world";
import { TREE_CROWN, TREE_TRUNK } from "./palette";
import { SWAY_AMPLITUDE_RAD, SWAY_PERIOD_TICKS, SWAY_PHASE_PER_INDEX } from "./trees";
import type { Tree } from "./trees";

export const TREE_TRIANGLES = 26;
export const TREE_HEIGHT_M = 7.4;
const CROWN_CENTRE_Y = 4.6;
const CROWN_RADIUS = 3.2;
const CROWN_SQUASH = 0.8;
const TRUNK_RADIUS = 0.45;
const TRUNK_HEIGHT = 3.2;
const BASE_SHADE = 0.55;

type V = [number, number, number];

export type TreeGeometryData = { positions: Float32Array; normals: Float32Array; colors: Float32Array };

function icosahedron(): { verts: V[]; faces: [number, number, number][] } {
  const t = (1 + Math.sqrt(5)) / 2;
  const raw: V[] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  const verts = raw.map((v): V => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return [(v[0] / l) * CROWN_RADIUS, CROWN_CENTRE_Y + (v[1] / l) * CROWN_RADIUS * CROWN_SQUASH, (v[2] / l) * CROWN_RADIUS];
  });
  const faces: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  return { verts, faces };
}

/** Merged crown and trunk, non-indexed, flat normals, vertex colours (linear) darker at the base. */
export function buildTreeGeometryData(): TreeGeometryData {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const crown = hexToLinear(TREE_CROWN);
  const trunk = hexToLinear(TREE_TRUNK);
  const tri = (a: V, b: V, c: V, centre: V, rgb: readonly number[]): void => {
    let n: V = [
      (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    ];
    const mid: V = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    let [p, q, r] = [a, b, c];
    if (n[0] * (mid[0] - centre[0]) + n[1] * (mid[1] - centre[1]) + n[2] * (mid[2] - centre[2]) < 0) {
      [q, r] = [r, q];
      n = [-n[0], -n[1], -n[2]];
    }
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const v of [p, q, r]) {
      pos.push(v[0], v[1], v[2]);
      nor.push(n[0] / l, n[1] / l, n[2] / l);
      const shade = BASE_SHADE + (1 - BASE_SHADE) * Math.min(1, Math.max(0, v[1] / TREE_HEIGHT_M));
      col.push(rgb[0]! * shade, rgb[1]! * shade, rgb[2]! * shade);
    }
  };

  const { verts, faces } = icosahedron();
  const crownCentre: V = [0, CROWN_CENTRE_Y, 0];
  for (const [i, j, k] of faces) tri(verts[i]!, verts[j]!, verts[k]!, crownCentre, crown);

  const ring: V[] = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2;
    return [TRUNK_RADIUS * Math.cos(a), 0, TRUNK_RADIUS * Math.sin(a)];
  });
  const trunkCentre: V = [0, TRUNK_HEIGHT / 2, 0];
  for (let i = 0; i < 3; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % 3]!;
    const a2: V = [a[0], TRUNK_HEIGHT, a[2]];
    const b2: V = [b[0], TRUNK_HEIGHT, b[2]];
    tri(a, b, b2, trunkCentre, trunk);
    tri(a, b2, a2, trunkCentre, trunk);
  }
  return { positions: Float32Array.from(pos), normals: Float32Array.from(nor), colors: Float32Array.from(col) };
}

const SWAY_GLSL_VERTEX = `
#include <begin_vertex>
{
  float swayAngle = uSwayMotion * ${SWAY_AMPLITUDE_RAD.toFixed(6)}
    * sin(uSwayTick * 6.2831853 / ${SWAY_PERIOD_TICKS.toFixed(1)} + float(gl_InstanceID) * ${SWAY_PHASE_PER_INDEX.toFixed(4)});
  transformed.x += swayAngle * position.y;
}`;

/** Tree material: Lambert with vertex colours, plus the sway uniform pair `uSwayTick` and `uSwayMotion`. */
export function createTreeMaterial(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ color: "#ffffff", vertexColors: true });
  const uniforms = { uSwayTick: { value: 0 }, uSwayMotion: { value: 1 } };
  material.userData.swayUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSwayTick = uniforms.uSwayTick;
    shader.uniforms.uSwayMotion = uniforms.uSwayMotion;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uSwayTick;\nuniform float uSwayMotion;")
      .replace("#include <begin_vertex>", SWAY_GLSL_VERTEX);
  };
  return material;
}

const M = new Matrix4();
const P = new Vector3();
const S = new Vector3();
const Q = new Quaternion();
const UP = new Vector3(0, 1, 0);

/**
 * One instanced mesh for all `trees` (one draw call, MAIN layer only), or null on the Low tier or when
 * there are no trees. The caller applies `selectTrees(..., DETAIL.treeScale)` before this call.
 */
export function createTreeMesh(trees: readonly Tree[], tier: QualityTier): InstancedMesh | null {
  if (tier === "low" || trees.length === 0) return null;
  const data = buildTreeGeometryData();
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(data.positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(data.normals, 3));
  geometry.setAttribute("color", new BufferAttribute(data.colors, 3));
  const mesh = new InstancedMesh(geometry, createTreeMaterial(), trees.length);
  mesh.name = "trees";
  mesh.layers.mask = MAIN;
  mesh.frustumCulled = false;
  trees.forEach((t, i) => {
    const at = toScene(t.x, t.y, t.base);
    P.set(at.x, at.y, at.z);
    Q.setFromAxisAngle(UP, t.yaw);
    S.set(t.scale, t.scale, t.scale);
    mesh.setMatrixAt(i, M.compose(P, Q, S));
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** Writes the shared sway uniform pair. With Reduce_Motion on the motion factor is 0, so trees stand still. */
export function setTreeSway(mesh: InstancedMesh, tick: number, reduceMotion: boolean): void {
  const u = (mesh.material as MeshLambertMaterial).userData.swayUniforms as {
    uSwayTick: { value: number };
    uSwayMotion: { value: number };
  };
  u.uSwayTick.value = tick;
  u.uSwayMotion.value = reduceMotion ? 0 : 1;
}

export function disposeTreeMesh(mesh: InstancedMesh): void {
  mesh.geometry.dispose();
  (mesh.material as MeshLambertMaterial).dispose();
  mesh.dispose();
}
