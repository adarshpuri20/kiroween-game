// Colours for the renderer and a WCAG contrast helper. Pure, no I/O.

export const palette = {
  background: '#1a0b2e',
  text: '#f5eefc',
  streetCore: '#0b0516',
  streetGlow: '#8e5fd1',
  bone: '#fff3d6',
  pumpkin: '#ff9a3c',
  woody: '#f2c27b',
  // Wolfy's 2D sprite colour is its Actor_Disc red.
  wolfy: '#ff4040',
  frightenedWolfy: '#7fe0d0',
  // Disc and 2D sprite colours of the other monsters (Wolfy's disc colour stays #ff4040 in readability.ts).
  drac: '#a35cff',
  mummie: '#e8c547',
  franky: '#3f7bff',
  // Monster eyes and the Franky chest spark.
  eyeLime: '#b8f53c',
  spark: '#9fe0ff',
  asphalt: '#1c1626',
  buildingWall: '#75639a',
  // Agents badge: dark text on pale green (MCP) or amber (local).
  badgeText: '#1a0b2e',
  badgeGreen: '#a8f0b8',
  badgeAmber: '#ffcf70',
} as const;

export type PaletteColour = keyof typeof palette;

/** Colours used for text, checked at 4.5:1 against the background. */
export const TEXT_COLOURS: readonly PaletteColour[] = ['text'];

/** Colours used for sprites and pickups, checked at 3:1 against the street core they are drawn on. */
export const SPRITE_COLOURS: readonly PaletteColour[] = [
  'bone',
  'pumpkin',
  'woody',
  'wolfy',
  'frightenedWolfy',
  'drac',
  'mummie',
  'franky',
];

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance of a `#rrggbb` colour. */
export function relativeLuminance(hex: string): number {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  const digits = m?.[1];
  if (digits === undefined) throw new Error(`Invalid colour: ${hex}`);
  const n = parseInt(digits, 16);
  const r = channel((n >> 16) & 0xff);
  const g = channel((n >> 8) & 0xff);
  const b = channel(n & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, from 1 to 21, symmetric in its arguments. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}
