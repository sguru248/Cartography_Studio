/** The page every kind of map art shares: place, lettering, size, moving by hand and saving. Each kind draws its own map on it. */
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as RPointer, type ReactNode } from 'react';
import { download, slug } from '../../export/export';
import { drawLettering, LAYOUTS, loadFaces, type Layout, type Words } from '../../poster/letter';
import { findPlaces, parseCoords, type Place } from '../../poster/places';
import { withDpi } from '../../poster/png';
import { coordText, pageById, PAGES, THEMES, type Page, type Spot, type Theme } from '../../poster/poster';
import { Icon, Section, Select, Toggle } from '../bits';
import { store, useStore } from '../store';

export type Kind = 'city' | 'ridges' | 'rivers' | 'people';
export const KINDS: { id: Kind; name: string }[] = [{ id: 'city', name: 'City streets' }, { id: 'ridges', name: 'Ridgelines' }, { id: 'rivers', name: 'Rivers' }, { id: 'people', name: '3D population' }];
export interface Common { theme: string; page: string; layout: Layout; city: string; line: string; local: string; showLocal: boolean; showCoords: boolean; lat: number; lon: number; km: number }
export const named = (c: Place) => ({ city: c.name, line: c.area === c.name ? '' : c.area, local: c.local ?? '' });
type Size = { w: number; h: number };

interface Props<T extends Common> {
  p: T; set: (q: Partial<T>) => void; theme: Theme; credit: string; size: Size; maxFit?: number;
  /** The new place and width after a drag or zoom. */
  move: (o: T, from: Spot, to: Spot, zoom: number) => Partial<T>;
  /** The map on screen. `fit` is how much the page is scaled down. */
  map: (fit: number) => ReactNode;
  /** Gets the map ready for the file, then gives back how to draw it and a message for the person. */
  paint: (page: Page) => Promise<{ draw: (g: CanvasRenderingContext2D) => void; said: string }>;
  ready: boolean; status: ReactNode; places: Place[]; hint: string; onPick: (c: Place) => void; plainWords?: boolean; onAbout: string;
  /** Maps made of many lines save several times faster without the graphics card. */
  lines?: boolean;
  /** A click or tap that did not move the map. */
  onTap?: (at: Spot) => void;
  /** Sections between the lettering and the page size. */
  children: ReactNode; chip: (t: Theme) => ReactNode; foot: ReactNode;
}

export function ArtFrame<T extends Common>({ p, set, theme, credit, size, maxFit = 1, move: moved, map, paint, ready, status, places, hint, onPick, plainWords, onAbout, onTap, lines, children, chip, foot }: Props<T>) {
  const s = useStore(); const [saving, setSaving] = useState(false), [sheet, setSheet] = useState(true); const latest = useRef(p); latest.current = p;
  const stage = useRef<HTMLDivElement>(null), words = useRef<HTMLCanvasElement>(null), hands = useRef(new Map<number, { x: number; y: number }>()); const [room, setRoom] = useState({ w: 0, h: 0 }); const [faces, setFaces] = useState(false);
  const page = pageById(p.page); const fit = Math.min(maxFit, room.w / size.w, room.h / size.h) || 0.1;
  const text: Words = { layout: p.layout, city: p.city, line: p.line, local: p.showLocal ? p.local : '', coords: p.showCoords ? coordText(p.lat, p.lon) : '', credit, plain: plainWords };
  useEffect(() => { let dead = false; loadFaces().then(() => !dead && setFaces(true)); const o = new ResizeObserver(([r]) => setRoom({ w: r.contentRect.width, h: r.contentRect.height })); o.observe(stage.current!); return () => { dead = true; o.disconnect(); }; }, []);
  useEffect(() => { const c = words.current!; const d = Math.min(2, devicePixelRatio || 1); c.width = Math.max(1, Math.round(size.w * fit * d)); c.height = Math.max(1, Math.round(size.h * fit * d)); drawLettering(c.getContext('2d')!, c.width, c.height, theme, text); }, [size, fit, theme, faces, JSON.stringify(text)]);

  /** Moves and zooms by hand. `at` is in page units. */
  const move = (from: Spot, to: Spot, zoom = 1) => { const q = moved(latest.current, from, to, zoom); latest.current = { ...latest.current, ...q }; set(q); };
  const spot = (e: { clientX: number; clientY: number }) => { const r = words.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h }; };
  const tap = useRef<{ x: number; y: number } | null>(null);
  const down = (e: RPointer) => { (e.target as Element).setPointerCapture(e.pointerId); hands.current.set(e.pointerId, spot(e)); tap.current = hands.current.size === 1 ? { x: e.clientX, y: e.clientY } : null; };
  const drag = (e: RPointer) => { const h = hands.current, was = h.get(e.pointerId); if (!was) return; const now = spot(e); if (tap.current) { if (Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) < 5) return; tap.current = null; } const other = [...h].find(([id]) => id !== e.pointerId)?.[1];
    if (other) { const mid = (q: typeof now) => ({ x: (q.x + other.x) / 2, y: (q.y + other.y) / 2 }), far = (q: typeof now) => Math.max(20, Math.hypot(q.x - other.x, q.y - other.y)); move(mid(was), mid(now), far(now) / far(was)); } else move(was, now); h.set(e.pointerId, now); };
  const up = (e: RPointer) => { hands.current.delete(e.pointerId); if (tap.current && e.type === 'pointerup') onTap?.(spot(e)); tap.current = null; };
  const mover = useRef(move); mover.current = move; const spotter = useRef(spot); spotter.current = spot;
  useEffect(() => { const c = words.current!; const wheel = (e: WheelEvent) => { e.preventDefault(); const at = spotter.current(e); mover.current(at, at, Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0018)); }; c.addEventListener('wheel', wheel, { passive: false }); return () => c.removeEventListener('wheel', wheel); }, []);
  const mid = { x: size.w / 2, y: size.h / 2 }; const keys = (e: React.KeyboardEvent) => { const d = size.w / 14; const by = ({ ArrowLeft: [d, 0], ArrowRight: [-d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] } as Record<string, number[]>)[e.key]; if (by) { e.preventDefault(); move(mid, { x: mid.x + by[0], y: mid.y + by[1] }); } else if (e.key === '+' || e.key === '=') move(mid, mid, 1.2); else if (e.key === '-') move(mid, mid, 1 / 1.2); };

  const save = async () => { setSaving(true); try {
    // The page is made last: a browser may drop a large canvas that waits for a map to load.
    const { draw, said } = await paint(page); await loadFaces(); const c = document.createElement('canvas'); c.width = page.w; c.height = page.h; const g = c.getContext('2d', { willReadFrequently: !!lines })!; g.fillStyle = theme.bg; g.fillRect(0, 0, page.w, page.h); g.imageSmoothingQuality = 'high';
    draw(g); drawLettering(g, page.w, page.h, theme, text);
    if (g.getImageData(page.w >> 1, 0, 1, 1).data[3] < 255) throw new Error('Your browser ran out of graphics memory. Close some tabs, or try a smaller size.');
    const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (!b) throw new Error('This size is too large for your browser. Try a smaller one.');
    const file = page.dpi ? new Blob([withDpi(new Uint8Array(await b.arrayBuffer()), page.dpi) as any], { type: 'image/png' }) : b; download(`${slug(p.city)}-${theme.id}-${page.id}.png`, file);
    store.toast(said); }
    catch (e: any) { store.toast(e?.message ?? 'The poster could not be saved.', 'error'); } finally { setSaving(false); } };
  const back = () => { store.pendingZoom = store.project.layers.length > 0; store.setUi({ poster: false }); };

  return <div className="studio poster">
    <header className="top"><button type="button" onClick={back}>← {s.ui.started ? 'Map studio' : 'Start page'}</button><span className="mark">Map art</span><div className="tools"><button type="button" className="primary" disabled={!ready || saving} onClick={save}><Icon n="export" s={16} /> {saving ? 'Drawing' : 'Download'}</button></div></header>
    <div className="stage"><div ref={stage} className="room"><div className="sheet" style={{ width: size.w * fit, height: size.h * fit, background: theme.bg }}>
      {map(fit)}
      <canvas ref={words} tabIndex={0} role="application" aria-label={`${onAbout} ${p.city || 'the chosen place'}. Drag to move, scroll to zoom, or use the arrow, plus and minus keys.`} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} />
    </div></div>
      {status}</div>
    <aside className={`panel ${sheet ? '' : 'closed'}`} aria-label="Map art settings"><button type="button" className="grab" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>{sheet ? 'Hide settings' : 'Show settings'}</button><div className="scroll">
      <div className="sources" role="group" aria-label="Kind of map">{KINDS.map(k => <button key={k.id} type="button" aria-pressed={s.ui.art === k.id} onClick={() => store.setUi({ art: k.id })}>{k.name}</button>)}</div>
      <PlaceFinder places={places} hint={hint} onPick={onPick} onCoords={c => set({ lat: c.lat, lon: c.lon } as Partial<T>)} current={p.city} />
      <Section title="Colours"><div className="themes">{THEMES.map(t => <button key={t.id} type="button" aria-pressed={p.theme === t.id} onClick={() => set({ theme: t.id } as Partial<T>)}>{chip(t)}<span>{t.name}</span></button>)}</div></Section>
      <Section title="Lettering"><div className="sources" role="group" aria-label="Layout">{LAYOUTS.map(l => <button key={l.id} type="button" aria-pressed={p.layout === l.id} onClick={() => set({ layout: l.id } as Partial<T>)}>{l.name}</button>)}</div>
        <Line label="Name" value={p.city} onChange={city => set({ city } as Partial<T>)} /><Line label="Second line" value={p.line} onChange={line => set({ line } as Partial<T>)} /><Line label="Other language" value={p.local} onChange={local => set({ local, showLocal: !!local.trim() } as Partial<T>)} placeholder="دبي, 東京, …" />
        <Toggle label="Show the other language" value={p.showLocal} onChange={showLocal => set({ showLocal } as Partial<T>)} /><Toggle label="Show coordinates" value={p.showCoords} onChange={showCoords => set({ showCoords } as Partial<T>)} /></Section>
      {children}
      <Section title="Size"><Select label="Page" value={p.page} options={PAGES.map(q => ({ id: q.id, name: q.name }))} onChange={v => set({ page: v } as Partial<T>)} /><p className="hint">{page.w} × {page.h} pixels{page.dpi ? `, ${page.dpi} DPI` : ''}</p></Section>
      <p className="credit">{foot} Place search by <a href="https://nominatim.org" target="_blank" rel="noreferrer">Nominatim</a>. Keep the credit line when you share a poster.</p>
    </div></aside></div>;
}

const Line = ({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) => <label className="row"><span>{label}</span><input type="text" dir="auto" maxLength={60} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} /></label>;

function PlaceFinder({ places, hint, onPick, onCoords, current }: { places: Place[]; hint: string; onPick: (p: Place) => void; onCoords: (c: { lat: number; lon: number }) => void; current: string }) {
  const [q, setQ] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [found, setFound] = useState<{ place: Place; note: string }[]>([]); const run = useRef(0);
  const find = async (e: FormEvent) => { e.preventDefault(); if (!q.trim() || busy) return; const id = ++run.current; setNote(''); setFound([]); const c = parseCoords(q); if (c) { onCoords(c); setNote('Centred on those coordinates. Type the name you want under Lettering.'); return; }
    setBusy(true); try { const r = await findPlaces(q); if (run.current !== id) return; if (r.length === 1) onPick(r[0].place); else if (r.length) setFound(r); else setNote(`No place called "${q.trim()}" was found. Try adding the country.`); } catch (x: any) { setNote(x?.message ?? 'The search failed.'); } finally { setBusy(false); } };
  return <Section title="Place"><form className="searchrow" onSubmit={find}><input type="search" aria-label="Place or coordinates" placeholder={hint} value={q} onChange={e => setQ(e.target.value)} /><button type="submit" disabled={busy || !q.trim()}>{busy ? 'Finding' : 'Find'}</button></form>
    <div role="status">{note && <p className="hint">{note}</p>}</div>
    {found.length > 0 && <ul className="found">{found.map((f, i) => <li key={i}><button type="button" onClick={() => { onPick(f.place); setFound([]); }}><b>{f.place.name}</b><small>{f.note}</small></button></li>)}</ul>}
    <div className="chips">{places.map(c => <button key={c.name} type="button" aria-pressed={current === c.name} onClick={() => { run.current++; setFound([]); setNote(''); onPick(c); }}>{c.name}</button>)}</div></Section>;
}
