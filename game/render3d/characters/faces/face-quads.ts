// Head quads (task 9.3, Requirements 32.4, 32.6, 32.7, 32.8). Task 10.1: the size follows face-size.ts, not the footprint. One InstancedMesh `actorFaces` with five instances
// (Woody, then the four monsters), drawn in the main pass only: not in the Bloom_Set, not in AO, not a shadow caster.
// Renderer only: it reads the rigs and writes instance buffers, never the simulation.
import {
  Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type MeshToonMaterial, type ShaderMaterial,
} from "three";
import { MAIN } from "../../pipeline/layers";
import { ACTOR_RENDER_ORDER, MONSTER_DISC_COLOURS, WOODY_DISC_COLOUR } from "../../readability";
import { devLookSlot } from "../dev-look-slot";
import { twistInPlace } from "../joints";
import type { CharSet, FormKey } from "../parts";
import type { ActorRig } from "../rig";
import type { FaceAtlas } from "./face-atlas";
import { createFaceMaterial, createFaceQuadGeometry } from "./face-material";
import { CELL_COUNT, faceUv, FACE_ACTORS } from "./face-layout";
import { createPlaceholderFaceTexture } from "./face-atlas";
import { FACE_QUAD_CAP_M, faceMetrics, faceQuadSize, type FaceMetrics } from "./face-size";

export const FACE_COUNT = FACE_ACTORS.length;
/** Frightened wobble of the face, radians (6 degrees). */
export const FACE_WOBBLE_RAD = (6 * Math.PI) / 180;

type Anchor = { pos: Vector3; size: number };
/** Anchor plus the measured torso and head widths the quad size rule needs (face-size.ts). */
type FormAnchor = Anchor & { metrics: FaceMetrics | null };
/** Draw after the body meshes (same render order band), so the depth-biased quad is the last word on the head. */
export const FACE_RENDER_ORDER = ACTOR_RENDER_ORDER + 0.5;

export type FaceQuads = {
  mesh: InstancedMesh;
  material: ShaderMaterial;
  /** Per-cell brightness gain (index = cell). 1 until the atlas is packed. */
  gains: Float32Array;
  /** Head anchor of each actor and Form, in the inner group's frame (front yaw applied). */
  anchors: Record<FormKey, FormAnchor | null>[];
  cell: InstancedBufferAttribute;
  gain: InstancedBufferAttribute;
  roll: InstancedBufferAttribute;
  tint: InstancedBufferAttribute;
};

/** Head anchor of a Form: the `head` part position turned by the Form's front yaw, and the Form footprint. */
export function headAnchor(set: CharSet, key: FormKey, frontYaw: number): Anchor | null {
  if (key === "den") return null;
  // Drac's head sphere is the part named `face`; every other actor has `head`.
  const head = set[key].find((p) => p.name === "head") ?? set[key].find((p) => p.name === "face");
  if (!head) return null;
  const [x, y, z] = head.pos;
  const c = Math.cos(frontYaw);
  const s = Math.sin(frontYaw);
  return { pos: new Vector3(x * c + z * s, y, -x * s + z * c), size: set.footprintM[key] };
}

export function createFaceQuads(sets: readonly CharSet[], rigs: readonly ActorRig[]): FaceQuads {
  const material = createFaceMaterial(createPlaceholderFaceTexture());
  const mesh = new InstancedMesh(createFaceQuadGeometry(), material, FACE_COUNT);
  mesh.name = "actorFaces";
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = FACE_RENDER_ORDER;
  mesh.layers.mask = MAIN;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const cell = new InstancedBufferAttribute(new Float32Array(FACE_COUNT * 4), 4).setUsage(DynamicDrawUsage);
  const gain = new InstancedBufferAttribute(new Float32Array(FACE_COUNT).fill(1), 1).setUsage(DynamicDrawUsage);
  const roll = new InstancedBufferAttribute(new Float32Array(FACE_COUNT), 1).setUsage(DynamicDrawUsage);
  const tint = new InstancedBufferAttribute(new Float32Array(FACE_COUNT * 3).fill(1), 3).setUsage(DynamicDrawUsage);
  mesh.geometry.setAttribute("aCell", cell);
  mesh.geometry.setAttribute("aGain", gain);
  mesh.geometry.setAttribute("aRoll", roll);
  mesh.geometry.setAttribute("aTint", tint);
  // Static signature colour of each actor (linear), the edge glow colour of task 9.6. Never rewritten.
  const edge = new Float32Array(FACE_COUNT * 3);
  [WOODY_DISC_COLOUR, ...MONSTER_DISC_COLOURS].forEach((hex, k) => {
    const c = new Color(hex);
    edge.set([c.r, c.g, c.b], k * 3);
  });
  mesh.geometry.setAttribute("aEdge", new InstancedBufferAttribute(edge, 3));
  const anchors = sets.map((set, k): Record<FormKey, FormAnchor | null> => {
    const yaw = rigs[k]?.forms.active.rotation.y ?? 0;
    const form = (key: FormKey): FormAnchor | null => {
      const a = headAnchor(set, key, yaw);
      return a ? { ...a, metrics: faceMetrics(set, k, key) } : null;
    };
    return { active: form("active"), frightened: form("frightened"), den: null };
  });
  const faces: FaceQuads = { mesh, material, gains: new Float32Array(CELL_COUNT).fill(1), anchors, cell, gain, roll, tint };
  for (let k = 0; k < FACE_COUNT; k++) writeCell(faces, k, 0);
  return faces;
}

function writeCell(f: FaceQuads, k: number, variant: 0 | 1): void {
  const uv = faceUv(k, variant);
  f.cell.setXYZW(k, uv.u0, uv.v0, uv.du, uv.dv);
  f.gain.setX(k, f.gains[2 * k + variant] ?? 1);
}

/** Swaps the placeholder for the packed atlas and records each cell's gain. */
export function setFaceAtlas(f: FaceQuads, atlas: FaceAtlas): void {
  const old = f.material.uniforms.uAtlas!.value as { dispose(): void };
  f.material.uniforms.uAtlas!.value = atlas.texture;
  old.dispose();
  for (const c of atlas.cells) f.gains[c.cell] = c.gain;
  if (import.meta.env.DEV) devLookSlot.atlas?.(f.gains);
}

const SCRATCH_POS = new Vector3();
const SCRATCH_SCALE = new Vector3();
const SCRATCH_MATRIX = new Matrix4();
const IDENTITY_Q = new Quaternion();

/**
 * Writes the five instances for this frame: anchor on the head (so bob and lean carry over), size = Form footprint times
 * the actor scale, the normal or frightened cell, the frightened tint and wobble. A den Form or an absent monster
 * collapses to a zero-size quad. Reduce_Motion: no wobble. No allocation.
 */
export function updateFaceQuads(f: FaceQuads, rigs: readonly ActorRig[], tick: number, reduceMotion: boolean): void {
  for (let k = 0; k < FACE_COUNT; k++) {
    const rig = rigs[k];
    const shown = rig !== undefined && rig.root.visible;
    const frightened = shown && rig.forms.frightened.visible;
    const anchor = !shown ? null : f.anchors[k]![frightened ? "frightened" : "active"];
    if (!rig || !anchor || !(rig.forms.active.visible || frightened)) {
      f.mesh.setMatrixAt(k, SCRATCH_MATRIX.makeScale(0, 0, 0));
      continue;
    }
    rig.inner.updateWorldMatrix(true, false);
    SCRATCH_POS.copy(anchor.pos);
    // The head turns with the shoulder twist (task 15.2): the same rotation the shader gives the head vertices.
    twistInPlace(SCRATCH_POS, rig.rig.uTwist.value, rig.rig.uTwistY.value.x, rig.rig.uTwistY.value.y);
    SCRATCH_POS.applyMatrix4(rig.inner.matrixWorld);
    const d = anchor.metrics ? faceQuadSize(anchor.metrics, rig.inner.scale.y) : Math.min(FACE_QUAD_CAP_M, anchor.size * rig.inner.scale.y);
    SCRATCH_SCALE.set(d, d, d);
    f.mesh.setMatrixAt(k, SCRATCH_MATRIX.compose(SCRATCH_POS, IDENTITY_Q, SCRATCH_SCALE));
    const variant = frightened ? 1 : 0;
    writeCell(f, k, variant);
    f.roll.setX(k, frightened && !reduceMotion ? Math.sin(tick * 0.3) * FACE_WOBBLE_RAD : 0);
    const mat = rig.tints.frightened?.material as MeshToonMaterial | undefined;
    const flash = frightened && mat !== undefined && mat !== rig.tintMaterials.pale;
    if (flash) f.tint.setXYZ(k, mat.color.r, mat.color.g, mat.color.b);
    else f.tint.setXYZ(k, 1, 1, 1);
  }
  f.mesh.instanceMatrix.needsUpdate = true;
  f.cell.needsUpdate = true;
  f.gain.needsUpdate = true;
  f.roll.needsUpdate = true;
  f.tint.needsUpdate = true;
}

export function disposeFaceQuads(f: FaceQuads): void {
  f.mesh.geometry.dispose();
  (f.material.uniforms.uAtlas!.value as { dispose(): void }).dispose();
  f.material.dispose();
  f.mesh.dispose();
}
