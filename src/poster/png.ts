/** Writes the print resolution into a PNG. Without it, printers guess the page size. */
const table = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function withDpi(png: Uint8Array, dpi: number): Uint8Array {
  // Signature (8 bytes) and the fixed-size header chunk (25) come first in every PNG.
  if (png.length < 33 || String.fromCharCode(...png.slice(12, 16)) !== 'IHDR') return png;
  const c = new Uint8Array(21), v = new DataView(c.buffer), per = Math.round(dpi / 0.0254); v.setUint32(0, 9); c.set([112, 72, 89, 115], 4); v.setUint32(8, per); v.setUint32(12, per); c[16] = 1; v.setUint32(17, crc(c.slice(4, 17)));
  const out = new Uint8Array(png.length + 21); out.set(png.slice(0, 33)); out.set(c, 33); out.set(png.slice(33), 54); return out;
}
