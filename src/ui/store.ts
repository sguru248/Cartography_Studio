import { useSyncExternalStore } from 'react';
import type { Kind } from './art/Frame';
import { emptyProject, History, uid, type Dataset, type LayerStyle, type MapLayer, type Project } from '../model/project';
import { applyTemplate, defaultTemplate, templateById, type Template } from '../symbology/templates';
import { suggest } from '../symbology/renderers';
import { backdropState } from '../map/backdrops';
import { importFiles, importService, type Imported } from '../io/import';
import { fitLook, openStudioFile } from '../export/export';
import type { Engine } from '../map/engine';
import { library, type Look } from '../io/library';
import { matchClasses, rendererStyle, type ReadRenderer } from '../io/renderer-import';
import { StyleError } from '../io/cim-import';
import { item, itemData, itemFile, itemPage, parseItemLink, PortalError } from '../esri/portal';
import type { Origin } from '../model/project';

export interface Toast { id: string; kind: 'info' | 'error'; text: string }
export interface UiState { started: boolean; busy: string; selected: string | null; toasts: Toast[]; comparing: boolean; user: { name: string; username: string } | null; gallery: 'studio' | 'esri' | 'mine'; openSet: string | null; account: boolean; poster: boolean; art: Kind }

class Store {
  history = new History(emptyProject());
  data = new Map<string, Dataset>();
  /** Set by a screen that takes dropped files itself. */
  dropTo: ((f: File[]) => void) | null = null;
  ui: UiState = { started: false, busy: '', selected: null, toasts: [], comparing: false, user: null, gallery: 'studio', openSet: null, account: false, poster: false, art: 'city' };
  engine: Engine | null = null;
  /** Layers waiting to be framed once the map exists. */
  pendingZoom = false;
  dirty = false;
  private subs = new Set<() => void>(); private version = 0;
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  snapshot = () => this.version;
  private emit() { this.version++; this.subs.forEach(f => f()); }

  get project() { return this.history.now; }
  get layer() { return this.project.layers.find(l => l.id === this.ui.selected) ?? null; }
  getData = (id: string) => this.data.get(id);

  setUi(p: Partial<UiState>) { this.ui = { ...this.ui, ...p }; this.emit(); }
  commit(f: (p: Project) => Project, tag = '') { this.history.push(f(this.project), tag); this.dirty = true; this.emit(); }
  undo = () => { this.history.undo(); this.fixSelection(); };
  redo = () => { this.history.redo(); this.fixSelection(); };
  forgetHistory() { this.history = new History(this.project); this.emit(); }
  private fixSelection() { if (!this.layer) this.ui = { ...this.ui, selected: this.project.layers[0]?.id ?? null }; this.emit(); }

  updateLayer(id: string, f: (l: MapLayer) => MapLayer, tag = '') { this.commit(p => ({ ...p, layers: p.layers.map(l => (l.id === id ? f(l) : l)) }), tag && `${id}:${tag}`); }
  style(patch: Partial<LayerStyle>, tag = '') { const l = this.layer; if (l) this.updateLayer(l.id, x => ({ ...x, style: { ...x.style, ...patch } }), tag); }
  styleData(patch: Partial<LayerStyle['data']>, tag = '') { const l = this.layer; if (l) this.style({ data: { ...l.style.data, ...patch } }, tag); }

  toast(text: string, kind: Toast['kind'] = 'info') {
    const id = uid('t'); this.setUi({ toasts: [...this.ui.toasts.slice(-3), { id, kind, text }] });
    setTimeout(() => this.dismiss(id), kind === 'error' ? 12000 : 6000);
  }
  dismiss(id: string) { this.setUi({ toasts: this.ui.toasts.filter(t => t.id !== id) }); }

  /** The basemap changes only when someone picks one. Styles never set it. */
  setBackdrop(backdrop: Project['backdrop']) { this.commit(p => ({ ...p, backdrop: { ...backdrop } })); }

  useTemplate(t: Template) {
    const l = this.layer; if (!l || l.geom !== t.geom) return;
    this.commit(p => ({ ...p, layers: p.layers.map(x => (x.id === l.id ? { ...x, style: applyTemplate(t, x.style) } : x)) }));
  }

  /** Applies a symbol from a style file or a published set. Data and label choices stay. */
  useLook(look: Look, origin: Origin, tag = '') {
    const l = this.layer; if (!l) return; const d = l.style.data; const stack = structuredClone(look.stack); stack.forEach(x => (x.id = uid('s')));
    this.updateLayer(l.id, x => ({ ...x, style: { ...x.style, template: undefined, origin, main: look.main, accent: look.accent, scale: look.scale ?? 1, opacity: look.opacity ?? 1, blend: look.blend ?? 'normal', stack, effects: { ...look.effects }, mask: look.mask, minScale: undefined, maxScale: undefined, data: { ...d, method: d.method === 'source' ? 'single' : d.method, overrides: undefined } } }), tag);
  }

  /** Reads .stylx, .lyrx and .mapx files into "My styles", and applies a layer file's classes when they fit. */
  async addStyleFile(f: File) {
    const ext = f.name.split('.').pop()!.toLowerCase(), set = f.name.replace(/\.[^.]+$/, ''); type New = Parameters<typeof library.add>[0][number]; const list: New[] = []; let extra = '', applied = '';
    if (ext === 'stylx') {
      const { readStylx } = await import('../io/stylx'); const { buildSymbol } = await import('../io/cim-import'); const { skippedText } = await import('../esri/styles'); const file = await readStylx(await f.arrayBuffer()); extra = skippedText(file.skipped); let bad = 0; let at = performance.now();
      for (const [i, s] of file.items.entries()) { if (performance.now() - at > 120) { this.setUi({ busy: `Reading ${f.name}, ${i} of ${file.items.length}` }); await new Promise(r => setTimeout(r)); at = performance.now(); } try { const b = await buildSymbol(s.symbol); list.push({ name: s.name, geom: s.geom, set, tags: s.tags, look: { stack: b.stack, main: b.main, accent: b.accent }, notes: b.notes, origin: { name: s.name, set } }); } catch { bad++; } }
      if (bad) extra = `${bad} symbol${bad > 1 ? 's' : ''} could not be drawn on the web. ${extra}`;
    } else {
      const { readLayerFile } = await import('../io/renderer-import'); const layers = await readLayerFile(await f.text()); const notes = new Set<string>();
      for (const { name, r } of layers) { r.notes.forEach(n => notes.add(n)); const many = r.symbols.length > 1; for (const s of r.symbols) list.push({ name: many ? s.name : name, geom: s.built.geom, set, tags: name, look: { stack: s.built.stack, main: s.built.main, accent: s.built.accent }, notes: s.built.notes, origin: { name: many ? s.name : name, set } }); }
      const fit = this.fitClasses(layers.map(x => x.r)); if (fit) { this.updateLayer(fit.layer.id, x => ({ ...x, style: { ...fit.style, origin: { name: set, set } } })); this.setUi({ selected: fit.layer.id }); applied = ` Its classes now style "${fit.layer.name}".`; } extra = [...notes].slice(0, 2).join(' ');
    }
    if (!list.length) throw new StyleError(`${f.name}: ${extra || 'no usable symbols were found.'}`); const kept = await library.add(list); this.setUi({ gallery: 'mine', openSet: null });
    this.toast(`${list.length} style${list.length > 1 ? 's' : ''} from ${f.name} added to My styles.${applied}${kept ? '' : ' This browser would not store them, so they last until you close the page.'}${this.layer ? '' : ' Add a map file to use them.'} ${extra}`.trim());
  }
  private fitClasses(rs: ReadRenderer[]) { const order = [...this.project.layers].sort((a, b) => Number(b.id === this.ui.selected) - Number(a.id === this.ui.selected)); for (const layer of order) for (const r of rs) if (r.classes && r.geom === layer.geom && matchClasses(r.classes, layer.fields)) { const style = rendererStyle(r, layer.fields, layer.style); if (style) return { layer, style }; } return null; }

  addImported(items: Imported[], template?: (i: Imported) => string | undefined) {
    if (!items.length) return; const first = this.project.layers.length === 0; const rank = { point: 0, line: 1, polygon: 2 };
    const fresh = [...items].sort((a, b) => rank[a.geom] - rank[b.geom]).map((i): MapLayer => {
      const dataId = uid('d'); this.data.set(dataId, i.data);
      let style = applyTemplate(templateById(template?.(i)) ?? defaultTemplate(i.geom)); const own = i.published && rendererStyle(i.published, i.fields, style);
      if (own) style = { ...own, origin: { name: 'As published', set: i.name, url: i.source }, opacity: i.opacity ?? 1, blend: i.blend ?? own.blend, effects: i.effects ?? own.effects };
      return { id: uid('l'), name: i.name, geom: i.geom, fields: i.fields, count: i.data.features.length, visible: i.visible !== false, dataId, source: i.source, attribution: i.attribution, secured: i.secured || undefined, where: i.where, style };
    });
    // A new map starts on the basemap that suits its first layer. After that the basemap is left alone.
    const lead = fresh[fresh.length - 1]; const bd = backdropState((templateById(lead.style.template) ?? defaultTemplate(lead.geom)).backdrop);
    this.commit(p => ({ ...p, title: first && p.title === 'Untitled map' ? lead.name : p.title, backdrop: first && !this.ui.started ? bd : p.backdrop, layers: [...fresh, ...p.layers].sort((a, b) => rank[a.geom] - rank[b.geom]) }));
    if (first) this.history = new History(this.project);
    this.pendingZoom = true; this.setUi({ started: true, selected: lead.id });
    items.flatMap(i => i.warnings.map(w => `${i.name}: ${w}`)).slice(0, 3).forEach(w => this.toast(w));
  }

  async openFiles(files: File[]) {
    if (!files.length || this.ui.busy) return; this.setUi({ busy: `Reading ${files.length === 1 ? files[0].name : `${files.length} files`}` });
    try {
      const rest: File[] = [];
      for (const f of files) {
        if (/\.(stylx|lyrx|mapx)$/i.test(f.name)) { try { await this.addStyleFile(f); } catch (e: any) { this.toast(e instanceof StyleError ? (e.message.startsWith(f.name) ? e.message : `${f.name}: ${e.message}`) : `${f.name} could not be read.`, 'error'); } continue; }
        if (/\.(style|lyr|lpk|lpkx|ppkx|mpkx|aprx|pagx)$/i.test(f.name)) { this.toast(`${f.name}: this ArcGIS file cannot be read in a browser. In ArcGIS Pro, save the symbols as a .stylx style, or right-click the layer and choose Sharing, Save As Layer File (.lyrx).`, 'error'); continue; }
        if (!/\.json$/i.test(f.name)) { rest.push(f); continue; }
        const s = openStudioFile(await f.text()); if (!s) { rest.push(f); continue; }
        if (s.type === 'project') this.loadProject(s.project, s.data);
        else { const l = this.layer; if (!l || l.geom !== s.look.geom) this.toast(`This look is for ${s.look.geom} layers. Select one first.`, 'error'); else { this.commit(p => ({ ...p, layers: p.layers.map(x => (x.id === l.id ? { ...x, style: fitLook(s.look.style, x) } : x)) })); this.toast('Look applied.'); } }
      }
      if (rest.length) { const r = await importFiles(rest); this.addImported(r.layers); r.errors.forEach(e => this.toast(e, 'error')); }
    } catch (e: any) { this.toast(e?.message ?? 'That file could not be opened.', 'error'); } finally { this.setUi({ busy: '' }); }
  }
  loadProject(p: Project, data: Record<string, Dataset>) {
    for (const [k, v] of Object.entries(data)) this.data.set(k, v); this.commit(() => p); this.pendingZoom = true; this.setUi({ started: true, selected: p.layers[0]?.id ?? null }); this.dirty = false;
  }
  async openUrl(url: string) {
    if (this.ui.busy) return; this.setUi({ busy: 'Loading the service' });
    try { const link = parseItemLink(url); if (link) await this.openItem(link.id, link.portal); else this.addImported(await importService(url)); } catch (e: any) { this.toast(e?.message ?? 'The service could not be loaded.', 'error'); } finally { this.setUi({ busy: '' }); }
  }
  /** Opens any supported ArcGIS item. Callers show the busy message. */
  private async openItem(id: string, portal?: string) {
    const i = await item(id, portal); const name = i.title || 'ArcGIS item'; const credit = (l: Imported) => { l.attribution ||= (i.accessInformation ?? '').replace(/<[^>]+>/g, '').slice(0, 200); l.secured ||= i.secured; };
    if (i.type === 'Web Map') { const { readWebMap } = await import('../esri/webmap'); const r = await readWebMap(await itemData(id, portal)); if (i.secured) r.layers.forEach(l => (l.secured = true)); const first = !this.project.layers.length; this.addImported(r.layers); if (first) this.commit(p => ({ ...p, title: name })); this.forgetHistoryIf(first); r.notes.forEach(n => this.toast(n)); }
    else if (/^(Feature|Map) Service$/.test(i.type) && i.url) { const l = await importService(i.url); l.forEach(credit); if (l.length === 1) l[0].name = name; this.addImported(l); }
    else if (i.type === 'Feature Collection') { const { collection } = await import('../esri/webmap'); const d = await itemData(id, portal); const l = (await Promise.all((d.layers ?? []).map((q: any) => collection(q, d.layers.length > 1 ? undefined : name)))).flat() as Imported[]; if (!l.length) throw new PortalError('This item has no features.'); l.forEach(credit); this.addImported(l); }
    else if (['GeoJson', 'CSV', 'Shapefile', 'KML'].includes(i.type)) { if (i.secured) throw new PortalError('Private files cannot be opened directly. Download it from ArcGIS, then drop it here.'); const ext = { GeoJson: 'geojson', CSV: 'csv', Shapefile: 'zip', KML: (i as any).name?.split('.').pop() ?? 'kml' }[i.type as 'KML']; const r = await importFiles([new File([(await itemFile(id)) as any], `${name}.${ext}`)]); if (!r.layers.length) throw new PortalError(r.errors[0] ?? 'This item has no features.'); r.layers.forEach(l => { credit(l); l.source = itemPage(id, portal); }); this.addImported(r.layers); }
    else if (i.type === 'Desktop Style' || i.type === 'Style') { this.setUi({ gallery: 'esri', openSet: id }); if (!this.layer) this.toast('Add a map file first, then open this style from the gallery.'); }
    else throw new PortalError(`"${name}" is a ${i.type}. Layers, web maps, styles and map files can be opened here.`);
  }
  private forgetHistoryIf(first: boolean) { if (first) this.forgetHistory(); }
  async openFromPortal(id: string, title: string) { if (this.ui.busy) return false; this.setUi({ busy: `Opening ${title}` }); const n = this.project.layers.length; try { await this.openItem(id); return this.project.layers.length > n; } catch (e: any) { this.toast(e?.message ?? 'This item could not be opened.', 'error'); return false; } finally { this.setUi({ busy: '' }); } }

  async signIn() { try { const { signIn } = await import('../esri/auth'); const s = await signIn(); this.setUi({ user: { name: s.fullName, username: s.username } }); return true; } catch (e: any) { this.toast(e?.message ?? 'Sign-in failed.', 'error'); return false; } }
  async signOut() { try { const { signOut } = await import('../esri/auth'); await signOut(); } finally { this.setUi({ user: null }); this.toast('Signed out. Layers already on the map stay until you remove them.'); } }
  async resume() { const { resume } = await import('../esri/auth'); const s = await resume(); if (s) this.setUi({ user: { name: s.fullName, username: s.username } }); }

  async openSample(names: string[], templates: Record<string, string>, title: string, backdrop?: string) {
    if (this.ui.busy) return; this.setUi({ busy: 'Opening the sample' });
    try {
      const files = await Promise.all(names.map(async n => { const r = await fetch(`${import.meta.env.BASE_URL}samples/${n}.geojson`.replace('./', new URL('.', location.origin + (import.meta.env.DEV ? '/' : location.pathname)).href)); if (!r.ok) throw new Error('The sample is missing.'); return new File([await r.blob()], `${n}.geojson`); }));
      const r = await importFiles(files); const nice = r.layers.map(l => ({ ...l, name: l.name[0].toUpperCase() + l.name.slice(1) }));
      const first = !this.project.layers.length; this.addImported(nice, i => templates[i.name.toLowerCase()]);
      if (first) { this.history = new History({ ...this.project, title, backdrop: backdrop ? backdropState(backdrop) : this.project.backdrop }); this.emit(); }
    } catch (e: any) { this.toast(e.message, 'error'); } finally { this.setUi({ busy: '' }); }
  }
  pickField(field: string) { const l = this.layer; const ds = l && this.data.get(l.dataId); if (l && ds) { const s = suggest(l, ds, field); const t = templateById(l.style.template); this.styleData({ ...s, overrides: undefined, breaks: undefined, ramp: (s.method === 'category' ? t?.catRamp : t?.ramp) ?? l.style.data.ramp }); } }
}
export const store = new Store();
export function useStore() { useSyncExternalStore(store.subscribe, store.snapshot); return store; }
