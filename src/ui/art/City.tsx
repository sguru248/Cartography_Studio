import { useEffect, useMemo, useRef, useState } from 'react';
import { boundsOf, Engine } from '../../map/engine';
import { CITIES, type Place } from '../../poster/places';
import { clampKm, CREDIT, detailKm, MAX_KM, MIN_KM, pageById, posterLayer, scaleFor, sheetSize, shift, streetStyle, themeById, TILES, type Show, type Theme } from '../../poster/poster';
import { Section, Slider, Toggle } from '../bits';
import { store, useStore } from '../store';
import { ArtFrame, type Common } from './Frame';

interface Poster extends Common { show: Show; hidden: string[] }
const start = CITIES[0];
/** Kept while the page is open, so leaving the poster and coming back changes nothing. */
let kept: Poster = { theme: 'gulf-night', page: 'a4', layout: 'centre', city: start.name, line: start.area, local: start.local ?? '', showLocal: false, showCoords: true, lat: start.lat, lon: start.lon, km: start.km, show: { parks: true, buildings: false, rail: false, paths: false }, hidden: [] };

/** A small street plan in the theme's colours. */
const ThemeChip = ({ t }: { t: Theme }) => <svg viewBox="0 0 60 78" aria-hidden="true"><path fill={t.bg} d="M0 0h60v78H0z" /><path fill={t.water} d="M0 0h26c-2 14-12 18-12 34S6 56 0 60z" /><path fill={t.park} d="m36 40 14 5-4 12-14-5z" /><g fill="none" strokeLinecap="round"><path stroke={t.roads[3]} strokeWidth=".8" d="M28 6l30 12M25 15l33 13M21 25l37 14M18 36l40 15M16 47l40 15M34 2 18 52M46 4 28 62M57 10 40 64" /><path stroke={t.roads[2]} strokeWidth="1.3" d="M23 20l37 14M50 0 32 64" /><path stroke={t.roads[1]} strokeWidth="1.8" d="M17 41l43 17M40 0 22 60" /><path stroke={t.roads[0]} strokeWidth="2.6" d="M60 2C44 12 34 34 8 64" /></g><path fill={t.bg} opacity=".9" d="M0 60h60v18H0z" /><path stroke={t.text} strokeWidth="2.4" d="M17 67h26" /><path stroke={t.text} strokeWidth="1" d="M23 72h14" /></svg>;
export function CityArt({ onAdd }: { onAdd: () => void }) {
  const s = useStore(); const [p, setP] = useState(kept); const set = (q: Partial<Poster>) => setP(o => (kept = { ...o, ...q }));
  const [engine, setEngine] = useState<Engine | null>(null), [tiles, setTiles] = useState<string[] | null>(null), [error, setError] = useState(''), [drawing, setDrawing] = useState(false); const box = useRef<HTMLDivElement>(null);
  const page = pageById(p.page), theme = themeById(p.theme);
  // Phones have very dense screens and little memory, so their hidden page is smaller.
  const size = useMemo(() => sheetSize(page, innerWidth < 700 || devicePixelRatio > 2.5 ? 0.7 : 1), [page]);
  // A ready-made width can be too wide for a phone's smaller page to hold side streets.
  const streetKm = (km: number, lat: number) => Math.max(MIN_KM, Math.min(km, Math.floor(detailKm(size.w, lat)))); useEffect(() => { if (p.lat === start.lat && p.lon === start.lon && p.km === start.km) set({ km: streetKm(p.km, p.lat) }); }, []);
  const layers = s.project.layers.filter(l => l.visible && !p.hidden.includes(l.id)); const enlarge = Math.max(size.w, size.h) / 800;
  const credit = [CREDIT, ...new Set(layers.flatMap(l => [l.attribution ?? '', l.style.origin?.author ? `Style: ${l.style.origin.set ?? l.style.origin.name} by ${l.style.origin.author}` : ''])), 'Powered by Esri'].filter(Boolean).join('  |  ');

  const streets = () => { setError(''); fetch(TILES, { signal: AbortSignal.timeout(20000) }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { if (!Array.isArray(j.tiles) || !j.tiles.every((t: any) => typeof t === 'string' && t.startsWith('https://'))) throw 0; setTiles(j.tiles); }).catch(() => setError('The street map did not load. Check your connection and try again.')); };
  useEffect(() => { let dead = false, e: Engine | undefined; streets();
    Engine.create(box.current!, store.getData, { interactive: false }).then(x => { if (dead) { x.destroy(); return; } e = x; x.view.watch('updating', (u: boolean) => setDrawing(u)); setEngine(x); }).catch(x => setError(x?.message ?? String(x)));
    return () => { dead = true; e?.destroy(); }; }, []);
  useEffect(() => { if (engine && tiles) engine.setBase(streetStyle(theme, tiles, size.w > size.h ? size.w * 0.707 : size.w, p.show), theme.bg).catch(() => setError('The street map could not be drawn. Try again.')); }, [engine, tiles, theme, size, p.show]);
  useEffect(() => { if (engine && tiles) try { engine.sync({ ...s.project, layers: layers.map(l => posterLayer(l, enlarge)) }); } catch (e: any) { store.toast(`Your layers could not be drawn: ${e?.message ?? e}`, 'error'); } }, [engine, tiles, s.project, p.hidden, enlarge]);
  useEffect(() => { if (!engine) return; let on = true; (async () => { for (let i = 0; on && i < 60 && Math.abs(engine.view.width - size.w) > 2; i++) await new Promise(r => setTimeout(r, 30)); if (on) engine.view.goTo({ center: [p.lon, p.lat], scale: scaleFor(p.km, size.w, p.lat) }, { animate: false }).catch(() => {}); })(); return () => { on = false; }; }, [engine, size, p.lat, p.lon, p.km]);

  const go = (c: Place) => set({ city: c.name, line: c.area, local: c.local ?? '', showLocal: p.showLocal && !!c.local, lat: c.lat, lon: c.lon, km: streetKm(c.km, c.lat), ...(c.walk ? { show: { ...p.show, paths: true } } : {}) });
  const mine = () => { const bs = layers.map(l => store.data.get(l.dataId)!).filter(Boolean).map(boundsOf).filter(b => Number.isFinite(b.xmin)); if (!bs.length) return; const x0 = Math.min(...bs.map(b => b.xmin)), x1 = Math.max(...bs.map(b => b.xmax)), y0 = Math.max(-84, Math.min(...bs.map(b => b.ymin))), y1 = Math.min(84, Math.max(...bs.map(b => b.ymax))), lat = (y0 + y1) / 2;
    const need = Math.max((x1 - x0) * 111.3 * Math.cos((lat * Math.PI) / 180), (y1 - y0) * 111.3 * (size.w / size.h)) * 1.25; if (need > MAX_KM) store.toast(`Your layers are about ${Math.round(need)} km across. A poster shows ${MAX_KM} km at most, so this is their centre.`); set({ lat, lon: (x0 + x1) / 2, km: clampKm(need), ...(p.city === start.name && Math.hypot(lat - start.lat, (x0 + x1) / 2 - start.lon) > 1 ? { city: s.project.title, line: '', local: '', showLocal: false } : {}) }); };
  const wide = p.km > detailKm(size.w, p.lat) * 1.001;

  return <ArtFrame p={p} set={set} theme={theme} credit={credit} size={size} move={(o, from, to, zoom) => shift(o, size, from, to, zoom)} ready={!!engine && !!tiles} places={CITIES} hint="City, or 25.2, 55.27" onPick={go} onAbout="Poster of" chip={t => <ThemeChip t={t} />}
    map={fit => <div ref={box} className="bigpage" style={{ width: size.w, height: size.h, transform: `scale(${fit})` }} />}
    paint={async pg => { const ready = await engine!.idle(20000); const shot = await engine!.screenshot({ width: pg.w, height: pg.h, format: 'png' }); const im = new Image(); im.src = shot.dataUrl; await im.decode().catch(() => { throw new Error('This size is too large for your browser. Try a smaller one.'); });
      return { draw: g => g.drawImage(im, 0, 0, pg.w, pg.h), said: !ready ? 'Poster downloaded, but some streets were still loading. Check it, and download again if any are missing.' : im.naturalWidth < pg.w * 0.95 ? 'Poster downloaded. Your graphics card drew the map smaller than this page, so it may look a little soft.' : 'Poster downloaded.' }; }}
    status={error ? <p className="status" role="alert">{error} <button type="button" onClick={streets}>Try again</button></p> : (!engine || !tiles) ? <p className="status">Loading the streets</p> : drawing && <p className="status small">Drawing</p>}
    foot={<>Streets from <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>, © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>, data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>. Drawn with the ArcGIS Maps SDK, powered by Esri. Idea inspired by <a href="https://github.com/originalankur/maptoposter" target="_blank" rel="noreferrer">maptoposter</a>.</>}>
      <Section title="Map"><Slider label="Width" value={+p.km.toFixed(1)} min={MIN_KM} max={MAX_KM} step={0.5} unit="km" onChange={km => set({ km: clampKm(km) })} />{wide && <p className="hint">Side streets show up to about {Math.floor(detailKm(size.w, p.lat))} km here. Wider posters keep the main roads only.</p>}
        <Toggle label="Parks and green areas" value={p.show.parks} onChange={parks => set({ show: { ...p.show, parks } })} /><Toggle label="Railways" value={p.show.rail} onChange={rail => set({ show: { ...p.show, rail } })} /><Toggle label="Footpaths, when close" value={p.show.paths} onChange={paths => set({ show: { ...p.show, paths } })} /><Toggle label="Buildings, when close" value={p.show.buildings} onChange={buildings => set({ show: { ...p.show, buildings } })} /></Section>
      <Section title="Your layers" aside={<button type="button" onClick={onAdd}>Add layer</button>}>{s.project.layers.length ? <>{s.project.layers.map(l => <Toggle key={l.id} label={l.name} value={l.visible && !p.hidden.includes(l.id)} onChange={v => { if (v && !l.visible) store.updateLayer(l.id, x => ({ ...x, visible: true })); set({ hidden: v ? p.hidden.filter(h => h !== l.id) : [...p.hidden, l.id] }); }} />)}<div className="actions"><button type="button" disabled={!layers.length} onClick={mine}>Centre on my layers</button></div><p className="hint">Change how they look in the map studio.</p></> : <p className="hint">Put a route, sites or areas on top of the streets, in any studio style.</p>}</Section>
  </ArtFrame>;
}
