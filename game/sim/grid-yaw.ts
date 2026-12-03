// Grid_Yaw (play-feel Requirement 3): the camera yaw that lines a map's main street directions up with the screen.
// Pure and deterministic: no time, no randomness, no DOM.
import type { Maze } from "../../maze/types";
import type { Vec } from "../../planner/types";

/** Below this strength (0 = no dominant direction, 1 = a perfect grid) the map keeps yaw 0. */
export const GRID_STRENGTH_MIN = 0.35;

/** Dominant street direction modulo 90 degrees and its strength, from length-weighted segment bearings. */
export function gridDirection(maze: Maze): { angleDeg: number; strength: number } {
  let s = 0;
  let c = 0;
  let total = 0;
  for (const corridor of maze.corridors) {
    const line = corridor.polyline;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!;
      const b = line[i]!;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const w = Math.hypot(dx, dy);
      if (!(w > 0)) continue;
      const t = 4 * Math.atan2(dy, dx);
      s += w * Math.sin(t);
      c += w * Math.cos(t);
      total += w;
    }
  }
  if (!(total > 0)) return { angleDeg: 0, strength: 0 };
  return { angleDeg: normalise((Math.atan2(s, c) / 4) * (180 / Math.PI)), strength: Math.hypot(s, c) / total };
}

/**
 * Camera yaw in degrees, in (-45, 45]. With this yaw the screen's right is the Local_Plane direction
 * (cos yaw, sin yaw) and the screen's up is (-sin yaw, cos yaw), so the dominant streets run along the screen axes.
 * A map with no clear grid keeps 0.
 */
export function gridYawDeg(maze: Maze): number {
  const { angleDeg, strength } = gridDirection(maze);
  if (strength < GRID_STRENGTH_MIN) return 0;
  return angleDeg;
}

/** A Local_Plane direction in screen axes for a camera at `yawDeg` (before any tilt squash). */
export function intoScreenAxes(v: Vec, yawDeg: number): Vec {
  if (yawDeg === 0) return v;
  const y = (yawDeg * Math.PI) / 180;
  const cy = Math.cos(y);
  const sy = Math.sin(y);
  return { x: v.x * cy + v.y * sy, y: -v.x * sy + v.y * cy };
}

function normalise(deg: number): number {
  let d = deg % 90;
  if (d <= -45) d += 90;
  if (d > 45) d -= 90;
  return Math.abs(d) < 1e-9 ? 0 : d;
}
