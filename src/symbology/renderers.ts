/** Turns a layer style plus its data into everything the map needs: renderers, effects, labels and legend. */
import type { Dataset, EffectSettings, Geom, LabelSettings, MapLayer, Method, SymLayer } from '../model/project';
import { hexbin } from '../io/hexbin';
import { classify, formatNumber } from './classify';
import { compileSymbol, type Ctx } from './cim';
import { BIVARIATE, hexToRgb, rampById, sampleRamp } from './palettes';

export interface LegendItem { key: string; label: string; ctx: Ctx; count?: number; stack?: SymLayer[] }
export type Legend =
  | { type: 'items'; title: string; items: LegendItem[]; geom: Geom; stack: SymLayer[] }
  | { type: 'bivariate'; x: string; y: string; grid: string[][] }
  | { type: 'gradient'; title: string; colors: string[] }
  | { type: 'dots'; items: { label: string; color: string }[]; note: string };

export interface RenderPlan {
  geom: Geom;
  data?: Dataset; // set when the drawn features differ from the source (hexbins)
  renderer: any;
  under?: any;
  mask?: any;
  maskEffect?: string;
  featureReduction?: any;
  effect: string | null;
  blend: string;
  labelingInfo: any[] | null;
  legend: Legend;
  notes: string[];
}

export const METHODS: { id: Method; name: string; hint: string; geoms: Geom[]; needs: 'none' | 'number' | 'any' | 'two' | 'many' }[] = [
  { id: 'single', name: 'One style', hint: 'Every feature looks the same', geoms: ['point', 'line', 'polygon'], needs: 'none' },
  { id: 'category', name: 'Categories', hint: 'A colour for each type', geoms: ['point', 'line', 'polygon'], needs: 'any' },
  { id: 'color', name: 'Colour by amount', hint: 'Low to high along a ramp', geoms: ['point', 'line', 'polygon'], needs: 'number' },
  { id: 'size', name: 'Size by amount', hint: 'Bigger symbol, bigger value', geoms: ['point', 'line', 'polygon'], needs: 'number' },
  { id: 'colorsize', name: 'Colour and size', hint: 'Two numbers in one symbol', geoms: ['point', 'line'], needs: 'two' },
  { id: 'bivariate', name: 'Relationship', hint: 'How two numbers vary together', geoms: ['point', 'line', 'polygon'], needs: 'two' },
  { id: 'opacity', name: 'Fade by amount', hint: 'Low values melt away', geoms: ['point', 'line', 'polygon'], needs: 'number' },
  { id: 'predominant', name: 'Which is highest', hint: 'The winning field sets the colour', geoms: ['point', 'line', 'polygon'], needs: 'many' },
  { id: 'dot', name: 'Dot density', hint: 'Scattered dots add up to totals', geoms: ['polygon'], needs: 'many' },
  { id: 'heat', name: 'Heatmap', hint: 'Where points concentrate', geoms: ['point'], needs: 'none' },
  { id: 'cluster', name: 'Clusters', hint: 'Group nearby points with counts', geoms: ['point'], needs: 'none' },
  { id: 'hex', name: 'Hexbins', hint: 'Count points in a honeycomb', geoms: ['point'], needs: 'none' },
  { id: 'source', name: 'As published', hint: 'The classes this layer came with', geoms: ['point', 'line', 'polygon'], needs: 'none' },
];

const ref = (f: string) => `$feature[${JSON.stringify(f)}]`;
const ratioExpr = (f: string, n: string) => `IIf(IsEmpty(${ref(f)}) || IsEmpty(${ref(n)}) || ${ref(n)} == 0, null, ${ref(f)} / ${ref(n)})`;

export function values(ds: Dataset, field?: string, norm?: string): number[] {
  if (!field) return [];
  const out: number[] = [];
  for (const f of ds.features) {
    const v = f.properties[field]; if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    if (norm) { const d = f.properties[norm]; if (typeof d === 'number' && d !== 0) out.push(v / d); } else out.push(v);
  }
  return out;
}
export function categories(ds: Dataset, field?: string): { value: string | number; count: number }[] {
  if (!field) return [];
  const m = new Map<string | number, number>();
  for (const f of ds.features) { const v = f.properties[field]; if (v !== null && v !== undefined && v !== '') m.set(v, (m.get(v) ?? 0) + 1); }
  return [...m].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || String(a.value).localeCompare(String(b.value), 'en', { numeric: true }));
}
/** Fewer points get larger cells, so counts stay meaningful. */
export const hexCells = (n: number) => Math.round(Math.max(8, Math.min(40, Math.sqrt(n) * 1.1)));
/** Expected peak density with the layer framed on screen, so the hottest spot reaches the top of the ramp. */
export function heatPeak(ds: Dataset, radius: number, field?: string): number {
  const pts = ds.features.flatMap(f => { const w = field ? Math.max(0, Number(f.properties[field]) || 0) : 1; const c = f.geometry.coordinates; return (f.geometry.type === 'MultiPoint' ? c : [c]).map((q: number[]) => [q[0], q[1], w]); });
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cell = ((Math.max(x1 - x0, y1 - y0) || 1) * radius * 2) / 600; const sums = new Map<string, number>(); let one = 0;
  for (const [x, y, w] of pts) { const k = `${Math.floor((x - x0) / cell)},${Math.floor((y - y0) / cell)}`; sums.set(k, (sums.get(k) ?? 0) + w); one = Math.max(one, w); }
  let top = 0; for (const s of sums.values()) top = Math.max(top, s); const kernel = 3 / (Math.PI * radius * radius);
  return Math.max(1e-9, Math.max(top * 0.36, one) * kernel);
}
export const MAX_CATEGORIES = 24;

export function effectString(e: EffectSettings): string | null {
  const p: string[] = [];
  if (e.brightness !== undefined && e.brightness !== 1) p.push(`brightness(${e.brightness})`);
  if (e.contrast !== undefined && e.contrast !== 1) p.push(`contrast(${e.contrast})`);
  if (e.saturate !== undefined && e.saturate !== 1) p.push(`saturate(${e.saturate})`);
  if (e.hue) p.push(`hue-rotate(${e.hue}deg)`);
  if (e.grayscale) p.push(`grayscale(${e.grayscale})`);
  if (e.sepia) p.push(`sepia(${e.sepia})`);
  if (e.invert) p.push(`invert(${e.invert})`);
  if (e.blur) p.push(`blur(${e.blur}px)`);
  if (e.bloom) p.push(`bloom(${e.bloom}, 1px, 0)`);
  if (e.shadow) p.push(`drop-shadow(${e.shadow.x}px ${e.shadow.y}px ${e.shadow.blur}px ${e.shadow.color})`);
  return p.length ? p.join(' ') : null;
}

export function labeling(l: LabelSettings, geom: Geom): any[] | null {
  if (!l.on || !l.field) return null;
  const auto = { point: 'above-right', line: 'center-along', polygon: 'always-horizontal' }[geom];
  return [{
    labelExpressionInfo: { expression: ref(l.field) },
    labelPlacement: l.placement === 'auto' || geom !== 'point' ? auto : l.placement,
    minScale: l.minScale ?? 0, maxScale: 0,
    symbol: { type: 'text', color: l.color, haloColor: l.halo, haloSize: l.haloSize, font: { family: l.font, size: l.size, weight: l.bold ? 'bold' : 'normal', style: l.italic ? 'italic' : 'normal' } },
  }];
}

/** Graduated sizes on polygons are drawn as centred discs over the unchanged base symbol. */
const discs = (scale: number): SymLayer[] => [{
  id: 'disc', name: 'Value disc', kind: 'marker', on: true, shape: 'circle', place: 'center', size: 9 * scale,
  paint: { c: 'accent', a: 0.82 }, outline: { paint: { c: '#ffffff' }, width: 1 },
}];

export function sizeSteps(n: number): number[] { return Array.from({ length: n }, (_, i) => 0.55 + (n < 2 ? 0.5 : (i / (n - 1)) * 2.1)); }

/** Wobble and taper turn each line into hundreds of segments. Past this size they can exhaust the graphics card. */
export const HEAVY = { features: 3000, vertices: 250000 };
const sizes = new WeakMap<Dataset, boolean>();
export function isHeavy(ds: Dataset): boolean {
  let h = sizes.get(ds); if (h !== undefined) return h;
  h = ds.features.length > HEAVY.features;
  if (!h) { let n = 0; const walk = (c: any) => { if (typeof c[0]?.[0] === 'number') n += c.length; else if (Array.isArray(c[0])) for (const q of c) walk(q); }; for (const f of ds.features) walk(f.geometry.coordinates); h = n > HEAVY.vertices; }
  sizes.set(ds, h); return h;
}
const slow = (l: SymLayer) => !!(l.fx?.wave || l.fx?.taper || l.cim?.effects?.some((e: any) => /Wave|Taper/.test(e.type)));
const lighten = (stack: SymLayer[]) => stack.map((l): SymLayer => {
  if (l.kind === 'cim' && slow(l)) {
    const t = l.cim.effects.find((e: any) => /Taper/.test(e.type)); const { effects, ...rest } = l.cim; const keep = effects.filter((e: any) => !/Wave|Taper/.test(e.type));
    return { ...l, cim: t && rest.color ? { type: 'CIMSolidStroke', enable: true, color: rest.color, width: ((t.fromWidth ?? 0) + (t.toWidth ?? 2)) / 2, capStyle: 'Round', joinStyle: 'Round', miterLimit: 10, effects: keep } : { ...rest, effects: keep } };
  }
  if (!l.fx?.wave && !l.fx?.taper) return l; const { wave, taper, ...fx } = l.fx;
  return taper ? { ...l, kind: 'stroke', width: (taper[0] + taper[1]) / 2, fx } : { ...l, fx };
});

export function planLayer(layer: Pick<MapLayer, 'geom' | 'name' | 'style'>, ds: Dataset): RenderPlan {
  const { geom } = layer; const notes: string[] = []; let style = layer.style; const d = style.data;
  if (geom !== 'point' && isHeavy(ds) && style.stack.some(l => l.on && slow(l))) {
    style = { ...style, stack: lighten(style.stack) }; notes.push('This is a large layer, so wobble and taper are left out to keep the map fast.');
  }
  const base: Ctx = { main: style.main, accent: style.accent, scale: style.scale, alpha: 1 };
  const top = style.stack.filter(l => !l.under), low = style.stack.filter(l => l.under);
  const maskStack: SymLayer[] | null = style.mask && geom === 'polygon'
    ? [{ id: 'mask', name: 'mask', kind: 'stroke', on: true, width: style.mask.width, paint: { c: '#000000' } }] : null;

  const plan: RenderPlan = {
    geom, renderer: null, effect: effectString(style.effects), blend: style.blend, notes,
    labelingInfo: labeling(style.labels, geom), legend: { type: 'items', title: '', geom, stack: style.stack, items: [{ key: 'all', label: layer.name, ctx: base }] },
  };
  /** Builds a renderer for the top stack and, when used, matching ones for the under pass. */
  const both = (f: (stack: SymLayer[]) => any) => { plan.renderer = f(top); if (low.some(l => l.on)) plan.under = f(low); };
  const simple = (stack: SymLayer[], ctx = base) => ({ type: 'simple', symbol: compileSymbol(stack, geom, ctx) });
  const single = () => both(s => simple(s));
  if (maskStack) { plan.mask = simple(maskStack, { ...base, scale: 1 }); plan.maskEffect = `blur(${style.mask!.blur}px)`; }

  const muted: Ctx = { ...base, main: '#b9b2a6', alpha: 0.5 };
  const ov = (key: string | number, c: string) => d.overrides?.[String(key)] ?? c;
  const alias = (f?: string) => f ?? '';
  const valueSource = d.norm && d.field ? { valueExpression: ratioExpr(d.field, d.norm), valueExpressionTitle: `${d.field} / ${d.norm}` } : { field: d.field };

  const breaksRenderer = (breaks: number[], ctxs: Ctx[], source: any = valueSource) => (stack: SymLayer[]) => ({
    type: 'class-breaks', ...source, defaultSymbol: compileSymbol(stack, geom, muted), defaultLabel: 'No data',
    classBreakInfos: ctxs.map((ctx, i) => ({ minValue: breaks[i], maxValue: breaks[i + 1], label: rangeLabel(breaks, i), symbol: compileSymbol(stack, geom, ctx) })),
  });
  const classesFor = (field?: string, norm?: string, n = d.classes) => {
    const b = classify(values(ds, field, norm), n, d.classification, field === d.field ? d.breaks : undefined);
    return { b, n: b.length - 1 };
  };

  /** Small marks lose the palest (or, on dark ramps, dimmest) end of a sequential ramp, where they would vanish into the backdrop. */
  const rampFor = (n: number) => {
    const r = rampById(d.ramp); if (geom === 'polygon' || r.type !== 'sequential') return sampleRamp(r, n, d.reverse);
    const extra = Math.max(1, Math.round(n * 0.35)); const c = sampleRamp(r, n + extra, d.reverse); return d.reverse ? c.slice(0, n) : c.slice(extra);
  };
  const need = (ok: boolean) => { if (!ok) { single(); notes.push('Choose a field to see this method.'); } return ok; };

  switch (d.method) {
    case 'category': {
      if (!need(!!d.field)) break;
      const all = categories(ds, d.field); const shown = all.slice(0, MAX_CATEGORIES);
      const ramp = rampById(d.ramp); const cols = sampleRamp(ramp, shown.length, d.reverse);
      if (all.length > shown.length) notes.push(`${all.length} values found. The ${MAX_CATEGORIES} most common have colours, the rest are grey.`);
      const items = shown.map((c, i): LegendItem => ({ key: String(c.value), label: String(c.value), count: c.count, ctx: { ...base, main: ov(c.value, cols[i]) } }));
      both(stack => ({ type: 'unique-value', field: d.field, defaultSymbol: compileSymbol(stack, geom, muted), defaultLabel: 'Other',
        uniqueValueInfos: items.map((it, i) => ({ value: shown[i].value, label: it.label, symbol: compileSymbol(stack, geom, it.ctx) })) }));
      plan.legend = { type: 'items', title: alias(d.field), geom, stack: style.stack, items: all.length > shown.length ? [...items, { key: '__other', label: 'Other', ctx: muted }] : items };
      break;
    }
    case 'color': case 'opacity': case 'size': {
      if (!need(!!d.field)) break;
      const { b, n } = classesFor(d.field, d.norm);
      const cols = rampFor(n); const sizes = sizeSteps(n);
      const ctxs = Array.from({ length: n }, (_, i): Ctx => d.method === 'color' ? { ...base, main: ov(i, cols[i]) }
        : d.method === 'opacity' ? { ...base, alpha: 0.1 + (0.9 * (i + 1)) / n } : { ...base, scale: base.scale * sizes[i] });
      const title = d.norm ? `${d.field} per ${d.norm}` : alias(d.field);
      let legendStack = style.stack;
      if (d.method === 'size' && geom === 'polygon') {
        const mk = (i: number) => [...discs(sizes[i] * base.scale), ...top];
        plan.renderer = { type: 'class-breaks', ...valueSource, defaultSymbol: compileSymbol(top, geom, muted),
          classBreakInfos: ctxs.map((_, i) => ({ minValue: b[i], maxValue: b[i + 1], label: rangeLabel(b, i), symbol: compileSymbol(mk(i), geom, base) })) };
        if (low.some(l => l.on)) plan.under = simple(low);
        legendStack = discs(1);
      } else both(breaksRenderer(b, ctxs));
      plan.legend = { type: 'items', title, geom: d.method === 'size' && geom === 'polygon' ? 'point' : geom, stack: legendStack, items: ctxs.map((ctx, i) => ({ key: String(i), label: rangeLabel(b, i), ctx })) };
      break;
    }
    case 'colorsize': case 'bivariate': {
      if (!need(!!d.field && !!d.field2)) break;
      const n = d.method === 'bivariate' ? 3 : Math.min(5, d.classes);
      const A = classesFor(d.field, undefined, n), B = classesFor(d.field2, undefined, n);
      const cut = (v: string, b: number[]) => `When(${[...b.slice(1, -1).map((x, i) => `${v} <= ${x}, "${i}"`), `"${b.length - 2}"`].join(', ')})`;
      const pick = (v: string, b: number[]) => (b.length > 2 ? cut(v, b) : '"0"');
      const valueExpression = `var a = ${ref(d.field!)}; var b = ${ref(d.field2!)};\nif (IsEmpty(a) || IsEmpty(b)) return "none";\nreturn ${pick('a', A.b)} + "-" + ${pick('b', B.b)};`;
      const grid = (BIVARIATE.find(x => x.id === d.ramp) ?? BIVARIATE[0]).grid;
      const cols = rampFor(A.n), sizes = sizeSteps(B.n);
      const ctxAt = (i: number, j: number): Ctx => d.method === 'bivariate' ? { ...base, main: grid[j][i] } : { ...base, main: ov(i, cols[i]), scale: base.scale * sizes[j] };
      both(stack => ({ type: 'unique-value', valueExpression, valueExpressionTitle: `${d.field} and ${d.field2}`, defaultSymbol: compileSymbol(stack, geom, muted),
        uniqueValueInfos: Array.from({ length: A.n * B.n }, (_, k) => { const i = k % A.n, j = Math.floor(k / A.n); return { value: `${i}-${j}`, label: `${rangeLabel(A.b, i)} / ${rangeLabel(B.b, j)}`, symbol: compileSymbol(stack, geom, ctxAt(i, j)) }; }) }));
      plan.legend = d.method === 'bivariate' ? { type: 'bivariate', x: alias(d.field), y: alias(d.field2), grid }
        : { type: 'items', title: `${d.field} (colour), ${d.field2} (size)`, geom, stack: style.stack, items: [
          ...cols.map((_, i): LegendItem => ({ key: String(i), label: rangeLabel(A.b, i), ctx: ctxAt(i, Math.min(1, B.n - 1)) })),
          ...sizes.map((_, j): LegendItem => ({ key: `size-${j}`, label: rangeLabel(B.b, j), ctx: { ...ctxAt(0, j), main: '#8a837a' } }))] };
      break;
    }
    case 'predominant': {
      const fs = d.fields ?? []; if (!need(fs.length > 1)) break;
      const cols = sampleRamp(rampById(d.ramp), fs.length, d.reverse);
      const valueExpression = `var names = ${JSON.stringify(fs)};\nvar vals = [${fs.map(ref).join(', ')}];\nvar best = null; var win = "none";\nfor (var i in vals) { if (!IsEmpty(vals[i]) && (best == null || vals[i] > best)) { best = vals[i]; win = names[i]; } }\nreturn win;`;
      const items = fs.map((f, i): LegendItem => ({ key: f, label: f, ctx: { ...base, main: ov(f, cols[i]) } }));
      both(stack => ({ type: 'unique-value', valueExpression, valueExpressionTitle: 'Highest value', defaultSymbol: compileSymbol(stack, geom, muted),
        uniqueValueInfos: items.map(it => ({ value: it.key, label: it.label, symbol: compileSymbol(stack, geom, it.ctx) })) }));
      plan.legend = { type: 'items', title: 'Highest value', geom, stack: style.stack, items };
      break;
    }
    case 'dot': {
      const fs = d.fields?.length ? d.fields : d.field ? [d.field] : []; if (!need(fs.length > 0)) break;
      const cols = fs.length === 1 ? [style.main] : sampleRamp(rampById(d.ramp), fs.length, d.reverse);
      const total = fs.reduce((s, f) => s + values(ds, f).reduce((a, b) => a + Math.max(0, b), 0), 0);
      const land = [...style.stack].reverse().find(l => l.on && l.kind === 'fill' && l.paint.c.startsWith('#') && (l.paint.a ?? 1) > 0.8)?.paint.c;
      const dotValue = d.dotValue || niceNumber(total / 6000);
      plan.renderer = { type: 'dot-density', dotValue, dotBlendingEnabled: false, dotSize: 1.8, backgroundColor: land ? [...hexToRgb(land), 1] : null, outline: { width: 0.6, color: [...hexToRgb(style.accent), 0.55] },
        attributes: fs.map((f, i) => ({ field: f, label: f, color: ov(f, cols[i]) })) };
      delete plan.mask; plan.blend = 'normal';
      plan.legend = { type: 'dots', note: `1 dot = ${formatNumber(dotValue)}`, items: fs.map((f, i) => ({ label: f, color: ov(f, cols[i]) })) };
      break;
    }
    case 'heat': {
      const cols = sampleRamp(rampById(d.ramp), 6, d.reverse);
      plan.renderer = { type: 'heatmap', ...(d.field ? { field: d.field } : {}), radius: d.radius ?? 18, minDensity: 0, maxDensity: heatPeak(ds, d.radius ?? 18, d.field),
        colorStops: [{ ratio: 0, color: [...hexToRgb(cols[0]), 0] }, { ratio: 0.04, color: [...hexToRgb(cols[0]), 0.35] }, ...cols.slice(1).map((c, i) => ({ ratio: 0.2 + i * 0.2, color: [...hexToRgb(c), 0.92] }))] };
      if (plan.effect) { plan.effect = null; notes.push('Layer effects are paused: heatmaps do not support them.'); }
      plan.legend = { type: 'gradient', title: d.field ? `Density of ${d.field}` : 'Density', colors: cols };
      break;
    }
    case 'cluster': {
      single(); delete plan.under;
      plan.featureReduction = { type: 'cluster', clusterRadius: d.radius ?? 48, clusterMinSize: 20, clusterMaxSize: 46,
        symbol: { type: 'simple-marker', style: 'circle', color: [...hexToRgb(style.main), 0.9], outline: { color: [255, 255, 255, 0.95], width: 1.5 } },
        labelingInfo: [{ deconflictionStrategy: 'none', labelPlacement: 'center-center', labelExpressionInfo: { expression: "Text($feature.cluster_count, '#,###')" },
          symbol: { type: 'text', color: '#ffffff', haloColor: '#2b2622', haloSize: 1.4, font: { family: 'Avenir Next LT Pro', size: 10, weight: 'bold' } } }],
        popupTemplate: { title: 'Group of {cluster_count} points' } };
      if (plan.effect) { plan.effect = null; notes.push('Layer effects are paused: clusters do not support them.'); }
      break;
    }
    case 'hex': {
      const hx = hexbin(ds, d.radius ?? hexCells(ds.features.length), d.field); const cols = (n: number) => sampleRamp(rampById(d.ramp), n, d.reverse);
      const f = d.field ? 'total' : 'count';
      const b = classify(values(hx, f), d.classes, d.classification === 'manual' ? 'quantile' : d.classification); const cs = cols(b.length - 1);
      const stack: SymLayer[] = [{ id: 'h1', name: 'Edge', kind: 'stroke', on: true, width: 0.8, paint: { c: 'main', mix: 0.35, a: 0.9 } }, { id: 'h2', name: 'Cell', kind: 'fill', on: true, paint: { c: 'main', a: 0.85 } }];
      plan.geom = 'polygon'; plan.data = hx; plan.labelingInfo = null; delete plan.under;
      const items = cs.map((c, i): LegendItem => ({ key: String(i), label: rangeLabel(b, i), ctx: { ...base, main: ov(i, c) } }));
      plan.renderer = { type: 'class-breaks', field: f, classBreakInfos: items.map((it, i) => ({ minValue: b[i], maxValue: b[i + 1], label: it.label, symbol: compileSymbol(stack, 'polygon', it.ctx) })) };
      plan.legend = { type: 'items', title: d.field ? `Total ${d.field}` : 'Points per cell', geom: 'polygon', stack, items };
      break;
    }
    case 'source': {
      const cl = style.classes; if (!cl?.items.length) { single(); break; }
      const at = (c: { main: string; accent: string }): Ctx => ({ ...base, main: c.main, accent: c.accent }); const sym = (c: { stack: SymLayer[]; main: string; accent: string }) => compileSymbol(isHeavy(ds) && geom !== 'point' ? lighten(c.stack) : c.stack, geom, at(c));
      const more = cl.other ? { defaultSymbol: sym(cl.other), defaultLabel: cl.other.label } : {};
      plan.renderer = cl.kind === 'unique' ? { type: 'unique-value', field: cl.field, ...more, uniqueValueInfos: cl.items.flatMap(c => (c.values ?? []).map(value => ({ value, label: c.label, symbol: sym(c) }))) }
        : { type: 'class-breaks', field: cl.field, ...more, classBreakInfos: cl.items.map(c => ({ minValue: c.min, maxValue: c.max, label: c.label, symbol: sym(c) })) };
      delete plan.mask; plan.legend = { type: 'items', title: alias(cl.field), geom, stack: style.stack, items: [...cl.items, ...(cl.other ? [cl.other] : [])].map((c, i) => ({ key: String(i), label: c.label, ctx: at(c), stack: c.stack })) };
      break;
    }
    default: single();
  }
  return plan;
}

export const rangeLabel = (b: number[], i: number) => b[i] === b[i + 1] ? formatNumber(b[i]) : `${formatNumber(b[i])} – ${formatNumber(b[i + 1])}`;
export function niceNumber(x: number): number {
  if (!(x > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(x)), k = x / p;
  return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p;
}

/** Picks a sensible starting method for a field. */
export function suggest(layer: MapLayer, ds: Dataset, field: string): Partial<MapLayer['style']['data']> {
  const info = layer.fields.find(f => f.name === field); const cats = categories(ds, field);
  if (info?.type !== 'number') return { method: 'category', field };
  if (cats.length <= 8 && cats.every(c => Number.isInteger(c.value))) return { method: 'category', field };
  return { method: layer.geom === 'point' ? 'size' : 'color', field };
}
