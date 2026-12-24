/** Builds tiny but real shapefile parts in memory, so tests need no binary fixtures. */
export function pointShp(pts: [number, number][]): ArrayBuffer {
  const b = new DataView(new ArrayBuffer(100 + pts.length * 28)); b.setInt32(0, 9994); b.setInt32(24, b.byteLength / 2); b.setInt32(28, 1000, true); b.setInt32(32, 1, true);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].forEach((v, i) => b.setFloat64(36 + i * 8, v, true));
  pts.forEach(([x, y], i) => { const o = 100 + i * 28; b.setInt32(o, i + 1); b.setInt32(o + 4, 10); b.setInt32(o + 8, 1, true); b.setFloat64(o + 12, x, true); b.setFloat64(o + 20, y, true); }); return b.buffer as ArrayBuffer;
}
export function dbf(fields: { name: string; type: 'C' | 'N'; len: number }[], rows: string[][]): ArrayBuffer {
  const rec = 1 + fields.reduce((a, f) => a + f.len, 0), head = 32 + fields.length * 32 + 1; const u = new Uint8Array(head + rec * rows.length + 1); const v = new DataView(u.buffer); const enc = new TextEncoder();
  u[0] = 3; v.setUint32(4, rows.length, true); v.setUint16(8, head, true); v.setUint16(10, rec, true);
  fields.forEach((f, i) => { const o = 32 + i * 32; u.set(enc.encode(f.name).slice(0, 10), o); u[o + 11] = f.type.charCodeAt(0); u[o + 16] = f.len; }); u[head - 1] = 13;
  rows.forEach((r, i) => { let o = head + i * rec; u[o++] = 32; r.forEach((c, k) => { u.set(enc.encode(fields[k].type === 'N' ? c.padStart(fields[k].len) : c.padEnd(fields[k].len)).slice(0, fields[k].len), o); o += fields[k].len; }); }); u[u.length - 1] = 26; return u.buffer as ArrayBuffer;
}
export const UTM40 = 'PROJCS["WGS_1984_UTM_Zone_40N",GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",57.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]';
export const file = (name: string, body: string | ArrayBuffer) => new File([body], name);
export const fc = (type: string, coords: any[], props: (i: number) => any = () => ({})) => ({ type: 'FeatureCollection', features: coords.map((c, i) => ({ type: 'Feature', properties: props(i), geometry: { type, coordinates: c } })) });
