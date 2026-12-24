import { useRef, useState } from 'react';
import { ACCEPT } from '../io/import';
import { templateById } from '../symbology/templates';
import { ArcgisBrowser } from './ArcgisBrowser';
import { thumb } from './Gallery';
import { store, useStore } from './store';

export const SAMPLES = [
  { name: 'Island atlas', note: 'Districts, rivers and towns', files: ['districts', 'rivers', 'towns'], pic: 'political-band', t: { districts: 'political-band', rivers: 'tapered-river', towns: 'ink-ring' }, backdrop: 'sea' },
  { name: 'Paper relief', note: 'Elevation bands', files: ['elevation'], pic: 'paper-cut', t: { elevation: 'paper-cut' }, backdrop: 'sea', field: 'elevation' },
  { name: 'Night rivers', note: 'Glowing lines and towns', files: ['rivers', 'towns'], pic: 'lightsaber', t: { rivers: 'lightsaber', towns: 'firefly' }, backdrop: 'night' },
] as const;
export async function openSample(x: (typeof SAMPLES)[number]) {
  const first = !store.project.layers.length;
  await store.openSample([...x.files], x.t as any, x.name, x.backdrop);
  if ('field' in x) store.styleData({ method: 'color', field: x.field, classes: 8, classification: 'equal', ramp: 'moss', reverse: true });
  if (first) store.forgetHistory();
}
const SHOW = ['watercolor', 'firefly-zone', 'plastic-bricks', 'pen-ink-line', 'glassy-orb', 'chalkboard', 'cross-stitch', 'firefly', 'wave-water', 'water-lines', 'felt', 'ink-stipple'];

export function AddData({ compact }: { compact?: boolean }) {
  const file = useRef<HTMLInputElement>(null); const [url, setUrl] = useState(''); const s = useStore(); const [tab, setTab] = useState<'file' | 'arcgis'>('file');
  return <div className={compact ? 'add compact' : 'add'}>
    <div className="sources" role="group" aria-label="Where the data comes from"><button type="button" aria-pressed={tab === 'file'} onClick={() => setTab('file')}>File or link</button><button type="button" aria-pressed={tab === 'arcgis'} onClick={() => setTab('arcgis')}>ArcGIS</button></div>
    {tab === 'arcgis' ? <ArcgisBrowser /> : <>
    <button type="button" className="drop" onClick={() => file.current?.click()} disabled={!!s.ui.busy}><b>{s.ui.busy || 'Choose a map file'}</b><span>or drop it anywhere on this page</span><small>Shapefile (.zip or loose files), GeoJSON, KML, KMZ, GPX, TopoJSON, CSV. ArcGIS style files (.stylx, .lyrx) work too</small></button>
    <input ref={file} type="file" multiple accept={ACCEPT} hidden onChange={e => { store.openFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    <form onSubmit={e => { e.preventDefault(); if (url.trim()) store.openUrl(url); }}><label htmlFor={compact ? 'url2' : 'url'}>ArcGIS layer, web map or GeoJSON link</label><div><input id={compact ? 'url2' : 'url'} type="url" placeholder="https://…/FeatureServer/0" value={url} onChange={e => setUrl(e.target.value)} /><button type="submit" disabled={!url.trim() || !!s.ui.busy}>Load</button></div></form></>}
  </div>;
}
export function Start() {
  return <main className="start"><div className="pitch"><p className="mark">Cartography Studio</p><h1>Give your map data a style worth framing.</h1><p className="lede">Drop in a file, pick a look, and see it on your own features. Then adjust every stroke, or export it as it is.</p><AddData /><p className="private">Files are read on your computer. They leave it only if you save a map to your own ArcGIS account.</p>
    <h2>Or start with a sample</h2><div className="samples">{SAMPLES.map(x => <button key={x.name} type="button" onClick={() => openSample(x)}><img src={thumb(x.pic)} alt="" /><span><b>{x.name}</b><small>{x.note}</small></span></button>)}</div>
    <h2>Or make map art</h2><div className="samples"><button type="button" onClick={() => store.setUi({ poster: true, art: 'city' })}><img src={thumb('poster')} alt="" /><span><b>City poster</b><small>Any city’s streets, ready to print</small></span></button><button type="button" onClick={() => store.setUi({ poster: true, art: 'ridges' })}><img src={thumb('ridges')} alt="" /><span><b>Ridgelines</b><small>Mountains drawn as rows of lines</small></span></button><button type="button" onClick={() => store.setUi({ poster: true, art: 'rivers' })}><img src={thumb('rivers-art')} alt="" /><span><b>Rivers</b><small>River basins in colour, anywhere on Earth</small></span></button><button type="button" onClick={() => store.setUi({ poster: true, art: 'people' })}><img src={thumb('people')} alt="" /><span><b>3D population</b><small>Towers where people live</small></span></button></div>
    <p className="about">A fun, non-commercial way to explore Esri symbology. Inspired by <a href="https://www.esri.com/arcgis-blog/author/j_nelson" target="_blank" rel="noreferrer">John Nelson’s ArcGIS Blog posts</a>. Published styles belong to John Nelson, Esri and their other authors, and load from ArcGIS Online under their terms. This site is not made or endorsed by Esri or John Nelson. <a href="./third-party-licences.txt" target="_blank" rel="noreferrer">Library licences</a></p></div>
    <div className="specimens" aria-hidden="true">{SHOW.map(id => <figure key={id}><img src={thumb(id)} alt="" /><figcaption>{templateById(id)?.name}</figcaption></figure>)}</div></main>;
}
