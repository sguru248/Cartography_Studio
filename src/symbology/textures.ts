/**
 * Procedural textures, drawn on a canvas the first time they are used.
 * They are mostly white so that a CIM tint (which multiplies) can recolour them.
 */
export interface TextureInfo { id: string; name: string; use: 'fill' | 'stroke' | 'marker' | 'backdrop' }
export const TEXTURES: TextureInfo[] = [
  { id: 'paper', name: 'Paper', use: 'backdrop' },
  { id: 'chalkboard', name: 'Chalkboard', use: 'backdrop' },
  { id: 'blueprint', name: 'Blueprint grid', use: 'backdrop' },
  { id: 'linen', name: 'Linen', use: 'backdrop' },
  { id: 'watercolor', name: 'Watercolour wash', use: 'fill' },
  { id: 'felt', name: 'Felt', use: 'fill' },
  { id: 'stipple', name: 'Stipple', use: 'fill' },
  { id: 'stipplelight', name: 'Light stipple', use: 'fill' },
  { id: 'pencilfill', name: 'Pencil shading', use: 'fill' },
  { id: 'chalkfill', name: 'Chalk rub', use: 'fill' },
  { id: 'yarn', name: 'Yarn', use: 'stroke' },
  { id: 'chalk', name: 'Chalk line', use: 'stroke' },
  { id: 'pencil', name: 'Pencil line', use: 'stroke' },
  { id: 'glow', name: 'Glow', use: 'marker' },
  { id: 'flare', name: 'Lens flare', use: 'marker' },
  { id: 'orb', name: 'Glass shine', use: 'marker' },
  { id: 'drip', name: 'Paint drip', use: 'marker' },
  { id: 'feltdot', name: 'Felt disc', use: 'marker' },
  { id: 'soft', name: 'Soft shadow', use: 'marker' },
  { id: 'scribble', name: 'Pencil dot', use: 'marker' },
];

const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/** Tileable value noise: lattice wraps at `cells`. */
function noise(seed: number, cells: number) {
  const r = rng(seed); const g = Array.from({ length: cells * cells }, r);
  const at = (x: number, y: number) => g[((y + cells) % cells) * cells + ((x + cells) % cells)];
  const s = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

function pixels(n: number, f: (u: number, v: number, r: () => number) => [number, number]): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d')!; const d = g.createImageData(n, n); const r = rng(77);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [l, a] = f(x / n, y / n, r); const k = (y * n + x) * 4;
    d.data[k] = d.data[k + 1] = d.data[k + 2] = Math.max(0, Math.min(255, l * 255)); d.data[k + 3] = Math.max(0, Math.min(255, a * 255));
  }
  g.putImageData(d, 0, 0); return c;
}
function draw(n: number, f: (g: CanvasRenderingContext2D, n: number, r: () => number) => void, seed = 5): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d')!, n, rng(seed)); return c;
}
/** Dots that wrap round the tile edge, spaced by simple rejection. */
function dots(count: number, minGap: number, r0: number, r1: number) {
  return draw(256, (g, n, r) => {
    const pts: number[][] = []; g.fillStyle = '#fff';
    for (let t = 0; t < count * 30 && pts.length < count; t++) {
      const x = r() * n, y = r() * n;
      if (pts.some(p => { const dx = Math.min(Math.abs(p[0] - x), n - Math.abs(p[0] - x)), dy = Math.min(Math.abs(p[1] - y), n - Math.abs(p[1] - y)); return dx * dx + dy * dy < minGap * minGap; })) continue;
      pts.push([x, y]); const q = r0 + r() * (r1 - r0);
      for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.beginPath(); g.arc(x + ox, y + oy, q, 0, 7); g.fill(); }
    }
  });
}
const radial = (stops: [number, number][]) => draw(128, (g, n) => {
  const q = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [t, a] of stops) q.addColorStop(t, `rgba(255,255,255,${a})`);
  g.fillStyle = q; g.fillRect(0, 0, n, n);
});

const make: Record<string, () => HTMLCanvasElement> = {
  paper: () => { const a = noise(1, 6), b = noise(2, 40), c = noise(3, 90); return pixels(256, (u, v, r) => [0.86 + a(u, v) * 0.07 + b(u, v) * 0.05 + c(u, v) * 0.04 + r() * 0.03, 1]); },
  linen: () => pixels(128, (u, v, r) => { const x = Math.abs(Math.sin(u * Math.PI * 32)), y = Math.abs(Math.sin(v * Math.PI * 32)); return [0.8 + 0.12 * Math.max(x, y) + r() * 0.07, 1]; }),
  chalkboard: () => { const a = noise(4, 4), b = noise(5, 13), c = noise(6, 70); return pixels(256, (u, v, r) => [0.68 + a(u, v) * 0.18 + b(u, v) * 0.12 + c(u, v) * 0.06 + r() * 0.05, 1]); },
  blueprint: () => draw(200, (g, n) => {
    g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1;
    for (let i = 0; i <= n; i += 20) { g.globalAlpha = i % 100 ? 0.45 : 1; g.beginPath(); g.moveTo(i + .5, 0); g.lineTo(i + .5, n); g.moveTo(0, i + .5); g.lineTo(n, i + .5); g.stroke(); }
  }),
  watercolor: () => { const a = noise(7, 3), b = noise(8, 7), c = noise(9, 19), d = noise(10, 80); return pixels(256, (u, v, r) => {
    const w = a(u, v) * 0.5 + b(u, v) * 0.32 + c(u, v) * 0.18; return [0.8 + w * 0.24, 0.5 + 0.5 * w + d(u, v) * 0.1 + r() * 0.03]; }); },
  felt: () => draw(256, (g, n, r) => {
    g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, n, n); g.lineWidth = 1;
    for (let i = 0; i < 5200; i++) {
      const x = r() * n, y = r() * n, a = r() * 6.3, l = 5 + r() * 12, w = r() > 0.5 ? 255 : 120;
      g.strokeStyle = `rgba(${w},${w},${w},${0.1 + r() * 0.22})`;
      for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
        if (x + ox < -20 || x + ox > n + 20 || y + oy < -20 || y + oy > n + 20) continue;
        g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * .5 + 3, y + oy + Math.sin(a) * l * .5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
      }
    }
  }),
  stipple: () => dots(620, 7, 1.5, 2.7),
  stipplelight: () => dots(190, 14, 1.4, 2.5),
  pencilfill: () => { const a = noise(11, 5), b = noise(12, 90); return pixels(256, (u, v, r) => { const s = 0.5 + 0.5 * Math.sin((u + v) * Math.PI * 2 * 26 + a(u, v) * 5); return [1, s * (0.25 + b(u, v) * 0.6) * (0.5 + r() * 0.6)]; }); },
  chalkfill: () => { const a = noise(13, 6), b = noise(14, 60); return pixels(256, (u, v, r) => [1, Math.max(0, 0.12 + b(u, v) * 0.55 + a(u, v) * 0.3 - 0.2 + r() * 0.35 * (0.6 + 0.4 * Math.sin((u + v) * Math.PI * 44)))]); },
  yarn: () => pixels(64, (u, v, r) => { const t = (u * 1 + v * 2) % 1; const edge = Math.sin(Math.PI * u) ** 0.35; return [(0.5 + 0.5 * Math.sin(Math.PI * t)) * (0.72 + 0.28 * edge) + r() * 0.06, u < 0.04 || u > 0.96 ? 0.35 : 1]; }),
  chalk: () => { const b = noise(15, 26); return pixels(128, (u, v, r) => { const e = Math.sin(Math.PI * u); return [1, Math.max(0, (b(u, v) + r() * 0.7 - 0.62 + e * 0.45) * 1.3)]; }); },
  pencil: () => { const b = noise(16, 30); return pixels(128, (u, v, r) => { const e = Math.sin(Math.PI * u) ** 0.6; return [1, Math.max(0, e * (b(u, v) * 0.7 + r() * 0.55))]; }); },
  glow: () => radial([[0, 1], [0.1, 0.95], [0.22, 0.5], [0.45, 0.17], [0.7, 0.05], [1, 0]]),
  soft: () => radial([[0, 1], [0.45, 0.85], [0.75, 0.3], [1, 0]]),
  flare: () => draw(192, (g, n) => {
    g.translate(n / 2, n / 2);
    for (let i = 0; i < 12; i++) {
      const l = (i % 3 === 0 ? 0.49 : i % 3 === 1 ? 0.3 : 0.2) * n; g.save(); g.rotate((i * Math.PI) / 6);
      const q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, 'rgba(255,255,255,.85)'); q.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = q; g.beginPath(); g.moveTo(0, -2.4); g.lineTo(l, 0); g.lineTo(0, 2.4); g.fill(); g.restore();
    }
    const q = g.createRadialGradient(0, 0, 0, 0, 0, n * 0.22); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-n / 2, -n / 2, n, n);
  }),
  orb: () => draw(128, (g, n) => {
    const c = n / 2, R = n * 0.47;
    g.save(); g.beginPath(); g.arc(c, c, R, 0, 7); g.clip();
    let q = g.createRadialGradient(c, c * 1.05, R * 0.55, c, c, R); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = q; g.fillRect(0, 0, n, n);
    q = g.createRadialGradient(c * 1.3, c * 1.5, 0, c * 1.3, c * 1.5, R * 0.75); q.addColorStop(0, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, n, n);
    g.beginPath(); g.ellipse(c * 0.85, c * 0.52, R * 0.55, R * 0.32, -0.35, 0, 7); q = g.createLinearGradient(0, c * 0.2, 0, c * 0.85); q.addColorStop(0, 'rgba(255,255,255,.92)'); q.addColorStop(1, 'rgba(255,255,255,.08)'); g.fillStyle = q; g.fill();
    g.restore();
  }),
  drip: () => { const a = noise(17, 5), b = noise(18, 14); return pixels(128, (u, v) => {
    const x = u - .5, y = v - .5, t = Math.atan2(y, x), d = Math.hypot(x, y), edge = 0.4 + 0.045 * Math.sin(t * 3 + 1) + 0.025 * Math.sin(t * 7);
    if (d > edge) return [1, 0]; const rim = Math.exp(-(((edge - d) / 0.035) ** 2));
    return [0.95 - rim * 0.22, Math.min(1, 0.42 + a(u, v) * 0.35 + b(u, v) * 0.12 + rim * 0.4) * Math.min(1, (edge - d) / 0.012)]; }); },
  feltdot: () => draw(128, (g, n) => { g.save(); g.beginPath(); for (let i = 0; i < 90; i++) { const a = (i / 90) * 6.283, q = n * (0.45 + 0.018 * Math.sin(i * 7.3)); g.lineTo(n / 2 + Math.cos(a) * q, n / 2 + Math.sin(a) * q); } g.closePath(); g.clip(); g.drawImage(make.felt(), 0, 0); g.restore(); }),
  scribble: () => draw(96, (g, n, r) => { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; for (let k = 0; k < 3; k++) { g.beginPath(); for (let t = 0; t < 34; t += 0.3) { const q = n * 0.42 * (t / 34); g.lineTo(n / 2 + Math.cos(t + k) * q + r() * 3, n / 2 + Math.sin(t + k) * q + r() * 3); } g.stroke(); } }),
};

const cache = new Map<string, string>();
const canvases = new Map<string, HTMLCanvasElement>();
export function textureCanvas(id: string): HTMLCanvasElement {
  let c = canvases.get(id); if (!c) { c = (make[id] ?? make.paper)(); canvases.set(id, c); } return c;
}
/** Data URL of a texture. Outside a browser (unit tests) returns a stable placeholder. */
export function textureUrl(id: string): string {
  if (typeof document === 'undefined') return `texture:${id}`;
  let u = cache.get(id); if (!u) { u = textureCanvas(id).toDataURL('image/png'); cache.set(id, u); } return u;
}

/** A plain shape as a picture. `ring` is in the -5..5 marker frame, `line` is the outline width as a share of the marker size. */
export function shapeUrl(ring: number[][], fill: number[], fill2: number[] | null, outline: { color: number[]; line: number } | null): string {
  const key = JSON.stringify([ring, fill, fill2, outline]); if (typeof document === 'undefined') return 'texture:shape';
  let u = cache.get(key); if (u) return u;
  const n = 96, pad = outline ? (outline.line * n) / 2 : 0, k = n / 10, side = Math.ceil(n + 2 * pad); const css = (c: number[]) => `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`;
  u = draw(side, g => {
    g.beginPath(); ring.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](side / 2 + x * k, side / 2 - y * k)); g.closePath();
    if (fill2) { const q = g.createLinearGradient(0, 0, 0, side); q.addColorStop(0, css(fill)); q.addColorStop(1, css(fill2)); g.fillStyle = q; } else g.fillStyle = css(fill);
    g.fill(); if (outline) { g.lineWidth = outline.line * n; g.lineJoin = 'round'; g.strokeStyle = css(outline.color); g.stroke(); }
  }).toDataURL('image/png');
  cache.set(key, u); return u;
}