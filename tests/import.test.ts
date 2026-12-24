import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { importFiles, importService, normalise } from '../src/io/import';
import { dbf, fc, file, pointShp, UTM40 } from './fixtures';

const cols = [{ name: 'NAME', type: 'C' as const, len: 12 }, { name: 'POP', type: 'N' as const, len: 8 }]; const rows = [['Dubai', '3600'], ['Muscat', '']];

describe('shapefiles', () => {
  it('reads a zipped, projected shapefile and converts it to longitude/latitude', async () => {
    const z = new JSZip(); z.file('sub/cities.shp', pointShp([[500000, 2700000], [326000, 2790000]])); z.file('sub/cities.dbf', dbf(cols, rows)); z.file('sub/cities.prj', UTM40);
    const r = await importFiles([file('cities.zip', await z.generateAsync({ type: 'arraybuffer' }))]); expect(r.errors).toEqual([]); const l = r.layers[0];
    expect(l.name).toBe('cities'); expect(l.geom).toBe('point'); const [x, y] = l.data.features[0].geometry.coordinates; expect(x).toBeCloseTo(57, 4); expect(y).toBeGreaterThan(24.3); expect(y).toBeLessThan(24.5);
    expect(l.data.features[1].geometry.coordinates[0]).toBeCloseTo(55.27, 1); expect(l.fields.map(f => f.type)).toEqual(['string', 'number']); expect(l.data.features[0].properties).toEqual({ NAME: 'Dubai', POP: 3600 }); expect(l.data.features[1].properties.POP).toBeNull();
  });
  it('reads loose parts and warns when the .prj is missing', async () => {
    const r = await importFiles([file('a.shp', pointShp([[55, 25]])), file('a.DBF', dbf(cols, [rows[0]]))]); expect(r.errors).toEqual([]); expect(r.layers[0].warnings[0]).toMatch(/\.prj/); expect(r.layers[0].data.features[0].properties.NAME).toBe('Dubai');
  });
  it('explains projected coordinates without a .prj', async () => { const r = await importFiles([file('a.shp', pointShp([[500000, 2700000]]))]); expect(r.layers).toEqual([]); expect(r.errors[0]).toMatch(/not longitude and latitude/); });
  it('asks for the .shp when only side files are dropped', async () => { expect((await importFiles([file('a.dbf', 'x')])).errors[0]).toMatch(/\.shp file is missing/); });
  it('names the problem for broken and unsupported files, and still loads good ones', async () => {
    const r = await importFiles([file('bad.zip', 'nope'), file('x.gdb', ''), file('p.pdf', ''), file('bad.shp', 'zz'), file('ok.geojson', JSON.stringify(fc('Point', [[1, 2]])))]); expect(r.errors).toHaveLength(4); expect(r.layers).toHaveLength(1);
  });
  it('recognises a zipped geodatabase', async () => { const z = new JSZip(); z.file('d.gdb/a001.gdbtable', 'x'); expect((await importFiles([file('d.zip', await z.generateAsync({ type: 'arraybuffer' }))])).errors[0]).toMatch(/geodatabase/); });
});
describe('text formats', () => {
  it('reads CSV, keeps leading zeros and skips rows without coordinates', async () => {
    const r = await importFiles([file('s.csv', '\uFEFFcode,Latitude,Longitude,val\n007,25.1,55.2,1.5\n012,,,2\n')]); const l = r.layers[0]; expect(l.data.features).toHaveLength(1); expect(l.data.features[0].properties).toMatchObject({ code: '007', val: 1.5 }); expect(l.warnings[0]).toMatch(/without a shape/);
  });
  it('lists the columns when CSV coordinates are missing', async () => { expect((await importFiles([file('s.csv', 'a,b\n1,2')])).errors[0]).toMatch(/Found: a, b/); });
  it('reads TopoJSON', async () => { const t = { type: 'Topology', objects: { roads: { type: 'LineString', arcs: [0], properties: { n: 1 } } }, arcs: [[[0, 0], [1, 1]]] }; const r = await importFiles([file('t.topojson', JSON.stringify(t))]); expect(r.layers[0].name).toBe('roads'); expect(r.layers[0].geom).toBe('line'); });
  it('reads Esri JSON and Web Mercator GeoJSON', async () => {
    const e = { spatialReference: { wkid: 102100 }, features: [{ attributes: { A: 1 }, geometry: { x: 6122571.99, y: 2875744.62 } }] }; const g = { ...fc('Point', [[6122571.99, 2875744.62]]), crs: { properties: { name: 'urn:ogc:def:crs:EPSG::3857' } } };
    const r = await importFiles([file('e.json', JSON.stringify(e)), file('g.geojson', JSON.stringify(g))]); for (const l of r.layers) { expect(l.data.features[0].geometry.coordinates[0]).toBeCloseTo(55, 3); expect(l.data.features[0].geometry.coordinates[1]).toBeCloseTo(25, 2); } expect(r.layers).toHaveLength(2);
  });
  it('rejects invalid JSON', async () => { expect((await importFiles([file('x.geojson', '{')])).errors[0]).toMatch(/not valid JSON/); });
});
describe('normalise', () => {
  it('splits mixed geometry, collections and Z values', () => {
    const r = normalise('m', { type: 'FeatureCollection', features: [{ properties: { a: 1 }, geometry: { type: 'GeometryCollection', geometries: [{ type: 'Point', coordinates: [1, 2, 9] }, { type: 'LineString', coordinates: [[0, 0, 1], [1, 1, 1]] }] } }] }); expect(r.map(l => l.geom)).toEqual(['point', 'line']); expect(r[0].data.features[0].geometry.coordinates).toEqual([1, 2]);
  });
  it('makes field names safe and unique, and resolves mixed types to text', () => {
    const r = normalise('f', fc('Point', [[0, 0], [1, 1]], i => ({ 'Área km²': 1, 'area km2': 2, '2020': 3, mix: i ? 'a' : 1, o: { x: 1 } })))[0]; const n = r.fields.map(f => f.name); expect(new Set(n.map(x => x.toLowerCase())).size).toBe(5); n.forEach(x => expect(x).toMatch(/^[A-Za-z_]\w*$/)); expect(r.fields.find(f => f.alias === 'mix')!.type).toBe('string');
  });
  it('fails clearly on empty data', () => { expect(() => normalise('e', { type: 'FeatureCollection', features: [] })).toThrow(/No map features/); });
});
describe('services', () => {
  it('rejects addresses that are not layers', async () => { await expect(importService('hello')).rejects.toThrow(/not a web address/); await expect(importService('javascript:alert(1)')).rejects.toThrow(/http/); await expect(importService('https://example.com/page')).rejects.toThrow(/FeatureServer/); });
});
