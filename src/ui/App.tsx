import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Engine } from '../map/engine';
import { BACKDROPS, backdropState } from '../map/backdrops';
import type { Legend } from '../symbology/renderers';
import { TEXTURES } from '../symbology/textures';
import { Color, Dialog, Icon, IconBtn, Section, Select, Slider, Swatch } from './bits';
import { AccountDialog } from './ArcgisBrowser';
import { DataPanel } from './DataPanel';
import { ExportDialog } from './ExportDialog';
import { Gallery } from './Gallery';
import { AddData, openSample, SAMPLES, Start } from './Start';
import { store, useStore } from './store';
import { EffectsPanel, LabelsPanel, SymbolPanel } from './StylePanels';

const MapArt = lazy(() => import('./art/MapArt').then(m => ({ default: m.MapArt })));

const TABS = [['style', 'Styles'], ['data', 'Data'], ['symbol', 'Symbol'], ['effects', 'Effects'], ['labels', 'Labels'], ['backdrop', 'Basemap']] as const;
type Tab = (typeof TABS)[number][0];

function LegendView({ legends }: { legends: { id: string; legend: Legend; mask: boolean }[] }) {
  return <div className="legend" aria-label="Legend">{legends.map(({ id, legend: l, mask }) => <div key={id}>
    {l.type === 'items' && <>{l.title && <h4>{l.title}</h4>}{l.items.slice(0, 14).map(i => <p key={i.key}><Swatch stack={i.stack ?? l.stack} geom={l.geom} ctx={i.ctx} mask={mask} top={Math.max(...l.items.map(z => z.ctx.scale))} />{i.label}</p>)}{l.items.length > 14 && <p className="more">and {l.items.length - 14} more</p>}</>}
    {l.type === 'dots' && <><h4>{l.note}</h4>{l.items.map(i => <p key={i.label}><i className="dot" style={{ background: i.color }} />{i.label}</p>)}</>}
    {l.type === 'gradient' && <><h4>{l.title}</h4><span className="rampbar" style={{ background: `linear-gradient(90deg,${l.colors.join(',')})` }} /><p className="ends"><span>Low</span><span>High</span></p></>}
    {l.type === 'bivariate' && <div className="bi"><span className="y">{l.y} →</span><span className="bigrid">{[...l.grid].reverse().flat().map((c, i) => <i key={i} style={{ background: c }} />)}</span><span className="x">{l.x} →</span></div>}
  </div>)}</div>;
}

function MapPane() {
  const s = useStore(); const box = useRef<HTMLDivElement>(null); const [engine, setEngine] = useState<Engine | null>(null); const [error, setError] = useState(''); const [info, setInfo] = useState<{ name: string; rows: [string, any][] } | null>(null); const [showLegend, setShowLegend] = useState(() => innerWidth > 900); const [drawing, setDrawing] = useState(false); const [, setSynced] = useState(0);
  useEffect(() => { let dead = false, e: Engine | undefined;
    Engine.create(box.current!, store.getData).then(x => { if (dead) { x.destroy(); return; } e = x; store.engine = x; if (sessionStorage.getItem('arcgis-key')) x.setKey(sessionStorage.getItem('arcgis-key')!); setEngine(x);
      x.view.on('click', async (ev: any) => { const h = await x.pick(ev).catch(() => null); if (!h) { setInfo(null); return; } const l = store.project.layers.find(q => q.id === h.layerId); if (!l) return; store.setUi({ selected: l.id }); setInfo({ name: l.name, rows: l.fields.filter(f => f.name in h.attributes).slice(0, 14).map(f => [f.alias, h.attributes[f.name]]) }); });
      x.view.watch('updating', (u: boolean) => setDrawing(u));
      x.view.watch('fatalError', (f: any) => { if (f) { store.toast('The graphics card ran out of room and the map is restarting. A simpler style or a smaller layer will help.', 'error'); setTimeout(() => x.view.tryFatalErrorRecovery(), 1500); } });
    }).catch(x => setError(x?.message ?? String(x)));
    return () => { dead = true; e?.destroy(); store.engine = null; }; }, []);
  const p = s.project; const prev = s.ui.comparing ? s.history.past[s.history.past.length - 1] ?? p : p;
  useEffect(() => { if (!engine) return; const t = setTimeout(() => { try { engine.sync(prev); } catch (e: any) { console.error(e); store.toast(`This style could not be drawn: ${e?.message ?? e}`, 'error'); } if (store.pendingZoom) { store.pendingZoom = false; engine.zoomTo(prev.layers.map(l => store.data.get(l.dataId)!).filter(Boolean), false); } setSynced(x => x + 1); }, 40); return () => clearTimeout(t); }, [engine, prev]);
  const legends = engine ? prev.layers.filter(l => l.visible).flatMap(l => { const v = engine.live.get(l.id); return v ? [{ id: l.id, legend: v.plan.legend, mask: !!l.style.mask }] : []; }) : [];
  const vig = prev.backdrop.vignette;
  return <div className="mapframe"><div className="neatline" aria-hidden="true" /><div className="mapwrap"><div ref={box} className="map" aria-label="Map" />
    {vig > 0 && <div className="vignette" style={{ opacity: vig }} />}{error && <div className="fatal" role="alert"><h2>The map could not start</h2><p>{error}</p></div>}
    {!engine && !error && <p className="status">Loading the map</p>}{engine && drawing && <p className="status small">Drawing</p>}{s.ui.comparing && <p className="status">Before the last change</p>}
    <div className="maptools"><IconBtn n="plus" label="Zoom in" onClick={() => engine?.zoom(1)} /><IconBtn n="minus" label="Zoom out" onClick={() => engine?.zoom(-1)} /><IconBtn n="frame" label="Show all data" onClick={() => engine?.zoomTo(p.layers.map(l => store.data.get(l.dataId)!))} /></div>
    <div className="legendbox"><button type="button" aria-expanded={showLegend} onClick={() => setShowLegend(!showLegend)}>Legend</button>{showLegend && <LegendView legends={legends} />}</div>
    {info && <div className="info"><header><b>{info.name}</b><IconBtn n="close" label="Close details" onClick={() => setInfo(null)} /></header>{info.rows.length ? <dl>{info.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v === null || v === undefined ? 'No value' : typeof v === 'number' ? v.toLocaleString('en', { maximumFractionDigits: 3 }) : String(v)}</dd></div>)}</dl> : <p>No attributes.</p>}</div>}
  </div></div>;
}

function BackdropPanel({ onKey }: { onKey: () => void }) {
  const s = useStore(); const b = s.project.backdrop; const set = (p: Partial<typeof b>, tag = '') => store.commit(x => ({ ...x, backdrop: { ...x.backdrop, ...p } }), tag); const has = !!sessionStorage.getItem('arcgis-key');
  return <><p className="hint basenote">Your basemap stays the same when you change symbol styles.</p>{(['Surfaces', 'Earth', 'Reference', 'ArcGIS account'] as const).map(g => <Section key={g} title={g} aside={g === 'ArcGIS account' ? <button type="button" onClick={onKey}>{has ? 'Change key' : 'Add key'}</button> : undefined}>{g === 'ArcGIS account' && !has ? <p className="hint">These basemaps need an ArcGIS API key.</p> : <div className="backs">{BACKDROPS.filter(x => x.group === g).map(x => <button key={x.id} type="button" aria-pressed={b.id === x.id} onClick={() => store.setBackdrop(backdropState(x.id))}><i style={{ background: x.color }} />{x.name}</button>)}</div>}</Section>)}
    <Section title="Adjust"><Color label="Base colour" value={b.color} onChange={color => set({ color }, 'bdcolor')} /><Select label="Texture" value={b.texture} options={[{ id: 'none', name: 'None' }, ...TEXTURES.filter(t => t.use === 'backdrop')]} onChange={texture => set({ texture, textureStrength: b.textureStrength || 0.5 })} /><Slider label="Texture strength" value={Math.round(b.textureStrength * 100)} min={0} max={100} unit="%" onChange={v => set({ textureStrength: v / 100 }, 'bdtex')} /><Slider label="Vignette" value={Math.round(b.vignette * 100)} min={0} max={80} unit="%" onChange={v => set({ vignette: v / 100 }, 'bdvig')} /></Section></>;
}

function KeyDialog({ onClose }: { onClose: () => void }) {
  const [k, setK] = useState('');
  return <Dialog title="ArcGIS API key" onClose={onClose}><form className="stackcol" onSubmit={e => { e.preventDefault(); sessionStorage.setItem('arcgis-key', k.trim()); store.engine?.setKey(k.trim()); store.setUi({}); onClose(); }}><p>A key unlocks extra Esri basemaps. It stays in this browser tab, is sent only to Esri, and is never written to exported files.</p><label htmlFor="key">Key</label><input id="key" type="password" autoComplete="off" value={k} onChange={e => setK(e.target.value)} /><button className="primary" type="submit" disabled={!k.trim()}>Use key</button></form></Dialog>;
}

function Layers({ onAdd }: { onAdd: () => void }) {
  const s = useStore(); const p = s.project; const move = (i: number, d: number) => store.commit(x => { const a = [...x.layers]; const [q] = a.splice(i, 1); a.splice(i + d, 0, q); return { ...x, layers: a }; });
  return <aside className="layers" aria-label="Layers"><header><h2>Layers</h2><button type="button" onClick={onAdd}><Icon n="plus" s={15} /> Add</button></header><ul>{p.layers.map((l, i) => <li key={l.id} className={s.ui.selected === l.id ? 'sel' : ''}>
    <button type="button" className="grow" aria-pressed={s.ui.selected === l.id} onClick={() => store.setUi({ selected: l.id })}><Swatch stack={l.style.stack} geom={l.geom} ctx={{ main: l.style.main, accent: l.style.accent, scale: 1, alpha: 1 }} w={34} h={24} mask={!!l.style.mask} /><span><b className={l.visible ? '' : 'off'}>{l.name}</b><small>{l.count.toLocaleString('en')} {{ point: 'point', line: 'line', polygon: 'area' }[l.geom]}{l.count === 1 ? '' : 's'}</small></span></button>
    <IconBtn n={l.visible ? 'eye' : 'eyeoff'} label={l.visible ? `Hide ${l.name}` : `Show ${l.name}`} onClick={() => store.updateLayer(l.id, x => ({ ...x, visible: !x.visible }))} />
    {s.ui.selected === l.id && <div className="layertools"><IconBtn n="up" label="Move layer up" disabled={i === 0} onClick={() => move(i, -1)} /><IconBtn n="down" label="Move layer down" disabled={i === p.layers.length - 1} onClick={() => move(i, 1)} /><IconBtn n="frame" label="Zoom to layer" onClick={() => store.engine?.zoomTo(s.data.get(l.dataId)!)} />
      <IconBtn n="trash" label="Remove layer" onClick={() => { store.commit(x => ({ ...x, layers: x.layers.filter(q => q.id !== l.id) })); store.setUi({ selected: store.project.layers[0]?.id ?? null }); store.toast(`${l.name} removed. Undo brings it back.`); }} /></div>}</li>)}</ul>{!p.layers.length && <p className="empty">No layers yet.</p>}</aside>;
}

export function App() {
  const s = useStore(); const [tab, setTab] = useState<Tab>('style'); const [dlg, setDlg] = useState<'add' | 'export' | 'key' | null>(null); const [over, setOver] = useState(false); const [sheet, setSheet] = useState(true);
  const [dark, setDark] = useState(() => { const v = localStorage.getItem('theme'); return v ? v === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; });
  useLayoutEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  useEffect(() => {
    const has = (e: DragEvent) => e.dataTransfer?.types.includes('Files'); let depth = 0;
    const enter = (e: DragEvent) => { if (has(e)) { depth++; setOver(true); } }, leave = (e: DragEvent) => { if (has(e) && --depth <= 0) { depth = 0; setOver(false); } }, ov = (e: DragEvent) => { if (has(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => { if (!has(e)) return; e.preventDefault(); depth = 0; setOver(false); const files = [...(e.dataTransfer?.files ?? [])]; if (store.dropTo && store.ui.poster) return store.dropTo(files); setDlg(null); store.openFiles(files); };
    const key = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (!(e.ctrlKey || e.metaKey) || t.matches('input:not([type=range]):not([type=checkbox]):not([type=color]),textarea')) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); store.undo(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); store.redo(); } };
    const unload = (e: BeforeUnloadEvent) => { if (store.dirty && store.project.layers.length && !(window as any).__test) e.preventDefault(); };
    const on: [string, any][] = [['dragenter', enter], ['dragleave', leave], ['dragover', ov], ['drop', drop], ['keydown', key], ['beforeunload', unload]]; on.forEach(([n, f]) => addEventListener(n, f)); return () => on.forEach(([n, f]) => removeEventListener(n, f)); }, []);
  useEffect(() => { store.resume(); }, []);
  // Opening a style, or adding a style file, brings its gallery forward.
  const shown = useRef(true); useEffect(() => { if (shown.current) { shown.current = false; return; } setTab('style'); setDlg(d => (d === 'add' ? null : d)); }, [s.ui.gallery, s.ui.openSet]);
  const count = s.project.layers.length; useEffect(() => { if (count) setDlg(d => (d === 'add' ? null : d)); }, [count]);
  const cmp = (v: boolean) => store.setUi({ comparing: v }); const canUndo = s.history.past.length > 0;
  return <>
    {s.ui.poster ? <Suspense fallback={<p className="status">Opening</p>}><MapArt onAdd={() => setDlg('add')} /></Suspense> : !s.ui.started ? <Start /> : <div className="studio">
      <header className="top"><span className="mark">Cartography Studio</span><input className="title" aria-label="Map title" value={s.project.title} onChange={e => store.commit(p => ({ ...p, title: e.target.value }), 'title')} />
        <div className="tools"><IconBtn n="undo" label="Undo" disabled={!canUndo} onClick={store.undo} /><IconBtn n="redo" label="Redo" disabled={!s.history.future.length} onClick={store.redo} />
          <button type="button" className={`icon ${s.ui.comparing ? 'on' : ''}`} aria-label="Hold to compare with the last change" title="Hold to compare with the last change" disabled={!canUndo} onPointerDown={() => cmp(true)} onPointerUp={() => cmp(false)} onPointerLeave={() => s.ui.comparing && cmp(false)} onKeyDown={e => (e.key === ' ' || e.key === 'Enter') && !e.repeat && cmp(true)} onKeyUp={() => cmp(false)} onBlur={() => s.ui.comparing && cmp(false)}><Icon n="compare" /></button>
          <IconBtn n={dark ? 'sun' : 'moon'} label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => { localStorage.setItem('theme', dark ? 'light' : 'dark'); setDark(!dark); }} /><IconBtn n="poster" label="Make map art" onClick={() => store.setUi({ poster: true })} /><IconBtn n="user" on={!!s.ui.user} label={s.ui.user ? `Signed in to ArcGIS as ${s.ui.user.name}` : 'ArcGIS account'} onClick={() => store.setUi({ account: true })} /><button type="button" className="primary" disabled={!count} onClick={() => setDlg('export')}><Icon n="export" s={16} /> Export</button></div></header>
      <Layers onAdd={() => setDlg('add')} /><MapPane />
      <aside className={`panel ${sheet ? '' : 'closed'}`} aria-label="Style settings"><button type="button" className="grab" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>{sheet ? 'Hide settings' : 'Show settings'}</button>
        <div className="tabs" role="tablist">{TABS.map(([id, n]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setSheet(true); }}>{n}</button>)}</div>
        <div className="scroll" role="tabpanel" aria-label={TABS.find(t => t[0] === tab)![1]}>{tab === 'style' && <Gallery />}{tab === 'data' && <DataPanel />}{tab === 'symbol' && <SymbolPanel />}{tab === 'effects' && <EffectsPanel />}{tab === 'labels' && <LabelsPanel />}{tab === 'backdrop' && <BackdropPanel onKey={() => setDlg('key')} />}</div></aside>
    </div>}
    {dlg === 'add' && <Dialog title="Add data" onClose={() => setDlg(null)}><AddData compact /><h3>Samples</h3><div className="chips">{SAMPLES.map(x => <button key={x.name} type="button" onClick={() => openSample(x)}>{x.name}</button>)}</div></Dialog>}
    {dlg === 'export' && <ExportDialog onClose={() => setDlg(null)} />}{dlg === 'key' && <KeyDialog onClose={() => setDlg(null)} />}
    {s.ui.account && <AccountDialog onClose={() => store.setUi({ account: false })} />}
    {over && <div className="dropzone"><p>Drop to add to the map</p></div>}
    <div className="toasts" role="status" aria-live="polite">{s.ui.toasts.map(t => <div key={t.id} className={t.kind}><span>{t.text}</span><IconBtn n="close" label="Dismiss" onClick={() => store.dismiss(t.id)} /></div>)}</div>
  </>;
}
