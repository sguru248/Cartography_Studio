import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyProject, type MapLayer, type Project } from '../src/model/project';
import { importService, normalise } from '../src/io/import';
import { ATLAS, LICENCE, SETS } from '../src/esri/catalog';
import { access, esriResource, getJson, parseItemLink, plainQuery, PortalError, search, type Session } from '../src/esri/portal';
import { cleanPortal } from '../src/esri/auth';
import { buildWebMap, originalFields, readEffects, readWebMap, saveWebMap, writeEffect, type LiveJson } from '../src/esri/webmap';
import { saveLook, saveProject, toCode, toLyrx } from '../src/export/export';
import { planLayer } from '../src/symbology/renderers';
import { applyTemplate, TEMPLATES } from '../src/symbology/templates';
import { readCommunity, COMMUNITY } from '../src/symbology/community';
import { fc } from './fixtures';

const reply = (j: any, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'content-type': 'application/json' } });
const server = (f: (u: URL) => any) => vi.stubGlobal('fetch', vi.fn(async (u: any) => { const r = f(new URL(String(u))); return r instanceof Response ? r : reply(r); }));
const TOKEN = 'SECRET-TOKEN-123'; const session = (request: Session['request']): Session => ({ portal: 'https://www.arcgis.com', username: 'map maker', fullName: 'Map Maker', request });
afterEach(() => { vi.unstubAllGlobals(); access.session = null; });
const polygons = Array.from({ length: 3 }, (_, k) => [[[k, 0], [k, 1], [k + 1, 1], [k, 0]]]);
const demo = (extra: Partial<MapLayer> = {}): { p: Project; ds: any; l: MapLayer } => { const i = normalise('Areas', fc('Polygon', polygons, k => ({ 'My Field': k })))[0]; const l: MapLayer = { id: 'l1', name: 'Areas', geom: 'polygon', fields: i.fields, count: 3, visible: true, dataId: 'd', style: applyTemplate(TEMPLATES.find(t => t.geom === 'polygon')!), ...extra }; return { l, ds: i.data, p: { ...emptyProject(), title: 'Demo', layers: [l] } }; };
const live = (l: MapLayer, ds: any, more: Partial<LiveJson> = {}): LiveJson => { const plan = planLayer(l, ds); return { plan, renderer: { type: 'simple', symbol: {} }, ...(plan.under ? { under: { type: 'simple' } } : {}), ...(plan.mask ? { mask: { type: 'simple' } } : {}), ...more }; };

describe('catalogue', () => {
  it('holds well-formed, unique ids with a credit', () => { for (const x of [...SETS, ...ATLAS]) expect(x.id, x.title).toMatch(/^[0-9a-f]{32}$/); expect(new Set(SETS.map(s => s.id)).size).toBe(SETS.length); expect(new Set(ATLAS.map(s => s.id)).size).toBe(ATLAS.length); for (const s of SETS) { expect(s.author).toBeTruthy(); expect(LICENCE[s.licence]).toBeTruthy(); } expect(SETS.filter(s => s.kind === 'web')).toHaveLength(28); expect(SETS.filter(s => s.author === 'John Nelson')).toHaveLength(32); });
});
describe('portal', () => {
  const id = 'a'.repeat(32);
  it('understands item links', () => {
    expect(parseItemLink(id)?.id).toBe(id); expect(parseItemLink(`https://www.arcgis.com/home/item.html?id=${id}`)).toEqual({ id, portal: 'https://www.arcgis.com' }); expect(parseItemLink(`https://org.maps.arcgis.com/apps/mapviewer/index.html?webmap=${id}`)).toEqual({ id, portal: 'https://www.arcgis.com' });
    expect(parseItemLink(`https://gis.example.com/portal/home/item.html?id=${id}`)).toEqual({ id, portal: 'https://gis.example.com/portal' }); expect(parseItemLink('https://services.arcgis.com/x/arcgis/rest/services/a/FeatureServer/0')).toBeNull(); expect(parseItemLink(`javascript:alert("${id}")`)).toBeNull();
  });
  it('only loads style parts from arcgis.com', () => { expect(esriResource('./resources/a.json', id)).toBe(`https://www.arcgis.com/sharing/rest/content/items/${id}/resources/a.json`); expect(esriResource('https://cdn.arcgis.com/sharing/x.json', id)).toBe('https://www.arcgis.com/sharing/x.json'); expect(esriResource('https://arcgis.com.evil.example/x.json', id)).toBeNull(); expect(esriResource('http://www.arcgis.com/x.json', id)).toBeNull(); });
  it('makes search words safe', () => { expect(plainQuery('rivers) OR owner:"x"')).toBe('rivers owner x'); expect(plainQuery('Zürich -lakes')).toBe('Zürich lakes'); });
  it('retries a server error once and explains failures', async () => { let n = 0; server(() => (++n === 1 ? new Response('', { status: 503 }) : { results: [], total: 0, nextStart: -1 })); expect((await search('x')).total).toBe(0); expect(n).toBe(2); vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); })); await expect(search('x')).rejects.toThrow(/internet connection/); });
  it('uses the sign-in only when public access fails', async () => {
    const request = vi.fn(async () => ({ ok: 1 })); access.session = session(request); server(() => ({ public: 1 })); expect(await getJson('https://a.example/x')).toEqual({ data: { public: 1 }, secured: false }); expect(request).not.toHaveBeenCalled();
    server(() => ({ error: { code: 499, message: 'Token Required' } })); expect(await getJson('https://a.example/x')).toEqual({ data: { ok: 1 }, secured: true }); access.session = null; await expect(getJson('https://a.example/x')).rejects.toThrow(/Sign in/);
  });
  it('cleans portal addresses', () => { expect(cleanPortal('gis.example.com/portal/home/index.html')).toBe('https://gis.example.com/portal'); expect(cleanPortal('https://www.arcgis.com/')).toBe('https://www.arcgis.com'); expect(() => cleanPortal('http://gis.example.com')).toThrow(PortalError); });
});
describe('services', () => {
  const meta = { name: 'Roads', geometryType: 'esriGeometryPoint', capabilities: 'Query', objectIdField: 'OBJECTID', maxRecordCount: 2, copyrightText: 'City', drawingInfo: { renderer: { type: 'uniqueValue', field1: 'Kind', uniqueValueInfos: [{ value: 'a', label: 'A', symbol: { type: 'esriSMS', style: 'esriSMSCircle', size: 5, color: [1, 2, 3, 255] } }] } } };
  it('pages, filters and keeps the published classes', async () => {
    const where: (string | null)[] = []; server(u => { if (!u.pathname.endsWith('/query')) return meta; where.push(u.searchParams.get('where')); const at = Number(u.searchParams.get('resultOffset')); return { ...fc('Point', at ? [[2, 2]] : [[0, 0], [1, 1]], () => ({ Kind: 'a' })), properties: { exceededTransferLimit: !at } }; });
    const [l] = await importService('https://x.example/arcgis/rest/services/r/FeatureServer/0', 20000, { where: "Kind='a'" }); expect(l.data.features).toHaveLength(3); expect(where).toEqual(["Kind='a'", "Kind='a'"]); expect(l.published?.classes?.items).toHaveLength(1); expect(l.secured).toBe(false); expect(l.attribution).toBe('City');
  });
  it('explains private and non-spatial layers', async () => { server(() => ({ error: { code: 499, message: 'Token Required' } })); await expect(importService('https://x.example/rest/services/r/FeatureServer/0')).rejects.toThrow(/Sign in/); server(() => ({ name: 'T', type: 'Table' })); await expect(importService('https://x.example/rest/services/r/FeatureServer/0')).rejects.toThrow(/without map shapes/); });
});
describe('web maps', () => {
  const effects = 'brightness(1.2) hue-rotate(20deg) blur(4px) bloom(2, 1px, 0) drop-shadow(2px 4px 8px #00000080)';
  it('converts effects both ways', () => { const j = writeEffect(effects)!; expect(j).toEqual([{ type: 'brightness', amount: 1.2 }, { type: 'hue-rotate', angle: 20 }, { type: 'blur', radius: 3 }, { type: 'bloom', strength: 2, radius: 0.75, threshold: 0 }, { type: 'drop-shadow', xoffset: 1.5, yoffset: 3, blurRadius: 6, color: [0, 0, 0, 128] }]); expect(readEffects(j)).toEqual({ brightness: 1.2, hue: 20, blur: 4, bloom: 2, shadow: { x: 2, y: 4, blur: 8, color: '#00000080' } }); expect(readEffects([{ scale: 1, value: [] }])).toEqual({}); });
  it('restores original field names in rules sent to a service', () => { const f = [{ name: 'my_field', alias: 'My Field', type: 'number' as const }]; expect(originalFields({ renderer: { field: 'my_field', valueExpression: '$feature["my_field"] / 2', label: 'my_field' } }, f)).toEqual({ renderer: { field: 'My Field', valueExpression: '$feature["My Field"] / 2', label: 'my_field' } }); });
  it('embeds dropped files with correct rings', () => {
    const { p, ds, l } = demo(); const w = buildWebMap(p, () => live(l, ds), () => ds); expect(w.embedded).toEqual(['Areas']); const find = (x: any): any => x.featureCollection ?? x.layers?.map(find).find(Boolean); const c = find(w.json.operationalLayers[0]).layers[0]; expect(c.featureSet.features).toHaveLength(3); expect(c.layerDefinition.fields[0].type).toBe('esriFieldTypeOID');
    for (const f of c.featureSet.features) { const r = f.geometry.rings[0]; let a = 0; for (let i = 1; i < r.length; i++) a += (r[i][0] - r[i - 1][0]) * (r[i][1] + r[i - 1][1]); expect(a).toBeGreaterThan(0); }
  });
  it('links to services instead of copying them', () => { const url = 'https://x.example/rest/services/r/FeatureServer/0'; const { p, ds, l } = demo({ source: url, where: 'A=1' }); const w = buildWebMap(p, () => live(l, ds), () => ds); const t = JSON.stringify(w.json); expect(w.linked).toEqual(['Areas']); expect(t).toContain(url); expect(t).toContain('A=1'); expect(t).not.toContain('featureCollection'); });
  it('reads back a map it wrote', async () => { const { p, ds, l } = demo(); l.style = { ...l.style, stack: [{ id: 'f', name: 'f', kind: 'fill', on: true, paint: { c: 'main' } }], effects: { blur: 4 }, mask: undefined, opacity: 0.5 }; const w = buildWebMap(p, () => live(l, ds, { renderer: { type: 'simple', symbol: { type: 'esriSFS', style: 'esriSFSSolid', color: [1, 2, 3, 255] } } }), () => ds); const r = await readWebMap(w.json); expect(r.layers).toHaveLength(1); expect(r.layers[0]).toMatchObject({ name: 'Areas', geom: 'polygon', opacity: 0.5, effects: { blur: 4 } }); expect(r.layers[0].data.features).toHaveLength(3); expect(r.layers[0].published?.symbols[0].built.main).toBe('#010203'); });
  it('explains maps without usable layers', async () => { await expect(readWebMap({})).rejects.toThrow(/not a readable/); await expect(readWebMap({ operationalLayers: [{ layerType: 'VectorTileLayer', url: 'x' }] })).rejects.toThrow(/no point, line or area/); });
  it('saves by adding one new item and nothing else', async () => {
    const calls: any[] = []; access.session = session(async (url, params, o) => { calls.push([url, params, o]); return { success: true, id: 'b'.repeat(32) }; }); const { p, ds, l } = demo(); const w = buildWebMap(p, () => live(l, ds), () => ds); const r = await saveWebMap(w, { title: 'T', summary: 's', tags: '' });
    expect(calls).toHaveLength(1); expect(calls[0][0]).toBe('https://www.arcgis.com/sharing/rest/content/users/map%20maker/addItem'); expect(calls[0][1]).toMatchObject({ type: 'Web Map', title: 'T' }); expect(calls[0][1]).not.toHaveProperty('access'); expect(calls[0][1]).not.toHaveProperty('overwrite'); expect(calls[0][2].post).toBe(true); expect(r.url).toContain('b'.repeat(32));
    await expect(saveWebMap({ ...w, size: 9e6 }, { title: 'T', summary: '', tags: '' })).rejects.toThrow(/too much/); access.session = null; await expect(saveWebMap(w, { title: 'T', summary: '', tags: '' })).rejects.toThrow(/Sign in/);
  });
  it('never writes the sign-in into a file', () => { access.session = { ...session(async () => ({})), token: TOKEN } as any; const { p, ds, l } = demo({ secured: true, source: 'https://x.example/rest/services/r/FeatureServer/0' }); const all = [saveProject(p, () => ds), saveLook(l, p), toCode(l, ds, p), JSON.stringify(toLyrx(l, ds)), JSON.stringify(buildWebMap(p, () => live(l, ds), () => ds).json)].join(); expect(all).not.toContain(TOKEN); expect(all).not.toMatch(/token=/i); expect(all).not.toContain('Map Maker'); });
});
describe('community looks', () => {
  const files = import.meta.glob('../community/*.json', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
  it('has looks, and every file loads', () => { expect(Object.keys(files).length).toBeGreaterThan(0); expect(COMMUNITY).toHaveLength(Object.keys(files).length); });
  it.each(Object.entries(files))('%s is valid and draws', (path, text) => { const id = path.split('/').pop()!.replace('.json', ''); expect(id).toMatch(/^[a-z0-9-]+$/); expect(text.length).toBeLessThan(300000); const c = readCommunity(id, text); const g = c.geom; const ds = normalise('x', fc(g === 'point' ? 'Point' : g === 'line' ? 'LineString' : 'Polygon', [g === 'point' ? [0, 0] : g === 'line' ? [[0, 0], [1, 1]] : polygons[0]]))[0].data; const p = planLayer({ geom: g, name: 'x', style: c.style }, ds); expect(JSON.stringify(p.renderer)).not.toMatch(/NaN|undefined/); expect(p.renderer.symbol.data.symbol.symbolLayers.length + (p.under?.symbol.data.symbol.symbolLayers.length ?? 0)).toBeGreaterThan(0); });
  it('rejects files without credit, with links or with closed licences', () => { const ok = JSON.parse(Object.values(files)[0]); const t = (x: any) => () => readCommunity('t', JSON.stringify({ ...ok, ...x })); expect(t({})).not.toThrow(); expect(t({ author: '' })).toThrow(/author/); expect(t({ licence: 'All rights reserved' })).toThrow(/licences/); expect(t({ style: { ...ok.style, blend: 'https://evil.example' } })).toThrow(/another website/); expect(() => readCommunity('t', '{}')).toThrow(/not a look/); });
});
