import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { findPatterns, demoHistory, APP_PERMS, DEFAULT_MAX_Q, ENGINE_VERSION } from '../patterns.js';

// One Benjamini-Hochberg family per target (separate-class FDR, Efron 2008): real patterns found for
// one question (episodes) must not loosen the cut a different question (episode intensity) is judged at.
// Measured on simulated histories (factory climb r92): confirm seeds 1000-1399, recall 0.887 -> 0.894,
// false findings 66 -> 51.
const run = (seed) => findPatterns(demoHistory({ days: 90, seed }), { perms: APP_PERMS });
const assoc = (r, target, factor, lag) => r.findings.find((f) => f.kind === 'association' && f.target === target && f.factor === factor && (lag === undefined || f.lag === lag));

test('cut and engine version: q < 0.05 per target, openpaw-patterns/0.4', () => {
  assert.equal(DEFAULT_MAX_Q, 0.05);
  assert.equal(ENGINE_VERSION, 'openpaw-patterns/0.4');
});

test('a chance link to episode intensity (no planted effect) is not reported', () => {
  // simulated seed 411: intensity is a random 1-5 per episode, so play -> next-day intensity is chance
  assert.equal(assoc(run(411), 'episode_intensity', 'play', 1), undefined);
  // simulated seed 478: walk -> same-day intensity, also chance
  assert.equal(assoc(run(478), 'episode_intensity', 'walk', 0), undefined);
});

test('the planted sleep -> next-day episodes effect is found where one shared family missed it', () => {
  for (const seed of [497, 507]) {
    const f = assoc(run(seed), 'episodes', 'sleep', 1);
    assert.ok(f, `seed ${seed}: sleep -> next-day episodes`);
    assert.ok(f.rho < 0 && f.q < DEFAULT_MAX_Q);
  }
});

test('the Track method note says the correction is per question', async () => {
  const src = await readFile(new URL('../track.js', import.meta.url), 'utf8');
  const method = src.split('\n').find((l) => l.includes("$('#method')"));
  assert.match(method, /separately for each thing it tries to explain/i);
});
