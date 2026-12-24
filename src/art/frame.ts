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
