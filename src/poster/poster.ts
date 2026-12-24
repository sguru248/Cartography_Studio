/** City posters: colours, page sizes, the street style and the coordinates line. Nothing here touches the screen. */
import type { Fx, LayerStyle, MapLayer, SymLayer } from '../model/project';

/** `roads` runs from motorways down to side streets. */
export interface Theme { id: string; name: string; bg: string; water: string; park: string; building: string; roads: [string, string, string, string]; text: string }
export const THEMES: Theme[] = [
  { id: 'gulf-night', name: 'Gulf night', bg: '#0b1a2e', water: '#050d1a', park: '#10283b', building: '#13263c', roads: ['#f2b84b', '#cf9a48', '#8d7143', '#50493c'], text: '#f8d88f' },
  { id: 'harbour-chart', name: 'Harbour chart', bg: '#f3e9cf', water: '#bfd9da', park: '#e1deb0', building: '#e7dabb', roads: ['#16262e', '#30474f', '#6d7f80', '#aaac98'], text: '#16262e' },
  { id: 'desert-rose', name: 'Desert rose', bg: '#f6e3d6', water: '#b3cccd', park: '#e8d2b2', building: '#efd5c5', roads: ['#8e2f3c', '#b25a56', '#cf8f80', '#e0b6a2'], text: '#7a2531' },
  { id: 'press-red', name: 'Press red', bg: '#f8f4eb', water: '#e6dccd', park: '#eee8d9', building: '#f1e6dc', roads: ['#c01d27', '#d04546', '#e0908a', '#ecc1b8'], text: '#b81a24' },
  { id: 'cyanotype', name: 'Cyanotype', bg: '#123f6d', water: '#0b2d50', park: '#184c7e', building: '#1b4a79', roads: ['#ffffff', '#cfe2f1', '#8fb4d3', '#4f83ad'], text: '#ffffff' },
  { id: 'slate', name: 'Slate', bg: '#1b1d1f', water: '#0f1011', park: '#25292a', building: '#282b2e', roads: ['#fafafa', '#cfcfcf', '#8b8d8f', '#505355'], text: '#fafafa' },
  { id: 'newsprint', name: 'Newsprint', bg: '#f4f4f0', water: '#d5d9d9', park: '#e6e9df', building: '#e6e6e0', roads: ['#111111', '#333333', '#777775', '#b8b8b3'], text: '#111111' },
  { id: 'mangrove', name: 'Mangrove', bg: '#0f2a24', water: '#071815', park: '#1a4135', building: '#183a31', roads: ['#e9dfb8', '#b9c08f', '#6f9377', '#38604f'], text: '#efe6c3' },
  { id: 'lagoon', name: 'Lagoon', bg: '#eaf3ee', water: '#4497a3', park: '#cbe1c9', building: '#d9e8e1', roads: ['#123f4b', '#2c6470', '#6fa0a3', '#a8c8c4'], text: '#123f4b' },
  { id: 'magenta-hour', name: 'Magenta hour', bg: '#1d1030', water: '#110720', park: '#2b1944', building: '#2c1a45', roads: ['#ff5fa2', '#ff9a76', '#a9508f', '#583569'], text: '#ffd0c2' },
  { id: 'saffron', name: 'Saffron', bg: '#f3b435', water: '#de951b', park: '#eba626', building: '#e9a62a', roads: ['#3a1d10', '#5b3218', '#94601f', '#c48424'], text: '#3a1d10' },
  { id: 'blossom', name: 'Blossom', bg: '#fbeff0', water: '#cfdced', park: '#e6edd6', building: '#f3e1e5', roads: ['#5b4a78', '#8573a3', '#b9a5c6', '#dac8d9'], text: '#5b4a78' },
];
export const themeById = (id: string) => THEMES.find(t => t.id === id) ?? THEMES[0];

/** `dpi` is written into the file so the printed page comes out at its real size. */
export interface Page { id: string; name: string; w: number; h: number; dpi?: number }
export const PAGES: Page[] = [
  { id: 'a4', name: 'A4 print', w: 2480, h: 3508, dpi: 300 }, { id: 'a3', name: 'A3 print', w: 3508, h: 4961, dpi: 300 }, { id: 'a4-wide', name: 'A4 print, landscape', w: 3508, h: 2480, dpi: 300 },
  { id: 'post', name: 'Instagram portrait', w: 1080, h: 1350 }, { id: 'square', name: 'Square', w: 2000, h: 2000 }, { id: 'phone', name: 'Phone wallpaper', w: 1440, h: 2960 }, { id: 'desktop', name: 'Desktop wallpaper', w: 2560, h: 1440 },
];
export const pageById = (id: string) => PAGES.find(p => p.id === id) ?? PAGES[0];

/** The map is drawn on a large hidden page and shown smaller. Side streets only arrive at that size, and the file then matches the screen. */
export function sheetSize(p: Page, dense = 1) {
  const long = p.w > p.h ? 1980 : 1400; const w = Math.round(long * dense); return { w, h: Math.round((w * p.h) / p.w) };
}
export const MIN_KM = 1.5, MAX_KM = 80;
/** Beyond this width the street tiles no longer hold side streets. `sheet` is the hidden page's width in pixels. */
export const detailKm = (sheet: number, lat: number) => (sheet * 72224 * 0.0254 / 96) * Math.cos((lat * Math.PI) / 180) / 1000;
export const scaleFor = (km: number, sheet: number, lat: number) => (km * 1000) / Math.cos((lat * Math.PI) / 180) / sheet * 96 / 0.0254;

export const clampKm = (v: number) => Math.max(MIN_KM, Math.min(MAX_KM, v));
export interface Spot { x: number; y: number }
/** Moves the map so that the ground at `from` lands on `to` (both in sheet pixels), zoomed by `zoom`. */
export function shift(v: { lat: number; lon: number; km: number }, size: { w: number; h: number }, from: Spot, to: Spot, zoom = 1) {
  const rad = Math.PI / 180, km = clampKm(v.km / zoom); const a = (v.km * 1000) / Math.cos(v.lat * rad) / size.w / 6378137, b = (a * km) / v.km; // radians per pixel, before and after
  const x = v.lon * rad + (from.x - size.w / 2) * a - (to.x - size.w / 2) * b, y = Math.log(Math.tan(Math.PI / 4 + (v.lat * rad) / 2)) - (from.y - size.h / 2) * a + (to.y - size.h / 2) * b;
  const lat = Math.max(-84, Math.min(84, (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / rad)); return { lat, lon: ((((x / rad + 180) % 360) + 360) % 360) - 180, km };
}

export interface Show { parks: boolean; buildings: boolean; rail: boolean; paths: boolean }
export const TILES = 'https://tiles.openfreemap.org/planet';
export const CREDIT = '© OpenStreetMap contributors  © OpenMapTiles';

/** Street tiles in the OpenMapTiles layout, drawn in the theme's colours. `sheet` keeps strokes in proportion to the page. */
export function streetStyle(t: Theme, tiles: string[], sheet: number, show: Show) {
  const k = sheet / 1400; const w = (n: number) => ({ base: 1, stops: [[9, n * k * 0.55], [12, n * k], [15, n * k * 3]] });
  const line = (id: string, layer: string, cls: string[], color: string, width: number, extra = {}) => ({ id, type: 'line', source: 'streets', 'source-layer': layer, filter: ['in', 'class', ...cls], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': w(width), ...extra } });
  const fill = (id: string, layer: string, color: string, filter?: any[]) => ({ id, type: 'fill', source: 'streets', 'source-layer': layer, ...(filter ? { filter } : {}), paint: { 'fill-color': color } });
  return { version: 8, sources: { streets: { type: 'vector', tiles, minzoom: 0, maxzoom: 14, scheme: 'xyz' } }, layers: [
    { id: 'land', type: 'background', paint: { 'background-color': t.bg } },
    ...(show.parks ? [fill('green', 'landcover', t.park, ['in', 'class', 'grass', 'wood']), fill('park', 'park', t.park)] : []),
    fill('water', 'water', t.water), line('river', 'waterway', ['river', 'canal'], t.water, 2.2),
    ...(show.buildings ? [fill('building', 'building', t.building)] : []),
    line('runway', 'aeroway', ['runway', 'taxiway'], t.roads[2], 2.4),
    ...(show.rail ? [line('rail', 'transportation', ['rail', 'transit'], t.roads[2], 1.3, { 'line-dasharray': [4, 2.5] })] : []),
    ...(show.paths ? [line('path', 'transportation', ['path', 'track'], t.roads[3], 0.55)] : []),
    line('side', 'transportation', ['minor', 'service'], t.roads[3], 1.2), line('local', 'transportation', ['tertiary'], t.roads[2], 2),
    line('main', 'transportation', ['primary', 'secondary'], t.roads[1], 3), line('motorway', 'transportation', ['motorway', 'trunk'], t.roads[0], 4.8),
  ] };
}

const times = <T extends object>(o: T, k: number, keys: (keyof T)[]) => { const c: any = { ...o }; for (const q of keys) { const v: any = o[q]; if (typeof v === 'number') c[q] = v * k; else if (Array.isArray(v)) c[q] = v.map(n => n * k); } return c as T; };
const bigFx = (f: Fx, k: number): Fx => ({ ...times(f, k, ['donut', 'offset', 'buffer', 'move', 'dash', 'taper']), ...(f.wave ? { wave: times(f.wave, k, ['amp', 'period']) } : {}) });
const bigStack = (stack: SymLayer[], k: number) => stack.map(l => ({ ...times(l, k, ['width', 'size', 'sep', 'step', 'dx', 'dy']), ...(l.kind === 'cim' ? { mul: (l.mul ?? 1) * k } : {}), ...(l.outline ? { outline: { ...l.outline, width: l.outline.width * k } } : {}), ...(l.fx ? { fx: bigFx(l.fx, k) } : {}) }));
/** Enlarges a layer's style for the big hidden page, so it looks as it does in the studio once the page is shown small. */
export function posterLayer(l: MapLayer, k: number): MapLayer {
  const s = l.style; const e = s.effects;
  const style: LayerStyle = { ...s, stack: bigStack(s.stack, k), minScale: undefined, maxScale: undefined,
    effects: { ...e, ...(e.blur ? { blur: e.blur * k } : {}), ...(e.shadow ? { shadow: times(e.shadow, k, ['x', 'y', 'blur']) } : {}) },
    ...(s.mask ? { mask: times(s.mask, k, ['width', 'blur']) } : {}), ...(s.classes ? { classes: { ...s.classes, items: s.classes.items.map(c => ({ ...c, stack: bigStack(c.stack, k) })), other: s.classes.other && { ...s.classes.other, stack: bigStack(s.classes.other.stack, k) } } } : {}),
    data: { ...s.data, ...(s.data.radius ? { radius: s.data.radius * k } : {}) }, labels: { ...times(s.labels, k, ['size', 'haloSize']), minScale: undefined } };
  return { ...l, style };
}

export const coordText = (lat: number, lon: number) => `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? 'S' : 'N'}   ${Math.abs(lon).toFixed(4)}° ${lon < 0 ? 'W' : 'E'}`;
/** Wide spacing and capitals suit Latin letters only. They would break Arabic apart. */
export const isLatin = (s: string) => !/[^\p{Script=Latin}\P{L}]/u.test(s);
