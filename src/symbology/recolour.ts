/** Moves a symbol's main colour to a new one, keeping its lighter and darker relatives in step and leaving unrelated colours alone. */
import { hexToRgb, rgbToHex } from './palettes';

type HSL = [number, number, number];
export function toHsl(r: number, g: number, b: number): HSL {
  r /= 255; g /= 255; b /= 255; const x = Math.max(r, g, b), n = Math.min(r, g, b), l = (x + n) / 2, d = x - n; if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1)); const h = x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, Math.min(1, s), l];
}
export function fromHsl(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s, q = (((h % 360) + 360) % 360) / 60, x = c * (1 - Math.abs((q % 2) - 1)), m = l - c / 2;
  const [r, g, b] = q < 1 ? [c, x, 0] : q < 2 ? [x, c, 0] : q < 3 ? [0, c, x] : q < 4 ? [0, x, c] : q < 5 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const NEUTRAL = 0.12;
/** Lightness follows the shift between the two main colours, while pure white and black stay put. */
const lift = (l: number, from: number, to: number) => clamp(l <= from ? (from ? (l / from) * to : to) : to + ((l - from) / (1 - from || 1)) * (1 - to));

export type Mapper = (r: number, g: number, b: number) => [number, number, number];
export function mapper(fromHex: string, toHex: string): Mapper {
  if (fromHex.toLowerCase() === toHex.toLowerCase()) return (r, g, b) => [r, g, b];
  const f = toHsl(...(hexToRgb(fromHex) as [number, number, number])), t = toHsl(...(hexToRgb(toHex) as [number, number, number])); const grey = f[1] < NEUTRAL;
  return (r, g, b) => {
    // Pale colours count as strongly saturated in HSL, so grey and cream textures are judged by how far apart their channels are.
    const [h, s, l] = toHsl(r, g, b), chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    if (grey) { if ((s >= NEUTRAL && chroma > 0.2) || Math.abs(l - f[2]) > 0.35) return [r, g, b]; return fromHsl(t[0], t[1], lift(l, f[2], t[2])); }
    if (s < 0.06) return [r, g, b];
    const d = ((h - f[0] + 540) % 360) - 180; if (Math.abs(d) > 50) return [r, g, b];
    return fromHsl(t[0] + d, clamp(t[1] * Math.min(1.6, s / f[1])), lift(l, f[2], t[2]));
  };
}

/** Rewrites every [r,g,b,a] colour in a CIM fragment. */
const COLOUR = new Set(['color', 'tintColor', 'fromColor', 'toColor']);
export function recolourCim(x: any, map: Mapper, picture: (url: string) => string | null): any {
  if (Array.isArray(x)) return x.map(v => recolourCim(v, map, picture)); if (!x || typeof x !== 'object') return x;
  const o: any = {};
  for (const [k, v] of Object.entries(x)) o[k] = COLOUR.has(k) && Array.isArray(v) ? [...map(v[0], v[1], v[2]), v[3] ?? 255] : recolourCim(v, map, picture);
  // A white tint means the picture carries its own colours, so the pixels are recoloured instead.
  if (typeof x.url === 'string') { const u = picture(x.url); if (u) o.url = u; }
  return o;
}
export const fade = (x: any, a: number): any => {
  if (a >= 1) return x; if (Array.isArray(x)) return x.map(v => fade(v, a)); if (!x || typeof x !== 'object') return x;
  const o: any = {}; for (const [k, v] of Object.entries(x)) o[k] = COLOUR.has(k) && Array.isArray(v) ? [v[0], v[1], v[2], Math.round((v[3] ?? 255) * a)] : fade(v, a); return o;
};
export const hexOf = (c: number[]) => rgbToHex(c[0], c[1], c[2]);
