// Original vector sprites from canvas path calls. No image files.
// All coordinates are CSS pixels; (x, y) is the sprite centre, r its radius.

import { palette } from './palette';

const TAU = Math.PI * 2;

/** Frightened outline flashes during the last 2 s. */
export const FLASH_SECONDS = 2;
const FLASH_PERIOD_TICKS = 10;

/** A small bone: a bar with two knobs at each end. */
export function drawBone(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const half = size / 2;
  const knob = size * 0.22;
  ctx.fillStyle = palette.bone;
  ctx.fillRect(x - half, y - knob * 0.45, size, knob * 0.9);
  ctx.beginPath();
  for (const sx of [-half, half]) {
    for (const sy of [-knob * 0.6, knob * 0.6]) {
      ctx.moveTo(x + sx + knob, y + sy);
      ctx.arc(x + sx, y + sy, knob, 0, TAU);
    }
  }
  ctx.fill();
}

/** A glowing pumpkin. `pulse` is 0..1 and swells the glow and body slightly. */
export function drawPumpkin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, pulse: number): void {
  const k = 1 + 0.12 * pulse;
  const rr = r * k;
  ctx.fillStyle = palette.pumpkin;
  ctx.beginPath();
  ctx.ellipse(x - rr * 0.35, y, rr * 0.65, rr * 0.9, 0, 0, TAU);
  ctx.ellipse(x + rr * 0.35, y, rr * 0.65, rr * 0.9, 0, 0, TAU);
  ctx.ellipse(x, y, rr * 0.5, rr, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = palette.streetCore;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y - rr);
  ctx.lineTo(x, y + rr);
  ctx.stroke();
  // Stem.
  ctx.fillStyle = palette.woody;
  ctx.fillRect(x - rr * 0.1, y - rr * 1.25, rr * 0.2, rr * 0.3);
  // Carved face.
  ctx.fillStyle = palette.streetCore;
  ctx.beginPath();
  ctx.moveTo(x - rr * 0.4, y - rr * 0.2);
  ctx.lineTo(x - rr * 0.15, y - rr * 0.2);
  ctx.lineTo(x - rr * 0.28, y - rr * 0.5);
  ctx.closePath();
  ctx.moveTo(x + rr * 0.4, y - rr * 0.2);
  ctx.lineTo(x + rr * 0.15, y - rr * 0.2);
  ctx.lineTo(x + rr * 0.28, y - rr * 0.5);
  ctx.closePath();
  ctx.fill();
}

/** Woody: round tan head, floppy ear, dark nose, eye. `facing` is -1 (left) or 1 (right). */
export function drawWoody(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, facing: 1 | -1 = 1): void {
  ctx.fillStyle = palette.woody;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  // Floppy ear: a drooping teardrop on the back side.
  ctx.fillStyle = palette.streetGlow;
  ctx.beginPath();
  ctx.ellipse(x - facing * r * 0.55, y + r * 0.15, r * 0.3, r * 0.6, facing * 0.3, 0, TAU);
  ctx.fill();
  // Snout nose.
  ctx.fillStyle = palette.streetCore;
  ctx.beginPath();
  ctx.arc(x + facing * r * 0.85, y + r * 0.1, r * 0.2, 0, TAU);
  ctx.fill();
  // Eye.
  ctx.beginPath();
  ctx.arc(x + facing * r * 0.3, y - r * 0.25, r * 0.13, 0, TAU);
  ctx.fill();
}

/** Wolfy: angular head in its disc red, pointed ears, lime eyes. */
export function drawWolfy(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string = palette.wolfy,
): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x - r, y - r * 1.25); // left ear tip
  ctx.lineTo(x - r * 0.35, y - r * 0.7);
  ctx.lineTo(x + r * 0.35, y - r * 0.7);
  ctx.lineTo(x + r, y - r * 1.25); // right ear tip
  ctx.lineTo(x + r * 0.95, y + r * 0.1);
  ctx.lineTo(x + r * 0.35, y + r); // chin
  ctx.lineTo(x - r * 0.35, y + r);
  ctx.lineTo(x - r * 0.95, y + r * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = palette.eyeLime;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.65, y - r * 0.2);
  ctx.lineTo(x - r * 0.15, y - r * 0.05);
  ctx.lineTo(x - r * 0.6, y + r * 0.15);
  ctx.closePath();
  ctx.moveTo(x + r * 0.65, y - r * 0.2);
  ctx.lineTo(x + r * 0.15, y - r * 0.05);
  ctx.lineTo(x + r * 0.6, y + r * 0.15);
  ctx.closePath();
  ctx.fill();
}

/** True while the dash outline is in its "off" flash phase. Pure, for tests and the renderer. */
export function flashOff(remainingTicks: number, tickRate: number, tick: number): boolean {
  if (remainingTicks > FLASH_SECONDS * tickRate) return false;
  return Math.floor(tick / FLASH_PERIOD_TICKS) % 2 === 1;
}

/**
 * Frightened Wolfy: round pale body, wavy hem, X eyes, dashed outline.
 * In the last 2 s the dash pattern flashes between two patterns.
 */
export function drawFrightenedWolfy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  remainingTicks: number,
  tick: number,
  tickRate = 60,
): void {
  const waves = 4;
  const hemY = y + r * 0.8;
  const amp = r * 0.18;
  const step = (2 * r) / waves;

  ctx.fillStyle = palette.frightenedWolfy;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.1, r, Math.PI, 0); // round dome
  ctx.lineTo(x + r, hemY);
  for (let i = 0; i < waves; i += 1) {
    const x0 = x + r - i * step;
    ctx.quadraticCurveTo(x0 - step / 2, hemY + (i % 2 === 0 ? amp : -amp) * 2, x0 - step, hemY);
  }
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = palette.text;
  ctx.lineWidth = 2;
  ctx.setLineDash(flashOff(remainingTicks, tickRate, tick) ? [2, 8] : [6, 4]);
  ctx.stroke();
  ctx.restore();

  // X eyes.
  ctx.strokeStyle = palette.streetCore;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const ex of [-r * 0.4, r * 0.4]) {
    const s = r * 0.15;
    ctx.moveTo(x + ex - s, y - r * 0.3 - s);
    ctx.lineTo(x + ex + s, y - r * 0.3 + s);
    ctx.moveTo(x + ex + s, y - r * 0.3 - s);
    ctx.lineTo(x + ex - s, y - r * 0.3 + s);
  }
  ctx.stroke();
}

/** Den_Wait: Wolfy sleeping with a "Zzz" above. */
export function drawDenWait(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, tick: number, colour: string = palette.wolfy,
): void {
  drawWolfy(ctx, x, y, r, colour);
  const bob = Math.sin(tick / 20) * r * 0.15;
  ctx.fillStyle = palette.text;
  ctx.font = `bold ${Math.max(12, Math.round(r))}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Zzz', x + r * 0.8, y - r * 1.2 + bob);
}
