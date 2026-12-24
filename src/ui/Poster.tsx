import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as RPointer } from 'react';
import { download, slug } from '../export/export';
import { boundsOf, Engine } from '../map/engine';
import { drawLettering, LAYOUTS, loadFaces, type Layout, type Words } from '../poster/letter';
import { CITIES, findPlaces, parseCoords, type Place } from '../poster/places';
import { withDpi } from '../poster/png';
import { clampKm, coordText, CREDIT, detailKm, MAX_KM, MIN_KM, pageById, PAGES, posterLayer, scaleFor, sheetSize, shift, streetStyle, themeById, THEMES, TILES, type Show, type Spot, type Theme } from '../poster/poster';
import { Icon, Section, Select, Slider, Toggle } from './bits';
import { store, useStore } from './store';

interface Poster { theme: string; page: string; layout: Layout; city: string; line: string; local: string; showLocal: boolean; showCoords: boolean; lat: number; lon: number; km: number; show: Show; hidden: string[] }
const start = CITIES[0];
/** Kept while the page is open, so leaving the poster and coming back changes nothing. */
let kept: Poster = { theme: 'gulf-night', page: 'a4', layout: 'centre', city: start.name, line: start.area, local: start.local ?? '', showLocal: false, showCoords: true, lat: start.lat, lon: start.lon, km: start.km, show: { parks: true, buildings: false, rail: false, paths: false }, hidden: [] };

/** A small street plan in the theme's colours. */
const ThemeChip = ({ t }: { t: Theme }) => <svg viewBox="0 0 60 78" aria-hidden="true"><path fill={t.bg} d="M0 0h60v78H0z" /><path fill={t.water} d="M0 0h26c-2 14-12 18-12 34S6 56 0 60z" /><path fill={t.park} d="m36 40 14 5-4 12-14-5z" /><g fill="none" strokeLinecap="round"><path stroke={t.roads[3]} strokeWidth=".8" d="M28 6l30 12M25 15l33 13M21 25l37 14M18 36l40 15M16 47l40 15M34 2 18 52M46 4 28 62M57 10 40 64" /><path stroke={t.roads[2]} strokeWidth="1.3" d="M23 20l37 14M50 0 32 64" /><path stroke={t.roads[1]} strokeWidth="1.8" d="M17 41l43 17M40 0 22 60" /><path stroke={t.roads[0]} strokeWidth="2.6" d="M60 2C44 12 34 34 8 64" /></g><path fill={t.bg} opacity=".9" d="M0 60h60v18H0z" /><path stroke={t.text} strokeWidth="2.4" d="M17 67h26" /><path stroke={t.text} strokeWidth="1" d="M23 72h14" /></svg>;

export function PosterStudio({ onAdd }: { onAdd: () => void }) {
  const s = useStore(); const [p, setP] = useState(kept); const set = (q: Partial<Poster>) => setP(o => (kept = { ...o, ...q }));
  const [engine, setEngine] = useState<Engine | null>(null), [tiles, setTiles] = useState<string[] | null>(null), [error, setError] = useState(''), [drawing, setDrawing] = useState(false), [saving, setSaving] = useState(false), [sheet, setSheet] = useState(true);
  const stage = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), words = useRef<HTMLCanvasElement>(null), hands = useRef(new Map<number, { x: number; y: number }>()); const [room, setRoom] = useState({ w: 0, h: 0 }); const [faces, setFaces] = useState(false);
  const page = pageById(p.page), theme = themeById(p.theme);
  // Phones have very dense screens and little memory, so their hidden page is smaller.
  const size = useMemo(() => sheetSize(page, innerWidth < 700 || devicePixelRatio > 2.5 ? 0.7 : 1), [page]); const fit = Math.min(1, room.w / size.w, room.h / size.h) || 0.1;
  const layers = s.project.layers.filter(l => l.visible && !p.hidden.includes(l.id)); const enlarge = Math.max(size.w, size.h) / 800;
  const credit = [CREDIT, ...new Set(layers.flatMap(l => [l.attribution ?? '', l.style.origin?.author ? `Style: ${l.style.origin.set ?? l.style.origin.name} by ${l.style.origin.author}` : ''])), 'Powered by Esri'].filter(Boolean).join('  |  ');
  const text: Words = { layout: p.layout, city: p.city, line: p.line, local: p.showLocal ? p.local : '', coords: p.showCoords ? coordText(p.lat, p.lon) : '', credit };

  const streets = () => { setError(''); fetch(TILES, { signal: AbortSignal.timeout(20000) }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { if (!Array.isArray(j.tiles) || !j.tiles.every((t: any) => typeof t === 'string' && t.startsWith('https://'))) throw 0; setTiles(j.tiles); }).catch(() => setError('The street map did not load. Check your connection and try again.')); };
  useEffect(() => { let dead = false, e: Engine | undefined; streets(); loadFaces().then(() => !dead && setFaces(true));
    Engine.create(box.current!, store.getData, { interactive: false }).then(x => { if (dead) { x.destroy(); return; } e = x; x.view.watch('updating', (u: boolean) => setDrawing(u)); setEngine(x); }).catch(x => setError(x?.message ?? String(x)));
    const o = new ResizeObserver(([r]) => setRoom({ w: r.contentRect.width, h: r.contentRect.height })); o.observe(stage.current!); return () => { dead = true; o.disconnect(); e?.destroy(); }; }, []);
  useEffect(() => { if (engine && tiles) engine.setBase(streetStyle(theme, tiles, size.w > size.h ? size.w * 0.707 : size.w, p.show), theme.bg).catch(() => setError('The street map could not be drawn. Try again.')); }, [engine, tiles, theme, size, p.show]);
  useEffect(() => { if (engine && tiles) try { engine.sync({ ...s.project, layers: layers.map(l => posterLayer(l, enlarge)) }); } catch (e: any) { store.toast(`Your layers could not be drawn: ${e?.message ?? e}`, 'error'); } }, [engine, tiles, s.project, p.hidden, enlarge]);
  useEffect(() => { if (!engine) return; let on = true; (async () => { for (let i = 0; on && i < 60 && Math.abs(engine.view.width - size.w) > 2; i++) await new Promise(r => setTimeout(r, 30)); if (on) engine.view.goTo({ center: [p.lon, p.lat], scale: scaleFor(p.km, size.w, p.lat) }, { animate: false }).catch(() => {}); })(); return () => { on = false; }; }, [engine, size, p.lat, p.lon, p.km]);
  useEffect(() => { const c = words.current!; const d = Math.min(2, devicePixelRatio || 1); c.width = Math.max(1, Math.round(size.w * fit * d)); c.height = Math.max(1, Math.round(size.h * fit * d)); drawLettering(c.getContext('2d')!, c.width, c.height, theme, text); }, [size, fit, theme, faces, JSON.stringify(text)]);

  /** Moves and zooms by hand, because the map itself sits on a page that is shown scaled down. `at` is in page pixels. */
  const move = (from: Spot, to: Spot, zoom = 1) => setP(o => (kept = { ...o, ...shift(o, size, from, to, zoom) }));
  const spot = (e: { clientX: number; clientY: number }) => { const r = words.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h }; };
  const down = (e: RPointer) => { (e.target as Element).setPointerCapture(e.pointerId); hands.current.set(e.pointerId, spot(e)); };
  const drag = (e: RPointer) => { const h = hands.current, was = h.get(e.pointerId); if (!was) return; const now = spot(e); const other = [...h].find(([id]) => id !== e.pointerId)?.[1];
    if (other) { const mid = (q: typeof now) => ({ x: (q.x + other.x) / 2, y: (q.y + other.y) / 2 }), far = (q: typeof now) => Math.max(20, Math.hypot(q.x - other.x, q.y - other.y)); move(mid(was), mid(now), far(now) / far(was)); } else move(was, now); h.set(e.pointerId, now); };
  const up = (e: RPointer) => { hands.current.delete(e.pointerId); };
  const mover = useRef(move); mover.current = move; const spotter = useRef(spot); spotter.current = spot;
  useEffect(() => { const c = words.current!; const wheel = (e: WheelEvent) => { e.preventDefault(); const at = spotter.current(e); mover.current(at, at, Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0018)); }; c.addEventListener('wheel', wheel, { passive: false }); return () => c.removeEventListener('wheel', wheel); }, []);
  const mid = { x: size.w / 2, y: size.h / 2 }; const keys = (e: React.KeyboardEvent) => { const d = size.w / 14; const by = ({ ArrowLeft: [d, 0], ArrowRight: [-d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] } as Record<string, number[]>)[e.key]; if (by) { e.preventDefault(); move(mid, { x: mid.x + by[0], y: mid.y + by[1] }); } else if (e.key === '+' || e.key === '=') move(mid, mid, 1.2); else if (e.key === '-') move(mid, mid, 1 / 1.2); };

  const go = (c: Place) => set({ city: c.name, line: c.area, local: c.local ?? '', showLocal: p.showLocal && !!c.local, lat: c.lat, lon: c.lon, km: c.km, ...(c.walk ? { show: { ...p.show, paths: true } } : {}) });
  const mine = () => { const bs = layers.map(l => store.data.get(l.dataId)!).filter(Boolean).map(boundsOf).filter(b => Number.isFinite(b.xmin)); if (!bs.length) return; const x0 = Math.min(...bs.map(b => b.xmin)), x1 = Math.max(...bs.map(b => b.xmax)), y0 = Math.max(-84, Math.min(...bs.map(b => b.ymin))), y1 = Math.min(84, Math.max(...bs.map(b => b.ymax))), lat = (y0 + y1) / 2;
    const need = Math.max((x1 - x0) * 111.3 * Math.cos((lat * Math.PI) / 180), (y1 - y0) * 111.3 * (size.w / size.h)) * 1.25; if (need > MAX_KM) store.toast(`Your layers are about ${Math.round(need)} km across. A poster shows ${MAX_KM} km at most, so this is their centre.`); set({ lat, lon: (x0 + x1) / 2, km: clampKm(need), ...(p.city === start.name && Math.hypot(lat - start.lat, (x0 + x1) / 2 - start.lon) > 1 ? { city: s.project.title, line: '', local: '', showLocal: false } : {}) }); };

  const save = async () => { if (!engine) return; setSaving(true); try {
    const ready = await engine.idle(20000); await loadFaces(); const shot = await engine.screenshot({ width: page.w, height: page.h, format: 'png' }); const im = new Image(); im.src = shot.dataUrl; await im.decode().catch(() => { throw new Error('This size is too large for your browser. Try a smaller one.'); });
    const c = document.createElement('canvas'); c.width = page.w; c.height = page.h; const g = c.getContext('2d')!; g.fillStyle = theme.bg; g.fillRect(0, 0, page.w, page.h); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, page.w, page.h); drawLettering(g, page.w, page.h, theme, text);
    const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (!b) throw new Error('This size is too large for your browser. Try a smaller one.');
    const file = page.dpi ? new Blob([withDpi(new Uint8Array(await b.arrayBuffer()), page.dpi) as any], { type: 'image/png' }) : b; download(`${slug(p.city)}-${theme.id}-${page.id}.png`, file);
    store.toast(!ready ? 'Poster downloaded, but some streets were still loading. Check it, and download again if any are missing.' : im.naturalWidth < page.w * 0.95 ? 'Poster downloaded. Your graphics card drew the map smaller than this page, so it may look a little soft.' : 'Poster downloaded.'); }
    catch (e: any) { store.toast(e?.message ?? 'The poster could not be saved.', 'error'); } finally { setSaving(false); } };
  const wide = p.km > detailKm(size.w, p.lat) * 1.001;
  const back = () => { store.pendingZoom = store.project.layers.length > 0; store.setUi({ poster: false }); };

  return <div className="studio poster">
    <header className="top"><button type="button" onClick={back}>← {s.ui.started ? 'Map studio' : 'Start page'}</button><span className="mark">City poster</span><div className="tools"><button type="button" className="primary" disabled={!engine || !tiles || saving} onClick={save}><Icon n="export" s={16} /> {saving ? 'Drawing' : 'Download'}</button></div></header>
    <div className="stage"><div ref={stage} className="room"><div className="sheet" style={{ width: size.w * fit, height: size.h * fit, background: theme.bg }}>
      <div ref={box} className="bigpage" style={{ width: size.w, height: size.h, transform: `scale(${fit})` }} />
      <canvas ref={words} tabIndex={0} role="application" aria-label={`Poster of ${p.city || 'the chosen place'}. Drag to move, scroll to zoom, or use the arrow, plus and minus keys.`} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} />
    </div></div>
      {error ? <p className="status" role="alert">{error} <button type="button" onClick={streets}>Try again</button></p> : (!engine || !tiles) ? <p className="status">Loading the streets</p> : drawing && <p className="status small">Drawing</p>}</div>
    <aside className={`panel ${sheet ? '' : 'closed'}`} aria-label="Poster settings"><button type="button" className="grab" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>{sheet ? 'Hide settings' : 'Show settings'}</button><div className="scroll">
      <PlaceFinder onPick={go} onCoords={c => set({ lat: c.lat, lon: c.lon })} current={p.city} />
      <Section title="Colours"><div className="themes">{THEMES.map(t => <button key={t.id} type="button" aria-pressed={p.theme === t.id} onClick={() => set({ theme: t.id })}><ThemeChip t={t} /><span>{t.name}</span></button>)}</div></Section>
      <Section title="Lettering"><div className="sources" role="group" aria-label="Layout">{LAYOUTS.map(l => <button key={l.id} type="button" aria-pressed={p.layout === l.id} onClick={() => set({ layout: l.id })}>{l.name}</button>)}</div>
        <Line label="Name" value={p.city} onChange={city => set({ city })} /><Line label="Second line" value={p.line} onChange={line => set({ line })} /><Line label="Other language" value={p.local} onChange={local => set({ local, showLocal: !!local.trim() })} placeholder="دبي, 東京, …" />
        <Toggle label="Show the other language" value={p.showLocal} onChange={showLocal => set({ showLocal })} /><Toggle label="Show coordinates" value={p.showCoords} onChange={showCoords => set({ showCoords })} /></Section>
      <Section title="Map"><Slider label="Width" value={+p.km.toFixed(1)} min={MIN_KM} max={MAX_KM} step={0.5} unit="km" onChange={km => set({ km: clampKm(km) })} />{wide && <p className="hint">Side streets show up to about {Math.floor(detailKm(size.w, p.lat))} km here. Wider posters keep the main roads only.</p>}
        <Toggle label="Parks and green areas" value={p.show.parks} onChange={parks => set({ show: { ...p.show, parks } })} /><Toggle label="Railways" value={p.show.rail} onChange={rail => set({ show: { ...p.show, rail } })} /><Toggle label="Footpaths, when close" value={p.show.paths} onChange={paths => set({ show: { ...p.show, paths } })} /><Toggle label="Buildings, when close" value={p.show.buildings} onChange={buildings => set({ show: { ...p.show, buildings } })} /></Section>
      <Section title="Your layers" aside={<button type="button" onClick={onAdd}>Add layer</button>}>{s.project.layers.length ? <>{s.project.layers.map(l => <Toggle key={l.id} label={l.name} value={l.visible && !p.hidden.includes(l.id)} onChange={v => { if (v && !l.visible) store.updateLayer(l.id, x => ({ ...x, visible: true })); set({ hidden: v ? p.hidden.filter(h => h !== l.id) : [...p.hidden, l.id] }); }} />)}<div className="actions"><button type="button" disabled={!layers.length} onClick={mine}>Centre on my layers</button></div><p className="hint">Change how they look in the map studio.</p></> : <p className="hint">Put a route, sites or areas on top of the streets, in any studio style.</p>}</Section>
      <Section title="Size"><Select label="Page" value={p.page} options={PAGES.map(q => ({ id: q.id, name: q.name }))} onChange={v => set({ page: v })} /><p className="hint">{page.w} × {page.h} pixels{page.dpi ? `, ${page.dpi} DPI` : ''}</p></Section>
      <p className="credit">Streets from <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>, © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>, data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>. Place search by <a href="https://nominatim.org" target="_blank" rel="noreferrer">Nominatim</a>. Drawn with the ArcGIS Maps SDK, powered by Esri. Idea inspired by <a href="https://github.com/originalankur/maptoposter" target="_blank" rel="noreferrer">maptoposter</a>. Keep the credit line when you share a poster.</p>
    </div></aside></div>;
}

const Line = ({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) => <label className="row"><span>{label}</span><input type="text" dir="auto" maxLength={60} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} /></label>;

function PlaceFinder({ onPick, onCoords, current }: { onPick: (p: Place) => void; onCoords: (c: { lat: number; lon: number }) => void; current: string }) {
  const [q, setQ] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [found, setFound] = useState<{ place: Place; note: string }[]>([]); const run = useRef(0);
  const find = async (e: FormEvent) => { e.preventDefault(); if (!q.trim() || busy) return; const id = ++run.current; setNote(''); setFound([]); const c = parseCoords(q); if (c) { onCoords(c); setNote('Centred on those coordinates. Type the name you want under Lettering.'); return; }
    setBusy(true); try { const r = await findPlaces(q); if (run.current !== id) return; if (r.length === 1) onPick(r[0].place); else if (r.length) setFound(r); else setNote(`No place called "${q.trim()}" was found. Try adding the country.`); } catch (x: any) { setNote(x?.message ?? 'The search failed.'); } finally { setBusy(false); } };
  return <Section title="Place"><form className="searchrow" onSubmit={find}><input type="search" aria-label="City or coordinates" placeholder="City, or 25.2, 55.27" value={q} onChange={e => setQ(e.target.value)} /><button type="submit" disabled={busy || !q.trim()}>{busy ? 'Finding' : 'Find'}</button></form>
    <div role="status">{note && <p className="hint">{note}</p>}</div>
    {found.length > 0 && <ul className="found">{found.map((f, i) => <li key={i}><button type="button" onClick={() => { onPick(f.place); setFound([]); }}><b>{f.place.name}</b><small>{f.note}</small></button></li>)}</ul>}
    <div className="chips">{CITIES.map(c => <button key={c.name} type="button" aria-pressed={current === c.name} onClick={() => { run.current++; setFound([]); setNote(''); onPick(c); }}>{c.name}</button>)}</div></Section>;
}
