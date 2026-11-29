// After a log, Track's "Water logged · 1 cup  Undo" toast sits fixed near the bottom of the
// screen for 4 s. On phones it lands over a row of tiles (Medication / Visitors at 320 and
// 390 px), and while it was shown it took every tap on that area, so a second log of a tile
// under it did nothing. The toast box now lets taps through; only its Undo button takes them.
// Real-browser check: rounds/dream-r91/toast-probe.mjs (factory folder), 320 / 390 / 1440 px.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../track.html', import.meta.url), 'utf8');
const rule = (sel) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (html.match(new RegExp(`(?:^|[\\s}])${esc}\\s*\\{([^}]*)\\}`, 'm')) || [])[1] || '';
};

test('the shown toast lets taps through to the tiles under it', () => {
  const on = rule('.toast.on');
  assert.ok(on, '.toast.on rule exists');
  assert.doesNotMatch(on, /pointer-events:\s*auto/);
  assert.match(rule('.toast'), /pointer-events:\s*none/);
});

test('the Undo button in the shown toast still takes taps', () => {
  assert.match(rule('.toast.on button'), /pointer-events:\s*auto/);
});

test('a hidden toast Undo button takes no taps', () => {
  assert.doesNotMatch(rule('.toast button'), /pointer-events:\s*auto/);
});
