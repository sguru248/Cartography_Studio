/** Opens a published style set, either Esri's web styles or an ArcGIS Pro style file, one symbol at a time. */
import type { Geom, Origin } from '../model/project';
import { buildSymbol, drawable, StyleError, type Built } from '../io/cim-import';
import { readStylx } from '../io/stylx';
import { LICENCE, type StyleSet } from './catalog';
import { esriResource, item, itemData, itemFile, itemPage, ONLINE, PortalError } from './portal';

export interface Entry { id: string; name: string; geom: Geom; tags: string; category: string; thumb?: string; load: () => Promise<Built> }
export interface OpenSet { set: StyleSet; entries: Entry[]; skipped: string }
export const MAX_MB = 80;

const opened = new Map<string, OpenSet>();
const once = (f: () => Promise<Built>) => { let p: Promise<Built> | null = null; return () => (p ??= f().catch(e => { p = null; throw e; })); };
const nice = (s: string) => s.replace(/_[A-Za-z]+_\d+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim() || s;
const WEB: Record<string, Geom> = { pointSymbol: 'point', lineSymbol: 'line', polygonSymbol: 'polygon' };

export async function openSet(set: StyleSet, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<OpenSet> {
  const have = opened.get(set.id); if (have) return have; let out: OpenSet;
  if (set.proOnly) throw new StyleError(`This style holds ${set.proOnly} for ArcGIS Pro. It has no symbols for map layers. Get it from its item page.`);
  if (set.kind === 'web') {
    const d = await itemData(set.id, ONLINE, signal); if (!Array.isArray(d?.items)) throw new PortalError('This item is not a style.');
    const entries = d.items.filter((i: any) => WEB[i.itemType] && i.cimRef && i.dimensionality !== 'volumetric').map((i: any, k: number): Entry => ({ id: `${set.id}:${k}`, name: nice(i.title || i.name), geom: WEB[i.itemType], tags: (i.tags ?? []).join(' '), category: i.category ?? '', thumb: esriResource(i.thumbnail?.href ?? '', set.id) ?? undefined,
      load: once(async () => { const u = esriResource(i.cimRef, set.id); if (!u) throw new StyleError('This symbol has no readable address.'); let r: Response; try { r = await fetch(u); } catch { throw new PortalError('ArcGIS could not be reached. Check your internet connection and try again.'); } if (!r.ok) throw new PortalError(`The symbol could not be loaded (${r.status}).`); let j; try { j = await r.json(); } catch { throw new StyleError('This symbol is missing on Esri’s server.'); } return buildSymbol(j); }) }));
    if (!entries.length) throw new StyleError('This style has no symbols for flat maps.'); out = { set, entries, skipped: '' };
  } else {
    if ((set.mb ?? 0) > MAX_MB) throw new StyleError(`This style is ${Math.round(set.mb!)} MB, which is too large for a browser. Open it in ArcGIS Pro instead.`);
    const f = await readStylx(await itemFile(set.id, onProgress, signal, (set.mb ?? 0) * 1e6)); const items = f.items.filter(i => drawable(i.symbol)), lost = f.items.length - items.length; if (!items.length) throw new StyleError('Nothing in this style can be drawn on a web map. Open it in ArcGIS Pro instead.');
    out = { set, skipped: skippedText([...f.skipped, ...(lost ? [{ what: lost === 1 ? 'symbol the web map cannot draw' : 'symbols the web map cannot draw, most of them made from fonts', count: lost }] : [])]), entries: items.map((i, k) => ({ id: `${set.id}:${k}`, name: nice(i.name), geom: i.geom, tags: i.tags.replaceAll(';', ' '), category: i.category, load: once(() => buildSymbol(i.symbol)) })) };
  }
  if (opened.size > 5) opened.delete(opened.keys().next().value!); opened.set(set.id, out); return out;
}
export const skippedText = (s: { what: string; count: number }[]) => (s.length ? `Not shown: ${s.map(x => `${x.count} ${x.what}${x.count === 1 || /s$|fonts$/.test(x.what) ? '' : 's'}`).join(', ')}.` : '');
export const originOf = (set: StyleSet, name: string): Origin => ({ name, set: set.title, author: set.author, licence: LICENCE[set.licence].name, url: itemPage(set.id) });

/** Builds a set description for any public style someone finds by search or link. */
export async function setFromItem(id: string): Promise<StyleSet> {
  const i = await item(id, ONLINE); const kind = i.type === 'Desktop Style' ? 'stylx' : i.type === 'Style' ? 'web' : null; if (!kind) throw new StyleError('This item is not a style.'); const text = (i.licenseInfo ?? '').replace(/<[^>]+>/g, '').trim();
  return { id: i.id, title: i.title, kind, author: i.owner, licence: /master (license|agreement)/i.test(text) ? 'esri' : /\b(MIT|CC0|CC BY|Apache|public domain)\b/i.test(text) ? 'open' : 'none', mb: i.size && i.size > 0 ? +(i.size / 1e6).toFixed(1) : undefined, note: text.slice(0, 240) || undefined };
}
