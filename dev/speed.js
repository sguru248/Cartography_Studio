// Times how long a template takes to draw many random features. Development only.
import { templateById, applyTemplate, TEMPLATES } from '/src/symbology/templates.ts';
import { planLayer } from '/src/symbology/renderers.ts';
export const data = (n, k) => ({ type: 'FeatureCollection', features: Array.from({ length: n }, (_, i) => { const x = -10 + Math.random() * 20, y = 40 + Math.random() * 12; return { type: 'Feature', properties: { v: Math.round(Math.random() * 1000), kind: 'k' + (i % 6) }, geometry: k === 'point' ? { type: 'Point', coordinates: [x, y] } : k === 'line' ? { type: 'LineString', coordinates: [[x, y], [x + 0.1, y + 0.05], [x + 0.2, y]] } : { type: 'Polygon', coordinates: [[[x, y], [x + 0.05, y], [x + 0.06, y + 0.04], [x, y + 0.05], [x, y]]] } }; }) });
export async function time(id, n, cap = 6000) {
  const t = templateById(id), v = store.engine.view; const [Layer] = await $arcgis.import(['@arcgis/core/layers/GeoJSONLayer.js']);
  const ds = data(n, t.geom); const renderer = planLayer({ geom: t.geom, name: 'x', style: applyTemplate(t) }, ds).renderer;
  const l = new Layer({ url: URL.createObjectURL(new Blob([JSON.stringify(ds)])), renderer }); const t0 = performance.now(); v.map.add(l); const lv = await v.whenLayerView(l);
  while (performance.now() - t0 < cap) { await new Promise(r => setTimeout(r, 30)); if (!lv.updating) { await new Promise(r => setTimeout(r, 60)); if (!lv.updating) break; } }
  const r = `${Math.round(performance.now() - t0)}${lv.updating ? ' unfinished' : ''}`; v.map.remove(l); l.destroy(); return r;
}
export const ids = g => TEMPLATES.filter(t => t.geom === g).map(t => t.id);
