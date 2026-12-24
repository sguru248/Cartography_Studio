// Collects the licence text of every library that ends up in the built app into public/third-party-licences.txt.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const read = p => readFileSync(p, 'utf8'); const seen = new Map();
const walk = name => {
  const dir = `node_modules/${name}`; if (seen.has(name) || !existsSync(`${dir}/package.json`)) return;
  const p = JSON.parse(read(`${dir}/package.json`)); const file = readdirSync(dir).find(f => /^(licen[cs]e|copying)/i.test(f));
  seen.set(name, `${name} ${p.version}\nLicence: ${typeof p.license === 'string' ? p.license : p.license?.type ?? 'see text'}\n\n${file ? read(`${dir}/${file}`).trim() : 'No licence file is included in this package. The licence named above applies.'}`);
  Object.keys(p.dependencies ?? {}).forEach(walk);
};
Object.keys(JSON.parse(read('package.json')).dependencies).forEach(walk);
const texts = [...seen].sort(([a], [b]) => a.localeCompare(b)).map(([, t]) => t.replace(/\r\n/g, '\n'));
writeFileSync('public/third-party-licences.txt', `Cartography Studio includes these libraries. JSZip is used under its MIT licence.\nThe ArcGIS Maps SDK for JavaScript is not included. It loads from Esri and has its own terms.\n\n${'='.repeat(78)}\n${texts.join(`\n\n${'='.repeat(78)}\n`)}\n`);
console.log(`${seen.size} licences written.`);
