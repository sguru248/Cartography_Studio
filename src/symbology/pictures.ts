/** Decoded pictures from imported symbols, so they can be recoloured and drawn in legends without waiting. */
import { mapper } from './recolour';

const images = new Map<string, HTMLCanvasElement | 'loading' | 'failed'>();
const painted = new Map<string, string>();
const waiting = new Set<() => void>();
export let pictureVersion = 0;
export const onPictures = (f: () => void) => { waiting.add(f); return () => { waiting.delete(f); }; };
const MAX = 1024;
/** Every class gets its own recoloured copy, so copies are no larger than they are usually shown. */
const COPY = 448;

export async function loadPicture(url: string): Promise<HTMLCanvasElement | null> {
  const have = images.get(url); if (have instanceof Object) return have; if (have === 'failed' || typeof document === 'undefined') return null;
  images.set(url, 'loading');
  try {
    const i = new Image(); i.src = url; await i.decode(); const k = Math.min(1, MAX / Math.max(i.naturalWidth, i.naturalHeight, 1));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); c.getContext('2d', { willReadFrequently: true })!.drawImage(i, 0, 0, c.width, c.height);
    images.set(url, c); return c;
  } catch { images.set(url, 'failed'); return null; }
}
/** Returns the picture if it is ready, and otherwise fetches it and tells listeners when it arrives. */
export function picture(url: string): HTMLCanvasElement | null {
  const p = images.get(url); if (p instanceof Object) return p;
  if (!p && typeof document !== 'undefined') loadPicture(url).then(c => { if (c) { pictureVersion++; waiting.forEach(f => f()); } });
  return null;
}
export function recolourPicture(url: string, from: string, to: string): string | null {
  const src = picture(url); if (!src) return null; const key = `${from}|${to}|${url}`; const done = painted.get(key); if (done) return done;
  const k = Math.min(1, COPY / Math.max(src.width, src.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k)); const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); const px = g.getImageData(0, 0, c.width, c.height); const d = px.data, m = mapper(from, to);
  let lk = -1, lv: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const v = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; if (v !== lk) { lk = v; lv = m(d[i], d[i + 1], d[i + 2]); } d[i] = lv[0]; d[i + 1] = lv[1]; d[i + 2] = lv[2]; }
  g.putImageData(px, 0, 0); let opaque = true; for (let i = 3; i < d.length; i += 4) if (d[i] < 255) { opaque = false; break; }
  const out = opaque ? c.toDataURL('image/jpeg', 0.9) : c.toDataURL('image/png');
  if (painted.size > 120) painted.clear(); painted.set(key, out); return out;
}
/** Average visible colour, weighted towards strong colours. */
export function pictureColour(c: HTMLCanvasElement): { rgb: [number, number, number]; cover: number } | null {
  const s = document.createElement('canvas'); s.width = s.height = 24; const g = s.getContext('2d')!; g.drawImage(c, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data; let r = 0, gg = 0, b = 0, w = 0, a = 0;
  for (let i = 0; i < d.length; i += 4) { const al = d[i + 3] / 255; a += al; const q = al * (0.15 + (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255); r += d[i] * q; gg += d[i + 1] * q; b += d[i + 2] * q; w += q; }
  return w > 0.01 ? { rgb: [Math.round(r / w), Math.round(gg / w), Math.round(b / w)], cover: a / 576 } : null;
}
