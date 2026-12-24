/** Looks contributed by people through the `community` folder. Each is a saved look with an author, a licence and a sentence about it. */
import { fitLook, openStudioFile } from '../export/export';
import type { Backdrop, Geom, LayerStyle, MapLayer } from '../model/project';

export interface CommunityLook { id: string; name: string; geom: Geom; author: string; licence: string; description: string; style: LayerStyle; backdrop?: Backdrop }
/** Licences that let everyone reuse a look, also commercially. */
export const LICENCES = ['CC0-1.0', 'CC-BY-4.0', 'Apache-2.0', 'MIT'];

export function readCommunity(id: string, text: string): CommunityLook {
  const f = openStudioFile(text); if (f?.type !== 'look') throw new Error(`${id} is not a look file.`); const j = JSON.parse(text);
  for (const k of ['name', 'author', 'licence', 'description']) if (typeof j[k] !== 'string' || !j[k].trim()) throw new Error(`${id} has no ${k}.`);
  if (!LICENCES.includes(j.licence)) throw new Error(`${id} needs one of these licences: ${LICENCES.join(', ')}.`); if (/https?:\/\//.test(JSON.stringify(j.style))) throw new Error(`${id} links to another website.`);
  return { id, name: j.name, geom: f.look.geom, author: j.author, licence: j.licence, description: j.description, style: fitLook(f.look.style, { fields: [] } as unknown as MapLayer), backdrop: f.look.backdrop };
}
const files = import.meta.glob('../../community/*.json', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
export const COMMUNITY: CommunityLook[] = Object.entries(files).flatMap(([p, t]) => { try { return [readCommunity(p.split('/').pop()!.replace('.json', ''), t)]; } catch (e) { console.warn(e); return []; } }).sort((a, b) => a.name.localeCompare(b.name));
