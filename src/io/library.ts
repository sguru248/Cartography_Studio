/** "My styles": symbols people add from files, kept in this browser only (IndexedDB). */
import { uid, type EffectSettings, type Geom, type LayerStyle, type Origin, type SymLayer } from '../model/project';

export interface Look { stack: SymLayer[]; main: string; accent: string; effects?: EffectSettings; blend?: string; mask?: LayerStyle['mask']; scale?: number; opacity?: number }
export interface SavedStyle { id: string; name: string; geom: Geom; set: string; tags: string; added: number; look: Look; origin: Origin; notes?: string[] }

const DB = 'cartography-studio', STORE = 'styles';
const wrap = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let open: Promise<IDBDatabase> | null = null;
const db = () => (open ??= new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }).catch(e => { open = null; throw e; }));
const done = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });

class Library {
  items: SavedStyle[] = []; ready = false; private subs = new Set<() => void>(); private v = 0;
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; }; snapshot = () => this.v;
  private emit() { this.v++; this.subs.forEach(f => f()); }
  async load() { if (this.ready) return; try { const d = await db(); this.items = (await wrap<SavedStyle[]>(d.transaction(STORE).objectStore(STORE).getAll())).sort((a, b) => b.added - a.added || a.name.localeCompare(b.name)); } catch { /* private windows may refuse storage; styles then last for this visit */ } this.ready = true; this.emit(); }
  /** Returns false when the browser would not store them, so they last only for this visit. */
  async add(list: Omit<SavedStyle, 'id' | 'added'>[]): Promise<boolean> {
    await this.load(); const now = Date.now(); const fresh = list.map(x => ({ ...x, id: uid('y'), added: now }));
    // Adding the same file again replaces it instead of doubling every symbol.
    const same = (a: SavedStyle) => fresh.some(b => b.set === a.set && b.name === a.name && b.geom === a.geom); const old = this.items.filter(same); this.items = [...fresh, ...this.items.filter(x => !old.includes(x))]; this.emit();
    try { const t = (await db()).transaction(STORE, 'readwrite'); const s = t.objectStore(STORE); old.forEach(x => s.delete(x.id)); fresh.forEach(x => s.put(x)); await done(t); return true; } catch { return false; }
  }
  async remove(ids: string[]) { const k = new Set(ids); this.items = this.items.filter(x => !k.has(x.id)); this.emit(); try { const t = (await db()).transaction(STORE, 'readwrite'); ids.forEach(i => t.objectStore(STORE).delete(i)); await done(t); } catch { /* nothing was stored */ } }
}
export const library = new Library();
