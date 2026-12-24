export interface Tiles { url: string; effect?: string; blend?: string; opacity?: number }
export interface BackdropDef {
  id: string; name: string; group: 'Surfaces' | 'Earth' | 'Reference' | 'ArcGIS account';
  color: string; texture: string; strength: number; vignette: number; dark?: boolean; tiles?: Tiles[]; style?: string; credit?: string;
}
const S = 'https://services.arcgisonline.com/arcgis/rest/services';
const IMG = `${S}/World_Imagery/MapServer`, HILL = `${S}/Elevation/World_Hillshade/MapServer`, HILLD = `${S}/Elevation/World_Hillshade_Dark/MapServer`;

export const BACKDROPS: BackdropDef[] = [
  { id: 'paper', name: 'Old paper', group: 'Surfaces', color: '#f1e6cf', texture: 'paper', strength: 0.75, vignette: 0.18 },
  { id: 'pale', name: 'Pale card', group: 'Surfaces', color: '#eef0ec', texture: 'paper', strength: 0.3, vignette: 0 },
  { id: 'linen', name: 'Linen', group: 'Surfaces', color: '#efe4cf', texture: 'linen', strength: 0.8, vignette: 0.12 },
  { id: 'sea', name: 'Chart blue', group: 'Surfaces', color: '#d3e4e6', texture: 'paper', strength: 0.45, vignette: 0 },
  { id: 'sea-deep', name: 'Deep blue', group: 'Surfaces', color: '#2f79b5', texture: 'none', strength: 0, vignette: 0, dark: true },
  { id: 'chalkboard', name: 'Chalkboard', group: 'Surfaces', color: '#2f4a41', texture: 'chalkboard', strength: 0.9, vignette: 0.3, dark: true },
  { id: 'blueprint', name: 'Blueprint', group: 'Surfaces', color: '#2a5c96', texture: 'blueprint', strength: 1, vignette: 0.1, dark: true },
  { id: 'phosphor', name: 'Command wall', group: 'Surfaces', color: '#08231c', texture: 'blueprint', strength: 1, vignette: 0.45, dark: true },
  { id: 'dark', name: 'Ink black', group: 'Surfaces', color: '#14181d', texture: 'none', strength: 0, vignette: 0.15, dark: true },
  { id: 'white', name: 'Plain white', group: 'Surfaces', color: '#ffffff', texture: 'none', strength: 0, vignette: 0 },
  { id: 'night', name: 'Firefly night', group: 'Earth', color: '#070b16', texture: 'none', strength: 0, vignette: 0.3, dark: true, credit: 'Esri', tiles: [{ url: IMG, effect: 'grayscale(0.75) brightness(0.5) contrast(1.1)' }] },
  { id: 'imagery', name: 'Imagery', group: 'Earth', color: '#1b2a33', texture: 'none', strength: 0, vignette: 0, dark: true, tiles: [{ url: IMG }] },
  { id: 'dim-imagery', name: 'Quiet imagery', group: 'Earth', color: '#10181d', texture: 'none', strength: 0, vignette: 0.2, dark: true, tiles: [{ url: IMG, effect: 'saturate(0.45) brightness(0.55)' }] },
  { id: 'vivid', name: 'Vivid relief', group: 'Earth', color: '#d8e2dc', texture: 'none', strength: 0, vignette: 0, tiles: [{ url: IMG, effect: 'brightness(1.5) saturate(1.5) contrast(0.85)' }, { url: HILL, blend: 'multiply', opacity: 0.75 }] },
  { id: 'hillshade', name: 'Hillshade', group: 'Earth', color: '#e9e6dc', texture: 'paper', strength: 0.35, vignette: 0, tiles: [{ url: HILL, effect: 'sepia(0.25) brightness(1.06)' }] },
  { id: 'hillshade-dark', name: 'Dark relief', group: 'Earth', color: '#22272b', texture: 'none', strength: 0, vignette: 0.2, dark: true, tiles: [{ url: HILLD }] },
  { id: 'topo', name: 'Topographic', group: 'Reference', color: '#e8e8e0', texture: 'none', strength: 0, vignette: 0, tiles: [{ url: `${S}/World_Topo_Map/MapServer` }] },
  { id: 'ocean', name: 'Ocean', group: 'Reference', color: '#9fc4dc', texture: 'none', strength: 0, vignette: 0, tiles: [{ url: `${S}/Ocean/World_Ocean_Base/MapServer` }] },
  { id: 'gray', name: 'Light grey', group: 'Reference', color: '#e6e6e6', texture: 'none', strength: 0, vignette: 0, tiles: [{ url: `${S}/Canvas/World_Light_Gray_Base/MapServer` }] },
  { id: 'gray-dark', name: 'Dark grey', group: 'Reference', color: '#2f3133', texture: 'none', strength: 0, vignette: 0, dark: true, tiles: [{ url: `${S}/Canvas/World_Dark_Gray_Base/MapServer` }] },
  { id: 'k-nova', name: 'Nova', group: 'ArcGIS account', color: '#0d1a2b', texture: 'none', strength: 0, vignette: 0, dark: true, style: 'arcgis/nova' },
  { id: 'k-midcentury', name: 'Mid-century', group: 'ArcGIS account', color: '#efe7d8', texture: 'none', strength: 0, vignette: 0, style: 'arcgis/midcentury' },
  { id: 'k-newspaper', name: 'Newspaper', group: 'ArcGIS account', color: '#e9e6df', texture: 'none', strength: 0, vignette: 0, style: 'arcgis/newspaper' },
  { id: 'k-antique', name: 'Modern antique', group: 'ArcGIS account', color: '#efe6d2', texture: 'none', strength: 0, vignette: 0, style: 'arcgis/modern-antique' },
];
export const backdropById = (id: string) => BACKDROPS.find(b => b.id === id) ?? BACKDROPS[0];
export const backdropState = (id: string) => { const b = backdropById(id); return { id: b.id, color: b.color, texture: b.texture, textureStrength: b.strength, vignette: b.vignette }; };
