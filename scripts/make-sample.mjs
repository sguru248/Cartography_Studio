// Generates the fictional "Isle of Marrow" sample: five layers that share one landscape.
// Everything is computed here, so the sample carries no third-party data licence.
import { mkdirSync, writeFileSync } from 'node:fs';
import { contours } from 'd3-contour';
import { Delaunay } from 'd3-delaunay';
import * as turf from '@turf/turf';

const N = 260, W0 = -31.4, S0 = 36.2, SPAN = 3.4, KY = 0.8; // open Atlantic
let s = 20260; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const perm = Array.from({ length: 4096 }, rnd);
const lat = (i, j) => perm[((i * 57 + j * 131 + i * j * 7) & 4095)];
const sm = t => t * t * (3 - 2 * t);
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = sm(x - i), b = sm(y - j); return (lat(i, j) * (1 - a) + lat(i + 1, j) * a) * (1 - b) + (lat(i, j + 1) * (1 - a) + lat(i + 1, j + 1) * a) * b; };
const fbm = (x, y) => { let v = 0, a = 0.5, f = 1; for (let o = 0; o < 6; o++) { v += a * vn(x * f + 19 * o, y * f + 7 * o); a *= 0.5; f *= 2; } return v; };
const h = new Float64Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const u = i / (N - 1) * 2 - 1, v = j / (N - 1) * 2 - 1, wx = fbm(u * 1.6 + 5, v * 1.6 + 2) - .5, wy = fbm(u * 1.6 + 31, v * 1.6 + 11) - .5;
  const a = Math.hypot((u + .1 + wx * .7) / .82, (v + .05 + wy * .8) / .62), b = Math.hypot((u - .62 + wx * .4) / .26, (v - .55 + wy * .4) / .22), c = Math.hypot((u + .7 + wx * .3) / .2, (v - .62 + wy * .3) / .16);
  const fall = Math.max(1 - a, (1 - b) * .55, (1 - c) * .5);
  h[j * N + i] = Math.max(-1, Math.min(1, fall * .95 + (fbm(u * 2.8 + 50, v * 2.8 + 50) - .5) * .85));
}
const ll = ([x, y]) => [+(W0 + (x / N) * SPAN).toFixed(4), +(S0 + (1 - y / N) * SPAN * KY).toFixed(4)];
const conv = g => ({ type: 'MultiPolygon', coordinates: g.coordinates.map(p => p.map(r => r.map(ll))) });
const level = t => { const [g] = contours().size([N, N]).thresholds([t])(h); return conv(g); };
const F = (geometry, properties) => ({ type: 'Feature', properties, geometry });
const FC = features => ({ type: 'FeatureCollection', features });
const tidy = f => turf.cleanCoords(turf.simplify(f, { tolerance: 0.0022, highQuality: true }));

const land = tidy(F(level(0.02), {}));
const parts = turf.flatten(land).features.filter(f => turf.area(f) > 1.2e7).sort((a, b) => turf.area(b) - turf.area(a));
const isle = turf.combine(FC(parts)).features[0];

// Elevation bands, lowest first
const steps = [0.02, .1, .18, .27, .36, .46, .57, .68];
const bands = steps.map((t, i) => { const f = tidy(F(level(t), { elevation: Math.round(t * 2100 / 50) * 50, band: `Band ${i + 1}` })); const keep = turf.flatten(f).features.filter(g => turf.area(g) > 6e6); return keep.length ? { ...turf.combine(FC(keep)).features[0], properties: f.properties } : null; }).filter(Boolean);

// Districts: Voronoi cells cut to the coast
const [x0, y0, x1, y1] = turf.bbox(isle); const seeds = [];
for (let t = 0; t < 9000 && seeds.length < 26; t++) { const p = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)]; if (turf.booleanPointInPolygon(p, isle) && seeds.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > .27)) seeds.push(p); }
const vor = Delaunay.from(seeds).voronoi([x0 - 1, y0 - 1, x1 + 1, y1 + 1]);
const names = 'Aldermoor,Brackwater,Cinderford,Dunmarrow,Eastering,Fallowmere,Gannet Reach,Hollin Vale,Inkerby,Jessamy,Kelderwick,Larkrise,Marrowfell,Netherby,Oxbow,Pellam,Quillon,Ravensey,Saltash Bar,Thornholt,Umberleigh,Vintry,Withy Coombe,Yarrowdale,Zennick,Ashcombe'.split(',');
const kinds = ['Farmland', 'Forest', 'Upland', 'Harbour', 'Moor'];
const districts = seeds.map((p, i) => {
  const cell = turf.polygon([vor.cellPolygon(i)]); const cut = turf.intersect(FC([cell, isle])); if (!cut) return null;
  const km = turf.area(cut) / 1e6, pop = Math.round(900 + rnd() ** 2.2 * 58000), farm = Math.round(rnd() * pop * .4), sea = Math.round(rnd() * pop * .35);
  return { ...cut, properties: { name: names[i], land_use: kinds[Math.floor(rnd() * 5)], population: pop, area_km2: +km.toFixed(1), income: Math.round(16 + rnd() * 34) * 1000, rainfall: Math.round(620 + rnd() * 1500), farming: farm, fishing: sea, crafts: Math.round((pop - farm - sea) * .4) } };
}).filter(Boolean);

// Rivers: steepest descent from high ground, joining when they meet
const at = (i, j) => h[j * N + i];
// Fill pits so every stream can reach the sea
const w = Float64Array.from(h, z => (z < .015 ? z : 9));
for (let moved = true, n = 0; moved && n < 400; n++) { moved = false; for (let q = 0; q < N * N; q++) { const c = n % 2 ? N * N - 1 - q : q, i = c % N, j = (c / N) | 0; if (!i || !j || i === N - 1 || j === N - 1 || w[c] <= h[c]) continue; let lo = 9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) lo = Math.min(lo, w[c + b * N + a] + 1e-5 * Math.hypot(a, b)); const v = Math.max(h[c], lo); if (v < w[c]) { w[c] = v; moved = true; } } }
const taken = new Map(); const rivers = [];
const heads = []; for (let t = 0; t < 40000 && heads.length < 46; t++) { const i = 8 + Math.floor(rnd() * (N - 16)), j = 8 + Math.floor(rnd() * (N - 16)); if (at(i, j) > .24 && heads.every(q => Math.hypot(q[0] - i, q[1] - j) > 13)) heads.push([i, j]); }
heads.sort((a, b) => at(...b) - at(...a));
const rn = 'Marrow,Thessaly,Wend,Little Wend,Garnet,Osk,Pell,Hythe,Fenner,Alder Beck,Quill,Sorrow,Tamsin,Birk,Cray,Dove,Elver,Fossick,Gull Water,Hob'.split(',');
for (const [hi, hj] of heads) {
  let i = hi, j = hj; const path = [[i, j]], seen = new Set([j * N + i]); let joined = false, sea = false;
  for (let k = 0; k < 700; k++) {
    let best = null; const R = 1;
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { if (!a && !b) continue; const q = (j + b) * N + i + a; if (seen.has(q) || i + a < 1 || j + b < 1 || i + a > N - 2 || j + b > N - 2) continue; const drop = (w[q] - w[j * N + i]) / Math.hypot(a, b); if (!best || drop < best[2]) best = [i + a, j + b, drop]; }
    if (!best) break; [i, j] = best; seen.add(j * N + i); path.push([i, j]);
    if (taken.has(j * N + i)) { joined = true; break; } if (at(i, j) < .015) { sea = true; break; }
  }
  if ((!joined && !sea) || path.length < 12) continue; path.forEach(p => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) taken.set((p[1] + b) * N + p[0] + a, 1); });
  const soft = path.map((p, q) => { if (!q || q === path.length - 1) return p; const r = path.slice(Math.max(0, q - 2), q + 3); return [r.reduce((a, b) => a + b[0], 0) / r.length + (rnd() - .5) * .9, r.reduce((a, b) => a + b[1], 0) / r.length + (rnd() - .5) * .9]; }).filter((_, q, a) => q % 2 === 0 || q === a.length - 1);
  let line = turf.lineString(soft.map(p => ll([p[0] + .5, p[1] + .5]))); line = turf.bezierSpline(line, { resolution: 2200, sharpness: .8 }); line = turf.simplify(line, { tolerance: .0012 });
  const n = rivers.length; rivers.push(F({ type: 'LineString', coordinates: line.geometry.coordinates.map(c => [+c[0].toFixed(4), +c[1].toFixed(4)]) }, { name: n < rn.length ? `River ${rn[n]}` : `Beck ${n}`, class: joined ? 'Tributary' : 'Main river', length_km: +turf.length(line).toFixed(1), flow: Math.round(4 + rnd() * 30 + turf.length(line) * (joined ? .5 : 1.4)) }));
}

// Towns, denser near the coast
const towns = []; const a1 = ['Port', 'North', 'Saint', 'Upper', 'Old', 'Little', 'High', 'Long'], a2 = 'Marrow,Hallow,Fenwick,Corran,Brine,Tolley,Wexcombe,Skerry,Ambry,Loam,Harrow,Pike,Sedge,Whitlow,Garrick,Tern,Moss,Kestle,Rook,Dunlin'.split(',');
for (let t = 0; t < 60000 && towns.length < 150; t++) {
  const p = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)]; const i = Math.round((p[0] - W0) / SPAN * N), j = Math.round((1 - (p[1] - S0) / (SPAN * KY)) * N); const z = at(Math.min(N - 1, Math.max(0, i)), Math.min(N - 1, Math.max(0, j)));
  if (z < .035 || rnd() > Math.exp(-z * 6) * 1.2 || towns.some(q => Math.hypot(q.geometry.coordinates[0] - p[0], q.geometry.coordinates[1] - p[1]) < .05)) continue;
  const pop = Math.round(120 + rnd() ** 5 * 64000); towns.push(F({ type: 'Point', coordinates: p.map(c => +c.toFixed(4)) }, { name: `${rnd() < .45 ? a1[Math.floor(rnd() * a1.length)] + ' ' : ''}${a2[Math.floor(rnd() * a2.length)]}`, type: pop > 20000 ? 'City' : pop > 4000 ? 'Town' : 'Village', population: pop, founded: Math.round(1080 + rnd() * 820), visitors: Math.round(200 + rnd() ** 2 * 90000) }));
}
towns.sort((a, b) => b.properties.population - a.properties.population);

mkdirSync('public/samples', { recursive: true });
const save = (n, fc) => { fc.features.forEach((f, i) => { f.id = i + 1; delete f.bbox; }); const t = JSON.stringify(turf.truncate(fc, { precision: 4 })); writeFileSync(`public/samples/${n}.geojson`, t); console.log(n, fc.features.length, (t.length / 1024).toFixed(0) + ' KB'); };
save('coastline', FC([{ ...isle, properties: { name: 'Isle of Marrow' } }])); save('districts', FC(districts)); save('elevation', FC(bands)); save('rivers', FC(rivers)); save('towns', FC(towns));
