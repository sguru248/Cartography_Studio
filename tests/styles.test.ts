import { describe, expect, it } from 'vitest';
import initSql from 'sql.js';
import type { MapLayer, SymLayer } from '../src/model/project';
import { buildSymbol, drawable, buildWebSymbol, colour, flatten, safeStyle, StyleError } from '../src/io/cim-import';
import { readStylx, writeStylx } from '../src/io/stylx';
import { matchClasses, readLayerFile, readWebRenderer, rendererStyle } from '../src/io/renderer-import';
import { normalise } from '../src/io/import';
import { openStudioFile, saveLook, toLyrx, toStyleItem } from '../src/export/export';
import { emptyProject } from '../src/model/project';
import { compileSymbol } from '../src/symbology/cim';
import { planLayer } from '../src/symbology/renderers';
import { mapper } from '../src/symbology/recolour';
import { applyTemplate, TEMPLATES } from '../src/symbology/templates';
import { fc } from './fixtures';

const rgb = (...v: number[]) => ({ type: 'CIMRGBColor', values: v });
const ring = [[-5, -5], [-5, 5], [5, 5], [5, -5], [-5, -5]];
const vector = (color: any, extra: any = {}) => ({ type: 'CIMVectorMarker', enable: true, size: 12, frame: { xmin: -5, ymin: -5, xmax: 5, ymax: 5 }, markerGraphics: [{ type: 'CIMMarkerGraphic', geometry: { rings: [ring] }, symbol: { type: 'CIMPolygonSymbol', symbolLayers: [{ type: 'CIMSolidFill', enable: true, color }] } }], ...extra });
const point = (...l: any[]) => ({ type: 'CIMPointSymbol', symbolLayers: l }), line = (...l: any[]) => ({ type: 'CIMLineSymbol', symbolLayers: l }), poly = (...l: any[]) => ({ type: 'CIMPolygonSymbol', symbolLayers: l });
const stroke = (color: any, width = 2, effects: any[] = []) => ({ type: 'CIMSolidStroke', enable: true, color, width, capStyle: 'Round', joinStyle: 'Round', effects }); const fill = (color: any) => ({ type: 'CIMSolidFill', enable: true, color });
const ctx = (b: { main: string; accent: string }, main = b.main) => ({ main, accent: b.accent, scale: 1, alpha: 1 });
const layerOf = (geom: 'point' | 'polygon', props: (i: number) => any): { l: MapLayer; ds: any } => { const i = normalise('demo', fc(geom === 'point' ? 'Point' : 'Polygon', Array.from({ length: 9 }, (_, k) => (geom === 'point' ? [k, k] : [[[k, 0], [k, 1], [k + 1, 1], [k, 0]]])), props))[0]; return { ds: i.data, l: { id: 'l', name: 'Demo', geom, fields: i.fields, count: 9, visible: true, dataId: 'd', style: applyTemplate(TEMPLATES.find(t => t.geom === geom)!) } }; };

describe('ArcGIS symbols', () => {
  it('reads every colour model', () => { expect(colour(rgb(10, 20, 30, 50))).toEqual([10, 20, 30, 128]); expect(colour({ type: 'CIMHSVColor', values: [120, 100, 100, 100] })).toEqual([0, 255, 0, 255]); expect(colour({ type: 'CIMCMYKColor', values: [0, 100, 100, 0, 100] })).toEqual([255, 0, 0, 255]); expect(colour({ type: 'CIMGrayColor', values: [90, 100] })).toEqual([90, 90, 90, 255]); expect(colour([1, 2, 3])).toEqual([1, 2, 3, 255]); });
  it('turns plain layers into editable ones and keeps the rest as published', async () => {
    const b = await buildSymbol(poly(stroke(rgb(20, 20, 20, 100), 1.5, [{ type: 'CIMGeometricEffectDashes', dashTemplate: [4, 2] }]), fill(rgb(200, 30, 30, 50)))); expect(b.geom).toBe('polygon'); expect(b.stack.map(l => l.kind)).toEqual(['stroke', 'fill']); expect(b.main).toBe('#c81e1e'); expect(b.stack[0].fx?.dash).toEqual([4, 2]); expect(b.stack[1].paint).toEqual({ c: 'main', a: 0.502 });
    const m = await buildSymbol(point(vector(rgb(0, 120, 200, 100)))); expect(m.stack[0].kind).toBe('cim'); expect(m.main).toBe('#0078c8');
  });
  it('keeps published colours until the main colour changes', async () => {
    const b = await buildSymbol(point(vector(rgb(0, 120, 200, 100)), vector(rgb(255, 255, 255, 100)))); const text = (c: string) => JSON.stringify(compileSymbol(b.stack, 'point', ctx(b, c)));
    expect(text(b.main)).toContain('[0,120,200,255]'); const red = text('#c81e1e'); expect(red).not.toContain('[0,120,200,255]'); expect(red).toContain('[200,30,30,255]'); expect(red).toContain('[255,255,255,255]');
  });
  it('only shifts related colours', () => { const m = mapper('#0078c8', '#c81e1e'); expect(m(0, 120, 200)).toEqual([200, 30, 30]); expect(m(240, 200, 0)).toEqual([240, 200, 0]); });
  it('straightens curves', () => { const c = flatten([[1, 0], { a: [[-1, 0], [0, 0], 0, 0] }]); expect(c.at(-1)!.map(v => Math.round(v * 1000) / 1000 + 0)).toEqual([-1, 0]); for (const [x, y] of c) expect(Math.hypot(x, y)).toBeCloseTo(1, 5); });
});

describe('unsafe symbols', () => {
  it('drops linked pictures, unknown parts and prototype keys', async () => {
    const evil = JSON.parse(`{"type":"CIMPolygonSymbol","__proto__":{"bad":1},"symbolLayers":[{"type":"CIMPictureFill","enable":true,"url":"https://evil.example/track.png","height":20},{"type":"CIMEvilLayer","run":"alert(1)"},{"type":"CIMSolidFill","enable":true,"color":[1,2,3,255],"__proto__":{"bad":1}}]}`);
    const b = await buildSymbol(evil); expect(JSON.stringify(b)).not.toMatch(/evil|Evil|alert/); expect(b.stack).toHaveLength(1); expect(b.notes.join()).toMatch(/linked picture/); expect(({} as any).bad).toBeUndefined();
  });
  it('refuses a symbol with nothing usable', async () => { await expect(buildSymbol(point({ type: 'CIMCharacterMarker', enable: true }))).rejects.toThrow(/font character/); await expect(buildSymbol(null)).rejects.toThrow(StyleError); await expect(buildSymbol({ type: 'CIMMeshSymbol', symbolLayers: [] })).rejects.toThrow(/3D/); });
  it('limits values that would freeze the map', async () => { const b = await buildSymbol(poly({ type: 'CIMHatchFill', enable: true, separation: 0.0001, lineSymbol: line(stroke([0, 0, 0, 255], 1)) })); expect(b.stack[0].sep).toBe(1); const d = await buildSymbol(line(stroke([0, 0, 0, 255], 1, [{ type: 'CIMGeometricEffectDashes', dashTemplate: [0, 0] }]))); expect(d.stack[0].fx?.dash).toBeUndefined(); });
  it('spots symbols the web cannot draw', () => { expect(drawable(point(vector([1, 2, 3, 255])))).toBe(true); expect(drawable({ type: 'CIMPointSymbol', symbolLayers: [{ type: 'CIMCharacterMarker', characterIndex: 40 }] })).toBe(false); const hollow = vector([1, 2, 3, 255]); (hollow.markerGraphics[0] as any).symbol.symbolLayers = [{ type: 'CIMCharacterMarker' }]; expect(drawable(point(hollow))).toBe(false); });
  it('orders waves before dashes and thins fills on marker lines', async () => {
    const b = await buildSymbol(line(stroke([1, 2, 3, 255], 1, [{ type: 'CIMGeometricEffectDashes', dashTemplate: [4, 4] }, { type: 'CIMGeometricEffectWave', amplitude: 1, period: 5 }]))); expect(b.stack[0].cim.effects.map((e: any) => e.type.slice(18))).toEqual(['Wave', 'Dashes']);
    const m = vector([1, 2, 3, 255]); m.markerGraphics[0] = { type: 'CIMMarkerGraphic', geometry: { paths: [[[0, 0], [0, 5]]] }, symbol: { type: 'CIMLineSymbol', effects: [{ type: 'CIMGeometricEffectTaperedPolygon', toWidth: 2 }], symbolLayers: [fill([9, 8, 7, 255])] } } as any; const s = (await buildSymbol(point(m))).stack[0].cim.markerGraphics[0].symbol.symbolLayers[0]; expect(s).toMatchObject({ type: 'CIMSolidStroke', width: 1, color: [9, 8, 7, 255] });
  });
  it('avoids effects that blank the whole symbol', async () => { const m = vector([1, 2, 3, 255], { markerPlacement: { type: 'CIMMarkerPlacementInsidePolygon', stepX: 9, stepY: 9 }, effects: [{ type: 'CIMGeometricEffectOffset', offset: 2 }, { type: 'CIMGeometricEffectMove', offsetX: 1 }] }); const b = await buildSymbol({ ...poly(m), effects: [{ type: 'CIMGeometricEffectDonut', width: 3 }] }); expect(b.stack[0].cim.effects.map((e: any) => e.type)).toEqual(['CIMGeometricEffectMove']); expect(b.notes.join()).toMatch(/Scattered/); });
  it('cleans symbols inside project and look files', () => {
    const { l } = layerOf('polygon', () => ({})); const bad: SymLayer = { id: 'x', name: 'x', kind: 'cim', on: true, paint: { c: 'main' }, cim: { type: 'CIMPictureFill', url: 'https://evil.example/a.png' } }; l.style = { ...l.style, stack: [bad, ...l.style.stack], origin: { name: 'n', url: 'javascript:alert(1)' }, classes: { kind: 'unique', field: 'a', items: [{ label: 'a', values: ['a'], main: '#000000', accent: '#000000', stack: [bad] }] } };
    const f = openStudioFile(saveLook(l, emptyProject())); expect(f?.type).toBe('look'); expect(JSON.stringify(f)).not.toMatch(/evil|javascript/); const s = safeStyle(l.style); expect(s.stack).toHaveLength(l.style.stack.length - 1); expect(s.classes!.items[0].stack).toHaveLength(0);
  });
});

describe('.stylx', () => {
  it('writes a file that reads back with the same symbols', async () => {
    const b = await buildSymbol(poly(stroke(rgb(20, 40, 60, 100), 1.25), fill(rgb(200, 30, 30, 50)))), m = await buildSymbol(point(vector(rgb(0, 120, 200, 100))));
    const bytes = await writeStylx([toStyleItem('polygon', "O'Brien; \"area\"", b, 'Set'), toStyleItem('point', 'Dot', m), toStyleItem('point', 'Dot', m)]); const f = await readStylx(bytes); expect(f.items).toHaveLength(3); expect(f.skipped).toEqual([]);
    const a = f.items.find(i => i.geom === 'polygon')!; expect(a.name).toBe("O'Brien; \"area\""); expect(a.category).toBe('Set'); expect(JSON.stringify(a.symbol)).toContain('"type":"CIMRGBColor"'); const again = await buildSymbol(a.symbol); expect(again.main).toBe(b.main); expect(again.stack.map(({ id, ...x }) => x)).toEqual(b.stack.map(({ id, ...x }) => x));
    const S = await initSql(); const db = new S.Database(bytes); expect(db.exec('select count(distinct KEY) from ITEMS')[0].values[0][0]).toBe(3); expect(db.exec('select count(*) from CLASSES')[0].values[0][0]).toBe(15); db.close();
  });
  // Textured templates need a canvas, so they are checked in the browser.
  it.each(TEMPLATES.filter(t => !applyTemplate(t).stack.some(l => l.tex || l.paint2)).map(t => [t.id, t] as const))('%s survives a round trip', async (_, t) => { const s = applyTemplate(t); const f = await readStylx(await writeStylx([toStyleItem(t.geom, t.name, s)])); const b = await buildSymbol(f.items[0].symbol); expect(b.geom).toBe(t.geom); expect(b.stack.length).toBeGreaterThan(0); });
  it('explains files it cannot use', async () => {
    await expect(readStylx(new TextEncoder().encode('hello there, not a database'))).rejects.toThrow(/not an ArcGIS Pro style/); const S = await initSql(); const make = (sql: string) => { const d = new S.Database(); d.run(sql); const b = d.export(); d.close(); return b; };
    await expect(readStylx(make('create table other (a)'))).rejects.toThrow(/no style items/); const T = 'create table ITEMS (ID integer, CLASS integer, CATEGORY text, NAME text, TAGS text, CONTENT text, KEY text);';
    await expect(readStylx(make(`${T} insert into ITEMS values (1, 6, '', 'a', '', '{}', 'k')`))).rejects.toThrow(/no point, line or polygon.*1 text symbol/); await expect(readStylx(make(`${T} create table meta (key text, value text); insert into meta values ('dictionary_version', '1')`))).rejects.toThrow(/dictionary/);
    const good = JSON.stringify(poly(fill([1, 2, 3, 255]))); const mixed = await readStylx(make(`${T} insert into ITEMS values (1, 5, '', 'a', '', '${good}', 'k'), (2, 5, '', 'b', '', '{broken', 'l'), (3, 1, '', 'c', '', '{}', 'm')`)); expect(mixed.items).toHaveLength(1); expect(mixed.skipped).toEqual(expect.arrayContaining([{ what: 'damaged symbol', count: 1 }, { what: 'color', count: 1 }]));
    const cut = await writeStylx([toStyleItem('polygon', 'a', await buildSymbol(poly(fill([1, 2, 3, 255]))))]); await expect(readStylx(cut.slice(0, 3000))).rejects.toThrow(StyleError);
  });
});

describe('layer files', () => {
  it('reads back categories and class breaks from our own .lyrx', async () => {
    const { l, ds } = layerOf('polygon', i => ({ kind: ['a', 'b', 'c'][i % 3], v: i * 10 })); for (const [method, field, kind] of [['category', 'kind', 'unique'], ['color', 'v', 'breaks']] as const) {
      const x = structuredClone(l); Object.assign(x.style.data, { method, field, classes: 3 }); const [r] = await readLayerFile(JSON.stringify(toLyrx(x, ds))); expect(r.r.geom).toBe('polygon'); expect(r.r.classes?.kind).toBe(kind); expect(r.r.classes?.items).toHaveLength(3);
      const s = rendererStyle(r.r, l.fields, l.style)!; expect(s.data.method).toBe('source'); const p = planLayer({ ...l, style: s }, ds); expect(p.renderer.type).toBe(kind === 'unique' ? 'unique-value' : 'class-breaks'); expect(p.legend.type === 'items' && p.legend.items.length).toBeGreaterThanOrEqual(3); expect(JSON.stringify(p)).not.toMatch(/NaN|undefined/);
      const [again] = await readLayerFile(JSON.stringify(toLyrx({ ...l, style: s }, ds))); expect(again.r.classes?.items).toHaveLength(3);
    }
  });
  it('matches fields by name or alias and converts values', () => { const item = { label: '7', values: ['7', null], stack: [], main: '#000000', accent: '#000000' }; const f = [{ name: 'pop_1', alias: 'POP 1', type: 'number' as const }]; expect(matchClasses({ kind: 'unique', field: 'table.pop 1', items: [item] }, f)).toMatchObject({ field: 'pop_1', items: [{ values: [7, null] }] }); expect(matchClasses({ kind: 'unique', field: 'other', items: [item] }, f)).toBeNull(); expect(matchClasses({ kind: 'breaks', field: 'n', items: [] }, [{ name: 'n', alias: 'n', type: 'string' }])).toBeNull(); });
  it('explains damaged and empty files', async () => { await expect(readLayerFile('{')).rejects.toThrow(/damaged/); await expect(readLayerFile('{"a":1}')).rejects.toThrow(/no layers/); await expect(readLayerFile('{"layerDefinitions":[{"name":"x"}]}')).rejects.toThrow(/no point/); });
});

describe('service drawing rules', () => {
  const sfs = (c: number[]) => ({ type: 'esriSFS', style: 'esriSFSSolid', color: c, outline: { type: 'esriSLS', style: 'esriSLSSolid', color: [0, 0, 0, 255], width: 1 } });
  it('reads plain symbols', async () => { const b = await buildWebSymbol(sfs([10, 20, 30, 255])); expect(b.main).toBe('#0a141e'); expect(b.stack.map(x => x.kind)).toEqual(['stroke', 'fill']); expect((await buildWebSymbol({ type: 'esriSMS', style: 'esriSMSDiamond', color: [1, 2, 3, 255], size: 9 })).stack[0]).toMatchObject({ shape: 'diamond', size: 9 }); });
  it('reads categories, breaks and scripts', async () => {
    const u = await readWebRenderer({ type: 'uniqueValue', field1: 'kind', uniqueValueInfos: [{ value: 'a', label: 'A', symbol: sfs([1, 2, 3, 255]) }, { value: 'b', label: 'B', symbol: sfs([4, 5, 6, 255]) }], defaultSymbol: sfs([9, 9, 9, 255]) }); expect(u.classes?.items.map(i => i.values)).toEqual([['a'], ['b']]); expect(u.classes?.other?.main).toBe('#090909');
    const b = await readWebRenderer({ type: 'classBreaks', field: 'v', minValue: 0, classBreakInfos: [{ classMaxValue: 10, label: 'low', symbol: sfs([1, 2, 3, 255]) }, { classMaxValue: 20, label: 'high', symbol: sfs([1, 2, 3, 255]) }] }); expect(b.classes?.items.map(i => [i.min, i.max])).toEqual([[0, 10], [10, 20]]);
    const s = await readWebRenderer({ type: 'uniqueValue', valueExpression: '1', uniqueValueInfos: [{ value: '1', symbol: sfs([1, 2, 3, 255]) }] }); expect(s.classes).toBeUndefined(); expect(s.notes[0]).toMatch(/script/);
  });
});
