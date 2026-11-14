// Bats drifting high above the maze. Pure and deterministic: a function of seed, index and tick.
import type { CanvasSize, Extent } from "../render/layout";
import { projectToCanvas, type CameraPose, type PixelPoint } from "./camera";
import { hash32 } from "./prng";
import type { Vec3 } from "./world";

export const BAT_COUNT = 6;
export const BAT_HEIGHT = 45;
export const BAT_WINGSPAN = 2.4;

export type Bat = { x: number; y: number; z: number; yaw: number; wingspan: number };

export function batCount(reduceMotion: boolean): number {
  return reduceMotion ? 0 : BAT_COUNT;
}

const unit = (seed: number, i: number, salt: number): number => hash32(hash32(seed | 0, i | 0), salt) / 4294967296;

/** Position of bat `i` on a closed Lissajous path around the extent centre, in Scene_Space. */
export function batAt(seed: number, i: number, tick: number, extent: Extent): Bat {
  const cx = (extent.minX + extent.maxX) / 2;
  const cy = (extent.minY + extent.maxY) / 2;
  const rx = Math.max((extent.maxX - extent.minX) / 2, 20) * (0.5 + 0.4 * unit(seed, i, 1));
  const ry = Math.max((extent.maxY - extent.minY) / 2, 20) * (0.5 + 0.4 * unit(seed, i, 2));
  const w = (2 * Math.PI) / (1200 + 400 * unit(seed, i, 3)); // radians per tick, 20 to 27 s per loop
  const phase = 2 * Math.PI * unit(seed, i, 4);
  const a = tick * w + phase;
  const lx = cx + rx * Math.sin(a);
  const ly = cy + ry * Math.sin(2 * a + 0.7);
  const dx = rx * w * Math.cos(a);
  const dy = 2 * ry * w * Math.cos(2 * a + 0.7);
  return { x: lx, y: BAT_HEIGHT, z: -ly, yaw: Math.atan2(dx, -dy), wingspan: BAT_WINGSPAN };
}

/**
 * True when the bat stays clear of every actor: its projected position is at least
 * two actor radii (CSS px) from each actor's projected position. A bat behind the camera is clear.
 */
export function batAvoidsActors(
  pose: CameraPose,
  canvas: CanvasSize,
  bat: Pick<Bat, "x" | "y" | "z">,
  actors: readonly Vec3[],
  actorRadiusPx: number,
): boolean {
  const b: PixelPoint | null = projectToCanvas(pose, canvas, bat);
  if (b === null) return true;
  for (const actor of actors) {
    const a = projectToCanvas(pose, canvas, actor);
    if (a !== null && Math.hypot(a.x - b.x, a.y - b.y) < 2 * actorRadiusPx) return false;
  }
  return true;
}
