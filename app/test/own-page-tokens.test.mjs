// The "Save as a page" export (app/own-page.js, same CSS as demo/render_timeline.py) is what an owner
// sends to a vet or trainer, so it should read as OpenPaw: the collar page's colour tokens and type,
// not a second palette. Variable names differ (--fg/--muted/--accent/--panel), so map them.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CSS } from '../timeline-css.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const vars = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map((m) => [m[1], m[2].trim()]));
const appRoot = vars(readFileSync(join(ROOT, 'app', 'index.html'), 'utf8').match(/:root\s*\{([^}]*)\}/)[1]);
const own = CSS.match(/:root\{([^}]*)\}/)[1];
const ownVars = vars(own);

test('own page colour tokens are the collar page tokens', () => {
  const map = { '--bg': '--bg', '--panel': '--bg2', '--panel2': '--bg3', '--line': '--line', '--fg': '--ink',
    '--muted': '--mute', '--accent': '--gold', '--warm': '--warm' };
  for (const [o, a] of Object.entries(map)) assert.equal(ownVars[o]?.toLowerCase(), appRoot[a].toLowerCase(), `${o} should be ${a}`);
});

test('own page body and headings use the house type', () => {
  assert.match(own, new RegExp(`font-family:${appRoot['--sans'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), 'body font = --sans');
  const h1 = CSS.match(/(?:^|[}\n])h1\{([^}]*)\}/)[1];
  assert.match(h1, /font-family:"Fraunces","Iowan Old Style",Georgia,serif/);
  assert.match(h1, /font-weight:600/);
});

test('no teal/green leftovers from the old palette', () => {
  for (const hex of ['#223036', '#15231d', '#37553d', '#ccefc7', '#1b3425', '#122026', '#14221b', '#e0f5d8', '#52695c', '#15291f', '#425354', '#dbece3', '#c1cfc6', '#d7e1dc', '#bfd1c4', '#687b75', '#a3dcab'])
    assert.ok(!CSS.toLowerCase().includes(hex), `${hex} still in the timeline CSS`);
});
