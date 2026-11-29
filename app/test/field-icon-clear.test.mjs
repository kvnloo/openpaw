// node --test app/test/
// Field page action pad on narrow phones: each button's icon is absolutely positioned in the top
// right corner, so on phones up to 360 px wide the small upper-case label ran under it ("STARTS AN
// EPISODE · ASKS DISTANCE" into the eye at 320 px; "MARK & REWARD", "BARK · LUNGE", "CREATE
// DISTANCE" too). Factory climb-r72/r77 measured 2309 px^2 of text-over-icon in real Chromium at
// 300-360 px. The label now reserves the icon's column (plus a 4 px gap), so it wraps first; below
// 340 px the label tracking tightens and below 310 px the icon shrinks, so the reserved column does
// not push a second label line into a row whose name already wraps (no taller pad at 300-360 px).
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = readFileSync(join(root, 'app/field.html'), 'utf8');
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));

// Rules in a CSS chunk, last declaration wins like the browser.
function decl(chunk, sel, prop) {
  const re = new RegExp('(?:^|[\\s{}])' + sel.replace(/[.]/g, '\\.') + '\\s*\\{([^}]*)\\}', 'g');
  let v = null, m;
  while ((m = re.exec(chunk))) {
    const d = m[1].match(new RegExp('(?:^|;|\\s)' + prop + '\\s*:\\s*([^;]+)'));
    if (d) v = d[1].trim();
  }
  return v;
}
// Body of the first @media block whose query matches q (balanced braces).
function media(q) {
  const i = css.search(new RegExp('@media\\s*\\(\\s*' + q.replace(/[()]/g, '\\$&') + '\\s*\\)\\s*\\{'));
  if (i < 0) return null;
  let j = css.indexOf('{', i) + 1, depth = 1; const s = j;
  for (; j < css.length && depth; j++) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; }
  return css.slice(s, j - 1);
}
const top = css.slice(0, css.indexOf('@media'));
const n = v => Number(String(v).match(/([\d.]+)px/)[1]);
const padRight = v => { const p = String(v).trim().split(/\s+/).map(x => Number(x.replace('px', ''))); return p.length === 1 ? p[0] : p[1]; };
const btnPad = () => padRight(decl(top, '.act', 'padding'));

test('the action-button label reserves the icon column plus a 4 px gap', () => {
  const need = n(decl(top, '.act svg', 'right')) + n(decl(top, '.act svg', 'width')) + 4 - btnPad();
  const got = decl(top, '.act .micro', 'padding-right');
  assert.ok(got, '.act .micro has no padding-right');
  assert.ok(n(got) >= need, `.act .micro padding-right ${got}, needs >= ${need}px`);
});

test('below 310 px the smaller icon and the label reserve still clear each other', () => {
  const m = media('max-width:309px');
  assert.ok(m, 'no @media (max-width:309px) block');
  const w = decl(m, '.act svg', 'width'), r = decl(m, '.act svg', 'right'), pr = decl(m, '.act .micro', 'padding-right');
  assert.ok(w && r && pr, 'narrow block sets .act svg width/right and .act .micro padding-right');
  assert.ok(n(w) < n(decl(top, '.act svg', 'width')), 'icon is smaller below 310 px');
  assert.ok(n(w) >= 16, 'icon stays >= 16 px');
  assert.ok(n(pr) >= n(r) + n(w) + 4 - btnPad(), `narrow padding-right ${pr} too small`);
});

test('the bold button name keeps the full width (it sits below the icon)', () => {
  assert.equal(decl(top, '.act b', 'padding-right'), null);
});

test('a wrapped action label never strands the middle dot at a line end', () => {
  const pad = html.slice(html.indexOf('<section class="pad"'), html.indexOf('</section>', html.indexOf('<section class="pad"')));
  const labels = [...pad.matchAll(/<span class="micro">([^<]*)<\/span>/g)].map(x => x[1]);
  assert.equal(labels.length, 5);
  for (const l of labels.filter(l => l.includes('·'))) assert.ok(!/ ·/.test(l) && /&nbsp;·/.test(l), `"${l}" needs &nbsp; before ·`);
});
