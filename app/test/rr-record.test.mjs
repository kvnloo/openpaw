// RR-interval records from a chest strap read by the collar (version byte 3, written by
// openpaw_rr_feed / openpaw_rr_break in firmware/openpaw-collar/openpaw_core.h).
// node --test app/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeRecord, decodeChunk, hexToBytes, RECORD_SIZE, RR_VERSION } from '../openpaw-ble.js';

const golden = JSON.parse(readFileSync(new URL('./golden.json', import.meta.url)));
const g = golden.find((x) => x.name === 'rr');

test('decodes the golden RR record produced by the C core', () => {
  assert.ok(g, 'golden.json has an rr packet (firmware/test/test_core.c writes it)');
  assert.equal(RR_VERSION, 3);
  const r = decodeRecord(hexToBytes(g.hex));
  assert.equal(r.rr, true);
  assert.equal(r.version, 3);
  assert.equal(r.seq, g.seq);
  assert.equal(r.brk, g.brk);
  assert.deepEqual(r.rr_1024, g.rr_1024, 'only the used slots, in order');
  assert.deepEqual(r.rr_ms, g.rr_1024.map((x) => Math.round((x * 1000) / 1024)), 'milliseconds, rounded');
});

test('a count over 7 is not an RR record the app can trust', () => {
  const b = hexToBytes(g.hex);
  b[1] = 0x08;
  assert.throws(() => decodeRecord(b), /rr/i);
});

test('a dump chunk keeps RR records apart from epochs and anchors', () => {
  const rest = hexToBytes(golden.find((x) => x.name === 'rest').hex);
  const anc = hexToBytes(golden.find((x) => x.name === 'anchor').hex);
  const rr = hexToBytes(g.hex);
  const buf = new Uint8Array(RECORD_SIZE * 4);
  buf.set(rest, 0); buf.set(rr, RECORD_SIZE); buf.set(anc, 2 * RECORD_SIZE); buf.set(rest, 3 * RECORD_SIZE);
  const { records, anchors, rr: beats, done } = decodeChunk(buf);
  assert.equal(records.length, 2);
  assert.ok(records.every((r) => !r.rr && !r.anchor), 'epoch list holds epochs only');
  assert.equal(anchors.length, 1);
  assert.equal(beats.length, 1);
  assert.deepEqual(beats[0].rr_1024, g.rr_1024);
  assert.equal(done, false);
});
