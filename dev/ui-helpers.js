// Small helpers for driving the studio from the browser console while testing. Load with: await import('/dev/ui-helpers.js')
import { store } from '/src/ui/store.ts';
const W = window;
W.__test = 1; W.store = store;
W.all = (s, r = document) => [...r.querySelectorAll(s)];
W.wait = ms => new Promise(r => setTimeout(r, ms));
W.until = async (f, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await W.wait(80); } return null; };
W.put = (el, v) => { Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
W.btn = (t, r = document) => W.all('button', r).find(b => b.innerText.trim().startsWith(t) || b.getAttribute('aria-label') === t);
W.click = (t, r) => { const b = W.btn(t, r); if (!b) throw new Error(`No button "${t}"`); b.click(); };
W.toasts = () => W.all('.toasts span').map(x => x.innerText);
/** Counts distinct colours in the middle of the map, a quick sign that something was drawn. */
W.ink = async () => { await store.engine.idle(); const s = await store.engine.screenshot({ width: 300, height: 200 }); const i = new Image(); i.src = s.dataUrl; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; const n = new Set(); for (let k = 0; k < d.length; k += 4) n.add(`${d[k] >> 4},${d[k + 1] >> 4},${d[k + 2] >> 4}`); return n.size; };
export {};
