import { FileError, packShapes, readHydro } from './hydro-file';
onmessage = async (e: MessageEvent<File>) => {
  let last = 0; try { const r = await readHydro(e.data, part => { if (part - last > 0.02) { last = part; postMessage({ part }); } }); const data = r.kind === 'rivers' ? r.data : packShapes(r.data), move = Object.values(data).filter(v => typeof v === 'object').map(v => (v as Float32Array).buffer); (postMessage as any)({ found: { kind: r.kind, data } }, [...new Set(move)]); }
  catch (x: any) { postMessage({ error: x instanceof FileError ? x.message : 'This file could not be read. It may be too large for this browser.' }); }
};
