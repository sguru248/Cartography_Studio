/** ArcGIS Pro style files (.stylx) are SQLite databases with one JSON symbol per row. The database code loads only when needed. */
import type { SqlJsStatic } from 'sql.js';
import type { Geom } from '../model/project';
import { MAX_SYMBOL, StyleError } from './cim-import';

export interface RawStyle { name: string; category: string; tags: string; geom: Geom; symbol: any }
export interface StyleFile { items: RawStyle[]; skipped: { what: string; count: number }[] }
const GEOM: Record<number, Geom> = { 3: 'point', 4: 'line', 5: 'polygon' };
const CLASSES = ['Color', 'Color Scheme', 'Point Symbol', 'Line Symbol', 'Polygon Symbol', 'Text Symbol', 'North Arrow', 'Scale Bar', 'Standard Label Placement', 'Maplex Label Placement', 'Grid', 'Mesh Symbol', 'Legend', 'Table Frame', 'Map Surround'];
export const MAX_FILE = 80e6, MAX_ITEMS = 5000;

let engine: Promise<SqlJsStatic> | null = null;
async function sql(): Promise<SqlJsStatic> {
  return (engine ??= (async () => {
    const init = (await import('sql.js')).default;
    if (typeof window === 'undefined') return init();
    const wasm = (await import('sql.js/dist/sql-wasm-browser.wasm?url')).default; return init({ locateFile: () => wasm });
  })().catch(e => { engine = null; throw e; }));
}

export async function readStylx(buf: ArrayBuffer | Uint8Array): Promise<StyleFile> {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (bytes.length > MAX_FILE) throw new StyleError('This style file is larger than 80 MB, which is too much for a browser.');
  if (new TextDecoder().decode(bytes.subarray(0, 15)) !== 'SQLite format 3') throw new StyleError('This is not an ArcGIS Pro style file.');
  const S = await sql(); const db = new S.Database(bytes);
  try {
    const tables = (db.exec("select name from sqlite_master where type='table'")[0]?.values ?? []).map(r => String(r[0]).toUpperCase());
    if (!tables.includes('ITEMS')) throw new StyleError('This file has no style items in it.');
    const cols = (db.exec('pragma table_info(ITEMS)')[0]?.values ?? []).map(r => String(r[1]).toUpperCase()); for (const c of ['CLASS', 'NAME', 'CONTENT']) if (!cols.includes(c)) throw new StyleError('This style file has an unknown layout.');
    if (tables.includes('META')) { const m = db.exec("select value from meta where key like 'dictionary%' limit 1")[0]; if (m) throw new StyleError('This is a dictionary style, such as military symbols. Those need rules that only Esri software can run.'); }
    const items: RawStyle[] = []; const count = new Map<string, number>(); let damaged = 0; const skip = (k: string) => count.set(k, (count.get(k) ?? 0) + 1);
    const q = db.prepare(`select CLASS, NAME, ${cols.includes('CATEGORY') ? 'CATEGORY' : "''"}, ${cols.includes('TAGS') ? 'TAGS' : "''"}, CONTENT from ITEMS where CLASS in (3,4,5) and length(CONTENT) < ${MAX_SYMBOL} order by CATEGORY, NAME limit ${MAX_ITEMS}`.replace(cols.includes('CATEGORY') ? '' : 'CATEGORY, ', ''));
    while (q.step()) {
      const [cls, name, category, tags, content] = q.get(); const text = (typeof content === 'string' ? content : new TextDecoder().decode(content as Uint8Array)).replace(/\0+$/, '');
      try { items.push({ name: String(name || 'Untitled'), category: String(category ?? ''), tags: String(tags ?? ''), geom: GEOM[cls as number], symbol: JSON.parse(text) }); } catch { damaged++; }
    }
    q.free();
    for (const [c, n] of db.exec('select CLASS, count(*) from ITEMS where CLASS not in (3,4,5) group by CLASS')[0]?.values ?? []) count.set((CLASSES[(c as number) - 1] ?? 'Other').toLowerCase(), n as number);
    const big = db.exec(`select count(*) from ITEMS where CLASS in (3,4,5) and length(CONTENT) >= ${MAX_SYMBOL}`)[0]?.values[0][0] as number; if (big) count.set('very large symbol', big); if (damaged) for (let i = 0; i < damaged; i++) skip('damaged symbol');
    if (!items.length) throw new StyleError(`This style has no point, line or polygon symbols${count.size ? `. It holds: ${[...count].map(([k, n]) => `${n} ${k}`).join(', ')}` : ''}.`);
    return { items, skipped: [...count].map(([what, n]) => ({ what, count: n })) };
  } catch (e) { if (e instanceof StyleError) throw e; throw new StyleError('This style file is damaged and could not be read.'); } finally { db.close(); }
}

/** Writes the same table layout that Esri's own downloads use. */
export async function writeStylx(items: RawStyle[]): Promise<Uint8Array> {
  const S = await sql(); const db = new S.Database();
  try {
    db.run('CREATE TABLE ITEMS (ID INTEGER PRIMARY KEY, CLASS INTEGER, CATEGORY TEXT, NAME TEXT, TAGS TEXT, CONTENT TEXT, KEY TEXT UNIQUE)'); db.run('CREATE TABLE CLASSES (ID INTEGER PRIMARY KEY, NAME TEXT)'); db.run('CREATE TABLE meta (key TEXT, value TEXT)');
    for (const c of ['ID', 'CLASS', 'KEY']) db.run(`CREATE INDEX ITEMS_${c} ON ITEMS (${c})`); db.run('CREATE INDEX CLASSES_ID ON CLASSES (ID)');
    CLASSES.forEach((n, i) => db.run('INSERT INTO CLASSES VALUES (?, ?)', [i + 1, n])); for (const [k, v] of [['version', '1.0'], ['cim_version', '2.3.0'], ['build', '15769'], ['content', 'json']]) db.run('INSERT INTO meta VALUES (?, ?)', [k, v]);
    const used = new Set<string>(); const cls = { point: 3, line: 4, polygon: 5 };
    items.forEach((it, i) => { let key = it.name, n = 2; while (used.has(key)) key = `${it.name}_${n++}`; used.add(key); db.run('INSERT INTO ITEMS VALUES (?, ?, ?, ?, ?, ?, ?)', [i + 1, cls[it.geom], it.category, it.name, it.tags, JSON.stringify(it.symbol), key]); });
    return db.export();
  } finally { db.close(); }
}
