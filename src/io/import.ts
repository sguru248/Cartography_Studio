/** Reads every supported file type in the browser and returns clean, single-geometry layers in WGS84. */
import type { Dataset, EffectSettings, Feature, FieldInfo, Geom } from '../model/project';
import { getJson, PortalError } from '../esri/portal';
import { readWebRenderer, type ReadRenderer } from './renderer-import';

export interface Imported { name: string; geom: Geom; fields: FieldInfo[]; data: Dataset; warnings: string[]; source?: string; attribution?: string;
  /** Drawing rules that came with a service or web map. */
  published?: ReadRenderer; secured?: boolean; where?: string; visible?: boolean; opacity?: number; blend?: string; effects?: EffectSettings }
export class ImportError extends Error {}

const GEOM: Record<string, Geom> = { Point: 'point', MultiPoint: 'point', LineString: 'line', MultiLineString: 'line', Polygon: 'polygon', MultiPolygon: 'polygon' };
const base = (n: string) => n.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
const ext = (n: string) => (/\.([^.\\/]+)$/.exec(n)?.[1] ?? '').toLowerCase();
export const BIG = 60000, BIG_SHAPES = 15000;

/** Splits mixed geometry, tidies field names and types, and checks coordinates. */
export function normalise(name: string, fc: any, warnings: string[] = []): Imported[] {
  const raw: any[] = fc?.type === 'FeatureCollection' ? fc.features : fc?.type === 'Feature' ? [fc] : fc?.type && (GEOM[fc.type] || fc.type === 'GeometryCollection') ? [{ type: 'Feature', properties: {}, geometry: fc }] : [];
  if (!Array.isArray(raw)) throw new ImportError(`${name} is not valid GeoJSON.`);
  const buckets: Record<Geom, { p: any; g: any }[]> = { point: [], line: [], polygon: [] };
  let empty = 0, bad = 0;
  const add = (p: any, g: any) => {
    if (!g) { empty++; return; }
    if (g.type === 'GeometryCollection') { (g.geometries ?? []).forEach((q: any) => add(p, q)); return; }
    const k = GEOM[g.type]; if (!k || !g.coordinates?.length) { empty++; return; }
    const range = check(g.coordinates); if (range === 'bad') { bad++; return; }
    buckets[k].push({ p: p ?? {}, g });
  };
  raw.forEach(f => add(f?.properties, f?.geometry));
  const total = buckets.point.length + buckets.line.length + buckets.polygon.length;
  if (!total && bad) throw new ImportError(`The coordinates in ${name} are not longitude and latitude. Include the .prj file, or export the data as WGS84 (EPSG:4326).`);
  if (!total) throw new ImportError(`No map features were found in ${name}.`);
  if (empty) warnings.push(`${empty} feature${empty > 1 ? 's' : ''} without a shape skipped.`);
  if (bad) warnings.push(`${bad} feature${bad > 1 ? 's' : ''} with impossible coordinates skipped.`);
  if (total > BIG || total - buckets.point.length > BIG_SHAPES) warnings.push(`${total.toLocaleString('en')} features is a lot for a browser. Each change can take several seconds to draw.`);
  const kinds = (Object.keys(buckets) as Geom[]).filter(k => buckets[k].length);
  return kinds.map(geom => {
    const rows = buckets[geom]; const { fields, map } = readFields(rows.map(r => r.p));
    const features: Feature[] = rows.map((r, i) => ({ type: 'Feature', id: i + 1, geometry: strip(r.g), properties: map(r.p) }));
    return { name: kinds.length > 1 ? `${name} (${{ point: 'points', line: 'lines', polygon: 'areas' }[geom]})` : name, geom, fields, warnings: [...warnings], data: { type: 'FeatureCollection', features } };
  });
}
function check(c: any): 'ok' | 'bad' {
  if (typeof c[0] === 'number') return Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 360 && Math.abs(c[1]) <= 90.0001 ? 'ok' : 'bad';
  for (const q of c) if (check(q) === 'bad') return 'bad';
  return 'ok';
}
/** Drops Z/M values. */
const strip = (g: any) => { const f = (c: any): any => (typeof c[0] === 'number' ? [c[0], c[1]] : c.map(f)); return { type: g.type, coordinates: f(g.coordinates) }; };

function readFields(rows: any[]) {
  const keys: string[] = []; const seen = new Set<string>();
  for (const p of rows) for (const k in p) if (!seen.has(k)) { seen.add(k); keys.push(k); }
  const used = new Set<string>(['objectid__']); const safe = new Map<string, string>();
  for (const k of keys) {
    let s = k.trim().normalize('NFKD').replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '') || 'field'; if (/^\d/.test(s)) s = `f_${s}`;
    let t = s, i = 2; while (used.has(t.toLowerCase())) t = `${s}_${i++}`; used.add(t.toLowerCase()); safe.set(k, t);
  }
  const types = new Map<string, FieldInfo['type']>();
  for (const k of keys) {
    let num = 0, other = 0, date = 0;
    for (const p of rows) { const v = p[k]; if (v === null || v === undefined || v === '') continue; if (v instanceof Date) date++; else if (typeof v === 'number') num++; else other++; }
    types.set(k, date && !num && !other ? 'date' : num && !other && !date ? 'number' : 'string');
  }
  const map = (p: any) => {
    const o: Record<string, any> = {};
    for (const k of keys) {
      const v = p[k], t = types.get(k); const n = safe.get(k)!;
      if (v === null || v === undefined || v === '') o[n] = null;
      else if (t === 'number') o[n] = Number.isFinite(v) ? v : null;
      else if (v instanceof Date) o[n] = Number.isNaN(+v) ? null : v.toISOString().slice(0, 10);
      else o[n] = typeof v === 'object' ? JSON.stringify(v) : String(v);
    }
    return o;
  };
  return { fields: keys.map((k): FieldInfo => ({ name: safe.get(k)!, alias: k, type: types.get(k)! })), map };
}

/** Turns numeric-looking text columns into numbers, but keeps codes with leading zeros as text. */
export function typeColumns(rows: Record<string, any>[]): Record<string, any>[] {
  const keys = Object.keys(rows[0] ?? {});
  const numeric = keys.filter(k => { let n = 0; for (const r of rows) { const v = r[k]; if (v === '' || v == null) continue; if (typeof v !== 'number' && (!/^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(v) || /^\s*[-+]?0\d/.test(v))) return false; n++; } return n > 0; });
  return rows.map(r => { const o = { ...r }; for (const k of numeric) o[k] = r[k] === '' || r[k] == null ? null : Number(r[k]); return o; });
}

const LAT = /^(lat|latitude|y|ycoord|y_coord|point_y|lat_dd|breitengrad)$/i, LON = /^(lon|lng|long|longitude|x|xcoord|x_coord|point_x|lon_dd|long_dd)$/i;
export async function csv(name: string, text: string): Promise<Imported[]> {
  const Papa = (await import('papaparse')).default;
  const r = Papa.parse<Record<string, any>>(text.replace(/^\uFEFF/, ''), { header: true, skipEmptyLines: 'greedy' });
  const cols = r.meta.fields ?? []; const la = cols.find(c => LAT.test(c.trim())), lo = cols.find(c => LON.test(c.trim()));
  if (!la || !lo) throw new ImportError(`${name} needs latitude and longitude columns. Found: ${cols.slice(0, 8).join(', ') || 'none'}.`);
  const rows = typeColumns(r.data);
  const num = (v: any) => (v === null || v === undefined || v === '' ? NaN : Number(v));
  return normalise(base(name), { type: 'FeatureCollection', features: rows.map(p => { const x = num(p[lo]), y = num(p[la]); return { type: 'Feature', properties: p, geometry: Number.isFinite(x) && Number.isFinite(y) ? { type: 'Point', coordinates: [x, y] } : null }; }) });
}

async function xml(name: string, text: string, kind: 'kml' | 'gpx') {
  const tj = await import('@tmcw/togeojson'); const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (doc.querySelector('parsererror')) throw new ImportError(`${name} is not a readable ${kind.toUpperCase()} file.`);
  const fc = kind === 'kml' ? tj.kml(doc) : tj.gpx(doc);
  const drop = /^(styleUrl|styleHash|styleMapHash|stroke|fill|icon|icon-|label-|visibility|_gpxType|coordinateProperties|links)/;
  fc.features.forEach((f: any) => { const p = f.properties ?? {}; f.properties = typeColumns([Object.fromEntries(Object.entries(p).filter(([k]) => !drop.test(k)).map(([k, v]: any) => [k, v && typeof v === 'object' && 'value' in v ? v.value : v]))])[0]; });
  return normalise(base(name), fc);
}

async function shapes(parts: Map<string, ArrayBuffer>): Promise<Imported[]> {
  const shp = await import('shpjs'); const out: Imported[] = [];
  const dec = (b?: ArrayBuffer) => (b ? new TextDecoder().decode(b) : undefined);
  for (const [k, buf] of parts) {
    if (ext(k) !== 'shp') continue; const stem = k.slice(0, -4);
    const get = (e: string) => { for (const [n, b] of parts) if (n.toLowerCase() === `${stem}.${e}`.toLowerCase()) return b; return undefined; };
    const w: string[] = []; const prj = dec(get('prj'));
    if (!prj) w.push('No .prj file, so the coordinates are assumed to be longitude and latitude.');
    if (!get('dbf')) w.push('No .dbf file, so there are no attributes to style by.');
    let fc: any;
    try {
      const geo = await shp.parseShp(buf as any, prj as any); const dbf = get('dbf');
      const attrs: any[] = dbf ? await (shp as any).parseDbf(dbf, dec(get('cpg')) as any) : geo.map(() => ({}));
      fc = { type: 'FeatureCollection', features: geo.map((g: any, i: number) => ({ type: 'Feature', geometry: g, properties: attrs[i] ?? {} })) };
    } catch (e: any) { throw new ImportError(`${base(k)}.shp could not be read (${e?.message ?? 'unknown problem'}).`); }
    out.push(...normalise(base(k), fc, w));
  }
  return out;
}

async function json(name: string, text: string): Promise<Imported[]> {
  let j: any; try { j = JSON.parse(text); } catch { throw new ImportError(`${name} is not valid JSON.`); }
  if (j.type === 'Topology') {
    const topo = await import('topojson-client');
    return Object.entries(j.objects ?? {}).flatMap(([k, o]) => normalise(k, topo.feature(j, o as any)));
  }
  if (Array.isArray(j.features) && j.type !== 'FeatureCollection') return normalise(base(name), esriToGeojson(j));
  const crs = String(j.crs?.properties?.name ?? ''); const code = /(\d{4,6})$/.exec(crs)?.[1];
  if (code && code !== '4326' && !/CRS84/i.test(crs) && (code === '3857' || code === '102100')) return normalise(base(name), fromMercator(j));
  return normalise(base(name), j);
}
const merc = (c: any): any => typeof c[0] === 'number' ? [(c[0] / 6378137) * (180 / Math.PI), (2 * Math.atan(Math.exp(c[1] / 6378137)) - Math.PI / 2) * (180 / Math.PI)] : c.map(merc);
const fromMercator = (j: any) => ({ ...j, features: j.features.map((f: any) => ({ ...f, geometry: f.geometry && { ...f.geometry, coordinates: merc(f.geometry.coordinates) } })) });
export function esriToGeojson(j: any) {
  const wm = [3857, 102100].includes(j.spatialReference?.latestWkid ?? j.spatialReference?.wkid);
  const fc = { type: 'FeatureCollection', features: j.features.map((f: any) => { const g = f.geometry ?? {}; return { type: 'Feature', properties: f.attributes, geometry: g.rings ? { type: 'Polygon', coordinates: g.rings } : g.paths ? { type: 'MultiLineString', coordinates: g.paths } : g.points ? { type: 'MultiPoint', coordinates: g.points } : typeof g.x === 'number' ? { type: 'Point', coordinates: [g.x, g.y] } : null }; }) };
  return wm ? fromMercator(fc) : fc;
}

export const ACCEPT = '.zip,.shp,.dbf,.prj,.cpg,.shx,.geojson,.json,.topojson,.kml,.kmz,.gpx,.csv,.tsv,.txt,.stylx,.lyrx,.mapx';
const SIDE = new Set(['dbf', 'prj', 'cpg', 'shx', 'sbn', 'sbx', 'qix', 'xml']);

/** Reads any mix of dropped files. Problems with one file never stop the others. */
export async function importFiles(files: File[]): Promise<{ layers: Imported[]; errors: string[] }> {
  const layers: Imported[] = [], errors: string[] = []; const loose = new Map<string, ArrayBuffer>();
  const one = async (name: string, buf: ArrayBuffer): Promise<Imported[]> => {
    const e = ext(name); const text = () => new TextDecoder().decode(buf);
    if (e === 'zip' || e === 'kmz') {
      const JSZip = (await import('jszip')).default; let z;
      try { z = await JSZip.loadAsync(buf); } catch { throw new ImportError(`${name} is not a readable zip file.`); }
      const inside = Object.values(z.files).filter(f => !f.dir && !/(^|\/)(__MACOSX|\.)/.test(f.name));
      if (inside.some(f => /\.gdb\//i.test(f.name))) throw new ImportError(`${name} holds a file geodatabase, which browsers cannot read. In ArcGIS Pro, export the layer to a shapefile or GeoJSON first.`);
      const parts = new Map<string, ArrayBuffer>(); const res: Imported[] = [];
      for (const f of inside) { const x = ext(f.name); if (x === 'shp' || SIDE.has(x)) parts.set(f.name, await f.async('arraybuffer')); else if (/^(geojson|json|topojson|kml|gpx|csv|tsv)$/.test(x)) res.push(...await one(f.name, await f.async('arraybuffer'))); }
      res.push(...await shapes(parts));
      if (!res.length) throw new ImportError(`${name} has no shapefile, GeoJSON, KML, GPX or CSV inside.`);
      return res;
    }
    if (e === 'geojson' || e === 'json' || e === 'topojson') return json(name, text());
    if (e === 'kml' || e === 'gpx') return xml(name, text(), e);
    if (e === 'csv' || e === 'tsv' || e === 'txt') return csv(name, text());
    if (e === 'gdb' || e === 'gpkg' || e === 'mdb') throw new ImportError(`${name}: geodatabases and GeoPackages cannot be read in the browser. Export the layer to a shapefile or GeoJSON first.`);
    throw new ImportError(`${name}: this file type is not supported.`);
  };
  for (const f of files) {
    const x = ext(f.name);
    try { if (x === 'shp' || SIDE.has(x)) loose.set(f.name, await f.arrayBuffer()); else layers.push(...await one(f.name, await f.arrayBuffer())); }
    catch (e: any) { errors.push(e instanceof ImportError ? e.message : `${f.name} could not be read (${e?.message ?? e}).`); }
  }
  if (loose.size) {
    if (![...loose.keys()].some(k => ext(k) === 'shp')) errors.push('The .shp file is missing. Select the .shp, .dbf and .prj files together, or zip them.');
    else try { layers.push(...await shapes(loose)); } catch (e: any) { errors.push(e.message); }
  }
  return { layers, errors };
}

export interface ServiceOptions { where?: string; renderer?: any; name?: string; signal?: AbortSignal; published?: boolean }
/** Loads an ArcGIS feature or map service layer as GeoJSON, in pages. Uses the person's sign-in only when the service asks for one. */
export async function importService(input: string, limit = 20000, o: ServiceOptions = {}): Promise<Imported[]> {
  let u: URL; try { u = new URL(input.trim()); } catch { throw new ImportError('That is not a web address.'); }
  if (!/^https?:$/.test(u.protocol)) throw new ImportError('Use an http or https address.');
  const clean = u.origin + u.pathname.replace(/\/+$/, '');
  if (!/\/(Feature|Map)Server(\/\d+)?$/i.test(clean)) {
    const table = /\.csv$/i.test(u.pathname); if (table || /\.(geo|topo)?json$/i.test(u.pathname)) { let r: Response; try { r = await fetch(u, { signal: o.signal }); } catch (e) { if (o.signal?.aborted) throw e; throw new ImportError(`${u.hostname} did not answer. It may be offline, or closed to other websites.`); } if (!r.ok) throw new ImportError(`The server answered ${r.status}.`); const l = await (table ? csv : json)(o.name ?? decodeURIComponent(u.pathname.split('/').pop()!), await r.text()); l.forEach(x => (x.source = u.href)); return l; }
    throw new ImportError('Paste a FeatureServer or MapServer layer address, or a link to a GeoJSON or CSV file.');
  }
  let secured = false;
  const get = async (url: string, params: Record<string, string> = {}) => { try { const r = await getJson(url, params, { signal: o.signal }); secured ||= r.secured; return r.data; } catch (e: any) { throw e instanceof PortalError ? new ImportError(e.message) : e; } };
  if (!/\/\d+$/.test(clean)) {
    const s = await get(clean); const ids = (s.layers ?? []).filter((l: any) => !l.subLayerIds?.length && l.type !== 'Group Layer').slice(0, 4);
    if (!ids.length) throw new ImportError('This service has no feature layers.');
    const all = await Promise.allSettled<Imported[]>(ids.map((l: any) => importService(`${clean}/${l.id}`, limit, { signal: o.signal, published: o.published }))); const ok = all.flatMap(r => (r.status === 'fulfilled' ? r.value : []));
    const lost = all.filter(r => r.status === 'rejected') as PromiseRejectedResult[]; if (!ok.length) throw lost[0].reason; if (lost.length) ok[0].warnings.push(`${lost.length} other layer${lost.length > 1 ? 's' : ''} in this service had nothing to show.`); return ok;
  }
  const meta = await get(clean); if (!meta.geometryType) throw new ImportError(`${meta.name ?? 'This layer'} is a table or image without map shapes.`); if (!/query/i.test(meta.capabilities ?? 'Query')) throw new ImportError(`${meta.name ?? 'This layer'} does not allow its features to be read.`);
  const page = Math.min(2000, meta.maxRecordCount || 1000); const features: any[] = []; let more = true;
  while (more && features.length < limit) {
    const j = await get(`${clean}/query`, { where: o.where || '1=1', outFields: '*', outSR: '4326', f: 'geojson', resultOffset: String(features.length), resultRecordCount: String(page), geometryPrecision: '5', ...(meta.objectIdField ? { orderByFields: meta.objectIdField } : {}) });
    features.push(...(j.features ?? [])); more = !!(j.exceededTransferLimit ?? j.properties?.exceededTransferLimit) && j.features?.length > 0;
  }
  const w = more ? [`Only the first ${features.length.toLocaleString('en')} features were loaded.`] : [];
  const out = normalise(o.name || String(meta.name ?? '').replace(/_/g, ' ') || 'Service layer', { type: 'FeatureCollection', features }, w); const rules = o.renderer ?? meta.drawingInfo?.renderer; const published = rules ? await readWebRenderer(rules) : undefined;
  out.forEach(l => { l.source = clean; l.secured = secured; l.where = o.where; l.attribution = String(meta.copyrightText ?? '').slice(0, 200); if (published && (o.published || published.classes || published.ramp || published.heat) && (!published.geom || published.geom === l.geom)) l.published = published; });
  return out;
}
