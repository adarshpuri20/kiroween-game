import { describe, expect, it } from 'vitest';
import { createRecordingCtx } from '../../support/recording-ctx';
import {
  drawBone,
  drawDenWait,
  drawFrightenedWolfy,
  drawPumpkin,
  drawWolfy,
  drawWoody,
  flashOff,
} from '../../../game/render/sprites';
import { palette } from '../../../game/render/palette';

function record(draw: (ctx: ReturnType<typeof createRecordingCtx>) => void) {
  const ctx = createRecordingCtx();
  draw(ctx);
  return ctx;
}

describe('sprites', () => {
  it('frightened Wolfy records dash and curve calls that normal Wolfy does not', () => {
    const normal = record((c) => drawWolfy(c, 50, 50, 10));
    const scared = record((c) => drawFrightenedWolfy(c, 50, 50, 10, 480, 0));
    expect(normal.named('setLineDash')).toHaveLength(0);
    expect(scared.named('setLineDash').length).toBeGreaterThan(0);
    expect(scared.named('quadraticCurveTo').length).toBeGreaterThan(0);
    expect(normal.named('quadraticCurveTo')).toHaveLength(0);
    expect(scared.names()).not.toEqual(normal.names());
  });

  it('frightened dash pattern changes in the last 2 s only', () => {
    const dash = (remaining: number, tick: number) =>
      record((c) => drawFrightenedWolfy(c, 0, 0, 10, remaining, tick)).named('setLineDash')[0]?.args[0];
    const early = dash(300, 0);
    expect(dash(300, 10)).toEqual(early);
    const a = dash(100, 0);
    const b = dash(100, 10);
    expect(a).toBeDefined();
    expect(a).not.toEqual(b);
    expect(flashOff(121, 60, 10)).toBe(false);
  });

  it('Woody and Wolfy differ by shape and colour', () => {
    const woody = record((c) => drawWoody(c, 50, 50, 10));
    const wolfy = record((c) => drawWolfy(c, 50, 50, 10));
    expect(woody.named('arc').length).toBeGreaterThan(0);
    expect(wolfy.named('arc')).toHaveLength(0);
    expect(wolfy.named('lineTo').length).toBeGreaterThan(woody.named('lineTo').length);
    expect(woody.named('set:fillStyle')[0]?.args[0]).toBe(palette.woody);
    expect(wolfy.named('set:fillStyle')[0]?.args[0]).toBe(palette.wolfy);
  });

  it('draws bone, pumpkin and the Den_Wait Zzz from path calls', () => {
    expect(record((c) => drawBone(c, 5, 5, 8)).named('fill').length).toBeGreaterThan(0);
    expect(record((c) => drawPumpkin(c, 5, 5, 8, 0.5)).named('ellipse').length).toBeGreaterThan(0);
    expect(record((c) => drawDenWait(c, 5, 5, 8, 0)).texts()).toContain('Zzz');
  });

  it('never calls shadowBlur or drawImage', () => {
    const c = record((ctx) => {
      drawBone(ctx, 1, 1, 8);
      drawPumpkin(ctx, 1, 1, 8, 1);
      drawWoody(ctx, 1, 1, 8);
      drawWolfy(ctx, 1, 1, 8);
      drawFrightenedWolfy(ctx, 1, 1, 8, 50, 3);
      drawDenWait(ctx, 1, 1, 8, 3);
    });
    expect(c.named('set:shadowBlur')).toHaveLength(0);
    expect(c.named('drawImage')).toHaveLength(0);
  });
});
