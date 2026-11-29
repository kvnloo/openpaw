// OpenPaw collar analytics: turns collar epochs into the views the collar page draws.
// Pure functions, no DOM, deterministic. Movement levels are measurement bands, not behaviours:
// "still" is low movement, not sleep; "vigorous" is high movement, not excitement.
// SPDX-License-Identifier: GPL-3.0-only

export const ANALYTICS_VERSION = 'openpaw-collar-analytics/0.3';

// Provisional VeDBA bands (mg), fitted to Vehkaoja et al. (10.17632/vxhx934tbn.4).
// See research/calibration/RESULTS.md: walking and sniffing overlap strongly, so they share
// one "active" band (held-out 3-band macro-F1 0.914; a separate 570-585 mg band scored F1 0.004).
export const LEVELS = [
  { id: 'still', label: 'Still', max: 250 },
  { id: 'active', label: 'Active', max: 585 },
  { id: 'vigorous', label: 'Vigorous', max: Infinity },
];
export const VIGOROUS = LEVELS.length - 1;
export function levelOf(vedba) {
  for (let i = 0; i < LEVELS.length; i++) if (vedba < LEVELS[i].max) return i;
  return VIGOROUS;
}
// Minutes in every non-still band of one dayBudget row.
export const activeMinutes = (d) => d.minutes.reduce((s, m, i) => s + (i ? m : 0), 0);

// Stored OpenPaw events -> epochs [{t, vedba, max, active, bursts, pitch, roll, hr, batt, clipped, origin, w}]
export function epochsFromEvents(events) {
  const by = new Map();
  for (const e of events) {
    const p = e && e.payload;
    if (!p || typeof p.metric !== 'string') continue;
    if (!(p.metric.startsWith('movement.') || p.metric.startsWith('posture.') || p.metric === 'device.battery' || (p.metric === 'physiology.heart_rate' && e.provenance && e.provenance.device_seq !== undefined))) continue;
    const src = (e.provenance && e.provenance.source_id) || 'collar';
    const k = `${src}|${e.timestamp}`;
    let r = by.get(k);
    if (!r) { r = { t: Date.parse(e.timestamp), vedba: null, max: null, active: null, bursts: 0, pitch: null, roll: null, hr: null, batt: null, clipped: false, origin: (e.provenance && e.provenance.origin) || 'sensor', w: p.window_s || 5 }; by.set(k, r); }
    const v = p.value;
    switch (p.metric) {
      case 'movement.vedba_mean': r.vedba = v; break;
      case 'movement.vedba_max': r.max = v; break;
      case 'movement.active_fraction': r.active = v; break;
      case 'movement.bursts': r.bursts = v || 0; break;
      case 'posture.pitch': r.pitch = v; break;
      case 'posture.roll': r.roll = v; break;
      case 'physiology.heart_rate': r.hr = v; break;
      case 'device.battery': r.batt = v; break;
      default: break;
    }
    if (e.provenance && e.provenance.quality && e.provenance.quality.clipped) r.clipped = true;
  }
  return [...by.values()].filter((r) => r.vedba !== null && Number.isFinite(r.t)).sort((a, b) => a.t - b.t);
}

// Not-read spans [{start, end}] in ms, newest last: stretches where the collar did not read its
// sensor (Quiet mode no-sample epochs). Each epoch covers the window that ends at its timestamp;
// windows that touch (within half an epoch of clock jitter) merge, so one measured epoch between two
// no-sample stretches leaves a gap and splits them.
// extendNotRead adds one epoch ending at t (in time order, e.g. a live record) in place.
export function extendNotRead(spans, t, windowS = 5) {
  if (!Number.isFinite(t)) return spans;
  const w = (windowS || 5) * 1000, last = spans[spans.length - 1];
  if (last && t - w <= last.end + w / 2) last.end = Math.max(last.end, t);
  else spans.push({ start: t - w, end: t });
  return spans;
}
// Stored events -> spans (any order in, sorted out).
export function notReadSpans(events) {
  const ws = [];
  for (const e of events) {
    const p = e && e.payload;
    if (!p || p.metric !== 'device.no_sample') continue;
    const t = Date.parse(e.timestamp);
    if (Number.isFinite(t)) ws.push({ t, w: p.window_s || 5 });
  }
  ws.sort((a, b) => a.t - b.t);
  const out = [];
  for (const s of ws) extendNotRead(out, s.t, s.w);
  return out;
}

const DAY_MS = 864e5;
const localDay = (t, tz) => new Date(t - tz * 60000).toISOString().slice(0, 10);
// Same day and minute as the Date versions (Date truncates fractional ms), without building a Date
// per epoch: the collar page re-buckets every stored epoch on each live record.
const dayNum = (t, tz) => Math.floor(Math.trunc(t - tz * 60000) / DAY_MS);
const minuteOfDay = (t, tz) => { const x = Math.trunc(t - tz * 60000) % DAY_MS; return Math.floor((x < 0 ? x + DAY_MS : x) / 60000) + 0; };
const quantile = (xs, q) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo); };

// Personal reference: resting = median of the quietest 30% of epochs; typical active = p95.
// One numeric sort serves both quantiles, and the epochs at or below q30 are a prefix of it
// (the page re-runs this over a week of epochs on each live record). Non-finite values keep the
// copy-and-sort path, whose comparator order for them the typed sort would not reproduce.
const quantileSorted = (s, n, q) => { const i = (n - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(n - 1, lo + 1)] - s[lo]) * (i - lo); };
// Partial order instead of a full sort: after select(a, k, lo, hi), a[k] holds the value a sorted
// a[lo..hi] would hold there, with nothing larger before it and nothing smaller after it
// (Hoare partition, median-of-three pivot, insertion sort for short ranges).
function select(a, k, lo, hi) {
  while (hi - lo > 16) {
    const mid = (lo + hi) >> 1;
    let t;
    if (a[mid] < a[lo]) { t = a[mid]; a[mid] = a[lo]; a[lo] = t; }
    if (a[hi] < a[lo]) { t = a[hi]; a[hi] = a[lo]; a[lo] = t; }
    if (a[hi] < a[mid]) { t = a[hi]; a[hi] = a[mid]; a[mid] = t; }
    const p = a[mid];
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i] < p) i++;
      while (a[j] > p) j--;
      if (i <= j) { t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (k <= j) hi = j; else if (k >= i) lo = i; else return a[k];
  }
  for (let i = lo + 1; i <= hi; i++) { const v = a[i]; let j = i - 1; while (j >= lo && a[j] > v) { a[j + 1] = a[j]; j--; } a[j + 1] = v; }
  return a[k];
}
const minOf = (a, lo, hi) => { let m = a[lo]; for (let i = lo + 1; i <= hi; i++) if (a[i] < m) m = a[i]; return m; };
const lerp = (lo, hi, f) => lo + (hi - lo) * f;
export function baseline(epochs, { now = Date.now(), days = 7 } = {}) {
  const cut = now - days * 864e5;
  const buf = new Float64Array(epochs.length);
  let n = 0, finite = true, negZero = false;
  for (let i = 0; i < epochs.length; i++) {
    const e = epochs[i];
    if (!(e.t > cut)) continue;
    const v = e.vedba;
    if (!Number.isFinite(v)) { finite = false; break; }
    if (v === 0 && 1 / v < 0) negZero = true;
    buf[n++] = v;
  }
  if (!finite) {
    const xs = epochs.filter((e) => e.t > cut).map((e) => e.vedba);
    if (xs.length < 60) return null;
    const q30 = quantile(xs, 0.3);
    return { resting: quantile(xs.filter((v) => v <= q30), 0.5), active: quantile(xs, 0.95), n: xs.length };
  }
  if (n < 60) return null;
  const a = buf.subarray(0, n);
  if (negZero) { // the typed sort orders -0 before +0; selection compares them equal
    const s = a.sort();
    const q30 = quantileSorted(s, n, 0.3);
    let k = Math.floor((n - 1) * 0.3) + 1;
    while (k < n && s[k] <= q30) k++;
    return { resting: quantileSorted(s, k, 0.5), active: quantileSorted(s, n, 0.95), n };
  }
  // Order statistics a full sort would give, at the indices quantileSorted reads.
  const i95 = (n - 1) * 0.95, l95 = Math.floor(i95);
  const a95 = select(a, l95, 0, n - 1), b95 = l95 + 1 < n ? minOf(a, l95 + 1, n - 1) : a95;
  const i30 = (n - 1) * 0.3, l30 = Math.floor(i30);
  const a30 = l30 < l95 ? select(a, l30, 0, l95) : a95;
  const b30 = l30 + 1 < l95 ? minOf(a, l30 + 1, l95) : l30 + 1 === l95 ? a95 : b95;
  const q30 = lerp(a30, b30, i30 - l30);
  let k = 0;
  for (let i = 0; i < n; i++) if (a[i] <= q30) k++;
  // resting = median of the k smallest. a[l30] is in place, so search at or below it; any of the k
  // smallest past index l30 is <= q30 <= s[l30 + 1], so it equals b30.
  const im = (k - 1) * 0.5, lm = Math.floor(im), hm = Math.min(k - 1, lm + 1);
  let am = b30, bm = b30;
  if (lm <= l30) {
    am = select(a, lm, 0, l30);
    bm = hm === lm ? am : hm <= l30 ? minOf(a, hm, l30) : b30;
  }
  return { resting: lerp(am, bm, im - lm), active: lerp(a95, b95, i95 - l95), n };
}

// Minutes per level per local day, newest last.
export function dayBudget(epochs, { tz = 0, now = Date.now(), days = 7 } = {}) {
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

// Mean VeDBA per time-of-day bin: `typical` over the previous `days` days, `today` for the current day.
export function circadian(epochs, { tz = 0, now = Date.now(), days = 7, binMin = 30 } = {}) {
  const n = Math.round(1440 / binMin);
  const today = dayNum(now, tz);
  const sum = new Array(n).fill(0), cnt = new Array(n).fill(0), tSum = new Array(n).fill(0), tCnt = new Array(n).fill(0);
  // Past days are flagged by distance from today (the window keeps it 0..days+1); anything else
  // (a non-number t gives a NaN day) still goes through a Set, so the count is unchanged.
  // Day and minute come from one truncation: d = floor(k / day), minute = (k - d * day) / 1 min,
  // exact for the integer k (same values as dayNum/minuteOfDay).
  const seen = new Uint8Array(Math.max(0, Math.ceil(days)) + 2), past = new Set();
  let pastDays = 0;
  const lo = now - (days + 1) * 864e5, off = tz * 60000;
  for (let i = 0; i < epochs.length; i++) {
    const e = epochs[i], t = e.t;
    if (t < lo || t > now) continue;
    const k = Math.trunc(t - off), d = Math.floor(k / DAY_MS);
    const b = Math.min(n - 1, Math.floor(Math.floor((k - d * DAY_MS) / 60000) / binMin));
    if (d === today) { tSum[b] += e.vedba; tCnt[b]++; continue; }
    sum[b] += e.vedba; cnt[b]++;
    const j = today - d;
    if (j >= 0 && j < seen.length) { if (!seen[j]) { seen[j] = 1; pastDays++; } } else past.add(d);
  }
  return {
    binMin,
    pastDays: pastDays + past.size,
    typical: sum.map((s, i) => (cnt[i] ? s / cnt[i] : null)),
    today: tSum.map((s, i) => (tCnt[i] ? s / tCnt[i] : null)),
    nowBin: Math.floor(minuteOfDay(now, tz) / binMin),
  };
}

// Burst epochs grouped into events (bursts within `gapS` seconds belong together).
// Stored epochs are time-sorted (epochsFromEvents sorts them), so each event's peak and settle scans
// start at the event's own index found by binary search instead of rescanning the whole history per
// event (the page runs this twice per render). Unsorted input keeps the full scans.
const firstAtOrAfter = (epochs, t, strict) => {
  let lo = 0, hi = epochs.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (strict ? epochs[mid].t <= t : epochs[mid].t < t) lo = mid + 1; else hi = mid; }
  return lo;
};
export function burstEvents(epochs, { gapS = 30 } = {}) {
  const out = [];
  for (const e of epochs) {
    if (!(e.bursts > 0)) continue;
    const last = out[out.length - 1];
    if (last && e.t - last.end <= gapS * 1000) { last.end = e.t; last.count += e.bursts; last.peak = Math.max(last.peak, e.max || 0); last.clipped ||= e.clipped; }
    else out.push({ start: e.t, end: e.t, count: e.bursts, peak: e.max || 0, clipped: e.clipped });
  }
  let sorted = true;
  for (let i = 1; i < epochs.length; i++) if (!(epochs[i].t >= epochs[i - 1].t)) { sorted = false; break; }
  for (const b of out) {
    if (!sorted) { for (const e of epochs) if (e.t >= b.start && e.t <= b.end) b.peak = Math.max(b.peak, e.max || 0); continue; }
    for (let i = firstAtOrAfter(epochs, b.start, false); i < epochs.length && epochs[i].t <= b.end; i++) b.peak = Math.max(b.peak, epochs[i].max || 0);
  }
  // settle: seconds from the burst until movement is back below the vigorous band for 60 s straight
  for (const b of out) {
    let calmSince = null;
    for (let i = sorted ? firstAtOrAfter(epochs, b.end, true) : 0; i < epochs.length; i++) {
      const e = epochs[i];
      if (e.t <= b.end) continue;
      if (e.t - b.end > 30 * 60000) break;
      if (levelOf(e.vedba) < VIGOROUS) { calmSince ??= e.t; if (e.t - calmSince >= 60000) { b.settleS = Math.round((calmSince - b.end) / 1000); break; } }
      else calmSince = null;
    }
    b.settleS ??= null;
  }
  return out;
}

// Longest unbroken still bout in a window (minutes).
export function longestStill(epochs, from, to) {
  let best = 0, run = 0, prev = null;
  for (const e of epochs) {
    if (e.t < from || e.t > to) continue;
    if (levelOf(e.vedba) === 0 && (prev === null || e.t - prev <= e.w * 1000 * 2.5)) run += e.w / 60; else run = levelOf(e.vedba) === 0 ? e.w / 60 : 0;
    best = Math.max(best, run); prev = e.t;
  }
  return best;
}

export function summary(epochs, { tz = 0, now = Date.now() } = {}) {
  const last = epochs[epochs.length - 1] || null;
  const budget = dayBudget(epochs, { tz, now, days: 8 });
  const today = budget[budget.length - 1];
  const prev = budget.slice(0, -1).filter((d) => d.covered > 60);
  const typicalActive = prev.length ? prev.reduce((s, d) => s + activeMinutes(d), 0) / prev.length : null;
  // compare today so far against the same part of a typical day
  const frac = Math.max(0.05, minuteOfDay(now, tz) / 1440);
  const bursts = burstEvents(epochs);
  const lastBurst = bursts[bursts.length - 1] || null;
  return {
    last, level: last ? levelOf(last.vedba) : null,
    activeToday: activeMinutes(today), typicalActiveSoFar: typicalActive === null ? null : typicalActive * frac,
    burstsToday: today.bursts, minutesSinceBurst: lastBurst ? Math.round((now - lastBurst.end) / 60000) : null,
    base: baseline(epochs, { now }),
    battery: [...epochs].reverse().find((e) => e.batt !== null)?.batt ?? null,
    hr: last && last.hr ? last.hr : null,
  };
}

// ---------- simulated week (labelled SIMULATED wherever it is shown; never stored) ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
export function demoWeek({ now = Date.now(), days = 7, stepS = 60, seed = 11, tz = 0 } = {}) {
  const r = rng(seed), out = [];
  const start = now - days * 864e5;
  const dayPlans = [];
  for (let d = 0; d <= days + 1; d++) {
    dayPlans.push({
      wake: 6 * 60 + 15 + Math.floor(r() * 60), sleep: 22 * 60 + Math.floor(r() * 70),
      walk1: 7 * 60 + Math.floor(r() * 50), walk1Len: 30 + Math.floor(r() * 25),
      play: 12 * 60 + Math.floor(r() * 120), playLen: 10 + Math.floor(r() * 25),
      walk2: 17 * 60 + Math.floor(r() * 60), walk2Len: 35 + Math.floor(r() * 30),
      trigger: r() < 0.75 ? Math.floor(r() * 0.8 * 40) : null,
    });
  }
  for (let t = start; t <= now; t += stepS * 1000) {
    const m = minuteOfDay(t, tz), dIdx = Math.floor((t - start) / 864e5), P = dayPlans[dIdx];
    let v, pitch = 2, burst = 0, max;
    const inWin = (a, len) => m >= a && m < a + len;
    if (m < P.wake || m >= P.sleep) { v = 6 + r() * 8 + (r() < 0.02 ? 60 + r() * 120 : 0); pitch = 8; }
    else if (inWin(P.walk1, P.walk1Len) || inWin(P.walk2, P.walk2Len)) {
      v = 260 + 140 * Math.sin(m / 3) + r() * 120; pitch = -14;
      if (P.trigger !== null && inWin(P.walk2 + P.trigger, 1)) { burst = 1 + Math.floor(r() * 3); v = 900 + r() * 400; }
      else if (P.trigger !== null && inWin(P.walk2 + P.trigger + 1, 3)) v = 520 + r() * 200;
    }
    else if (inWin(P.play, P.playLen)) { v = 600 + r() * 450; pitch = -6; }
    else { v = (r() < 0.25 ? 40 + r() * 110 : 10 + r() * 22); }
    max = burst ? 1600 + r() * 2200 : v * (1.6 + r());
    out.push({ t, vedba: Math.round(v), max: Math.round(max), active: Math.min(1, v / 400), bursts: burst, pitch, roll: 0, hr: null, batt: Math.round(92 - ((t - start) / (days * 864e5)) * 21), clipped: max > 3900, origin: 'simulated', w: stepS });
  }
  return out;
}

export function fmtMin(m) {
  if (m === null || m === undefined) return '–';
  m = Math.round(m);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
