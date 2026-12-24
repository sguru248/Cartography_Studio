/**
 * The style gallery. Each template is plain data, written from scratch for the web SDK
 * and credited to the John Nelson post whose technique inspired it.
 */
import type { EffectSettings, Geom, LayerStyle, Paint, SymLayer } from '../model/project';
import { defaultData, defaultLabels, uid } from '../model/project';

export type Mood = 'glow' | 'handmade' | 'classic' | 'bold' | 'soft';
export const MOODS: { id: Mood; name: string }[] = [
  { id: 'glow', name: 'Glowing' }, { id: 'handmade', name: 'Handmade' }, { id: 'classic', name: 'Classic atlas' }, { id: 'bold', name: 'Bold' }, { id: 'soft', name: 'Soft' },
];
type L = Omit<SymLayer, 'id' | 'on'> & { on?: boolean };
export interface Template {
  id: string; name: string; geom: Geom; mood: Mood; blurb: string;
  source: { title: string; path: string };
  backdrop: string; main: string; accent: string; ramp: string; catRamp: string;
  stack: L[]; effects?: EffectSettings; blend?: string; mask?: LayerStyle['mask'];
}
export const sourceUrl = (t: Template) => `https://www.esri.com/arcgis-blog/products/${t.source.path}`;

const M: Paint = { c: 'main' };
const m = (a = 1, mix = 0): Paint => ({ c: 'main', a, mix });
const x = (c: string, a = 1): Paint => ({ c, a });
const W = '#ffffff', K = '#1b1714';
const wob = (amp: number, period: number) => ({ amp, period, form: 'Random' as const });
const src = {
  firefly: { title: 'Steal This Firefly Style, Please', path: 'mapping/mapping/steal-this-firefly-style-please' },
  orb: { title: 'Steal These Glassy Orb Point Symbols, Please', path: 'arcgis-pro/mapping/steal-these-glassy-orb-point-symbols-please' },
  water: { title: 'Steal This Watercolor Style', path: 'arcgis-pro/mapping/steal-this-watercolor-style-for-pro-please' },
  sketch: { title: 'How to Make a Super Sketchy Looking Map', path: 'arcgis-pro/mapping/how-to-make-a-super-sketchy-looking-map' },
  ink: { title: 'Please Steal This Pen and Ink Style', path: 'arcgis-pro/mapping/please-steal-this-pen-and-ink-style' },
  felt: { title: 'Felt Style', path: 'arcgis-pro/mapping/felt-style' },
  light: { title: 'Points of Light', path: 'arcgis-online/mapping/points-of-light-illuminating-a-map-with-data' },
  dimension: { title: 'Give Point Symbols a Delicious Dimension', path: 'arcgis-pro/mapping/give-point-symbols-a-delicious-dimension' },
  saber: { title: 'Lightsaber Lines', path: 'data-management/data-management/lightsaber-lines-i-mean-firefly-lines' },
  casing: { title: 'Make Lines Legible, and Pop, with Casing', path: 'arcgis-pro/mapping/make-lines-legible-and-pop-with-casing' },
  osm: { title: 'Styling OpenStreetMap Data with Arcade', path: 'arcgis-pro/mapping/styling-openstreetmap-data-with-arcade-in-arcgis-pro' },
  taper: { title: 'How to Make Tapered Rivers', path: 'arcgis-pro/mapping/how-to-make-tapered-rivers-in-arcgis-pro' },
  chalk: { title: 'United States of Craigslist, Chalkboard Style', path: 'analytics/analytics/how-to-united-states-of-craigslist-chalkboard-style' },
  yarn: { title: 'How to Make a Yarn Map', path: 'arcgis-pro/mapping/how-to-make-a-yarn-map-in-arcgis-pro' },
  shadow: { title: 'Boundary Dropshadow Mega Hack', path: 'mapping/mapping/boundary-dropshadow-mega-hack' },
  eighties: { title: 'How to Make an 80s Movie Map', path: 'arcgis-pro/mapping/how-to-make-an-80s-movie-map' },
  political: { title: 'How to Make a Political Map', path: 'arcgis-pro/mapping/how-to-make-a-political-map-in-arcgis-pro' },
  inner: { title: 'Inner Glow Patterns for Polygons', path: 'arcgis-online/mapping/inner-glow-patterns-for-polygons-in-arcgis-online' },
  lines: { title: 'Water Lines: They Need Some Space', path: 'analytics/analytics/water-lines-they-need-some-space' },
  coast: { title: 'Coastal Edge Hack', path: 'arcgis-pro/mapping/coastal-edge-hack' },
  stipple: { title: 'Mega Easy Coastal Stipple Effect', path: 'mapping/mapping/mega-easy-coastal-stipple-effect' },
  hatch: { title: 'Hatched Fills', path: 'arcgis-pro/mapping/hatched-fills-and-how-to-sneak-them-into-arcgis-online' },
  paper: { title: 'Paper Cut Map Style', path: 'arcgis-pro/mapping/paper-cut-map-style' },
  stitch: { title: 'Make a Cross Stitch Style Map', path: 'arcgis-pro/mapping/make-a-cross-stitch-style-map-in-arcgis-pro' },
  brick: { title: 'Plastic brick map style', path: 'arcgis-pro/mapping/steal-this-lego-map-style-for-arcgis-pro-please' },
  waves: { title: 'Make Waves', path: 'arcgis-pro/mapping/make-waves' },
  smoke: { title: 'Smokey Data Visualization', path: 'arcgis-living-atlas/mapping/smokey-data-visualization' },
  lifted: { title: 'Depressed Area of Interest Effect', path: 'arcgis-pro/mapping/how-to-make-a-depressed-area-of-interest-effect-in-arcgis-pro' },
  along: { title: 'Gradients Along Lines', path: 'arcgis-pro/mapping/gradients-along-lines-rather-than-across' },
  dash: { title: 'Dashing Maps', path: 'arcgis-pro/mapping/dashing-maps' },
};

const points: Template[] = [
  { id: 'firefly', name: 'Firefly', geom: 'point', mood: 'glow', blurb: 'A white-hot core inside a coloured glow.', source: src.firefly, backdrop: 'night', main: '#19c8ff', accent: '#ff5db1', ramp: 'firefly', catRamp: 'neon', stack: [
    { name: 'Core', kind: 'marker', shape: 'circle', size: 2.4, paint: x(W, 0.95) }, { name: 'Glow', kind: 'marker', tex: 'glow', size: 15, paint: M }, { name: 'Haze', kind: 'marker', tex: 'glow', size: 34, paint: m(0.45) }] },
  { id: 'firefly-flare', name: 'Firefly Flare', geom: 'point', mood: 'glow', blurb: 'Firefly with a twinkling lens flare.', source: src.firefly, backdrop: 'night', main: '#ffb03d', accent: '#ff5d3d', ramp: 'lava', catRamp: 'neon', stack: [
    { name: 'Flare', kind: 'marker', tex: 'flare', size: 26, paint: x('#fff8e6', 0.95) }, { name: 'Glow', kind: 'marker', tex: 'glow', size: 24, paint: M }, { name: 'Haze', kind: 'marker', tex: 'glow', size: 52, paint: m(0.4) }] },
  { id: 'glassy-orb', name: 'Glassy Orb', geom: 'point', mood: 'bold', blurb: 'Translucent spheres with a window reflection.', source: src.orb, backdrop: 'pale', main: '#1f8a9e', accent: '#e07a3f', ramp: 'lagoon', catRamp: 'poster', stack: [
    { name: 'Shine', kind: 'marker', tex: 'orb', size: 17, paint: x(W) }, { name: 'Glass', kind: 'marker', shape: 'circle', size: 16, paint: m(0.88) }, { name: 'Shadow', kind: 'marker', tex: 'soft', size: 20, dy: -4, paint: x(K, 0.35) }] },
  { id: 'watercolor-drip', name: 'Watercolour Drip', geom: 'point', mood: 'handmade', blurb: 'A drop of paint that pooled at its edge.', source: src.water, backdrop: 'paper', main: '#c0453f', accent: '#2a7f8e', ramp: 'ember', catRamp: 'poster', stack: [
    { name: 'Paint', kind: 'marker', tex: 'drip', size: 18, paint: M }], blend: 'multiply' },
  { id: 'pencil-dot', name: 'Pencil Dot', geom: 'point', mood: 'handmade', blurb: 'A quick graphite scribble.', source: src.sketch, backdrop: 'paper', main: '#3a3735', accent: '#a63d40', ramp: 'ink', catRamp: 'poster', stack: [
    { name: 'Scribble', kind: 'marker', tex: 'scribble', size: 11, paint: M }] },
  { id: 'ink-ring', name: 'Ink Ring', geom: 'point', mood: 'classic', blurb: 'The town symbol from an engraved atlas.', source: src.ink, backdrop: 'paper', main: '#231f1c', accent: '#f6efdf', ramp: 'ink', catRamp: 'poster', stack: [
    { name: 'Dot', kind: 'marker', shape: 'circle', size: 2.6, paint: M }, { name: 'Ring', kind: 'marker', shape: 'circle', size: 8, paint: x('accent'), outline: { paint: M, width: 1.2 } }] },
  { id: 'felt-dot', name: 'Felt Dot', geom: 'point', mood: 'handmade', blurb: 'A snipped felt disc with a soft shadow.', source: src.felt, backdrop: 'linen', main: '#c8443c', accent: '#e9a23b', ramp: 'ember', catRamp: 'felt', stack: [
    { name: 'Felt', kind: 'marker', tex: 'feltdot', size: 16, paint: m(1, 0.12) }, { name: 'Shadow', kind: 'marker', tex: 'soft', size: 20, dx: 1, dy: -1.6, paint: x(K, 0.5) }] },
  { id: 'points-of-light', name: 'Points of Light', geom: 'point', mood: 'glow', blurb: 'Features light up the imagery beneath them.', source: src.light, backdrop: 'dim-imagery', main: '#ffe3a1', accent: '#ffffff', ramp: 'lava', catRamp: 'neon', blend: 'color-dodge', stack: [
    { name: 'Lamp', kind: 'marker', tex: 'glow', size: 20, paint: m(1, 0) }, { name: 'Light pool', kind: 'marker', tex: 'soft', size: 50, paint: m(0.9, -0.42) }] },
  { id: 'chunky-shadow', name: 'Chunky Shadow', geom: 'point', mood: 'bold', blurb: 'Solid discs that sit proud of the page.', source: src.dimension, backdrop: 'pale', main: '#e07a3f', accent: '#30506e', ramp: 'ember', catRamp: 'clear', effects: { shadow: { x: 2, y: 3, blur: 3, color: '#00000066' } }, stack: [
    { name: 'Sheen', kind: 'marker', shape: 'circle', size: 13, paint: x(W, 0.45), paint2: x(W, 0) }, { name: 'Disc', kind: 'marker', shape: 'circle', size: 13, paint: M, outline: { paint: x(W), width: 1.4 } }] },
];

const lines: Template[] = [
  { id: 'lightsaber', name: 'Lightsaber', geom: 'line', mood: 'glow', blurb: 'Stacked translucent strokes make a neon tube.', source: src.saber, backdrop: 'night', main: '#00d5ff', accent: '#ff3d9a', ramp: 'firefly', catRamp: 'neon', stack: [
    { name: 'Core', kind: 'stroke', width: 1, paint: x(W, 0.9) }, { name: 'Glow 1', kind: 'stroke', width: 2.6, paint: m(0.55) }, { name: 'Glow 2', kind: 'stroke', width: 5, paint: m(0.24) }, { name: 'Glow 3', kind: 'stroke', width: 8.5, paint: m(0.13) }, { name: 'Glow 4', kind: 'stroke', width: 14, paint: m(0.08) }] },
  { id: 'firefly-dashed', name: 'Firefly Dashed', geom: 'line', mood: 'glow', blurb: 'Glowing dashes for routes and contours.', source: src.firefly, backdrop: 'night', main: '#ff9d3d', accent: '#ff3d9a', ramp: 'lava', catRamp: 'neon', effects: { bloom: 1.1 }, stack: [
    { name: 'Core', kind: 'stroke', width: 1.1, paint: m(1, 0.65), fx: { dash: [5, 5] } }, { name: 'Glow', kind: 'stroke', width: 4, paint: m(0.35), fx: { dash: [5, 5] } }] },
  { id: 'cased-trail', name: 'Cased Trail', geom: 'line', mood: 'bold', blurb: 'A pale jacket keeps lines legible on imagery.', source: src.casing, backdrop: 'imagery', main: '#e8452c', accent: '#fffaf0', ramp: 'ember', catRamp: 'clear', stack: [
    { name: 'Trail', kind: 'stroke', width: 2.2, paint: M }, { name: 'Casing', kind: 'stroke', width: 5.2, paint: x('accent'), under: true }, { name: 'Edge', kind: 'stroke', width: 7, paint: x(K, 0.35), under: true }] },
  { id: 'atlas-road', name: 'Atlas Road', geom: 'line', mood: 'classic', blurb: 'Road-atlas casing that merges at junctions.', source: src.osm, backdrop: 'pale', main: '#f2c14e', accent: '#8a4b1f', ramp: 'ember', catRamp: 'atlas', stack: [
    { name: 'Surface', kind: 'stroke', width: 3, paint: M }, { name: 'Kerb', kind: 'stroke', width: 4.8, paint: x('accent'), under: true }] },
  { id: 'tapered-river', name: 'Tapered River', geom: 'line', mood: 'classic', blurb: 'Rivers that widen from source to mouth.', source: src.taper, backdrop: 'hillshade', main: '#2f7fa8', accent: '#d5e8ee', ramp: 'lagoon', catRamp: 'clear', stack: [
    { name: 'Water', kind: 'fill', paint: M, fx: { taper: [0.3, 5] } }] },
  { id: 'pen-ink-line', name: 'Pen & Ink', geom: 'line', mood: 'handmade', blurb: 'Two wobbling strokes from a dip pen.', source: src.ink, backdrop: 'paper', main: '#221e1b', accent: '#a63d40', ramp: 'ink', catRamp: 'poster', stack: [
    { name: 'Fine line', kind: 'stroke', width: 0.9, paint: M, fx: { wave: wob(0.5, 6) } }, { name: 'Ink bleed', kind: 'stroke', width: 1.7, paint: m(0.45), fx: { wave: wob(0.7, 9) } }, { name: 'Blots', kind: 'stroke', width: 2.6, paint: m(0.7), fx: { dash: [3, 24, 1.5, 41, 5, 33] } }] },
  { id: 'pencil-sketch', name: 'Pencil Sketch', geom: 'line', mood: 'handmade', blurb: 'Layered graphite with visible grain.', source: src.sketch, backdrop: 'paper', main: '#4a4644', accent: '#a63d40', ramp: 'ink', catRamp: 'poster', stack: [
    { name: 'Grain', kind: 'texstroke', tex: 'pencil', width: 2.6, paint: M, fx: { wave: wob(0.5, 9) } }, { name: 'Second pass', kind: 'texstroke', tex: 'pencil', width: 1.8, paint: m(0.6), fx: { wave: wob(1.1, 14) } }] },
  { id: 'chalk-line', name: 'Chalk', geom: 'line', mood: 'handmade', blurb: 'Dusty strokes for a blackboard.', source: src.chalk, backdrop: 'chalkboard', main: '#f7f3e6', accent: '#f0d28a', ramp: 'ink', catRamp: 'atlas', stack: [
    { name: 'Chalk', kind: 'texstroke', tex: 'chalk', width: 3.6, paint: M, fx: { wave: wob(0.5, 10) } }, { name: 'Dust', kind: 'stroke', width: 6, paint: m(0.1) }] },
  { id: 'yarn', name: 'Yarn', geom: 'line', mood: 'handmade', blurb: 'Twisted thread, best on simple lines.', source: src.yarn, backdrop: 'linen', main: '#d0433b', accent: '#3e6fa3', ramp: 'ember', catRamp: 'felt', effects: { shadow: { x: 1, y: 2, blur: 2, color: '#00000070' } }, stack: [
    { name: 'Yarn', kind: 'texstroke', tex: 'yarn', width: 5, paint: m(1, 0.1) }] },
  { id: 'shadow-border', name: 'Drop-shadow Border', geom: 'line', mood: 'soft', blurb: 'White borders readable on light and dark.', source: src.shadow, backdrop: 'imagery', main: '#ffffff', accent: '#000000', ramp: 'ember', catRamp: 'neon', stack: [
    { name: 'Border', kind: 'stroke', width: 1.3, paint: m(0.9) }, { name: 'Shadow', kind: 'stroke', width: 3, paint: x('accent', 0.3), fx: { move: [1, -1] } }, { name: 'Shadow spread', kind: 'stroke', width: 7, paint: x('accent', 0.16), fx: { move: [1, -1] } }] },
  { id: 'war-room', name: '80s War Room', geom: 'line', mood: 'glow', blurb: 'Phosphor vectors on a command-centre wall.', source: src.eighties, backdrop: 'phosphor', main: '#41ff9a', accent: '#ffcf3d', ramp: 'firefly', catRamp: 'neon', effects: { bloom: 1.4 }, stack: [
    { name: 'Vector', kind: 'stroke', width: 1.2, cap: 'Butt', paint: M }, { name: 'Phosphor', kind: 'stroke', width: 4.5, paint: m(0.18) }, { name: 'Nodes', kind: 'marker', shape: 'square', size: 3.2, place: 'ends', paint: m(1, 0.5) }] },
  { id: 'comet', name: 'Comet Trail', geom: 'line', mood: 'soft', blurb: 'Fades in along the line to show direction.', source: src.along, backdrop: 'dark', main: '#ffc857', accent: '#ff5d3d', ramp: 'lava', catRamp: 'neon', stack: [
    { name: 'Head', kind: 'marker', tex: 'glow', size: 13, place: 'ends', paint: m(1, 0.4) }, { name: 'Trail', kind: 'gradstroke', method: 'AlongLine', width: 2.8, paint: x('#14181d'), paint2: M }] },
  { id: 'dash-dot', name: 'Dash & Dot Border', geom: 'line', mood: 'classic', blurb: 'A survey boundary over a tinted band.', source: src.dash, backdrop: 'paper', main: '#7a3b52', accent: '#e3b8cc', ramp: 'plum', catRamp: 'poster', stack: [
    { name: 'Dash', kind: 'stroke', width: 1.3, cap: 'Butt', paint: M, fx: { dash: [10, 3, 2, 3, 2, 3] } }, { name: 'Band', kind: 'stroke', width: 6, paint: m(0.22) }] },
];

const waterRings = (() => { let gap = 2.2, d = 0; return Array.from({ length: 8 }, (_, i): L => { d += gap; gap *= 1.3; return { name: `Water line ${i + 1}`, kind: 'stroke', width: 0.8, paint: x('accent', 0.95 - i * 0.1), under: true, fx: { buffer: +d.toFixed(1) } }; }); })();

const polygons: Template[] = [
  { id: 'political-band', name: 'Political Tint Band', geom: 'polygon', mood: 'classic', blurb: 'Inner ribbons of colour and a dotted border.', source: src.political, backdrop: 'paper', main: '#c06a86', accent: '#4a3b3a', ramp: 'plum', catRamp: 'atlas', stack: [
    { name: 'Border', kind: 'stroke', width: 0.9, cap: 'Butt', paint: x('accent', 0.9), fx: { dash: [5, 2, 1, 2] } }, { name: 'Tint band', kind: 'fill', paint: m(0.85, -0.08), fx: { donut: 3 } }, { name: 'Wide band', kind: 'fill', paint: m(0.45), fx: { donut: 9 } }, { name: 'Land', kind: 'fill', paint: x('#fffaf0', 0.85) }] },
  { id: 'inner-glow', name: 'Inner Glow', geom: 'polygon', mood: 'soft', blurb: 'Colour hugs each edge, then melts away.', source: src.inner, backdrop: 'pale', main: '#7b3fa0', accent: '#1f8a9e', ramp: 'plum', catRamp: 'poster', mask: { width: 16, blur: 6 }, stack: [
    { name: 'Edge', kind: 'stroke', width: 1, paint: m(0.9, -0.2) }, { name: 'Colour', kind: 'fill', paint: M }] },
  { id: 'firefly-zone', name: 'Firefly Zone', geom: 'polygon', mood: 'glow', blurb: 'Luminous outlines with a faint fill.', source: src.firefly, backdrop: 'night', main: '#22d3ee', accent: '#ff5db1', ramp: 'firefly', catRamp: 'neon', stack: [
    { name: 'Core', kind: 'stroke', width: 0.8, paint: x(W, 0.85) }, { name: 'Inner glow 1', kind: 'fill', paint: m(0.5), fx: { donut: 1.8 } }, { name: 'Inner glow 2', kind: 'fill', paint: m(0.26), fx: { donut: 4.5 } }, { name: 'Inner glow 3', kind: 'fill', paint: m(0.16), fx: { donut: 9 } }, { name: 'Fill', kind: 'fill', paint: m(0.13) }] },
  { id: 'water-lines', name: 'Coastal Water Lines', geom: 'polygon', mood: 'classic', blurb: 'Engraved ripples that spread 30% each ring.', source: src.lines, backdrop: 'sea', main: '#f3ead2', accent: '#2f6d86', ramp: 'hypso', catRamp: 'atlas', stack: [
    { name: 'Coast', kind: 'stroke', width: 1.1, paint: x('accent', 1) }, { name: 'Land', kind: 'fill', paint: M }, ...waterRings] },
  { id: 'bevelled-lake', name: 'Bevelled Lake', geom: 'polygon', mood: 'soft', blurb: 'A bright shore and a dark shore carve it in.', source: src.coast, backdrop: 'paper', main: '#5b9db8', accent: '#e9d8a6', ramp: 'lagoon', catRamp: 'clear', stack: [
    { name: 'Water', kind: 'fill', paint: M, fx: { offset: -2.2 } }, { name: 'Sunlit shore', kind: 'fill', paint: x('accent'), fx: { move: [1, -1] } }, { name: 'Shaded shore', kind: 'fill', paint: m(1, -0.55), fx: { move: [-0.8, 0.8] } }] },
  { id: 'ink-stipple', name: 'Pen & Ink Stipple', geom: 'polygon', mood: 'handmade', blurb: 'Dots gather along the edges, line wobbles.', source: src.stipple, backdrop: 'paper', main: '#26211d', accent: '#fbf5e6', ramp: 'ink', catRamp: 'poster', stack: [
    { name: 'Pen line', kind: 'stroke', width: 1.1, paint: M, fx: { wave: wob(0.5, 6) } }, { name: 'Edge stipple', kind: 'texture', tex: 'stipple', size: 70, paint: M, fx: { donut: 5 } }, { name: 'Mid stipple', kind: 'texture', tex: 'stipple', size: 104, paint: m(0.85), fx: { donut: 12 } }, { name: 'Open stipple', kind: 'texture', tex: 'stipplelight', size: 92, paint: m(0.7) }, { name: 'Paper', kind: 'fill', paint: x('accent', 0.8) }] },
  { id: 'hatched', name: 'Hatched', geom: 'polygon', mood: 'classic', blurb: 'Colour-blind-safe strokes that overlay well.', source: src.hatch, backdrop: 'pale', main: '#30506e', accent: '#e07a3f', ramp: 'lagoon', catRamp: 'clear', stack: [
    { name: 'Outline', kind: 'stroke', width: 1.2, paint: M }, { name: 'Hatch', kind: 'hatch', width: 1.3, sep: 5, angle: 45, paint: M }, { name: 'Tint', kind: 'fill', paint: m(0.14) }] },
  { id: 'watercolor', name: 'Watercolour', geom: 'polygon', mood: 'handmade', blurb: 'Uneven wash, pooled edges, pencil outline.', source: src.water, backdrop: 'paper', main: '#5a9a8b', accent: '#5d5350', ramp: 'moss', catRamp: 'poster', blend: 'multiply', stack: [
    { name: 'Pencil', kind: 'texstroke', tex: 'pencil', width: 1.6, paint: x('accent', 0.8), fx: { wave: wob(0.8, 12) } }, { name: 'Pooled edge', kind: 'fill', paint: m(0.35, -0.15), fx: { donut: 1.6 } }, { name: 'Wash', kind: 'texture', tex: 'watercolor', size: 190, paint: M }] },
  { id: 'paper-cut', name: 'Paper Cut', geom: 'polygon', mood: 'bold', blurb: 'Stacked card, ideal for elevation bands.', source: src.paper, backdrop: 'pale', main: '#4d8f9b', accent: '#ffffff', ramp: 'lagoon', catRamp: 'poster', effects: { shadow: { x: 2, y: 3, blur: 5, color: '#0000008c' } }, stack: [
    { name: 'Cut edge', kind: 'stroke', width: 0.8, paint: m(0.9, 0.5) }, { name: 'Card grain', kind: 'texture', tex: 'paper', size: 150, paint: m(1, 0.06) }] },
  { id: 'cross-stitch', name: 'Cross Stitch', geom: 'polygon', mood: 'handmade', blurb: 'Threaded X stitches on linen.', source: src.stitch, backdrop: 'linen', main: '#b8383d', accent: '#ffffff', ramp: 'ember', catRamp: 'felt', effects: { shadow: { x: 0.6, y: 1, blur: 1, color: '#00000088' } }, stack: [
    { name: 'Thread shine', kind: 'marker', shape: 'bar', size: 9, angle: 45, step: 8, place: 'fixed', paint: m(1, 0.18) }, { name: 'Under thread', kind: 'marker', shape: 'bar', size: 9, angle: -45, step: 8, place: 'fixed', paint: m(1, -0.12) }] },
  { id: 'felt', name: 'Felt', geom: 'polygon', mood: 'handmade', blurb: 'Woolly shapes with a running stitch.', source: src.felt, backdrop: 'linen', main: '#4f8a5b', accent: '#fff3da', ramp: 'moss', catRamp: 'felt', effects: { shadow: { x: 1, y: 2, blur: 3, color: '#00000080' } }, stack: [
    { name: 'Stitching', kind: 'stroke', width: 1.3, paint: x('accent', 0.9), fx: { offset: -4, dash: [5, 4] } }, { name: 'Felt', kind: 'texture', tex: 'felt', size: 170, paint: m(1, 0.12) }] },
  { id: 'plastic-bricks', name: 'Plastic Bricks', geom: 'polygon', mood: 'bold', blurb: 'Studded tiles that rebuild as you zoom.', source: src.brick, backdrop: 'sea-deep', main: '#d9372a', accent: '#ffffff', ramp: 'hypso', catRamp: 'clear', stack: [
    { name: 'Stud light', kind: 'marker', shape: 'circle', size: 6.4, step: 12, place: 'fixed', dx: -0.4, dy: 0.5, paint: m(1, 0.2) }, { name: 'Stud shade', kind: 'marker', shape: 'circle', size: 7.4, step: 12, place: 'fixed', dx: 0.5, dy: -0.6, paint: m(1, -0.35) }, { name: 'Brick', kind: 'marker', shape: 'square', size: 11.6, step: 12, place: 'fixed', paint: M }, { name: 'Seams', kind: 'marker', shape: 'square', size: 12.4, step: 12, place: 'fixed', paint: m(1, -0.3) }] },
  { id: 'chalkboard', name: 'Chalkboard', geom: 'polygon', mood: 'handmade', blurb: 'Rubbed chalk fill and a dusty outline.', source: src.chalk, backdrop: 'chalkboard', main: '#f2e6b8', accent: '#ffffff', ramp: 'hypso', catRamp: 'atlas', stack: [
    { name: 'Outline', kind: 'texstroke', tex: 'chalk', width: 3, paint: x('accent'), fx: { wave: wob(0.5, 10) } }, { name: 'Rub', kind: 'texture', tex: 'chalkfill', size: 150, paint: m(0.95) }, { name: 'Dust', kind: 'fill', paint: m(0.22) }] },
  { id: 'wave-water', name: 'Wave Water', geom: 'polygon', mood: 'bold', blurb: 'Rolling bands of paper-theatre water.', source: src.waves, backdrop: 'paper', main: '#2f7f97', accent: '#0f3f57', ramp: 'lagoon', catRamp: 'poster', stack: [
    { name: 'Shore', kind: 'stroke', width: 1.2, paint: x('accent') }, { name: 'Crests', kind: 'hatch', width: 1.4, sep: 11, angle: 0, paint: m(0.95, 0.6), fx: { wave: { amp: 3.5, period: 18, form: 'Sinus' } } }, { name: 'Swell', kind: 'hatch', width: 4.5, sep: 11, angle: 0, dy: 4, paint: m(0.9, -0.22), fx: { wave: { amp: 3.5, period: 18, form: 'Sinus' } } }, { name: 'Water', kind: 'fill', paint: M }] },
  { id: 'smokey', name: 'Smokey', geom: 'polygon', mood: 'soft', blurb: 'Blur turns hard edges into honest uncertainty.', source: src.smoke, backdrop: 'dim-imagery', main: '#f3d9b8', accent: '#c96f3a', ramp: 'lava', catRamp: 'neon', effects: { blur: 9 }, stack: [
    { name: 'Smoke', kind: 'fill', paint: m(0.72) }] },
  { id: 'lifted', name: 'Lifted Area', geom: 'polygon', mood: 'soft', blurb: 'Pale paper raised off the landscape.', source: src.lifted, backdrop: 'imagery', main: '#ffffff', accent: '#000000', ramp: 'moss', catRamp: 'atlas', effects: { shadow: { x: 3, y: 4, blur: 9, color: '#000000b0' } }, stack: [
    { name: 'Crisp edge', kind: 'stroke', width: 1.6, paint: x(W, 0.95) }, { name: 'Inner light', kind: 'fill', paint: x(W, 0.35), fx: { donut: 5 } }, { name: 'Sheet', kind: 'fill', paint: m(0.42) }] },
];

export const TEMPLATES: Template[] = [...points, ...lines, ...polygons];
export const templateById = (id?: string) => TEMPLATES.find(t => t.id === id);

/** Builds a fresh style from a template. Data and label choices survive a template change. */
export function applyTemplate(t: Template, prev?: LayerStyle): LayerStyle {
  const data = prev ? { ...prev.data, overrides: undefined } : defaultData();
  if (!prev || data.method === 'single' || !data.ramp) data.ramp = t.ramp;
  if (data.method === 'category') data.ramp = t.catRamp;
  else if (data.method !== 'single') data.ramp = t.ramp;
  if (data.method === 'source') data.method = 'single';
  return {
    template: t.id, main: t.main, accent: t.accent, scale: 1, opacity: 1, blend: t.blend ?? 'normal',
    stack: t.stack.map(l => ({ ...structuredClone(l), id: uid('s'), on: l.on ?? true })),
    effects: structuredClone(t.effects ?? {}), mask: t.mask && { ...t.mask },
    classes: prev?.classes, data, labels: prev?.labels ?? defaultLabels(), minScale: prev?.minScale, maxScale: prev?.maxScale,
  };
}
export const defaultTemplate = (g: Geom) => TEMPLATES.find(t => t.id === { point: 'chunky-shadow', line: 'lightsaber', polygon: 'political-band' }[g])!;
