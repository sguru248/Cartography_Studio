import { describe, expect, it } from 'vitest';
import { cellEdges, cellKm2, density, heights, layCells, loadLands, loadPeople, nameCells, pick, plan, split, type Land, type Reader } from '../src/art/people';

const S = { w: 1000, h: 1414 }, V = { lat: 25, lon: 55, km: 500 }, O = { across: 50, hex: false, shape: 'page' as const, turn: 0, tilt: 45, rise: 300 };
const box = (w: number, s: number, e: number, n: number): [number, number][] => [[w, s], [w, n], [e, n], [e, s], [w, s]];
describe('population cells', () => {
  it('cover the tilted page, however it is turned', () => { for (const hex of [false, true]) for (const turn of [0, 35, 180, 270]) { const c = layCells(S, { ...O, hex, turn }), t = turn * Math.PI / 180; const near = (a: number, b: number) => { let m = Infinity; for (let i = 0; i < c.x.length; i++) m = Math.min(m, Math.hypot(c.x[i] - a, c.y[i] - b)); return m; }; for (const [r, u] of [[-490, 0], [490, 0], [0, 950], [0, -950], [480, 900]]) expect(near(r * Math.cos(t) + u * Math.sin(t), r * Math.sin(t) - u * Math.cos(t))).toBeLessThan(c.step); } });
  it('fill a circle evenly', () => { for (const hex of [false, true]) { const c = layCells(S, { ...O, hex, shape: 'circle' }); expect((c.x.length * cellKm2(c, V, S)) / (Math.PI * 215 ** 2)).toBeCloseTo(1, 1); } });
  it('know their country, holes and the nearby coast', () => {
    const c = layCells(S, { ...O, across: 200, shape: 'circle' }), lands: Land[] = [{ name: 'A', rings: [box(54, 24, 55, 26), box(54.4, 24.8, 54.7, 25.2)] }, { name: 'B', rings: [box(55, 24, 56, 26)] }]; const id = nameCells(c, V, S, lands, 0); const at = (lon: number, lat: number) => { const x = ((lon - 55) * 111.2 * Math.cos(lat * Math.PI / 180)) * 2, y = -(lat - 25) * 111.2 * 2; let b = 0, m = Infinity; for (let i = 0; i < c.x.length; i++) { const d = Math.hypot(c.x[i] - x, c.y[i] - y); if (d < m) { m = d; b = i; } } return b; };
    expect(id[at(54.2, 25)]).toBe(1); expect(id[at(55.5, 25.5)]).toBe(2); expect(id[at(54.55, 25)]).toBe(0); expect(id[at(56.6, 25)]).toBe(0);
    const area = (n: number) => id.filter(v => v === n).length * cellKm2(c, V, S); expect(area(2) / (2 * 111.2 * 111.2 * Math.cos(25 * Math.PI / 180))).toBeCloseTo(1, 1);
    const wide = nameCells(c, V, S, lands, 15); expect(wide.filter(v => v > 0).length).toBeGreaterThan(id.filter(v => v > 0).length); expect(pick(c, i => id[i] === 2).x.length).toBe(id.filter(v => v === 2).length);
  });
});
describe('population numbers', () => {
  it('ask for fine data only in cities, and never for too much', () => { expect(plan([55, 25, 55.5, 25.5], 0.003).service).toMatch(/100m/); expect(plan([50, 20, 60, 30], 0.03)).toMatchObject({ service: 'WorldPop_Population_Density_1km' }); for (const e of [[55, 25, 57, 27], [50, 20, 60, 30], [-60, -40, 60, 70]] as const) for (const deg of [0.001, 0.02, 0.3]) { const p = plan([...e], deg); expect(p.w * p.h).toBeLessThan(1.1e6); expect(Math.max(p.w, p.h)).toBeLessThanOrEqual(4100); } });
  it('cut areas at the date line', () => { expect(split([170, 0, 190, 5])).toEqual([[170, 180, 0], [-180, -170, 360]]); expect(split([-190, 0, -170, 5])).toEqual([[170, 180, -360], [-180, -170, 0]]); expect(split([10, 0, 20, 5])).toEqual([[10, 20, 0]]); });
  it('keep the total and the place, also across the date line', async () => {
    for (const lon of [55, 179.6]) for (const hex of [false, true]) {
      // 100 people per square km everywhere, and a dense square just east of the centre.
      const V2 = { ...V, lon }; const read: Reader = async (_s, e, w, h) => Float32Array.from({ length: w * h }, (_, i) => { let x = e[0] + ((i % w) + 0.5) * ((e[2] - e[0]) / w); const y = e[3] - (Math.floor(i / w) + 0.5) * ((e[3] - e[1]) / h); while (x - lon < -180) x += 360; return x > lon + 0.5 && x < lon + 1 && y > 25 && y < 25.5 ? 5000 : 100; });
      const c = layCells(S, { ...O, hex, shape: 'circle' }), n = cellEdges(c, V2, S), d = density(c, V2, S, await loadPeople([n.edges[0] - Math.random() * 0.01, n.edges[1], n.edges[2] + 1, n.edges[3] + 1], n.deg, read)); const total = d.reduce((a, b) => a + b, 0) * cellKm2(c, V2, S), want = 100 * Math.PI * 215 ** 2 + 4900 * 0.25 * 111.2 * 111.2 * Math.cos(25.25 * Math.PI / 180); expect(total / want).toBeCloseTo(1, 1); let m = 0; d.forEach((v, i) => { if (v > d[m]) m = i; }); expect(c.x[m]).toBeGreaterThan(80); expect(c.y[m]).toBeLessThan(5); }
  });
  it('say so when the service fails', async () => { await expect(loadPeople([1, 1, 3, 3], 0.1, async () => { throw new Error('x'); })).rejects.toThrow(/did not load/); });
  it('scale towers', () => { const d = Float32Array.from([0, 0.5, 100, 400]); expect([...heights(d, 1).h]).toEqual([0, 0, 0.25, 1]); expect(heights(d, 0.5).h[2]).toBeCloseTo(0.5); expect([...heights(new Float32Array(2), 0.5).h]).toEqual([0, 0]); });
  it('read country outlines and report a refusal', async () => {
    const ok: any = async () => ({ ok: true, json: async () => ({ features: [{ properties: { COUNTRY: 'Fiji' }, geometry: { type: 'MultiPolygon', coordinates: [[box(-180, -17, -179, -16)], [box(177, -18, 178, -17)]] } }, { properties: {}, geometry: null }] }) }); const r = await loadLands([175, -20, 178.9, -15], 0.01, ok); expect(r).toHaveLength(1); expect(r[0].rings).toHaveLength(2); const both = await loadLands([175, -20, 185, -15], 0.01, ok); expect(both[1].rings[0][0][0]).toBe(180);
    await expect(loadLands([1, 1, 2, 2], 0.01, (async () => ({ ok: true, json: async () => ({ error: {} }) })) as any)).rejects.toThrow();
  });
});
