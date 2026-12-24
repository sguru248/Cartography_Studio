/** Reads the small river files in public/hydro, made from RiverATLAS by scripts/rivers-pack.mjs. */
import { ArtError } from './terrain';

/** Rivers as links between confluences. Coordinates start at the downstream end, in degrees. */
export interface Rivers {
  n: number;
  /** A link's number and how many links drain through it, itself included. Everything upstream of link i is numbered id[i] to id[i] + size[i] - 1. */
  id: Int32Array; size: Int32Array; root: Int32Array; endo: Uint8Array; /** 0 to 127, the same for a river system at every detail. */ tag: Uint8Array;
  /** km to the sea or to the inland end, cubic metres a second, square km drained, stream order. */
  dn: Float32Array; q: Float32Array; up: Float32Array; ord: Uint8Array;
  off: Int32Array; xy: Float32Array;
}
export interface RiverIndex { levels: { min: number; unit: number; tiles: Record<string, [w: number, s: number, e: number, n: number, bytes: number]> }[] }

export async function unzip(b: ArrayBuffer): Promise<ArrayBuffer> { return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
export function unpack(buf: ArrayBuffer, unit: number): Rivers {
  const h = new DataView(buf), n = h.getUint32(0, true), groups = h.getUint32(4, true), bytes = new Uint8Array(buf); const col: { p: number; end: number }[] = []; let at = 52; for (let i = 0; i < 11; i++) { const l = h.getUint32(8 + i * 4, true); col.push({ p: at, end: at + l }); at += l; } if (at !== buf.byteLength) throw new Error('damaged river file');
  const u = (c: { p: number }) => { let v = 0, k = 1, b: number; do { b = bytes[c.p++]; v += (b & 127) * k; k *= 128; } while (b & 128); return v; }, s = (c: { p: number }) => { const v = u(c); return v & 1 ? -(v + 1) / 2 : v / 2; };
  const [ids, sizes, counts, dns, qs, ups, ords, starts, xs, ys, basins] = col; const r: Rivers = { n, id: new Int32Array(n), size: new Int32Array(n), root: new Int32Array(n), endo: new Uint8Array(n), tag: new Uint8Array(n), dn: new Float32Array(n), q: new Float32Array(n), up: new Float32Array(n), ord: new Uint8Array(n), off: new Int32Array(n + 1), xy: new Float32Array(0) };
  for (let i = 0; i < n; i++) r.off[i + 1] = r.off[i] + u(counts); r.xy = new Float32Array(r.off[n] * 2); const k = unit / 240; let id = 0, dn = 0, x = 0, y = 0;
  for (let i = 0; i < n; i++) { r.id[i] = id += u(ids); r.size[i] = u(sizes); r.dn[i] = dn += s(dns); r.q[i] = (2 ** (bytes[qs.p++] / 9) - 1) / 1000; r.up[i] = 2 ** (bytes[ups.p++] / 10); r.ord[i] = bytes[ords.p++]; x += s(starts); y += s(starts); let a = x, b = y, o = r.off[i] * 2; r.xy[o++] = a * k - 180; r.xy[o++] = b * k - 90; for (const e = r.off[i + 1] * 2; o < e;) { a += s(xs); b += s(ys); r.xy[o++] = a * k - 180; r.xy[o++] = b * k - 90; } }
  let from = u(basins); for (let g = 0; g < groups; g++) { const root = u(basins); u(basins); const inland = bytes[basins.p++], to = g + 1 < groups ? u(basins) : n; r.root.fill(root, from, to); r.endo.fill(inland & 1, from, to); r.tag.fill(inland >> 1, from, to); from = to; }
  return r;
}

const BASE = `${import.meta.env?.BASE_URL ?? './'}hydro/`; let index: Promise<RiverIndex> | null = null; const files = new Map<string, Promise<Rivers>>();
const grab = async (path: string) => { const r = await fetch(BASE + path, { signal: AbortSignal.timeout(45000) }).catch(() => null); if (!r?.ok) throw new ArtError('The river data did not load. Check your connection and try again.'); return r; };
export const riverIndex = () => (index ??= grab('rivers.json').then(r => r.json()).catch(e => { index = null; throw e; }));
export const tagOf = (id: number) => Math.imul(id, 0x9e3779b1) >>> 25;
/** Which detail holds streams this small, unless the page is too wide for it. */
export const levelFor = (km: number, minUp: number) => (km > 9000 ? (minUp < 2500 && km < 14000 ? 1 : 0) : minUp < 300 && km <= 6000 ? 2 : minUp < 2500 ? 1 : 0);
export const touching = (ix: RiverIndex, level: number, [w, s, e, n]: [number, number, number, number]) => Object.entries(ix.levels[level].tiles).filter(([, b]) => b[1] <= n && b[3] >= s && [-360, 0, 360].some(d => b[0] + d <= e && b[2] + d >= w)).map(([k]) => k);
export async function loadRivers(area: [number, number, number, number], level: number, step?: (n: number, all: number) => void): Promise<Rivers[]> {
  const ix = await riverIndex(), keys = touching(ix, level, area); let done = 0; if (files.size > 160) files.clear();
  return Promise.all(keys.map(k => { const id = `r${level}/${k}.bin`; let f = files.get(id); if (!f) { f = grab(id).then(r => r.arrayBuffer()).then(unzip).then(b => unpack(b, ix.levels[level].unit)); f.catch(() => files.delete(id)); files.set(id, f); } return f.then(r => { step?.(++done, keys.length); return r; }); }));
}

/** Basin areas as rings in degrees. `tone` differs between neighbours. */
export interface Basins { tone: Uint8Array; rings: Float32Array[][] }
export function unpackBasins(buf: ArrayBuffer): Basins {
  const b = new Uint8Array(buf); let p = 1; const k = b[0] / 240; const u = () => { let v = 0, m = 1, c: number; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; }, s = () => { const v = u(); return v & 1 ? -(v + 1) / 2 : v / 2; };
  const arcs: Float32Array[] = []; let x = 0, y = 0; for (let n = u(); n > 0; n--) { const a = new Float32Array(u() * 2); for (let i = 0; i < a.length; i += 2) { x += s(); y += s(); a[i] = x * k - 180; a[i + 1] = y * k - 90; } arcs.push(a); }
  const n = u(), tone = new Uint8Array(n), rings: Float32Array[][] = []; let was = 0; for (let i = 0; i < n; i++) { tone[i] = b[p++]; const own: Float32Array[] = []; for (let r = u(); r > 0; r--) { const pts: number[] = []; for (let c = u(); c > 0; c--) { was += s(); const a = arcs[was >> 1], back = was & 1; for (let j = pts.length ? 1 : 0; j < a.length / 2; j++) { const q = back ? a.length / 2 - 1 - j : j; pts.push(a[q * 2], a[q * 2 + 1]); } } own.push(Float32Array.from(pts)); } rings.push(own); }
  return { tone, rings };
}
const areas = new Map<number, Promise<Basins>>();
export function loadBasins(level: number) { let r = areas.get(level); if (!r) { r = grab(`b${level}.bin`).then(q => q.arrayBuffer()).then(unzip).then(unpackBasins); r.catch(() => areas.delete(level)); areas.set(level, r); } return r; }
