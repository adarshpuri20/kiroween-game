// ID frame materials of the actor meshes (characters-feel-world task 15.10, design F6.6, Requirement 37.22).
// Development-only: imported by the frame-check id-render only.
// Before this, every actor mesh was drawn in the ID frame with a plain flat material: no `rigged()` vertex chain, so
// the ears, tail, legs and shoulder twist stayed in the rest pose, the glow ignored the twist, and the outline hull
// was not expanded. Any pixel the colour frame drew with the live pose that the rest pose did not cover was classed as
// scenery and counted in the ring of the other monster. Now each mesh part uses the same vertex chain as its colour
// material (same GLSL chunk, same shared rig uniforms), so the ID frame classes every pixel an actor draws.
import { Color, MeshBasicMaterial, NoBlending, ShaderMaterial } from "three";
import type { Material, Object3D } from "three";
import type { ActorRig } from "../characters/rig";
import { RIGGED_GLSL, TWIST_GLSL } from "../characters/rig-glsl";
import { shareRigUniforms } from "../characters/toon";
import type { RigUniforms } from "../characters/toon";

export type ActorMeshPart = "body" | "glow" | "outline";

/** Program keys of the two ID programs (the class id is a uniform, so one program serves every actor). */
export const ID_RIGGED_KEY = "frame-check-id-rigged-v1";
export const ID_GLOW_KEY = "frame-check-id-glow-v1";

/** The part of an actor mesh by its name (`<actor>-<form>-body|glow|outline`, rig.ts), or null for any other mesh. */
export function actorMeshPart(name: string): ActorMeshPart | null {
  const m = /-(body|glow|outline)$/.exec(name);
  return m ? (m[1] as ActorMeshPart) : null;
}

/** The rig whose root is `o` or an ancestor of `o`, or null. */
export function rigOfObject(o: Object3D, rigs: ReadonlyMap<Object3D, ActorRig>): ActorRig | null {
  for (let p: Object3D | null = o; p; p = p.parent) {
    const r = rigs.get(p);
    if (r) return r;
  }
  return null;
}

function flat(orig: Material, id: number): MeshBasicMaterial {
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
  m.color = new Color().setRGB(id / 255, 0, 0);
  return m;
}

/** Body: the toon material's vertex chain (`rigged`), flat class colour. */
function idBodyMaterial(orig: Material, rig: RigUniforms, id: number): MeshBasicMaterial {
  const m = flat(orig, id);
  m.onBeforeCompile = (shader) => {
    shareRigUniforms(shader.uniforms, rig);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", `${RIGGED_GLSL}\nvoid main() {`)
      .replace("#include <begin_vertex>", "vec3 transformed = rigged(vec3(position));");
  };
  m.customProgramCacheKey = () => ID_RIGGED_KEY;
  return m;
}

/** Glow (eyes, sparks): the glow material's vertex chain (`twisted`), flat class colour. */
function idGlowMaterial(orig: Material, rig: RigUniforms, id: number): MeshBasicMaterial {
  const m = flat(orig, id);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTwist = rig.uTwist;
    shader.uniforms.uTwistY = rig.uTwistY;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", `${TWIST_GLSL}\nvoid main() {`)
      .replace("#include <begin_vertex>", "vec3 transformed = twisted(vec3(position));");
  };
  m.customProgramCacheKey = () => ID_GLOW_KEY;
  return m;
}

/** Outline hull: the real vertex shader and uniforms (rig, width, viewport), flat class fragment. */
function idOutlineMaterial(real: ShaderMaterial, id: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...real.uniforms, uId: { value: id / 255 } },
    vertexShader: real.vertexShader,
    fragmentShader: "uniform float uId;\nvoid main() { gl_FragColor = vec4(uId, 0.0, 0.0, 1.0); }",
    side: real.side,
    fog: false,
    blending: NoBlending,
    transparent: real.transparent,
    depthTest: real.depthTest,
    depthWrite: real.depthWrite,
    depthFunc: real.depthFunc,
  });
}

/** The ID material of one actor mesh part, with the same vertex chain as its colour material. */
export function idActorMaterial(part: ActorMeshPart, orig: Material, rig: RigUniforms, id: number): Material {
  if (part === "body") return idBodyMaterial(orig, rig, id);
  if (part === "glow") return idGlowMaterial(orig, rig, id);
  return idOutlineMaterial(orig as ShaderMaterial, id);
}
