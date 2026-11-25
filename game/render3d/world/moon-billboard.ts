// Painted moon billboard (characters-feel-world task 17.3, V.2). One quad, one draw call, one ShaderMaterial: the
// painted disc (assets-src/theme/moon_1903_alpha.png) and a soft violet-to-magenta glow drawn on the same quad, so the
// old blue halo mesh is gone. The quad is anchored in screen space (centre and size in CSS px from moon-placement.ts)
// and sits at the far end of the depth range: the depth test hides it behind the map, castle and characters, and it
// writes no depth. Not fogged. Nothing animates, so Reduce_Motion needs no switch.
import { Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Texture, Vector2, type Scene } from "three";
import type { CanvasSize } from "../../render/layout";
import type { CameraPose } from "../camera";
import { MOON_POSITION } from "../lighting";
import { MAIN } from "../pipeline/layers";
import type { Vec3 } from "../world";
import { MOON_GLOW_RATIO, moonPlacementFor, type MoonPlacement } from "./moon-placement";

/** The disc inside the 515 x 515 image, measured on the file: centre (254, 262) px, radius about 123 px. */
export const MOON_ART_DISC = { size: 515, cx: 254, cy: 262, radius: 123 } as const;
/** Peak glow alpha just outside the disc edge; low enough that pickups stay the brightest thing near it. */
export const MOON_GLOW_ALPHA = 0.4;
export const MOON_GLOW_INNER = "#8f5ae6";
export const MOON_GLOW_OUTER = "#d93f9e";
/** Disc brightness factor: the painted moon stays below the pickups' emissive glow. */
export const MOON_DISC_GAIN = 0.85;

const VERTEX = /* glsl */ `
uniform vec2 uCentreNdc;
uniform vec2 uHalfNdc;
varying vec2 vQuad;
void main() {
  vQuad = position.xy;
  gl_Position = vec4(uCentreNdc + position.xy * uHalfNdc, 0.99999, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uGlowInner;
uniform vec3 uGlowOuter;
uniform vec2 uDisc;      // disc centre in the image (uv)
uniform float uDiscUv;   // disc radius in the image (uv)
uniform float uGlowRatio;
uniform float uGlowAlpha;
uniform float uGain;
varying vec2 vQuad;
void main() {
  float r = length(vQuad) * uGlowRatio;            // 1.0 at the disc edge, uGlowRatio at the quad edge
  float t = smoothstep(1.0, uGlowRatio, r);
  float glowA = uGlowAlpha * pow(1.0 - t, 2.0);
  vec3 glowC = mix(uGlowInner, uGlowOuter, t);
  vec4 art = texture2D(uMap, uDisc + vQuad * uGlowRatio * uDiscUv * 0.97);
  float discA = art.a * (1.0 - smoothstep(0.97, 1.0, r));
  float a = discA + glowA * (1.0 - discA);
  if (a <= 0.002) discard;
  vec3 c = (art.rgb * uGain * discA + glowC * glowA * (1.0 - discA)) / a;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}
`;

export function createMoonArtMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uMap: { value: null },
      uCentreNdc: { value: new Vector2(0, 0) },
      uHalfNdc: { value: new Vector2(0, 0) },
      uGlowInner: { value: new Color(MOON_GLOW_INNER) },
      uGlowOuter: { value: new Color(MOON_GLOW_OUTER) },
      uDisc: { value: new Vector2(MOON_ART_DISC.cx / MOON_ART_DISC.size, 1 - MOON_ART_DISC.cy / MOON_ART_DISC.size) },
      uDiscUv: { value: MOON_ART_DISC.radius / MOON_ART_DISC.size },
      uGlowRatio: { value: MOON_GLOW_RATIO },
      uGlowAlpha: { value: MOON_GLOW_ALPHA },
      uGain: { value: MOON_DISC_GAIN },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
    toneMapped: false,
  });
}

/** The billboard mesh. Hidden until the art has loaded and a placement exists (`syncMoonBillboard`). */
export function buildMoonBillboard(material: ShaderMaterial): Mesh {
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.name = "moonBillboard";
  quad.frustumCulled = false; // the vertices are clip-space; the bounding sphere means nothing
  quad.renderOrder = 1; // after the stars, so the disc covers a star behind it
  quad.layers.mask = MAIN;
  quad.visible = false;
  return quad;
}

type BillboardState = { art: boolean; placement: MoonPlacement | null; canvas: CanvasSize | null };
const stateOf = (m: Mesh): BillboardState => (m.userData.moon ??= { art: false, placement: null, canvas: null }) as BillboardState;

/** Writes the uniforms and the visibility from the stored art flag, placement and canvas. */
export function syncMoonBillboard(billboard: Mesh, sphere: Mesh): void {
  const s = stateOf(billboard);
  const show = s.art && s.placement !== null && s.canvas !== null;
  billboard.visible = show;
  sphere.visible = !show; // the code-built moon is the fallback until (and unless) the art is in and placed
  if (!show) return;
  const { cx, cy, diameter } = s.placement!;
  const c = s.canvas!;
  const u = (billboard.material as ShaderMaterial).uniforms;
  const half = (diameter / 2) * MOON_GLOW_RATIO;
  (u.uCentreNdc!.value as Vector2).set((cx / c.width) * 2 - 1, 1 - (cy / c.height) * 2);
  (u.uHalfNdc!.value as Vector2).set((half * 2) / c.width, (half * 2) / c.height);
}

/** The art image is ready: use it as the billboard's map and switch from the sphere to the billboard. */
export function showMoonArt(billboard: Mesh, sphere: Mesh, image: unknown): void {
  const art = new Texture(image as HTMLImageElement);
  art.colorSpace = "srgb";
  art.needsUpdate = true;
  const u = (billboard.material as ShaderMaterial).uniforms;
  (u.uMap!.value as Texture | null)?.dispose();
  u.uMap!.value = art;
  stateOf(billboard).art = true;
  syncMoonBillboard(billboard, sphere);
}

/** Current placement (CSS px), or null before the first fit or when nothing fits. */
export function moonPlacementOf(billboard: Mesh): MoonPlacement | null {
  return stateOf(billboard).placement;
}

/** Called after each camera fit: chooses the placement for this pose and canvas and applies it. */
export function placeMoonForView(
  scene: Scene, pose: CameraPose, canvas: CanvasSize, slabPoints: readonly Vec3[], castlePoints: readonly Vec3[],
): void {
  const billboard = scene.getObjectByName("moonBillboard") as Mesh | undefined;
  const sphere = scene.getObjectByName("moon") as Mesh | undefined;
  const sky = scene.getObjectByName("sky");
  if (!billboard || !sphere || !sky) return;
  const world = { x: sky.position.x + MOON_POSITION.x, y: MOON_POSITION.y, z: sky.position.z + MOON_POSITION.z };
  const s = stateOf(billboard);
  s.placement = moonPlacementFor(pose, canvas, world, slabPoints, castlePoints);
  s.canvas = { width: canvas.width, height: canvas.height };
  syncMoonBillboard(billboard, sphere);
}
