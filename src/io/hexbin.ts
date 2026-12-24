import type { Dataset } from '../model/project';

const R = 6378137;
const toM = ([lon, lat]: number[]) => [(lon * Math.PI * R) / 180, R * Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360))];
const toDeg = ([x, y]: number[]) => [(x / R) * (180 / Math.PI), (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI)];
let last: { ds: Dataset; key: string; out: Dataset } | null = null;

/** Honeycomb counts in Web Mercator. `density` is roughly how many cells span the longer side of the data. */
export function hexbin(ds: Dataset, density: number, field?: string): Dataset {
  const key = `${density}|${field ?? ''}`; if (last && last.ds === ds && last.key === key) return last.out;
  const pts: { x: number; y: number; v: number }[] = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const f of ds.features) {
    const cs = f.geometry.type === 'MultiPoint' ? f.geometry.coordinates : [f.geometry.coordinates];
    for (const c of cs) { const [x, y] = toM(c); const v = field ? Number(f.properties[field]) || 0 : 0; pts.push({ x, y, v }); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const span = Math.max(x1 - x0, y1 - y0) || 1000; const dx = span / Math.max(4, density), r = dx / Math.sqrt(3), dy = r * 1.5;
  const bins = new Map<string, { cx: number; cy: number; n: number; t: number }>();
  for (const p of pts) {
    const py = (p.y - y0) / dy, px0 = (p.x - x0) / dx;
    // Compare the two candidate rows and keep the nearest centre.
    let best = { d: Infinity, i: 0, j: 0, cx: 0, cy: 0 };
    for (const j of [Math.floor(py), Math.floor(py) + 1]) {
      const shift = j & 1 ? 0.5 : 0, i = Math.round(px0 - shift), cx = x0 + (i + shift) * dx, cy = y0 + j * dy, d = (cx - p.x) ** 2 + (cy - p.y) ** 2;
      if (d < best.d) best = { d, i, j, cx, cy };
    }
    const k = `${best.i},${best.j}`; const b = bins.get(k) ?? { cx: best.cx, cy: best.cy, n: 0, t: 0 }; b.n++; b.t += p.v; bins.set(k, b);
  }
  const out: Dataset = { type: 'FeatureCollection', features: [...bins.values()].map((b, i) => ({
    type: 'Feature', id: i + 1, properties: { count: b.n, total: b.t },
    geometry: { type: 'Polygon', coordinates: [Array.from({ length: 7 }, (_, k) => { const a = Math.PI / 6 + (k % 6) * (Math.PI / 3); return toDeg([b.cx + r * Math.cos(a), b.cy + r * Math.sin(a)]); })] },
  })) };
  last = { ds, key, out }; return out;
}
