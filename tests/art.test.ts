import { describe, expect, it } from 'vitest';
import { frameBox, project, shiftView, unitSize } from '../src/art/frame';
import { drawRidges, heightColour, profiles, ridgeArea, ridges, visible } from '../src/art/ridges';
import { heightGrid, metres, terrainCredit, zoomFor } from '../src/art/terrain';
import { PAGES, THEMES } from '../src/poster/poster';

const S = { w: 1000, h: 1414 };
describe('art page', () => {
  it('goes to the page and back, turned or not', () => { for (const v of [{ lat: 25, lon: 56, km: 40 }, { lat: -40, lon: 179.9, km: 900, turn: 90 }, { lat: 65, lon: -18, km: 5000, turn: 180 }]) { const p = project(v, S); for (const [x, y] of [[0, 0], [1000, 1414], [321, 700], [500, 707]]) { const g = p.from(x, y)!, b = p.to(...g)!; expect(b[0]).toBeCloseTo(x, 4); expect(b[1]).toBeCloseTo(y, 4); } } });
  it('puts the right direction at the top', () => { const v = { lat: 25, lon: 56, km: 40 }; expect(project(v, S).to(56, 25.05)![1]).toBeLessThan(707); expect(project({ ...v, turn: 180 }, S).to(56, 25.05)![1]).toBeGreaterThan(707); const e = project({ ...v, turn: 90 }, S).to(56.05, 25)!; expect(e[1]).toBeLessThan(707); expect(e[0]).toBeCloseTo(500, 0); });
  it('keeps areas true', () => { const p = project({ lat: 20, lon: 40, km: 9000 }, S); const area = (lon: number, lat: number) => { const c = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => p.to(lon + a, lat + b)!); let s = 0; c.forEach((q, i) => { const n = c[(i + 1) % 4]; s += q[0] * n[1] - n[0] * q[1]; }); return Math.abs(s / 2) / (Math.sin((lat + 1) * Math.PI / 180) - Math.sin(lat * Math.PI / 180)); }; expect(area(10, 45) / area(40, 20)).toBeCloseTo(1, 2); });
  it('holds the ground under the pointer', () => { for (const turn of [0, 90, 270]) { const v = { lat: 25, lon: 56, km: 60, turn }, a = { x: 200, y: 300 }, b = { x: 640, y: 900 }; for (const z of [1, 1.7]) { const g = project(v, S).from(a.x, a.y)!, n = shiftView(v, S, a, b, z, 5, 5000), q = project(n, S).to(...g)!; expect(q[0]).toBeCloseTo(b.x, 2); expect(q[1]).toBeCloseTo(b.y, 2); expect(n.km).toBeCloseTo(60 / z); } } });
  it('frames a box', () => { const v = frameBox([24, 26, 55, 56], S, 5, 5000), p = project(v, S); for (const [x, y] of [p.to(55, 24)!, p.to(56, 26)!]) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(1000); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(1414); } for (const g of PAGES) expect(Math.min(...Object.values(unitSize(g)))).toBeCloseTo(1000); });
});
describe('heights', () => {
  it('reads the stored colours', () => { expect(metres(128, 0, 0)).toBe(0); expect(metres(135, 142, 128)).toBeCloseTo(1934.5); expect(metres(127, 255, 0)).toBe(-1); });
  it('picks sharper tiles for smaller areas', () => { expect(zoomFor(0.05, 25)).toBeGreaterThan(zoomFor(1, 25)); expect(zoomFor(1e-6, 0)).toBe(13); expect(zoomFor(1e6, 0)).toBe(0); });
  it('samples the right spot, across tile edges and the date line', async () => {
    // A stand-in world whose height is its latitude.
    const get = async (z: number, _x: number, y: number) => { const t = new Float32Array(65536); for (let r = 0; r < 256; r++) t.fill((Math.atan(Math.sinh(Math.PI * (1 - (2 * (y * 256 + r + 0.5)) / (256 * 2 ** z)))) * 180) / Math.PI, r * 256, r * 256 + 256); return t; };
    for (const v of [{ lat: 25, lon: 56, km: 300 }, { lat: -17, lon: 180, km: 900 }]) { const box = { l: 100, r: 900, t: 200, b: 1200 }, g = await heightGrid(v, S, box, 60, 30, get), p = project(v, S); expect(g.data).toHaveLength(1800); for (const [i, j] of [[0, 0], [59, 29], [31, 14]]) expect(g.data[j * 60 + i]).toBeCloseTo(p.from(100 + (800 * i) / 59, 200 + (1000 * j) / 29)![1], 2); }
  });
  it('credits the agencies on the page', () => { expect(terrainCredit({ lat: 25.9, lon: 56.1, km: 40 }, S)).toBe('Elevation: Terrain Tiles (Mapzen), USGS, NOAA'); expect(terrainCredit({ lat: 46.5, lon: 11, km: 300 }, S)).toMatch(/Österreichs.*EU-DEM/); expect(terrainCredit({ lat: -44, lon: 170, km: 100 }, S)).toMatch(/New Zealand/); });
});
describe('ridgelines', () => {
  const opt = { smooth: 0, water: true };
  it('leave seas and flat lakes blank', () => { const r = profiles({ cols: 12, rows: 2, data: Float32Array.from([-5, 0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, ...Array(12).fill(372)]) }, opt); expect([...r.rows[0].slice(0, 3)]).toEqual([NaN, NaN, 0]); expect(r.rows[0][11]).toBe(1); expect(r.rows[1].every(Number.isNaN)).toBe(true); expect([r.min, r.max]).toEqual([10, 100]); expect(profiles({ cols: 3, rows: 1, data: Float32Array.from([-5, 0, 10]) }, { ...opt, water: false }).rows[0].some(Number.isNaN)).toBe(false); });
  it('tidy ragged coasts', () => { const d = Float32Array.from({ length: 200 }, (_, i) => (i < 60 ? (i === 20 ? 3 : -1) : i === 100 ? 0 : i)); const r = profiles({ cols: 200, rows: 1, data: d }, opt).rows[0]; expect(Number.isNaN(r[20])).toBe(true); expect(Number.isNaN(r[100])).toBe(false); expect(r.findIndex(v => !Number.isNaN(v))).toBe(60); });
  it('hide what is behind a nearer hill', () => {
    // A tall front hill in the middle, with a flat line behind it.
    const box = { l: 0, r: 100, t: 10, b: 20 }, rows = [Float32Array.from([0, 0, 0, 0, 0]), Float32Array.from([0, 0, 1, 0, 0])]; const v = visible(ridges(rows, box, 40));
    expect(v[0].ridge.depth).toBe(0); expect(v[1].parts).toHaveLength(1); expect(v[0].parts).toHaveLength(2); const [a, b] = v[0].parts; expect(a.at(-1)![0]).toBeCloseTo(31.25); expect(b[0][0]).toBeCloseTo(68.75); for (const p of [...a, ...b]) expect(p[1]).toBeCloseTo(10);
  });
  it('show lines behind gaps', () => { const v = visible(ridges([Float32Array.from([0, 0, 0]), Float32Array.from([NaN, NaN, NaN])], { l: 0, r: 2, t: 0, b: 1 }, 5)); expect(v[0].parts).toHaveLength(1); expect(v[1].parts).toHaveLength(0); });
  it('stay inside the page and above the words', () => { for (const layout of ['centre', 'corner', 'plate'] as const) for (const border of [true, false]) { const a = ridgeArea(S, layout, true, { height: 20, border }); expect(a.box.b).toBeGreaterThan(a.box.t); if (border) { expect(a.box.t - a.rise).toBeGreaterThan(40); expect(a.box.b).toBeLessThan(1184); } } });
  it('colour every theme and draw every look', () => {
    for (const t of THEMES) for (const h of [0, 0.5, 1, NaN]) expect(heightColour(t, h || 0)).toMatch(/^#[0-9a-f]{6}$/);
    const calls: string[] = [], g: any = new Proxy({}, { get: (_, k) => () => calls.push(String(k)), set: () => true }); const list = ridges([Float32Array.from([0, 1, NaN, 0.5, 0.2])], { l: 0, r: 4, t: 0, b: 1 }, 1); for (const look of ['lines', 'filled', 'height', 'fade'] as const) { calls.length = 0; drawRidges(g, list, { l: 0, r: 4, t: 0, b: 1 }, THEMES[0], { weight: 1, look }); expect(calls).toContain('stroke'); }
  });
});
