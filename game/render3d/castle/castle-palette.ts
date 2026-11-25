// Painterly-neon castle palette and detail geometry (characters-feel-world task 2.10, Requirement 33). Pure: no scene,
// no GL, no Math.random. Deep night blues and violets for the stone, magenta and cyan for the faint circuit lines and
// the rim light. Colours are written as a per-vertex `color` attribute so the whole castle stays ONE merged mesh.
import { BoxGeometry, BufferAttribute, Color, type BufferGeometry } from "three";

/** Stone: deep night blue at the foot, violet toward the top of each part. */
export const STONE_LOW = "#0e1233";
/** Task 17.2 (B): navy, not violet (the old #2b1a5c read lilac). */
export const STONE_HIGH = "#1b2f66";
/** Conical caps and battlements: darker, near-black navy, so the silhouette outlines read as clean dark edges. */
export const CAP_LOW = "#12214a";
export const CAP_HIGH = "#060a1c";
/** Faint circuit lines: cyan on the keep, magenta on the towers. */
export const CIRCUIT_CYAN = "#2fd8f0";
export const CIRCUIT_MAGENTA = "#e03ad0";
/**
 * Lit window colour (task 17.2). The castle shader treats a vertex colour with red above 0.8, green below 0.2 and blue
 * above 0.4 (linear) as a lit window and adds it to the emissive light; no other palette colour meets that test.
 */
export const WINDOW_MAGENTA = "#ff2bd6";
/** Glow colour (task 17.2 B: navy-blue, was lilac #6a3a96); `emissiveIntensity` (0 at idle) scales it. */
export const CASTLE_GLOW_COLOUR = "#0f1a45";
/** Rim light colours used by the material (fresnel term), cyan on one side and magenta on the other. */
export const RIM_CYAN = "#33e0ff";
export const RIM_MAGENTA = "#ff3df2";
/** Rim strength (0 to 1 scale on the fresnel term); small, so the rim stays a faint edge light. */
export const RIM_STRENGTH = 0.55;
/** Share of magenta mixed into the cyan rim on the east-facing side (the rim is mostly cyan, as in the key art). */
export const RIM_MAGENTA_SHARE = 0.3;

/** Writes a `color` attribute that blends `low` to `high` by the vertex height across the geometry's y range. */
export function paintGradient(g: BufferGeometry, low: string, high: string): BufferGeometry {
  const pos = g.getAttribute("position");
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(1e-6, maxY - minY);
  const a = new Color(low);
  const b = new Color(high);
  const c = new Color();
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    c.copy(a).lerp(b, (pos.getY(i) - minY) / span);
    out[i * 3] = c.r;
    out[i * 3 + 1] = c.g;
    out[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new BufferAttribute(out, 3));
  return g;
}

/** One box at (x, y, z) of size (w, h, d), painted a single colour (windows and circuit lines). */
export function paintedBoxAt(w: number, h: number, d: number, x: number, y: number, z: number, colour: string): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paintGradient(g, colour, colour);
}
