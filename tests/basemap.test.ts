/** The basemap belongs to the map, not to a symbol style. Only the person changes it. */
import { describe, expect, it } from 'vitest';
import { saveLook } from '../src/export/export';
import { backdropState } from '../src/map/backdrops';
import { COMMUNITY } from '../src/symbology/community';
import { TEMPLATES } from '../src/symbology/templates';
import { store } from '../src/ui/store';

const data = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [55, 25] } }] };
const add = (name: string, geom: 'point' | 'line' | 'polygon') => store.addImported([{ name, geom, fields: [], data, warnings: [] } as any]);

describe('basemap stays put', () => {
  it('starts a new map on a basemap that suits it, then leaves it alone', () => { add('A', 'point'); const start = store.project.backdrop.id; add('B', 'polygon'); expect(store.project.backdrop.id).toBe(start); });
  it('is untouched by every studio style', () => {
    store.setBackdrop(backdropState('topo'));
    for (const l of store.project.layers) { store.setUi({ selected: l.id }); for (const t of TEMPLATES.filter(t => t.geom === l.geom)) { store.useTemplate(t); expect(store.layer!.style.template).toBe(t.id); expect(store.project.backdrop.id, t.id).toBe('topo'); } }
  });
  it('is untouched by the extra looks', () => { for (const c of COMMUNITY) { const l = store.project.layers.find(l => l.geom === c.geom); if (!l) continue; store.setUi({ selected: l.id }); store.useLook(c.style, { id: c.id, name: c.name, set: '' }); expect(store.project.backdrop.id).toBe('topo'); } });
  it('is untouched by a look file made on another basemap', async () => {
    const l = store.layer!; const file = saveLook(l, { ...store.project, backdrop: backdropState('night') });
    await store.openFiles([new File([file], 'x.look.json')]); expect(store.ui.toasts.at(-1)?.text).toBe('Look applied.'); expect(store.project.backdrop.id).toBe('topo');
  });
  it('keeps the chosen basemap when every layer is replaced', () => { store.commit(p => ({ ...p, layers: [] })); add('C', 'line'); expect(store.project.backdrop.id).toBe('topo'); });
});
