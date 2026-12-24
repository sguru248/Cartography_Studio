// Opens every style set in the catalogue and draws samples of each geometry. Results collect in window.cov.
// In the console: await import('/dev/coverage.js')
import { SETS } from '/src/esri/catalog.ts';
import { openSet } from '/src/esri/styles.ts';
import { Sheet } from '/src/map/sheet.ts';
const blank = async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 12) n++; return n < 12; };
const cov = (window.cov = { done: [], err: [], notes: {}, tested: 0, running: true });
window.blank = blank;
(async () => {
  let sh = await Sheet.create();
  for (const s of SETS) try {
    const o = await openSet(s); const r = { t: s.title, k: s.kind, n: {}, bad: [], blank: [], skipped: o.skipped }; const items = [];
    for (const g of ['point', 'line', 'polygon']) { const e = o.entries.filter(x => x.geom === g); r.n[g] = e.length; const step = Math.max(1, Math.floor(e.length / 7)); for (const x of e.filter((_, i) => i % step === 0).slice(0, 8)) try { const b = await x.load(); b.notes.forEach(q => (cov.notes[q] = (cov.notes[q] ?? 0) + 1)); items.push({ id: x.name + '#' + x.id, geom: b.geom, stack: b.stack, main: b.main, accent: b.accent }); } catch (q) { r.bad.push(x.name + ': ' + q.message); } }
    const pics = await sh.draw(items); for (const [k, u] of Object.entries(pics)) if (await blank(u)) r.blank.push(k); cov.tested += items.length; cov.done.push(r);
  } catch (e) { cov.err.push(`${s.title} (${s.kind}): ${e.message}`); }
  sh.destroy(); cov.running = false;
})();
export {};
