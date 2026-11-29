// Track's intro promised patterns "once there are two weeks of days", while the Patterns tab says
// "Patterns need at least 14 logged days" and findPatterns() needs 14 days with entries (minDays).
// Two weeks of calendar time is not the same as 14 logged days, so the intro now states the same
// number and unit as the tab and the code.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../track.html', import.meta.url), 'utf8');
const patterns = readFileSync(new URL('../patterns.js', import.meta.url), 'utf8');
const lede = (html.match(/<p class="lede">([\s\S]*?)<\/p>/) || [])[1] || '';
const minDays = Number((patterns.match(/minDays = (\d+)/) || [])[1]);

const plain = lede.replace(/&nbsp;/g, ' ');

test('the intro states the logged-day count findPatterns needs', () => {
  assert.equal(minDays, 14);
  assert.ok(plain.includes(`${minDays} logged days`), `lede: ${lede}`);
});

test('the count never wraps away from its unit (1440 broke the line after "14")', () => {
  assert.ok(lede.includes(`${minDays}&nbsp;logged`), `lede: ${lede}`);
});

test('the intro no longer says "two weeks of days"', () => {
  assert.ok(!/two weeks of days/.test(lede), `lede: ${lede}`);
});
