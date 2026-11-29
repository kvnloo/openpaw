// After connect, the app says when the collar runs older firmware than the newest release and names
// the exact .uf2 for that board, so nobody has to work out which file or version they need.
// node --test app/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firmwareNotice, LATEST_FIRMWARE, FIRMWARE_RELEASE_URL, BOARDS } from '../openpaw-ble.js';

const ino = readFileSync(new URL('../../firmware/openpaw-collar/openpaw-collar.ino', import.meta.url), 'utf8');
const guide = readFileSync(new URL('../../docs/COLLAR.md', import.meta.url), 'utf8');
const wf = readFileSync(new URL('../../.github/workflows/collar-firmware.yml', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('older firmware gets a notice naming both versions and the T1000-E file', () => {
  const n = firmwareNotice('0.4.0', 't1000-e');
  assert.ok(n, 'a notice for 0.4.0');
  assert.equal(n.file, 'openpaw-collar-t1000-e.uf2');
  assert.equal(n.page, FIRMWARE_RELEASE_URL);
  assert.match(n.text, /0\.4\.0/);
  assert.match(n.text, new RegExp(LATEST_FIRMWARE.replace(/\./g, '\\.')));
});

test('older firmware on the XIAO names the XIAO file', () => {
  assert.equal(firmwareNotice('0.3.0', 'xiao-nrf52840-sense').file, 'openpaw-collar-xiao-nrf52840-sense.uf2');
});

test('versions compare by number, not as text (0.10.0 is newer than 0.5.0)', () => {
  assert.equal(firmwareNotice('0.10.0', 't1000-e'), null);
  assert.ok(firmwareNotice('0.4.9', 't1000-e'));
});

test('the newest or a newer version gets no notice', () => {
  assert.equal(firmwareNotice(LATEST_FIRMWARE, 't1000-e'), null);
  assert.equal(firmwareNotice('1.0.0', 'xiao-nrf52840-sense'), null);
});

test('an unknown or unreadable version gets no notice (no guessing)', () => {
  for (const v of [null, '', 'unknown', 'v-dev']) assert.equal(firmwareNotice(v, 't1000-e'), null, String(v));
});

test('an unknown board still gets the notice, without a made-up file name', () => {
  const n = firmwareNotice('0.4.0', 'unknown-9');
  assert.ok(n);
  assert.equal(n.file, null);
  assert.doesNotMatch(n.text, /\.uf2/);
});

test('drift: the app\'s newest version is the firmware\'s own version and the guide\'s release', () => {
  const fw = ino.match(/#define OPENPAW_FW_VERSION "([^"]+)"/)[1];
  assert.equal(LATEST_FIRMWARE, fw);
  assert.equal(FIRMWARE_RELEASE_URL, `https://github.com/kvnloo/openpaw/releases/tag/collar-v${fw}`);
  assert.ok(guide.includes(FIRMWARE_RELEASE_URL), 'COLLAR.md links the same release');
});

test('drift: every board file the notice names is one the release builds and the guide lists', () => {
  assert.match(wf, /-o "openpaw-collar-\$\{\{ matrix\.board \}\}\.uf2"/);
  for (const board of Object.values(BOARDS)) {
    assert.match(wf, new RegExp(`\\b${board}\\b`), `release matrix builds ${board}`);
    assert.ok(guide.includes(`openpaw-collar-${board}.uf2`), `guide lists ${board}`);
  }
});

test('the app has a hidden notice slot in Device & data that connect fills', () => {
  assert.match(html, /<p class="note" id="fwNotice"[^>]*\bhidden\b/);
  assert.match(html, /firmwareNotice\(info\.firmware, st\.board\)/);
});
