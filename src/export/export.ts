/** Project files, reusable looks, developer code and ArcGIS Pro layer files. */
import { emptyProject, uid, type Dataset, type LayerStyle, type MapLayer, type Project } from '../model/project';
import { backdropById } from '../map/backdrops';
import { planLayer } from '../symbology/renderers';
import { compileSymbol } from '../symbology/cim';
import { safeStyle } from '../io/cim-import';
import type { RawStyle } from '../io/stylx';

export const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map';
export function download(name: string, content: string | Blob, type = 'application/json') {
  const a = document.createElement('a'); const u = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type }) : content);
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}

/* ---------- project and look files ---------- */
export const saveProject = (p: Project, data: (id: string) => Dataset | undefined) =>
  JSON.stringify({ kind: 'cartography-studio-project', project: p, data: Object.fromEntries([...new Set(p.layers.map(l => l.dataId))].map(id => [id, data(id)])) });
export const saveLook = (l: MapLayer, p: Project) => JSON.stringify({ kind: 'cartography-studio-look', version: 1, geom: l.geom, name: l.name, style: l.style, backdrop: p.backdrop }, null, 2);

const GEOMS = ['point', 'line', 'polygon'];
export function openStudioFile(text: string): { type: 'project'; project: Project; data: Record<string, Dataset> } | { type: 'look'; look: { geom: MapLayer['geom']; style: LayerStyle; backdrop?: Project['backdrop'] } } | null {
  let j: any; try { j = JSON.parse(text); } catch { return null; }
  if (j?.kind === 'cartography-studio-project') {
    const ok = Array.isArray(j.project?.layers) && j.project.layers.every((l: any) => GEOMS.includes(l.geom) && Array.isArray(l.style?.stack) && l.style.data && j.data?.[l.dataId]?.features);
    if (!ok) throw new Error('This project file is damaged or incomplete.');
    return { type: 'project', project: { ...emptyProject(), ...j.project, layers: j.project.layers.map((l: MapLayer) => ({ ...l, style: safeStyle(l.style) })) }, data: j.data };
  }
  if (j?.kind === 'cartography-studio-look') {
    if (!GEOMS.includes(j.geom) || !Array.isArray(j.style?.stack) || !j.style.data) throw new Error('This look file is damaged or incomplete.');
    return { type: 'look', look: { ...j, style: safeStyle(j.style) } };
  }
  return null;
}
/** Applies a saved look, dropping any field choices the target layer does not have. */
export function fitLook(style: LayerStyle, layer: MapLayer): LayerStyle {
  const has = (f?: string) => !!f && layer.fields.some(x => x.name === f); const s = structuredClone(style);
  s.stack.forEach(l => (l.id = uid('s'))); const d = s.data; const fieldless = ['single', 'heat', 'cluster', 'hex'].includes(d.method);
  if ((d.field && !has(d.field)) || (d.field2 && !has(d.field2)) || (d.norm && !has(d.norm)) || d.fields?.some(f => !has(f))) { d.field = d.field2 = d.norm = d.fields = d.breaks = undefined; if (!fieldless) d.method = 'single'; }
  if (s.classes && !has(s.classes.field)) { s.classes = undefined; if (d.method === 'source') d.method = 'single'; }
  for (const c of [...(s.classes?.items ?? []), ...(s.classes?.other ? [s.classes.other] : [])]) c.stack.forEach(l => (l.id = uid('s')));
  if (s.labels.field && !has(s.labels.field)) { s.labels.on = false; s.labels.field = undefined; } return s;
}

/* ---------- ArcGIS JS code ---------- */
export function toCode(l: MapLayer, ds: Dataset, p: Project): string {
  const plan = planLayer(l, ds); const js = (x: any) => JSON.stringify(x, null, 2).replace(/<\//g, '<\\/'); const file = `${slug(l.name)}.geojson`; const def = backdropById(p.backdrop.id);
  const html = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
  const layer = (name: string, extra: string) => `const ${name} = new GeoJSONLayer({ url, ${extra} });`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${html(p.title)}</title>
<script type="module" src="https://js.arcgis.com/5.2/"></script>
<link rel="stylesheet" href="https://js.arcgis.com/5.2/esri/themes/light/main.css">
<style>html, body, #map { height: 100%; margin: 0 }</style>
</head>
<body>
<div id="map"></div>
<script type="module">
while (!window.$arcgis) await new Promise(r => setTimeout(r, 50));
const [Map, MapView, GeoJSONLayer, GroupLayer, TileLayer] = await $arcgis.import([
  "@arcgis/core/Map.js", "@arcgis/core/views/MapView.js", "@arcgis/core/layers/GeoJSONLayer.js",
  "@arcgis/core/layers/GroupLayer.js", "@arcgis/core/layers/TileLayer.js"]);

// ${plan.data ? 'Hexbins were calculated in the studio. Save the hexbin data next to this page.' : 'Point this at your own data (WGS84 GeoJSON).'}
const url = window.STUDIO_DATA_URL ?? ${JSON.stringify('./' + file)};

const renderer = ${js(plan.renderer)};
${plan.under ? `\n// Drawn first, so casings and rings never cover neighbouring features.\nconst underRenderer = ${js(plan.under)};\n` : ''}${plan.mask ? `\n// A blurred outline that masks the fill into an inner glow.\nconst maskRenderer = ${js(plan.mask)};\n` : ''}
${layer('main', `renderer, outFields: ["*"]${plan.featureReduction ? `, featureReduction: ${js(plan.featureReduction)}` : ''}`)}
${plan.under ? layer('under', 'renderer: underRenderer') + '\n' : ''}${plan.mask ? layer('mask', `renderer: maskRenderer, blendMode: "destination-in", effect: ${JSON.stringify(plan.maskEffect)}`) + '\nconst body = new GroupLayer({ layers: [main, mask] });' : 'const body = main;'}
const styled = new GroupLayer({
  title: ${js(l.name)}, layers: [${plan.under ? 'under, ' : ''}body],
  effect: ${JSON.stringify(plan.effect)}, blendMode: ${JSON.stringify(plan.blend)}, opacity: ${l.style.opacity},
  minScale: ${l.style.minScale ?? 0}, maxScale: ${l.style.maxScale ?? 0}
});
${plan.labelingInfo ? `const labels = new GeoJSONLayer({ url, labelingInfo: ${js(plan.labelingInfo)},
  renderer: { type: "simple", symbol: ${js(l.geom === 'point' ? { type: 'simple-marker', size: 6, color: [0, 0, 0, 0], outline: null } : l.geom === 'line' ? { type: 'simple-line', width: 1, color: [0, 0, 0, 0] } : { type: 'simple-fill', color: [0, 0, 0, 0], outline: null })} } });\n` : ''}
${def.style ? `// The studio used the "${def.style}" basemap, which needs an ArcGIS API key. Add it with esriConfig.apiKey and basemap: "${def.style}".\n` : ''}const backdrop = [${(def.tiles ?? []).map(t => `new TileLayer({ url: ${JSON.stringify(t.url)}, effect: ${JSON.stringify(t.effect ?? null)}, blendMode: ${JSON.stringify(t.blend ?? 'normal')}, opacity: ${t.opacity ?? 1} })`).join(',\n  ')}];
const view = new MapView({
  container: "map", background: { color: ${JSON.stringify(p.backdrop.color)} },
  map: new Map({ layers: [...backdrop, styled${plan.labelingInfo ? ', labels' : ''}] })
});
await view.when();
await main.load();
view.goTo(main.fullExtent, { animate: false });
window.view = view;
</script>
</body>
</html>
`;
}

/* ---------- ArcGIS Pro .lyrx (beta) ---------- */
const rgb = (c: number[]) => ({ type: 'CIMRGBColor', values: [c[0], c[1], c[2], Math.round(((c[3] ?? 255) / 255) * 100)] });
/** Web CIM uses plain [r,g,b,a] arrays. Pro needs typed colours with 0-100 alpha. */
export function toProCim(x: any): any {
  if (Array.isArray(x)) return x.map(toProCim);
  if (!x || typeof x !== 'object') return x;
  const o: any = {};
  for (const [k, v] of Object.entries(x)) { if (/color$/i.test(k) && Array.isArray(v) && typeof v[0] === 'number') o[k] = rgb(v as number[]); else if (k === 'colors' && Array.isArray(v)) o[k] = v.map((c: any) => (Array.isArray(c) ? rgb(c) : toProCim(c))); else o[k] = toProCim(v); }
  return o;
}
const symRef = (s: any) => ({ type: 'CIMSymbolReference', symbol: toProCim(s.data.symbol) });
const PRO_BLEND: Record<string, string> = { normal: 'Alpha', multiply: 'Multiply', overlay: 'Overlay', screen: 'Screen', 'soft-light': 'SoftLight', 'hard-light': 'HardLight', darken: 'Darken', lighten: 'Lighten', 'color-burn': 'ColorBurn', 'color-dodge': 'ColorDodge', luminosity: 'Luminosity', color: 'Color', hue: 'Hue', saturation: 'Saturation' };

/** One entry for an ArcGIS Pro style file. */
export const toStyleItem = (geom: MapLayer['geom'], name: string, s: Pick<LayerStyle, 'stack' | 'main' | 'accent'> & { scale?: number }, category = 'Cartography Studio', tags = ''): RawStyle => ({ name, category, tags, geom, symbol: toProCim(compileSymbol(s.stack, geom, { main: s.main, accent: s.accent, scale: s.scale ?? 1, alpha: 1 }).data.symbol) });

export function proNotes(l: MapLayer): string[] {
  const s = l.style, n: string[] = [];
  if (Object.values(s.effects).some(Boolean)) n.push('Bloom, blur, shadow and colour effects are web-only and are left out.');
  if (s.mask) n.push('Inner glow is replaced by a solid inner band.');
  if (!(s.blend in PRO_BLEND)) n.push(`The "${s.blend}" blend has no match and becomes normal.`);
  if (['cluster', 'hex', 'heat', 'dot'].includes(s.data.method)) n.push('This data method is exported as one style. Set it again in Pro.');
  if (s.labels.on) n.push('Labels are left out. Turn them on in Pro.');
  n.push('Pro will ask for the data the first time. Click the red exclamation mark and choose your file.');
  return n;
}

export function toLyrx(l: MapLayer, ds: Dataset): any {
  const style: LayerStyle = structuredClone(l.style); if (['cluster', 'hex', 'heat', 'dot'].includes(style.data.method)) style.data.method = 'single';
  if (style.mask) { style.stack = style.stack.map(x => (x.kind === 'fill' ? { ...x, fx: { ...x.fx, donut: style.mask!.width / 2 } } : x)); style.mask = undefined; }
  style.stack.forEach(x => (x.under = false)); const other = (s: any, label: string) => (s ? { useDefaultSymbol: true, defaultLabel: label, defaultSymbol: symRef(s) } : { useDefaultSymbol: false });
  const r = planLayer({ ...l, style }, ds).renderer; const alias = (f?: string) => l.fields.find(x => x.name === f)?.alias ?? f; let renderer: any;
  const expr = (e: string) => ({ type: 'CIMExpressionInfo', title: 'Custom', expression: l.fields.reduce((t, f) => t.replaceAll(`$feature[${JSON.stringify(f.name)}]`, `$feature[${JSON.stringify(f.alias)}]`), e), returnType: 'Default' });
  if (r.type === 'simple') renderer = { type: 'CIMSimpleRenderer', patch: 'Default', symbol: symRef(r.symbol) };
  else if (r.type === 'class-breaks') renderer = { type: 'CIMClassBreaksRenderer', classBreakType: l.style.data.method === 'size' ? 'GraduatedSymbol' : 'GraduatedColor', classificationMethod: 'Manual', field: r.field ? alias(r.field) : '', ...(r.valueExpression ? { valueExpressionInfo: expr(r.valueExpression) } : {}), minimumBreak: r.classBreakInfos[0].minValue, showInAscendingOrder: true, ...other(r.defaultSymbol, 'No data'),
    breaks: r.classBreakInfos.map((b: any) => ({ type: 'CIMClassBreak', label: b.label, patch: 'Default', symbol: symRef(b.symbol), upperBound: b.maxValue })) };
  else renderer = { type: 'CIMUniqueValueRenderer', ...(r.valueExpression ? { valueExpressionInfo: expr(r.valueExpression) } : { fields: [alias(r.field)] }), ...other(r.defaultSymbol, r.defaultLabel ?? 'Other'),
    groups: [{ type: 'CIMUniqueValueGroup', heading: alias(r.field) ?? 'Value', classes: r.uniqueValueInfos.map((u: any) => ({ type: 'CIMUniqueValueClass', label: u.label, patch: 'Default', visible: true, symbol: symRef(u.symbol), values: [{ type: 'CIMUniqueValue', fieldValues: [u.value === null ? '<Null>' : String(u.value)] }] })) }] };
  const uri = `CIMPATH=map/${slug(l.name)}.json`;
  return { type: 'CIMLayerDocument', version: '3.0.0', build: 36056, layers: [uri], layerDefinitions: [{
    type: 'CIMFeatureLayer', name: l.name, uRI: uri, sourceModifiedTime: { type: 'TimeInstant' }, useSourceMetadata: true, description: `Styled in Cartography Studio${l.style.template ? ` (${l.style.template})` : ''}`,
    layerElevation: { type: 'CIMLayerElevationSurface', elevationSurfaceLayerURI: '' }, expanded: true, layerType: 'Operational', showLegends: true, visibility: true, displayCacheType: 'Permanent', maxDisplayCacheAge: 5, showPopups: true, serviceLayerID: -1, refreshRate: -1, refreshRateUnit: 'esriTimeUnitsSeconds',
    blendingMode: PRO_BLEND[l.style.blend] ?? 'Alpha', transparency: Math.round((1 - l.style.opacity) * 100), autoGenerateFeatureTemplates: true, minScale: l.style.minScale ?? 0, maxScale: l.style.maxScale ?? 0,
    featureTable: { type: 'CIMFeatureTable', displayField: alias(l.fields[0]?.name) ?? '', editable: true, dataConnection: { type: 'CIMStandardDataConnection', workspaceConnectionString: 'DATABASE=.', workspaceFactory: 'Shapefile', dataset: `${l.name}.shp`, datasetType: 'esriDTFeatureClass' }, studyAreaSpatialRel: 'esriSpatialRelUndefined', searchOrder: 'esriSearchOrderSpatial' },
    htmlPopupEnabled: true, selectable: true, featureCacheType: 'Session', scaleSymbols: true, snappable: true, renderer }] };
}
