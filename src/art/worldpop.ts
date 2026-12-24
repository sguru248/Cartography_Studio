/** Reads WorldPop through the ArcGIS SDK, which understands the service's compressed format. */
import { loadSdk } from '../map/engine';
import { POP, type Reader } from './people';

export const YEAR = 2020;
const layers = new Map<string, Promise<{ layer: any; Extent: any }>>();
function open(service: string) {
  let r = layers.get(service); if (r) return r;
  r = (async () => {
    const { Extent } = await loadSdk(); const Layer = await window.$arcgis.import('@arcgis/core/layers/ImageryLayer.js');
    // Without a year the service answers with 2000, so it is always named.
    const layer = new Layer({ url: `${POP}/${service}/ImageServer`, format: 'lerc', compressionTolerance: 2, interpolation: 'nearest', mosaicRule: { method: 'center', ascending: true, operation: 'first', multidimensionalDefinition: [{ variableName: 'Population Density', dimensionName: 'StdTime', values: [Date.UTC(YEAR, 0, 1)], isSlice: true }] } });
    await layer.load(); return { layer, Extent };
  })();
  r.catch(() => layers.delete(service)); layers.set(service, r); return r;
}
export const readWorldPop: Reader = async (service, [xmin, ymin, xmax, ymax], w, h) => {
  const { layer, Extent } = await open(service); const { pixelBlock: b } = await layer.fetchPixels(new Extent({ xmin, ymin, xmax, ymax, spatialReference: { wkid: 4326 } }), w, h, { signal: AbortSignal.timeout(60000) });
  if (!b) return new Float32Array(w * h); if (b.width !== w || b.height !== h) throw new Error('unexpected size'); const d = Float32Array.from(b.pixels[0] as ArrayLike<number>); if (b.mask) for (let i = 0; i < d.length; i++) if (!b.mask[i]) d[i] = 0; return d;
};
