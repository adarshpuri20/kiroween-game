import { describe, expect, it } from 'vitest';
import { placeTreats, treatDistances } from '../../maze/treats';

describe('treatDistances', () => {
  it('gives zero Treats when L <= S', () => {
    expect(treatDistances(5, 12)).toEqual([]);
    expect(treatDistances(12, 12)).toEqual([]);
    expect(treatDistances(0, 12)).toEqual([]);
  });

  it('gives one centred Treat just above S', () => {
    expect(treatDistances(12.002, 12)).toEqual([6.001]);
  });

  it('uses first = (L - (n - 1) * S) / 2 on a 50 m Corridor with S = 12', () => {
    // n = 4, first = (50 - 36) / 2 = 7
    expect(treatDistances(50, 12)).toEqual([7, 19, 31, 43]);
  });

  it('centres the Treats symmetrically when L is an exact multiple of S', () => {
    // n = 3, first = (36 - 24) / 2 = 6
    expect(treatDistances(36, 12)).toEqual([6, 18, 30]);
  });

  it('does not drift on floating-point inputs such as 0.3 / 0.1', () => {
    expect(treatDistances(0.3, 0.1)).toEqual([0.05, 0.15, 0.25]);
  });

  it('keeps every Treat strictly inside the Corridor', () => {
    const d = treatDistances(50, 12);
    expect(d[0]!).toBeGreaterThan(0);
    expect(d[d.length - 1]!).toBeLessThan(50);
  });
});

describe('placeTreats', () => {
  it('sorts by Corridor_ID in UTF-16 order, then distance, and skips short Corridors', () => {
    const treats = placeTreats(
      [
        { id: '2-3', length: 26 },
        { id: '10-11', length: 50 },
        { id: '4-5', length: 3 },
      ],
      12,
    );
    expect(treats.filter((t) => t.corridorId === '4-5')).toEqual([]);
    expect(treats.map((t) => t.corridorId)).toEqual([
      '10-11',
      '10-11',
      '10-11',
      '10-11',
      '2-3',
      '2-3',
    ]);
    // 2-3: n = 2, first = (26 - 12) / 2 = 7
    expect(treats.filter((t) => t.corridorId === '2-3').map((t) => t.distance)).toEqual([7, 19]);
    const ten = treats.filter((t) => t.corridorId === '10-11').map((t) => t.distance);
    expect(ten).toEqual([7, 19, 31, 43]);
  });

  it('returns an empty list for no Corridors', () => {
    expect(placeTreats([], 12)).toEqual([]);
  });
});
