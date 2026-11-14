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

  it('keeps the 3D asphalt at least 3:1 against the building walls', () => {
    expect(contrastRatio(palette.asphalt, palette.buildingWall)).toBeGreaterThanOrEqual(3);
  });

  it('keeps panel and HUD text pairs at 4.5:1', () => {
    expect(contrastRatio('#ff9a3c', '#2a1347')).toBeGreaterThanOrEqual(4.5); // title on panel
    expect(contrastRatio('#1a0b2e', '#ff9a3c')).toBeGreaterThanOrEqual(4.5); // button text
    expect(contrastRatio('#fff3d6', '#2a1347')).toBeGreaterThanOrEqual(4.5); // bone text on panel
    // HUD strip rgba(26,11,46,0.72) over the brightest possible scene (white): 0.72*c + 0.28*255.
    const blend = (c: number): number => Math.round(0.72 * c + 0.28 * 255);
    const hex = (n: number): string => n.toString(16).padStart(2, '0');
    const strip = `#${hex(blend(26))}${hex(blend(11))}${hex(blend(46))}`;
    expect(contrastRatio('#fff3d6', strip)).toBeGreaterThanOrEqual(4.5);
  });

  it('has sprite colours at least 3:1 against the background and the street core', () => {
    for (const name of SPRITE_COLOURS) {
      expect(contrastRatio(palette[name], palette.background)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(palette[name], palette.streetCore)).toBeGreaterThanOrEqual(3);
    }
  });
});
