import { describe, expect, it } from 'vitest';
import { advance } from '../../../game/loop/accumulator';

const DT = 1000 / 60;

describe('advance', () => {
  it('clamps a long frame to 250 ms', () => {
    const r = advance(0, 5000, DT);
    expect(r.ticks).toBe(15);
  });

  it('honours a custom maxFrameMs', () => {
    expect(advance(0, 1000, DT, 100).ticks).toBe(6);
  });

  it('gives one Tick for a 16.67 ms frame', () => {
    const r = advance(0, 16.67, DT);
    expect(r.ticks).toBe(1);
    expect(r.acc).toBeLessThan(DT);
  });

  it('gives 0 or 1 Ticks per 144 Hz frame and 60 Ticks per second', () => {
    let acc = 0;
    let total = 0;
    const frame = 1000 / 144;
    for (let i = 0; i < 144; i++) {
      const r = advance(acc, frame, DT);
      expect(r.ticks).toBeLessThanOrEqual(1);
      acc = r.acc;
      total += r.ticks;
    }
    expect(total).toBeGreaterThanOrEqual(59);
    expect(total).toBeLessThanOrEqual(60);
  });

  it('keeps a leftover below one Tick', () => {
    const r = advance(5, 10, DT);
    expect(r.ticks).toBe(0);
    expect(r.acc).toBeCloseTo(15, 10);
    const s = advance(10, 30, DT);
    expect(s.ticks).toBe(2);
    expect(s.acc).toBeGreaterThanOrEqual(0);
    expect(s.acc).toBeLessThan(DT);
  });
});
