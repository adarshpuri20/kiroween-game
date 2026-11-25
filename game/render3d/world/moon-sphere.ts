// Refined moon (characters-feel-world task 5.3, Requirement 12): a lit 3D sphere with a procedural crater map
// (the fallback moon since task 17.3), the painted billboard sibling and a small bloom proxy. Deterministic: the texture comes from hash32 only.
// Size and position are the pre-5.3 moon's (radius 16 at MOON_POSITION), so the on-screen footprint is unchanged.
// Nothing here animates, so Reduce_Motion has nothing to switch off.
import {
  Color, DataTexture, Mesh, MeshBasicMaterial, MeshStandardMaterial, RGBAFormat, SRGBColorSpace,
  SphereGeometry, UnsignedByteType, LinearFilter, RepeatWrapping, type ShaderMaterial,
} from "three";
import { hash32 } from "../../hash32";
import { buildMoonBillboard, createMoonArtMaterial } from "./moon-billboard";
import { MOON_POSITION } from "../lighting";
import { BLOOM } from "../pipeline/layers";

/** Sphere radius in metres. The spec's 8 predates the current 16 m moon; the apparent size is kept. */
export const MOON_RADIUS = 16;
/** Bloom proxy radius: half the sphere, as the spec's 4 is to its 8. */
export const MOON_PROXY_RADIUS = 8;
export const MOON_TEXTURE_SIZE = 64;
const CRATERS = 16;

// Task 17.3: the blue halo mesh and material are gone; the painted billboard (moon-billboard.ts) carries its own glow.
export type MoonMaterials = { moon: MeshStandardMaterial; moonArt: ShaderMaterial };
export type MoonParts = { sphere: Mesh; billboard: Mesh; bloomProxy: Mesh };

const unit = (h: number): number => (h >>> 0) / 4294967296;

/** 64x64 greyscale surface: pale base, soft noise, dark crater bowls with a bright rim. Wraps in x. */
export function moonTexture(seed: number): DataTexture {
  const n = MOON_TEXTURE_SIZE;
  const grey = new Float32Array(n * n).fill(0.86);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) grey[y * n + x] = 0.86 - 0.06 * unit(hash32(seed + 11, y * n + x));
  for (let i = 0; i < CRATERS; i++) {
    const cx = unit(hash32(seed, i * 4)) * n;
    const cy = (0.15 + 0.7 * unit(hash32(seed, i * 4 + 1))) * n;
    const r = 3 + 6 * unit(hash32(seed, i * 4 + 2));
    const depth = 0.12 + 0.18 * unit(hash32(seed, i * 4 + 3));
    for (let y = Math.max(0, Math.floor(cy - r - 2)); y < Math.min(n, Math.ceil(cy + r + 2)); y++) {
      for (let dx = -Math.ceil(r + 2); dx <= Math.ceil(r + 2); dx++) {
        const d = Math.hypot(dx, y - cy) / r;
        const x = (((Math.floor(cx) + dx) % n) + n) % n;
        if (d < 0.85) grey[y * n + x]! -= depth * (1 - d * d);
        else if (d < 1.15) grey[y * n + x]! += 0.05;
      }
    }
  }
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const v = Math.round(Math.min(1, Math.max(0.35, grey[i]!)) * 255);
    data.set([v, v, v, 255], i * 4);
  }
  const tex = new DataTexture(data, n, n, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** The two moon materials. The same map drives colour and emissive, so the moon stays bright whatever the key light does. */
export function createMoonMaterials(seed: number): MoonMaterials {
  const map = moonTexture(seed);
  const tint = new Color("#f3efd8");
  return {
    moon: new MeshStandardMaterial({
      color: tint, map, emissive: tint, emissiveMap: map, emissiveIntensity: 0.9,
      roughness: 0.9, metalness: 0.0, fog: false,
    }),
    moonArt: createMoonArtMaterial(),
  };
}

/**
 * The moon meshes at MOON_POSITION (relative to the sky group). `materials` lets the scene share the ones it disposes.
 * `bloomProxy` is BLOOM-layer only; the caller decides whether to add it (it costs one call in the bloom pass).
 */
export function buildMoonSphere(seed: number, materials: MoonMaterials = createMoonMaterials(seed)): MoonParts {
  const sphere = new Mesh(new SphereGeometry(MOON_RADIUS, 16, 16), materials.moon);
  sphere.name = "moon";
  const billboard = buildMoonBillboard(materials.moonArt);
  const bloomProxy = new Mesh(new SphereGeometry(MOON_PROXY_RADIUS, 6, 6), new MeshBasicMaterial({ color: "#3a3a48", fog: false }));
  bloomProxy.name = "moonBloomProxy";
  bloomProxy.layers.mask = BLOOM;
  for (const m of [sphere, bloomProxy]) m.position.set(MOON_POSITION.x, MOON_POSITION.y, MOON_POSITION.z);
  return { sphere, billboard, bloomProxy };
}
