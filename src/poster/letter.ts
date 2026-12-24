/** Draws everything on a poster except the map. The screen and the downloaded file share this code, so they match. */
import { isLatin, type Theme } from './poster';

export type Layout = 'centre' | 'corner' | 'plate';
export const LAYOUTS: { id: Layout; name: string }[] = [{ id: 'centre', name: 'Centred' }, { id: 'corner', name: 'Corner' }, { id: 'plate', name: 'Nameplate' }];
export interface Words { layout: Layout; city: string; line: string; local: string; coords: string; credit: string;
  /** Leaves out the soft fade behind the words, for maps that stop above them. */
  plain?: boolean }
const FACE = '"Libre Caslon Display", "Sakkal Majalla", "Geeza Pro", "Noto Naskh Arabic", "Traditional Arabic", Georgia, serif', PLAIN = '"Hanken Grotesk Variable", "Segoe UI", system-ui, sans-serif';
export const loadFaces = () => Promise.all([document.fonts.load('40px "Libre Caslon Display"', 'Aa'), document.fonts.load('40px "Hanken Grotesk Variable"', 'Aa')]).catch(() => {});

const clear = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
interface Style { size: number; face: string; gap?: number; max: number; align: CanvasTextAlign; alpha?: number; caps?: boolean; weight?: number }
/** Writes one line on its baseline and returns the size used, which shrinks to fit `max`. */
function write(g: CanvasRenderingContext2D, text: string, x: number, y: number, s: Style) {
  const latin = isLatin(text); const t = latin && s.caps ? text.toLocaleUpperCase() : text; let size = s.size; const gap = latin ? s.gap ?? 0 : 0;
  const set = () => { g.font = `${s.weight ?? 400} ${size}px ${s.face}`; if ('letterSpacing' in g) (g as any).letterSpacing = `${size * gap}px`; };
  set(); const w = g.measureText(t).width; if (w > s.max) { size *= s.max / w; set(); }
  g.globalAlpha = s.alpha ?? 1; g.textAlign = s.align; g.textBaseline = 'alphabetic';
  // Spacing adds a gap after the last letter, which would push centred words off centre.
  g.fillText(t, x + (s.align === 'center' ? (size * gap) / 2 : s.align === 'right' ? size * gap : 0), y); g.globalAlpha = 1; if ('letterSpacing' in g) (g as any).letterSpacing = '0px'; return size;
}

export function drawLettering(g: CanvasRenderingContext2D, W: number, H: number, t: Theme, o: Words) {
  const u = Math.min(W, H) / 1000; const city = o.city.trim(), line = o.line.trim(), local = o.local.trim(); g.save(); g.fillStyle = t.text;
  const fade = (from: number, to: number, a: number) => { const q = g.createLinearGradient(0, from, 0, to); q.addColorStop(0, clear(t.bg, a)); q.addColorStop(0.45, clear(t.bg, a * 0.86)); q.addColorStop(1, clear(t.bg, 0)); g.fillStyle = q; g.fillRect(0, Math.min(from, to), W, Math.abs(to - from)); g.fillStyle = t.text; };
  const credit = (y: number) => write(g, o.credit, W / 2, y, { size: 11.5 * u, face: PLAIN, max: W * 0.92, align: 'center', alpha: 0.8 });
  if (o.layout === 'plate') {
    const m = 40 * u, high = (city || line || local || o.coords ? 190 : 34) * u, foot = H - m - high; g.fillStyle = t.bg; g.fillRect(0, 0, W, m); g.fillRect(0, 0, m, H); g.fillRect(W - m, 0, m, H); g.fillRect(0, foot, W, H - foot);
    g.strokeStyle = t.text; g.lineWidth = 2.2 * u; g.strokeRect(m, m, W - 2 * m, foot - m); g.fillStyle = t.text; const base = foot + 118 * u;
    if (city) write(g, city, m, base, { size: 96 * u, face: FACE, gap: 0.04, max: (W - 2 * m) * 0.6, align: 'left' });
    const rows = [local && { t: local, s: 34, f: FACE }, line && { t: line, s: 23, f: PLAIN }, o.coords && { t: o.coords, s: 19, f: PLAIN }].filter(Boolean) as { t: string; s: number; f: string }[];
    let y = base; for (const r of rows.reverse()) { write(g, r.t, W - m, y, { size: r.s * u, face: r.f, max: (W - 2 * m) * 0.36, align: 'right', weight: r.f === PLAIN ? 450 : 400 }); y -= r.s * 1.5 * u; }
    credit(H - 26 * u); g.restore(); return;
  }
  const mid = o.layout === 'centre', x = mid ? W / 2 : 62 * u, align: CanvasTextAlign = mid ? 'center' : 'left', max = W - 124 * u; const words = !!(city || line || local || o.coords);
  if (!o.plain) { fade(H, H - (words ? 470 : 90) * u, words ? 1 : 0.7); if (mid) fade(0, 150 * u, 0.75); }
  let y = H - 62 * u; credit(H - 24 * u);
  if (o.coords) { write(g, o.coords, x, y, { size: 20 * u, face: PLAIN, gap: 0.06, max, align, alpha: 0.85, weight: 450 }); y -= 38 * u; }
  if (line) { write(g, line, x, y, { size: 27 * u, face: PLAIN, gap: mid ? 0.22 : 0.02, caps: mid, max, align, weight: 450 }); y -= 44 * u; }
  if (city && mid && (line || o.coords)) { g.fillRect(W / 2 - 55 * u, y + 6 * u, 110 * u, 1.8 * u); y -= 28 * u; } else if (city) y -= 12 * u;
  if (city) { const size = write(g, city, x, y, { size: (mid ? 104 : 132) * u, face: FACE, gap: mid ? 0.14 : 0, caps: mid, max, align }); y -= size * 0.92 + 12 * u; }
  if (local) write(g, local, x, y, { size: 50 * u, face: FACE, max, align });
  g.restore();
}
