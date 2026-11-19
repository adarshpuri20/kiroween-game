// characters-feel-world task 12.3 (Requirements 35.2, 35.6): the term the 12.2 CPU FC5 model was missing for Mummie.
// At Medium and Low the contact blob (contact-blobs.ts) is drawn in the transparent pass, after the opaque ground-disc
// mesh, and the frame check's ID frame draws it as one opaque flat class (`other`, not in id-render.ts BY_NAME) inside
// its whole circle. Where the blob circle lies on an actor's disc the ID frame therefore reads `other`, not `actorDisc`,
// and the disc colour, darkened by the blob alpha, counts in that actor's ring. Mummie's signature gold is the lightest
// monster disc, so at the old blob size her ring gained 600 to 770 pixels at luminance about 0.55 (headless Chrome,
// Medium, portrait: ring mean 0.19 to 0.23, P95 0.60, against 0.07 and 0.30 for her disc-free ring).
import { BLOB_MAX_ALPHA, blobsVisible } from "../../game/render3d/contact-blobs";
import { DISC_Y } from "../../game/render3d/ground-discs";
import { acesFilmic, hexToLinear, linearToSrgb } from "../../game/render3d/pipeline/shading-model";
import { MONSTER_DISC_COLOURS, WOODY_DISC_COLOUR } from "../../game/render3d/readability";
import type { QualityTier } from "../../game/render3d/quality/tier-selector";
import type { Vec3 } from "../../game/render3d/visibility";
import { displayLum, groundPoint } from "./fc5-terms";
import { blobRadiusFor, type Frame } from "./readability-frame";

/** Linear colour of each actor's disc (woody, wolfy, drac, mummie, franky): the signature colours of readability.ts. */
const DISC_LINEAR: readonly Vec3[] = [WOODY_DISC_COLOUR, ...MONSTER_DISC_COLOURS].map(hexToLinear);

export type DiscHit = { colour: Vec3; keep: number };

/** Blob alpha at `d` (distance over blob radius): `createBlobTexture`, smoothstep falloff, `BLOB_MAX_ALPHA` at the centre. */
export const blobAlphaAt = (d: number): number => BLOB_MAX_ALPHA * (1 - d) * (1 - d) * (3 - 2 * (1 - d));

/**
 * Colour of the topmost actor disc under pixel (x, y) and the share of it that survives the actor blob(s), or null
 * where no actor blob covers a disc pixel, or the tier draws no blobs (High). Pumpkin blobs are left out.
 */
export function discUnderBlob(frame: Frame, tier: QualityTier, x: number, y: number, own = -1, dropOthers = false): DiscHit | null {
  if (!blobsVisible(tier)) return null;
  const g = groundPoint(frame, x, y, DISC_Y);
  if (!g) return null;
  // Task 13.1 (design.md F5.1): the actor's own disc is masked out of its ring, whatever the blob made of those pixels.
  if (own >= 0) {
    const mine = frame.discs.discs[own];
    if (mine && mine.r > 0 && Math.hypot(g[0] - mine.x, g[1] - mine.z) <= mine.r) return null;
  }
  let disc = -1;
  frame.discs.discs.forEach((d, k) => { if (d.r > 0 && Math.hypot(g[0] - d.x, g[1] - d.z) <= d.r) disc = k; });
  if (disc < 0) return null;
  // Task 14.4 (design.md F6.6): another actor's disc is masked out of the ring by position too, whatever the blob made of it.
  if (dropOthers) return null;
  let keep = 1, covered = false;
  for (const s of frame.sources) {
    if (s.slot >= 5) continue;
    const d = Math.hypot(g[0] - s.x, g[1] - s.z) / blobRadiusFor(frame, s, tier);
    if (d > 1) continue;
    covered = true;
    keep *= 1 - blobAlphaAt(d);
  }
  return covered ? { colour: DISC_LINEAR[disc]!, keep } : null;
}

/**
 * Display luminance of a disc pixel under a blob. Medium blends the blob in the linear target before tone mapping; Low
 * draws to the screen, so the disc is tone mapped and encoded first and the blob darkens the encoded value.
 */
export function blobbedDiscLum(tier: QualityTier, hit: DiscHit, bloom: Vec3, x: number, y: number, w: number, h: number): number {
  const c = hit.colour;
  if (tier === "low") {
    const add = acesFilmic(c).map((v) => -linearToSrgb(v) * (1 - hit.keep)) as unknown as Vec3;
    return displayLum(c, tier, x, y, w, h, add);
  }
  return displayLum([c[0] * hit.keep + bloom[0], c[1] * hit.keep + bloom[1], c[2] * hit.keep + bloom[2]], tier, x, y, w, h);
}
