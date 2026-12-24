/** People per square km for 3D population maps, from WorldPop (2020), with country shapes from Esri. */
import { project, type Size, type View } from './frame';
import { ArtError } from './terrain';

export const POP = 'https://worldpop.arcgis.com/arcgis/rest/services';
const LANDS = 'https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/World_Countries_(Generalized)/FeatureServer/0/query';
export type Shape = 'country' | 'circle' | 'page';
export const SHAPES: { id: Shape; name: string }[] = [{ id: 'country', name: 'Country' }, { id: 'circle', name: 'Circle' }, { id: 'page', name: 'Whole page' }];
export type Edges = [west: number, south: number, east: number, north: number];
/** `x` and `y` are page units from the centre, east and south. `land` marks cells inside a country. */
export interface Cells { step: number; hex: boolean; x: Float32Array; y: Float32Array; col: Int32Array; row: Int32Array; cols: number; rows: number; land: Uint8Array }

/** A grid that lies north up around the centre. The camera turns, not the grid. */
export function layCells(s: Size, o: { across: number; hex: boolean; shape: Shape; turn: number; tilt: number; rise: number }): Cells {
  const step = 1000 / o.across, down = o.hex ? step * 0.8660254 : step; const t = o.turn * Math.PI / 180, st = Math.sin(t), ct = Math.cos(t), si = Math.sin(o.tilt * Math.PI / 180), ci = Math.cos(o.tilt * Math.PI / 180);
  const far = s.h / 2 / si + step + s.h * 0.1, near = far + (o.rise * ci) / si, wide = s.w / 2 + step; const reach = o.shape === 'circle' ? 430 : Math.hypot(wide, near); const n = Math.ceil(reach / step), m = Math.ceil(reach / down);
  const x: number[] = [], y: number[] = [], col: number[] = [], row: number[] = [];
  for (let j = -m; j <= m; j++) for (let i = -n; i <= n; i++) {
    const a = (i + (o.hex && j & 1 ? 0.5 : 0)) * step, b = j * down; if (o.shape === 'circle') { if (Math.hypot(a, b) > reach) continue; } else { const up = a * st - b * ct; if (Math.abs(a * ct + b * st) > wide || up > far || up < -near) continue; }
    x.push(a); y.push(b); col.push(i + n); row.push(j + m);
  }
  return { step, hex: o.hex, x: Float32Array.from(x), y: Float32Array.from(y), col: Int32Array.from(col), row: Int32Array.from(row), cols: 2 * n + 1, rows: 2 * m + 1, land: new Uint8Array(x.length) };
}
export const cellKm2 = (c: Cells, v: View, s: Size) => ((c.step * v.km) / s.w) ** 2 * (c.hex ? 0.8660254 : 1);

export interface Land { name: string; rings: [number, number][][] }
/** Marks which country each cell is in: 0 for none, otherwise its place in the list plus one. */
export function nameCells(c: Cells, v: View, s: Size, lands: Land[], coastKm = 15): Int16Array {
  const at = project({ ...v, turn: 0 }, s), out = new Int16Array(c.x.length), grid = new Int32Array(c.cols * c.rows).fill(-1); const rows: number[][] = Array.from({ length: c.rows }, () => []); for (let i = 0; i < out.length; i++) { grid[c.row[i] * c.cols + c.col[i]] = i; rows[c.row[i]].push(i); }
  const lineY = rows.map(r => (r.length ? c.y[r[0]] : NaN)), top = (c.hex ? c.step * 0.8660254 : c.step), first = -((c.rows - 1) / 2) * top;
  lands.forEach((l, id) => {
    const cuts: number[][] = rows.map(() => []);
    for (const ring of l.rings) { let was: [number, number] | null = null; for (const [lon, lat] of ring) { const q = at.to(lon, lat), p: [number, number] | null = q && [q[0] - s.w / 2, q[1] - s.h / 2]; if (p && was && p[1] !== was[1]) { const lo = Math.min(p[1], was[1]), hi = Math.max(p[1], was[1]); for (let r = Math.max(0, Math.ceil((lo - first) / top)); r < c.rows && first + r * top < hi; r++) if (!Number.isNaN(lineY[r])) cuts[r].push(was[0] + ((first + r * top - was[1]) / (p[1] - was[1])) * (p[0] - was[0])); } was = p; } }
    cuts.forEach((k, r) => { if (!k.length) return; k.sort((a, b) => a - b); let n = 0; for (const i of rows[r]) { while (n < k.length && k[n] <= c.x[i]) n++; if (n & 1) out[i] = id + 1; } });
  });
  for (let i = 0; i < out.length; i++) c.land[i] = out[i] ? 1 : 0;
  // The outlines are simplified, so people just off the coast belong to the nearest country.
  let edge: number[] = []; for (let i = 0; i < out.length; i++) if (out[i]) edge.push(i); const steps = coastKm && Math.max(1, Math.round(coastKm / ((c.step * v.km) / s.w)));
  for (let k = 0; k < steps && edge.length; k++) { const next: number[] = []; for (const i of edge) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = c.col[i] + a, y = c.row[i] + b; if (x < 0 || y < 0 || x >= c.cols || y >= c.rows) continue; const q = grid[y * c.cols + x]; if (q >= 0 && !out[q]) { out[q] = out[i]; next.push(q); } } edge = next; }
  return out;
}
/** Keeps some of the cells. */
export function pick(c: Cells, keep: (i: number) => boolean): Cells { const ids: number[] = []; for (let i = 0; i < c.x.length; i++) if (keep(i)) ids.push(i); const f = <T extends Float32Array | Int32Array | Uint8Array>(a: T) => (a as any).constructor.from(ids, (i: number) => a[i]) as T; return { ...c, x: f(c.x), y: f(c.y), col: f(c.col), row: f(c.row), land: f(c.land) }; }

const lands = new Map<string, Promise<Land[]>>();
export async function loadLands(e: Edges, soft: number, get: typeof fetch = fetch): Promise<Land[]> {
  const one = (w: number, x: number, move: number) => { const b = [w, Math.max(-90, e[1]), x, Math.min(90, e[3])].map(n => n.toFixed(2)).join(); const id = `${b}/${soft.toFixed(3)}`; let r = lands.get(id); if (!r) { r = (async () => {
    const q = new URLSearchParams({ where: '1=1', geometry: b, geometryType: 'esriGeometryEnvelope', inSR: '4326', outSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'COUNTRY', maxAllowableOffset: soft.toFixed(4), geometryPrecision: '4', f: 'geojson' }); const a = await get(`${LANDS}?${q}`, { signal: AbortSignal.timeout(25000) }); const j = a.ok ? await a.json() : null; if (!Array.isArray(j?.features)) throw new Error('no outlines');
    return j.features.filter((f: any) => f.geometry).map((f: any) => ({ name: String(f.properties?.COUNTRY ?? ''), rings: f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat() })); })(); r.catch(() => lands.delete(id)); lands.set(id, r); } return r.then(l => l.map(q => ({ ...q, rings: q.rings.map(g => g.map(([a, c]) => [a + move, c] as [number, number])) }))); };
  return (await Promise.all(split(e).map(([w, x, move]) => one(w, x, move)))).flat();
}
/** Cuts an area that crosses the date line into parts the services understand. The last number brings each part back. */
export const split = (e: Edges): [number, number, number][] => { if (e[2] - e[0] >= 360) return [[-180, 180, 0]]; const p: [number, number, number][] = []; if (e[0] < -180) p.push([e[0] + 360, 180, -360]); if (e[2] > -180 && e[0] < 180) p.push([Math.max(-180, e[0]), Math.min(180, e[2]), 0]); if (e[2] > 180) p.push([-180, e[2] - 360, 360]); return p.filter(q => q[1] > q[0]); };

export interface Raster { edges: Edges; w: number; h: number; data: Float32Array }
/** Reads people per square km. The answer has `w` by `h` numbers, north first. */
export type Reader = (service: string, e: Edges, w: number, h: number) => Promise<Float32Array>;
const FINE = 0.0083333333, CITY = 0.0008333333;
/** Reads two or three numbers per tower. Large areas are read more coarsely, which keeps totals within a few percent. */
export function plan(e: Edges, cellDeg: number) { const city = cellDeg < 0.012, own = city ? CITY : FINE; const px = Math.max(own, cellDeg / 2.5, Math.sqrt(((e[2] - e[0]) * (e[3] - e[1])) / 9e5)); return { service: city ? 'WorldPop_Population_Density_100m' : 'WorldPop_Population_Density_1km', px, w: Math.ceil((e[2] - e[0]) / px), h: Math.ceil((e[3] - e[1]) / px) }; }
let had: (Raster & { service: string; px: number }) | null = null;
export async function loadPeople(e: Edges, cellDeg: number, read: Reader): Promise<Raster> {
  const p = plan(e, cellDeg); if (had && had.service === p.service && Math.abs(had.px / p.px - 1) < 0.3 && had.edges[0] <= e[0] && had.edges[1] <= e[1] && had.edges[2] >= e[2] && had.edges[3] >= e[3]) return had;
  const edges: Edges = [e[0], e[3] - p.h * p.px, e[0] + p.w * p.px, e[3]], data = new Float32Array(p.w * p.h);
  await Promise.all(split(edges).map(async ([west, east, move]) => { const w = Math.max(1, Math.round((east - west) / p.px)), off = Math.round((west + move - edges[0]) / p.px); const d = await read(p.service, [west, edges[1], east, edges[3]], w, p.h).catch(x => { throw x instanceof ArtError ? x : new ArtError('The population data did not load. Check your connection and try again.'); }); for (let j = 0; j < p.h; j++) for (let i = 0; i < w; i++) if (i + off >= 0 && i + off < p.w) data[j * p.w + i + off] = clean(d[j * w + i]); }));
  had = { edges, w: p.w, h: p.h, data, service: p.service, px: p.px }; return had;
}
const clean = (v: number) => (v > 0 && v < 1e7 ? v : 0);

/** The west, south, east and north edges of the cells, and how wide one is in degrees. */
export function cellEdges(c: Cells, v: View, s: Size): { edges: Edges; deg: number } {
  const at = project({ ...v, turn: 0 }, s); const e: Edges = [Infinity, Infinity, -Infinity, -Infinity], pad = c.step; for (let i = 0; i < c.x.length; i++) for (const d of [-pad, pad]) { const p = at.from(s.w / 2 + c.x[i] + d, s.h / 2 + c.y[i] + d); if (!p) continue; let lon = p[0]; while (lon - v.lon > 180) lon -= 360; while (lon - v.lon < -180) lon += 360; e[0] = Math.min(e[0], lon); e[2] = Math.max(e[2], lon); e[1] = Math.min(e[1], p[1]); e[3] = Math.max(e[3], p[1]); }
  e[1] = Math.max(-72, e[1]); e[3] = Math.min(84, e[3]); return { edges: e, deg: (c.step * v.km) / s.w / 111.2 };
}
/** Average people per square km in each cell. */
export function density(c: Cells, v: View, s: Size, r: Raster): Float32Array {
  const at = project({ ...v, turn: 0 }, s), out = new Float32Array(c.x.length), px = (r.edges[2] - r.edges[0]) / r.w, deg = (c.step * v.km) / s.w / 111.2; const k = Math.max(2, Math.min(8, Math.ceil((deg / px) * 1.3))), down = c.hex ? c.step * 0.8660254 : c.step;
  for (let i = 0; i < out.length; i++) { let sum = 0; for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) { const p = at.from(s.w / 2 + c.x[i] + ((a + 0.5) / k - 0.5) * c.step, s.h / 2 + c.y[i] + ((b + 0.5) / k - 0.5) * down); if (!p) continue; let lon = p[0]; if (lon < r.edges[0]) lon += 360; else if (lon > r.edges[2]) lon -= 360; const X = Math.floor((lon - r.edges[0]) / px), Y = Math.floor((r.edges[3] - p[1]) / px); if (X >= 0 && Y >= 0 && X < r.w && Y < r.h) sum += r.data[Y * r.w + X]; } out[i] = sum / (k * k); }
  return out;
}
/** Tower heights from 0 to 1. A lower `boost` number lifts small towns. */
export function heights(d: Float32Array, boost: number) { let max = 1; for (const v of d) if (v > max) max = v; return { max, h: d.map(v => (v < 1 ? 0 : (v / max) ** boost)) }; }
