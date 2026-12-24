/** Reads ArcGIS Pro layer files and the drawing rules of ArcGIS services, and matches them to a layer's fields. */
import type { DataSettings, FieldInfo, Geom, LayerStyle, SourceClass, SourceClasses } from '../model/project';
import { buildSymbol, buildWebSymbol, StyleError, type Built } from './cim-import';

export interface Classes { kind: 'unique' | 'breaks'; field: string; items: SourceClass[]; other?: SourceClass }
export interface ReadRenderer { geom?: Geom; symbols: { name: string; built: Built }[]; classes?: Classes; heat?: { field?: string }; ramp?: { field: string; kind: 'color' | 'size' }; notes: string[] }
const MAX_CLASSES = 300;

async function collect(notes: Set<string>, build: (s: any) => Promise<Built>, s: any): Promise<Built | null> {
  try { const b = await build(s); b.notes.forEach(n => notes.add(n)); return b; } catch (e: any) { notes.add(e instanceof StyleError ? e.message : 'One symbol could not be read.'); return null; }
}
const cls = (b: Built, label: string, more: Partial<SourceClass>): SourceClass => ({ label, stack: b.stack, main: b.main, accent: b.accent, ...more });

/** ArcGIS Pro (CIM) renderers. */
export async function readProRenderer(r: any): Promise<ReadRenderer> {
  const notes = new Set<string>(); const out: ReadRenderer = { symbols: [], notes: [] }; const sym = (x: any) => collect(notes, buildSymbol, x);
  const keep = (name: string, b: Built | null) => { if (b) { out.symbols.push({ name, built: b }); out.geom ??= b.geom; } return b; };
  if (r?.type === 'CIMSimpleRenderer') keep(r.label || 'Symbol', await sym(r.symbol));
  else if (r?.type === 'CIMUniqueValueRenderer') {
    const classes = (r.groups ?? []).flatMap((g: any) => g.classes ?? []).slice(0, MAX_CLASSES); const items: SourceClass[] = [];
    for (const c of classes) { const b = keep(String(c.label ?? 'Class'), await sym(c.symbol)); if (b) items.push(cls(b, String(c.label ?? ''), { values: (c.values ?? []).map((v: any) => (v.fieldValues?.[0] === '<Null>' ? null : v.fieldValues?.[0] ?? null)) })); }
    const other = r.useDefaultSymbol && r.defaultSymbol ? await sym(r.defaultSymbol) : null;
    if (r.valueExpressionInfo) notes.add('Its classes use a script, so only the symbols were added.'); else if ((r.fields ?? []).length > 1) notes.add('Its classes combine several fields, so only the symbols were added.');
    else if (r.fields?.[0] && items.length) out.classes = { kind: 'unique', field: String(r.fields[0]), items, ...(other ? { other: cls(other, r.defaultLabel || 'Other', {}) } : {}) };
  } else if (r?.type === 'CIMClassBreaksRenderer') {
    let min = typeof r.minimumBreak === 'number' ? r.minimumBreak : -Number.MAX_VALUE; const items: SourceClass[] = [];
    for (const b of (r.breaks ?? []).slice(0, MAX_CLASSES)) { const x = keep(String(b.label ?? 'Class'), await sym(b.symbol)); if (x) items.push(cls(x, String(b.label ?? ''), { min, max: b.upperBound })); min = b.upperBound; }
    if (r.valueExpressionInfo || r.normalizationField) notes.add('Its classes use a calculated value, so only the symbols were added.'); else if (r.field && items.length) out.classes = { kind: 'breaks', field: String(r.field), items };
  } else notes.add(`This layer is drawn as ${String(r?.type ?? 'an unknown type').replace(/^CIM|Renderer$/g, '')}, which has no single symbols to copy.`);
  out.notes = [...notes]; return out;
}

/** Drawing rules stored with ArcGIS services and web maps. */
export async function readWebRenderer(r: any): Promise<ReadRenderer> {
  const notes = new Set<string>(); const out: ReadRenderer = { symbols: [], notes: [] }; const sym = (x: any) => collect(notes, buildWebSymbol, x); const keep = (name: string, b: Built | null) => { if (b) { out.symbols.push({ name, built: b }); out.geom ??= b.geom; } return b; };
  const vv = (r?.visualVariables ?? []).find((v: any) => v.field && (v.type === 'colorInfo' || v.type === 'sizeInfo')); if (vv) out.ramp = { field: vv.field, kind: vv.type === 'colorInfo' ? 'color' : 'size' };
  if (r?.type === 'simple') keep(r.label || 'Symbol', await sym(r.symbol));
  else if (r?.type === 'uniqueValue') {
    const infos: any[] = r.uniqueValueGroups?.length ? r.uniqueValueGroups.flatMap((g: any) => g.classes.map((c: any) => ({ label: c.label, symbol: c.symbol, values: c.values.map((v: any[]) => v[0]) }))) : (r.uniqueValueInfos ?? []).map((i: any) => ({ ...i, values: [i.value] })); const items: SourceClass[] = [];
    for (const i of infos.slice(0, MAX_CLASSES)) { const b = keep(String(i.label || i.values[0]), await sym(i.symbol)); if (b) items.push(cls(b, String(i.label || i.values[0]), { values: i.values.map((v: any) => (v === '<Null>' ? null : v)) })); }
    const other = r.defaultSymbol ? await sym(r.defaultSymbol) : null;
    if (r.valueExpression || r.field2) notes.add('The published classes use a script or several fields, so a studio style is used instead.'); else if (r.field1 && items.length) out.classes = { kind: 'unique', field: r.field1, items, ...(other ? { other: cls(other, r.defaultLabel || 'Other', {}) } : {}) };
  } else if (r?.type === 'classBreaks') {
    let min = r.minValue ?? -Number.MAX_VALUE; const items: SourceClass[] = [];
    for (const i of (r.classBreakInfos ?? []).slice(0, MAX_CLASSES)) { const b = keep(String(i.label ?? 'Class'), await sym(i.symbol)); if (b) items.push(cls(b, String(i.label ?? ''), { min: i.classMinValue ?? min, max: i.classMaxValue })); min = i.classMaxValue; }
    if (r.valueExpression || r.normalizationField || r.normalizationType) notes.add('The published classes use a calculated value, so a studio style is used instead.'); else if (r.field && items.length && !(out.ramp && items.length === 1)) out.classes = { kind: 'breaks', field: r.field, items };
  } else if (r?.type === 'heatmap') out.heat = { field: r.field || undefined };
  out.notes = [...notes]; return out;
}

/** Points the classes at a real field and turns text values into numbers where the field holds numbers. */
export function matchClasses(c: Classes, fields: FieldInfo[]): SourceClasses | null {
  const want = c.field.split('.').pop()!.toLowerCase(); const f = fields.find(x => x.name.toLowerCase() === want) ?? fields.find(x => x.alias.toLowerCase() === want || x.alias.toLowerCase() === c.field.toLowerCase());
  if (!f || (c.kind === 'breaks' && f.type !== 'number')) return null; const val = (v: any) => (v === null ? null : f.type === 'number' ? Number(v) : String(v));
  return { ...c, field: f.name, items: c.items.map(i => ({ ...i, ...(i.values ? { values: i.values.map(val).filter(v => v === null || typeof v === 'string' || Number.isFinite(v)) } : {}) })) };
}

/** Puts a renderer onto a layer style: its classes when the field exists, otherwise its first symbol. */
export function rendererStyle(r: ReadRenderer, fields: FieldInfo[], base: LayerStyle): LayerStyle | null {
  const plain = (b: Built, data: Partial<DataSettings> = {}): LayerStyle => ({ ...base, template: undefined, main: b.main, accent: b.accent, scale: 1, opacity: 1, blend: 'normal', stack: b.stack, effects: {}, mask: undefined, classes: undefined, data: { ...base.data, method: 'single', field: undefined, field2: undefined, norm: undefined, breaks: undefined, overrides: undefined, ...data } });
  const field = (n?: string) => fields.find(f => f.name.toLowerCase() === n?.toLowerCase() || f.alias.toLowerCase() === n?.toLowerCase());
  const first = r.symbols[0]?.built; if (r.heat) return { ...base, data: { ...base.data, method: 'heat', field: field(r.heat.field)?.name, ramp: 'ember' } }; if (!first) return null;
  const classes = r.classes && matchClasses(r.classes, fields); if (classes) return { ...plain(first, { method: 'source' }), classes };
  const f = r.ramp && field(r.ramp.field); if (f?.type === 'number') return plain(first, { method: r.ramp!.kind, field: f.name }); return r.classes ? null : plain(first);
}

/** Every feature layer inside a .lyrx or .mapx file. */
export async function readLayerFile(text: string): Promise<{ name: string; r: ReadRenderer }[]> {
  let j: any; try { j = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new StyleError('This layer file is damaged and could not be read.'); }
  if (!Array.isArray(j?.layerDefinitions)) throw new StyleError('This file has no layers in it.'); const defs = j.layerDefinitions.filter((l: any) => l?.renderer).slice(0, 40); if (!defs.length) throw new StyleError('This layer file has no point, line or polygon layers.');
  const out = []; for (const l of defs) out.push({ name: String(l.name ?? 'Layer'), r: await readProRenderer(l.renderer) }); return out;
}
