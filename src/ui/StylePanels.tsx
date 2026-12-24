import { useState } from 'react';
import { uid, type EffectSettings, type Fx, type LayerKind, type LayerStyle, type Paint, type SymLayer } from '../model/project';
import { resolveHex } from '../symbology/cim';
import { luminance } from '../symbology/palettes';
import { TEXTURES } from '../symbology/textures';
import { Color, Icon, IconBtn, Section, Select, Slider, Swatch, Toggle } from './bits';
import { store, useStore } from './store';

const KINDS: { id: LayerKind; name: string; geoms: string[]; make: () => Partial<SymLayer> }[] = [
  { id: 'stroke', name: 'Line', geoms: ['line', 'polygon'], make: () => ({ width: 2 }) }, { id: 'fill', name: 'Solid fill', geoms: ['polygon'], make: () => ({ paint: { c: 'main', a: 0.5 } }) },
  { id: 'hatch', name: 'Hatching', geoms: ['polygon'], make: () => ({ width: 1, sep: 6, angle: 45 }) }, { id: 'gradfill', name: 'Gradient fill', geoms: ['polygon'], make: () => ({ angle: 90, paint2: { c: 'accent' } }) },
  { id: 'texture', name: 'Texture fill', geoms: ['polygon'], make: () => ({ tex: 'watercolor', size: 150 }) }, { id: 'gradstroke', name: 'Gradient line', geoms: ['line', 'polygon'], make: () => ({ width: 8, method: 'AcrossLine', paint2: { c: 'main', a: 0 } }) },
  { id: 'texstroke', name: 'Textured line', geoms: ['line', 'polygon'], make: () => ({ tex: 'chalk', width: 4 }) }, { id: 'marker', name: 'Markers', geoms: ['point', 'line', 'polygon'], make: () => ({ shape: 'circle', size: 6, step: 14 }) },
];
const SHAPE_OPTS = ['circle', 'square', 'diamond', 'triangle', 'cross', 'star', 'hexagon', 'bar', 'pin'].map(id => ({ id, name: id[0].toUpperCase() + id.slice(1) }));

function PaintEditor({ label, paint, onChange, ctx }: { label: string; paint: Paint; onChange: (p: Paint) => void; ctx: { main: string; accent: string } }) {
  const own = paint.c.startsWith('#');
  return <><div className="row"><span className="lab">{label}</span><span className="paint"><select aria-label={`${label} source`} value={own ? 'own' : paint.c} onChange={e => onChange({ ...paint, c: e.target.value === 'own' ? resolveHex(paint, ctx) : e.target.value, mix: undefined })}><option value="main">Main colour</option><option value="accent">Accent</option><option value="own">Fixed</option></select>{own && <Color bare label={label} value={paint.c} onChange={c => onChange({ ...paint, c })} />}</span></div>
    {!own && <Slider label="Lighter / darker" value={paint.mix ?? 0} min={-1} max={1} step={0.05} onChange={mix => onChange({ ...paint, mix })} />}
    <Slider label="Opacity" value={Math.round((paint.a ?? 1) * 100)} min={0} max={100} unit="%" onChange={a => onChange({ ...paint, a: a / 100 })} /></>;
}

function LayerEditor({ l, set, geom, ctx }: { l: SymLayer; set: (p: Partial<SymLayer>, tag?: string) => void; geom: string; ctx: { main: string; accent: string } }) {
  const fx = l.fx ?? {}; const setFx = (p: Partial<Fx>, tag: string) => set({ fx: { ...fx, ...p } }, tag); const line = ['stroke', 'gradstroke', 'texstroke'].includes(l.kind);
  return <div className="editor">
    <PaintEditor label="Colour" paint={l.paint} ctx={ctx} onChange={p => set({ paint: l.kind === 'cim' && p.c.startsWith('#') && !l.paint.c.startsWith('#') ? { ...p, c: l.own ?? p.c } : p }, 'paint')} />
    {l.kind === 'cim' && <><Slider label="Size" value={l.mul ?? 1} min={0.2} max={5} step={0.05} unit="×" onChange={mul => set({ mul }, 'mul')} /><p className="hint">An original ArcGIS symbol layer. Choose Fixed to keep its published colour while the main colour changes.</p></>}
    {(l.kind === 'gradfill' || l.kind === 'gradstroke') && <PaintEditor label="Fades to" paint={l.paint2 ?? { ...l.paint, a: 0 }} ctx={ctx} onChange={p => set({ paint2: p }, 'paint2')} />}
    {(line || l.kind === 'hatch') && <Slider label="Width" value={l.width ?? 1} min={0.2} max={40} step={0.1} unit="pt" onChange={width => set({ width }, 'width')} />}
    {l.kind === 'hatch' && <><Slider label="Spacing" value={l.sep ?? 6} min={1.5} max={40} step={0.5} unit="pt" onChange={sep => set({ sep }, 'sep')} /></>}
    {['hatch', 'gradfill', 'marker', 'texture'].includes(l.kind) && <Slider label="Angle" value={l.angle ?? (l.kind === 'hatch' ? 45 : l.kind === 'gradfill' ? 90 : 0)} min={-180} max={180} unit="°" onChange={angle => set({ angle }, 'angle')} />}
    {l.kind === 'gradstroke' && <Select label="Direction" value={l.method ?? 'AcrossLine'} options={[{ id: 'AcrossLine', name: 'Across the line' }, { id: 'AlongLine', name: 'Along the line' }]} onChange={v => set({ method: v as any })} />}
    {(l.kind === 'texture' || l.kind === 'texstroke') && <Select label="Texture" value={l.tex ?? ''} options={TEXTURES.filter(t => (l.kind === 'texstroke' ? t.use === 'stroke' : t.use === 'fill' || t.id === 'paper' || t.id === 'linen'))} onChange={tex => set({ tex })} />}
    {l.kind === 'texture' && <Slider label="Texture size" value={l.size ?? 96} min={20} max={400} unit="pt" onChange={size => set({ size }, 'size')} />}
    {l.kind === 'marker' && <>
      <Select label="Shape" value={l.tex ? `tex:${l.tex}` : l.shape ?? 'circle'} options={[...SHAPE_OPTS, ...TEXTURES.filter(t => t.use === 'marker').map(t => ({ id: `tex:${t.id}`, name: t.name }))]} onChange={v => set(v.startsWith('tex:') ? { tex: v.slice(4), shape: undefined } : { shape: v as any, tex: undefined })} />
      <Slider label="Size" value={l.size ?? 8} min={0.5} max={100} step={0.5} unit="pt" onChange={size => set({ size }, 'size')} />
      {geom !== 'point' && <><Select label="Placement" value={l.place ?? (geom === 'polygon' ? 'fixed' : 'along')} options={geom === 'polygon' ? [{ id: 'fixed', name: 'Grid' }, { id: 'random', name: 'Scattered' }, { id: 'center', name: 'Centre' }] : [{ id: 'along', name: 'Along the line' }, { id: 'ends', name: 'At the end' }, { id: 'vertices', name: 'On corners' }, { id: 'center', name: 'Middle' }]} onChange={v => set({ place: v as any })} />
        {!['center', 'ends', 'vertices'].includes(l.place ?? '') && <Slider label="Spacing" value={l.step ?? 12} min={2} max={80} step={0.5} unit="pt" onChange={step => set({ step }, 'step')} />}</>}
      <Slider label="Nudge right" value={l.dx ?? 0} min={-20} max={20} step={0.2} unit="pt" onChange={dx => set({ dx }, 'dx')} /><Slider label="Nudge up" value={l.dy ?? 0} min={-20} max={20} step={0.2} unit="pt" onChange={dy => set({ dy }, 'dy')} /></>}
    {l.kind !== 'marker' && l.kind !== 'cim' && geom !== 'point' && <details open={!!l.fx && Object.values(l.fx).some(Boolean)}><summary>Shape effects</summary>
      {geom === 'polygon' && !line && <Slider label="Hollow band" value={fx.donut ?? 0} min={0} max={40} step={0.5} unit="pt" onChange={v => setFx({ donut: v || undefined }, 'donut')} />}
      {geom === 'polygon' && <Slider label="Ring outside" value={fx.buffer ?? 0} min={0} max={80} step={0.5} unit="pt" onChange={v => setFx({ buffer: v || undefined }, 'buffer')} />}
      <Slider label="Offset" value={fx.offset ?? 0} min={-20} max={20} step={0.2} unit="pt" onChange={v => setFx({ offset: v || undefined }, 'offset')} />
      <Slider label="Wobble" value={fx.wave?.amp ?? 0} min={0} max={10} step={0.1} unit="pt" onChange={v => setFx({ wave: v ? { period: 10, form: 'Random', ...fx.wave, amp: v } : undefined }, 'wave')} />
      {fx.wave && <><Slider label="Wobble length" value={fx.wave.period} min={2} max={60} unit="pt" onChange={v => setFx({ wave: { ...fx.wave!, period: v } }, 'period')} /><Select label="Wobble type" value={fx.wave.form} options={[{ id: 'Random', name: 'Hand drawn' }, { id: 'Sinus', name: 'Smooth wave' }, { id: 'Triangle', name: 'Zigzag' }, { id: 'Square', name: 'Battlement' }]} onChange={v => setFx({ wave: { ...fx.wave!, form: v as any } }, '')} /></>}
      {l.kind === 'stroke' && <DashEditor value={fx.dash} onChange={dash => setFx({ dash }, 'dash')} />}
      {geom === 'line' && l.kind === 'fill' && <><Slider label="Start width" value={fx.taper?.[0] ?? 0} min={0} max={30} step={0.1} unit="pt" onChange={v => setFx({ taper: [v, fx.taper?.[1] ?? 5] }, 'taper')} /><Slider label="End width" value={fx.taper?.[1] ?? 5} min={0} max={30} step={0.1} unit="pt" onChange={v => setFx({ taper: [fx.taper?.[0] ?? 0, v] }, 'taper')} /></>}
    </details>}
    {geom !== 'point' && <Toggle label="Draw beneath all features" value={!!l.under} onChange={under => set({ under })} />}
  </div>;
}
function DashEditor({ value, onChange }: { value?: number[]; onChange: (v?: number[]) => void }) {
  const [text, setText] = useState<string | null>(null); const parse = (t: string) => t.split(/[\s,]+/).map(Number).filter(n => Number.isFinite(n) && n >= 0).slice(0, 12);
  const commit = () => { if (text === null) return; const n = parse(text); onChange(n.length && n.some(x => x > 0) ? (n.length % 2 ? [...n, ...n] : n) : undefined); setText(null); };
  return <div className="row"><label htmlFor="dash">Dash pattern</label><span className="paint"><input id="dash" type="text" placeholder="solid" value={text ?? value?.join(' ') ?? ''} onChange={e => setText(e.target.value)} onBlur={commit} onKeyDown={e => e.key === 'Enter' && commit()} /><select aria-label="Dash presets" value="" onChange={e => onChange(e.target.value ? parse(e.target.value) : undefined)}><option value="">Presets</option><option value="6 4">Dashes</option><option value="1 4">Dots</option><option value="10 3 2 3">Dash dot</option><option value="10 3 2 3 2 3">Dash dot dot</option><option value="3 24 1.5 41 5 33">Ink blots</option></select></span></div>;
}

export function SymbolPanel() {
  const s = useStore(); const l = s.layer; const [open, setOpen] = useState<string | null>(null); if (!l) return <p className="empty">Select a layer first.</p>;
  const st = l.style; const setStack = (stack: SymLayer[], tag = '') => store.style({ stack }, tag); const byData = st.data.method !== 'single'; const original = st.stack.find(x => x.kind === 'cim' && x.base)?.base; const ctx = { main: st.main, accent: st.accent, scale: 1, alpha: 1 };
  const move = (i: number, d: number) => { const a = [...st.stack]; const [x] = a.splice(i, 1); a.splice(i + d, 0, x); setStack(a); };
  return <>
    <Section title="Colours and size" aside={original && (original !== st.main || byData) ? <button type="button" onClick={() => store.style({ main: original, data: { ...st.data, method: 'single' } })}>Original colours</button> : undefined}>
      <Color label={byData ? 'Main (set by data)' : 'Main colour'} value={st.main} onChange={main => store.style({ main }, 'main')} /><Color label="Accent" value={st.accent} onChange={accent => store.style({ accent }, 'accent')} />
      {l.geom !== 'polygon' && <Slider label="Overall size" value={st.scale} min={0.2} max={5} step={0.05} unit="×" onChange={scale => store.style({ scale }, 'scale')} />}
    </Section>
    <Section title="Symbol layers" aside={<select aria-label="Add a symbol layer" value="" onChange={e => { const k = KINDS.find(x => x.id === e.target.value); if (!k) return; const id = uid('s'); setStack([{ id, name: k.name, kind: k.id, on: true, paint: { c: 'main' }, ...k.make() }, ...st.stack]); setOpen(id); }}><option value="">Add layer…</option>{KINDS.filter(k => k.geoms.includes(l.geom)).map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</select>}>
      <p className="hint">The top row draws on top.</p>
      <ul className="stack">{st.stack.map((x, i) => <li key={x.id} className={open === x.id ? 'open' : ''}><div className="stackrow">
        <button type="button" className="grow" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}><Swatch stack={[{ ...x, on: true }]} geom={l.geom} ctx={ctx} w={34} h={20} /><span className={x.on ? '' : 'off'}>{x.name}</span></button>
        <IconBtn n={x.on ? 'eye' : 'eyeoff'} label={x.on ? `Hide ${x.name}` : `Show ${x.name}`} onClick={() => setStack(st.stack.map(y => (y.id === x.id ? { ...y, on: !y.on } : y)))} />
        <IconBtn n="up" label={`Move ${x.name} up`} disabled={i === 0} onClick={() => move(i, -1)} /><IconBtn n="down" label={`Move ${x.name} down`} disabled={i === st.stack.length - 1} onClick={() => move(i, 1)} /></div>
        {open === x.id && <><LayerEditor l={x} geom={l.geom} ctx={st} set={(p, tag = '') => setStack(st.stack.map(y => (y.id === x.id ? { ...y, ...p } : y)), tag && x.id + tag)} />
          <div className="actions"><button type="button" onClick={() => { const c = { ...structuredClone(x), id: uid('s'), name: `${x.name} copy` }; setStack(st.stack.flatMap(y => (y.id === x.id ? [c, y] : [y]))); }}><Icon n="copy" s={15} /> Duplicate</button><button type="button" onClick={() => setStack(st.stack.filter(y => y.id !== x.id))}><Icon n="trash" s={15} /> Delete</button></div></>}
      </li>)}</ul>
      {!st.stack.some(x => x.on) && <p className="note">Nothing is visible. Turn on or add a symbol layer.</p>}
    </Section></>;
}

const BLENDS: [string, string[]][] = [['Normal', ['normal']], ['Darken', ['multiply', 'darken', 'color-burn']], ['Lighten', ['screen', 'lighten', 'plus', 'color-dodge']], ['Contrast', ['overlay', 'soft-light', 'hard-light', 'vivid-light']], ['Colour', ['color', 'hue', 'saturation', 'luminosity']], ['Difference', ['difference', 'exclusion', 'invert']]];
export function EffectsPanel() {
  const s = useStore(); const l = s.layer; if (!l) return <p className="empty">Select a layer first.</p>;
  const st = l.style, e = st.effects; const set = (p: Partial<EffectSettings>, tag: string) => store.style({ effects: { ...e, ...p } }, tag); const paused = ['heat', 'cluster'].includes(st.data.method); const sh = e.shadow;
  return <>
    {paused && <p className="note">Heatmaps and clusters cannot use glow, shadow or blur. Opacity and blending still work.</p>}
    <Section title="Blend with the map"><div className="row"><label htmlFor="blend">Blend mode</label><select id="blend" value={st.blend} onChange={x => store.style({ blend: x.target.value })}>{BLENDS.map(([g, m]) => <optgroup key={g} label={g}>{m.map(x => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1).replace('-', ' ')}</option>)}</optgroup>)}</select></div>
      <Slider label="Opacity" value={Math.round(st.opacity * 100)} min={0} max={100} unit="%" onChange={v => store.style({ opacity: v / 100 }, 'opacity')} /></Section>
    <Section title="Light and shadow">
      <Slider label="Bloom" value={e.bloom ?? 0} min={0} max={4} step={0.1} onChange={v => set({ bloom: v || undefined }, 'bloom')} /><Slider label="Blur" value={e.blur ?? 0} min={0} max={30} step={0.5} unit="px" onChange={v => set({ blur: v || undefined }, 'blur')} />
      <Toggle label="Drop shadow" value={!!sh} onChange={v => set({ shadow: v ? { x: 2, y: 3, blur: 5, color: '#00000088' } : undefined }, '')} />
      {sh && <><Slider label="Shadow right" value={sh.x} min={-20} max={20} step={0.5} unit="px" onChange={x => set({ shadow: { ...sh, x } }, 'shx')} /><Slider label="Shadow down" value={sh.y} min={-20} max={20} step={0.5} unit="px" onChange={y => set({ shadow: { ...sh, y } }, 'shy')} /><Slider label="Softness" value={sh.blur} min={0} max={30} step={0.5} unit="px" onChange={blur => set({ shadow: { ...sh, blur } }, 'shb')} /><Color label="Shadow colour" value={sh.color} onChange={c => set({ shadow: { ...sh, color: c + (sh.color.slice(7) || 'ff') } }, 'shc')} /></>}
      {l.geom === 'polygon' && <><Toggle label="Inner glow mask" value={!!st.mask} onChange={v => store.style({ mask: v ? { width: 16, blur: 6 } : undefined })} />{st.mask && <><Slider label="Glow width" value={st.mask.width} min={2} max={60} unit="pt" onChange={width => store.style({ mask: { ...st.mask!, width } }, 'maskw')} /><Slider label="Glow softness" value={st.mask.blur} min={0} max={25} unit="px" onChange={blur => store.style({ mask: { ...st.mask!, blur } }, 'maskb')} /></>}</>}
    </Section>
    <Section title="Colour adjustments">
      {([['Brightness', 'brightness', 1, 0, 3], ['Contrast', 'contrast', 1, 0, 3], ['Saturation', 'saturate', 1, 0, 3], ['Hue', 'hue', 0, -180, 180], ['Greyscale', 'grayscale', 0, 0, 1], ['Sepia', 'sepia', 0, 0, 1], ['Invert', 'invert', 0, 0, 1]] as const).map(([n, k, d, a, b]) => <Slider key={k} label={n} value={(e[k] as number) ?? d} min={a} max={b} step={k === 'hue' ? 1 : 0.05} onChange={v => set({ [k]: v === d ? undefined : v }, k)} />)}
      <button type="button" className="wide-btn" onClick={() => store.style({ effects: {}, blend: 'normal', opacity: 1, mask: undefined })}>Clear all effects</button></Section></>;
}

export const FONTS = ['Avenir Next LT Pro', 'Merriweather', 'Playfair Display', 'IM FELL DW Pica PRO', 'Old Standard TT', 'Alegreya', 'Noto Serif', 'Noto Sans', 'Josefin Sans', 'Montserrat', 'Barlow', 'Oswald', 'Ubuntu', 'Homemade Apple', 'Just Another Hand', 'Coming Soon', 'Walter Turncoat', 'Cabin Sketch', 'Redressed', 'Amarante', 'Rye', 'Special Elite', 'Orbitron', 'Black Ops One', 'Abril Fatface'];
export function LabelsPanel() {
  const s = useStore(); const l = s.layer; if (!l) return <p className="empty">Select a layer first.</p>;
  const b = l.style.labels; const set = (p: Partial<LayerStyle['labels']>, tag = '') => store.style({ labels: { ...b, ...p } }, tag && `lab${tag}`); const guess = l.fields.find(f => /name|title|label/i.test(f.name)) ?? l.fields.find(f => f.type === 'string') ?? l.fields[0];
  if (!l.fields.length) return <p className="empty">This layer has no attributes to label with.</p>;
  return <><Section title="Labels"><Toggle label="Show labels" value={b.on} onChange={on => set({ on, field: b.field ?? guess?.name, ...(on && b.color === '#2b2622' && b.halo === '#fffdf6' && luminance(store.project.backdrop.color) < 0.3 ? { color: '#fbf6e6', halo: '#10181c' } : {}) })} />
    {b.on && <><Select label="Text from" value={b.field ?? ''} options={l.fields.map(f => ({ id: f.name, name: f.alias }))} onChange={field => set({ field })} />
      <Select label="Typeface" value={b.font} options={FONTS.map(f => ({ id: f, name: f }))} onChange={font => set({ font })} /><Slider label="Size" value={b.size} min={6} max={40} step={0.5} unit="pt" onChange={size => set({ size }, 'size')} />
      <Color label="Text colour" value={b.color} onChange={color => set({ color }, 'color')} /><Color label="Halo colour" value={b.halo} onChange={halo => set({ halo }, 'halo')} /><Slider label="Halo width" value={b.haloSize} min={0} max={6} step={0.25} unit="pt" onChange={haloSize => set({ haloSize }, 'hs')} />
      <Toggle label="Bold" value={!!b.bold} onChange={bold => set({ bold })} /><Toggle label="Italic" value={!!b.italic} onChange={italic => set({ italic })} />
      {l.geom === 'point' && <Select label="Position" value={b.placement} options={[{ id: 'auto', name: 'Upper right' }, { id: 'above-center', name: 'Above' }, { id: 'below-center', name: 'Below' }, { id: 'center-right', name: 'Right' }, { id: 'center-left', name: 'Left' }, { id: 'center-center', name: 'On the point' }]} onChange={placement => set({ placement })} />}
      <button type="button" className="wide-btn" onClick={() => { const z = store.engine?.view.scale; if (z) set({ minScale: b.minScale ? undefined : Math.ceil(z * 1.02) }); }}>{b.minScale ? 'Show at every zoom' : 'Hide when zoomed out further than this'}</button></>}
  </Section></>;
}
