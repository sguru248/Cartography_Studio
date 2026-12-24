// Helpers for driving the studio from the browser console during development. Not part of the app.
const wait = ms => new Promise(r => setTimeout(r, ms));
export const errors = [];
const ce = console.error; console.error = (...a) => { errors.push(a.map(x => x?.message ?? String(x)).join(' ').slice(0, 300)); ce(...a); };
addEventListener('error', e => errors.push(e.message)); addEventListener('unhandledrejection', e => errors.push(`rejection ${e.reason?.message ?? e.reason}`));

export async function open(i = 0) {
  document.querySelectorAll('.samples button')[i].click();
  for (let n = 0; n < 60 && !(store.engine && store.engine.live.size); n++) await wait(200);
  await wait(300); return store.engine.idle(15000);
}
export const tab = async n => { [...document.querySelectorAll('[role=tab]')].find(b => b.textContent === n).click(); await wait(60); };
export const select = async name => { store.setUi({ selected: store.project.layers.find(l => l.name === name).id }); await wait(60); };
export async function snap(label, w = 420) {
  await wait(120); const ok = await store.engine.idle(12000); const s = await store.engine.screenshot({ width: w, height: Math.round(w * 0.8), format: 'jpg', quality: 85 });
  return { label: label + (ok ? '' : ' TIMEOUT'), url: s.dataUrl };
}
export async function sheet(shots, name, cols = 4) {
  const imgs = await Promise.all(shots.map(async s => createImageBitmap(await (await fetch(s.url)).blob())));
  const w = 340, h = 272, c = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(shots.length / cols) * (h + 22); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.font = '14px sans-serif'; x.fillStyle = '#000';
  imgs.forEach((m, i) => { const X = (i % cols) * w, Y = Math.floor(i / cols) * (h + 22); x.drawImage(m, X, Y, w - 4, h); x.fillText(shots[i].label, X + 4, Y + h + 15); });
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); return (await fetch(`/__save/shots/${name}`, { method: 'POST', body: b })).status;
}
/** Clicks every data method for a layer and photographs the map after each. */
export async function methods(layer) {
  await select(layer); await tab('Data'); const out = []; const n = document.querySelectorAll('.methods button').length;
  for (let i = 0; i < n; i++) { const b = document.querySelectorAll('.methods button')[i]; const t = b.querySelector('b').textContent; if (b.disabled) { out.push({ label: `${t} disabled`, url: 'data:,' }); continue; } b.click(); out.push(await snap(t)); }
  document.querySelectorAll('.methods button')[0].click(); return out;
}
