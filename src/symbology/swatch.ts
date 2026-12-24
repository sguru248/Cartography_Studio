/** Draws a symbol stack onto a small canvas for the legend, the layer list and exported pictures. */
import type { Geom, SymLayer } from '../model/project';
import { compileLayer, resolveHex, SHAPES, type Ctx } from './cim';
import { hexToRgb } from './palettes';
import { picture } from './pictures';
import { textureCanvas } from './textures';

const css = (hex: string, a: number) => `rgba(${hexToRgb(hex).join(',')},${a})`;
const tinted = new Map<string, HTMLCanvasElement>();
function tint(tex: string, hex: string): HTMLCanvasElement {
  const k = tex + hex; let c = tinted.get(k); if (c) return c;
  const s = textureCanvas(tex); c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const g = c.getContext('2d')!;
  g.drawImage(s, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = hex; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(s, 0, 0);
  if (tinted.size > 200) tinted.clear(); tinted.set(k, c); return c;
}
/** ArcGIS multiplies a picture by its tint, and white leaves it as it is. */
function stained(url: string, src: HTMLCanvasElement, t: number[]): HTMLCanvasElement {
  if (t[0] > 250 && t[1] > 250 && t[2] > 250) return src; const k = `${url}|${t.slice(0, 3)}`; const have = tinted.get(k); if (have) return have;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d')!; g.drawImage(src, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${t[0]},${t[1]},${t[2]})`; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0);
  if (tinted.size > 200) tinted.clear(); tinted.set(k, c); return c;
}
const PT = 4 / 3;
const rgba = (c: number[] = [0, 0, 0, 255]) => `rgba(${c[0]},${c[1]},${c[2]},${(c[3] ?? 255) / 255})`;
const fx = (l: any, n: string) => l.effects?.find((e: any) => e.type === `CIMGeometricEffect${n}`);
const rampEnds = (r: any): [number[], number[]] => (r.colorRamps ? [rampEnds(r.colorRamps[0])[0], rampEnds(r.colorRamps[r.colorRamps.length - 1])[1]] : r.colors?.length ? [r.colors[0], r.colors[r.colors.length - 1]] : [r.fromColor, r.toColor]);

/** Draws one original ArcGIS symbol layer. `path` is the shape to paint; points and vector markers draw around the origin. */
function drawCim(g: CanvasRenderingContext2D, l: any, geom: Geom, path: Path2D, w: number, h: number, zoom = 1, depth = 0) {
  if (l.enable === false || depth > 3) return; const cx = w / 2, cy = h / 2;
  const area = (style: any) => { if (geom === 'line' && !depth) { g.strokeStyle = style; g.lineWidth = 3; g.stroke(path); return; } g.fillStyle = style; const d = fx(l, 'Donut'); if (d) { g.save(); g.clip(path, 'evenodd'); g.strokeStyle = style; g.lineWidth = d.width * 2 * zoom; g.stroke(path); g.restore(); } else g.fill(path, 'evenodd'); };
  const pen = (style: any) => { g.strokeStyle = style; g.lineWidth = Math.max(0.2, (l.width ?? 1) * zoom); g.lineCap = l.capStyle === 'Butt' ? 'butt' : l.capStyle === 'Square' ? 'square' : 'round'; g.setLineDash((fx(l, 'Dashes')?.dashTemplate ?? []).map((v: number) => v * zoom)); const o = (fx(l, 'Offset')?.offset ?? 0) * zoom; if (o && !depth) { if (geom === 'polygon') { const i = 2.5 - o; g.strokeRect(i, i, Math.max(0, w - 2 * i), Math.max(0, h - 2 * i)); } else { g.save(); g.translate(0, -o); g.stroke(path); g.restore(); } } else g.stroke(path); };
  const raw = l.url ? picture(l.url) : null, img = raw && l.tintColor ? stained(l.url, raw, l.tintColor) : raw;
  if (l.type === 'CIMSolidFill') area(rgba(l.color)); else if (l.type === 'CIMSolidStroke') pen(rgba(l.color));
  else if (l.type === 'CIMGradientFill' || l.type === 'CIMGradientStroke') { const [a, b] = rampEnds(l.colorRamp); const q = depth ? g.createLinearGradient(0, -h / 2, 0, h / 2) : g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, rgba(a)); q.addColorStop(1, rgba(b)); l.type === 'CIMGradientFill' ? area(q) : pen(q); }
  else if (l.type === 'CIMHatchFill') { g.save(); g.clip(path); g.translate(depth ? 0 : cx, depth ? 0 : cy); g.rotate((-(l.rotation ?? 0) * Math.PI) / 180); const D = w + h, sep = Math.max(1, l.separation ?? 5); for (const s of [...l.lineSymbol.symbolLayers].reverse()) if (s.color) { g.strokeStyle = rgba(s.color); g.lineWidth = s.width ?? 1; g.setLineDash(fx(s, 'Dashes')?.dashTemplate ?? []); for (let y = -D + ((l.offsetY ?? 0) % sep); y < D; y += sep) { g.beginPath(); g.moveTo(-D, y); g.lineTo(D, y); g.stroke(); } } g.restore(); }
  else if ((l.type === 'CIMPictureFill' || l.type === 'CIMPictureStroke') && img) { const p = g.createPattern(img, 'repeat')!; p.setTransform(new DOMMatrix().scale(l.type === 'CIMPictureFill' ? Math.min(l.height ?? 32, h * 1.3) / img.height : (l.width ?? 4) / img.height)); g.globalAlpha *= (l.tintColor?.[3] ?? 255) / 255; l.type === 'CIMPictureFill' ? area(p) : pen(p); }
  else if (/Marker$/.test(l.type)) {
    const size = (l.size ?? 8) * zoom; const f = l.frame, k = f ? size / Math.max(1e-6, f.ymax - f.ymin) : 1; const ax = (l.anchorPoint?.x ?? 0) * size, ay = (l.anchorPoint?.y ?? 0) * size;
    const one = (x: number, y: number) => {
      g.save(); g.translate(x + (l.offsetX ?? 0) * zoom, y - (l.offsetY ?? 0) * zoom); g.rotate((-(l.rotation ?? 0) * Math.PI) / 180); if (l.anchorPointUnits !== 'Absolute') g.translate(-ax, ay);
      if (img) { g.globalAlpha *= (l.tintColor?.[3] ?? 255) / 255; const W = (size * img.width) / img.height; g.drawImage(img, -W / 2, -size / 2, W, size); }
      else if (f) for (const m of [...(l.markerGraphics ?? [])].reverse()) {
        const p = new Path2D(); const mx = (f.xmin + f.xmax) / 2, my = (f.ymin + f.ymax) / 2; for (const r of m.geometry.rings ?? m.geometry.paths ?? []) { r.forEach(([a, b]: number[], i: number) => (i ? p.lineTo((a - mx) * k, (my - b) * k) : p.moveTo((a - mx) * k, (my - b) * k))); if (m.geometry.rings) p.closePath(); }
        if (m.textString && m.symbol) { const t = m.symbol; g.fillStyle = rgba(t.symbol?.symbolLayers?.find((q: any) => q.color)?.color); g.font = `${(t.height ?? 10) * k}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.textString, ((m.geometry.x ?? mx) - mx) * k, (my - (m.geometry.y ?? my)) * k); continue; }
        for (const s of [...(m.symbol?.symbolLayers ?? [])].reverse()) { g.save(); drawCim(g, s, 'polygon', p, size, size, l.scaleSymbolsProportionally ? k : zoom, depth + 1); g.restore(); }
      }
      g.restore();
    };
    if (depth || geom === 'point') { one(depth ? 0 : cx, depth ? 0 : cy); return; } const pl = l.markerPlacement;
    if (geom === 'line') { if (/Extremities|Vertices/.test(pl?.type)) { one(3, h * 0.72); one(w - 3, h * 0.28); } else if (/OnLine/.test(pl?.type)) one(cx, cy); else for (let t = 0.12; t < 1; t += 0.25) one(3 + (w - 6) * t, h * 0.5); }
    else if (/InsidePolygon/.test(pl?.type)) { g.save(); g.clip(path); const sx = Math.max(3, pl.stepX ?? 12), sy = Math.max(3, pl.stepY ?? 12), j = pl.gridType === 'Random' ? 0.35 : 0; let n = 0; for (let y = sy / 2; y < h; y += sy) for (let x = sx / 2; x < w; x += sx) { n++; one(x + Math.sin(n * 12.9) * sx * j, y + Math.sin(n * 78.2) * sy * j); } g.restore(); }
    else one(cx, cy);
  }
}

export function drawSwatch(g: CanvasRenderingContext2D, w: number, h: number, stack: SymLayer[], geom: Geom, ctx: Ctx, opts: { mask?: boolean; top?: number; light?: boolean } = {}) {
  g.save(); g.scale(PT, PT); w /= PT; h /= PT; g.lineJoin = 'round';
  const outline = () => { const p = new Path2D(); const i = 2.5; p.rect(i, i, w - 2 * i, h - 2 * i); return p; };
  const path = geom === 'line' ? (() => { const p = new Path2D(); p.moveTo(3, h * 0.72); p.bezierCurveTo(w * 0.35, h * 0.05, w * 0.6, h * 1.05, w - 3, h * 0.28); return p; })() : outline();
  const maxSize = geom === 'point' ? Math.max(1, ...stack.filter(l => l.on && (l.kind === 'marker' || l.kind === 'cim')).map(l => (l.kind === 'cim' ? (l.cim.size ?? 8) * (l.mul ?? 1) : l.size ?? 8) * Math.max(ctx.scale, opts.top ?? 0))) : 1;
  const fit = geom === 'point' ? Math.min(1, (Math.min(w, h) - 1) / maxSize) : 1;
  for (const l of [...stack].reverse()) {
    if (!l.on) continue;
    if (l.kind === 'cim') { g.save(); if (geom === 'point') { g.translate(w / 2, h / 2); g.scale(fit, fit); g.translate(-w / 2, -h / 2); } drawCim(g, compileLayer(l, geom, ctx), geom, path, w, h); g.restore(); continue; }
    const hex = resolveHex(l.paint, ctx), a = (l.paint.a ?? 1) * ctx.alpha, s = geom === 'polygon' ? 1 : ctx.scale; g.save();
    if (l.fx?.move) g.translate(l.fx.move[0], -l.fx.move[1]);
    const fillWith = (style: string | CanvasPattern | CanvasGradient) => {
      if (geom === 'line') { g.strokeStyle = style; g.lineWidth = l.fx?.taper ? ((l.fx.taper[0] + l.fx.taper[1]) / 2) * s : 3 * s; g.lineCap = 'round'; g.stroke(path); return; }
      g.fillStyle = style; if (l.fx?.donut) { g.beginPath(); g.save(); g.clip(path); g.strokeStyle = style; g.lineWidth = l.fx.donut * 2; g.stroke(path); g.restore(); } else g.fill(path);
    };
    const pattern = (img: HTMLCanvasElement, scale: number) => { const p = g.createPattern(img, 'repeat')!; p.setTransform(new DOMMatrix().scale(scale)); return p; };
    if (l.kind === 'fill') fillWith(css(hex, a));
    else if (l.kind === 'gradfill') { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, css(hex, a)); const b = l.paint2 ?? { ...l.paint, a: 0 }; q.addColorStop(1, css(resolveHex(b, ctx), (b.a ?? 1) * ctx.alpha)); fillWith(q); }
    else if (l.kind === 'texture') { g.globalAlpha = a; fillWith(pattern(tint(l.tex ?? 'paper', hex), (l.size ?? 96) / textureCanvas(l.tex ?? 'paper').height)); }
    else if (l.kind === 'hatch') {
      g.clip(path); g.strokeStyle = css(hex, a); g.lineWidth = l.width ?? 1; const sep = l.sep ?? 6, D = w + h; g.translate(w / 2, h / 2); g.rotate((-(l.angle ?? 45) * Math.PI) / 180);
      for (let y = -D + (l.dy ?? 0); y < D; y += sep) { g.beginPath(); if (l.fx?.wave) { for (let x = -D; x < D; x += 1) g.lineTo(x, y + Math.sin((x / l.fx.wave.period) * 6.283) * l.fx.wave.amp * 0.7); } else { g.moveTo(-D, y); g.lineTo(D, y); } g.stroke(); }
    } else if (l.kind === 'stroke' || l.kind === 'gradstroke' || l.kind === 'texstroke') {
      if (geom !== 'point') {
        if (geom === 'polygon' && (l.fx?.buffer ?? 0) > 3) { g.restore(); continue; }
        g.lineWidth = (l.width ?? 1) * s; g.lineCap = l.cap === 'Butt' || l.fx?.dash ? 'butt' : 'round'; g.setLineDash(l.fx?.dash ?? []);
        if (l.kind === 'texstroke') { g.globalAlpha = a; g.strokeStyle = pattern(tint(l.tex ?? 'yarn', hex), ((l.width ?? 5) * s) / textureCanvas(l.tex ?? 'yarn').width); }
        else if (l.kind === 'gradstroke') { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, css(hex, a)); const b = l.paint2 ?? { ...l.paint, a: 0 }; q.addColorStop(1, css(resolveHex(b, ctx), (b.a ?? 1) * ctx.alpha)); g.strokeStyle = q; }
        else g.strokeStyle = css(hex, a);
        if (geom === 'polygon' && l.fx?.offset) { const i = 2.5 - l.fx.offset; g.strokeRect(i, i, w - 2 * i, h - 2 * i); } else g.stroke(path);
      }
    } else if (l.kind === 'marker') {
      const size = (l.size ?? 8) * s * fit;
      const one = (cx: number, cy: number) => {
        g.save(); g.translate(cx + (l.dx ?? 0) * s * fit, cy - (l.dy ?? 0) * s * fit); g.rotate(((l.angle ?? 0) * -Math.PI) / 180);
        if (l.tex) { g.globalAlpha = a; g.drawImage(tint(l.tex, hex), -size / 2, -size / 2, size, size); }
        else {
          g.beginPath(); SHAPES[l.shape ?? 'circle'].forEach(([x, y]) => g.lineTo((x / 10) * size, (-y / 10) * size)); g.closePath();
          if (l.paint2) { const q = g.createLinearGradient(0, -size / 2, 0, size / 2); q.addColorStop(0, css(hex, a)); q.addColorStop(1, css(resolveHex(l.paint2, ctx), (l.paint2.a ?? 1) * ctx.alpha)); g.fillStyle = q; } else g.fillStyle = css(hex, a);
          g.fill(); if (l.outline) { g.strokeStyle = css(resolveHex(l.outline.paint, ctx), (l.outline.paint.a ?? 1) * ctx.alpha); g.lineWidth = l.outline.width * fit; g.stroke(); }
        }
        g.restore();
      };
      if (geom === 'point' || l.place === 'center') one(w / 2, h / 2);
      else if (geom === 'line') { if (l.place === 'ends' || l.place === 'vertices') { one(3, h * 0.72); one(w - 3, h * 0.28); } else for (let t = 0.12; t < 1; t += 0.25) one(3 + (w - 6) * t, h * 0.5); }
      else { g.clip(path); const st = Math.max(2, l.step ?? 12); for (let y = st / 2; y < h; y += st) for (let x = st / 2; x < w; x += st) one(x, y); }
    }
    g.restore();
  }
  // White dots and lines would vanish on a light page, so they get a dark chip.
  if (opts.light && geom !== 'polygon') { const { width, height } = g.canvas; const d = g.getImageData(0, 0, width, height).data; let sum = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; n += a; sum += a * (0.21 * d[i] + 0.72 * d[i + 1] + 0.07 * d[i + 2]); } if (n > 0 && sum / n > 205) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#22323b'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; } }
  if (opts.mask) { g.globalCompositeOperation = 'destination-out'; g.filter = 'blur(3px)'; g.fillStyle = '#000'; g.fillRect(8, 7, w - 16, h - 14); g.filter = 'none'; }
  g.restore();
}
