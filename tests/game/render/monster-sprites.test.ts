import { describe, expect, it } from 'vitest';
import { createRecordingCtx } from '../../support/recording-ctx';
import {
  MONSTER_DISC_COLOURS,
  drawMonsterSprite,
  type MonsterView,
} from '../../../game/render/monster-sprites';
import { contrastRatio, palette } from '../../../game/render/palette';

const DISC = ['#ff4040', '#a35cff', '#e8c547', '#3f7bff'];

function record(slot: number, view: MonsterView) {
  const ctx = createRecordingCtx();
  drawMonsterSprite(ctx, slot, 50, 50, 10, view);
  return ctx;
}

const normal: MonsterView = { mode: 'normal', tick: 5 };
const signature = (c: ReturnType<typeof createRecordingCtx>) => JSON.stringify(c.calls);
const pathNames = (c: ReturnType<typeof createRecordingCtx>) =>
  c.names().filter((n) => !n.startsWith('set:'));

describe('monster 2D sprites', () => {
  it('uses the four disc colours', () => {
    expect([...MONSTER_DISC_COLOURS]).toEqual(DISC);
    for (let slot = 0; slot < 4; slot++) {
      expect(record(slot, normal).named('set:fillStyle')[0]?.args[0]).toBe(DISC[slot]);
    }
  });

  it('each sprite issues different path calls', () => {
    const sigs = [0, 1, 2, 3].map((s) => pathNames(record(s, normal)).join(','));
    expect(new Set(sigs).size).toBe(4);
  });

  it('Franky has a seam, unequal limb blocks, a spark, and no green skin', () => {
    const c = record(3, normal);
    const rects = c.named('fillRect');
    expect(rects.length).toBeGreaterThanOrEqual(2);
    expect(rects[0]?.args[2]).not.toBe(rects[1]?.args[2]);
    expect(c.named('lineTo').length).toBeGreaterThanOrEqual(4);
    expect(c.named('set:fillStyle').map((x) => x.args[0])).toContain(palette.spark);
    expect(c.named('set:fillStyle')[0]?.args[0]).not.toMatch(/^#(?:[0-9a-f]{2})[89a-f][0-9a-f]{3}$/i);
  });

  it('every sprite colour has contrast >= 3:1 against the street colour', () => {
    for (const colour of [...DISC, palette.spark, palette.eyeLime, palette.text]) {
      expect(contrastRatio(colour, palette.streetCore)).toBeGreaterThanOrEqual(3);
    }
  });

  it('frightened uses the frightened colour and a wavy edge unlike the normal shape', () => {
    for (let slot = 0; slot < 4; slot++) {
      const scared = record(slot, { mode: 'frightened', tick: 5, remainingTicks: 400 });
      expect(scared.named('set:fillStyle')[0]?.args[0]).toBe(palette.frightenedWolfy);
      expect(scared.named('quadraticCurveTo').length).toBeGreaterThan(0);
      expect(record(slot, normal).named('quadraticCurveTo')).toHaveLength(0);
    }
  });

  it('waiting differs in shape from normal and frightened: small, dotted outline', () => {
    for (let slot = 0; slot < 4; slot++) {
      const wait = record(slot, { mode: 'waiting', tick: 5 });
      expect(wait.named('setLineDash').length).toBeGreaterThan(0);
      expect(wait.texts()).toContain('Zzz');
      expect(pathNames(wait)).not.toEqual(pathNames(record(slot, normal)));
      expect(pathNames(wait)).not.toEqual(
        pathNames(record(slot, { mode: 'frightened', tick: 5, remainingTicks: 400 })),
      );
    }
  });

  it('draws nothing different between ticks under Reduce_Motion', () => {
    for (const mode of ['normal', 'frightened', 'waiting'] as const) {
      for (let slot = 0; slot < 4; slot++) {
        const at = (tick: number) =>
          signature(record(slot, { mode, tick, remainingTicks: 60, reduceMotion: true }));
        expect(at(0)).toBe(at(7));
        expect(at(0)).toBe(at(123));
      }
    }
  });

  it('frightened wobbles without Reduce_Motion', () => {
    const at = (tick: number) =>
      signature(record(1, { mode: 'frightened', tick, remainingTicks: 400 }));
    expect(at(0)).not.toBe(at(3));
  });

  it('draws no image', () => {
    for (let slot = 0; slot < 4; slot++) {
      for (const mode of ['normal', 'frightened', 'waiting'] as const) {
        const c = record(slot, { mode, tick: 1, remainingTicks: 30 });
        expect(c.named('drawImage')).toHaveLength(0);
        expect(c.named('createPattern')).toHaveLength(0);
      }
    }
  });
});
