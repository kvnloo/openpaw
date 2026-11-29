// Differential guard for dayBudget(): it must return exactly what the plain Map version below
// returns (the shipped code, kept verbatim as the reference for any faster version). A faster
// day index must not move an epoch into another day or drop one. An index of "day minus first day,
// below `days`" passes collar-days.test.mjs but fails here at fractional `days`. Covers where an
// index shortcut could go wrong: `now` that is NaN, +/-Infinity, fractional or before 1970; non-number timestamps
// (undefined, NaN, strings, Infinity); epochs a millisecond either side of the window; unsorted
// input; days 0, 1, fractional and 8 (summary's window); odd time-zone offsets.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayBudget, demoWeek, levelOf, LEVELS } from '../collar-analytics.js';

const DAY_MS = 864e5;
const localDay = (t, tz) => new Date(t - tz * 60000).toISOString().slice(0, 10);
const dayNum = (t, tz) => Math.floor(Math.trunc(t - tz * 60000) / DAY_MS);
const safeDay = (t, tz) => { try { return localDay(t, tz); } catch { return 'RangeError'; } };
function refBudget(epochs, { tz = 0, now = Date.now(), days = 7 } = {}) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) out.push({ day: localDay(now - i * 864e5, tz), minutes: LEVELS.map(() => 0), bursts: 0, covered: 0 });
  const idx = new Map(out.map((d, i) => [dayNum(now - (days - 1 - i) * DAY_MS, tz), i]));
  for (const e of epochs) {
    const i = idx.get(dayNum(e.t, tz)); if (i === undefined) continue;
    const m = e.w / 60;
    out[i].minutes[levelOf(e.vedba)] += m; out[i].bursts += e.bursts || 0; out[i].covered += m;
  }
  return out;
}
// Both must agree, including on throwing (a NaN `now` makes localDay throw in both).
const both = (eps, opts) => {
  let a, b;
  try { a = dayBudget(eps, opts); } catch (err) { a = `throws ${err.name}`; }
  try { b = refBudget(eps, opts); } catch (err) { b = `throws ${err.name}`; }
  return [a, b];
};

const NOW = Date.UTC(2026, 10, 20, 15, 4, 7, 250);
const TZS = [0, 360, -330, -840, 720, 45, -1];

function edgeEpochs(now, tz) {
  const out = [];
  const mid0 = Math.floor((now - tz * 60000) / DAY_MS) * DAY_MS + tz * 60000;
  for (let d = -10; d <= 2; d++) for (const off of [-1, -0.5, 0, 0.5, 1, 864e5 - 1, 864e5 - 0.25]) {
    out.push({ t: mid0 + d * DAY_MS + off, vedba: 10 + ((d * 37 + off) % 900 + 900) % 900, bursts: off === 0 ? 2 : 0, w: 5 });
  }
  return out;
}
const odd = [
  { t: undefined, vedba: 40, w: 5 }, { t: NaN, vedba: 40, w: 5 }, { t: 'x', vedba: 40, w: 5 },
  { t: String(NOW - 1000), vedba: 700, bursts: 1, w: 5 }, { t: Infinity, vedba: 40, w: 5 }, { t: -Infinity, vedba: 40, w: 5 },
  { t: NOW, vedba: 300, w: 5, bursts: 3 }, { t: NOW + 1, vedba: 300, w: 5 }, { t: NOW - 3 * DAY_MS, vedba: 1200, w: 60 },
];

test('dayBudget matches the Map version on ordinary and edge timestamps', () => {
  for (const tz of TZS) for (const now of [NOW, NOW + 0.75, Date.UTC(1969, 11, 30, 3, 0, 0) - 0.5, 0.5]) {
    const sorted = [...edgeEpochs(now, tz), ...demoWeek({ now, days: 9, stepS: 113, seed: 7, tz })].sort((a, b) => a.t - b.t);
    const shuffled = sorted.slice().reverse().concat(odd);
    for (const days of [0, 1, 2.5, 7, 8]) for (const eps of [sorted, shuffled]) {
      const [a, b] = both(eps, { tz, now, days });
      assert.deepEqual(a, b, `tz ${tz} now ${now} days ${days} n ${eps.length}`);
    }
  }
});

test('dayBudget matches the Map version when now is NaN or infinite', () => {
  const eps = [...odd, ...demoWeek({ now: NOW, days: 2, stepS: 600, seed: 3 })];
  for (const now of [NaN, Infinity, -Infinity]) for (const days of [0, 1, 7]) {
    const [a, b] = both(eps, { tz: 360, now, days });
    assert.deepEqual(a, b, `now ${now} days ${days} (${safeDay(now, 360)})`);
  }
});
