import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Geom } from '../model/project';
import { library, type Look, type SavedStyle } from '../io/library';
import { ESRI_PRO, ESRI_WEB, LICENCE, NELSON, setById, type StyleSet } from '../esri/catalog';
import { itemPage, itemThumb, ONLINE, plainQuery, search, type Item } from '../esri/portal';
import { MAX_MB, openSet, originOf, setFromItem, type Entry, type OpenSet } from '../esri/styles';
import { Sheet } from '../map/sheet';
import { Icon } from './bits';
import { store, useStore } from './store';

const WORD: Record<Geom, [string, string]> = { point: ['point', 'points'], line: ['line', 'lines'], polygon: ['area', 'areas'] };
const PAGE = 24;

/* ---------- previews ---------- */
let sheet: Promise<Sheet> | null = null; let users = 0; const pics = new Map<string, string>();
export interface Card { id: string; name: string; geom: Geom; thumb?: string; look: () => Promise<Look> }
/** Draws missing previews in one hidden map that is shared by every open list. */
function usePreviews(cards: Card[]) {
  const [, tick] = useState(0); const key = cards.map(c => c.id).join();
  useEffect(() => { users++; return () => { users--; setTimeout(() => { if (!users && sheet) { const s = sheet; sheet = null; s.then(x => x.destroy()).catch(() => {}); } }, 4000); }; }, []);
  useEffect(() => { let on = true; const todo = cards.filter(c => !c.thumb && !pics.has(c.id)); if (!todo.length) return;
    (async () => { const s = await (sheet ??= Sheet.create()); for (let i = 0; i < todo.length && on; i += PAGE) { const got = (await Promise.all(todo.slice(i, i + PAGE).map(async c => { try { return { ...(await c.look()), id: c.id, geom: c.geom }; } catch { pics.set(c.id, ''); return null; } }))).filter(x => !!x); const r = await s.draw(got as any); for (const [k, v] of Object.entries(r)) pics.set(k, v); if (pics.size > 1500) for (const k of [...pics.keys()].slice(0, 500)) pics.delete(k); if (on) tick(x => x + 1); } })().catch(() => { sheet = null; });
    return () => { on = false; }; }, [key]);
  return (c: Card) => c.thumb ?? pics.get(c.id);
}
/** Pale symbols get a dark ground so they can be seen. */
function Pic({ src }: { src?: string }) {
  const [dark, setDark] = useState(false); const [bad, setBad] = useState(false);
  return <span className={`pic sym ${dark ? 'dk' : ''} ${src === undefined ? 'wait' : ''}`}>{src && !bad ? <img src={src} alt="" loading="lazy" crossOrigin="anonymous" onError={() => setBad(true)} onLoad={e => { try { const c = document.createElement('canvas'); c.width = c.height = 20; const g = c.getContext('2d')!; g.drawImage(e.currentTarget, 0, 0, 20, 20); const d = g.getImageData(0, 0, 20, 20).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; s += a * (0.21 * d[i] + 0.72 * d[i + 1] + 0.07 * d[i + 2]); n += a; } setDark(n > 0 && s / n > 172); } catch { /* the picture still shows */ } }} /> : bad || src === '' ? <small>No preview</small> : null}</span>;
}
export function Cards({ cards, current, onPick }: { cards: Card[]; current?: string; onPick: (c: Card) => void }) {
  const [n, setN] = useState(PAGE); const shown = cards.slice(0, n); const pic = usePreviews(shown); const [busy, setBusy] = useState('');
  return <><div className="cards three">{shown.map(c => <button type="button" key={c.id} className="card" aria-pressed={current === c.id} aria-busy={busy === c.id} title={c.name} onClick={async () => { setBusy(c.id); try { await onPick(c); } finally { setBusy(''); } }}><Pic key={c.id} src={pic(c)} /><b>{c.name}</b></button>)}</div>
    {cards.length > n && <div className="more"><button type="button" className="wide-btn" onClick={() => setN(n + PAGE * 2)}>Show more, {cards.length - n} left</button></div>}</>;
}
const Find = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => <input type="search" className="find" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} />;
const matches = (q: string, ...t: string[]) => q.toLowerCase().split(/\s+/).filter(Boolean).every(w => t.some(x => x.toLowerCase().includes(w)));

/* ---------- Esri and John Nelson ---------- */
let thumbs: Record<string, string> | null = null;
function useSetThumbs() {
  const [t, setT] = useState(thumbs ?? {}); useEffect(() => { if (thumbs) return; let on = true; const ids = [...NELSON, ...ESRI_WEB, ...ESRI_PRO].map(s => s.id); const parts = Array.from({ length: Math.ceil(ids.length / 45) }, (_, i) => ids.slice(i * 45, i * 45 + 45));
    Promise.all(parts.map(p => search(p.map(i => `id:${i}`).join(' OR '), { num: 100, portal: ONLINE }))).then(rs => { thumbs = Object.fromEntries(rs.flatMap(r => r.items).map(i => [i.id, itemThumb(i, ONLINE) ?? ''])); if (on) setT(thumbs); }).catch(() => {}); return () => { on = false; }; }, []); return t;
}
export function EsriStyles() {
  const s = useStore(); const layer = s.layer!; const id = s.ui.openSet; const [q, setQ] = useState(''); const thumb = useSetThumbs(); const [found, setFound] = useState<{ q: string; items: Item[]; total: number } | null>(null); const [err, setErr] = useState('');
  useEffect(() => { setFound(null); setErr(''); const words = plainQuery(q); if (words.length < 3) return; const c = new AbortController(); const t = setTimeout(() => search(`(${words}) AND (type:"Desktop Style" OR (type:"Style" AND typekeywords:"web2d"))`, { num: 24, signal: c.signal, portal: ONLINE }).then(r => setFound({ q, items: r.items, total: r.total })).catch(e => { if (!c.signal.aborted) setErr(e.message); }), 450); return () => { clearTimeout(t); c.abort(); }; }, [q]);
  if (id) return <SetView key={id} id={id} geom={layer.geom} />;
  const group = (title: string, sets: StyleSet[], hint: string) => { const l = sets.filter(x => matches(q, x.title, x.author)); return l.length ? <section className="sets"><h3>{title}</h3><p className="hint">{hint}</p><div className="setgrid">{l.map(x => <button type="button" key={x.id} onClick={() => store.setUi({ openSet: x.id })}><span className="pic">{thumb[x.id] && <img src={thumb[x.id]} alt="" loading="lazy" />}</span><b>{x.title}</b><small>{x.proOnly || (x.mb ?? 0) > MAX_MB ? 'ArcGIS Pro only' : LICENCE[x.licence].name}</small></button>)}</div></section> : null; };
  const known = new Set([...NELSON, ...ESRI_WEB, ...ESRI_PRO].map(x => x.id)); const others = found?.items.filter(i => !known.has(i.id)) ?? [];
  return <><div className="gallery-top"><Find label="Search styles on ArcGIS Online" value={q} onChange={setQ} /><p className="hint">These load live from ArcGIS Online. Each author’s terms apply.</p></div>
    {group('John Nelson', NELSON, 'His ArcGIS Pro styles from the Esri blog.')}{group('Esri web styles', ESRI_WEB, 'Map Viewer’s own symbols.')}{group('Esri styles for ArcGIS Pro', ESRI_PRO, 'Symbols for industries and standards.')}
    {err && <p className="note" role="alert">{err}</p>}
    {q.trim().length >= 3 && !err && <section className="sets"><h3>Shared by the community</h3>{!found ? <p className="hint">Searching</p> : others.length ? <><div className="setgrid">{others.map(i => <button type="button" key={i.id} onClick={() => store.setUi({ openSet: i.id })}><span className="pic">{itemThumb(i, ONLINE) && <img src={itemThumb(i, ONLINE)!} alt="" loading="lazy" />}</span><b>{i.title}</b><small>{i.owner}</small></button>)}</div>{found.total > 24 && <p className="hint">Showing the closest 24 of {found.total.toLocaleString('en')}.</p>}</> : <p className="hint">No other public styles match “{found.q}”.</p>}</section>}</>;
}
function SetView({ id, geom }: { id: string; geom: Geom }) {
  const s = useStore(); const [set, setSet] = useState<StyleSet | undefined>(setById(id)); const [data, setData] = useState<OpenSet | null>(null); const [err, setErr] = useState(''); const [part, setPart] = useState(0); const [q, setQ] = useState(''); const [again, setAgain] = useState(0); const layer = s.layer!;
  useEffect(() => { const c = new AbortController(); setErr(''); setData(null); (async () => { const x = setById(id) ?? await setFromItem(id); if (c.signal.aborted) return; setSet(x); const d = await openSet(x, p => !c.signal.aborted && setPart(p), c.signal); if (!c.signal.aborted) setData(d); })().catch(e => { if (!c.signal.aborted) setErr(e?.message ?? 'This style could not be opened.'); }); return () => c.abort(); }, [id, again]);
  const count = (g: Geom) => data?.entries.filter(e => e.geom === g).length ?? 0; const mine = useMemo(() => data?.entries.filter(e => e.geom === geom) ?? [], [data, geom]); const list = mine.filter(e => matches(q, e.name, e.tags, e.category));
  const card = (e: Entry): Card => ({ id: e.id, name: e.name, geom: e.geom, thumb: e.thumb, look: e.load }); const cards = useMemo(() => list.map(card), [data, q, geom]);
  const pick = async (c: Card) => { const e = data!.entries.find(x => x.id === c.id)!; try { const b = await e.load(); if (store.layer?.geom !== b.geom) return; store.useLook(b, { ...originOf(set!, e.name), id: c.id }); b.notes.forEach(n => store.toast(n)); } catch (x: any) { store.toast(`${e.name}: ${x.message}`, 'error'); } };
  return <><div className="gallery-top"><button type="button" className="back" onClick={() => store.setUi({ openSet: null })}>← All style sets</button><h2>{set?.title ?? 'Style'}</h2>
    {set && <p className="hint">By {set.author}. {LICENCE[set.licence].text} <a href={itemPage(set.id)} target="_blank" rel="noreferrer">Item page <Icon n="link" s={13} /></a></p>}
    {data && mine.length > 8 && <Find label={`Search ${mine.length} ${WORD[geom][0]} symbols`} value={q} onChange={setQ} />}</div>
    {err ? <div className="note" role="alert"><p>{err}</p>{(set?.mb ?? 0) <= MAX_MB && !set?.proOnly && <button type="button" onClick={() => setAgain(again + 1)}>Try again</button>}</div> : !data ? <p className="empty" role="status">{set?.mb && set.mb > 5 ? `Loading ${set.mb} MB, ${Math.round(part * 100)}%` : 'Loading symbols'}</p>
      : !mine.length ? <p className="empty">This set has no {WORD[geom][0]} symbols. It has {(['point', 'line', 'polygon'] as Geom[]).filter(count).map(g => `${count(g)} for ${WORD[g][1]}`).join(' and ')}. Select a layer of that kind to use them.</p>
      : list.length ? <Cards key={geom + q} cards={cards} current={layer.style.origin?.id} onPick={pick} /> : <p className="empty">Nothing in this set matches “{q}”.</p>}
    {data?.skipped && <p className="credit">{data.skipped}</p>}</>;
}

/* ---------- My styles ---------- */
export function MyStyles() {
  const s = useStore(); const layer = s.layer!; useSyncExternalStore(library.subscribe, library.snapshot); const file = useRef<HTMLInputElement>(null); const [q, setQ] = useState(''); useEffect(() => { library.load(); }, []);
  const all = library.items; const fit = all.filter(x => x.geom === layer.geom && matches(q, x.name, x.set, x.tags)); const sets = [...new Set(fit.map(x => x.set))]; const other = all.length - all.filter(x => x.geom === layer.geom).length;
  const card = (x: SavedStyle): Card => ({ id: x.id, name: x.name, geom: x.geom, look: async () => x.look }); const pick = (c: Card) => { const x = all.find(y => y.id === c.id)!; store.useLook(x.look, { ...x.origin, id: x.id }); x.notes?.forEach(n => store.toast(n)); };
  const keep = async () => { const st = layer.style; const name = st.origin?.name ?? layer.name; const ok = await library.add([{ name, geom: layer.geom, set: 'Saved in the studio', tags: '', look: structuredClone({ stack: st.stack, main: st.main, accent: st.accent, effects: st.effects, blend: st.blend, mask: st.mask, scale: st.scale, opacity: st.opacity }), origin: st.origin ?? { name, set: 'Saved in the studio' } }]); store.toast(ok ? `Saved as "${name}" in this browser.` : 'Saved until you close this page. The browser would not store it.'); };
  const drop = (set: string) => { const ids = all.filter(x => x.set === set).map(x => x.id); if (confirm(`Remove ${ids.length} style${ids.length > 1 ? 's' : ''} from "${set}"? This cannot be undone.`)) library.remove(ids); };
  return <><div className="gallery-top"><div className="actions"><button type="button" className="primary" disabled={!!s.ui.busy} onClick={() => file.current?.click()}><Icon n="plus" s={15} /> {s.ui.busy || 'Add style file'}</button><button type="button" onClick={keep}>Save current style</button></div>
    <input ref={file} type="file" multiple hidden accept=".stylx,.lyrx,.mapx,.json" onChange={e => { store.openFiles([...(e.target.files ?? [])]); e.target.value = ''; }} /><p className="hint">ArcGIS Pro styles (.stylx), layer files (.lyrx) and saved looks. They stay in this browser and are not uploaded.</p>{all.length > 8 && <Find label="Search my styles" value={q} onChange={setQ} />}</div>
    {!library.ready ? <p className="empty">Opening your styles</p> : !fit.length ? <p className="empty">{all.length ? q ? `No ${WORD[layer.geom][0]} style matches “${q}”.` : `Your ${other} saved style${other > 1 ? 's' : ''} suit other kinds of layer. Select one to see them.` : 'Nothing here yet. Add a style file, or save the style you are working on.'}</p>
      : sets.map((x): ReactNode => <section key={x} className="myset"><header><h3>{x}</h3><button type="button" onClick={() => drop(x)}>Remove</button></header><Cards key={layer.geom + q} cards={fit.filter(y => y.set === x).map(card)} current={layer.style.origin?.id} onPick={pick} /></section>)}
    {fit.length > 0 && other > 0 && !q && <p className="credit">{other} more suit other kinds of layer.</p>}</>;
}
