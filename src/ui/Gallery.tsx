import { useEffect, useRef, useState } from 'react';
import type { MapLayer } from '../model/project';
import { applyTemplate, MOODS, sourceUrl, templateById, TEMPLATES, type Mood } from '../symbology/templates';
import { backdropById, backdropState } from '../map/backdrops';
import { Engine } from '../map/engine';
import { COMMUNITY } from '../symbology/community';
import { Icon } from './bits';
import { Cards, EsriStyles, MyStyles } from './StyleLibrary';
import { store, useStore } from './store';

export const thumb = (id: string) => `${import.meta.env.DEV ? '/' : './'}thumbs/${id}.jpg`;

/** Renders each template on the user's own layer and basemap in a small hidden map, one after another. */
async function contactSheet(layer: MapLayer, onShot: (id: string, url: string) => void, alive: () => boolean) {
  const box = document.createElement('div'); box.className = 'offscreen'; document.body.append(box); let e: Engine | null = null;
  try {
    const ds = store.getData(layer.dataId)!, backdrop = store.project.backdrop; const step = Math.ceil(ds.features.length / 2000);
    // Small previews of a big layer look the same with an even sample of it, and draw far sooner.
    const some = step > 1 ? { ...ds, features: ds.features.filter((_, i) => i % step === 0) } : ds;
    e = await Engine.create(box, () => some, { interactive: false });
    if (store.engine?.view.extent) e.view.extent = store.engine.view.extent; else await e.zoomTo(ds, false);
    for (const t of TEMPLATES.filter(t => t.geom === layer.geom)) {
      if (!alive()) return;
      const style = applyTemplate(t, { ...layer.style, labels: { ...layer.style.labels, on: false } });
      e.sync({ version: 1, title: '', subtitle: '', backdrop, layers: [{ ...layer, visible: true, style }] });
      await e.idle(8000); if (!alive()) return; onShot(t.id, (await e.screenshot({ format: 'jpg', quality: 82 })).dataUrl);
    }
  } finally { e?.destroy(); box.remove(); }
}

const SOURCES = [['studio', 'Studio'], ['esri', 'Esri & John Nelson'], ['mine', 'My styles']] as const;
export function Gallery() {
  const s = useStore(); const o = s.layer?.style.origin; if (!s.layer) return <p className="empty">Select a layer to see styles that suit it.</p>;
  return <><div className="sources" role="group" aria-label="Style source">{SOURCES.map(([id, n]) => <button key={id} type="button" aria-pressed={s.ui.gallery === id} onClick={() => store.setUi({ gallery: id })}>{n}</button>)}</div>
    {o && <p className="using">Using <b>{o.name}</b>{o.author ? ` by ${o.author}` : ''}{o.licence ? `, ${o.licence}` : ''}{o.url && <> <a href={o.url} target="_blank" rel="noreferrer">Source <Icon n="link" s={13} /></a></>}</p>}
    {s.ui.gallery === 'studio' ? <Studio /> : s.ui.gallery === 'esri' ? <EsriStyles /> : <MyStyles />}</>;
}
function Studio() {
  const s = useStore(); const layer = s.layer; const [mood, setMood] = useState<Mood | 'all'>('all');
  const [mine, setMine] = useState<{ key: string; shots: Record<string, string>; busy: boolean }>({ key: '', shots: {}, busy: false }); const run = useRef(0);
  const key = layer ? `${layer.dataId} ${JSON.stringify(s.project.backdrop)}` : '';
  useEffect(() => () => { run.current++; }, [key]);
  if (!layer) return <p className="empty">Select a layer to see styles that suit it.</p>;
  const all = TEMPLATES.filter(t => t.geom === layer.geom); const list = all.filter(t => mood === 'all' || t.mood === mood); const cur = templateById(layer.style.template);
  const look = COMMUNITY.find(c => `c-${c.id}` === layer.style.origin?.id); const suited = cur ? backdropState(cur.backdrop) : look?.backdrop, styleName = cur?.name ?? look?.name;
  const shots = mine.key === key ? mine.shots : {}; const busy = mine.key === key && mine.busy; const done = Object.keys(shots).length;
  const start = async () => {
    const id = ++run.current; setMine({ key, shots: {}, busy: true });
    try { await contactSheet(layer, (t, u) => run.current === id && setMine(m => ({ ...m, shots: { ...m.shots, [t]: u } })), () => run.current === id); }
    catch (e: any) { store.toast(e?.message ?? 'Previews could not be drawn.', 'error'); } finally { if (run.current === id) setMine(m => ({ ...m, busy: false })); }
  };
  const notes = s.engine?.live.get(layer.id)?.plan.notes ?? [];
  return <>
    {notes.map(n => <p key={n} className="note">{n}</p>)}
    <div className="gallery-top">
      <button type="button" className="wide-btn" onClick={() => { if (busy) { run.current++; setMine(m => ({ ...m, busy: false })); } else if (done) { run.current++; setMine({ key, shots: {}, busy: false }); } else start(); }}>
        {busy ? `Drawing previews ${done} of ${all.length}. Stop` : done ? 'Back to sample previews' : 'Preview all on my data'}</button>
      <div className="chips" role="group" aria-label="Filter by mood">{[{ id: 'all' as const, name: 'All' }, ...MOODS.filter(m => all.some(t => t.mood === m.id))].map(m => <button key={m.id} type="button" aria-pressed={mood === m.id} onClick={() => setMood(m.id)}>{m.name}</button>)}</div>
      {suited && suited.id !== s.project.backdrop.id && <p className="suited"><span>{styleName} was designed for the <b>{backdropById(suited.id).name}</b> basemap.</span><button type="button" onClick={() => store.setBackdrop(suited)}>Use it</button></p>}
    </div>
    <div className="cards">{list.map(t => <button type="button" key={t.id} className="card" aria-pressed={cur?.id === t.id} onClick={() => store.useTemplate(t)}>
      <span className={`pic ${busy && !shots[t.id] ? 'wait' : ''}`}><img src={shots[t.id] ?? thumb(t.id)} alt="" loading="lazy" /></span><b>{t.name}</b><small>{t.blurb}</small></button>)}</div>
    {mood === 'all' && COMMUNITY.some(c => c.geom === layer.geom) && <section className="sets"><h3>More looks</h3><Cards key={layer.geom} cards={COMMUNITY.filter(c => c.geom === layer.geom).map(c => ({ id: `c-${c.id}`, name: c.name, geom: c.geom, look: async () => c.style }))} current={layer.style.origin?.id} onPick={x => { const c = COMMUNITY.find(y => `c-${y.id}` === x.id)!; store.useLook(c.style, { id: x.id, name: c.name, set: 'Community', author: c.author, licence: c.licence }); }} /></section>}
    {cur && <p className="credit">Technique inspired by John Nelson's post <a href={sourceUrl(cur)} target="_blank" rel="noreferrer">{cur.source.title} <Icon n="link" s={13} /></a></p>}
  </>;
}
