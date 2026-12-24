/** Composes the exported picture: map, vignette, chart-style frame, title, legend and credits. */
import type { Project } from '../model/project';
import type { Engine } from '../map/engine';
import type { Legend } from '../symbology/renderers';
import { drawSwatch } from '../symbology/swatch';
import { luminance } from '../symbology/palettes';

export interface PngOptions { width: number; ratio: number; title: boolean; legend: boolean; frame: boolean; credits: string }
const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('The map picture could not be read.')); i.src = src; });

export function vignette(g: CanvasRenderingContext2D, w: number, h: number, v: number) {
  if (v <= 0) return; g.save(); g.translate(w / 2, h / 2); g.scale(1, h / w);
  const q = g.createRadialGradient(0, 0, w * 0.3, 0, 0, w * 0.72); q.addColorStop(0, 'rgba(20,14,8,0)'); q.addColorStop(1, `rgba(20,14,8,${v})`); g.fillStyle = q; g.fillRect(-w / 2, -w / 2, w, w); g.restore();
}

export async function composePng(engine: Engine, p: Project, legends: Legend[], o: PngOptions): Promise<HTMLCanvasElement> {
  const W = Math.round(o.width), H = Math.round(o.width / o.ratio); const s = await engine.screenshot({ width: W, height: H, format: 'png' }); const pic = await img(s.dataUrl);
  const c = document.createElement('canvas'); const f = o.frame ? Math.round(W * 0.03) : 0; c.width = W + 2 * f; c.height = H + 2 * f; const g = c.getContext('2d')!;
  const dark = luminance(p.backdrop.color) < 0.45, ink = '#16262e', u = W / Math.max(520, Math.min(1200, engine.view.width * 1.2));
  g.fillStyle = '#fbfaf3'; g.fillRect(0, 0, c.width, c.height); g.save(); g.translate(f, f); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.drawImage(pic, 0, 0, W, H); vignette(g, W, H, p.backdrop.vignette);
  await document.fonts.ready;
  const pad = 34 * u;
  if (o.title && p.title) {
    g.fillStyle = dark ? '#fffdf4' : ink; g.shadowColor = dark ? 'rgba(0,0,0,.65)' : 'rgba(255,253,244,.9)'; g.shadowBlur = 10 * u; g.textBaseline = 'top';
    g.font = `400 ${50 * u}px "Libre Caslon Display", Georgia, serif`; g.fillText(p.title, pad, pad * 0.8, W - 2 * pad);
    if (p.subtitle) { g.font = `400 ${19 * u}px "Hanken Grotesk Variable", system-ui, sans-serif`; g.fillText(p.subtitle, pad, pad * 0.8 + 62 * u, W - 2 * pad); } g.shadowBlur = 0; g.shadowColor = 'transparent';
  }
  if (o.legend && legends.length) drawLegends(g, W, H, u, legends, dark);
  const credit = [o.credits, 'Powered by Esri'].filter(Boolean).join('  |  '); g.font = `400 ${11 * u}px "Hanken Grotesk Variable", system-ui, sans-serif`; g.textBaseline = 'bottom';
  const tw = Math.min(g.measureText(credit).width, W * 0.65); g.fillStyle = 'rgba(251,250,243,.8)'; g.fillRect(W - tw - 16 * u, H - 20 * u, tw + 16 * u, 20 * u); g.fillStyle = ink; g.fillText(credit, W - tw - 8 * u, H - 4 * u, tw);
  g.restore();
  if (o.frame) {
    const t = f * 0.26, a = f - t; g.strokeStyle = ink; g.lineWidth = Math.max(1, u); g.strokeRect(a, a, W + 2 * t, H + 2 * t); g.strokeRect(f, f, W, H); g.fillStyle = ink;
    const seg = W / 24; for (let i = 0; i * seg < W; i += 2) { const w = Math.min(seg, W - i * seg); g.fillRect(f + i * seg, a, w, t); g.fillRect(f + i * seg, f + H, w, t); } for (let i = 0; i * seg < H; i += 2) { const h = Math.min(seg, H - i * seg); g.fillRect(a, f + i * seg, t, h); g.fillRect(f + W, f + i * seg, t, h); }
  }
  return c;
}

function drawLegends(g: CanvasRenderingContext2D, W: number, H: number, u: number, legends: Legend[], dark: boolean) {
  // Glowing and white symbols need the dark ground they have on the map.
  const ink = dark ? '#f3efe2' : '#16262e';
  const row = 25 * u, sw = 38 * u, sh = 21 * u, font = (n: number, w = 400) => `${w} ${n * u}px "Hanken Grotesk Variable", system-ui, sans-serif`; const maxRows = Math.max(6, Math.floor((H * 0.72) / row));
  const rows: { h: number; w: number; draw: (x: number, y: number) => void }[] = [];
  const text = (t: string, size: number, weight: number, dx = 0) => { g.font = font(size, weight); rows.push({ h: row, w: dx + g.measureText(t).width, draw: (x, y) => { g.font = font(size, weight); g.fillStyle = ink; g.textBaseline = 'middle'; g.fillText(t, x + dx, y + row / 2); } }); };
  const line = (t: string, paint: (x: number, y: number) => void) => { g.font = font(13); rows.push({ h: row, w: sw + 10 * u + g.measureText(t).width, draw: (x, y) => { paint(x, y + (row - sh) / 2); g.font = font(13); g.fillStyle = ink; g.textBaseline = 'middle'; g.fillText(t, x + sw + 10 * u, y + row / 2); } }); };
  for (const l of legends) {
    if (l.type === 'items') { if (l.title) text(l.title, 13, 700); for (const it of l.items) line(it.label, (x, y) => { const t = document.createElement('canvas'); t.width = 76; t.height = 42; const q = t.getContext('2d')!; drawSwatch(q, 76, 42, it.stack ?? l.stack, l.geom, it.ctx, { light: !dark, top: Math.max(...l.items.map(z => z.ctx.scale)) }); g.drawImage(t, x, y, sw, sh); }); }
    else if (l.type === 'dots') { text(l.note, 13, 700); for (const it of l.items) line(it.label, (x, y) => { g.fillStyle = it.color; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x + sw * ((i * 0.37 + 0.1) % 1), y + sh * ((i * 0.61 + 0.15) % 1), 1.9 * u, 0, 7); g.fill(); } }); }
    else if (l.type === 'gradient') { text(l.title, 13, 700); rows.push({ h: row * 1.5, w: 150 * u, draw: (x, y) => { const q = g.createLinearGradient(x, 0, x + 150 * u, 0); l.colors.forEach((c, i) => q.addColorStop(i / (l.colors.length - 1), c)); g.fillStyle = q; g.fillRect(x, y + 3 * u, 150 * u, 12 * u); g.fillStyle = ink; g.font = font(11); g.textBaseline = 'top'; g.fillText('Low', x, y + 18 * u); g.fillText('High', x + 126 * u, y + 18 * u); } }); }
    else { text(`${l.x} → (across)`, 12, 600); text(`${l.y} ↑ (up)`, 12, 600); const cs = 24 * u; rows.push({ h: cs * 3 + 8 * u, w: cs * 3, draw: (x, y) => l.grid.forEach((r, j) => r.forEach((c, i) => { g.fillStyle = c; g.fillRect(x + i * cs, y + (2 - j) * cs, cs, cs); })) }); }
  }
  const hidden = rows.length - maxRows; const show = hidden > 0 ? rows.slice(0, maxRows - 1) : rows; if (hidden > 0) { rows.length = 0; text(`and ${hidden + 1} more`, 12, 400); show.push(rows[0]); }
  const w = Math.min(W * 0.4, Math.max(...show.map(r => r.w))) + 28 * u, h = show.reduce((a, r) => a + r.h, 0) + 22 * u, x = 26 * u, y = H - h - 26 * u;
  g.save(); g.fillStyle = dark ? 'rgba(20,32,39,.94)' : 'rgba(251,250,243,.94)'; g.strokeStyle = ink; g.lineWidth = u; g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); g.beginPath(); g.rect(x, y, w - 6 * u, h); g.clip();
  let cy = y + 11 * u; for (const r of show) { r.draw(x + 14 * u, cy); cy += r.h; } g.restore();
}
