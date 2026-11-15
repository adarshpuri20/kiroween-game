// Full-screen vignette: one quad drawn last with a radial alpha. Darkens only beyond 70% of the half-diagonal.
import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial } from "three";

export const VIGNETTE_START = 0.7;
export const VIGNETTE_MAX_ALPHA = 0.55;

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
void main() {
  float d = length(vUv - 0.5) / 0.7071;
  float a = smoothstep(uStart, 1.0, d) * uMax;
  gl_FragColor = vec4(0.04, 0.01, 0.1, a);
}`;

export type Vignette = {
  scene: Scene;
  camera: OrthographicCamera;
  dispose(): void;
};

export function createVignette(): Vignette {
  const material = new ShaderMaterial({
    uniforms: { uStart: { value: VIGNETTE_START }, uMax: { value: VIGNETTE_MAX_ALPHA } },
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
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
