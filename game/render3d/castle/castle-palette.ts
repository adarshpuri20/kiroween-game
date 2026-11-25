// Painterly-neon castle palette and detail geometry (characters-feel-world task 2.10, Requirement 33). Pure: no scene,
// no GL, no Math.random. Deep night blues and violets for the stone, magenta and cyan for the faint circuit lines and
// the rim light. Colours are written as a per-vertex `color` attribute so the whole castle stays ONE merged mesh.
import { BoxGeometry, BufferAttribute, Color, type BufferGeometry } from "three";

/** Stone: deep night blue at the foot, violet toward the top of each part. */
export const STONE_LOW = "#0e1233";
export const STONE_HIGH = "#2b1a5c";
/** Conical caps and battlements: darker, near-black violet, so the silhouette outlines read as clean dark edges. */
export const CAP_LOW = "#1a0f3a";
export const CAP_HIGH = "#08051a";
/** Faint circuit lines: cyan on the keep, magenta on the towers. */
export const CIRCUIT_CYAN = "#2fd8f0";
export const CIRCUIT_MAGENTA = "#e03ad0";
/** Rim light colours used by the material (fresnel term), cyan on one side and magenta on the other. */
export const RIM_CYAN = "#33e0ff";
export const RIM_MAGENTA = "#ff3df2";
/** Rim strength (0 to 1 scale on the fresnel term); small, so the rim stays a faint edge light. */
export const RIM_STRENGTH = 0.55;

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

/** One thin box at (x, y, z) of size (w, h, d), painted a single colour. */
function line(w: number, h: number, d: number, x: number, y: number, z: number, colour: string): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paintGradient(g, colour, colour);
}

/**
 * Faint glowing circuit lines: three vertical lines and two cross bars on the front and back faces of the keep (cyan),
 * and one vertical line on the ridge of each tower (magenta). 12 boxes on the keep faces plus 2 on the towers, so
 * about 170 triangles. Inputs are the castle dimensions, so this module does not import castle-mesh (no cycle).
 */
export function circuitLines(
  keep: { x: number; y: number; z: number },
  tower: { radius: number; height: number; offsetX: number },
): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const zFace = keep.z / 2 + 0.15;
  for (const z of [-zFace, zFace]) {
    for (const x of [-8, 0, 8]) out.push(line(0.5, keep.y * 0.7, 0.3, x, -2, z, CIRCUIT_CYAN));
    for (const y of [-14, 10]) out.push(line(18, 0.5, 0.3, 0, y, z, CIRCUIT_CYAN));
  }
  const base = -keep.y / 2;
  for (const sign of [-1, 1]) {
    out.push(line(0.5, tower.height * 0.8, 0.5, sign * tower.offsetX, base + tower.height * 0.45, tower.radius + 0.1, CIRCUIT_MAGENTA));
  }
  return out;
}
