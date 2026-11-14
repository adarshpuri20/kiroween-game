// Turns the pure actor part lists into Three groups, and updates them in place each frame.
// Part lists are authored at about 10 to 16 m; the inner group scales them to WOODY_HEIGHT / WOLFY_HEIGHT.
import { Group, Mesh, type BufferGeometry, type Material } from "three";
import {
  partsBounds,
  WOLFY_ACTIVE_PARTS,
  WOLFY_DEN_PARTS,
  WOLFY_FRIGHTENED_PARTS,
  WOLFY_HEIGHT,
  WOODY_HEIGHT,
  WOODY_PARTS,
  type MonsterPartSet,
  type Part,
  type PartMaterial,
  type WolfyForm,
  type WolfyMaterial,
} from "./actors";
import type { Materials } from "./materials";
import { mergeParts, partGeometry } from "./mesh-parts";
import { ACTOR_RENDER_ORDER } from "./readability";

function add(parent: Group, geometry: BufferGeometry | null, material: Material, name: string): Mesh | null {
  if (!geometry) return null;
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.renderOrder = ACTOR_RENDER_ORDER;
  parent.add(mesh);
  return mesh;
}

export type WoodyRig = { root: Group; inner: Group; tail: Mesh };
export type WolfyRig = {
  root: Group;
  inner: Group;
  forms: Record<"active" | "frightened" | "den", Group>;
  tints: { frightened: Mesh | null; den: Mesh | null };
};

/** Scale that turns the authored part height into the model height. */
export const WOODY_SCALE = WOODY_HEIGHT / partsBounds(WOODY_PARTS).height;
export const WOLFY_SCALE = WOLFY_HEIGHT / partsBounds(WOLFY_ACTIVE_PARTS).height;

export function createWoody(m: Materials): WoodyRig {
  const root = new Group();
  root.name = "woody";
  const inner = new Group();
  inner.scale.setScalar(WOODY_SCALE);
  root.add(inner);
  const tailPart = WOODY_PARTS.find((p) => p.name === "tail") as Part;
  const body = WOODY_PARTS.filter((p) => p.name !== "tail");
  add(inner, mergeParts(body, 1, (p) => p.material === "fur"), m.woody.body, "woodyBody");
  add(inner, mergeParts(body, 1, (p) => p.material === "furDark" || p.material === "ear"), m.woody.dark, "woodyDark");
  add(inner, mergeParts(body, 1, (p) => p.material === "eye" || p.material === "nose"), m.woody.face, "woodyFace");
  const tail = add(
    inner,
    partGeometry({ ...tailPart, pos: [0, 0, 0], rotZ: 0 }, 1),
    m.woody.body,
    "woodyTail",
  ) as Mesh;
  tail.position.set(tailPart.pos[0], tailPart.pos[1], tailPart.pos[2]);
  tail.rotation.z = tailPart.rotZ ?? 0;
  return { root, inner, tail };
}

/** The Three material for each part material a monster uses. */
export type ActorLook = Partial<Record<PartMaterial, Material>>;

const ACTIVE_ORDER: readonly PartMaterial[] = ["body", "bodyDark", "fang", "spark", "glowEye"];
const OTHER_ORDER: readonly PartMaterial[] = ["fang", "spark", "eye"];
const isTint = (p: Part): boolean => p.material === "body" || p.material === "bodyDark";

/**
 * Builds a monster rig from its three part lists. Active form: one merged mesh per part material. Frightened and den
 * forms: one tinted mesh (body and bodyDark, swapped by `applyWolfyForm`) plus one mesh per remaining material
 * (eye, and fang or spark, which are left out of the tint). At most 4 meshes per visible form.
 */
export function createMonster(
  m: Materials, name: string, set: MonsterPartSet, look: ActorLook, scale: number, meshPrefix = name,
): WolfyRig {
  const root = new Group();
  root.name = name;
  const inner = new Group();
  inner.scale.setScalar(scale);
  root.add(inner);
  const forms = {} as WolfyRig["forms"];
  const tints: WolfyRig["tints"] = { frightened: null, den: null };
  for (const key of ["active", "frightened", "den"] as const) {
    const g = new Group();
    g.name = `${name}-${key}`;
    const parts = set[key];
    if (key === "active") {
      for (const mat of ACTIVE_ORDER) {
        const material = look[mat];
        if (material) add(g, mergeParts(parts, 1, (p) => p.material === mat), material, `${meshPrefix}-${mat}`);
      }
    } else {
      tints[key] = add(g, mergeParts(parts, 1, isTint), m.wolfyTint.pale, `${meshPrefix}-tint`);
      for (const mat of OTHER_ORDER) {
        const material = look[mat];
        if (material) add(g, mergeParts(parts, 1, (p) => p.material === mat), material, `${meshPrefix}-${mat}`);
      }
    }
    inner.add(g);
    forms[key] = g;
  }
  return { root, inner, forms, tints };
}

export function createWolfy(m: Materials, name = "wolfy"): WolfyRig {
  const look: ActorLook = { body: m.wolfy.body, bodyDark: m.wolfy.dark, glowEye: m.wolfy.glowEye, eye: m.wolfy.eye };
  const set: MonsterPartSet = {
    active: WOLFY_ACTIVE_PARTS, frightened: WOLFY_FRIGHTENED_PARTS, den: WOLFY_DEN_PARTS,
  };
  return createMonster(m, name, set, look, WOLFY_SCALE, "wolfy");
}

function groupKey(form: WolfyForm): "active" | "frightened" | "den" {
  return form === "active" ? "active" : form === "den" ? "den" : "frightened";
}

/** Shows one form and picks the tint material. Writes to existing objects only. */
export function applyWolfyForm(rig: WolfyRig, form: WolfyForm, material: WolfyMaterial, m: Materials): void {
  const key = groupKey(form);
  rig.forms.active.visible = key === "active";
  rig.forms.frightened.visible = key === "frightened";
  rig.forms.den.visible = key === "den";
  const tint = key === "frightened" ? rig.tints.frightened : key === "den" ? rig.tints.den : null;
  if (tint) tint.material = m.wolfyTint[material];
}
