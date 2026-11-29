// node --test app/test/
// Track prints a number next to a tracker's unit in four places: the tile's empty line, the tile's
// logged line, a Today list row and the "logged" toast. The unit used to be printed as stored,
// so tiles read "0 dose today", "2 dose", "1 cups", "1 people". unitText(unit, n) makes the noun
// agree with the number; custom units keep the quick-chip rule (drop a final "s" at 1) and
// abbreviations such as "min" never change.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { TEMPLATES } from '../patterns.js';
import { emptyLine, unitText } from '../tile-meta.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const byId = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));

test('built-in units agree with the number', () => {
  assert.equal(unitText('dose', 1), 'dose');
  assert.equal(unitText('dose', 2), 'doses');
  assert.equal(unitText('dose', 0), 'doses');
  assert.equal(unitText('cups', 1), 'cup');
  assert.equal(unitText('cups', 1.5), 'cups');
  assert.equal(unitText('treats', 1), 'treat');
  assert.equal(unitText('people', 1), 'person');
  assert.equal(unitText('people', 4), 'people');
  assert.equal(unitText('min', 1), 'min');
});

test('custom units: final s dropped at 1 (quick-chip rule), nothing else guessed', () => {
  assert.equal(unitText('laps', 1), 'lap');
  assert.equal(unitText('laps', 3), 'laps');
  assert.equal(unitText('mg', 1), 'mg');
  assert.equal(unitText('glass', 1), 'glass');
  assert.equal(unitText(null, 1), '');
});

test('empty tile lines use the plural at zero', () => {
  assert.equal(emptyLine(byId.medication), '0 doses today');
  assert.equal(emptyLine(byId.visitors), '0 people today');
});

test('track.js prints tile lines, Today rows and the toast through unitText()', () => {
  const js = readFileSync(join(root, 'app/track.js'), 'utf8');
  assert.match(js, /import \{[^}]*unitText[^}]*\} from '\.\/tile-meta\.js'/);
  assert.doesNotMatch(js, /\$\{fmt\(tot\.v\)\} \$\{t\.unit/, 'tile logged line prints the raw unit');
  assert.doesNotMatch(js, /fmt\(value\)\}\$\{t\.unit \? ' ' \+ t\.unit/, 'toast prints the raw unit');
  assert.doesNotMatch(js, /p\.unit \? ' ' \+ p\.unit/, 'Today row prints the raw unit');
});
