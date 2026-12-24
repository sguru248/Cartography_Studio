/** Reads heights from Terrain Tiles, a public elevation dataset: https://registry.opendata.aws/terrain-tiles/ */
import { project, type Size, type View } from './frame';

export const TERRAIN = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
export class ArtError extends Error {}
/** Each colour holds a height in metres. */
export const metres = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768;
export type Tile = Float32Array;
const kept = new Map<string, Promise<Tile>>();

async function readTile(z: number, x: number, y: number): Promise<Tile> {
  for (let go = 0; ; go++) try {
    const r = await fetch(`${TERRAIN}/${z}/${x}/${y}.png`, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(String(r.status));
    // The colours are numbers, so the browser must not adjust them.
    const im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, 256, 256).data; const out = new Float32Array(65536); for (let i = 0; i < 65536; i++) out[i] = metres(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); return out;
  } catch (e) { if (go) throw new ArtError('The heights did not load. Check your connection and try again.'); }
}
const loadTile = (z: number, x: number, y: number) => {
  const id = `${z}/${x}/${y}`; let t = kept.get(id); if (!t) { t = readTile(z, x, y); t.catch(() => kept.delete(id)); kept.set(id, t); if (kept.size > 160) kept.delete(kept.keys().next().value!); } return t;
};

/** The zoom whose pixels are about as wide as the gap between samples. */
export const zoomFor = (gapKm: number, lat: number) => Math.max(0, Math.min(13, Math.round(Math.log2((156.543 * Math.cos(lat * Math.PI / 180)) / gapKm) - 0.25)));
export interface Grid { cols: number; rows: number; data: Float32Array }
/** Heights at `cols` by `rows` points spread over part of the page. */
export async function heightGrid(v: View, s: Size, box: { l: number; r: number; t: number; b: number }, cols: number, rows: number, get: (z: number, x: number, y: number) => Promise<Tile> = loadTile, step?: (done: number, all: number) => void): Promise<Grid> {
  const at = project(v, s), n = cols * rows, lon = new Float64Array(n), lat = new Float64Array(n);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = at.from(box.l + ((box.r - box.l) * i) / (cols - 1), box.t + ((box.b - box.t) * j) / Math.max(1, rows - 1)); lon[j * cols + i] = p ? p[0] : NaN; lat[j * cols + i] = p ? p[1] : NaN; }
  let z = zoomFor((v.km * (box.r - box.l)) / s.w / cols, v.lat); const px = new Float64Array(n), py = new Float64Array(n); let need: Map<number, [number, number]>;
  for (; ; z--) {
    const size = 256 * 2 ** z, wide = 2 ** z; need = new Map(); const want = (X: number, Y: number) => { const x = ((Math.floor(X / 256) % wide) + wide) % wide, y = Math.max(0, Math.min(wide - 1, Math.floor(Y / 256))); need.set(y * wide + x, [x, y]); };
    for (let i = 0; i < n; i++) { if (!(Math.abs(lat[i]) <= 85)) { px[i] = NaN; continue; } const f = Math.sin(lat[i] * Math.PI / 180); px[i] = ((lon[i] + 180) / 360) * size - 0.5; py[i] = (0.5 - Math.log((1 + f) / (1 - f)) / (4 * Math.PI)) * size - 0.5; const X = Math.floor(px[i]), Y = Math.floor(py[i]); want(X, Y); want(X + 1, Y + 1); want(X + 1, Y); want(X, Y + 1); }
    if (need.size <= 48 || z === 0) break;
  }
  const wide = 2 ** z, tiles = new Map<number, Tile>(); await Promise.all([...need].map(async ([id, [x, y]]) => { tiles.set(id, await get(z, x, y)); step?.(tiles.size, need.size); }));
  const read = (X: number, Y: number) => { const x = ((X % (wide * 256)) + wide * 256) % (wide * 256), y = Math.max(0, Math.min(wide * 256 - 1, Y)); return tiles.get((y >> 8) * wide + (x >> 8))![(y & 255) * 256 + (x & 255)]; };
  const data = new Float32Array(n); for (let i = 0; i < n; i++) { if (Number.isNaN(px[i])) { data[i] = NaN; continue; } const X = Math.floor(px[i]), Y = Math.floor(py[i]), a = px[i] - X, b = py[i] - Y; data[i] = (read(X, Y) * (1 - a) + read(X + 1, Y) * a) * (1 - b) + (read(X, Y + 1) * (1 - a) + read(X + 1, Y + 1) * a) * b; }
  return { cols, rows, data };
}

/** Credits asked for by https://github.com/tilezen/joerd/blob/master/docs/attribution.md, for the parts of the world on the page. Boxes are south, north, west, east. */
const OWNERS: [string, [number, number, number, number][]][] = [
  ['ArcticDEM (DigitalGlobe, NSF awards 1043681, 1559691, 1542736)', [[60, 84, -180, 180]]], ['© Commonwealth of Australia (Geoscience Australia) 2017', [[-44, -9, 112, 155]]], ['© offene Daten Österreichs', [[46.3, 49.1, 9.5, 17.2]]],
  ['Open Government Licence – Canada', [[41.6, 84, -141, -52]]], ['EU-DEM, produced using Copernicus data funded by the European Union', [[34, 72, -25, 45]]], ['INEGI, Continental relief, 2016', [[14.5, 32.8, -118.5, -86.7]]],
  ['© Crown copyright, Land Information New Zealand 2011', [[-48, -34, 166, 179]]], ['© Kartverket', [[57.8, 71.3, 4, 31.5]]], ['© Environment Agency 2015', [[49.8, 55.9, -6.5, 1.9]]],
];
export function terrainCredit(v: View, s: Size) {
  const at = project(v, s), pts: [number, number][] = []; for (let j = 0; j <= 12; j++) for (let i = 0; i <= 12; i++) { const p = at.from((s.w * i) / 12, (s.h * j) / 12); if (p) pts.push(p); }
  return ['Elevation: Terrain Tiles (Mapzen), USGS, NOAA', ...OWNERS.filter(([, bs]) => bs.some(b => pts.some(([x, y]) => y >= b[0] && y <= b[1] && x >= b[2] && x <= b[3]) || (v.lat >= b[0] && v.lat <= b[1] && v.lon >= b[2] && v.lon <= b[3]))).map(o => o[0])].join('  |  ');
}
