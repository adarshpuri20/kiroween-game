// The actor rig: root, inner and three Form groups, built once per actor (visual-pipeline-characters task 3.6).
// Each Form holds a body mesh (toon), a glow mesh (bloom parts, monsters only) and one outline mesh. The Forms
// that are not shown are hidden, never rebuilt. All meshes of one actor share one RigUniforms object, so the
// limb, twist, tail and ear angles written each frame (gait/walk-apply.ts) reach the body and the outline.
import { Color, Group, Mesh, type DataTexture, type MeshBasicMaterial, type MeshToonMaterial, type Vector2 } from "three";
import { createGlowMaterial } from "./glow-material";
import { jointConfig } from "./joints";
import type { WolfyMaterial } from "../actors";
import { AO, BLOOM, MAIN, setLayers } from "../pipeline/layers";
import { ACTOR_RENDER_ORDER } from "../readability";
import { buildForm, type FormGeometry } from "./build-geometry";
import { createOutlineMaterial } from "./outline";
import type { CharForm, CharSet, FormKey } from "./parts";
import { createRigUniforms, createToonMaterial, type RigUniforms } from "./toon";
import type { ShaderMaterial } from "three";

export type ActorRig = {
  root: Group;
  inner: Group;
  /** One group per Form, each with body, glow (when the Form has bloom parts) and outline meshes. */
  forms: Record<FormKey, Group>;
  /** The body meshes of the frightened and den Forms, whose material `applyWolfyForm` swaps. */
  tints: { frightened: Mesh | null; den: Mesh | null };
  /** Shared by the toon variants and the outline material. */
  rig: RigUniforms;
  /** One outline mesh per Form. */
  outlines: Mesh[];
  /** Toon variants of the `wolfyMaterial` mapping. `normal` is the active Form's material. */
  tintMaterials: Record<WolfyMaterial, MeshToonMaterial>;
  glowMaterial: MeshBasicMaterial;
  outlineMaterial: ShaderMaterial;
};

/** Objects shared by every actor of a scene. */
export type RigShared = { gradientMap: DataTexture; viewportCss: Vector2 };

/**
 * Multiplier over the near-white vertex colours of the frightened and den Forms (the active Form uses white).
 * The sleepy tint only softens the colour; the contrast rule forbids darkening it.
 */
export const TINT_COLOURS: Readonly<Record<WolfyMaterial, string>> = {
  normal: "#ffffff",
  pale: "#7fe0d0",
  paleFlash: "#ffffff",
  paleBright: "#c8fff4",
  sleepy: "#e4dcf2",
};

const FORM_KEYS: readonly FormKey[] = ["active", "frightened", "den"];
const BODY_LAYERS = MAIN | AO;
const GLOW_LAYERS = MAIN | BLOOM;

function addMesh(parent: Group, mesh: Mesh, name: string, layers: number): Mesh {
  mesh.name = name;
  mesh.renderOrder = ACTOR_RENDER_ORDER;
  setLayers(mesh, layers);
  parent.add(mesh);
  return mesh;
}

function createTints(shared: RigShared, rig: RigUniforms): Record<WolfyMaterial, MeshToonMaterial> {
  const out = {} as Record<WolfyMaterial, MeshToonMaterial>;
  for (const key of Object.keys(TINT_COLOURS) as WolfyMaterial[]) {
    out[key] = createToonMaterial(shared.gradientMap, rig, new Color(TINT_COLOURS[key]).getHex());
  }
  return out;
}

/**
 * Builds the rig for `set`. Forms that share one part list (Woody's three) share their geometry. Meshes are
 * created here and never again: later frames only write uniforms, transforms and `visible`.
 * `frontYaw` turns the Form groups so a part list authored facing +z (Drac, Mummie, Franky) faces +x like the others.
 */
export function createActorRig(name: string, set: CharSet, shared: RigShared, frontYaw = 0): ActorRig {
  const rig = createRigUniforms(jointConfig(name));
  const tintMaterials = createTints(shared, rig);
  const glowMaterial = createGlowMaterial(rig);
  const outlineMaterial = createOutlineMaterial(rig, shared.viewportCss);
  const root = new Group();
  root.name = name;
  const inner = new Group();
  inner.name = `${name}-inner`;
  root.add(inner);
  const built = new Map<CharForm, FormGeometry>();
  const forms = {} as Record<FormKey, Group>;
  const tints: ActorRig["tints"] = { frightened: null, den: null };
  const outlines: Mesh[] = [];
  for (const key of FORM_KEYS) {
    const part = set[key];
    let geo = built.get(part);
    if (!geo) {
      geo = buildForm(part, set.heightM[key]);
      built.set(part, geo);
    }
    const group = new Group();
    group.name = `${name}-${key}`;
    group.rotation.y = frontYaw;
    if (geo.body) {
      const body = addMesh(group, new Mesh(geo.body, tintMaterials.normal), `${name}-${key}-body`, BODY_LAYERS);
      if (key !== "active") {
        body.material = tintMaterials.pale;
        tints[key] = body;
      }
    }
    if (geo.glow) addMesh(group, new Mesh(geo.glow, glowMaterial), `${name}-${key}-glow`, GLOW_LAYERS);
    if (geo.hull) outlines.push(addMesh(group, new Mesh(geo.hull, outlineMaterial), `${name}-${key}-outline`, MAIN));
    inner.add(group);
    forms[key] = group;
  }
  forms.frightened.visible = false;
  forms.den.visible = false;
  return { root, inner, forms, tints, rig, outlines, tintMaterials, glowMaterial, outlineMaterial };
}

/** Releases the rig's materials. Geometries are disposed by the scene traversal. */
export function disposeActorRig(r: ActorRig): void {
  for (const m of Object.values(r.tintMaterials)) m.dispose();
  r.glowMaterial.dispose();
  r.outlineMaterial.dispose();
}
