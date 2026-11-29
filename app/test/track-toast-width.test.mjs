// Track's "Water logged · 1 cup  Undo" toast is a fixed box at left:50%. A fixed box with
// auto width shrinks to fit the space right of its left edge, so on a 320-390 px phone it
// was half the screen wide and the message wrapped as "Water logged / · 1 cup", the second
// line starting with "·". The toast now sizes to its content, capped at the screen width
// minus a 16 px margin each side, so short messages stay on one line and long tracker names
// still wrap inside the screen.
// Real-browser check: rounds/dream-r99/toast-width.mjs (factory folder), 320 / 390 / 1440 px.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../track.html', import.meta.url), 'utf8');
const rule = (sel) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (html.match(new RegExp(`(?:^|[\\s}])${esc}\\s*\\{([^}]*)\\}`, 'm')) || [])[1] || '';
};

test('the toast sizes to its message, not to half the screen', () => {
  assert.match(rule('.toast'), /(?:^|[;\s])width:\s*max-content/);
});

test('a long toast message stays inside the screen', () => {
  assert.match(rule('.toast'), /max-width:\s*calc\(100vw\s*-\s*32px\)/);
});
