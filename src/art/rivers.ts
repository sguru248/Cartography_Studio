/** River models: how rivers and basins are placed, coloured and drawn. */
import type { Theme } from '../poster/poster';
import { hexToRgb, lerpHex, luminance, rgbToHex } from '../symbology/palettes';
import { project, type Size, type View } from './frame';
import type { Basins, Rivers } from './river-pack';

export type Model = 'basins' | 'order' | 'flow' | 'sea' | 'system' | 'patch';
export const MODELS: { id: Model; name: string; note: string }[] = [
  { id: 'basins', name: 'River basins', note: 'Every river system has its own colour.' }, { id: 'order', name: 'Stream order', note: 'From first small streams to great rivers (Strahler order).' }, { id: 'flow', name: 'Flow', note: 'Width and colour show the average water carried.' },
  { id: 'sea', name: 'Distance to the sea', note: 'Colour shows how far the water still has to travel. Some rivers end inland, and there it is the distance to that end.' }, { id: 'system', name: 'One river system', note: 'Click any river on the map to light up everything that drains into it.' }, { id: 'patch', name: 'Basin patchwork', note: 'Drainage areas as coloured shapes.' },
];
/** `many` tells basins apart, `ramp` goes from little to much. */
export interface Palette { id: string; name: string; many: string[]; ramp: string[] }
export const PALETTES: Palette[] = [
  { id: 'spectrum', name: 'Spectrum', many: ['#ff4d6d', '#ff8a3d', '#ffc93c', '#b7e04a', '#4fd17a', '#2fd3c3', '#36a9f5', '#5a78ff', '#9a5cff', '#e052d8', '#ff7ab0', '#7fd6ff'], ramp: ['#3d4fb8', '#2b9fe0', '#3fd6b0', '#c8e65a', '#ffb03a', '#ff4d6d'] },
  { id: 'reef', name: 'Reef', many: ['#ff6f61', '#ffa58a', '#ffd3a8', '#48c9b0', '#1f9e9a', '#7fe0d2', '#2d7fb8', '#f78fb3', '#c8e6a0', '#f7b267'], ramp: ['#1f6f8b', '#2fa8a3', '#7fe0c8', '#ffd3a8', '#ff8f73', '#ff5a5a'] },
  { id: 'embers', name: 'Embers', many: ['#ffd166', '#ffab4c', '#ff8038', '#f7582f', '#d93a3a', '#b02a4c', '#ff9e80', '#ffe3a3', '#8f2f5f', '#e8743b'], ramp: ['#7a2048', '#b32c43', '#e4502f', '#ff8a34', '#ffc355', '#fff0b8'] },
  { id: 'aurora', name: 'Aurora', many: ['#3df5a5', '#21d0c0', '#29a3e8', '#6b7cff', '#a96bff', '#e07bff', '#8dffcf', '#5ce1ff', '#c6b3ff', '#46c86f'], ramp: ['#4a3fb0', '#7a5cff', '#3f9df5', '#25d3c8', '#5af5a0', '#e3ffc2'] },
  { id: 'delta', name: 'Delta', many: ['#2f8f5b', '#6cb65a', '#b5cf5b', '#e2c65a', '#c98d3f', '#8a6a3a', '#3f9f98', '#7fb8a4', '#d8a96a', '#547a3f'], ramp: ['#8a6a3a', '#c39a4a', '#d9cb62', '#8fbf5a', '#3f9f6a', '#1f7f86'] },
  { id: 'ice', name: 'Ice melt', many: ['#9fd8ff', '#5cb8f2', '#2f8fd8', '#8ea6ff', '#c3d2ff', '#4fd0dd', '#a5ecec', '#6f86d6', '#3aa6b8', '#d9ecff'], ramp: ['#3a56a8', '#3f82d0', '#4fb3e8', '#86d8f2', '#c2effa', '#ffffff'] },
  { id: 'carnival', name: 'Carnival', many: ['#ff2e88', '#ffd400', '#00c2d1', '#ff7a00', '#8f3dff', '#26c95b', '#ff5c5c', '#2f7bff', '#ff9ed0', '#b6e300'], ramp: ['#5b2dc9', '#b02fe0', '#ff2e88', '#ff7a3a', '#ffc21a', '#fff27a'] },
  { id: 'clay', name: 'Clay and ink', many: ['#b5543c', '#d98e63', '#7d3b36', '#3f5d73', '#6f93a6', '#c9a27a', '#8a7f5c', '#a86f7a', '#50716a', '#e0b896'], ramp: ['#50716a', '#6f93a6', '#c9a27a', '#d98e63', '#b5543c', '#7d3b36'] },
];
function spin(hex: string, turn: number, light = 0) { let [r, g, b] = hexToRgb(hex).map(v => v / 255); const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; let h = 0; const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0; if (d) h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + turn + 720) % 360; const L = Math.max(0.12, Math.min(0.92, l + light)), c = (1 - Math.abs(2 * L - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), q = L - c / 2; [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return rgbToHex((r + q) * 255, (g + q) * 255, (b + q) * 255); }
/** Colours made from the page's own theme. */
export function themePalette(t: Theme): Palette { const dark = luminance(t.bg) < 0.4, [a, b, c] = t.roads, d = dark ? 1 : -1; return { id: 'theme', name: 'Match the theme', many: [a, b, spin(a, 28), spin(a, -28), spin(b, 0, 0.12 * d), c, spin(a, 14, 0.14 * d), spin(b, -22), spin(a, -14, -0.12 * d), spin(b, 24, 0.06 * d)], ramp: [lerpHex(t.bg, c, 0.6), c, lerpHex(c, b, 0.6), b, a, ...(dark ? [lerpHex(a, '#ffffff', 0.5)] : [])] }; }
export const paletteFor = (id: string, t: Theme) => PALETTES.find(p => p.id === id) ?? themePalette(t);
export const along = (c: string[], t: number) => { const q = Math.max(0, Math.min(1, t)) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(q)); return lerpHex(c[i], c[i + 1], q - i); };

/** The smallest drained area to show, so that lines keep their distance on the page. `km` is the width of 1000 page units. `detail` goes from 0 to 100. */
export const smallest = (km: number, detail: number) => ((40 * 0.06 ** (detail / 100) * km) / 1000) ** 2;

/** Links placed on the page. Arrays are in step. */
export interface Laid { n: number; off: Int32Array; pts: Float32Array; id: Int32Array; size: Int32Array; tag: Uint8Array; root: Int32Array; dn: Float32Array; q: Float32Array; up: Float32Array; ord: Uint8Array; min: number }
export function lay(rs: Rivers[], view: View, s: Size, min: number): Laid {
  let n = 0, m = 0; for (const r of rs) for (let i = 0; i < r.n; i++) if (r.up[i] >= min) { n++; m += r.off[i + 1] - r.off[i]; }
  const at = project(view, s), pts = new Float32Array(m * 2), off = new Int32Array(n + 1); const L: Laid = { n: 0, off, pts, id: new Int32Array(n), size: new Int32Array(n), tag: new Uint8Array(n), root: new Int32Array(n), dn: new Float32Array(n), q: new Float32Array(n), up: new Float32Array(n), ord: new Uint8Array(n), min }; let k = 0, o = 0;
  for (const r of rs) for (let i = 0; i < r.n; i++) { if (r.up[i] < min) continue; const a = r.off[i] * 2, b = r.off[i + 1] * 2; at.many(r.xy, a, b, pts, o); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, bad = false; for (let j = o; j < o + b - a; j += 2) { const x = pts[j], y = pts[j + 1]; if (x !== x) { bad = true; break; } if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (bad || x1 < -20 || y1 < -20 || x0 > s.w + 20 || y0 > s.h + 20) continue;
    L.id[k] = r.id[i]; L.size[k] = r.size[i]; L.tag[k] = r.tag[i]; L.root[k] = r.root[i]; L.dn[k] = r.dn[i]; L.q[k] = r.q[i]; L.up[k] = r.up[i]; L.ord[k] = r.ord[i]; o += b - a; off[++k] = o / 2; }
  L.n = k; return L;
}
/** The link nearest a spot on the page, or the greatest river when no spot is given. */
export function nearest(L: Laid, x?: number, y?: number, reach = 30): number {
  let best = -1; if (x === undefined || y === undefined) { for (let i = 0; i < L.n; i++) if (best < 0 || L.up[i] > L.up[best]) best = i; return best; }
  let near = Infinity; for (let i = 0; i < L.n; i++) for (let j = L.off[i]; j < L.off[i + 1] - 1; j++) { const ax = L.pts[j * 2], ay = L.pts[j * 2 + 1], dx = L.pts[j * 2 + 2] - ax, dy = L.pts[j * 2 + 3] - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0; let d = Math.hypot(ax + t * dx - x, ay + t * dy - y); d -= Math.min(20, 1.7 * Math.log2(L.up[i] / L.min + 1)); if (d < near) { near = d; best = i; } }
  return near <= reach ? best : -1;
}
export interface RiverStyle { model: Model; weight: number; contrast: number; glow: number }
const STEPS = 40, BINS = 14;
/** Draws in page units. `picked` is the link whose upstream lights up. */
export function drawRivers(g: CanvasRenderingContext2D, L: Laid, t: Theme, p: Palette, o: RiverStyle, picked = -1) {
  if (!L.n) return; const flow = o.model === 'flow', val = flow ? L.q : L.up; let hi = 0, lo = Infinity, far = 1, top = 1, low = 99; for (let i = 0; i < L.n; i++) { const v = Math.max(1e-3, val[i]); if (v > hi) hi = v; if (v < lo) lo = v; if (L.dn[i] > far) far = L.dn[i]; if (L.ord[i] > top) top = L.ord[i]; if (L.ord[i] < low) low = L.ord[i]; }
  if (flow) { const s = Array.from({ length: Math.min(2000, L.n) }, (_, i) => Math.max(1e-3, L.q[Math.floor((i * L.n) / Math.min(2000, L.n))])).sort((a, b) => a - b); lo = s[Math.floor(s.length * 0.1)]; } const range = Math.log(Math.max(1.01, hi / lo)); const power = (o.contrast / 100) * (flow ? 0.27 : 0.34);
  const ramp = o.model !== 'basins' && o.model !== 'patch'; const colours = ramp ? Array.from({ length: STEPS }, (_, i) => along(p.ramp, i / (STEPS - 1))) : o.model === 'patch' ? [t.bg] : p.many; const dim = o.model === 'system'; if (dim) colours.push(lerpHex(t.bg, t.roads[2], 0.35)); const nc = colours.length, a = picked >= 0 ? L.id[picked] : 0, b = picked >= 0 ? a + L.size[picked] : 0;
  const pow = Math.max(1.0001, Math.min(14, Math.exp(range * power))); const key = new Uint16Array(L.n), count = new Int32Array(nc * BINS + 1);
  for (let i = 0; i < L.n; i++) { const v = Math.max(0, Math.log(Math.max(1e-3, val[i]) / lo)), w = Math.min(BINS - 1, Math.max(0, Math.floor((v / range) * BINS))); let c = 0; if (o.model === 'basins') c = L.tag[i] % nc; else if (o.model === 'order') c = Math.round(((L.ord[i] - low) / Math.max(1, top - low)) * (STEPS - 1)); else if (flow) c = Math.round((v / range) * (STEPS - 1)); else if (o.model === 'sea') c = Math.round((L.dn[i] / far) * (STEPS - 1)); else if (dim) c = picked >= 0 && L.id[i] >= a && L.id[i] < b ? Math.round(Math.min(1, 0.25 + (v / range) * 0.8) * (STEPS - 1)) : nc - 1; c = Math.min(nc - 1, Math.max(0, c)); key[i] = w * nc + c; count[key[i] + 1]++; }
  for (let i = 1; i < count.length; i++) count[i] += count[i - 1]; const sorted = new Int32Array(L.n), fill = count.slice(); for (let i = 0; i < L.n; i++) sorted[fill[key[i]]++] = i;
  g.save(); g.lineCap = g.lineJoin = 'round'; const P = L.pts, dark = luminance(t.bg) < 0.4;
  const trace = (from: number, to: number) => { g.beginPath(); for (let s = from; s < to; s++) { const i = sorted[s]; let j = L.off[i] * 2; const e = L.off[i + 1] * 2; g.moveTo(P[j], P[j + 1]); if (e - j === 4) g.lineTo(P[j + 2], P[j + 3]); else { for (j += 2; j < e - 2; j += 2) g.quadraticCurveTo(P[j], P[j + 1], (P[j] + P[j + 2]) / 2, (P[j + 1] + P[j + 3]) / 2); g.lineTo(P[e - 2], P[e - 1]); } } g.stroke(); };
  const wide = (w: number) => o.weight * 0.55 * pow ** ((w + 0.5) / BINS);
  const pass = (grow: number, alpha: number, skip: (w: number, c: number) => boolean) => { g.globalAlpha = alpha; for (let k = 0; k < nc * BINS; k++) { if (count[k] === count[k + 1]) continue; const c = k % nc, w = Math.floor(k / nc); if (skip(w, c)) continue; g.strokeStyle = colours[c]; g.lineWidth = wide(w) * grow; /* Short batches: one long path of crossing lines is very slow to draw. */ for (let s = count[k]; s < count[k + 1]; s += 250) trace(s, Math.min(count[k + 1], s + 250)); } };
  if (dim) pass(1, 1, (_w, c) => c !== nc - 1); const lit = (c: number) => !dim || c !== nc - 1;
  if (o.glow && o.model !== 'patch') { if (dark) g.globalCompositeOperation = 'lighter'; for (const [grow, al] of [[7, 0.07], [3.5, 0.14]]) pass(grow, (al * o.glow) / 50, (w, c) => !lit(c) || w < BINS / 3); g.globalCompositeOperation = 'source-over'; }
  pass(1, 1, (_w, c) => !lit(c)); g.restore();
}
/** Draws basin areas in page units. */
export function drawBasins(g: CanvasRenderingContext2D, b: Basins, view: View, s: Size, t: Theme, p: Palette, line: number) {
  const n = Math.min(6, p.many.length); g.save(); g.lineJoin = 'round';
  placed(b, view, s, !line).forEach((list, tone) => { g.fillStyle = p.many[tone % n]; g.strokeStyle = line ? t.bg : p.many[tone % n]; g.lineWidth = line || 0.6;
    // Short batches: one path holding every shape is very slow to fill.
    for (let k = 0; k < list.length; k += 200) { g.beginPath(); for (const shape of list.slice(k, k + 200)) for (const r of shape) { g.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) g.lineTo(r[i], r[i + 1]); g.closePath(); } g.fill('evenodd'); g.stroke(); } }); g.restore();
}
/** Middle and larger side of every outline, in degrees. */
const boxed = new WeakMap<Basins, Float32Array>();
function boxes(b: Basins) {
  const old = boxed.get(b); if (old) return old; let n = 0, k = 0; for (const s of b.rings) n += s.length; const out = new Float32Array(n * 3);
  for (const s of b.rings) for (const r of s) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < r.length; i += 2) { const x = r[i], y = r[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } const y = (y0 + y1) / 2; out[k++] = (x0 + x1) / 2; out[k++] = y; out[k++] = Math.max((x1 - x0) * Math.cos((y * Math.PI) / 180), y1 - y0); }
  boxed.set(b, out); return out;
}
/** Leaves out points closer together than a printed page can show. */
function thin(o: Float32Array) { let n = 2; for (let i = 2; i < o.length; i += 2) if (i === o.length - 2 || Math.abs(o[i] - o[n - 2]) + Math.abs(o[i + 1] - o[n - 1]) > 0.4) { o[n] = o[i]; o[n + 1] = o[i + 1]; n += 2; } return o.slice(0, n); }
/** Shapes in page units, by colour number. Lakes off the page or too small to see are left out. Kept until the view changes. */
const drawn = new WeakMap<Basins, { key: string; shapes: Float32Array[][][] }>();
export function placed(b: Basins, view: View, s: Size, lakes: boolean) {
  const key = [view.lat, view.lon, view.km, s.w, s.h, lakes].join(); const old = drawn.get(b); if (old?.key === key) return old.shapes; const at = project(view, s);
  const near = (r: Float32Array) => { for (let i = 0; i < r.length; i += Math.max(2, 2 * Math.floor(r.length / 48))) { const q = at.to(r[i], r[i + 1]); if (q && q[0] > -s.w && q[0] < 2 * s.w && q[1] > -s.h && q[1] < 2 * s.h) return true; } return false; };
  const shapes = Array.from({ length: 8 }, () => [] as Float32Array[][]);
  // There can be 600,000 lake outlines, so most are turned away by size and position alone.
  const box = lakes ? boxes(b) : null, unit = (111.3 / view.km) * s.w; let k = 0;
  const seen = (j: number) => { const d = box![j + 2] * unit; if (d < 0.7) return false; const q = at.to(box![j], box![j + 1]); return !!q && q[0] > -d && q[0] < s.w + d && q[1] > -d && q[1] < s.h + d; };
  b.rings.forEach((rs, i) => { const own: Float32Array[] = []; for (const r of rs) { if (box ? !seen(3 * k++) : !near(r)) continue; let o = new Float32Array(r.length); at.many(r, 0, r.length, o, 0); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, bad = false; for (let j = 0; j < o.length; j += 2) { const x = o[j], y = o[j + 1]; if (x !== x || y !== y) { bad = true; break; } if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (bad || x1 < -5 || y1 < -5 || x0 > s.w + 5 || y0 > s.h + 5 || (lakes && Math.max(x1 - x0, y1 - y0) < 0.7)) continue; if (lakes) o = thin(o); own.push(o); } if (own.length) shapes[b.tone[i]].push(own); });
  drawn.set(b, { key, shapes }); return shapes;
}
/** Median yearly runoff is this low only in deserts. */
export const isDry = (L: Laid) => { if (L.n < 5) return false; const v = Array.from({ length: Math.min(1000, L.n) }, (_, i) => { const j = Math.floor((i * L.n) / Math.min(1000, L.n)); return L.q[j] / L.up[j]; }).sort((a, b) => a - b); return v[v.length >> 1] < 0.0006; };
