import type { Classification } from '../model/project';

/** Returns n+1 ascending break values (first = min, last = max). Fewer classes are returned when data has few distinct values. */
export function classify(input: number[], n: number, how: Classification, manual?: number[]): number[] {
  const v = input.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return [0, 1];
  const min = v[0], max = v[v.length - 1];
  if (min === max) return [min, max];
  let mid: number[] = [];
  if (how === 'manual' && manual?.length) mid = manual;
  else if (how === 'equal') mid = Array.from({ length: n - 1 }, (_, i) => min + ((max - min) * (i + 1)) / n);
  else if (how === 'stddev') {
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
    mid = Array.from({ length: n - 1 }, (_, i) => mean + (i - (n - 2) / 2) * sd);
  } else if (how === 'natural') mid = jenks(v, n);
  else mid = Array.from({ length: n - 1 }, (_, i) => quantile(v, (i + 1) / n));
  const inner = [...new Set(mid.filter(x => Number.isFinite(x) && x > min && x < max))].sort((a, b) => a - b);
  return [min, ...inner, max];
}

export function quantile(sorted: number[], p: number): number {
  const i = (sorted.length - 1) * p, k = Math.floor(i);
  return k + 1 < sorted.length ? sorted[k] + (sorted[k + 1] - sorted[k]) * (i - k) : sorted[k];
}

/** Fisher-Jenks natural breaks. Large inputs are thinned to 600 evenly spaced sorted values to stay instant. */
function jenks(sorted: number[], n: number): number[] {
  const v = sorted.length > 600 ? Array.from({ length: 600 }, (_, i) => sorted[Math.round((i * (sorted.length - 1)) / 599)]) : sorted;
  const m = v.length; const k = Math.min(n, new Set(v).size);
  if (k < 2) return [];
  const s = [0], q = [0];
  for (const x of v) { s.push(s[s.length - 1] + x); q.push(q[q.length - 1] + x * x); }
  const cost = (i: number, j: number) => { const c = j - i + 1, t = s[j + 1] - s[i]; return q[j + 1] - q[i] - (t * t) / c; };
  let prev = v.map((_, j) => cost(0, j));
  const back: number[][] = [];
  for (let c = 1; c < k; c++) {
    const cur = new Array(m).fill(Infinity), b = new Array(m).fill(0);
    for (let j = c; j < m; j++) for (let i = c; i <= j; i++) {
      const t = prev[i - 1] + cost(i, j);
      if (t < cur[j]) { cur[j] = t; b[j] = i; }
    }
    back.push(b); prev = cur;
  }
  const out: number[] = []; let j = m - 1;
  for (let c = k - 2; c >= 0; c--) { const i = back[c][j]; out.unshift(v[i - 1]); j = i - 1; }
  return out;
}

const nf = (max: number) => new Intl.NumberFormat('en', { maximumFractionDigits: max });
export function formatNumber(x: number): string {
  const a = Math.abs(x);
  if (a >= 1e4) return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(x);
  return nf(a >= 100 ? 0 : a >= 1 ? 1 : 3).format(x);
}
