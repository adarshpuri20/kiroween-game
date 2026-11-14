import { describe, expect, it } from 'vitest';
import {
  SPRITE_COLOURS,
  TEXT_COLOURS,
  contrastRatio,
  palette,
} from '../../../game/render/palette';

describe('contrastRatio', () => {
  it('is 21 for black on white and 1 for equal colours', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#336699', '#336699')).toBeCloseTo(1, 5);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#1a0b2e', '#f5eefc')).toBeCloseTo(contrastRatio('#f5eefc', '#1a0b2e'), 10);
  });

  it('rejects malformed colours', () => {
    expect(() => contrastRatio('red', '#ffffff')).toThrow();
  });
});

describe('palette contrast', () => {
  it('has text colours at least 4.5:1 against the background', () => {
    for (const name of TEXT_COLOURS) {
      expect(contrastRatio(palette[name], palette.background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('has sprite colours at least 3:1 against the background and the street core', () => {
    for (const name of SPRITE_COLOURS) {
      expect(contrastRatio(palette[name], palette.background)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(palette[name], palette.streetCore)).toBeGreaterThanOrEqual(3);
    }
  });
});
