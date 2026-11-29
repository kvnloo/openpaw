// One tap to the right firmware file: the release page lists six assets (two .uf2, two -dfu.zip,
// two checksum files) and only the .uf2 works with drag and drop. The guide, the app's update
// notice and the landing page link the board's .uf2 itself and only ever name files that exist.
// node --test app/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firmwareNotice, firmwareFileUrl, LATEST_FIRMWARE, FIRMWARE_RELEASE_URL, BOARDS } from '../openpaw-ble.js';

const guide = readFileSync(new URL('../../docs/COLLAR.md', import.meta.url), 'utf8');
const site = readFileSync(new URL('../../site/index.html', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const DL = `https://github.com/kvnloo/openpaw/releases/download/collar-v${LATEST_FIRMWARE}/`;

test('each board has a direct download URL for its .uf2 in the newest release', () => {
  assert.equal(firmwareFileUrl('t1000-e'), `${DL}openpaw-collar-t1000-e.uf2`);
  assert.equal(firmwareFileUrl('xiao-nrf52840-sense'), `${DL}openpaw-collar-xiao-nrf52840-sense.uf2`);
});

test('an unknown board gets no made-up download URL', () => {
  assert.equal(firmwareFileUrl('unknown-9'), null);
  assert.equal(firmwareFileUrl(undefined), null);
});

test('the update notice links the file itself when the board is known, and keeps the release page', () => {
  const n = firmwareNotice('0.4.0', 't1000-e');
  assert.equal(n.href, `${DL}openpaw-collar-t1000-e.uf2`);
  assert.equal(n.page, FIRMWARE_RELEASE_URL);
  assert.doesNotMatch(n.text, /from the release page/);
});

test('the update notice falls back to the release page for an unknown board', () => {
  const n = firmwareNotice('0.4.0', 'unknown-9');
  assert.equal(n.href, FIRMWARE_RELEASE_URL);
});

test('the app renders a download link for the file, not only a release-page link', () => {
  assert.match(html, /name\.href = n\.href; name\.setAttribute\('download', n\.file\)/);
  assert.match(html, /a\.href = n\.file \? n\.page : n\.href/);
});

test('guide step 2 links each board\'s .uf2 directly', () => {
  for (const board of Object.values(BOARDS)) {
    assert.ok(guide.includes(`(${DL}openpaw-collar-${board}.uf2)`), `guide links ${board} file`);
  }
});

test('the landing page names only .uf2 files a release builds, and links the T1000-E file', () => {
  const real = new Set(Object.values(BOARDS).map((b) => `openpaw-collar-${b}.uf2`));
  for (const name of site.match(/openpaw-collar[\w.-]*\.uf2/g) || []) assert.ok(real.has(name), `site names ${name}`);
  assert.ok(site.includes(`${DL}openpaw-collar-t1000-e.uf2`), 'site links the T1000-E file');
});

test('the landing page keeps the file name on one line (it broke at a hyphen at 1440)', () => {
  const a = site.match(/<a [^>]*href="[^"]*openpaw-collar-t1000-e\.uf2"[^>]*>/)[0];
  assert.match(a, /white-space:\s*nowrap/);
});
