// Differential guard for the collar page's personal reference: baseline() must return exactly what
// the straightforward version below returns (copy + sort for every quantile; resting = median of
// the epochs at or below the 30th percentile; typical active = p95), on tied and untied values,
// ties straddling the 30th percentile, the 60-epoch minimum, negative and fractional values,
// unsorted epochs and the time window edge. A faster path must not move either number.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseline, demoWeek } from '../collar-analytics.js';

const quantile = (xs, q) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo); };
function refBaseline(epochs, { now, days = 7 }) {
  const xs = epochs.filter((e) => e.t > now - days * 864e5).map((e) => e.vedba);
  if (xs.length < 60) return null;
  const q30 = quantile(xs, 0.3);
  return { resting: quantile(xs.filter((v) => v <= q30), 0.5), active: quantile(xs, 0.95), n: xs.length };
}
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

const NOW = Date.UTC(2026, 10, 20, 15, 4, 7, 250);

test('baseline equals the copy-and-sort reference on 400 random histories', () => {
  const r = rng(35);
  for (let k = 0; k < 400; k++) {
    const n = 55 + Math.floor(r() * 3000);
    const kind = k % 5; // 0 untied floats, 1 few distinct integers (heavy ties), 2 negatives + fractions, 3 one value, 4 unsorted times
    const eps = [];
    for (let i = 0; i < n; i++) {
      let v;
      if (kind === 0) v = r() * 1500;
      else if (kind === 1) v = Math.floor(r() * 6) * 10;
      else if (kind === 2) v = (r() - 0.4) * 300 + 0.125;
      else if (kind === 3) v = 42;
      else v = Math.round(r() * 900);
      const t = kind === 4 ? NOW - Math.floor(r() * 9 * 864e5) : NOW - (n - i) * 5000;
      eps.push({ t, vedba: v });
    }
    assert.deepEqual(baseline(eps, { now: NOW }), refBaseline(eps, { now: NOW }), `history ${k} kind ${kind} n ${n}`);
  }
});

test('baseline equals the reference on orderings that defeat naive selection', () => {
  // A selection (partial order) path must give the same values as a full sort whatever the input
  // order: sorted, reversed, organ-pipe, sawtooth, one value, two values, many ties at the cut
  // points, a single outlier, and sizes around small-range cut-offs.
  const r = rng(81);
  const shapes = {
    sorted: (i, n) => i, reversed: (i, n) => n - i, organ: (i, n) => Math.min(i, n - i),
    saw: (i) => i % 17, one: () => 7, two: (i) => (i % 2 ? 3 : 900), cut: (i, n) => (i < n * 0.32 ? 5 : i < n * 0.94 ? 300 : 700),
    outlier: (i, n) => (i === n >> 1 ? 1e6 : 100 + (i % 3)), quant: () => Math.floor(r() * 40) * 12.5, zeros: (i) => (i % 5 ? 0 : i),
  };
  // The resting median's upper neighbour sits just past the 30th-percentile index: n 100 puts the
  // q30 index at 29; 29 distinct low values, 31 ties at q30 (k = 60) and 40 high values, shuffled.
  const tie = [];
  for (let i = 0; i < 29; i++) tie.push(i * 1.5);
  for (let i = 0; i < 31; i++) tie.push(50);
  for (let i = 0; i < 40; i++) tie.push(100 + i);
  for (let i = tie.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [tie[i], tie[j]] = [tie[j], tie[i]]; }
  const tieEps = tie.map((v, i) => ({ t: NOW - (100 - i) * 5000, vedba: v }));
  assert.deepEqual(baseline(tieEps, { now: NOW }), refBaseline(tieEps, { now: NOW }), 'ties straddling the resting median');
  for (const n of [60, 61, 62, 63, 64, 80, 127, 128, 129, 1000, 20000]) {
    for (const [name, f] of Object.entries(shapes)) {
      const eps = [];
      for (let i = 0; i < n; i++) eps.push({ t: NOW - (n - i) * 5000, vedba: f(i, n) });
      assert.deepEqual(baseline(eps, { now: NOW }), refBaseline(eps, { now: NOW }), `${name} n ${n}`);
    }
  }
});

test('baseline matches the reference at the window edge, the 60-epoch minimum and on demo weeks', () => {
  const edge = [];
  for (let i = 0; i < 61; i++) edge.push({ t: NOW - 7 * 864e5 + (i === 0 ? 0 : i), vedba: i % 7 });
  assert.equal(baseline(edge, { now: NOW }).n, 60); // the epoch exactly 7 days old is outside
  assert.deepEqual(baseline(edge, { now: NOW }), refBaseline(edge, { now: NOW }));
  assert.equal(baseline(edge.slice(0, 60), { now: NOW }), null);
  for (const seed of [3, 5, 9]) {
    const ep = demoWeek({ now: NOW, days: 9, stepS: 30, seed, tz: 360 });
    assert.deepEqual(baseline(ep, { now: NOW }), refBaseline(ep, { now: NOW }), `demo seed ${seed}`);
    assert.deepEqual(baseline(ep, { now: NOW, days: 3 }), refBaseline(ep, { now: NOW, days: 3 }));
  }
});
