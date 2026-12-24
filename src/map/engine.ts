/** Keeps an ArcGIS MapView in step with a Project. Only layers whose style or data changed are touched. */
import type { Dataset, FieldInfo, MapLayer, Project } from '../model/project';
import { planLayer, type RenderPlan } from '../symbology/renderers';
import { onPictures, pictureVersion } from '../symbology/pictures';
import { textureUrl } from '../symbology/textures';
import { backdropById } from './backdrops';

declare global { interface Window { $arcgis: any } }
export type Sdk = Record<'Map' | 'MapView' | 'GeoJSONLayer' | 'GroupLayer' | 'TileLayer' | 'GraphicsLayer' | 'Graphic' | 'Basemap' | 'esriConfig' | 'Extent' | 'TileInfo' | 'VectorTileLayer', any>;
let sdk: Promise<Sdk> | null = null;

export function loadSdk(): Promise<Sdk> {
  return (sdk ??= (async () => {
    for (let i = 0; !window.$arcgis; i++) { if (i > 400) { sdk = null; throw new Error('The ArcGIS map library could not be loaded. Check your internet connection and reload.'); } await new Promise(r => setTimeout(r, 50)); }
    const names = ['Map', 'views/MapView', 'layers/GeoJSONLayer', 'layers/GroupLayer', 'layers/TileLayer', 'layers/GraphicsLayer', 'Graphic', 'Basemap', 'config', 'geometry/Extent', 'layers/support/TileInfo', 'layers/VectorTileLayer'];
    const m = await window.$arcgis.import(names.map(n => `@arcgis/core/${n}.js`));
    return { Map: m[0], MapView: m[1], GeoJSONLayer: m[2], GroupLayer: m[3], TileLayer: m[4], GraphicsLayer: m[5], Graphic: m[6], Basemap: m[7], esriConfig: m[8], Extent: m[9], TileInfo: m[10], VectorTileLayer: m[11] };
  })());
}

const blobs = new WeakMap<Dataset, string>();
const blobUrl = (d: Dataset) => { let u = blobs.get(d); if (!u) { u = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/geo+json' })); blobs.set(d, u); } return u; };
const WORLD = { type: 'polygon', rings: [[[-180, -89], [-180, 89], [180, 89], [180, -89], [-180, -89]]], spatialReference: { wkid: 4326 } };

export function boundsOf(ds: Dataset) {
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  const walk = (c: any) => { if (typeof c[0] === 'number') { xmin = Math.min(xmin, c[0]); xmax = Math.max(xmax, c[0]); ymin = Math.min(ymin, c[1]); ymax = Math.max(ymax, c[1]); } else for (const q of c) walk(q); };
  for (const f of ds.features) walk(f.geometry.coordinates);
  return { xmin, ymin, xmax, ymax };
}

const usesPictures = (l: MapLayer) => l.style.stack.some(s => s.cim?.url) || !!l.style.classes?.items.some(c => c.stack.some(s => s.cim?.url));
interface Live { group: any; under?: any; main: any; mask?: any; labels?: any; shape: string; sig: string; plan: RenderPlan }

export class Engine {
  live = new Map<string, Live>();
  private backKey = ''; private last: Project | null = null; private offPictures: () => void; private pictureTimer = 0;
  private back: any; private labelGroup: any; private base: any;
  private constructor(private k: Sdk, public view: any, private map: any, private data: (id: string) => Dataset | undefined) {
    this.back = new k.GroupLayer({ title: 'backdrop', listMode: 'hide' }); this.labelGroup = new k.GroupLayer({ title: 'labels', listMode: 'hide' });
    map.addMany([this.back, this.labelGroup]);
    this.offPictures = onPictures(() => { clearTimeout(this.pictureTimer); this.pictureTimer = window.setTimeout(() => this.last && this.sync(this.last), 60); });
  }

  static async create(container: HTMLDivElement, data: (id: string) => Dataset | undefined, opts: { interactive?: boolean } = {}) {
    const k = await loadSdk(); const map = new k.Map();
    const view = new k.MapView({ container, map, spatialReference: { wkid: 102100 }, center: [-29.7, 37.6], scale: 4500000, constraints: { lods: k.TileInfo.create({ spatialReference: { wkid: 102100 } }).lods, snapToZoom: false, rotationEnabled: true }, popupEnabled: false, background: { color: '#f1e6cf' }, ...(opts.interactive === false ? { ui: { components: [] } } : {}) });
    if (view.highlights) view.highlights = [{ name: 'default', color: '#b41e6c', fillOpacity: 0.12, haloOpacity: 0.9 }];
    await view.when(); if (opts.interactive !== false) view.ui.remove('zoom');
    return new Engine(k, view, map, data);
  }

  sync(p: Project) {
    this.last = p; this.syncBackdrop(p); const seen = new Set<string>();
    for (const l of p.layers) {
      seen.add(l.id); const ds = this.data(l.dataId); if (!ds) continue;
      const sig = JSON.stringify([l.style, l.dataId, l.name, l.geom, usesPictures(l) ? pictureVersion : 0]); const cur = this.live.get(l.id);
      if (!cur || cur.sig !== sig) this.syncLayer(l, ds, sig);
      const v = this.live.get(l.id)!; v.group.visible = l.visible; if (v.labels) v.labels.visible = l.visible;
    }
    for (const [id, v] of this.live) if (!seen.has(id)) { this.map.remove(v.group); if (v.labels) this.labelGroup.remove(v.labels); v.group.destroy(); v.labels?.destroy(); this.live.delete(id); }
    // Project order is top-first, map order is bottom-first; backdrop stays at 0 and labels stay last.
    [...p.layers].reverse().forEach((l, i) => { const v = this.live.get(l.id); if (v && this.map.layers.indexOf(v.group) !== i + 1) this.map.reorder(v.group, i + 1); });
    this.map.reorder(this.labelGroup, this.map.layers.length - 1);
  }

  private syncLayer(l: MapLayer, ds: Dataset, sig: string) {
    const plan = planLayer(l, ds); const src = plan.data ?? ds; const fields = plan.data ? undefined : l.fields;
    const shape = `${blobUrl(src)}|${!!plan.under}|${!!plan.mask}|${plan.renderer.type === 'heatmap'}|${!!plan.featureReduction}`; let v = this.live.get(l.id);
    if (!v || v.shape !== shape) {
      const at = v ? this.map.layers.indexOf(v.group) : this.map.layers.length;
      if (v) { this.map.remove(v.group); v.group.destroy(); }
      const mk = (o: any) => this.layer(src, fields, l, o);
      const under = plan.under && mk({ renderer: plan.under }); const main = mk({ renderer: plan.renderer, featureReduction: plan.featureReduction ?? null });
      const mask = plan.mask && mk({ renderer: plan.mask, blendMode: 'destination-in', effect: plan.maskEffect });
      const body = mask ? new this.k.GroupLayer({ layers: [main, mask] }) : main;
      const group = new this.k.GroupLayer({ title: l.name, layers: under ? [under, body] : [body] });
      this.map.add(group, at); v = { group, under, main, mask, labels: v?.labels, shape, sig, plan }; this.live.set(l.id, v);
    } else {
      v.main.renderer = plan.renderer; if (plan.featureReduction) v.main.featureReduction = plan.featureReduction;
      if (v.under) v.under.renderer = plan.under; if (v.mask) { v.mask.renderer = plan.mask; v.mask.effect = plan.maskEffect; }
    }
    v.group.title = l.name; v.group.effect = plan.effect; v.group.blendMode = plan.blend; v.group.opacity = l.style.opacity;
    v.group.minScale = l.style.minScale ?? 0; v.group.maxScale = l.style.maxScale ?? 0;
    // Labels live in their own pass so blur, bloom and blending never touch the lettering.
    if (plan.labelingInfo) {
      if (!v.labels || v.labels.__src !== blobUrl(ds)) {
        if (v.labels) this.labelGroup.remove(v.labels);
        const none = l.geom === 'point' ? { type: 'simple-marker', size: 6, color: [0, 0, 0, 0], outline: null } : l.geom === 'line' ? { type: 'simple-line', color: [0, 0, 0, 0], width: 1 } : { type: 'simple-fill', color: [0, 0, 0, 0], outline: null };
        v.labels = this.layer(ds, l.fields, l, { renderer: { type: 'simple', symbol: none }, labelingInfo: plan.labelingInfo, labelsVisible: true }); v.labels.__src = blobUrl(ds); this.labelGroup.add(v.labels);
      } else v.labels.labelingInfo = plan.labelingInfo;
      v.labels.minScale = l.style.minScale ?? 0; v.labels.maxScale = l.style.maxScale ?? 0;
    } else if (v.labels) { this.labelGroup.remove(v.labels); v.labels.destroy(); v.labels = undefined; }
    v.sig = sig; v.plan = plan;
  }

  private layer(ds: Dataset, fields: FieldInfo[] | undefined, l: MapLayer, extra: any) {
    return new this.k.GeoJSONLayer({ url: blobUrl(ds), title: l.name, copyright: l.attribution ?? '', outFields: ['*'], popupEnabled: false, legendEnabled: false,
      ...(fields?.length ? { fields: fields.map(f => ({ name: f.name, alias: f.alias, type: f.type === 'number' ? 'double' : 'string' })) } : {}), ...extra });
  }

  /** Draws a street style under the layers in place of the project's basemap. */
  async setBase(style: any, color: string) {
    this.view.background = { color }; if (this.base) return void (await this.base.loadStyle(style));
    this.map.basemap = null; this.back.removeAll(); this.base = new this.k.VectorTileLayer({ style }); this.back.add(this.base); await this.base.load();
  }

  private syncBackdrop(p: Project) {
    if (this.base) return;
    const b = p.backdrop; const key = JSON.stringify([b.id, b.color, b.texture, b.textureStrength]); if (key === this.backKey) return; this.backKey = key;
    const def = backdropById(b.id); this.back.removeAll(); this.view.background = { color: b.color };
    const sheet = (symbol: any, o = {}) => { const g = new this.k.GraphicsLayer(o); g.add(new this.k.Graphic({ geometry: WORLD, symbol })); return g; };
    const layers = [sheet({ type: 'simple-fill', color: b.color, outline: null })];
    if (def.style) this.map.basemap = new this.k.Basemap({ style: { id: def.style } }); else this.map.basemap = null;
    if (def.style) layers.length = 0;
    for (const t of def.tiles ?? []) layers.push(new this.k.TileLayer({ url: t.url, effect: t.effect ?? null, blendMode: t.blend ?? 'normal', opacity: t.opacity ?? 1 }));
    if (b.texture !== 'none' && b.textureStrength > 0) layers.push(sheet({ type: 'cim', data: { type: 'CIMSymbolReference', symbol: { type: 'CIMPolygonSymbol', symbolLayers: [{ type: 'CIMPictureFill', enable: true, url: textureUrl(b.texture), height: 150, scaleX: 1, tintColor: [255, 255, 255, 255] }] } } }, { blendMode: 'multiply', opacity: b.textureStrength }));
    this.back.addMany(layers);
  }

  setKey(key: string) { if (key) this.k.esriConfig.apiKey = key; }

  async zoomTo(ds: Dataset | Dataset[], animate = true) {
    const bs = (Array.isArray(ds) ? ds : [ds]).map(boundsOf).filter(b => Number.isFinite(b.xmin)); if (!bs.length) return;
    const e = { xmin: Math.min(...bs.map(b => b.xmin)), ymin: Math.max(-85, Math.min(...bs.map(b => b.ymin))), xmax: Math.max(...bs.map(b => b.xmax)), ymax: Math.min(85, Math.max(...bs.map(b => b.ymax))) };
    const pad = Math.max(e.xmax - e.xmin, e.ymax - e.ymin, 0.01) * 0.05;
    const target = new this.k.Extent({ xmin: Math.max(-180, e.xmin - pad), ymin: Math.max(-85, e.ymin - pad), xmax: Math.min(180, e.xmax + pad), ymax: Math.min(85, e.ymax + pad), spatialReference: { wkid: 4326 } });
    try { await this.view.goTo(target, { animate, duration: 700 }); } catch { /* interrupted by the user */ }
  }

  /** Resolves true when the view has finished drawing, or false on timeout. */
  async idle(timeout = 15000): Promise<boolean> {
    const t = Date.now(); let calm = 0;
    while (Date.now() - t < timeout) { await new Promise(r => setTimeout(r, 60)); calm = this.view.updating ? 0 : calm + 1; if (calm >= 4) return true; }
    return false;
  }
  screenshot(o: { width?: number; height?: number; format?: 'png' | 'jpg'; quality?: number } = {}): Promise<{ dataUrl: string }> { return this.view.takeScreenshot(o); }
  zoom(by: number) { return this.view.goTo({ zoom: this.view.zoom + by }, { duration: 250 }).catch(() => {}); }

  /** Attributes of the top feature under a screen point. */
  async pick(ev: any): Promise<{ layerId: string; attributes: Record<string, any> } | null> {
    const include = [...this.live.values()].map(v => v.main); if (!include.length) return null;
    const r = await this.view.hitTest(ev, { include }); const hit = r.results.find((x: any) => x.graphic); if (!hit) return null;
    for (const [id, v] of this.live) if (v.main === (hit.graphic.sourceLayer ?? hit.graphic.layer ?? hit.layer)) return { layerId: id, attributes: hit.graphic.attributes ?? {} };
    return null;
  }
  destroy() { this.offPictures(); clearTimeout(this.pictureTimer); this.last = null; this.view.destroy(); }
}
