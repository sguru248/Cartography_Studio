import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { onPictures } from '../symbology/pictures';
import type { Geom, SymLayer } from '../model/project';
import type { Ctx } from '../symbology/cim';
import { luminance, rampById, type Ramp } from '../symbology/palettes';
import { drawSwatch } from '../symbology/swatch';

const P: Record<string, string> = {
  undo: 'M8 5 4 9l4 4M4 9h9a5 5 0 0 1 0 10h-3', redo: 'm16 5 4 4-4 4M20 9h-9a5 5 0 0 0 0 10h3', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'm6 6 12 12M18 6 6 18',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z', eyeoff: 'm4 4 16 16M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6 7.6A16 16 0 0 0 2.500 12S6 18.500 12 18.500a9 9 0 0 0 3.600-.7',
  up: 'm6 15 6-6 6 6', down: 'm6 9 6 6 6-6', trash: 'M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7', frame: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', moon: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10Z',
  poster: 'M5 3.500h14v17H5zM5 10l5-2 9 4M12.500 3.500 9 15M5 15h14M9 18h6',
  copy: 'M9 9h10v10H9zM5 15V5h10', user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.500 20c.6-3.600 3.600-5.500 7.500-5.500s6.900 1.900 7.500 5.500', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.800v4.400M8 14.800v4.400', compare: 'M12 3v18M4 6h5v12H4M20 6h-5v12h5', export: 'M12 15V4M8 8l4-4 4 4M5 14v5.500h14V14', link: 'M10 14 20 4M14 4h6v6M18 13v6H5V6h6',
};
export const Icon = ({ n, s = 18 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;
export const IconBtn = ({ n, label, onClick, disabled, on }: { n: string; label: string; onClick: () => void; disabled?: boolean; on?: boolean }) =>
  <button type="button" className={`icon ${on ? 'on' : ''}`} aria-label={label} title={label} onClick={onClick} disabled={disabled}><Icon n={n} /></button>;

export function Slider({ label, value, min, max, step = 1, unit = '', onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const id = useId(); const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return <div className="row slider"><label htmlFor={id}>{label}</label>
    <input id={id} type="range" min={min} max={max} step={step} value={value} style={{ ['--p' as any]: `${((clamp(value) - min) / (max - min)) * 100}%` }} onChange={e => onChange(+e.target.value)} />
    <span className="num"><input type="number" aria-label={`${label} value`} min={min} max={max} step={step} value={+value.toFixed(3)} onChange={e => e.target.value !== '' && Number.isFinite(+e.target.value) && onChange(clamp(+e.target.value))} />{unit}</span></div>;
}
export function Select({ label, value, options, onChange }: { label: string; value: string; options: { id: string; name: string }[]; onChange: (v: string) => void }) {
  const id = useId(); return <div className="row"><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>;
}
export function Color({ label, value, onChange, bare }: { label: string; value: string; onChange: (v: string) => void; bare?: boolean }) {
  const id = useId(); const v = value.slice(0, 7); const input = <input id={id} type="color" value={v} aria-label={label} title={label} onChange={e => onChange(e.target.value)} />;
  return bare ? input : <div className="row"><label htmlFor={id}>{label}</label><span className="colorbox">{input}<code>{v}</code></span></div>;
}
export const Toggle = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) =>
  <label className="toggle"><input type="checkbox" role="switch" checked={value} onChange={e => onChange(e.target.checked)} /><i aria-hidden="true" /><span>{label}</span></label>;
export const Section = ({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) => <section className="section"><header><h3>{title}</h3>{aside}</header>{children}</section>;

export function Swatch({ stack, geom, ctx, w = 38, h = 22, mask, top }: { stack: SymLayer[]; geom: Geom; ctx: Ctx; w?: number; h?: number; mask?: boolean; top?: number }) {
  const ref = useRef<HTMLCanvasElement>(null); const [, redraw] = useState(0); const pics = stack.some(l => l.cim);
  useEffect(() => (pics ? onPictures(() => redraw(x => x + 1)) : undefined), [pics]);
  useEffect(() => { const c = ref.current!; const d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = h * d; const g = c.getContext('2d')!; g.scale(d, d); drawSwatch(g, w, h, stack, geom, ctx, { mask, top, light: luminance(getComputedStyle(c).getPropertyValue('--panel').trim() || '#ffffff') > 0.5 }); });
  return <canvas ref={ref} className="swatch" style={{ width: w, height: h }} aria-hidden="true" />;
}
export const RampBar = ({ ramp, reverse }: { ramp: Ramp; reverse?: boolean }) => {
  const c = reverse ? [...ramp.colors].reverse() : ramp.colors; const n = c.length;
  return <span className="rampbar" style={{ background: ramp.type === 'categorical' ? `linear-gradient(90deg, ${c.map((x, i) => `${x} ${(i / n) * 100}% ${((i + 1) / n) * 100}%`).join(',')})` : `linear-gradient(90deg, ${c.join(',')})` }} />;
};
export const rampName = (id: string) => rampById(id).name;

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => e.target === ref.current && onClose()}><div className="dialog"><header><h2>{title}</h2><IconBtn n="close" label="Close" onClick={onClose} /></header>{children}</div></dialog>;
}
