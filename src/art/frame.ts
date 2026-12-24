/** Places the ground on the page for map art. Areas can be a mountain or a continent, so it uses an equal-area projection centred on the page. */
import type { Page, Spot } from '../poster/poster';

/** `km` is the width of the page on the ground. `turn` is the compass direction at the top of the page. */
export interface View { lat: number; lon: number; km: number; turn?: number }
export interface Size { w: number; h: number }
/** Art is laid out on a page whose short side is 1000 units, then scaled, so the screen and the file match. */
export const unitSize = (p: Page): Size => { const u = Math.min(p.w, p.h) / 1000; return { w: p.w / u, h: p.h / u }; };

const R = 6371.0088, rad = Math.PI / 180;
export const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;
/** Lambert azimuthal equal-area. `to` and `from` give null for places the page cannot show. */
export function project(v: View, s: Size) {
  const k = v.km / s.w, p = v.lat * rad, sp = Math.sin(p), cp = Math.cos(p), t = (v.turn ?? 0) * rad, st = Math.sin(t), ct = Math.cos(t);
  return {
    /** Many points at once, x and y in turn. Points the page cannot show become NaN. */
    many(xy: Float32Array, a: number, b: number, out: Float32Array, o: number) {
      const K = R / k; for (; a < b; a += 2, o += 2) { const f = xy[a + 1] * rad, d = (xy[a] - v.lon) * rad, sf = Math.sin(f), cf = Math.cos(f), cd = Math.cos(d), q = 1 + sp * sf + cp * cf * cd; if (q < 0.02) { out[o] = out[o + 1] = NaN; continue; } const m = K * Math.sqrt(2 / q), e = m * cf * Math.sin(d), n = m * (cp * sf - sp * cf * cd); out[o] = s.w / 2 + e * ct - n * st; out[o + 1] = s.h / 2 - (e * st + n * ct); }
    },
    to(lon: number, lat: number): [number, number] | null {
      const f = lat * rad, d = (lon - v.lon) * rad, sf = Math.sin(f), cf = Math.cos(f), cd = Math.cos(d); const q = 1 + sp * sf + cp * cf * cd; if (q < 0.02) return null;
      const m = (R * Math.sqrt(2 / q)) / k, e = m * cf * Math.sin(d), n = m * (cp * sf - sp * cf * cd); return [s.w / 2 + e * ct - n * st, s.h / 2 - (e * st + n * ct)];
    },
    from(x: number, y: number): [number, number] | null {
      const a = (x - s.w / 2) * k, b = (s.h / 2 - y) * k, e = a * ct + b * st, n = b * ct - a * st; const r = Math.hypot(e, n); if (r < 1e-9) return [v.lon, v.lat]; if (r > 1.98 * R) return null;
      const c = 2 * Math.asin(r / (2 * R)), sc = Math.sin(c), cc = Math.cos(c); const lat = Math.asin(Math.max(-1, Math.min(1, cc * sp + (n * sc * cp) / r))); return [wrap(v.lon + Math.atan2(e * sc, r * cp * cc - n * sp * sc) / rad), lat / rad];
    },
  };
}
/** Moves the view so that the ground at `from` lands on `to` (page units), zoomed by `zoom`. */
export function shiftView(v: View, s: Size, from: Spot, to: Spot, zoom: number, min: number, max: number): View {
  const km = Math.max(min, Math.min(max, v.km / zoom)), z = km / v.km; const ground = project(v, s).from(from.x, from.y), c = project(v, s).from(from.x - (to.x - s.w / 2) * z, from.y - (to.y - s.h / 2) * z); if (!ground || !c) return v;
  let n: View = { ...v, lon: c[0], lat: c[1], km };
  // Moving the centre bends a wide map slightly, so nudge until the pointer is back on the same ground.
  for (let i = 0; i < 3; i++) { const p = project(n, s), q = p.to(...ground), e = q && p.from(s.w / 2 + q[0] - to.x, s.h / 2 + q[1] - to.y); if (e) n = { ...n, lon: e[0], lat: e[1] }; }
  return { ...n, lat: Math.max(-84, Math.min(84, n.lat)) };
}
/** Frames a south, north, west, east box with some room around it. */
export function frameBox(b: [number, number, number, number], s: Size, min: number, max: number): View {
  const lat = (b[0] + b[1]) / 2, lon = (b[2] + b[3]) / 2; const wide = (b[3] - b[2]) * 111.2 * Math.cos(lat * rad), high = (b[1] - b[0]) * 111.2;
  return { lat, lon, km: Math.max(min, Math.min(max, Math.max(wide, (high * s.w) / s.h) * 1.25)) };
}

/** South, west, north and east reach of the page, for asking a service what lies there. */
export function reach(v: View, s: Size): [west: number, south: number, east: number, north: number] {
  const at = project(v, s); const e: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]; let off = false; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) { const p = at.from((s.w * i) / 12, (s.h * j) / 12); if (!p) { off = true; continue; } let lon = p[0]; while (lon - v.lon > 180) lon -= 360; while (lon - v.lon < -180) lon += 360; e[0] = Math.min(e[0], lon); e[2] = Math.max(e[2], lon); e[1] = Math.min(e[1], p[1]); e[3] = Math.max(e[3], p[1]); }
  const pole = (lat: number) => { const q = at.to(0, lat); return !!q && q[0] >= 0 && q[1] >= 0 && q[0] <= s.w && q[1] <= s.h; }; if (pole(90)) e[3] = 90; if (pole(-90)) e[1] = -90; if (off || pole(90) || pole(-90)) { e[0] = v.lon - 180; e[2] = v.lon + 180; } return e;
}
