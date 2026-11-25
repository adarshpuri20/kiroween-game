// Castle detail boxes (characters-feel-world task 17.2): magenta lit windows, faint circuit lines and merlons. Pure
// geometry: no scene, no GL, no Math.random. Every box is a separate small part with one flat colour.
import { BoxGeometry, type BufferGeometry } from "three";
import { mulberry32 } from "../prng";
import { CAP_HIGH, CAP_LOW, CIRCUIT_CYAN, CIRCUIT_MAGENTA, paintedBoxAt, paintGradient, WINDOW_MAGENTA } from "./castle-palette";
import { HALL, HALL_WINDOW_X, HALL_WINDOW_Y, KEEP, KEEP_WINDOW_Y, TOWERS } from "./castle-layout";

const WIN_W = 1.4;
const WIN_H = 3.2;
const WIN_D = 0.5;

function windowAt(x: number, y: number, z: number, w = WIN_W, h = WIN_H): BufferGeometry {
  return paintedBoxAt(w, h, WIN_D, x, y, z, WINDOW_MAGENTA);
}

/** Magenta lit windows on the front (+z) and back (-z) of the keep, the hall and each tower. */
export function windowParts(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    for (const y of KEEP_WINDOW_Y) out.push(windowAt(0, y, s * (KEEP.z / 2)));
    for (const x of HALL_WINDOW_X) {
      for (const y of HALL_WINDOW_Y) out.push(windowAt(x, y, s * (HALL.z / 2)));
    }
    for (const t of TOWERS) {
      const apothem = t.r * Math.cos(Math.PI / 6);
      out.push(windowAt(t.x, t.top - 3, s * apothem, 0.9, 2.4));
    }
  }
  return out;
}

/** Faint circuit lines: cyan on the keep and hall faces, one magenta line up each tower. */
export function circuitParts(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const keepH = KEEP.topY - KEEP.baseY;
  for (const s of [-1, 1]) {
    for (const x of [-5.5, 5.5]) out.push(paintedBoxAt(0.3, keepH * 0.8, 0.3, x, KEEP.baseY + keepH / 2, s * (KEEP.z / 2 + 0.1), CIRCUIT_CYAN));
    out.push(paintedBoxAt(HALL.x1 - HALL.x0 - 4, 0.3, 0.3, (HALL.x0 + HALL.x1) / 2, -5.5, s * (HALL.z / 2 + 0.1), CIRCUIT_CYAN));
    for (const t of TOWERS) {
      const y0 = KEEP.baseY;
      const y1 = t.top - 1;
      out.push(paintedBoxAt(0.3, y1 - y0, 0.3, t.x + t.r * 0.35, (y0 + y1) / 2, s * (t.r * 0.866 + 0.1), CIRCUIT_MAGENTA));
    }
  }
  return out;
}

/** Flat merlon boxes along the front and back edges of the hall roof; heights vary a little with the seed. */
export function merlonParts(seed: number): BufferGeometry[] {
  const rand = mulberry32(seed ^ 0xca57);
  const out: BufferGeometry[] = [];
  for (let x = HALL.x0 + 2; x <= HALL.x1 - 2; x += 5) {
    for (const s of [-1, 1]) {
      const h = 2.2 + rand();
      const g = new BoxGeometry(2.4, h, 1.6);
      g.translate(x, HALL.topY + h / 2, s * (HALL.z / 2 - 0.8));
      out.push(paintGradient(g, CAP_LOW, CAP_HIGH));
    }
  }
  return out;
}
