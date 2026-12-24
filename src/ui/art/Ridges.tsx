import { useEffect, useMemo, useRef, useState } from 'react';
import { frameBox, project, shiftView, unitSize, type View } from '../../art/frame';
import { drawRidges, LOOKS, profiles, ridgeArea, ridges, type Look, type RidgeStyle } from '../../art/ridges';
import { heightGrid, terrainCredit, type Grid } from '../../art/terrain';
import type { Place } from '../../poster/places';
import { pageById, themeById, type Theme } from '../../poster/poster';
import { Section, Select, Slider, Toggle } from '../bits';
import { ArtFrame, named, type Common } from './Frame';

const MIN = 6, MAX = 5000, COLS = 700;
const PLACES: Place[] = [
  { name: 'Jebel Jais', area: 'United Arab Emirates', local: 'جبل جيس', lat: 25.93, lon: 56.17, km: 34 }, { name: 'Al Hajar', area: 'Oman', local: 'جبال الحجر', lat: 23.2, lon: 57.3, km: 150 },
  { name: 'Mount Fuji', area: 'Japan', local: '富士山', lat: 35.36, lon: 138.727, km: 46 }, { name: 'The Alps', area: 'Europe', lat: 46.3, lon: 8.6, km: 330 },
  { name: 'Iceland', area: 'North Atlantic', local: 'Ísland', lat: 64.95, lon: -18.7, km: 620 }, { name: 'Everest', area: 'Nepal and China', local: 'सगरमाथा', lat: 27.99, lon: 86.925, km: 55 },
  { name: 'Kilimanjaro', area: 'Tanzania', lat: -3.07, lon: 37.35, km: 90 }, { name: 'Grand Canyon', area: 'Arizona', lat: 36.15, lon: -112.15, km: 80 },
];
const SIDES = [{ id: '0', name: 'From the south' }, { id: '180', name: 'From the north' }, { id: '270', name: 'From the east' }, { id: '90', name: 'From the west' }];
interface Ridges extends Common, RidgeStyle { turn: number }
let kept: Ridges = { theme: 'slate', page: 'a4', layout: 'centre', ...named(PLACES[0]), showLocal: false, showCoords: true, lat: PLACES[0].lat, lon: PLACES[0].lon, km: PLACES[0].km, turn: 0, lines: 80, height: 14, weight: 1.6, smooth: 2, water: true, border: true, look: 'lines' };

const RidgeChip = ({ t }: { t: Theme }) => <svg viewBox="0 0 60 78" aria-hidden="true"><path fill={t.bg} d="M0 0h60v78H0z" />{[0, 1, 2, 3, 4, 5].map(i => <path key={i} fill={t.bg} stroke={[t.roads[2], t.roads[1], t.roads[0]][i >> 1]} strokeWidth="1.3" d={`M8 ${20 + i * 7}h${8 + ((i * 5) % 9)}l5-${3 + ((i * 7) % 8)} 4 3 5-${5 + ((i * 3) % 7)} 6 ${8 + ((i * 4) % 5)} 4-2L52 ${20 + i * 7}`} />)}<path stroke={t.text} strokeWidth="2.4" d="M17 67h26" /><path stroke={t.text} strokeWidth="1" d="M23 72h14" /></svg>;

export function RidgeArt() {
  const [p, setP] = useState(kept); const set = (q: Partial<Ridges>) => setP(o => (kept = { ...o, ...q }));
  const page = pageById(p.page), theme = themeById(p.theme), size = useMemo(() => unitSize(page), [page]); const words = !!(p.city.trim() || p.line.trim() || (p.showLocal && p.local.trim()) || p.showCoords);
  const area = useMemo(() => ridgeArea(size, p.layout, words, p), [size, p.layout, words, p.height, p.border]); const view: View = { lat: p.lat, lon: p.lon, km: p.km, turn: p.turn };
  const want = JSON.stringify([view, size, area.box, p.lines]); const [got, setGot] = useState<{ want: string; view: View; grid: Grid; area: typeof area } | null>(null), [error, setError] = useState(''), [again, setAgain] = useState(0), [step, setStep] = useState(''); const job = useRef<{ want: string; run: Promise<Grid> } | null>(null);
  const load = () => (job.current?.want === want ? job.current.run : (job.current = { want, run: heightGrid(view, size, area.box, COLS, p.lines, undefined, (n, all) => setStep(`, ${n} of ${all}`)) }).run);
  useEffect(() => { if (got?.want === want) return; let on = true; const t = setTimeout(() => { setError(''); setStep(''); load().then(grid => { if (on) setGot({ want, view, grid, area }); }).catch(e => { job.current = null; if (on) setError(e?.message ?? 'The heights did not load.'); }); }, got ? 220 : 0); return () => { on = false; clearTimeout(t); }; }, [want, again]);

  const shaped = useMemo(() => (got ? profiles(got.grid, p) : null), [got, p.smooth, p.water]); const list = useMemo(() => (got && shaped ? ridges(shaped.rows, got.area.box, got.area.rise) : []), [got, shaped]);
  const canvas = useRef<HTMLCanvasElement>(null); const [fit, setFit] = useState(0); const d = Math.min(2, devicePixelRatio || 1);
  useEffect(() => { const c = canvas.current; if (!c || !got || !fit) return; c.width = Math.round(size.w * fit * d); c.height = Math.round(size.h * fit * d); const g = c.getContext('2d')!; g.scale(c.width / size.w, c.height / size.h); drawRidges(g, list, got.area.clip, theme, p); }, [list, fit, size, theme, p.weight, p.look]);
  // While new heights load, the old drawing follows the page.
  const at = got && got.want !== want ? project(view, size).to(got.view.lon, got.view.lat) : null; const follow = at ? `translate(${(at[0] - size.w / 2) * fit}px, ${(at[1] - size.h / 2) * fit}px) scale(${got!.view.km / view.km})` : undefined;
  const go = (c: Place) => set({ ...named(c), showLocal: p.showLocal && !!c.local, lat: c.lat, lon: c.lon, km: c.km, ...(c.box ? (c.box[3] - c.box[2] < 90 && c.box[1] - c.box[0] > 0.12 ? frameBox(c.box, size, 20, MAX) : { km: c.box[3] - c.box[2] >= 90 ? MAX : 40 }) : {}) });
  const low = got && shaped && shaped.max - shaped.min < 40;

  return <ArtFrame p={p} set={set} theme={theme} credit={terrainCredit(view, size)} size={size} maxFit={2} lines ready={!!got && !error} places={PLACES} hint="Mountain, island or 25.9, 56.1" onPick={go} onAbout="Ridgeline map of" plainWords={p.border} chip={t => <RidgeChip t={t} />}
    move={(o, from, to, zoom) => shiftView({ lat: o.lat, lon: o.lon, km: o.km, turn: o.turn }, size, from, to, zoom, MIN, MAX)}
    map={f => <Fit f={f} set={setFit}><canvas ref={canvas} className="artmap" style={{ transform: follow }} /></Fit>}
    paint={async pg => { const list = ridges(profiles(await load(), p).rows, area.box, area.rise); return { said: 'Poster downloaded.', draw: g => { g.save(); g.scale(pg.w / size.w, pg.h / size.h); drawRidges(g, list, area.clip, theme, p); g.restore(); } }; }}
    status={error ? <p className="status" role="alert">{error} <button type="button" onClick={() => setAgain(again + 1)}>Try again</button></p> : got?.want !== want && <p className={`status ${got ? 'small' : ''}`}>Loading heights{step}</p>}
    foot={<>Heights from <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">Terrain Tiles</a>, a public dataset <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noreferrer">by many mapping agencies</a>. Idea inspired by <a href="https://github.com/ColCarroll/ridge_map" target="_blank" rel="noreferrer">ridge_map</a> and <a href="https://github.com/anvaka/peak-map" target="_blank" rel="noreferrer">Peak Map</a>.</>}>
    <Section title="Ridgelines"><Select label="Look" value={p.look} options={LOOKS} onChange={v => set({ look: v as Look })} /><Slider label="Lines" value={p.lines} min={20} max={180} onChange={lines => set({ lines })} /><Slider label="Height" value={p.height} min={2} max={45} unit="%" onChange={height => set({ height })} /><Slider label="Line weight" value={p.weight} min={0.4} max={5} step={0.1} onChange={weight => set({ weight })} /><Slider label="Smoothing" value={p.smooth} min={0} max={12} onChange={smooth => set({ smooth })} />
      <Toggle label="Leave water blank" value={p.water} onChange={water => set({ water })} /><Toggle label="Keep an empty border" value={p.border} onChange={border => set({ border })} />
      {shaped && <p className="hint">{low ? 'This area is nearly flat, so small bumps look tall. Try somewhere with hills, or lower the height.' : `Heights here run from ${Math.round(shaped.min).toLocaleString('en')} to ${Math.round(shaped.max).toLocaleString('en')} m.`}{p.water && ' Land below sea level is also left blank.'}</p>}</Section>
    <Section title="Area"><Slider label="Width" value={+p.km.toFixed(p.km < 100 ? 1 : 0)} min={MIN} max={1000} step={1} unit="km" onChange={km => set({ km: Math.max(MIN, Math.min(MAX, km)) })} /><Select label="Seen" value={String(p.turn)} options={SIDES} onChange={v => set({ turn: +v })} /></Section>
  </ArtFrame>;
}
function Fit({ f, set, children }: { f: number; set: (f: number) => void; children: React.ReactNode }) { useEffect(() => set(f), [f]); return <>{children}</>; }
