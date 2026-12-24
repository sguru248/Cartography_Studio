/** Compiles the studio's editable symbol stack into CIM symbol JSON for the ArcGIS Maps SDK. */
import type { Fx, Geom, Paint, Shape, SymLayer } from '../model/project';
import { hexToRgb, mixTone } from './palettes';
import { recolourPicture } from './pictures';
import { fade, mapper, recolourCim } from './recolour';
import { shapeUrl, textureUrl } from './textures';

export interface Ctx { main: string; accent: string; scale: number; alpha: number }

export const resolveHex = (p: Paint, ctx: Pick<Ctx, 'main' | 'accent'>) =>
  mixTone(p.c === 'main' ? ctx.main : p.c === 'accent' ? ctx.accent : p.c, p.mix);
const rgba = (p: Paint, ctx: Ctx) => [...hexToRgb(resolveHex(p, ctx)), Math.round((p.a ?? 1) * ctx.alpha * 255)];

export const SHAPES: Record<Shape, number[][]> = {
  circle: Array.from({ length: 41 }, (_, i) => [5 * Math.cos((i / 40) * 2 * Math.PI), 5 * Math.sin((i / 40) * 2 * Math.PI)]),
  square: [[-5, -5], [-5, 5], [5, 5], [5, -5], [-5, -5]],
  diamond: [[0, -5], [-5, 0], [0, 5], [5, 0], [0, -5]],
  triangle: [[-5, -4], [0, 5], [5, -4], [-5, -4]],
  cross: [[-1.5, -5], [-1.5, -1.5], [-5, -1.5], [-5, 1.5], [-1.5, 1.5], [-1.5, 5], [1.5, 5], [1.5, 1.5], [5, 1.5], [5, -1.5], [1.5, -1.5], [1.5, -5], [-1.5, -5]],
  star: Array.from({ length: 11 }, (_, i) => { const r = i % 2 ? 2.1 : 5, a = Math.PI / 2 + (i * Math.PI) / 5; return [r * Math.cos(a), r * Math.sin(a)]; }),
  hexagon: Array.from({ length: 7 }, (_, i) => [5 * Math.sin((i * Math.PI) / 3), 5 * Math.cos((i * Math.PI) / 3)]),
  bar: [[-0.9, -5], [-0.9, 5], [0.9, 5], [0.9, -5], [-0.9, -5]],
  pin: [[0, -5], [-1.2, -2], [-3, 0.6], [-3.3, 2.4], [-2.3, 4.2], [0, 5], [2.3, 4.2], [3.3, 2.4], [3, 0.6], [1.2, -2], [0, -5]],
};

function effects(fx: Fx | undefined, s: number): any[] {
  if (!fx) return [];
  const out: any[] = [];
  if (fx.taper) out.push({ type: 'CIMGeometricEffectTaperedPolygon', fromWidth: fx.taper[0] * s, toWidth: fx.taper[1] * s, length: 0 });
  if (fx.buffer) out.push({ type: 'CIMGeometricEffectBuffer', size: fx.buffer * s });
  if (fx.offset) out.push({ type: 'CIMGeometricEffectOffset', offset: fx.offset * s, method: 'Rounded', option: 'Accurate' });
  if (fx.wave) out.push({ type: 'CIMGeometricEffectWave', amplitude: fx.wave.amp, period: fx.wave.period, waveform: fx.wave.form, seed: 7 });
  if (fx.dash?.length) out.push({ type: 'CIMGeometricEffectDashes', dashTemplate: fx.dash, lineDashEnding: 'NoConstraint', offsetAlongLine: 0 });
  if (fx.donut) out.push({ type: 'CIMGeometricEffectDonut', width: fx.donut * s, method: 'Mitered', option: 'Accurate' });
  if (fx.move) out.push({ type: 'CIMGeometricEffectMove', offsetX: fx.move[0], offsetY: fx.move[1] });
  return out;
}

const stroke = (color: any, width: number, cap = 'Round', fx: any[] = [], join = 'Round') => ({
  type: 'CIMSolidStroke', enable: true, color, width, capStyle: cap, joinStyle: join, miterLimit: 10, effects: fx,
});

const FX_SIZES = ['offset', 'width', 'size', 'offsetX', 'offsetY', 'amplitude', 'period', 'fromWidth', 'toWidth', 'beginCut', 'endCut', 'length'];
const times = (o: any, keys: string[], s: number) => { for (const k of keys) if (typeof o[k] === 'number') o[k] *= s; else if (Array.isArray(o[k])) o[k] = o[k].map((v: number) => v * s); return o; };
/** Resizes an original layer, with its effects and spacing, by one factor. */
export function scaleCim(l: any, s: number): any {
  if (s === 1) return l; const o = times({ ...l }, ['width', 'size', 'offsetX', 'offsetY', 'separation', 'height'], s);
  if (o.effects) o.effects = o.effects.map((e: any) => times({ ...e }, [...FX_SIZES, 'dashTemplate'], s));
  if (o.markerPlacement) o.markerPlacement = times({ ...o.markerPlacement }, ['placementTemplate', 'offsetAlongLine', 'offset', 'stepX', 'stepY', 'offsetX', 'offsetY'], s);
  if (o.lineSymbol) o.lineSymbol = { ...o.lineSymbol, symbolLayers: o.lineSymbol.symbolLayers.map((x: any) => scaleCim(x, s)) };
  if (o.type === 'CIMVectorMarker' && !o.scaleSymbolsProportionally) o.markerGraphics = o.markerGraphics.map((m: any) => ({ ...m, symbol: { ...m.symbol, ...(m.symbol.symbolLayers ? { symbolLayers: m.symbol.symbolLayers.map((x: any) => (x.width ? { ...x, width: x.width * s } : x)) } : {}) } }));
  return o;
}
/** Original layers keep their published colours until the main colour, a class colour or their own colour changes. */
function compileCim(l: SymLayer, ctx: Ctx, s: number): any {
  const from = l.paint.c === 'main' ? l.base ?? '#808080' : l.own ?? l.base ?? '#808080', to = resolveHex(l.paint, ctx); let c = l.cim;
  if (from.toLowerCase() !== to.toLowerCase()) c = recolourCim(c, mapper(from, to), u => recolourPicture(u, from, to));
  const a = (l.paint.a ?? 1) * ctx.alpha; if (a < 1) { if (/Picture/.test(c.type) && !c.tintColor) c = { ...c, tintColor: [255, 255, 255, 255] }; c = fade(c, a); }
  return scaleCim(c, s * (l.mul ?? 1));
}
const rampOf = (a: any, b: any) => ({ type: 'CIMLinearContinuousColorRamp', fromColor: a, toColor: b });

function placement(l: SymLayer, geom: Geom, s: number): any {
  if (geom === 'point') return undefined;
  const step = Math.max(1, (l.step ?? 12) * (geom === 'line' ? Math.sqrt(s) : 1));
  switch (l.place ?? (geom === 'polygon' ? 'fixed' : 'along')) {
    case 'along': return { type: 'CIMMarkerPlacementAlongLineSameSize', placementTemplate: [step], angleToLine: true, endings: 'WithHalfGap' };
    case 'ends': return { type: 'CIMMarkerPlacementAtExtremities', angleToLine: true, extremityPlacement: 'JustEnd', offsetAlongLine: 0 };
    case 'vertices': return { type: 'CIMMarkerPlacementOnVertices', angleToLine: false, placeOnControlPoints: false, placeOnEndPoints: true, placeOnRegularVertices: true };
    case 'center': return geom === 'polygon'
      ? { type: 'CIMMarkerPlacementPolygonCenter', method: 'OnPolygon', offsetX: 0, offsetY: 0 }
      : { type: 'CIMMarkerPlacementOnLine', angleToLine: true, relativeTo: 'LineMiddle' };
    case 'random': return geom === 'line' ? { type: 'CIMMarkerPlacementAlongLineSameSize', placementTemplate: [step], angleToLine: true, endings: 'WithHalfGap' }
      : { type: 'CIMMarkerPlacementInsidePolygon', gridType: 'Random', stepX: step, stepY: step, randomness: l.jitter ?? 100, seed: 11, clipping: 'ClipAtBoundary' };
    default: return { type: 'CIMMarkerPlacementInsidePolygon', gridType: 'Fixed', stepX: step, stepY: step, randomness: 0, seed: 1, shiftOddRows: false, clipping: 'RemoveIfCenterOutsidePolygon' };
  }
}

export function compileLayer(l: SymLayer, geom: Geom, ctx: Ctx, asPicture = false): any {
  // Polygon patterns keep their size; point and line symbols scale with the size control.
  const s = geom === 'polygon' ? 1 : ctx.scale;
  const c = rgba(l.paint, ctx);
  const c2 = rgba(l.paint2 ?? { ...l.paint, a: 0 }, ctx);
  const fx = effects(l.fx, s);
  switch (l.kind) {
    case 'fill': return { type: 'CIMSolidFill', enable: true, color: c, effects: fx };
    case 'cim': return compileCim(l, ctx, s);
    case 'stroke': return stroke(c, (l.width ?? 1) * s, l.cap, fx, l.join);
    case 'gradfill': return { type: 'CIMGradientFill', enable: true, colorRamp: rampOf(c, c2), gradientMethod: l.method ?? 'Linear', angle: l.angle ?? 90, gradientSize: 100, gradientSizeUnits: 'Relative', gradientType: 'Continuous', interval: 16, effects: fx };
    case 'gradstroke': return { type: 'CIMGradientStroke', enable: true, width: (l.width ?? 6) * s, colorRamp: rampOf(c, c2), gradientMethod: l.method ?? 'AcrossLine', gradientSize: 100, gradientSizeUnits: 'Relative', gradientType: 'Continuous', interval: 16, capStyle: l.cap ?? 'Butt', joinStyle: 'Round', miterLimit: 10, effects: fx };
    case 'hatch': {
      // The wave belongs to each hatch line, every other effect to the fill area.
      const { wave, ...area } = l.fx ?? {};
      return { type: 'CIMHatchFill', enable: true, separation: Math.max(1, l.sep ?? 6), rotation: l.angle ?? 45, offsetX: l.dx ?? 0, offsetY: l.dy ?? 0, effects: effects(area, s),
        lineSymbol: { type: 'CIMLineSymbol', symbolLayers: [stroke(c, l.width ?? 1, 'Butt', effects(wave ? { wave } : undefined, 1))] } };
    }
    case 'texture': return { type: 'CIMPictureFill', enable: true, url: textureUrl(l.tex ?? 'paper'), height: l.size ?? 96, scaleX: 1, rotation: l.angle ?? 0, tintColor: c, effects: fx };
    case 'texstroke': return { type: 'CIMPictureStroke', enable: true, url: textureUrl(l.tex ?? 'yarn'), width: (l.width ?? 5) * s, tintColor: c, capStyle: 'Butt', joinStyle: 'Round', miterLimit: 10, effects: fx };
    case 'marker': {
      const base = { enable: true, size: (l.size ?? 8) * s, rotation: l.angle ?? 0, offsetX: (l.dx ?? 0) * s, offsetY: (l.dy ?? 0) * s, billboardMode3D: 'FaceNearPlane',
        anchorPoint: { x: 0, y: l.shape === 'pin' ? -0.5 : 0 }, anchorPointUnits: 'Relative', ...(geom === 'point' ? {} : { markerPlacement: placement(l, geom, s) }), effects: fx };
      if (l.tex) return { ...base, type: 'CIMPictureMarker', url: textureUrl(l.tex), scaleX: 1, tintColor: c };
      if (asPicture) {
        const size = base.size, line = (l.outline?.width ?? 0) / size;
        return { ...base, size: size * (1 + line), type: 'CIMPictureMarker', scaleX: 1, tintColor: [255, 255, 255, 255], url: shapeUrl(SHAPES[l.shape ?? 'circle'], c, l.paint2 ? c2 : null, l.outline ? { color: rgba(l.outline.paint, ctx), line } : null) };
      }
      const inner: any[] = [];
      if (l.outline) inner.push(stroke(rgba(l.outline.paint, ctx), l.outline.width));
      if (l.paint2) inner.push({ type: 'CIMGradientFill', enable: true, colorRamp: rampOf(c, c2), gradientMethod: 'Linear', angle: 90, gradientSize: 100, gradientSizeUnits: 'Relative', gradientType: 'Continuous', interval: 16 });
      else inner.push({ type: 'CIMSolidFill', enable: true, color: c });
      return { ...base, type: 'CIMVectorMarker', frame: { xmin: -5, ymin: -5, xmax: 5, ymax: 5 }, scaleSymbolsProportionally: false, respectFrame: true,
        markerGraphics: [{ type: 'CIMMarkerGraphic', geometry: { rings: [SHAPES[l.shape ?? 'circle']] }, symbol: { type: 'CIMPolygonSymbol', symbolLayers: inner } }] };
    }
  }
}

const TYPE = { point: 'CIMPointSymbol', line: 'CIMLineSymbol', polygon: 'CIMPolygonSymbol' } as const;

export function compileSymbol(stack: SymLayer[], geom: Geom, ctx: Ctx): any {
  const on = stack.filter(l => l.on);
  // Vector and picture markers in one point symbol force the renderer to swap batches per feature, which takes minutes
  // on large layers. When a stack mixes them, plain shapes become pictures too.
  const asPicture = geom === 'point' && on.length > 1 && on.some(l => l.tex || l.paint2);
  const symbolLayers = on.map(l => compileLayer(l, geom, ctx, asPicture));
  return { type: 'cim', data: { type: 'CIMSymbolReference', symbol: { type: TYPE[geom], symbolLayers, ...(geom === 'point' ? { haloSize: 0, scaleX: 1, angleAlignment: 'Display' } : {}) } } };
}
/** Layer order in a stack follows CIM: the first entry draws on top. */
export const invisible = (geom: Geom) => compileSymbol([], geom, { main: '#000000', accent: '#000000', scale: 1, alpha: 0 });
