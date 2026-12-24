/** Draws many symbols at once in a small hidden map and cuts the picture into previews. */
import type { Geom, SymLayer } from '../model/project';
import { compileSymbol } from '../symbology/cim';
import { loadSdk } from './engine';

export interface SheetItem { id: string; geom: Geom; stack: SymLayer[]; main: string; accent: string }
export const CELL = { w: 132, h: 88, cols: 6, rows: 4 };

export class Sheet {
  private queue: Promise<unknown> = Promise.resolve();
  private constructor(private box: HTMLElement, private view: any, private layer: any, private k: any) {}
  static async create(): Promise<Sheet> {
    const k = await loadSdk(); const box = document.createElement('div'); box.className = 'offscreen'; box.style.cssText = `width:${CELL.w * CELL.cols}px;height:${CELL.h * CELL.rows}px;left:-4000px`; document.body.append(box);
    const layer = new k.GraphicsLayer(); const map = new k.Map({ layers: [layer] });
    // One map unit is one pixel, so shapes can be laid out like a page.
    const view = new k.MapView({ container: box, map, spatialReference: { wkid: 102100 }, center: { x: 0, y: 0, spatialReference: { wkid: 102100 } }, scale: 96 * 39.37, ui: { components: [] }, constraints: { snapToZoom: false }, background: null, popupEnabled: false });
    await view.when(); return new Sheet(box, view, layer, k);
  }
  /** Returns transparent PNG previews keyed by id. Batches run one after another. */
  draw(items: SheetItem[]): Promise<Record<string, string>> { const run = this.queue.then(() => this.batch(items.slice(0, CELL.cols * CELL.rows))); this.queue = run.catch(() => {}); return run; }
  private async batch(items: SheetItem[]): Promise<Record<string, string>> {
    const r = this.view.resolution, sr = { wkid: 102100 }; const W = CELL.w * CELL.cols, H = CELL.h * CELL.rows; this.layer.removeAll();
    const P = (x: number, y: number) => [this.view.center.x + (x - W / 2) * r, this.view.center.y + (H / 2 - y) * r];
    this.layer.addMany(items.map((it, i) => {
      const x = (i % CELL.cols) * CELL.w, y = Math.floor(i / CELL.cols) * CELL.h; const biggest = Math.max(1, ...it.stack.filter(l => l.on).map(l => (l.kind === 'cim' ? l.cim.size ?? 0 : l.size ?? 0))); const scale = it.geom === 'point' ? Math.min(2.2, 46 / biggest) : 1;
      const symbol = compileSymbol(it.stack, it.geom, { main: it.main, accent: it.accent, scale, alpha: 1 }); const m = 16;
      const geometry = it.geom === 'point' ? { type: 'point', x: P(x + CELL.w / 2, 0)[0], y: P(0, y + CELL.h / 2)[1], spatialReference: sr }
        : it.geom === 'line' ? { type: 'polyline', paths: [Array.from({ length: 25 }, (_, j) => { const t = j / 24; return P(x + m + (CELL.w - 2 * m) * t, y + CELL.h / 2 + Math.sin(t * 6.283) * 17); })], spatialReference: sr }
        : { type: 'polygon', rings: [[[m, m], [CELL.w - m, m], [CELL.w - m, CELL.h - m], [m, CELL.h - m], [m, m]].map(([a, b]) => P(x + a, y + b))], spatialReference: sr };
      return new this.k.Graphic({ geometry, symbol });
    }));
    const out: Record<string, string> = {}; const c = document.createElement('canvas'); c.width = CELL.w; c.height = CELL.h; const g = c.getContext('2d', { willReadFrequently: true })!; const start = Date.now();
    // The view can report that it is done before new symbols have started to draw, so empty cells get a few more chances.
    let empty = 1; for (let tries = 0; empty && !(empty === items.length && tries > 3) && tries < 8 && Date.now() - start < 12000; tries++) {
      let calm = 0; for (const t = Date.now(); calm < 4 && Date.now() - t < 9000;) { await new Promise(q => setTimeout(q, 60)); calm = this.view.updating ? 0 : calm + 1; }
      const shot = await this.view.takeScreenshot({ format: 'png' }); const img = new Image(); img.src = shot.dataUrl; await img.decode(); const f = img.width / W; empty = 0;
      items.forEach((it, i) => { g.clearRect(0, 0, CELL.w, CELL.h); g.drawImage(img, (i % CELL.cols) * CELL.w * f, Math.floor(i / CELL.cols) * CELL.h * f, CELL.w * f, CELL.h * f, 0, 0, CELL.w, CELL.h); const px = g.getImageData(0, 0, CELL.w, CELL.h).data; let ink = 0; for (let k = 3; k < px.length && ink < 12; k += 4) if (px[k] > 12) ink++; if (ink < 12) empty++; out[it.id] = c.toDataURL('image/png'); });
      if (empty) await new Promise(q => setTimeout(q, 150 + tries * 100));
    }
    this.layer.removeAll();
    // One symbol the engine cannot handle can blank all the others, so a fully empty sheet is drawn again in halves.
    if (empty === items.length && items.length > 1) { const h = Math.ceil(items.length / 2); return { ...(await this.batch(items.slice(0, h))), ...(await this.batch(items.slice(h))) }; }
    return out;
  }
  destroy() { this.view.destroy(); this.box.remove(); }
}
