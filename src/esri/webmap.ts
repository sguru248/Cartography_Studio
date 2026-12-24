/** Reads ArcGIS web maps into studio layers, and writes the studio's map as a new web map. */
import type { Dataset, EffectSettings, FieldInfo, MapLayer, Project } from '../model/project';
import { esriToGeojson, ImportError, importService, normalise, type Imported } from '../io/import';
import { readWebRenderer } from '../io/renderer-import';
import { backdropById } from '../map/backdrops';
import type { RenderPlan } from '../symbology/renderers';
import { hexToRgb } from '../symbology/palettes';
import { access, PortalError } from './portal';

/* ---------- reading ---------- */
export const MAX_LAYERS = 8;
/** Web maps store effects as objects with sizes in points. */
export function readEffects(e: any): EffectSettings {
  const out: EffectSettings = {}; if (!Array.isArray(e) || !e.every(x => typeof x?.type === 'string')) return out; const px = (v: any) => +((Number(v) || 0) / 0.75).toFixed(2);
  for (const x of e) switch (x.type) {
    case 'bloom': out.bloom = Math.min(4, Number(x.strength) || 0); break; case 'blur': out.blur = px(x.radius); break;
    case 'drop-shadow': { const c = x.color ?? [0, 0, 0, 128]; out.shadow = { x: px(x.xoffset), y: px(x.yoffset), blur: px(x.blurRadius), color: `#${[0, 1, 2, 3].map(i => Math.max(0, Math.min(255, Number(c[i] ?? 255) || 0)).toString(16).padStart(2, '0')).join('')}` }; break; }
    case 'hue-rotate': out.hue = Number(x.angle) || 0; break; case 'brightness': case 'contrast': case 'saturate': case 'grayscale': case 'sepia': case 'invert': (out as any)[x.type] = Number(x.amount) || 0;
  } return out;
}
export async function readWebMap(j: any, signal?: AbortSignal): Promise<{ layers: Imported[]; notes: string[] }> {
  const flat: any[] = []; const notes: string[] = []; const walk = (ls: any[], on: boolean) => { for (const l of ls ?? []) { const v = on && l.visibility !== false; if (l.layerType === 'GroupLayer') walk(l.layers, v); else flat.push({ ...l, visibility: v }); } }; walk(j?.operationalLayers, true);
  if (!Array.isArray(j?.operationalLayers)) throw new ImportError('This item is not a readable web map.'); const table = (l: any) => l.layerType === 'CSV' && /^https?:\/\/[^?]+\.csv/i.test(l.url ?? ''); const usable = flat.filter(l => l.featureCollection || table(l) || (/(Feature|Map)Server(\/\d+)?\/?$/i.test(l.url ?? '') && /^ArcGIS(Feature|MapService)Layer$/.test(l.layerType ?? 'ArcGISFeatureLayer')));
  if (flat.length > usable.length) notes.push(`${flat.length - usable.length} layer${flat.length - usable.length > 1 ? 's' : ''} of other kinds, such as tiles or imagery, cannot be restyled and were left out.`);
  if (!usable.length) throw new ImportError('This web map has no point, line or area layers that can be restyled.'); const take = [...usable].sort((a, b) => Number(b.visibility) - Number(a.visibility)).slice(0, MAX_LAYERS); if (usable.length > take.length) notes.push(`Only ${MAX_LAYERS} of ${usable.length} layers were loaded.`);
  const got = await Promise.allSettled(take.map(async (l): Promise<Imported[]> => {
    let r: Imported[];
    if (l.featureCollection) r = (await Promise.all((l.featureCollection.layers ?? []).map((q: any) => collection(q, l.title)))).flat();
    else if (table(l)) { r = await importService(String(l.url).replace(/^http:/, 'https:'), 20000, { name: l.title, signal }); const d = l.layerDefinition?.drawingInfo?.renderer; if (d) { const q = await readWebRenderer(d); r.forEach(x => { if (!q.geom || q.geom === x.geom) x.published = q; }); } }
    else r = await importService(l.url, 20000, { where: l.layerDefinition?.definitionExpression, renderer: l.layerDefinition?.drawingInfo?.renderer, published: true, name: l.title, signal });
    for (const x of r) { x.visible = l.visibility; x.opacity = typeof l.opacity === 'number' ? l.opacity : 1; x.blend = typeof l.blendMode === 'string' ? l.blendMode : undefined; x.effects = readEffects(l.effect); } return r;
  }));
  const layers: Imported[] = []; let fail = ''; let failed = 0; got.forEach(g => { if (g.status === 'fulfilled') layers.push(...g.value); else { if (g.reason?.name === 'AbortError') throw g.reason; failed++; fail = g.reason?.message ?? ''; } });
  if (!layers.length) throw new ImportError(fail || 'None of the layers in this web map could be loaded.'); if (!layers.some(l => l.visible !== false)) { layers[0].visible = true; notes.push(`Every layer in this web map is switched off. "${layers[0].name}" is shown so you can see something.`); }
  if (failed) notes.push(`${failed} layer${failed > 1 ? 's' : ''} could not be loaded. ${fail}`); return { layers, notes };
}
export async function collection(q: any, title?: string): Promise<Imported[]> {
  const def = q?.layerDefinition ?? {}, fs = q?.featureSet ?? {}; if (!fs.features?.length) return []; const sr = def.spatialReference ?? def.extent?.spatialReference ?? fs.spatialReference ?? fs.features.find((f: any) => f.geometry?.spatialReference)?.geometry.spatialReference; if (sr && ![4326, 3857, 102100].includes(sr.latestWkid ?? sr.wkid)) throw new ImportError(`${title ?? 'A layer'} uses a coordinate system that cannot be read here.`);
  const out = normalise(title || def.name || 'Layer', esriToGeojson({ features: fs.features, spatialReference: sr })); if (def.drawingInfo?.renderer) { const r = await readWebRenderer(def.drawingInfo.renderer); out.forEach(o => { if (!r.geom || r.geom === o.geom) o.published = r; }); } return out;
}

/* ---------- writing ---------- */
const pt = (v: string) => +(parseFloat(v) * 0.75).toFixed(3);
export function writeEffect(s: string | null | undefined): any[] | undefined {
  if (!s) return undefined; const out: any[] = [];
  for (const [, name, body] of s.matchAll(/([a-z-]+)\(([^)]*)\)/g)) { const a = body.split(/[\s,]+/).filter(Boolean); if (name === 'bloom') out.push({ type: 'bloom', strength: +a[0], radius: pt(a[1] ?? '1'), threshold: +(a[2] ?? 0) }); else if (name === 'blur') out.push({ type: 'blur', radius: pt(a[0]) }); else if (name === 'hue-rotate') out.push({ type: 'hue-rotate', angle: parseFloat(a[0]) });
    else if (name === 'drop-shadow') { const h = a[3] ?? '#000000ff'; out.push({ type: 'drop-shadow', xoffset: pt(a[0]), yoffset: pt(a[1]), blurRadius: pt(a[2]), color: [...hexToRgb(h.slice(0, 7)), h.length > 7 ? parseInt(h.slice(7, 9), 16) : 255] }); } else out.push({ type: name, amount: parseFloat(a[0]) }); }
  return out.length ? out : undefined;
}
/** The studio tidies field names on import, so rules that go back to the service use the original ones. */
export function originalFields(x: any, fields: FieldInfo[]): any {
  const names = new Map(fields.filter(f => f.name !== f.alias).map(f => [f.name, f.alias])); if (!names.size) return x; const KEYS = new Set(['field', 'field1', 'field2', 'field3', 'normalizationField']);
  const walk = (v: any): any => Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, KEYS.has(k) && typeof q === 'string' ? names.get(q) ?? q : /expression$/i.test(k) && typeof q === 'string' ? [...names].reduce((t, [a, b]) => t.replaceAll(`$feature[${JSON.stringify(a)}]`, `$feature[${JSON.stringify(b)}]`), q) : walk(q)])) : v; return walk(x);
}
const GT = { point: 'esriGeometryPoint', line: 'esriGeometryPolyline', polygon: 'esriGeometryPolygon' } as const; const esriType = (t: FieldInfo['type']) => (t === 'number' ? 'esriFieldTypeDouble' : 'esriFieldTypeString');
const isService = (u?: string) => !!u && /\/(Feature|Map)Server\/\d+$/i.test(u);

function featureSet(ds: Dataset, geom: MapLayer['geom']) {
  const multi = geom === 'point' && ds.features.some(f => f.geometry.type === 'MultiPoint'); const sr = { wkid: 4326 };
  const g = (f: Dataset['features'][number]) => { const { type, coordinates: c } = f.geometry; return geom === 'point' ? (multi ? { points: type === 'MultiPoint' ? c : [c], spatialReference: sr } : { x: c[0], y: c[1], spatialReference: sr }) : geom === 'line' ? { paths: type === 'LineString' ? [c] : c, spatialReference: sr } : { rings: turn(type === 'Polygon' ? [c] : c), spatialReference: sr }; };
  return { type: multi ? 'esriGeometryMultipoint' : GT[geom], set: { geometryType: multi ? 'esriGeometryMultipoint' : GT[geom], features: ds.features.map((f, i) => ({ attributes: { ...f.properties, OBJECTID__: i + 1 }, geometry: g(f) })) } };
}
/** ArcGIS wants outer rings clockwise and holes the other way round. */
const turn = (polys: number[][][][]) => polys.flatMap(p => p.map((r, i) => { let a = 0; for (let k = 1; k < r.length; k++) a += (r[k][0] - r[k - 1][0]) * (r[k][1] + r[k - 1][1]); return (a > 0) === (i === 0) ? r : [...r].reverse(); }));

export interface LiveJson { plan: RenderPlan; renderer: any; under?: any; mask?: any; reduction?: any; labels?: any[] }
export const MAX_EMBED = 8e6;
export interface WebMapPlan { json: any; notes: string[]; embedded: string[]; linked: string[]; size: number; big: string | null }
/** Says which part makes the map too large: copied file data, or the pictures inside its symbols. */
function tooBig(json: any, size: number): string | null {
  if (size <= MAX_EMBED) return null; let pics = 0; JSON.stringify(json, (k, v) => { if (k === 'url' && typeof v === 'string' && v.startsWith('data:')) pics += v.length; return v; });
  return pics > size / 2 ? 'The pictures inside these symbols come to more than 8 MB, which is too much for a web map. Use fewer classes, or a style without textures.' : 'The copied data is over 8 MB, which is too much for a web map. Publish the file as a layer in ArcGIS first, then open that layer here.';
}
export function buildWebMap(p: Project, live: (id: string) => LiveJson | undefined, data: (id: string) => Dataset | undefined, extent?: any): WebMapPlan {
  const notes = new Set<string>(), embedded: string[] = [], linked: string[] = []; const layers: any[] = [];
  for (const l of [...p.layers].reverse()) {
    const v = live(l.id), ds = data(l.dataId); if (!v || !ds) continue; const link = isService(l.source) && !v.plan.data; (link ? linked : embedded).push(l.name); let set: ReturnType<typeof featureSet> | null = null; const src = v.plan.data ?? ds;
    const node = (suffix: string, renderer: any, extra: any = {}, def: any = {}) => {
      const base = { id: `${l.id}${suffix}`, title: suffix ? `${l.name} (${suffix.slice(1)})` : l.name, layerType: 'ArcGISFeatureLayer', visibility: true, opacity: 1, ...extra };
      // Services can hide themselves at some zooms. The studio shows them at every zoom, so the web map says so.
      if (link) return { ...base, url: l.source, layerDefinition: { minScale: 0, maxScale: 0, ...(l.where ? { definitionExpression: l.where } : {}), ...originalFields({ drawingInfo: { renderer, ...(def.labelingInfo ? { labelingInfo: def.labelingInfo } : {}) }, ...(def.featureReduction ? { featureReduction: def.featureReduction } : {}) }, l.fields) }, ...(def.labelingInfo ? { showLabels: true } : {}) };
      set ??= featureSet(src, v.plan.geom); const fields = v.plan.data ? Object.keys(src.features[0]?.properties ?? {}).map(name => ({ name, alias: name, type: 'number' as const })) : l.fields;
      return { ...base, ...(def.labelingInfo ? { showLabels: true } : {}), featureCollection: { layers: [{ layerDefinition: { name: base.title, geometryType: set.type, objectIdField: 'OBJECTID__', type: 'Feature Layer', spatialReference: { wkid: 4326 }, fields: [{ name: 'OBJECTID__', alias: 'OBJECTID', type: 'esriFieldTypeOID' }, ...fields.map(f => ({ name: f.name, alias: f.alias, type: esriType(f.type) }))], drawingInfo: { renderer, ...(def.labelingInfo ? { labelingInfo: def.labelingInfo } : {}) }, ...(def.featureReduction ? { featureReduction: def.featureReduction } : {}) }, featureSet: set.set }] } };
    };
    const look = { visibility: l.visible, opacity: l.style.opacity, ...(v.plan.blend !== 'normal' ? { blendMode: v.plan.blend } : {}), ...(writeEffect(v.plan.effect) ? { effect: writeEffect(v.plan.effect) } : {}), ...(l.style.minScale ? { minScale: l.style.minScale } : {}), ...(l.style.maxScale ? { maxScale: l.style.maxScale } : {}) }; const main = { labelingInfo: v.labels, featureReduction: v.reduction };
    if (!v.under && !v.mask) { const { minScale, maxScale, ...rest } = look as any; const n: any = node('', v.renderer, rest, main); const holder = link ? n.layerDefinition : n.featureCollection.layers[0].layerDefinition; if (minScale) holder.minScale = minScale; if (maxScale) holder.maxScale = maxScale; layers.push(n); continue; }
    const group = (id: string, title: string, kids: any[], extra: any = {}) => ({ id, title, layerType: 'GroupLayer', visibilityMode: 'independent', visibility: true, opacity: 1, layers: kids, ...extra });
    const body = v.mask ? group(`${l.id}-glow`, `${l.name} (fill)`, [node('', v.renderer, {}, main), node('-mask', v.mask, { blendMode: 'destination-in', effect: writeEffect(v.plan.maskEffect) })]) : node('', v.renderer, {}, main);
    layers.push(group(`${l.id}-group`, l.name, v.under ? [node('-base', v.under), body] : [body], look)); if (v.labels && (v.plan.effect || v.plan.blend !== 'normal')) notes.add('Labels share the layer effects in the web map. Here they stay crisp.');
  }
  const b = backdropById(p.backdrop.id); if (b.style) notes.add('The account basemap is replaced by its plain colour.'); if (p.backdrop.texture !== 'none' && p.backdrop.textureStrength > 0) notes.add('The paper texture behind the map is left out.'); if (p.backdrop.vignette > 0) notes.add('The vignette is left out.');
  const json = { operationalLayers: layers, baseMap: { title: b.name, baseMapLayers: (b.tiles ?? []).map((t, i) => ({ id: `base-${i}`, title: b.name, url: t.url, layerType: 'ArcGISTiledMapServiceLayer', visibility: true, opacity: t.opacity ?? 1, ...(t.blend ? { blendMode: t.blend } : {}), ...(t.effect ? { effect: writeEffect(t.effect) } : {}) })) }, background: { color: [...hexToRgb(p.backdrop.color), 255] }, ...(extent ? { initialState: { viewpoint: { targetGeometry: extent } } } : {}), spatialReference: { wkid: 102100, latestWkid: 3857 }, authoringApp: 'Cartography Studio', authoringAppVersion: '1.0', version: '2.34' };
  const size = JSON.stringify(json).length; return { json, notes: [...notes], embedded, linked, size, big: tooBig(json, size) };
}

/** Creates one new, private web map in the signed-in person's content. Nothing existing is touched. */
export async function saveWebMap(plan: WebMapPlan, o: { title: string; summary: string; tags: string }): Promise<{ id: string; url: string }> {
  const s = access.session; if (!s) throw new PortalError('Sign in first.'); if (plan.big || plan.size > MAX_EMBED) throw new PortalError(plan.big ?? 'This map holds too much for a web map.');
  const r = await s.request(`${s.portal}/sharing/rest/content/users/${encodeURIComponent(s.username)}/addItem`, { type: 'Web Map', title: o.title, snippet: o.summary, tags: o.tags || 'Cartography Studio', text: JSON.stringify(plan.json) }, { post: true });
  if (!r?.success || !r.id) throw new PortalError('ArcGIS did not save the map.'); return { id: r.id, url: `${s.portal}/apps/mapviewer/index.html?webmap=${r.id}` };
}
