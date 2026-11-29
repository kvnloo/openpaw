// Device & data: with nothing stored, "Clear stored data" was the only enabled (bright) button in
// the card, so the one control that looked ready to use was the destructive one, and it opened a
// confirm dialog to delete zero events. It now starts disabled and follows the stored count, like
// Export and Save as a page.
// Real-browser check: rounds/dream-r76/clear-probe.mjs (factory folder).
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('Clear stored data starts disabled', () => {
  const tag = (html.match(/<button[^>]*id="btnClear"[^>]*>/) || [''])[0];
  assert.ok(tag, 'btnClear exists');
  assert.match(tag, /\sdisabled[\s>]/);
});

test('refreshStats enables Clear only when events are stored', () => {
  const body = (html.match(/async function refreshStats\(\) \{([\s\S]*?)\n\}/) || [])[1] || '';
  assert.match(body, /\$\('btnClear'\)\.disabled\s*=\s*n\s*===\s*0/);
});
