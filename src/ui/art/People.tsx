import { useEffect, useMemo, useRef, useState } from 'react';
import { frameBox, project, shiftView, unitSize, type Size, type View } from '../../art/frame';
import { cellEdges, cellKm2, density, heights, layCells, loadLands, loadPeople, nameCells, pick, SHAPES, type Cells, type Shape } from '../../art/people';
import { closeTowers, drawTowers, type Scene } from '../../art/towers';
import { readWorldPop, YEAR } from '../../art/worldpop';
import type { Place } from '../../poster/places';
import { pageById, themeById, type Spot, type Theme } from '../../poster/poster';
import { lerpHex, luminance, RAMPS } from '../../symbology/palettes';
import { Section, Select, Slider, Toggle } from '../bits';
import { ArtFrame, named, type Common } from './Frame';

const MIN = 15, MAX = 5000;
const PLACES: (Place & { shape: Shape; country?: string })[] = [
  { name: 'United Arab Emirates', area: '', local: 'الإمارات العربية المتحدة', lat: 24.35, lon: 53.95, km: 560, shape: 'country', country: 'United Arab Emirates' }, { name: 'Dubai', area: 'United Arab Emirates', local: 'دبي', lat: 25.16, lon: 55.3, km: 75, shape: 'circle' },
  { name: 'Egypt', area: 'Along the Nile', local: 'مصر', lat: 26.7, lon: 30.8, km: 1500, shape: 'country', country: 'Egypt' }, { name: 'India', area: '', local: 'भारत', lat: 22.6, lon: 82.4, km: 3350, shape: 'country', country: 'India' },
  { name: 'Japan', area: '', local: '日本', lat: 37.3, lon: 137.2, km: 2000, shape: 'country', country: 'Japan' }, { name: 'United Kingdom', area: '', lat: 54.7, lon: -3.4, km: 1050, shape: 'country', country: 'United Kingdom' },
  { name: 'Europe', area: 'Where people live', lat: 48.5, lon: 11, km: 2900, shape: 'page' }, { name: 'Lagos', area: 'Nigeria', lat: 6.6, lon: 3.4, km: 110, shape: 'circle' },
];
interface People extends Common { shape: Shape; country: string; across: number; hex: boolean; gap: number; height: number; lift: number; turn: number; tilt: number; sun: number; sunHeight: number; shadow: number; palette: string; land: boolean }
const first = PLACES[0];
let kept: People = { theme: 'magenta-hour', page: 'a4', layout: 'centre', ...named(first), showLocal: false, showCoords: true, lat: first.lat, lon: first.lon, km: first.km, shape: first.shape, country: first.country!, across: 150, hex: false, gap: 12, height: 38, lift: 55, turn: 0, tilt: 45, sun: 300, sunHeight: 40, shadow: 70, palette: 'theme', land: true };

const COLOURS = [{ id: 'theme', name: 'Match the theme' }, ...RAMPS.filter(r => r.type === 'sequential' && r.id !== 'hypso').map(r => ({ id: r.id, name: r.name }))];
/** From land that just stands out from the page up to the theme's strongest colour, with a bright tip on dark pages. */
const themeRamp = (t: Theme) => { const dark = luminance(t.bg) < 0.4, [top, next, low] = t.roads; return [lerpHex(t.building, low, dark ? 0.3 : 0.15), lerpHex(low, next, 0.35), next, top, ...(dark ? [lerpHex(top, '#ffffff', 0.55)] : [])]; };
const rampOf = (id: string, t: Theme) => RAMPS.find(r => r.id === id)?.colors ?? themeRamp(t);
const Chip = ({ t }: { t: Theme }) => <svg viewBox="0 0 60 78" aria-hidden="true"><path fill={t.bg} d="M0 0h60v78H0z" />{[6, 14, 9, 30, 20, 38, 12, 17, 7].map((h, i) => <g key={i}><path fill={t.roads[h > 25 ? 0 : h > 13 ? 1 : 2]} d={`M${8 + i * 5} ${56 - h}h3v${h}h-3z`} /><path fill={t.roads[2]} opacity=".6" d={`M${11 + i * 5} ${56 - h}l1.2-1v${h}l-1.2 1z`} /></g>)}<path stroke={t.text} strokeWidth="2.4" d="M17 67h26" /><path stroke={t.text} strokeWidth="1" d="M23 72h14" /></svg>;
const short = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)} billion` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : n >= 1e4 ? `${Math.round(n / 1000)},000` : Math.round(n).toLocaleString('en'));
interface Got { want: string; view: View; size: Size; cells: Cells; d: Float32Array; total: number; lands: string[] }

export function PeopleArt() {
  const [p, setP] = useState(kept); const set = (q: Partial<People>) => setP(o => (kept = { ...o, ...q }));
  const page = pageById(p.page), theme = themeById(p.theme), size = useMemo(() => unitSize(page), [page]); const words = !!(p.city.trim() || p.line.trim() || (p.showLocal && p.local.trim()) || p.showCoords);
  // Towers grow upwards, so the ground sits a little below the middle of the free space.
  const rise = (p.height / 100) * Math.min(1000, size.h * 0.8), floor = words ? size.h * 0.79 : size.h * 0.96, top = 40 + rise * 0.55, centre = Math.max(0.3, (top + floor) / 2 / size.h), squash = Math.sin(p.tilt * Math.PI / 180);
  const across = Math.round((p.across * size.w) / 1000), want = JSON.stringify([p.lat, p.lon, p.km, size, p.shape, p.country, p.across, p.hex, p.shape === 'circle' ? 0 : p.turn, p.shape === 'circle' ? 0 : p.tilt]);
  const [got, setGot] = useState<Got | null>(null), [error, setError] = useState(''), [again, setAgain] = useState(0); const job = useRef<{ want: string; run: Promise<Got> } | null>(null);
  const read = async (): Promise<Got> => {
    const view: View = { lat: p.lat, lon: p.lon, km: p.km }; let cells = layCells(size, { across: p.across, hex: p.hex, shape: p.shape, turn: p.turn, tilt: p.tilt, rise }); const all = cellEdges(cells, view, size);
    const lands = await loadLands(all.edges, Math.max(0.002, all.deg / 3)).catch(() => { throw new Error('The country outlines did not load. Check your connection and try again.'); }); const id = nameCells(cells, view, size, lands, p.shape === 'country' ? 15 : 0);
    if (p.shape === 'country') { let n = lands.findIndex(l => l.name === p.country) + 1; if (!n || !id.includes(n)) { let best = Infinity; id.forEach((k, i) => { const r = Math.hypot(cells.x[i], cells.y[i]); if (k && r < best) { best = r; n = k; } }); } if (!n || !id.includes(n)) throw new Error('There is no country here. Move the map, or choose Circle or Whole page.'); const name = lands[n - 1].name, same = new Set(lands.flatMap((l, i) => (l.name === name ? [i + 1] : []))); cells = pick(cells, i => same.has(id[i])); }
    const need = cellEdges(cells, view, size), d = density(cells, view, size, await loadPeople(need.edges, need.deg, readWorldPop)); return { want, view, size, cells, d, total: d.reduce((a, b) => a + b, 0) * cellKm2(cells, view, size), lands: [...new Set(lands.map(l => l.name))].sort() };
  };
  const load = () => (job.current?.want === want ? job.current.run : (job.current = { want, run: read() }).run);
  useEffect(() => { if (got?.want === want) return; let on = true; const t = setTimeout(() => { setError(''); load().then(g => { if (on) setGot(g); }).catch(e => { if (job.current?.want === want) job.current = null; if (on) setError(e?.message ?? 'The population data did not load.'); }); }, got ? 300 : 0); return () => { on = false; clearTimeout(t); }; }, [want, again]);
  useEffect(() => closeTowers, []);

  const tall = useMemo(() => got && heights(got.d, 1 - (p.lift / 100) * 0.75), [got, p.lift]);
  const scene = (g: Got, h: Float32Array): Scene => ({ cells: g.cells, h, rise, gap: p.gap / 100, turn: p.turn, tilt: p.tilt, sun: p.sun, sunHeight: p.sunHeight, shadow: p.shadow / 100, colours: rampOf(p.palette, theme), land: p.land, centre });
  const canvas = useRef<HTMLCanvasElement>(null); const [fit, setFit] = useState(0); const d = Math.min(2, devicePixelRatio || 1);
  useEffect(() => { const c = canvas.current; if (!c || !got || !tall || !fit || got.size !== size) return; try { c.width = Math.round(size.w * fit * d); c.height = Math.round(size.h * fit * d); drawTowers(c.getContext('2d')!, c.width, c.height, size, scene(got, tall.h)); } catch (e: any) { setError(e?.message ?? 'The towers could not be drawn.'); } }, [got, tall, fit, size, theme, p.palette, p.gap, p.height, p.turn, p.tilt, p.sun, p.sunHeight, p.shadow, p.land, centre]);

  // Dragging happens on the tilted ground: page units up and down cover more of it.
  const ground = (q: Spot, o: People): Spot => ({ x: q.x, y: size.h / 2 + (q.y - size.h * centre) / Math.sin(o.tilt * Math.PI / 180) });
  const follow = (() => { if (!got || got.want === want || got.size !== size) return undefined; const q = project({ lat: p.lat, lon: p.lon, km: p.km, turn: p.turn }, size).to(got.view.lon, got.view.lat); return q ? `translate(${(q[0] - size.w / 2) * fit}px, ${(q[1] - size.h / 2) * squash * fit}px) scale(${got.view.km / p.km})` : undefined; })();
  const go = (c: Place & { shape?: Shape; country?: string }) => { const room = { w: size.w, h: (floor - top) / squash }; const wide = c.box && c.box[3] - c.box[2] < 90 && c.box[1] - c.box[0] > 0.12; const v = wide ? frameBox(c.box!, room, MIN, MAX) : null;
    const shape = c.shape ?? (c.name === c.area || !c.area ? 'country' : 'circle'); let km = v?.km ?? (c.box && c.box[3] - c.box[2] >= 90 ? MAX : c.km); if (!c.box && shape === 'country') km = Math.max(km, (km * size.w * 0.95) / (room.h * 1.25)); if (!c.box && shape === 'circle') km = Math.max(km, (km * 860) / room.h);
    set({ ...named(c), showLocal: p.showLocal && !!c.local, lat: v?.lat ?? c.lat, lon: v?.lon ?? c.lon, km: Math.max(MIN, Math.min(MAX, km)), shape, country: c.country ?? (shape === 'country' ? c.name : ''), ...((shape === 'circle') !== (p.shape === 'circle') ? { lift: shape === 'circle' ? 0 : 55 } : {}) }); };
  const lands = got?.lands ?? []; const plain = p.shape !== 'page';

  // Picking a theme recolours the towers too. A separate tower colour can be chosen after that.
  return <ArtFrame p={p} set={q => set(q.theme ? { ...q, palette: 'theme' } : q)} theme={theme} size={size} maxFit={2} credit={`Population: WorldPop ${YEAR} (CC BY 4.0)  |  Outlines: Esri`} ready={!!got && !error} places={PLACES} hint="Country, city or 25.2, 55.3" onPick={go} onAbout="3D population map of" plainWords={plain} chip={t => <Chip t={t} />}
    move={(o, from, to, zoom) => { const v = shiftView({ lat: o.lat, lon: o.lon, km: o.km, turn: o.turn }, size, ground(from, o), ground(to, o), zoom, MIN, MAX); return { lat: v.lat, lon: v.lon, km: v.km }; }}
    map={f => <Fit f={f} set={setFit}><canvas ref={canvas} className="artmap" style={{ transform: follow, transformOrigin: `50% ${centre * 100}%` }} /></Fit>}
    paint={async pg => { const g = await load(), h = heights(g.d, 1 - (p.lift / 100) * 0.75).h; return { said: 'Poster downloaded.', draw: c => drawTowers(c, pg.w, pg.h, size, scene(g, h)) }; }}
    status={error ? <p className="status" role="alert">{error} <button type="button" onClick={() => { setError(''); setAgain(again + 1); }}>Try again</button></p> : got?.want !== want && <p className={`status ${got ? 'small' : ''}`}>Counting people</p>}
    foot={<>Population from <a href="https://www.worldpop.org" target="_blank" rel="noreferrer">WorldPop</a>, {YEAR}, a model estimate and not a census, under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Outlines from Esri. Drawn with three.js. Idea inspired by the 3D population maps people make with <a href="https://www.rayshader.com" target="_blank" rel="noreferrer">rayshader</a>.</>}>
    <Section title="Area"><div className="sources" role="group" aria-label="Shape">{SHAPES.map(q => <button key={q.id} type="button" aria-pressed={p.shape === q.id} onClick={() => set({ shape: q.id })}>{q.name}</button>)}</div>
      {p.shape === 'country' && lands.length > 0 && <Select label="Country" value={lands.includes(p.country) ? p.country : ''} options={[{ id: '', name: 'Nearest the centre' }, ...lands.map(n => ({ id: n, name: n }))]} onChange={country => set({ country })} />}
      <Slider label="Width" value={Math.round(p.km)} min={MIN} max={2000} unit="km" onChange={km => set({ km: Math.max(MIN, Math.min(MAX, km)) })} />
      {got && got.want === want && <p className="hint">About {short(got.total)} people live in the area shown ({YEAR} estimate). Each tower covers {(got.view.km / across) < 10 ? (got.view.km / across).toFixed(1) : Math.round(got.view.km / across)} km.</p>}</Section>
    <Section title="Towers"><Slider label="Height" value={p.height} min={5} max={80} unit="%" onChange={height => set({ height })} /><Slider label="Lift small towns" value={p.lift} min={0} max={100} unit="%" onChange={lift => set({ lift })} /><Slider label="Detail" value={p.across} min={40} max={240} step={5} onChange={n => set({ across: n })} /><Slider label="Gap" value={p.gap} min={0} max={60} unit="%" onChange={gap => set({ gap })} />
      <Toggle label="Hexagon towers" value={p.hex} onChange={hex => set({ hex })} /><Toggle label="Show empty land" value={p.land} onChange={land => set({ land })} /><Select label="Tower colours" value={p.palette} options={COLOURS} onChange={palette => set({ palette })} />
      <p className="hint">{p.lift ? 'Small towns are drawn taller than their share, so heights show rank, not exact numbers. Set Lift to 0 for true heights.' : 'Heights are in proportion to people per square km.'}</p></Section>
    <Section title="View and light"><Slider label="Turn" value={p.turn} min={0} max={355} step={5} unit="°" onChange={turn => set({ turn })} /><Slider label="Tilt" value={p.tilt} min={25} max={85} unit="°" onChange={tilt => set({ tilt })} /><Slider label="Light from" value={p.sun} min={0} max={355} step={5} unit="°" onChange={sun => set({ sun })} /><Slider label="Light height" value={p.sunHeight} min={15} max={80} unit="°" onChange={sunHeight => set({ sunHeight })} /><Slider label="Shadows" value={p.shadow} min={0} max={100} unit="%" onChange={shadow => set({ shadow })} /></Section>
  </ArtFrame>;
}
function Fit({ f, set, children }: { f: number; set: (f: number) => void; children: React.ReactNode }) { useEffect(() => set(f), [f]); return <>{children}</>; }
