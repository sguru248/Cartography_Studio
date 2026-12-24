/** Finds a place for a poster: ready-made cities, typed coordinates, or a search of OpenStreetMap names. */
export interface Place { name: string; area: string; local?: string; lat: number; lon: number; km: number;
  /** A town of lanes rather than roads, so footpaths belong on its poster. */
  walk?: boolean;
  /** South, north, west and east edges. */
  box?: [number, number, number, number] }
export const CITIES: Place[] = [
  { name: 'Dubai', area: 'United Arab Emirates', local: 'دبي', lat: 25.13, lon: 55.2, km: 22 }, { name: 'Abu Dhabi', area: 'United Arab Emirates', local: 'أبو ظبي', lat: 24.468, lon: 54.37, km: 17 },
  { name: 'Venice', area: 'Italy', local: 'Venezia', lat: 45.4375, lon: 12.3345, km: 5, walk: true }, { name: 'Paris', area: 'France', lat: 48.8606, lon: 2.3376, km: 12 },
  { name: 'Barcelona', area: 'Spain', lat: 41.391, lon: 2.1649, km: 8 }, { name: 'Amsterdam', area: 'Netherlands', lat: 52.3702, lon: 4.8952, km: 8 },
  { name: 'Tokyo', area: 'Japan', local: '東京', lat: 35.6812, lon: 139.7671, km: 16 }, { name: 'New York', area: 'United States', lat: 40.741, lon: -73.989, km: 14 },
];
export class PlaceError extends Error {}

/** "25.2, 55.27" and "25.2N 55.27E" are both read as latitude, longitude. */
export function parseCoords(q: string): { lat: number; lon: number } | null {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*°?\s*([NS])?\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?\s*$/i.exec(q); if (!m) return null;
  const lat = +m[1] * (/s/i.test(m[2] ?? '') ? -1 : 1), lon = +m[3] * (/w/i.test(m[4] ?? '') ? -1 : 1); return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

export function readPlace(r: any): Place | null {
  const lat = +r?.lat, lon = +r?.lon; if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85) return null;
  const name = String(r.name || r.display_name || '').split(',')[0].trim().slice(0, 60); if (!name) return null;
  const own = String(r.namedetails?.name ?? '').trim().slice(0, 60); const b = (r.boundingbox ?? []).map(Number);
  // A city's official limits often take in desert or sea, so the frame stays close to the centre.
  const wide = b.length === 4 && b.every(Number.isFinite) ? Math.abs(b[3] - b[2]) * 111 * Math.cos((lat * Math.PI) / 180) : 14;
  return { name, area: String(r.address?.country ?? '').slice(0, 60), ...(own && own !== name ? { local: own } : {}), lat, lon, km: Math.round(Math.max(4, Math.min(20, wide))), ...(b.length === 4 && b.every(Number.isFinite) ? { box: b as Place['box'] } : {}) };
}
export const placeNote = (r: any) => String(r.display_name ?? '').split(',').slice(1).map((x: string) => x.trim()).filter(Boolean).slice(-3).join(', ');

/**
 * The public Nominatim service allows one request a second for the whole site, only when someone asks for a search,
 * and forbids suggestions while typing: https://operations.osmfoundation.org/policies/nominatim/
 * Turn SEARCH off if its operators ask. Ready-made cities and coordinates still work without it.
 */
export const SEARCH = true;
const seen = new Map<string, { place: Place; note: string }[]>(); let next = 0;
export async function findPlaces(q: string, get: typeof fetch = fetch): Promise<{ place: Place; note: string }[]> {
  const key = q.trim().toLowerCase().replace(/\s+/g, ' '); const old = seen.get(key); if (old) return old;
  if (!SEARCH) throw new PlaceError('Place search is off at the moment. Pick a city below or type coordinates such as 25.2, 55.27.');
  const wait = next - Date.now(); next = Math.max(Date.now(), next) + 1200; if (wait > 0) await new Promise(r => setTimeout(r, wait));
  let r: Response; try { r = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&namedetails=1&accept-language=en&q=${encodeURIComponent(q.trim().slice(0, 120))}`, { signal: AbortSignal.timeout(15000) }); } catch { throw new PlaceError('The place search did not answer. Check your connection, or type coordinates such as 25.2, 55.27.'); }
  if (!r.ok) throw new PlaceError(r.status === 429 || r.status === 403 ? 'The place search is busy. Wait a minute, or type coordinates such as 25.2, 55.27.' : 'The place search is not working right now. Type coordinates such as 25.2, 55.27.');
  const list = ((await r.json().catch(() => [])) as any[]); const out: { place: Place; note: string }[] = [];
  for (const x of Array.isArray(list) ? list : []) { const place = readPlace(x); if (place && !out.some(o => o.place.name === place.name && Math.hypot(o.place.lat - place.lat, o.place.lon - place.lon) < 0.05)) out.push({ place, note: placeNote(x) }); }
  seen.set(key, out); return out;
}
