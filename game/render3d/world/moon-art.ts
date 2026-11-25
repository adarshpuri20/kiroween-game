// Painterly-neon moon art (characters-feel-world task 5.9, Requirements 33.1 and 33.3): the image
// assets-src/theme/moon_1903_alpha.png becomes the surface map of the existing 3D moon sphere (task 5.3), so the moon
// stays a lit sphere (Requirement 12.3: not a flat disc or a billboard) and adds no draw call.
// The picture is a round disc on a transparent ground. The sphere's UVs are re-projected flat along the direction
// from the moon toward the camera side, scaled so the sphere's silhouette circle covers exactly the disc in the image.
// Fallback: when the file is missing (the glob has no entry, so no request is made) or fails to load, the code-built
// crater texture of task 5.3 stays. Nothing is logged either way; the loader never throws.
import { Float32BufferAttribute, SRGBColorSpace, Texture, type BufferGeometry, type Mesh, type MeshStandardMaterial } from "three";
import { MOON_POSITION } from "../lighting";

const ART_GLOB: Record<string, unknown> = import.meta.glob("../../../assets-src/theme/moon_1903_alpha.png", {
  query: "?url", import: "default", eager: true,
});

/** Pure: the art URL from glob results, or null when the file is missing or the value is not a string. */
export function moonArtUrlFromGlob(found: Readonly<Record<string, unknown>>): string | null {
  for (const path of Object.keys(found).sort()) {
    const url = found[path];
    if (typeof url === "string" && url.length > 0) return url;
  }
  return null;
}

export const MOON_ART_URL: string | null = moonArtUrlFromGlob(ART_GLOB);

/** The disc inside the 515 x 515 image, measured on the file: centre (254, 262) px, radius about 123 px. */
export const MOON_ART_DISC = { size: 515, cx: 254, cy: 262, radius: 123 } as const;
/** Slightly inside the disc edge, so the sphere's rim never samples the transparent ground. */
const EDGE_INSET = 0.97;
/** Rough camera side (relative to the sky group) used only to turn the picture to face the player. */
const VIEW_FROM = { x: 0, y: 220, z: 260 } as const;

/** The part of `HTMLImageElement` the loader uses (handlers typed loosely so the real element fits). */
export type MoonArtImage = { onload: ((ev: never) => unknown) | null; onerror: ((ev: never) => unknown) | null; src: string };

/** Flat (planar) UVs for the sphere's vertex normals: the disc in the image lines up with the sphere seen from VIEW_FROM. */
export function moonDiscUvs(normals: ArrayLike<number>): Float32Array {
  const v = [VIEW_FROM.x - MOON_POSITION.x, VIEW_FROM.y - MOON_POSITION.y, VIEW_FROM.z - MOON_POSITION.z];
  const vl = Math.hypot(v[0]!, v[1]!, v[2]!);
  const vx = v[0]! / vl, vy = v[1]! / vl, vz = v[2]! / vl;
  // right = up x view, then up' = view x right (both unit).
  let rx = vz, ry = 0, rz = -vx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  const ux = vy * rz - vz * ry, uy = vz * rx - vx * rz, uz = vx * ry - vy * rx;
  const { size, cx, cy, radius } = MOON_ART_DISC;
  const k = (radius / size) * EDGE_INSET;
  const out = new Float32Array((normals.length / 3) * 2);
  for (let i = 0; i < normals.length / 3; i++) {
    const nx = normals[i * 3]!, ny = normals[i * 3 + 1]!, nz = normals[i * 3 + 2]!;
    out[i * 2] = cx / size + (nx * rx + ny * ry + nz * rz) * k;
    out[i * 2 + 1] = 1 - cy / size + (nx * ux + ny * uy + nz * uz) * k; // texture v runs up
  }
  return out;
}

/** Swaps the moon's surface map for the art and re-projects the sphere's UVs. Disposes the code-built map. */
export function applyMoonArt(sphere: Mesh, material: MeshStandardMaterial, image: unknown): void {
  const art = new Texture(image as HTMLImageElement);
  art.colorSpace = SRGBColorSpace;
  art.needsUpdate = true;
  const old = material.map;
  material.map = art;
  material.emissiveMap = art;
  material.needsUpdate = true;
  old?.dispose();
  const geo: BufferGeometry = sphere.geometry;
  geo.setAttribute("uv", new Float32BufferAttribute(moonDiscUvs(geo.getAttribute("normal").array), 2));
  sphere.userData.moonArt = true;
}

/**
 * Preloads the art and, only after it has loaded, applies it to the moon. Returns false when nothing was started (no
 * url, or no image could be created, as in a Node test). Never throws, never logs.
 */
export function loadMoonArt(
  sphere: Mesh,
  material: MeshStandardMaterial,
  makeImage: () => MoonArtImage = () => new Image(),
  url: string | null = MOON_ART_URL,
): boolean {
  if (!url) return false;
  try {
    const img = makeImage();
    img.onload = () => {
      try { applyMoonArt(sphere, material, img); } catch { /* keep the code-built moon */ }
    };
    img.onerror = () => undefined;
    img.src = url;
    return true;
  } catch {
    return false;
  }
}
