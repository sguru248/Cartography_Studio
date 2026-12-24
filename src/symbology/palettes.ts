/** Colour helpers and palettes. `cb: true` marks ramps that stay readable with common colour-vision deficiencies. */
export type RGBA = [number, number, number, number];

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n) ? [128, 128, 128] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** t > 0 mixes toward white, t < 0 toward black. */
export function mixTone(hex: string, t = 0): string {
  if (!t) return hex;
  const to = t > 0 ? 255 : 0; const k = Math.min(1, Math.abs(t));
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r + (to - r) * k, g + (to - g) * k, b + (to - b) * k);
}
export function lerpHex(a: string, b: string, t: number): string {
  const p = hexToRgb(a), q = hexToRgb(b);
  return rgbToHex(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
}
export const luminance = (hex: string) => { const [r, g, b] = hexToRgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

export interface Ramp { id: string; name: string; type: 'sequential' | 'diverging' | 'categorical'; colors: string[]; cb?: boolean }

export const RAMPS: Ramp[] = [
  { id: 'lagoon', name: 'Lagoon', type: 'sequential', cb: true, colors: ['#e6f1e4', '#a9d6c5', '#5fb0ac', '#2a7f8e', '#17506b', '#0d2a47'] },
  { id: 'ember', name: 'Ember', type: 'sequential', cb: true, colors: ['#fdf0cf', '#f9c980', '#ee9350', '#d4573a', '#9c2b35', '#561a30'] },
  { id: 'moss', name: 'Moss', type: 'sequential', cb: true, colors: ['#f3f2d6', '#cbd99a', '#93b86b', '#578f4f', '#2b6440', '#143a2c'] },
  { id: 'plum', name: 'Plum', type: 'sequential', cb: true, colors: ['#f7e9ee', '#e3b8cc', '#c484ab', '#96568b', '#643567', '#351c41'] },
  { id: 'ink', name: 'Ink wash', type: 'sequential', cb: true, colors: ['#f4efe4', '#d0cabd', '#a19c94', '#716d6a', '#444142', '#1e1c20'] },
  { id: 'firefly', name: 'Firefly', type: 'sequential', cb: true, colors: ['#1d2f6f', '#2560c9', '#19a7e0', '#35e6d0', '#b8ffb0', '#fffde0'] },
  { id: 'lava', name: 'Lava', type: 'sequential', cb: true, colors: ['#2a1140', '#6b1d5c', '#b3305a', '#ec5a3c', '#ffa33a', '#fff0a0'] },
  { id: 'hypso', name: 'Imhof heights', type: 'sequential', colors: ['#7fa58a', '#b5c391', '#e6d9a2', '#e2b583', '#c98f76', '#f3ece6'] },
  { id: 'tidal', name: 'Tidal', type: 'diverging', cb: true, colors: ['#8c4a1f', '#d29a5a', '#f1ddb9', '#eef0ea', '#a8d2cf', '#4d9a9c', '#185a63'] },
  { id: 'fever', name: 'Fever', type: 'diverging', cb: true, colors: ['#234f8d', '#6b9ac9', '#c3d8e6', '#f5f0e6', '#f3c3a4', '#db7650', '#9b2a2a'] },
  { id: 'orchid', name: 'Orchid and leaf', type: 'diverging', cb: true, colors: ['#71306f', '#b27db0', '#e4cfe2', '#f4f2ee', '#cfe0c0', '#7fae69', '#2f6a35'] },
  { id: 'atlas', name: 'School atlas', type: 'categorical', colors: ['#e8a598', '#a9c79b', '#f0d28a', '#a8bfdb', '#c9add0', '#eebb8c', '#9fcdc4', '#d9cfae', '#d08fa3', '#b7b7e0', '#c4d47e', '#cfc6c0'] },
  { id: 'clear', name: 'Clear signal', type: 'categorical', cb: true, colors: ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#d55e00', '#56b4e9', '#f0e442', '#5b5b5b'] },
  { id: 'poster', name: 'Park poster', type: 'categorical', colors: ['#2f5d50', '#e07a3f', '#f2c14e', '#30506e', '#a63d40', '#8aa36f', '#d9a679', '#6d4c5b', '#6ba3a8', '#3d3a4b'] },
  { id: 'neon', name: 'Neon', type: 'categorical', colors: ['#00e5ff', '#ff3d9a', '#b6ff3d', '#ffb03d', '#a27bff', '#3dffb0', '#ff5d3d', '#fff45c', '#5c8dff', '#ff8df2'] },
  { id: 'felt', name: 'Craft box', type: 'categorical', colors: ['#c8443c', '#e9a23b', '#4f8a5b', '#3e6fa3', '#8b5a9b', '#e2cfa8', '#d77a94', '#5aa3a0', '#7a5137', '#94a83f'] },
];
export const rampById = (id: string) => RAMPS.find(r => r.id === id) ?? RAMPS[0];

export function sampleRamp(ramp: Ramp, n: number, reverse = false): string[] {
  const c = reverse ? [...ramp.colors].reverse() : ramp.colors;
  if (ramp.type === 'categorical') return Array.from({ length: n }, (_, i) => c[i % c.length]);
  if (n <= 1) return [c[Math.floor(c.length * 0.6)]];
  return Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * (c.length - 1); const k = Math.min(c.length - 2, Math.floor(t));
    return lerpHex(c[k], c[k + 1], t - k);
  });
}

/** 3x3 bivariate schemes, indexed [field2 class][field1 class]. */
export const BIVARIATE: { id: string; name: string; grid: string[][] }[] = [
  { id: 'dusk', name: 'Dusk', grid: [['#e8e6ec', '#aec3dc', '#5b9bc8'], ['#e2b2c3', '#a391b8', '#5670a4'], ['#cf5f85', '#8f4579', '#3b2f66']] },
  { id: 'meadow', name: 'Meadow', grid: [['#ebebe0', '#b5d3a7', '#5fae62'], ['#ecc98f', '#b1a566', '#5c8043'], ['#dd8a2f', '#9c6426', '#4b4320']] },
];
