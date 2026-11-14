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
  type Part,
  type WolfyForm,
  type WolfyMaterial,
} from "./actors";
import type { Materials } from "./materials";
import { mergeParts, partGeometry } from "./mesh-parts";
import { ACTOR_RENDER_ORDER } from "./readability";

const FORM_PARTS: Record<"active" | "frightened" | "den", readonly Part[]> = {
  active: WOLFY_ACTIVE_PARTS,
  frightened: WOLFY_FRIGHTENED_PARTS,
  den: WOLFY_DEN_PARTS,
};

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

export function createWolfy(m: Materials): WolfyRig {
  const root = new Group();
  root.name = "wolfy";
  const inner = new Group();
  inner.scale.setScalar(WOLFY_SCALE);
  root.add(inner);
  const forms = {} as WolfyRig["forms"];
  const tints: WolfyRig["tints"] = { frightened: null, den: null };
  for (const key of ["active", "frightened", "den"] as const) {
    const g = new Group();
    g.name = `wolfy-${key}`;
    const parts = FORM_PARTS[key];
    if (key === "active") {
      add(g, mergeParts(parts, 1, (p) => p.material === "body"), m.wolfy.body, "wolfyBody");
      add(g, mergeParts(parts, 1, (p) => p.material === "bodyDark"), m.wolfy.dark, "wolfyDark");
      add(g, mergeParts(parts, 1, (p) => p.material === "glowEye"), m.wolfy.glowEye, "wolfyEyes");
    } else {
      const tint = (p: Part): boolean => p.material === "body" || p.material === "bodyDark";
      tints[key] = add(g, mergeParts(parts, 1, tint), m.wolfyTint.pale, "wolfyTint");
      add(g, mergeParts(parts, 1, (p) => !tint(p)), m.wolfy.eye, "wolfyEyes");
    }
    inner.add(g);
    forms[key] = g;
  }
  return { root, inner, forms, tints };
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
