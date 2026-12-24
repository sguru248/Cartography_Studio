/** Ridgeline maps: rows of height profiles, with the parts behind nearer hills left out. */
import type { Layout } from '../poster/letter';
import type { Theme } from '../poster/poster';
import type { Size } from './frame';
import type { Grid } from './terrain';

export type Look = 'lines' | 'filled' | 'height' | 'fade';
export const LOOKS: { id: Look; name: string }[] = [{ id: 'lines', name: 'Plain lines' }, { id: 'fade', name: 'Fading into the distance' }, { id: 'height', name: 'Coloured by height' }, { id: 'filled', name: 'Filled hills' }];
export interface RidgeStyle { lines: number; height: number; weight: number; smooth: number; water: boolean; border: boolean; look: Look }
export interface Box { l: number; r: number; t: number; b: number }

/** Where the ground sits on the page, and how far the tallest point rises, in page units. */
export function ridgeArea(s: Size, layout: Layout, words: boolean, o: Pick<RidgeStyle, 'height' | 'border'>): { box: Box; rise: number; clip: Box } {
  const plate = layout === 'plate', foot = s.h - (plate ? 40 + (words ? 190 : 34) : 0); const clip = plate ? { l: 40, r: s.w - 40, t: 40, b: foot } : { l: 0, r: s.w, t: 0, b: s.h };
  const room = o.border ? (plate ? { l: 85, r: s.w - 85, t: 85, b: foot - 45 } : { l: 95, r: s.w - 95, t: 95, b: s.h - (words ? 325 : 95) }) : clip; const rise = ((room.b - room.t) * o.height) / 100;
  return { box: o.border ? { ...room, t: room.t + rise } : { ...room, b: room.b + rise }, rise, clip };
}

/** Heights from 0 to 1 for each row. Water becomes a gap (NaN). `min` and `max` are metres. */
export function profiles(g: Grid, o: Pick<RidgeStyle, 'smooth' | 'water'>) {
  const { cols, rows, data } = g; const wet = new Uint8Array(cols * rows);
  // Lakes and seas are dead flat in the data, which open ground never is.
  if (o.water) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const v = data[j * cols + i]; if (v <= 0) { wet[j * cols + i] = 1; continue; } let lo = v, hi = v; for (let k = Math.max(0, i - 4); k <= Math.min(cols - 1, i + 4); k++) { const q = data[j * cols + k]; lo = Math.min(lo, q); hi = Math.max(hi, q); } if (hi - lo < 0.05) wet[j * cols + i] = 1; }
  // Low coasts flicker between land and sea. Close tiny gaps, then drop tiny scraps.
  if (o.water) for (const [kind, most] of [[1, cols * 0.01], [0, cols * 0.02]] as const) for (let j = 0; j < rows; j++) for (let i = 0; i < cols;) { let e = i; while (e < cols && wet[j * cols + e] === wet[j * cols + i]) e++; if (wet[j * cols + i] === kind && e - i <= most) wet.fill(1 - kind, j * cols + i, j * cols + e); i = e; }
  const soft = new Float32Array(cols * rows); let min = Infinity, max = -Infinity;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const at = j * cols + i; if (wet[at] || Number.isNaN(data[at])) { soft[at] = NaN; continue; }
    let sum = 0, n = 0; for (let k = Math.max(0, i - o.smooth); k <= Math.min(cols - 1, i + o.smooth); k++) { const q = data[j * cols + k]; if (!wet[j * cols + k] && !Number.isNaN(q)) { const f = o.smooth + 1 - Math.abs(k - i); sum += Math.max(0, q) * f; n += f; } }
    const v = sum / n; soft[at] = v; if (v < min) min = v; if (v > max) max = v;
  }
  if (min > max) min = max = 0; const span = Math.max(max - min, 1); const out: Float32Array[] = []; for (let j = 0; j < rows; j++) out.push(soft.slice(j * cols, (j + 1) * cols).map(v => (v - min) / span));
  return { rows: out, min, max };
}

/** One profile on the page. `depth` runs from 0 at the back to 1 at the front. */
export interface Ridge { base: number; depth: number; x: Float32Array; y: Float32Array; h: Float32Array }
export const ridges = (rows: Float32Array[], box: Box, rise: number): Ridge[] => rows.map((h, j) => {
  const base = box.t + ((box.b - box.t) * j) / Math.max(1, rows.length - 1); return { base, depth: j / Math.max(1, rows.length - 1), h, x: h.map((_, i) => box.l + ((box.r - box.l) * i) / (h.length - 1)), y: h.map(v => base - v * rise) };
});
/** The visible pieces of each profile, back to front. Nearer hills hide what is behind them. */
export function visible(list: Ridge[]): { ridge: Ridge; parts: [number, number][][] }[] {
  const top = new Float32Array(list[0]?.x.length ?? 0).fill(Infinity); const out: { ridge: Ridge; parts: [number, number][][] }[] = [];
  for (let j = list.length - 1; j >= 0; j--) {
    const r = list[j], parts: [number, number][][] = []; let part: [number, number][] = []; const end = () => { if (part.length > 1) parts.push(part); part = []; };
    for (let i = 0; i < r.x.length; i++) {
      const y = r.y[i]; if (Number.isNaN(y)) { end(); continue; } const seen = y < top[i];
      if (i && !Number.isNaN(r.y[i - 1])) { const was = r.y[i - 1] < top[i - 1]; if (was !== seen && Number.isFinite(top[i]) && Number.isFinite(top[i - 1])) { const a = r.y[i - 1] - top[i - 1], b = y - top[i], t = a / (a - b); const cut: [number, number] = [r.x[i - 1] + (r.x[i] - r.x[i - 1]) * t, r.y[i - 1] + (y - r.y[i - 1]) * t]; part.push(cut); if (was) end(); } else if (was !== seen && was) end(); }
      if (seen) part.push([r.x[i], y]);
    }
    end(); for (let i = 0; i < r.x.length; i++) if (r.y[i] < top[i]) top[i] = r.y[i]; out.push({ ridge: r, parts });
  }
  return out.reverse();
}

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
/** Low ground takes the quiet colours of the theme and peaks the strong ones. */
export const heightColour = (t: Theme, h: number) => { const c = [mix(t.roads[3], t.roads[2], 0.35), t.roads[2], t.roads[1], t.roads[0]]; const q = Math.max(0, Math.min(0.9999, h)) * 3, i = Math.floor(q); return mix(c[i], c[i + 1], q - i); };

/** Draws in page units. The caller scales the canvas. */
export function drawRidges(g: CanvasRenderingContext2D, list: Ridge[], clip: Box, t: Theme, o: Pick<RidgeStyle, 'weight' | 'look'>) {
  g.save(); g.beginPath(); g.rect(clip.l, clip.t, clip.r - clip.l, clip.b - clip.t); g.clip(); g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = o.weight;
  if (o.look === 'filled') for (const r of list) {
    g.fillStyle = mix(t.bg, t.roads[1], 0.06 + 0.42 * (1 - r.depth)); g.strokeStyle = mix(t.bg, t.roads[0], 0.55 + 0.45 * r.depth);
    for (let i = 0; i < r.y.length;) { if (Number.isNaN(r.y[i])) { i++; continue; } let e = i; while (e < r.y.length && !Number.isNaN(r.y[e])) e++; if (e - i > 1) { g.beginPath(); g.moveTo(r.x[i], r.y[i]); for (let k = i + 1; k < e; k++) g.lineTo(r.x[k], r.y[k]); g.stroke(); g.lineTo(r.x[e - 1], r.base + 1); g.lineTo(r.x[i], r.base + 1); g.closePath(); g.fill(); } i = e; }
  }
  for (const { ridge: r, parts } of visible(list)) {
    if (o.look === 'height') { const step = r.x[1] - r.x[0]; for (const p of parts) for (let k = 1; k < p.length; k++) { const i = Math.round((p[k][0] - r.x[0]) / step); g.strokeStyle = heightColour(t, r.h[i] || 0); g.beginPath(); g.moveTo(...p[k - 1]); g.lineTo(...p[k]); g.stroke(); } continue; }
    g.strokeStyle = o.look === 'fade' ? mix(t.bg, t.roads[0], 0.16 + 0.84 * r.depth ** 1.2) : o.look === 'filled' ? mix(t.bg, t.roads[0], 0.55 + 0.45 * r.depth) : t.roads[0];
    g.beginPath(); for (const p of parts) p.forEach((q, k) => (k ? g.lineTo(...q) : g.moveTo(...q))); g.stroke();
  }
  g.restore();
}
