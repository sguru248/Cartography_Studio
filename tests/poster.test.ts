import { describe, expect, it } from 'vitest';
import { emptyProject, type MapLayer } from '../src/model/project';
import { CITIES, findPlaces, parseCoords, readPlace } from '../src/poster/places';
import { crc, withDpi } from '../src/poster/png';
import { coordText, detailKm, isLatin, PAGES, posterLayer, scaleFor, sheetSize, shift, streetStyle, THEMES } from '../src/poster/poster';
import { planLayer } from '../src/symbology/renderers';
import { applyTemplate, TEMPLATES } from '../src/symbology/templates';
import { store } from '../src/ui/store';

/** Contrast as defined by WCAG 2. */
const luminance = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
describe('poster themes', () => {
  it('are complete, unique and readable', () => { expect(THEMES).toHaveLength(12); expect(new Set(THEMES.map(t => t.id)).size).toBe(12); for (const t of THEMES) { for (const c of [t.bg, t.water, t.park, t.building, t.text, ...t.roads]) expect(c, t.id).toMatch(/^#[0-9a-f]{6}$/); expect(ratio(t.text, t.bg), t.id).toBeGreaterThan(4.5); } });
  it('fade from motorways to side streets', () => { for (const t of THEMES) { const c = t.roads.map(r => ratio(r, t.bg)); expect(c[0], t.id).toBeGreaterThan(c[2]); expect(c[2], t.id).toBeGreaterThan(c[3]); expect(c[3], t.id).toBeGreaterThan(1.25); } });
});
describe('street style', () => {
  const show = { parks: true, buildings: true, rail: true, paths: true };
  it('draws big roads last and widest, in proportion to the page', () => { const w = (n: number) => (streetStyle(THEMES[0], ['https://x/{z}/{x}/{y}.pbf'], n, show).layers as any[]).filter(l => l['source-layer'] === 'transportation' && l.id !== 'rail').map(l => l.paint['line-width'].stops[1][1]); const a = w(1400), b = w(700); expect([...a].sort((x, y) => x - y)).toEqual(a); b.forEach((x, i) => expect(x).toBeCloseTo(a[i] / 2)); });
  it('leaves out what is switched off', () => { const ids = (streetStyle(THEMES[0], [], 1400, { parks: false, buildings: false, rail: false, paths: false }).layers as any[]).map(l => l.id); for (const x of ['park', 'green', 'building', 'rail', 'path']) expect(ids).not.toContain(x); expect(ids).toContain('water'); });
});
describe('pages', () => {
  it('keep the page shape on the hidden sheet', () => { for (const p of PAGES) for (const d of [1, 0.7]) { const s = sheetSize(p, d); expect(s.w / s.h).toBeCloseTo(p.w / p.h, 2); } });
  it('turn a width in kilometres into a map scale', () => { const km = detailKm(1400, 25); expect(scaleFor(km, 1400, 25)).toBeCloseTo(72224, 0); expect(km).toBeGreaterThan(20); });
  it('keep the ground under the pointer when dragged or zoomed', () => {
    const size = { w: 1400, h: 1980 }, v = { lat: 25.2, lon: 55.27, km: 20 }, rad = Math.PI / 180, merc = (la: number) => Math.log(Math.tan(Math.PI / 4 + (la * rad) / 2));
    const at = (q: typeof v, s: { x: number; y: number }, res: number) => [q.lon * rad + (s.x - 700) * res, merc(q.lat) - (s.y - 990) * res]; const r = 20000 / Math.cos(v.lat * rad) / 1400 / 6378137, from = { x: 300, y: 400 }, to = { x: 900, y: 1500 };
    for (const z of [1, 1.6]) { const n = shift(v, size, from, to, z), a = at(v, from, r), b = at(n, to, r / z); expect(b[0]).toBeCloseTo(a[0], 9); expect(b[1]).toBeCloseTo(a[1], 9); expect(n.km).toBeCloseTo(20 / z); }
    const east = shift(v, size, { x: 0, y: 0 }, { x: 100, y: 0 }); expect(east.lon).toBeLessThan(v.lon); expect(east.lat).toBeCloseTo(v.lat); expect(shift(v, size, from, from, 1000).km).toBe(1.5); expect(shift({ ...v, lon: 179.99 }, size, { x: 1400, y: 0 }, { x: 0, y: 0 }).lon).toBeLessThan(-179);
  });
  it('write the print size into the file', () => { expect(crc(new TextEncoder().encode('123456789'))).toBe(0xcbf43926); const png = new Uint8Array(60); png.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]); const out = withDpi(png, 300); expect(out.length).toBe(81); expect(String.fromCharCode(...out.slice(37, 41))).toBe('pHYs'); expect(new DataView(out.buffer).getUint32(41)).toBe(11811); expect(withDpi(new Uint8Array(5), 300).length).toBe(5); });
});
describe('lettering', () => {
  it('writes coordinates for every hemisphere', () => { expect(coordText(25.2, 55.27)).toBe('25.2000° N   55.2700° E'); expect(coordText(-33.9, -70.6)).toBe('33.9000° S   70.6000° W'); });
  it('spaces Latin letters only', () => { expect(isLatin('São Paulo 2')).toBe(true); for (const t of ['دبي', '東京', 'Dubai دبي']) expect(isLatin(t)).toBe(false); });
});
describe('places', () => {
  it('reads typed coordinates', () => { expect(parseCoords('25.2, 55.27')).toEqual({ lat: 25.2, lon: 55.27 }); expect(parseCoords('33.9 S, 70.6 W')).toEqual({ lat: -33.9, lon: -70.6 }); expect(parseCoords('Dubai')).toBeNull(); expect(parseCoords('95, 10')).toBeNull(); });
  it('has sound ready-made cities', () => { for (const c of CITIES) { expect(Math.abs(c.lat)).toBeLessThan(85); expect(c.km).toBeLessThanOrEqual(24); } });
  it('reads a search result and keeps the frame near the centre', () => { const r = { name: 'Dubai', lat: '25.07', lon: '55.17', boundingbox: ['23', '26', '53', '57'], address: { country: 'United Arab Emirates' }, namedetails: { name: 'دبي' } }; expect(readPlace(r)).toEqual({ name: 'Dubai', area: 'United Arab Emirates', local: 'دبي', lat: 25.07, lon: 55.17, km: 20, box: [23, 26, 53, 57] }); expect(readPlace({ lat: 'x' })).toBeNull(); });
  it('asks once per name and explains a refusal', async () => {
    let n = 0; const ok = (async () => { n++; return new Response(JSON.stringify([{ name: 'A', lat: 1, lon: 2 }])); }) as any; await findPlaces('Same  Town', ok); await findPlaces('same town', ok); expect(n).toBe(1);
    await expect(findPlaces('other', (async () => new Response('', { status: 429 })) as any)).rejects.toThrow(/busy/);
  });
});
describe('layers on a poster', () => {
  it('enlarge every studio style without touching the original', () => { for (const t of TEMPLATES) { const l = { id: 'a', name: 'A', geom: t.geom, fields: [], count: 1, visible: true, dataId: 'd', style: applyTemplate(t) } as MapLayer; const before = JSON.stringify(l); const big = posterLayer(l, 3); expect(JSON.stringify(l)).toBe(before); big.style.stack.forEach((x, i) => { const o = l.style.stack[i]; if (o.width) expect(x.width).toBeCloseTo(o.width * 3); if (o.size) expect(x.size).toBeCloseTo(o.size * 3); }); expect(planLayer(big, { type: 'FeatureCollection', features: [] }).renderer).toBeTruthy(); } });
  it('opens without changing the project', () => { const was = store.project; store.setUi({ poster: true }); expect(store.project).toBe(was); expect(was.backdrop).toEqual(emptyProject().backdrop); store.setUi({ poster: false }); });
});
