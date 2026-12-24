import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { download, proNotes, saveLook, saveProject, slug, toCode, toLyrx, toStyleItem } from '../export/export';
import { composePng } from '../export/png';
import { backdropById } from '../map/backdrops';
import { library } from '../io/library';
import { SaveWebMap } from './ArcgisBrowser';
import { Dialog, Select, Toggle } from './bits';
import { store, useStore } from './store';

type Tab = 'png' | 'project' | 'code' | 'pro' | 'web';
const TABS: { id: Tab; name: string }[] = [{ id: 'png', name: 'Picture' }, { id: 'project', name: 'Project and look' }, { id: 'code', name: 'ArcGIS JS code' }, { id: 'pro', name: 'ArcGIS Pro' }, { id: 'web', name: 'ArcGIS web map' }];

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const s = useStore(); const l = s.layer; const p = s.project; const [tab, setTab] = useState<Tab>('png'); const ds = l && s.data.get(l.dataId);
  const imagery = !!backdropById(p.backdrop.id).tiles || !!backdropById(p.backdrop.id).style;
  const [o, setO] = useState({ width: 2400, title: true, legend: true, frame: true }); const [shot, setShot] = useState(''); const [busy, setBusy] = useState(false); const canvas = useRef<HTMLCanvasElement | null>(null);
  const credits = [...new Set([...(imagery ? ((store.engine?.view.attributionItems ?? []) as { text: string }[]).map(a => a.text) : []), ...p.layers.filter(x => x.visible).flatMap(x => [x.attribution ?? '', x.style.origin?.author ? `Style: ${x.style.origin.set ?? x.style.origin.name} by ${x.style.origin.author}` : ''])])].filter(Boolean).join('; ');
  const make = async (width: number) => { const e = store.engine!; await e.idle(8000); const legends = p.layers.filter(x => x.visible).map(x => e.live.get(x.id)?.plan.legend).filter(Boolean) as any[]; return composePng(e, p, legends, { ...o, width, ratio: e.view.width / e.view.height, credits }); };
  useEffect(() => { if (tab !== 'png' || !store.engine) return; let on = true; setBusy(true); make(1000).then(c => { if (on) { canvas.current = c; setShot(c.toDataURL('image/jpeg', 0.88)); } }).catch(e => store.toast(e.message, 'error')).finally(() => on && setBusy(false)); return () => { on = false; }; }, [tab, o.title, o.legend, o.frame]);
  const savePng = async () => { setBusy(true); try { const c = await make(o.width); const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (!b) throw new Error('This size is too large for your browser. Try a smaller one.'); download(`${slug(p.title)}.png`, b); } catch (e: any) { store.toast(e.message, 'error'); } finally { setBusy(false); } };
  useSyncExternalStore(library.subscribe, library.snapshot); useEffect(() => { library.load(); }, []); const mine = library.items; const secret = p.layers.filter(x => x.secured).map(x => x.name);
  const saveStylx = async (name: string, items: ReturnType<typeof toStyleItem>[]) => { setBusy(true); try { const { writeStylx } = await import('../io/stylx'); download(`${slug(name)}.stylx`, new Blob([(await writeStylx(items)) as any], { type: 'application/octet-stream' })); } catch (e: any) { store.toast(e.message, 'error'); } finally { setBusy(false); } };
  const code = tab === 'code' && l && ds ? toCode(l, ds, p) : '';
  return <Dialog title="Export" onClose={onClose} wide>
    <div className="tabs" role="tablist">{TABS.map(t => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.name}</button>)}</div>
    {secret.length > 0 && (tab === 'project' || tab === 'code') && <p className="note flat">{secret.join(', ')} came from a layer that is not public. Project and GeoJSON files contain that data, so share them with care.</p>}
    {tab === 'web' && <SaveWebMap />}
    {tab === 'png' && <div className="split"><div className="preview">{shot ? <img src={shot} alt="Preview of the exported picture" className={busy ? 'dim' : ''} /> : <p>Drawing the preview</p>}</div><div>
      <Select label="Width" value={String(o.width)} options={[{ id: '1600', name: '1600 px, for slides' }, { id: '2400', name: '2400 px, for documents' }, { id: '4000', name: '4000 px, for print' }]} onChange={v => setO({ ...o, width: +v })} />
      <Toggle label="Title" value={o.title} onChange={title => setO({ ...o, title })} /><Toggle label="Legend" value={o.legend} onChange={legend => setO({ ...o, legend })} /><Toggle label="Chart frame" value={o.frame} onChange={frame => setO({ ...o, frame })} />
      <div className="row"><label htmlFor="sub">Subtitle</label><input id="sub" type="text" value={p.subtitle} onChange={e => store.commit(x => ({ ...x, subtitle: e.target.value }), 'subtitle')} onBlur={() => setO({ ...o })} /></div>
      <p className="hint">Fine strokes and textures keep their size, so a larger picture shows more delicate detail.</p><button type="button" className="primary" disabled={busy} onClick={savePng}>{busy ? 'Drawing' : 'Download PNG'}</button></div></div>}
    {tab === 'project' && <div className="stackcol"><h3>Whole project</h3><p>Every layer, its data and its style in one file. Drop it back on this page to continue later.</p><button type="button" className="primary" onClick={() => { download(`${slug(p.title)}.studio.json`, saveProject(p, s.getData)); store.dirty = false; }}>Download project</button>
      <h3>Just the look</h3><p>{l ? `The style of "${l.name}" and the backdrop, without your data. Drop it on this page to apply it to another ${l.geom} layer.` : 'Select a layer first.'}</p><button type="button" disabled={!l} onClick={() => l && download(`${slug(l.name)}.look.json`, saveLook(l, p))}>Download look</button></div>}
    {tab === 'code' && (l && ds ? <div className="stackcol"><p>A complete web page for "{l.name}". Save it beside your GeoJSON file and open it through a web server.</p><pre tabIndex={0}>{code.replace(/data:image\/png;base64,[A-Za-z0-9+/=]+/g, 'data:image/png;base64,…')}</pre><div className="actions"><button type="button" className="primary" onClick={() => download(`${slug(l.name)}.html`, code, 'text/html')}>Download page</button>
      <button type="button" onClick={() => navigator.clipboard.writeText(code).then(() => store.toast('Code copied.'), () => store.toast('The browser blocked copying. Use Download page.', 'error'))}>Copy code</button><button type="button" onClick={() => download(`${slug(l.name)}.geojson`, JSON.stringify(store.engine?.live.get(l.id)?.plan.data ?? ds))}>Download GeoJSON</button></div></div> : <p>Select a layer first.</p>)}
    {tab === 'pro' && (l && ds ? <div className="stackcol"><p>A layer file with the symbology of "{l.name}". <strong>Beta:</strong> it has not been checked in ArcGIS Pro yet.</p><ul>{proNotes(l).map(n => <li key={n}>{n}</li>)}</ul><button type="button" className="primary" onClick={() => download(`${slug(l.name)}.lyrx`, JSON.stringify(toLyrx(l, ds), null, 2))}>Download .lyrx</button>
      <h3>Style file (.stylx)</h3><p>Adds the symbol to your ArcGIS Pro gallery, ready for any layer. In Pro: Insert, Add Style. <strong>Beta</strong>, like the layer file. Styles made by other people keep their own terms.</p><div className="actions"><button type="button" disabled={busy} onClick={() => saveStylx(l.name, [toStyleItem(l.geom, l.style.origin?.name ?? l.name, l.style, l.style.origin?.set)])}>Download this style</button>{mine.length > 0 && <button type="button" disabled={busy} onClick={() => saveStylx('my styles', mine.map(x => toStyleItem(x.geom, x.name, x.look, x.set, x.tags)))}>Download all {mine.length} of My styles</button>}</div></div> : <p>Select a layer first.</p>)}
  </Dialog>;
}
