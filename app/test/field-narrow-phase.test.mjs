// node --test app/test/
// Field page on the narrowest phones (< 360 px): the phase title "Trigger in view" needs about
// 182 px at 28 px, but beside the 44 px timer the phase box is only 146 px wide at 320 px and
// 166 px at 340 px, so the title wrapped to a second line on the first mark and the action pad
// dropped 29 px (and at 320 px the Reaction sub-line needed 3 lines). Factory climb-r68
// measured title/timer pairs in real Chromium; 25 px / 34 px keeps every phase within the
// one-title-line + two-sub-line reserve at 320-359 px, so the pad stays put between taps.
// 360 px and wider are untouched. The timer stays >= 32 px so it can be read at a glance.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = readFileSync(join(root, 'app/field.html'), 'utf8');
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));

function mediaBlocks() {
  const out = [];
  const re = /@media \(max-width:\s*(\d+)px\)\s*\{/g;
  let m;
  while ((m = re.exec(css))) {
    let depth = 1, i = re.lastIndex;
    while (depth && i < css.length) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++; }
    out.push({ max: Number(m[1]), body: css.slice(re.lastIndex, i - 1) });
  }
  return out;
}

const narrow = () => mediaBlocks().filter(b => b.max === 359);
const size = (body, sel) => {
  const r = body.match(new RegExp('(?:^|[\\s}])' + sel.replace('.', '\\.') + '\\s*\\{([^}]*)\\}'));
  const f = r && r[1].match(/font-size\s*:\s*([\d.]+)px/);
  return f ? Number(f[1]) : null;
};

test('below 360 px the phase title is 25 px and the timer 34 px', () => {
  const blocks = narrow();
  assert.ok(blocks.length, 'no @media (max-width:359px) block in field.html');
  const body = blocks.map(b => b.body).join('\n');
  assert.equal(size(body, '.phase'), 25, 'phase title size below 360 px');
  assert.equal(size(body, '.timer'), 34, 'timer size below 360 px');
});

test('the narrow sizes stay glanceable and inside the phone reserve', () => {
  const body = narrow().map(b => b.body).join('\n');
  const t = size(body, '.phase'), m = size(body, '.timer');
  assert.ok(t >= 22 && t < 28, `title ${t} px`);
  assert.ok(m >= 32 && m < 44, `timer ${m} px`);
  // r64 reserve is 28*1.05 + 4 + 2*14*1.3 = 69.8 px; a one-line 25 px title + two sub-lines fits.
  assert.ok(t * 1.05 + 4 + 2 * 14 * 1.3 <= 69.8 + 0.01);
  assert.doesNotMatch(body, /min-height|\.phase small/, 'only the two sizes change below 360 px');
});
