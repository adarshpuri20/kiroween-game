// Glow (eye, spark) material: a MeshBasicMaterial that turns with the shoulder twist, so the eyes follow the head
// (task 15.2, design G.4). It reads only the twist uniforms of the actor's RigUniforms. One small program for all actors.
import { MeshBasicMaterial } from "three";
import { TWIST_GLSL } from "./rig-glsl";
import type { RigUniforms } from "./toon";

export const GLOW_CACHE_KEY = "char-glow-twist-v1";

export function createGlowMaterial(uniforms: RigUniforms): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ vertexColors: true, fog: false });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTwist = uniforms.uTwist;
    shader.uniforms.uTwistY = uniforms.uTwistY;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", `${TWIST_GLSL}\nvoid main() {`)
      .replace("#include <begin_vertex>", "vec3 transformed = twisted(vec3(position));");
  };
  m.customProgramCacheKey = () => GLOW_CACHE_KEY;
  return m;
}
