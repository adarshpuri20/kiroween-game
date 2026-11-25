// Castle solids (characters-feel-world task 17.2): crag, keep with needle spire, hall and spired towers. Pure geometry:
// no scene, no GL, no Math.random. Each part carries a per-vertex `color` (castle-palette) so they merge into one mesh.
import { BoxGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, Vector2, type BufferGeometry } from "three";
import { hash32, mulberry32 } from "../prng";
import { CAP_HIGH, CAP_LOW, paintGradient, STONE_HIGH, STONE_LOW } from "./castle-palette";
import { CRAG, HALL, KEEP, KEEP_SPIRE, TOWERS, TOWER_BASE_Y } from "./castle-layout";

/** Position-based noise in [-0.5, 0.5): the same point always gets the same value (so frustum seams stay closed). */
function noise(x: number, y: number, z: number): number {
  const h = hash32(hash32(Math.round(x * 8), Math.round(y * 8)), Math.round(z * 8));
  return h / 4294967296 - 0.5;
}

/** One jittered frustum of the crag; the bottom ring stays on the floor so the base is flat. */
function cragRing(rTop: number, rBottom: number, y0: number, y1: number): BufferGeometry {
  const g = new CylinderGeometry(rTop, rBottom, y1 - y0, CRAG.sides, 2);
  g.translate(0, (y0 + y1) / 2, 0);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + 0.1 * noise(x, y, z);
    const lift = y > CRAG.bottomY + 0.01 ? 2.2 * noise(z, x, y) : 0;
    p.setXYZ(i, x * k, y + lift, z * k * CRAG.zSquash);
  }
  g.computeVertexNormals();
  return paintGradient(g, CAP_HIGH, STONE_LOW);
}

/** Rocky crag: two jittered frusta plus a few loose boulders at the foot (seeded sizes). */
export function cragParts(seed: number): BufferGeometry[] {
  const out = [
    cragRing(CRAG.rMid, CRAG.rBottom, CRAG.bottomY, CRAG.midY),
    cragRing(CRAG.rTop, CRAG.rMid, CRAG.midY, CRAG.topY),
  ];
  const rand = mulberry32(seed ^ 0xc4a6);
  for (const x of [-30, -17, 13, 26, 31]) {
    const r = 4 + 2 * rand();
    const g = new SphereGeometry(r, 5, 3); // indexed, like every other part, so the parts merge
    g.scale(1, 0.9, 0.4);
    g.translate(x, CRAG.bottomY + r * 0.9, (rand() - 0.5) * 6);
    out.push(paintGradient(g, CAP_HIGH, STONE_LOW));
  }
  return out;
}

/** Spire as a lathe profile (concave, so it reads as a needle); `sides` 4 is rotated to line up with a box. */
function spire(sides: number, profile: Vector2[], x: number, y0: number): BufferGeometry {
  const g = new LatheGeometry(profile, sides);
  if (sides === 4) g.rotateY(Math.PI / 4);
  else if (sides === 6) g.rotateY(Math.PI / 6);
  g.translate(x, y0, 0);
  return g;
}

/** Keep body (stone gradient) and its needle spire (dark cap gradient). */
export function keepParts(): BufferGeometry[] {
  const h = KEEP.topY - KEEP.baseY;
  const body = new BoxGeometry(KEEP.x, h, KEEP.z);
  body.translate(0, KEEP.baseY + h / 2, 0);
  const cap = spire(4, KEEP_SPIRE.map(([r, y]) => new Vector2(r, y)), 0, 0);
  return [paintGradient(body, STONE_LOW, STONE_HIGH), paintGradient(cap, CAP_LOW, CAP_HIGH)];
}

/** The long low hall beside the keep. */
export function hallParts(): BufferGeometry[] {
  const g = new BoxGeometry(HALL.x1 - HALL.x0, HALL.topY - HALL.baseY, HALL.z);
  g.translate((HALL.x0 + HALL.x1) / 2, (HALL.baseY + HALL.topY) / 2, 0);
  return [paintGradient(g, STONE_LOW, STONE_HIGH)];
}

/** Five thin towers: a six-sided shaft with a corbel flare, and a concave spire cone on top. */
export function towerParts(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (const t of TOWERS) {
    const shaft = new LatheGeometry([new Vector2(t.r, TOWER_BASE_Y), new Vector2(t.r, t.top)], 6);
    shaft.rotateY(Math.PI / 6);
    shaft.translate(t.x, 0, 0);
    out.push(paintGradient(shaft, STONE_LOW, STONE_HIGH));
    const c = t.r + 0.8;
    const profile = [
      new Vector2(c, t.top), new Vector2(c, t.top + 1), new Vector2(t.r * 0.45, t.top + 1 + t.spire * 0.55),
      new Vector2(0, t.top + 1 + t.spire),
    ];
    out.push(paintGradient(spire(6, profile, t.x, 0), CAP_LOW, CAP_HIGH));
  }
  return out;
}
