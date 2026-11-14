import { describe, expect, it } from 'vitest';
import { fitTransform, toScreen } from '../../../game/render/layout';

describe('fitTransform', () => {
  it('fits a wide extent by width, centred, y flipped', () => {
    const t = fitTransform({ minX: 0, minY: 0, maxX: 200, maxY: 100 }, { width: 420, height: 400 }, 10);
    expect(t.scale).toBe(2);
    // x: 0 -> 10, 200 -> 410
    expect(toScreen(t, 0, 0).x).toBeCloseTo(10);
    expect(toScreen(t, 200, 0).x).toBeCloseTo(410);
    // height 200 centred in 400: north (y=100) at 100, south (y=0) at 300
    expect(toScreen(t, 0, 100).y).toBeCloseTo(100);
    expect(toScreen(t, 0, 0).y).toBeCloseTo(300);
  });

  it('fits a tall extent by height and keeps the aspect ratio', () => {
    const t = fitTransform({ minX: -50, minY: -100, maxX: 50, maxY: 100 }, { width: 600, height: 220 }, 10);
    expect(t.scale).toBe(1);
    const a = toScreen(t, -50, -100);
    const b = toScreen(t, 50, 100);
    expect(b.x - a.x).toBeCloseTo(100);
    expect(a.y - b.y).toBeCloseTo(200);
    expect((a.x + b.x) / 2).toBeCloseTo(300);
  });

  it('reserves a larger top margin for the HUD', () => {
    const t = fitTransform(
      { minX: 0, minY: 0, maxX: 100, maxY: 100 },
      { width: 300, height: 300 },
      { side: 10, top: 60 },
    );
    expect(t.scale).toBeCloseTo(2.3);
    expect(toScreen(t, 0, 100).y).toBeGreaterThanOrEqual(60 - 1e-9);
    expect(toScreen(t, 0, 0).y).toBeLessThanOrEqual(290 + 1e-9);
  });

  it('returns scale 0, not NaN, for degenerate input', () => {
    const flat = fitTransform({ minX: 0, minY: 0, maxX: 0, maxY: 0 }, { width: 100, height: 100 }, 10);
    expect(flat.scale).toBe(0);
    const tiny = fitTransform({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, { width: 10, height: 10 }, 10);
    expect(tiny.scale).toBe(0);
    expect(Number.isFinite(tiny.offsetX) && Number.isFinite(tiny.offsetY)).toBe(true);
  });
});
