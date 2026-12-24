/** Everything the studio knows about a map lives in one serialisable Project. */
export type Geom = 'point' | 'line' | 'polygon';

/** `c` is 'main', 'accent' or a hex colour. `mix` lightens (>0) or darkens (<0), -1..1. `a` is opacity 0..1. */
export interface Paint { c: string; mix?: number; a?: number }

export interface Fx {
  donut?: number;
  offset?: number;
  buffer?: number;
  move?: [number, number];
  wave?: { amp: number; period: number; form: 'Sinus' | 'Random' | 'Square' | 'Triangle' };
  dash?: number[];
  taper?: [number, number];
}

export type LayerKind = 'fill' | 'stroke' | 'hatch' | 'gradfill' | 'gradstroke' | 'texture' | 'texstroke' | 'marker' | 'cim';
export type Shape = 'circle' | 'square' | 'diamond' | 'triangle' | 'cross' | 'star' | 'hexagon' | 'bar' | 'pin';
export type Place = 'fixed' | 'random' | 'along' | 'ends' | 'vertices' | 'center';

export interface SymLayer {
  id: string;
  name: string;
  kind: LayerKind;
  on: boolean;
  /** Drawn in a separate pass beneath every feature, so rings and casings never cover neighbours. */
  under?: boolean;
  paint: Paint;
  paint2?: Paint;
  width?: number;
  size?: number;
  angle?: number;
  sep?: number;
  tex?: string;
  shape?: Shape;
  method?: 'Linear' | 'Circular' | 'AcrossLine' | 'AlongLine';
  cap?: 'Round' | 'Butt' | 'Square';
  join?: 'Round' | 'Miter' | 'Bevel';
  /** An original ArcGIS symbol layer, kept as it was published. */
  cim?: any;
  /** The leading colour of the whole symbol, and of this layer. Recolouring starts from these. */
  base?: string;
  own?: string;
  /** Size multiplier for original layers. */
  mul?: number;
  outline?: { paint: Paint; width: number };
  place?: Place;
  step?: number;
  jitter?: number;
  dx?: number;
  dy?: number;
  fx?: Fx;
}

export interface EffectSettings {
  bloom?: number;
  blur?: number;
  shadow?: { x: number; y: number; blur: number; color: string };
  brightness?: number;
  contrast?: number;
  saturate?: number;
  hue?: number;
  grayscale?: number;
  sepia?: number;
  invert?: number;
}

export type Method =
  | 'single' | 'category' | 'color' | 'size' | 'colorsize' | 'bivariate'
  | 'opacity' | 'predominant' | 'dot' | 'heat' | 'cluster' | 'hex' | 'source';
export type Classification = 'quantile' | 'equal' | 'natural' | 'stddev' | 'manual';

/** Classes that arrived with a layer file, a service or a web map, each with its own symbol. */
export interface SourceClass { label: string; values?: (string | number | null)[]; min?: number; max?: number; stack: SymLayer[]; main: string; accent: string }
export interface SourceClasses { kind: 'unique' | 'breaks'; field: string; items: SourceClass[]; other?: SourceClass }

export interface DataSettings {
  method: Method;
  field?: string;
  field2?: string;
  norm?: string;
  fields?: string[];
  classes: number;
  classification: Classification;
  breaks?: number[];
  ramp: string;
  reverse?: boolean;
  /** User overrides for class colours, keyed by class index or category value. */
  overrides?: Record<string, string>;
  dotValue?: number;
  radius?: number;
}

export interface LabelSettings {
  on: boolean;
  field?: string;
  font: string;
  size: number;
  color: string;
  halo: string;
  haloSize: number;
  bold?: boolean;
  italic?: boolean;
  placement: string;
  minScale?: number;
}

/** Where an applied style came from, shown as a credit. */
export interface Origin { id?: string; name: string; set?: string; author?: string; licence?: string; url?: string }

export interface LayerStyle {
  template?: string;
  origin?: Origin;
  classes?: SourceClasses;
  main: string;
  accent: string;
  scale: number;
  opacity: number;
  blend: string;
  stack: SymLayer[];
  effects: EffectSettings;
  /** Inner-glow mask: keep only a soft band inside each polygon edge. */
  mask?: { width: number; blur: number };
  data: DataSettings;
  labels: LabelSettings;
  minScale?: number;
  maxScale?: number;
}

export interface FieldInfo { name: string; alias: string; type: 'number' | 'string' | 'date' }

export interface MapLayer {
  id: string;
  name: string;
  geom: Geom;
  fields: FieldInfo[];
  count: number;
  visible: boolean;
  /** Key into the dataset store. Data itself is kept out of undo snapshots. */
  dataId: string;
  source?: string;
  attribution?: string;
  /** Loaded with a sign-in, so the data may not be public. */
  secured?: boolean;
  where?: string;
  style: LayerStyle;
}

export interface Backdrop {
  id: string;
  color: string;
  texture: string;
  textureStrength: number;
  vignette: number;
}

export interface Project {
  version: 1;
  title: string;
  subtitle: string;
  layers: MapLayer[]; // index 0 draws on top
  backdrop: Backdrop;
  extent?: { xmin: number; ymin: number; xmax: number; ymax: number };
}

export type Feature = { type: 'Feature'; id: number; properties: Record<string, any>; geometry: { type: string; coordinates: any } };
export type Dataset = { type: 'FeatureCollection'; features: Feature[] };

let seq = 0;
export const uid = (p = 'x') => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

export const defaultData = (): DataSettings => ({ method: 'single', classes: 5, classification: 'quantile', ramp: 'lagoon' });
export const defaultLabels = (): LabelSettings => ({
  on: false, font: 'Avenir Next LT Pro', size: 10, color: '#2b2622', halo: '#fffdf6', haloSize: 1.5, placement: 'auto',
});
export const emptyProject = (): Project => ({
  version: 1, title: 'Untitled map', subtitle: '', layers: [],
  backdrop: { id: 'paper', color: '#f1e8d6', texture: 'paper', textureStrength: 0.5, vignette: 0.15 },
});

/** Undo/redo over immutable project snapshots. Rapid edits with the same tag collapse into one step. */
export class History {
  past: Project[] = [];
  future: Project[] = [];
  private tag = '';
  private at = 0;
  constructor(public now: Project, private limit = 80) {}
  push(next: Project, tag = '', time = Date.now()) {
    if (next === this.now) return;
    const merge = tag !== '' && tag === this.tag && time - this.at < 900 && this.past.length > 0;
    if (!merge) { this.past.push(this.now); if (this.past.length > this.limit) this.past.shift(); }
    this.tag = tag; this.at = time; this.now = next; this.future = [];
  }
  undo() { const p = this.past.pop(); if (p) { this.future.push(this.now); this.now = p; this.tag = ''; } return this.now; }
  redo() { const n = this.future.pop(); if (n) { this.past.push(this.now); this.now = n; this.tag = ''; } return this.now; }
}
