// Renderer_2D monster sprites: original vector shapes from canvas path calls, no image files.
// (x, y) is the sprite centre, r its radius. Each sprite is drawn in its Actor_Disc colour.

import { palette } from './palette';
import { drawDenWait, drawFrightenedWolfy, drawWolfy } from './sprites';

const TAU = Math.PI * 2;

/** Disc colour per monster slot: Wolfy, Drac, Mummie, Franky. */
export const MONSTER_DISC_COLOURS: readonly string[] = [palette.wolfy, palette.drac, palette.mummie, palette.franky];

/** A waiting monster is drawn at this fraction of the normal radius. */
export const WAITING_SCALE = 0.7;

export type MonsterMode = 'normal' | 'frightened' | 'waiting';

export type MonsterView = {
  mode: MonsterMode;
  tick: number;
  /** Ticks left on the Frightened_Timer (frightened mode only). */
  remainingTicks?: number;
  tickRate?: number;
  reduceMotion?: boolean;
};

function eyes(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = palette.eyeLime;
  ctx.beginPath();
  for (const ex of [-r * 0.3, r * 0.3]) {
    ctx.moveTo(x + ex + r * 0.12, y);
    ctx.arc(x + ex, y, r * 0.12, 0, TAU);
  }
  ctx.fill();
}

/** Drac: wedge cape, hood triangle over a pale round face. */
export function drawDrac(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string = palette.drac): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x - r * 1.15, y + r);
  ctx.lineTo(x, y - r * 0.3);
  ctx.lineTo(x + r * 1.15, y + r);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.3);
  ctx.lineTo(x - r * 0.85, y + r * 0.2);
  ctx.lineTo(x + r * 0.85, y + r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = palette.text;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.1, r * 0.48, 0, TAU);
  ctx.fill();
  eyes(ctx, x, y - r * 0.15, r * 0.8);
}

/** Mummie: rounded body with two horizontal bandage lines. */
export function drawMummie(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string = palette.mummie): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.1, r, Math.PI, 0);
  ctx.lineTo(x + r, y + r * 0.9);
  ctx.lineTo(x - r, y + r * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = palette.streetCore;
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(x - r, y + r * 0.2);
  ctx.lineTo(x + r, y + r * 0.2);
  ctx.moveTo(x - r, y + r * 0.6);
  ctx.lineTo(x + r, y + r * 0.6);
  ctx.stroke();
  eyes(ctx, x, y - r * 0.35, r);
}

/** Franky: rounded head, two unequal limb blocks, zig-zag seam, small blue chest spark. */
export function drawFranky(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string = palette.franky): void {
  ctx.fillStyle = colour;
  // Unequal limb blocks: a wide tall one on the left, a narrow short one on the right.
  ctx.fillRect(x - r * 1.05, y - r * 0.2, r * 0.7, r * 1.2);
  ctx.fillRect(x + r * 0.55, y - r * 0.1, r * 0.45, r * 0.8);
  // Torso block and rounded head.
  ctx.fillRect(x - r * 0.45, y - r * 0.1, r * 0.9, r * 1.1);
  ctx.beginPath();
  ctx.arc(x, y - r * 0.5, r * 0.62, 0, TAU);
  ctx.fill();
  // Zig-zag seam, off centre, from the head down the torso.
  ctx.strokeStyle = palette.streetCore;
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(x + r * 0.2, y - r * 1.1);
  ctx.lineTo(x + r * 0.05, y - r * 0.8);
  ctx.lineTo(x + r * 0.3, y - r * 0.55);
  ctx.lineTo(x + r * 0.1, y - r * 0.2);
  ctx.lineTo(x + r * 0.3, y + r * 0.1);
  ctx.stroke();
  eyes(ctx, x - r * 0.05, y - r * 0.55, r * 0.9);
  // Chest spark.
  ctx.fillStyle = palette.spark;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.12 + r * 0.14, y + r * 0.45);
  ctx.arc(x - r * 0.12, y + r * 0.45, r * 0.14, 0, TAU);
  ctx.fill();
}

const SHAPES = [drawWolfy, drawDrac, drawMummie, drawFranky] as const;

/** Draws the monster of `slot` (0 Wolfy, 1 Drac, 2 Mummie, 3 Franky) in the given view. */
export function drawMonsterSprite(
  ctx: CanvasRenderingContext2D, slot: number, x: number, y: number, r: number, view: MonsterView,
): void {
  const colour = MONSTER_DISC_COLOURS[slot] ?? palette.wolfy;
  const shape = SHAPES[slot] ?? drawWolfy;
  const still = view.reduceMotion === true;
  const tick = still ? 0 : view.tick;
  if (view.mode === 'waiting') {
    const rw = r * WAITING_SCALE;
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([1.5, 3.5]);
    ctx.beginPath();
    ctx.arc(x, y, rw * 1.45, 0, TAU);
    ctx.stroke();
    ctx.restore();
    if (slot === 0) {
      drawDenWait(ctx, x, y, rw, tick, colour);
    } else {
      shape(ctx, x, y, rw, colour);
      ctx.fillStyle = palette.text;
      ctx.font = `bold ${Math.max(12, Math.round(rw))}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('Zzz', x + rw * 0.8, y - rw * 1.2);
    }
    return;
  }
  if (view.mode === 'frightened') {
    const wobble = still ? 0 : Math.sin(view.tick / 4) * r * 0.08;
    // A still sprite never enters the flash phase (no flashing under Reduce_Motion).
    const remaining = still ? Number.MAX_SAFE_INTEGER : view.remainingTicks ?? 0;
    drawFrightenedWolfy(ctx, x + wobble, y, r, remaining, tick, view.tickRate ?? 60);
    return;
  }
  shape(ctx, x, y, r, colour);
}
