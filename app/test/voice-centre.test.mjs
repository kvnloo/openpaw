// node --test app/test/
// Field page Voice row: the "heard" line under the voice text (the last phrase the mic caught) kept
// a reserved, empty 20 px line even with the mic off, so the text block sat 10.8 px above the mic's
// centre with 11 px of card above it and 32.6 px below (factory dream-r80, real Chromium at
// 320/360/390/1440). The line now takes space only while the mic is listening or once it holds a
// phrase, so the idle text is centred on the mic and nothing jumps when a phrase arrives mid-walk.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = readFileSync(join(root, 'app/field.html'), 'utf8');
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>')).replace(/\s+/g, ' ');

// Declarations of every rule whose selector list contains sel exactly.
function rulesFor(sel) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const sels = m[1].split(',').map(s => s.trim());
    if (sels.includes(sel)) out.push(m[2]);
  }
  return out.join(';');
}

test('heard line takes no space while the mic is off and empty', () => {
  assert.match(rulesFor('.voice .heard'), /display\s*:\s*none/);
});

test('heard line shows while listening and whenever it holds a phrase', () => {
  assert.match(rulesFor('.voice:has(.mic[aria-pressed="true"]) .heard'), /display\s*:\s*block/);
  assert.match(rulesFor('.voice .heard:not(:empty)'), /display\s*:\s*block/);
});
