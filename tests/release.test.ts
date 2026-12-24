/** Keeps things that must not be published out of the repository. */
import { describe, expect, it } from 'vitest';
import { ESRI_PRO, SETS } from '../src/esri/catalog';
import { buildWebMap, type LiveJson } from '../src/esri/webmap';
import { emptyProject, type MapLayer } from '../src/model/project';
import { applyTemplate, defaultTemplate } from '../src/symbology/templates';

const styleFiles = Object.keys(import.meta.glob(['/**/*.{stylx,lyrx,lyr,mapx,ppkx,lpkx,aprx}', '!/node_modules/**', '!/dist/**']));
const text = import.meta.glob(['/{src,community,docs,public,scripts,tests,.github}/**/*.{ts,tsx,js,mjs,json,html,md,yml,css}', '/*.{md,json,html,ts}', '/.env.example'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('repository contents', () => {
  it('holds no ArcGIS style, layer or project files', () => expect(styleFiles).toEqual([]));
  it('holds no keys or tokens', () => { expect(Object.keys(text).length).toBeGreaterThan(40); const bad = Object.entries(text).filter(([, t]) => /AAPK[\w-]{20}|AAPT[\w-]{20}|[?&]token=[\w-]{20}|client_secret\s*[=:]\s*["']?\w{12}/.test(t)).map(([f]) => f); expect(bad).toEqual([]); });
  it('leaves the client ID empty in the example settings', () => expect(text['/.env.example'] ?? '').not.toMatch(/CLIENT_ID=\S/));
  it('sends people to ArcGIS Pro for sets a web map cannot draw', () => { expect(ESRI_PRO.find(s => s.title === 'Mining')?.proOnly).toBeTruthy(); expect(SETS.filter(s => s.proOnly).length).toBeLessThan(8); });
});
describe('linked services in saved web maps', () => {
  const style = applyTemplate(defaultTemplate('point')); const layer = { id: 'a', name: 'A', geom: 'point', fields: [], count: 1, visible: true, dataId: 'd', source: 'https://x.arcgis.com/a/FeatureServer/0', style } as unknown as MapLayer; const plan = { geom: 'point', blend: 'normal', effect: null } as any;
  const build = (renderer: any, l = layer) => buildWebMap({ ...emptyProject(), layers: [l] }, () => ({ plan, renderer }) as LiveJson, () => ({ type: 'FeatureCollection', features: [] }) as any);
  it('clears zoom limits set by the service', () => expect(build({ type: 'simple' }).json.operationalLayers[0].layerDefinition).toMatchObject({ minScale: 0, maxScale: 0 }));
  it('keeps zoom limits chosen in the studio', () => expect(build({ type: 'simple' }, { ...layer, style: { ...style, minScale: 50000 } }).json.operationalLayers[0].layerDefinition).toMatchObject({ minScale: 50000, maxScale: 0 }));
  it('says when pictures, not data, make a map too large', () => expect(build({ url: `data:image/png;base64,${'A'.repeat(9e6)}` }).big).toMatch(/pictures/));
});
