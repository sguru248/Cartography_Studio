/** Read access to ArcGIS Online or an ArcGIS Enterprise portal. Public by default, with the person's own access after sign-in. */
export const ONLINE = 'https://www.arcgis.com';
export class PortalError extends Error { constructor(message: string, public code = 0) { super(message); } }

export interface Item { id: string; title: string; type: string; owner: string; snippet?: string; thumbnail?: string; url?: string; access: string; licenseInfo?: string; accessInformation?: string; size?: number; modified: number; numViews?: number; typeKeywords?: string[] }
export interface Page { items: Item[]; total: number; next: number }

/** Set by the sign-in module. Requests made through it carry the person's access; the token itself never reaches this code. */
export interface Session { portal: string; username: string; fullName: string; request: (url: string, params: Record<string, string>, o: { post?: boolean; signal?: AbortSignal }) => Promise<any> }
export const access: { session: Session | null } = { session: null };
export const portalUrl = () => access.session?.portal ?? ONLINE;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Many web maps point at servers outside ArcGIS Online, so the message names the one that failed. */
const silent = (u: URL) => (/(^|\.)arcgis\.com$/.test(u.hostname) ? 'ArcGIS could not be reached. Check your internet connection and try again.' : `${u.hostname} did not answer. It may be offline, or closed to other websites.`);
async function plain(url: string, params: Record<string, string>, signal?: AbortSignal): Promise<any> {
  const u = new URL(url); for (const [k, v] of Object.entries({ f: 'json', ...params })) u.searchParams.set(k, v);
  for (let i = 0; ; i++) {
    let r: Response; try { r = await fetch(u, { signal }); } catch (e: any) { if (signal?.aborted) throw e; if (i < 1) { await sleep(500); continue; } throw new PortalError(silent(u)); }
    if (r.status >= 500 && i < 1) { await sleep(700); continue; } if (!r.ok) throw new PortalError(`The server answered ${r.status}.`, r.status);
    let j: any; try { j = await r.json(); } catch { throw new PortalError('The server did not answer with readable data.'); } if (j?.error) throw new PortalError(/^invalid url$/i.test(j.error.message) ? 'This service no longer exists, or its address has changed.' : String(j.error.message || 'The request was refused.'), j.error.code); return j;
  }
}
export const NEEDS_LOGIN = new Set([401, 403, 498, 499]);
/** Tries without a sign-in first, so public data stays public, and uses the person's access only when it is needed. */
export async function getJson(url: string, params: Record<string, string> = {}, o: { signal?: AbortSignal; own?: boolean } = {}): Promise<{ data: any; secured: boolean }> {
  const s = access.session; if (s && o.own) return { data: await s.request(url, params, { signal: o.signal }), secured: true };
  try { return { data: await plain(url, params, o.signal), secured: false }; }
  catch (e: any) { if (!(e instanceof PortalError) || !NEEDS_LOGIN.has(e.code)) throw e; if (!s) throw new PortalError('This is not public. Sign in with an ArcGIS account that can open it.', e.code); return { data: await s.request(url, params, { signal: o.signal }), secured: true }; }
}

/** Search words without the characters that have a meaning in ArcGIS queries. */
export const plainQuery = (q: string) => q.replace(/[^\p{L}\p{N}\s'’.-]/gu, ' ').replace(/\b(AND|OR|NOT)\b/g, ' ').replace(/(^|\s)-+/g, '$1').replace(/\s+/g, ' ').trim();
const rest = (p: string) => `${p}/sharing/rest`;
export async function search(q: string, o: { start?: number; num?: number; sort?: string; own?: boolean; signal?: AbortSignal; portal?: string } = {}): Promise<Page> {
  const { data } = await getJson(`${rest(o.portal ?? portalUrl())}/search`, { q, start: String(o.start ?? 1), num: String(o.num ?? 24), ...(o.sort ? { sortField: o.sort, sortOrder: 'desc' } : {}) }, o); return { items: data.results ?? [], total: data.total ?? 0, next: data.nextStart ?? -1 };
}
export async function item(id: string, portal = portalUrl(), signal?: AbortSignal): Promise<Item & { secured: boolean }> { const { data, secured } = await getJson(`${rest(portal)}/content/items/${id}`, {}, { signal }); return { ...data, secured }; }
export const itemData = async (id: string, portal = portalUrl(), signal?: AbortSignal) => (await getJson(`${rest(portal)}/content/items/${id}/data`, {}, { signal })).data;
export const itemPage = (id: string, portal = ONLINE) => `${portal}/home/item.html?id=${id}`;
export const itemThumb = (i: Pick<Item, 'id' | 'thumbnail' | 'access'>, portal = portalUrl()) => (i.thumbnail && i.access === 'public' ? `${rest(portal)}/content/items/${i.id}/info/${encodeURI(i.thumbnail)}?w=200` : null);

/** Downloads a public item's file, reporting progress. */
export async function itemFile(id: string, onProgress?: (part: number) => void, signal?: AbortSignal, size = 0): Promise<Uint8Array> {
  let r: Response; try { r = await fetch(`${rest(ONLINE)}/content/items/${id}/data`, { signal }); } catch (e) { if (signal?.aborted) throw e; throw new PortalError('ArcGIS could not be reached. Check your internet connection and try again.'); }
  if (!r.ok || !r.body) throw new PortalError(`The server answered ${r.status}.`, r.status); if (/json/.test(r.headers.get('content-type') ?? '')) { const j = await r.json(); throw new PortalError(j?.error?.message ?? 'This item has no file.', j?.error?.code); }
  const total = Number(r.headers.get('content-length')) || size; const parts: Uint8Array[] = []; let got = 0; const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (total) onProgress?.(Math.min(1, got / total)); }
  const out = new Uint8Array(got); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
}

const ID = /^[0-9a-f]{32}$/i;
/** Understands item pages, Map Viewer links and bare item ids. */
export function parseItemLink(text: string): { id: string; portal: string } | null {
  const t = text.trim(); if (ID.test(t)) return { id: t.toLowerCase(), portal: portalUrl() }; let u: URL; try { u = new URL(t); } catch { return null; } if (!/^https?:$/.test(u.protocol)) return null;
  const id = [u.searchParams.get('id'), u.searchParams.get('webmap'), /\/items\/([0-9a-f]{32})/i.exec(u.pathname)?.[1]].find(x => x && ID.test(x)); if (!id) return null;
  return { id: id.toLowerCase(), portal: /(^|\.)arcgis\.com$/i.test(u.hostname) ? (access.session && /(^|\.)arcgis\.com$/i.test(new URL(access.session.portal).hostname) ? access.session.portal : ONLINE) : u.origin + (/^(.*?)\/(home|apps|sharing)\//.exec(u.pathname)?.[1] ?? '') };
}
/** Style resources may point at Esri's content network, which answers the same requests from the main address. */
export function esriResource(ref: string, id: string): string | null { try { const u = new URL(ref.replace(/%(?![0-9a-f]{2})/gi, '%25'), `${rest(ONLINE)}/content/items/${id}/`); if (u.hostname === 'cdn.arcgis.com') u.hostname = 'www.arcgis.com'; return u.protocol === 'https:' && /(^|\.)arcgis\.com$/.test(u.hostname) ? u.href : null; } catch { return null; } }
