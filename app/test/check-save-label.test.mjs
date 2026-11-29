// node --test app/test/
// Field session check: the gold save button says what it will log. With no sign tapped it logs
// "no stop signs" (sessionAdvice([])), so its label says so instead of a bare "Log check" (dream-r94).
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSaveLabel, SESSION_SIGNS } from '../session-check.js';

const here = new URL('.', import.meta.url);

test('label names what a tap logs: none -> no stop signs; n -> n signs, singular at 1', () => {
  assert.equal(checkSaveLabel([]), 'Log: no stop signs');
  assert.equal(checkSaveLabel(['pacing']), 'Log 1 sign');
  assert.equal(checkSaveLabel(['pacing', 'panting']), 'Log 2 signs');
  assert.equal(checkSaveLabel(SESSION_SIGNS), `Log ${SESSION_SIGNS.length} signs`);
});

test('field page starts with the no-sign label and keeps it in step with the chips', () => {
  const html = readFileSync(new URL('../field.html', here), 'utf8');
  assert.match(html, /id="checkSave">Log: no stop signs</);
  const js = readFileSync(new URL('../field.js', here), 'utf8');
  assert.match(js, /checkSaveLabel/);
  // chip toggle and the reset after saving both refresh the label
  assert.ok((js.match(/syncCheckLabel\(\)/g) || []).length >= 2, 'label refreshed on toggle and after save');
});
