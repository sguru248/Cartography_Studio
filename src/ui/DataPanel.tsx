import type { Classification, DataSettings, Method } from '../model/project';
import { BIVARIATE, RAMPS, rampById } from '../symbology/palettes';
import { classify, formatNumber } from '../symbology/classify';
import { hexCells, METHODS, niceNumber, planLayer, values } from '../symbology/renderers';
import { templateById } from '../symbology/templates';
import { Color, RampBar, Section, Select, Slider, Toggle } from './bits';
import { store, useStore } from './store';

const HOW: { id: Classification; name: string }[] = [{ id: 'quantile', name: 'Equal count (quantile)' }, { id: 'equal', name: 'Equal interval' }, { id: 'natural', name: 'Natural breaks' }, { id: 'stddev', name: 'Standard deviation' }, { id: 'manual', name: 'My own breaks' }];

function Histogram({ v, b }: { v: number[]; b: number[] }) {
  if (v.length < 2) return null; const min = b[0], max = b[b.length - 1]; if (max <= min) return null; const n = 36, bins = new Array(n).fill(0); v.forEach(x => bins[Math.min(n - 1, Math.floor(((x - min) / (max - min)) * n))]++); const top = Math.max(...bins);
  return <svg className="histogram" viewBox="0 0 288 56" role="img" aria-label={`Distribution from ${formatNumber(min)} to ${formatNumber(max)}`}>{bins.map((c, i) => <rect key={i} x={i * 8} width={7} y={50 - (c / top) * 46} height={(c / top) * 46 + 1} />)}{b.slice(1, -1).map((x, i) => <line key={i} x1={((x - min) / (max - min)) * 288} x2={((x - min) / (max - min)) * 288} y1={0} y2={56} />)}</svg>;
}

export function DataPanel() {
  const s = useStore(); const l = s.layer; const ds = l && s.data.get(l.dataId); if (!l || !ds) return <p className="empty">Select a layer first.</p>;
  const d = l.style.data; const nums = l.fields.filter(f => f.type === 'number'); const t = templateById(l.style.template);
  const set = (p: Partial<DataSettings>, tag = '') => store.styleData(p, tag); const opts = (list: typeof nums, none?: string) => [...(none ? [{ id: '', name: none }] : []), ...list.map(f => ({ id: f.name, name: f.alias }))];
  const m = METHODS.find(x => x.id === d.method)!; const numeric = ['color', 'size', 'opacity', 'colorsize'].includes(d.method);
  const pick = (id: Method) => {
    const need = METHODS.find(x => x.id === id)!.needs; const n = (f?: string) => (nums.some(x => x.name === f) ? f : undefined);
    const field = need === 'any' ? d.field ?? l.fields.find(f => f.type === 'string')?.name ?? l.fields[0]?.name : need === 'none' ? undefined : n(d.field) ?? nums[0]?.name;
    const field2 = need === 'two' ? (n(d.field2) !== field && n(d.field2)) || nums.find(f => f.name !== field)?.name : d.field2;
    const fields = need === 'many' ? (d.fields?.filter(n).length ? d.fields.filter(n) : nums.slice(0, id === 'dot' ? 1 : 3).map(f => f.name)) : d.fields;
    const cat = id === 'category' || id === 'predominant' || id === 'dot'; const kind = rampById(d.ramp).type;
    const ramp = id === 'bivariate' ? BIVARIATE[0].id : (id === 'heat' || id === 'hex') && (t?.ramp ?? 'ink') === 'ink' ? 'ember' : id === 'dot' && t?.catRamp === 'atlas' ? 'clear' : cat ? (kind === 'categorical' && RAMPS.some(r => r.id === d.ramp) ? d.ramp : t?.catRamp ?? 'clear') : (kind !== 'categorical' && RAMPS.some(r => r.id === d.ramp) ? d.ramp : t?.ramp ?? 'lagoon');
    set({ method: id, field: field || undefined, field2: field2 || undefined, fields, ramp, norm: ['color', 'size', 'opacity'].includes(id) ? d.norm : undefined, overrides: undefined, breaks: undefined, classification: id === 'hex' ? 'natural' : d.classification === 'manual' ? 'quantile' : d.classification, radius: undefined });
  };
  const plan = planLayer(l, ds); const v = numeric ? values(ds, d.field, d.norm) : []; const b = v.length ? classify(v, d.classes, d.classification, d.breaks) : [];
  const usesRamp = ['category', 'color', 'colorsize', 'predominant', 'heat', 'hex'].includes(d.method) || (d.method === 'dot' && (d.fields?.length ?? 0) > 1); const cat = ['category', 'predominant', 'dot'].includes(d.method);
  const items = plan.legend.type === 'items' && ['category', 'color', 'predominant', 'hex'].includes(d.method) ? plan.legend.items.filter(i => i.key !== '__other') : [];
  return <>
    <Section title="How should the data show?"><div className="methods">{METHODS.filter(x => x.geoms.includes(l.geom) && (x.id !== 'source' || l.style.classes)).map(x => { const off = (x.needs === 'number' && !nums.length) || (x.needs === 'two' && nums.length < 2) || (x.needs === 'many' && nums.length < (x.id === 'dot' ? 1 : 2)) || (x.needs === 'any' && !l.fields.length);
      return <button key={x.id} type="button" disabled={off} title={off ? 'This layer lacks suitable fields' : undefined} aria-pressed={d.method === x.id} onClick={() => pick(x.id)}><b>{x.name}</b><small>{x.hint}</small></button>; })}</div></Section>
    {m.needs !== 'none' || ['heat', 'hex'].includes(d.method) ? <Section title="Fields">
      {m.needs === 'any' && <Select label="Category" value={d.field ?? ''} options={opts(l.fields)} onChange={f => set({ field: f, overrides: undefined })} />}
      {m.needs === 'number' && <><Select label="Amount" value={d.field ?? ''} options={opts(nums)} onChange={f => set({ field: f, breaks: undefined, norm: d.norm === f ? undefined : d.norm })} /><Select label="Divide by" value={d.norm ?? ''} options={opts(nums.filter(f => f.name !== d.field), 'Nothing')} onChange={f => set({ norm: f || undefined, breaks: undefined })} /></>}
      {m.needs === 'two' && <><Select label={d.method === 'colorsize' ? 'Colour' : 'Across'} value={d.field ?? ''} options={opts(nums)} onChange={f => set({ field: f, breaks: undefined })} /><Select label={d.method === 'colorsize' ? 'Size' : 'Up'} value={d.field2 ?? ''} options={opts(nums)} onChange={f => set({ field2: f })} /></>}
      {m.needs === 'many' && <div className="checks">{nums.map(f => <label key={f.name}><input type="checkbox" checked={!!d.fields?.includes(f.name)} onChange={e => set({ fields: e.target.checked ? [...(d.fields ?? []), f.name].slice(-8) : (d.fields ?? []).filter(x => x !== f.name) })} />{f.alias}</label>)}</div>}
      {['heat', 'hex'].includes(d.method) && <Select label="Weight by" value={d.field ?? ''} options={opts(nums, 'Each point counts once')} onChange={f => set({ field: f || undefined })} />}
    </Section> : null}
    {(numeric || d.method === 'hex') && <Section title="Classes">
      {numeric && <Histogram v={v} b={b} />}
      <Select label="Split" value={d.classification} options={d.method === 'hex' || d.method === 'colorsize' ? HOW.slice(0, 4) : HOW} onChange={c => set({ classification: c as Classification, breaks: c === 'manual' ? b.slice(1, -1) : undefined })} />
      {d.classification !== 'manual' ? <Slider label="Classes" value={d.classes} min={2} max={d.method === 'colorsize' ? 5 : 9} onChange={c => set({ classes: c }, 'classes')} />
        : <div className="breaks">{(d.breaks ?? []).map((x, i) => <input key={i} type="number" aria-label={`Break ${i + 1}`} value={+x.toPrecision(6)} onChange={e => { if (e.target.value === '') return; const n = [...(d.breaks ?? [])]; n[i] = +e.target.value; set({ breaks: n }, 'breaks'); }} />)}<button type="button" onClick={() => set({ breaks: [...(d.breaks ?? []), b[b.length - 1] * 0.95] })}>Add</button><button type="button" disabled={(d.breaks?.length ?? 0) < 2} onClick={() => set({ breaks: d.breaks?.slice(0, -1) })}>Remove</button></div>}
    </Section>}
    {['heat', 'cluster', 'hex'].includes(d.method) && <Section title="Detail">{d.method === 'hex' ? <Slider label="Cells across" value={d.radius ?? hexCells(l.count)} min={6} max={90} onChange={r => set({ radius: r }, 'radius')} /> : <Slider label="Radius" value={d.radius ?? (d.method === 'heat' ? 18 : 48)} min={6} max={d.method === 'heat' ? 60 : 120} onChange={r => set({ radius: r }, 'radius')} />}</Section>}
    {d.method === 'dot' && plan.renderer.type === 'dot-density' && <Section title="Dots"><div className="row"><span className="lab">One dot is</span><span className="stepper"><button type="button" onClick={() => set({ dotValue: niceNumber(plan.renderer.dotValue / 2.2) })}>More dots</button><b>{formatNumber(plan.renderer.dotValue)}</b><button type="button" onClick={() => set({ dotValue: niceNumber(plan.renderer.dotValue * 2.2) })}>Fewer dots</button></span></div></Section>}
    {(usesRamp || d.method === 'bivariate') && <Section title="Colours">
      <div className="ramps">{d.method === 'bivariate' ? BIVARIATE.map(x => <button key={x.id} type="button" aria-pressed={d.ramp === x.id} onClick={() => set({ ramp: x.id })}><span className="bigrid small">{[...x.grid].reverse().flat().map((c, i) => <i key={i} style={{ background: c }} />)}</span><small>{x.name}</small></button>)
        : RAMPS.filter(r => (r.type === 'categorical') === cat).map(r => <button key={r.id} type="button" aria-pressed={d.ramp === r.id} onClick={() => set({ ramp: r.id, overrides: undefined })}><RampBar ramp={r} reverse={d.reverse} /><small>{r.name}{r.cb && <em title="Readable with common colour-vision deficiencies">colour-blind safe</em>}</small></button>)}</div>
      {usesRamp && <Toggle label="Reverse order" value={!!d.reverse} onChange={v => set({ reverse: v, overrides: undefined })} />}
      {items.length > 0 && <div className="classes">{items.map(i => <div key={i.key}><Color bare label={`Colour for ${i.label}`} value={i.ctx.main} onChange={c => set({ overrides: { ...d.overrides, [i.key]: c } }, `ov${i.key}`)} /><span>{i.label}</span>{i.count !== undefined && <small>{i.count}</small>}</div>)}</div>}
    </Section>}
    {plan.notes.map(n => <p key={n} className="note">{n}</p>)}
  </>;
}
