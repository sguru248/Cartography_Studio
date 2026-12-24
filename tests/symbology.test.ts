import { describe, expect, it } from 'vitest';
import { History, emptyProject, type Geom, type MapLayer } from '../src/model/project';
import { normalise } from '../src/io/import';
import { hexbin } from '../src/io/hexbin';
import { classify } from '../src/symbology/classify';
import { METHODS, effectString, niceNumber, planLayer, suggest } from '../src/symbology/renderers';
import { applyTemplate, TEMPLATES } from '../src/symbology/templates';
import { BACKDROPS } from '../src/map/backdrops';
import { RAMPS, sampleRamp } from '../src/symbology/palettes';
import { fitLook, openStudioFile, saveLook, saveProject, toCode, toLyrx } from '../src/export/export';
import { fc } from './fixtures';

const shape = (g: Geom, i: number) => (g === 'point' ? [i, i] : g === 'line' ? [[i, 0], [i + 1, 1]] : [[[i, 0], [i, 1], [i + 1, 1], [i, 0]]]);
const TYPE = { point: 'Point', line: 'LineString', polygon: 'Polygon' };
const make = (g: Geom, n = 30) => { const l = normalise('demo', fc(TYPE[g], Array.from({ length: n }, (_, i) => shape(g, i)), i => ({ kind: ['a', 'b', 'c'][i % 3], v: i === 5 ? null : i * i, w: 40 - i, z: i % 4 })))[0]; return l; };
const layer = (g: Geom, t = TEMPLATES.find(x => x.geom === g)!): { l: MapLayer; ds: any } => { const i = make(g); return { ds: i.data, l: { id: 'l', name: 'Demo </script> layer', geom: g, fields: i.fields, count: 30, visible: true, dataId: 'd', style: applyTemplate(t) } }; };
const cims = (x: any, out: any[] = []): any[] => { if (Array.isArray(x)) x.forEach(y => cims(y, out)); else if (x && typeof x === 'object') { if (x.type === 'CIMSymbolReference') out.push(x.symbol); else Object.values(x).forEach(y => cims(y, out)); } return out; };

describe('classification', () => {
  const v = [1, 2, 3, 4, 100, 101, 102, 500, 505];
  it('finds natural groups', () => { const b = classify(v, 3, 'natural'); expect(b).toHaveLength(4); expect(b[1]).toBe(4); expect(b[2]).toBe(102); });
  it.each(['quantile', 'equal', 'natural', 'stddev'] as const)('%s gives ascending breaks that cover the data', how => { for (let n = 2; n <= 9; n++) { const b = classify(v, n, how); expect(b[0]).toBe(1); expect(b.at(-1)).toBe(505); expect(b).toEqual([...new Set(b)].sort((p, q) => p - q)); } });
  it('copes with one value, no values and odd manual breaks', () => { expect(classify([5, 5], 4, 'quantile')).toEqual([5, 5]); expect(classify([], 4, 'natural')).toEqual([0, 1]); expect(classify(v, 3, 'manual', [900, 50, 50, NaN])).toEqual([1, 50, 505]); });
});
describe('templates', () => {
  it('has unique ids, real backdrops and palettes', () => { expect(new Set(TEMPLATES.map(t => t.id)).size).toBe(TEMPLATES.length); for (const t of TEMPLATES) { expect(BACKDROPS.some(b => b.id === t.backdrop), t.id).toBe(true); expect(RAMPS.some(r => r.id === t.ramp) && RAMPS.some(r => r.id === t.catRamp), t.id).toBe(true); expect(t.source.path).toMatch(/^[a-z-]+\/[a-z-]+\/[a-z0-9-]+$/); } });
  it.each(TEMPLATES.map(t => [t.id, t] as const))('%s draws with every data method', (_, t) => {
    for (const m of METHODS.filter(x => x.geoms.includes(t.geom))) {
      const { l, ds } = layer(t.geom, t); Object.assign(l.style.data, { method: m.id, field: m.needs === 'any' ? 'kind' : m.needs === 'none' ? undefined : 'v', field2: 'w', fields: ['v', 'w'] });
      const p = planLayer(l, ds); expect(p.renderer?.type, m.id).toBeTruthy(); const s = cims([p.renderer, p.under, p.mask]); if (!['dot', 'heat'].includes(m.id)) expect(s.length).toBeGreaterThan(0);
      const text = JSON.stringify([p.renderer, p.under, p.mask, p.legend]); expect(text).not.toMatch(/NaN|undefined/); expect(JSON.stringify(s)).not.toMatch(/\[(null|[^\]]*,null)[^\]]*\]/); if (['heat', 'cluster'].includes(m.id)) expect(p.effect).toBeNull();
    }
  });
});
describe('renderers', () => {
  it('keeps odd field names safe inside Arcade', () => { const { l, ds } = layer('polygon'); ds.features.forEach((f: any) => (f.properties['a"b'] = 1)); Object.assign(l.style.data, { method: 'color', field: 'v', norm: 'a"b' }); expect(planLayer(l, ds).renderer.valueExpression).toContain('$feature["a\\"b"]'); });
  it('limits categories and says so', () => { const { l, ds } = layer('point'); ds.features.forEach((f: any, i: number) => (f.properties.kind = `k${i}`)); Object.assign(l.style.data, { method: 'category', field: 'kind' }); const p = planLayer(l, ds); expect(p.renderer.uniqueValueInfos).toHaveLength(24); expect(p.notes[0]).toMatch(/30 values/); });
  it('uses overrides for class colours', () => { const { l, ds } = layer('polygon'); Object.assign(l.style.data, { method: 'category', field: 'kind', overrides: { b: '#010203' } }); expect(JSON.stringify(planLayer(l, ds).renderer.uniqueValueInfos.find((u: any) => u.value === 'b'))).toContain('[1,2,3,'); });
  it('suggests sensible methods', () => { const { l, ds } = layer('polygon'); expect(suggest(l, ds, 'kind').method).toBe('category'); expect(suggest(l, ds, 'z').method).toBe('category'); expect(suggest(l, ds, 'v').method).toBe('color'); });
  it('builds effect strings', () => { expect(effectString({})).toBeNull(); expect(effectString({ blur: 3, bloom: 1, brightness: 1 })).toBe('blur(3px) bloom(1, 1px, 0)'); });
  it('hexbins keep every point and total', () => { const { ds } = layer('point'); const h = hexbin(ds, 12, 'w'); expect(h.features.reduce((a, f) => a + f.properties.count, 0)).toBe(30); expect(h.features.reduce((a, f) => a + f.properties.total, 0)).toBe(ds.features.reduce((a: number, f: any) => a + f.properties.w, 0)); });
  it('has tidy helpers', () => { expect([0.03, 7, 1234, 0].map(niceNumber)).toEqual([0.02, 5, 1000, 1].map(x => expect.closeTo(x, 6))); expect(sampleRamp(RAMPS[0], 1)).toHaveLength(1); });
});
describe('files', () => {
  it('round-trips a project', () => { const { l, ds } = layer('polygon'); const p = { ...emptyProject(), layers: [l] }; const r = openStudioFile(saveProject(p, () => ds)); expect(r?.type).toBe('project'); if (r?.type === 'project') { expect(r.project).toEqual(JSON.parse(JSON.stringify(p))); expect(r.data.d.features).toHaveLength(30); } });
  it('ignores ordinary JSON and rejects damaged projects', () => { expect(openStudioFile('{"type":"FeatureCollection"}')).toBeNull(); expect(() => openStudioFile('{"kind":"cartography-studio-project","project":{"layers":[{}]}}')).toThrow(/damaged/); });
  it('drops missing fields when a look moves to another layer', () => { const { l } = layer('polygon'); Object.assign(l.style.data, { method: 'color', field: 'v' }); const k = openStudioFile(saveLook(l, emptyProject())); if (k?.type !== 'look') throw new Error(); const s = fitLook(k.look.style, { ...l, fields: [] }); expect(s.data.method).toBe('single'); expect(fitLook(k.look.style, l).data.method).toBe('color'); });
  it('writes code that cannot break out of its script tag', () => { const { l, ds } = layer('line'); const c = toCode(l, ds, { ...emptyProject(), title: '<b>x' }); expect(c.match(/<\/script>/g)).toHaveLength(2); expect(c).toContain('&lt;b&gt;x'); });
  it.each(TEMPLATES.map(t => [t.id, t] as const))('%s exports a well-formed .lyrx', (_, t) => { for (const m of ['single', 'category', 'color', 'bivariate'] as const) { const { l, ds } = layer(t.geom, t); Object.assign(l.style.data, { method: m, field: m === 'category' ? 'kind' : 'v', field2: 'w' }); const d = toLyrx(l, ds); expect(d.layers[0]).toBe(d.layerDefinitions[0].uRI); const s = JSON.stringify(d); expect(s).not.toMatch(/"(color|tintColor|fromColor|toColor)":\[/); expect(s).toContain('CIMRGBColor'); } });
});
describe('undo history', () => {
  it('steps back and forward, and merges quick edits', () => { const a = emptyProject(); const h = new History(a); const b = { ...a, title: 'b' }, c = { ...a, title: 'c' }, d = { ...a, title: 'd' }; h.push(b, 't', 0); h.push(c, 't', 100); h.push(d, 't', 5000); expect(h.undo().title).toBe('c'); expect(h.undo()).toBe(a); expect(h.undo()).toBe(a); expect(h.redo().title).toBe('c'); h.push(b); expect(h.future).toHaveLength(0); });
});

describe('staying fast on large layers', () => {
  it.each(TEMPLATES.filter(t => t.geom === 'point').map(t => [t.id, t] as const))('%s never mixes vector and picture markers', (_, t) => {
    const { l, ds } = layer('point', t); const kinds = new Set(cims(planLayer(l, ds).renderer).flatMap(s => s.symbolLayers.map((x: any) => x.type)));
    expect(kinds.size).toBe(1);
  });
  it.each(['pen-ink-line', 'tapered-river'])('%s drops wobble and taper past the limit, and says so', id => {
    const t = TEMPLATES.find(x => x.id === id)!; const { l } = layer('line', t); const small = make('line', 50).data, big = { ...small, features: Array.from({ length: 3001 }, (_, i) => small.features[i % 50]) };
    const has = (ds: any) => /Effect(Wave|TaperedPolygon)/.test(JSON.stringify(planLayer(l, ds).renderer));
    expect(has(small)).toBe(true); expect(has(big)).toBe(false); expect(planLayer(l, big).notes.join()).toMatch(/large layer/); expect(l.style.stack.some(s => s.fx?.wave || s.fx?.taper)).toBe(true);
  });
});