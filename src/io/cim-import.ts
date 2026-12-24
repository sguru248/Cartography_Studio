/** Turns ArcGIS Pro and ArcGIS web symbols into clean, editable symbol stacks. Imported symbols are treated as untrusted. */
import { uid, type Geom, type LayerStyle, type SourceClass, type SymLayer } from '../model/project';
import { hexToRgb } from '../symbology/palettes';
import { loadPicture, pictureColour } from '../symbology/pictures';
import { fromHsl, hexOf, toHsl } from '../symbology/recolour';

export interface Built { geom: Geom; stack: SymLayer[]; main: string; accent: string; notes: string[] }
export class StyleError extends Error {}

const SYMBOL: Record<string, Geom> = { CIMPointSymbol: 'point', CIMLineSymbol: 'line', CIMPolygonSymbol: 'polygon' };
const LAYERS = new Set(['CIMSolidStroke', 'CIMSolidFill', 'CIMGradientFill', 'CIMGradientStroke', 'CIMHatchFill', 'CIMPictureFill', 'CIMPictureStroke', 'CIMPictureMarker', 'CIMVectorMarker']);
const INNER = new Set([...Object.keys(SYMBOL), ...LAYERS, 'CIMMarkerGraphic', 'CIMTextSymbol', 'CIMClippingPath', 'CIMLinearContinuousColorRamp', 'CIMPolarContinuousColorRamp', 'CIMMultipartColorRamp', 'CIMFixedColorRamp', 'CIMSymbolReference']);
const EFFECTS = new Set(['AddControlPoints', 'Arrow', 'Buffer', 'Cut', 'Dashes', 'Donut', 'Jog', 'Move', 'Offset', 'Reverse', 'Rotate', 'Scale', 'TaperedPolygon', 'Wave'].map(n => `CIMGeometricEffect${n}`));
const PLACES = new Set(['AlongLineSameSize', 'AtExtremities', 'AtRatioPositions', 'InsidePolygon', 'OnLine', 'OnVertices', 'PolygonCenter'].map(n => `CIMMarkerPlacement${n}`));
const DROP = new Set(['__proto__', 'constructor', 'prototype', 'colorSpace', 'symbol3DProperties', 'primitiveName', 'colorLocked', 'dominantSizeAxis3D', 'lineStyle3D', 'height3D', 'anchor3D', 'textureFilter', 'invertBackfaceTexture', 'primitiveOverrides', 'verticalOrientation3D']);
const COLOUR = /^CIM(RGB|HSV|HSL|CMYK|Gray|Lab|Spot)Color$/;
const NICE: Record<string, string> = { CIMCharacterMarker: 'font character markers', CIMObjectMarker3D: '3D markers', CIMGlyphMarker3D: '3D markers', CIMProceduralSymbolLayer: '3D rule packages', CIMMaterialSymbolLayer: '3D materials', CIMWaterFill: 'water animation' };
export const MAX_SYMBOL = 6e6;
const FLOOR: Record<string, number> = { separation: 1, stepX: 1, stepY: 1, period: 1, size: 0, width: 0, interval: 1 };

const num = (v: any, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const byte = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
/** Pro colours carry 0-100 opacity, web colours are plain [r, g, b, 0-255]. */
export function colour(c: any): number[] {
  if (Array.isArray(c)) return [byte(num(c[0])), byte(num(c[1])), byte(num(c[2])), byte(num(c[3], 255))];
  const v: number[] = (Array.isArray(c?.values) ? c.values : []).map((x: any) => num(x)); const a = (i: number) => byte(((v.length > i ? v[i] : 100) * 255) / 100);
  switch (c?.type) {
    case 'CIMRGBColor': return [byte(num(v[0])), byte(num(v[1])), byte(num(v[2])), a(3)];
    case 'CIMHSVColor': { const s = num(v[1]) / 100, b = num(v[2]) / 100, l = b * (1 - s / 2); return [...fromHsl(num(v[0]), l === 0 || l === 1 ? 0 : (b - l) / Math.min(l, 1 - l), l), a(3)]; }
    case 'CIMHSLColor': return [...fromHsl(num(v[0]), num(v[1]) / 100, num(v[2]) / 100), a(3)];
    case 'CIMCMYKColor': { const k = 1 - num(v[3]) / 100; return [byte(255 * (1 - num(v[0]) / 100) * k), byte(255 * (1 - num(v[1]) / 100) * k), byte(255 * (1 - num(v[2]) / 100) * k), a(4)]; }
    case 'CIMGrayColor': { const g = byte(num(v[0])); return [g, g, g, a(1)]; }
    case 'CIMLabColor': {
      const y = (num(v[0]) + 16) / 116, x = y + num(v[1]) / 500, z = y - num(v[2]) / 200; const f = (t: number, w: number) => w * (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787); const X = f(x, 0.9505), Y = f(y, 1), Z = f(z, 1.089);
      const g = (q: number) => byte(255 * (q > 0.0031308 ? 1.055 * q ** (1 / 2.4) - 0.055 : 12.92 * q)); return [g(3.2406 * X - 1.5372 * Y - 0.4986 * Z), g(-0.9689 * X + 1.8758 * Y + 0.0415 * Z), g(0.0557 * X - 0.204 * Y + 1.057 * Z), a(3)];
    }
    case 'CIMSpotColor': return colour(c.alternateColor ?? [128, 128, 128, 255]);
    default: return [0, 0, 0, 255];
  }
}

const flat = (p: any): p is [number, number] => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number';
/** Replaces Bezier, circular and elliptic segments with short straight ones. */
export function flatten(path: any[]): number[][] {
  const out: number[][] = [];
  for (const s of path.slice(0, 20000)) {
    if (flat(s)) { out.push([s[0], s[1]]); continue; } const last = out[out.length - 1]; if (!last || !s || typeof s !== 'object') continue;
    if (Array.isArray(s.b) && s.b.slice(0, 3).every(flat)) { const [e, c1, c2] = s.b; for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t; out.push([0, 1].map(k => u ** 3 * last[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * e[k])); } }
    else if (Array.isArray(s.c) && flat(s.c[0]) && flat(s.c[1])) {
      const [e, m] = s.c, d = 2 * (last[0] * (m[1] - e[1]) + m[0] * (e[1] - last[1]) + e[0] * (last[1] - m[1])); if (Math.abs(d) < 1e-9) { out.push([e[0], e[1]]); continue; }
      const q = (p: number[]) => p[0] ** 2 + p[1] ** 2; const cx = (q(last) * (m[1] - e[1]) + q(m) * (e[1] - last[1]) + q(e) * (last[1] - m[1])) / d, cy = (q(last) * (e[0] - m[0]) + q(m) * (last[0] - e[0]) + q(e) * (m[0] - last[0])) / d;
      const an = (p: number[]) => Math.atan2(p[1] - cy, p[0] - cx), T = 2 * Math.PI, a0 = an(last), mid = (an(m) - a0 + T) % T, end = (an(e) - a0 + T) % T || T, sweep = mid <= end ? end : end - T, r = Math.hypot(last[0] - cx, last[1] - cy);
      for (let i = 1; i <= 16; i++) out.push([cx + r * Math.cos(a0 + (sweep * i) / 16), cy + r * Math.sin(a0 + (sweep * i) / 16)]);
    } else if (Array.isArray(s.a) && flat(s.a[0]) && flat(s.a[1])) {
      const [e, c] = s.a, minor = num(s.a[2], 0), cw = num(s.a[3], 0), rot = num(s.a[4], 0), ratio = num(s.a[6], 1) || 1, T = 2 * Math.PI;
      const loc = (p: number[]) => { const x = p[0] - c[0], y = p[1] - c[1]; return [x * Math.cos(rot) + y * Math.sin(rot), (-x * Math.sin(rot) + y * Math.cos(rot)) / ratio]; }; const A = loc(last), E = loc(e), r = Math.hypot(A[0], A[1]), a0 = Math.atan2(A[1], A[0]), a1 = Math.atan2(E[1], E[0]);
      let sweep = cw ? -((a0 - a1 + T) % T || T) : (a1 - a0 + T) % T || T; if (s.a.length < 5 && minor && Math.abs(sweep) > Math.PI + 1e-6) sweep -= Math.sign(sweep) * T;
      for (let i = 1; i <= 24; i++) { const t = a0 + (sweep * i) / 24, x = r * Math.cos(t), y = r * Math.sin(t) * ratio; out.push([c[0] + x * Math.cos(rot) - y * Math.sin(rot), c[1] + x * Math.sin(rot) + y * Math.cos(rot)]); }
    }
  }
  return out;
}
function geometry(g: any): any {
  if (!g || typeof g !== 'object') return null; const rings = g.rings ?? g.curveRings, paths = g.paths ?? g.curvePaths;
  if (Array.isArray(rings)) return { rings: rings.slice(0, 2000).filter(Array.isArray).map(flatten) }; if (Array.isArray(paths)) return { paths: paths.slice(0, 2000).filter(Array.isArray).map(flatten) };
  if (Array.isArray(g.points)) return { points: g.points.filter(flat).map((p: any) => [p[0], p[1]]) }; if (typeof g.x === 'number') return { x: g.x, y: num(g.y) };
  if (typeof g.xmin === 'number') return { rings: [[[g.xmin, num(g.ymin)], [g.xmin, num(g.ymax)], [num(g.xmax), num(g.ymax)], [num(g.xmax), num(g.ymin)], [g.xmin, num(g.ymin)]]] }; return null;
}
const PIC = /^data:image\/(png|jpe?g|gif|bmp|webp);base64,[A-Za-z0-9+/=]+$/i;

/** The map engine drops the whole symbol when scattered markers also have an offset or ring effect. */
function steady(m: any, notes: Set<string>) {
  if (m.markerPlacement?.type !== 'CIMMarkerPlacementInsidePolygon' || !m.effects?.some((e: any) => /Offset|Donut/.test(e.type))) return;
  m.effects = m.effects.filter((e: any) => !/Offset|Donut/.test(e.type)); notes.add('Scattered markers fill the whole area, because the web map cannot keep them away from its edge.');
}
const isDash = (e: any) => /Dashes/.test(e.type);
/** A wave after a dash pattern also blanks the symbol. The other way round draws, and looks the same. */
const wavesFirst = (fx: any[]) => (fx.some(isDash) && fx.some(e => /Wave/.test(e.type)) ? [...fx.filter(e => !isDash(e)), ...fx.filter(isDash)] : fx);
/** Fills on lines inside markers rely on a taper that the engine does not apply there, so they become even lines. */
function solidLines(g: any, notes: Set<string>) {
  const s = g.symbol; if (s?.type !== 'CIMLineSymbol' || !s.symbolLayers?.some((l: any) => /Fill$/.test(l.type))) return; const fx = [...(s.effects ?? []), ...s.symbolLayers.flatMap((l: any) => l.effects ?? [])]; const t = fx.find((e: any) => /Taper/.test(e.type)), wide = fx.find((e: any) => /Buffer/.test(e.type));
  const tone = (l: any) => { const r = l.colorRamp?.colorRamps?.[0] ?? l.colorRamp; return l.color ?? (r?.fromColor && r.toColor ? r.fromColor.map((v: number, i: number) => Math.round((v + r.toColor[i]) / 2)) : r?.colors?.[0] ?? [128, 128, 128, 255]); }; notes.add('Shaped lines inside markers are drawn with an even width and colour.');
  g.symbol = { type: 'CIMLineSymbol', symbolLayers: s.symbolLayers.map((l: any) => (/Fill$/.test(l.type) ? { type: 'CIMSolidStroke', enable: l.enable, capStyle: 'Round', joinStyle: 'Round', miterLimit: 10, width: Math.max(0.3, wide ? num(wide.size) * 2 : (num(t?.fromWidth) + num(t?.toWidth, 1)) / 2), color: tone(l) } : l)) };
}
function clean(x: any, notes: Set<string>, depth = 0): any {
  if (depth > 24) return undefined;
  if (Array.isArray(x)) return x.slice(0, 5000).map(v => clean(v, notes, depth + 1)).filter(v => v !== undefined);
  if (x === null || typeof x !== 'object') return typeof x === 'number' && !Number.isFinite(x) ? 0 : x === null ? undefined : x;
  const t = x.type;
  if (typeof t === 'string' && t.startsWith('CIM')) {
    if (COLOUR.test(t)) return colour(x);
    if (t.startsWith('CIMSymbolAnimation') || t === 'CIMAnimatedSymbolProperties') { notes.add('Symbol animation is left out.'); return undefined; }
    if (t.startsWith('CIMGeometricEffect')) { if (!EFFECTS.has(t)) { notes.add(`The ${t.slice(18)} effect cannot be drawn on the web and is left out.`); return undefined; } }
    else if (t.startsWith('CIMMarkerPlacement')) { if (!PLACES.has(t)) return placement(x); }
    else if (!INNER.has(t)) { if (/SymbolLayer|Marker|Fill|Stroke/.test(t)) notes.add(`This style uses ${NICE[t] ?? t.slice(3)}, which the web map cannot draw.`); return undefined; }
  }
  const o: any = {};
  for (const [k, v] of Object.entries(x)) {
    if (DROP.has(k) || k === 'animations') { if (k === 'animations' && Array.isArray(v) && v.length) notes.add('Symbol animation is left out.'); continue; }
    if (k === 'url') { const u = String(v).replace(/\s+/g, ''); if (!PIC.test(u)) { notes.add('A linked picture is left out. Only pictures stored inside the style are used.'); return undefined; } o.url = u; continue; }
    if (/color$/i.test(k) && Array.isArray(v) && typeof v[0] === 'number') { o[k] = colour(v); continue; }
    if (k === 'geometry') { const g = geometry(v); if (!g) return undefined; o.geometry = g; continue; }
    if (k === 'path' && t === 'CIMClippingPath') { const g = geometry(v); if (!g) return undefined; o.path = g; continue; }
    const c = clean(v, notes, depth + 1); if (c !== undefined) o[k] = typeof c === 'number' && FLOOR[k] !== undefined ? Math.max(FLOOR[k], Math.min(2000, c)) : c;
  }
  // Empty dash patterns and tiny steps would make the map draw forever.
  for (const k of ['dashTemplate', 'placementTemplate']) if (k in o) { const d = (Array.isArray(o[k]) ? o[k] : []).slice(0, 40).map((v: any) => Math.max(0, num(v))); if (d.reduce((a: number, b: number) => a + b, 0) < 0.5) return undefined; o[k] = d; }
  if (t === 'CIMGeometricEffectDashes' && !o.dashTemplate) return undefined;
  if (t === 'CIMMarkerGraphic' && !(o.symbol?.symbolLayers?.length && o.geometry)) return undefined; if (t === 'CIMHatchFill' && !o.lineSymbol?.symbolLayers?.length) return undefined;
  if (t === 'CIMGradientFill' && o.gradientMethod === 'Buffered' && o.colorRamp) {
    const r = o.colorRamp.colorRamps ?? [o.colorRamp], a = r[0]?.fromColor ?? r[0]?.colors?.[0], b = r[r.length - 1]?.toColor ?? r[r.length - 1]?.colors?.at(-1); if (!a || !b) return undefined; notes.add('A gradient that follows the edge of each area is shown as a flat colour.');
    return { type: 'CIMSolidFill', enable: o.enable, color: a.map((v: number, i: number) => Math.round((v + (b[i] ?? 255)) / 2)), ...(o.effects ? { effects: o.effects } : {}) };
  }
  if (Array.isArray(o.effects)) o.effects = wavesFirst(o.effects); if (t === 'CIMMarkerGraphic') solidLines(o, notes);
  if (/Marker$/.test(String(t))) steady(o, notes);
  if (/Picture/.test(String(t)) && !o.url) return undefined; if (/^CIMGradient/.test(String(t)) && !(o.colorRamp?.colorRamps ?? [o.colorRamp]).some((r: any) => r?.fromColor || r?.toColor || r?.colors?.length)) return undefined;
  if (t === 'CIMVectorMarker') { if (!o.markerGraphics?.length) return undefined; if (o.scaleSymbolsProportionally === undefined) o.scaleSymbolsProportionally = false; }
  return o;
}
/** Uneven spacing is not available on the web, so the average spacing stands in for it. */
function placement(x: any): any {
  const base = { angleToLine: x.angleToLine !== false, placePerPart: x.placePerPart !== false };
  if (/AlongLine/.test(x.type)) { const tpl = Array.isArray(x.placementTemplate) && x.placementTemplate.length ? x.placementTemplate.map((v: any) => Math.max(0.5, num(v, 10))) : [Math.max(1, num(x.interval ?? x.minimumInterval, 12))]; return { type: 'CIMMarkerPlacementAlongLineSameSize', placementTemplate: tpl, endings: 'WithHalfGap', ...base }; }
  if (/AroundPolygon/.test(x.type)) return { type: 'CIMMarkerPlacementPolygonCenter', method: 'OnPolygon', offsetX: num(x.offsetX), offsetY: num(x.offsetY) };
  return undefined;
}

const editable = (l: any): Partial<SymLayer> | null => {
  const fx = l.effects ?? []; const one = fx[0];
  if (l.type === 'CIMSolidFill' && !fx.length) return { kind: 'fill' };
  if (l.type === 'CIMSolidStroke' && l.joinStyle !== 'Bevel' && fx.length <= 1 && !l.closeCaps3D) {
    const base: Partial<SymLayer> = { kind: 'stroke', width: num(l.width, 1), cap: l.capStyle ?? 'Round', join: l.joinStyle ?? 'Round' };
    if (!one) return base; if (one.type === 'CIMGeometricEffectOffset') return { ...base, fx: { offset: num(one.offset) } };
    if (one.type === 'CIMGeometricEffectDashes' && Array.isArray(one.dashTemplate) && (one.lineDashEnding ?? 'NoConstraint') === 'NoConstraint' && !one.offsetAlongLine) return { ...base, fx: { dash: one.dashTemplate.map((v: any) => num(v)) } };
  }
  if (l.type === 'CIMHatchFill' && !fx.length) { const s = l.lineSymbol.symbolLayers; if (s.length === 1 && s[0].type === 'CIMSolidStroke' && !(s[0].effects ?? []).length && !l.lineSymbol.effects?.length) return { kind: 'hatch', width: num(s[0].width, 1), sep: Math.max(1, num(l.separation, 6)), angle: num(l.rotation), dx: num(l.offsetX), dy: num(l.offsetY) }; }
  return null;
};
const LABEL: Record<string, string> = { CIMSolidStroke: 'Line', CIMSolidFill: 'Fill', CIMGradientFill: 'Gradient fill', CIMGradientStroke: 'Gradient line', CIMHatchFill: 'Hatching', CIMPictureFill: 'Picture fill', CIMPictureStroke: 'Picture line', CIMPictureMarker: 'Picture marker', CIMVectorMarker: 'Marker' };

interface Vote { rgb: number[]; w: number }
/** Collects colours with a rough idea of how much of the symbol each one covers. */
async function votes(l: any, w = 1): Promise<Vote[]> {
  const v = (c: any, k: number): Vote[] => (Array.isArray(c) && c[3] > 8 ? [{ rgb: c, w: (w * k * c[3]) / 255 }] : []);
  switch (l?.type) {
    case 'CIMSolidFill': return v(l.color, 10); case 'CIMSolidStroke': return v(l.color, 0.8 + num(l.width, 1) * 0.6);
    case 'CIMGradientFill': case 'CIMGradientStroke': { const r = l.colorRamp.colorRamps ?? [l.colorRamp]; return r.flatMap((q: any) => [...v(q.fromColor, 4), ...v(q.toColor, 3), ...(q.colors ?? []).flatMap((c: any) => v(c, 2))]); }
    case 'CIMHatchFill': return (await Promise.all(l.lineSymbol.symbolLayers.map((q: any) => votes(q, w * 1.5)))).flat();
    case 'CIMPictureFill': case 'CIMPictureStroke': case 'CIMPictureMarker': { const c = await loadPicture(l.url); const p = c && pictureColour(c); if (!p) return v(l.tintColor ?? [128, 128, 128, 255], 0.1); const t = l.tintColor ?? [255, 255, 255, 255]; return v([(p.rgb[0] * t[0]) / 255, (p.rgb[1] * t[1]) / 255, (p.rgb[2] * t[2]) / 255, (t[3] ?? 255) * Math.max(0.15, p.cover)].map(Math.round), 7); }
    case 'CIMVectorMarker': return (await Promise.all(l.markerGraphics.slice(0, 60).flatMap((m: any) => (m.symbol?.symbolLayers ?? []).filter((q: any) => q.enable !== false).map((q: any) => votes(q, w * Math.max(0.2, area(m.geometry, l.frame))))))).flat();
    default: return [];
  }
}
function area(g: any, f: any): number { const r = g?.rings?.[0]; if (!r || !f) return 0.3; let a = 0; for (let i = 1; i < r.length; i++) a += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]; return Math.min(1, Math.abs(a / 2) / Math.max(1e-6, (f.xmax - f.xmin) * (f.ymax - f.ymin))); }
function leading(vs: Vote[], not?: string): string | null {
  const groups: { rgb: number[]; w: number; top: number }[] = [];
  for (const { rgb, w } of vs) { const s = toHsl(rgb[0], rgb[1], rgb[2])[1]; const k = w * (0.25 + s); const g = groups.find(q => Math.hypot(q.rgb[0] - rgb[0], q.rgb[1] - rgb[1], q.rgb[2] - rgb[2]) < 40); if (g) { g.w += k; if (k > g.top) { g.rgb = rgb; g.top = k; } } else groups.push({ rgb, w: k, top: k }); }
  const n = not ? hexToRgb(not) : null; const best = groups.filter(q => !n || Math.hypot(q.rgb[0] - n[0], q.rgb[1] - n[1], q.rgb[2] - n[2]) > 60).sort((a, b) => b.w - a.w)[0]; return best ? hexOf(best.rgb) : null;
}

/** Quick check, without reading pictures, that at least one part of a symbol can be drawn on the web. */
export function drawable(input: any): boolean { const src = input?.type === 'CIMSymbolReference' ? input.symbol : input; return !!SYMBOL[src?.type] && Array.isArray(src.symbolLayers) && src.symbolLayers.slice(0, 80).some((l: any) => { const c = clean(l, new Set()); return c && LAYERS.has(c.type); }); }

/** Builds an editable stack from a CIM symbol in either the Pro or the web form. */
export async function buildSymbol(input: any): Promise<Built> {
  const src = input?.type === 'CIMSymbolReference' ? input.symbol : input; const geom = SYMBOL[src?.type];
  if (!geom || !Array.isArray(src.symbolLayers)) throw new StyleError(src?.type === 'CIMMeshSymbol' ? '3D symbols cannot be used on a flat map.' : 'This is not a point, line or polygon symbol.');
  const notes = new Set<string>(); const global = clean(src.effects ?? [], notes) as any[]; const layers: any[] = [];
  for (const l of src.symbolLayers.slice(0, 80)) { const on = l?.enable !== false; const c = clean(l, notes); if (!c || !LAYERS.has(c.type)) continue; if (global.length) { c.effects = wavesFirst([...global, ...(c.effects ?? [])]); if (/Marker$/.test(c.type)) steady(c, notes); } c.enable = true; if (geom !== 'point' && /Marker$/.test(c.type) && !c.markerPlacement) c.markerPlacement = geom === 'line' ? { type: 'CIMMarkerPlacementOnLine', relativeTo: 'LineMiddle', angleToLine: true } : { type: 'CIMMarkerPlacementPolygonCenter', method: 'OnPolygon' }; layers.push({ c, on }); }
  if (!layers.length) throw new StyleError([...notes][0] ?? 'Nothing in this symbol can be drawn on the web.');
  const all = await Promise.all(layers.map(x => votes(x.c))); const seen = all.flatMap((v, i) => (layers[i].on ? v : [])); const main = leading(seen) ?? '#808080'; const accent = leading(seen, main) ?? main; const counts: Record<string, number> = {};
  const stack = layers.map(({ c, on }, i): SymLayer => {
    const own = leading(all[i]) ?? main; const label = LABEL[c.type]; counts[label] = (counts[label] ?? 0) + 1; const name = typeof c.name === 'string' && c.name.length < 40 ? c.name : counts[label] > 1 ? `${label} ${counts[label]}` : label;
    const e = editable(c); if (e) { const rgba = c.color ?? c.lineSymbol.symbolLayers[0].color; const hex = hexOf(rgba); const a = +(rgba[3] / 255).toFixed(3); return { id: uid('s'), name, on, ...e, paint: { c: hex === main ? 'main' : hex, ...(a < 1 ? { a } : {}) } } as SymLayer; }
    delete c.name; return { id: uid('s'), name, on, kind: 'cim', cim: c, base: main, own, paint: { c: 'main' } };
  });
  return { geom, stack, main, accent, notes: [...notes] };
}

/** Symbols inside project and look files get the same checks as style files. */
export function safeStyle(s: LayerStyle): LayerStyle {
  const stack = (x: SymLayer[]) => (Array.isArray(x) ? x : []).slice(0, 80).flatMap((l): SymLayer[] => { if (!l || typeof l !== 'object' || typeof l.paint?.c !== 'string') return []; if (l.kind !== 'cim') { const { cim, ...rest } = l; return [rest]; } const c = clean(l.cim, new Set()); return c && LAYERS.has(c.type) ? [{ ...l, cim: c }] : []; });
  const cls = (c: SourceClass): SourceClass => ({ ...c, stack: stack(c.stack) }); const { origin, classes, ...rest } = s; const link = typeof origin?.url === 'string' && /^https:\/\//.test(origin.url) ? origin.url : undefined;
  return { ...rest, stack: stack(s.stack), ...(origin && typeof origin.name === 'string' ? { origin: { ...origin, url: link } } : {}), ...(classes && Array.isArray(classes.items) ? { classes: { ...classes, items: classes.items.slice(0, 300).map(cls), ...(classes.other ? { other: cls(classes.other) } : {}) } } : {}) };
}

/* ---------- plain web symbols (esriSMS, esriSLS, esriSFS, esriPMS, esriPFS) ---------- */
const SMS: Record<string, any> = { esriSMSCircle: 'circle', esriSMSSquare: 'square', esriSMSDiamond: 'diamond', esriSMSTriangle: 'triangle', esriSMSCross: 'cross', esriSMSX: 'cross' };
const DASH: Record<string, number[]> = { esriSLSDash: [4, 3], esriSLSShortDash: [4, 1], esriSLSLongDash: [8, 3], esriSLSDot: [1, 3], esriSLSShortDot: [1, 1], esriSLSDashDot: [4, 3, 1, 3], esriSLSShortDashDot: [4, 1, 1, 1], esriSLSLongDashDot: [8, 3, 1, 3], esriSLSDashDotDot: [8, 3, 1, 3, 1, 3], esriSLSLongDashDotDot: [8, 3, 1, 3, 1, 3], esriSLSShortDashDotDot: [4, 1, 1, 1, 1, 1] };
const HATCH: Record<string, number[]> = { esriSFSHorizontal: [0], esriSFSVertical: [90], esriSFSBackwardDiagonal: [45], esriSFSForwardDiagonal: [-45], esriSFSCross: [0, 90], esriSFSDiagonalCross: [45, -45] };
export async function buildWebSymbol(s: any): Promise<Built> {
  if (s?.type === 'CIMSymbolReference') return buildSymbol(s);
  const c = colour(s?.color ?? [0, 0, 0, 0]); const hex = hexOf(c), a = +(c[3] / 255).toFixed(3); const id = () => uid('s'); const edge = (o: any): SymLayer[] => { const q = o?.color && o.style !== 'esriSLSNull' && num(o.width, 1) > 0 ? colour(o.color) : null; return q && q[3] ? [{ id: id(), name: 'Outline', kind: 'stroke', on: true, width: num(o.width, 1), paint: { c: hexOf(q), a: +(q[3] / 255).toFixed(3) }, ...(DASH[o.style] ? { fx: { dash: DASH[o.style].map(v => v * num(o.width, 1)) } } : {}) }] : []; };
  const accent = s?.outline?.color ? hexOf(colour(s.outline.color)) : hex;
  switch (s?.type) {
    case 'esriSMS': { const o = edge(s.outline)[0]; return { geom: 'point', main: hex, accent, notes: [], stack: [{ id: id(), name: 'Marker', kind: 'marker', on: true, shape: SMS[s.style] ?? 'circle', size: num(s.size, 8), angle: num(s.angle) + (s.style === 'esriSMSX' ? 45 : 0), dx: num(s.xoffset), dy: num(s.yoffset), paint: { c: 'main', a }, ...(o ? { outline: { paint: o.paint, width: o.width! } } : {}) }] }; }
    case 'esriSLS': return { geom: 'line', main: hex, accent: hex, notes: [], stack: edge({ ...s }).map(l => ({ ...l, name: 'Line', paint: { ...l.paint, c: 'main' } })) };
    case 'esriSFS': { const angles = HATCH[s.style]; const fill: SymLayer[] = s.style === 'esriSFSNull' ? [] : angles ? angles.map(angle => ({ id: id(), name: 'Hatching', kind: 'hatch', on: true, angle, sep: 6, width: 0.8, paint: { c: 'main', a } })) : [{ id: id(), name: 'Fill', kind: 'fill', on: true, paint: { c: 'main', a } }]; return { geom: 'polygon', main: fill.length ? hex : accent, accent, notes: [], stack: [...edge(s.outline), ...fill] }; }
    case 'esriPMS': case 'esriPFS': { const url = s.imageData ? `data:${s.contentType || 'image/png'};base64,${s.imageData}` : s.url; const base = { enable: true, url, tintColor: [255, 255, 255, 255], scaleX: 1 };
      const b = await buildSymbol(s.type === 'esriPMS' ? { type: 'CIMPointSymbol', symbolLayers: [{ ...base, type: 'CIMPictureMarker', size: num(s.height ?? s.width, 16), scaleX: num(s.width, 1) && num(s.height, 0) ? 1 : 1, rotation: -num(s.angle), offsetX: num(s.xoffset), offsetY: num(s.yoffset) }] } : { type: 'CIMPolygonSymbol', symbolLayers: [{ ...base, type: 'CIMPictureFill', height: num(s.height, 32) }] });
      return s.type === 'esriPFS' ? { ...b, stack: [...edge(s.outline), ...b.stack] } : b; }
    default: throw new StyleError('This layer uses a symbol type that cannot be edited here.');
  }
}
