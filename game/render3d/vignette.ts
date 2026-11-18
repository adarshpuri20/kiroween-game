// Full-screen vignette: one quad drawn last with a radial alpha. Darkens only beyond 70% of the half-diagonal.
import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial } from "three";
import { TENSION_ALPHA_MAX, TENSION_COLOUR } from "./proximity-tension";

export const VIGNETTE_START = 0.7;
export const VIGNETTE_MAX_ALPHA = 0.55;

/** Low tier has no grade pass: at full grey this flat grey wash over the scene stands in for the greyscale. */
export const LOW_WASH_ALPHA = 0.75;

export const VIGNETTE_COLOUR = [0.04, 0.01, 0.1] as const;

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = `
varying vec2 vUv;
uniform float uStart;
uniform float uMax;
uniform float uWash;
uniform float uTension;
void main() {
  float d = length(vUv - 0.5) / 0.7071;
  float a = smoothstep(uStart, 1.0, d) * mix(uMax, ${TENSION_ALPHA_MAX.toFixed(2)}, uTension);
  vec3 edge = mix(vec3(0.04, 0.01, 0.1), vec3(${TENSION_COLOUR.map((n) => n.toFixed(2)).join(", ")}), uTension);
  vec3 col = mix(edge, vec3(0.16, 0.16, 0.18), uWash);
  gl_FragColor = vec4(col, max(a, uWash * ${LOW_WASH_ALPHA.toFixed(2)}));
}`;

export type Vignette = {
  scene: Scene;
  camera: OrthographicCamera;
  /** Shader uniforms: `uMax` (vignette alpha) and `uWash` (0 to 1 grey wash, death beat). */
  uniforms: Record<string, { value: number }>;
  dispose(): void;
};

export function createVignette(): Vignette {
  const material = new ShaderMaterial({
    uniforms: { uStart: { value: VIGNETTE_START }, uMax: { value: VIGNETTE_MAX_ALPHA }, uWash: { value: 0 }, uTension: { value: 0 } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const geometry = new PlaneGeometry(2, 2);
  const mesh = new Mesh(geometry, material);
  mesh.name = "vignette";
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    scene,
    camera,
    uniforms: material.uniforms as Record<string, { value: number }>,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
