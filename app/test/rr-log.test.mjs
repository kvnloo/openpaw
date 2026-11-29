// Drift check: the sketch writes the chest strap's RR records into the collar's log.
// The callback only queues the parsed notification; loop() feeds openpaw_rr_feed and
// writes each closed record (flash is never written from a BLE callback). The host tests
// (firmware/test/test_core.c, test_flog.c) cover the queue, the feed and the seq stamping.
// node --test app/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ino = readFileSync(new URL('../../firmware/openpaw-collar/openpaw-collar.ino', import.meta.url), 'utf8');
const power = readFileSync(new URL('../../docs/POWER.md', import.meta.url), 'utf8');
const collar = readFileSync(new URL('../../docs/COLLAR.md', import.meta.url), 'utf8');
const verify = readFileSync(new URL('../../.claude/commands/verify-collar.md', import.meta.url), 'utf8');
const fn = (name) => {
  const i = ino.indexOf(name);
  assert.ok(i >= 0, `${name} missing`);
  return ino.slice(i, ino.indexOf('\n}\n', i) + 2);
};

test('the strap callback queues the notification and writes nothing to the log', () => {
  const cb = fn('static void hrm_notify_cb');
  assert.match(cb, /openpaw_hrmq_push\(&g_hrmq, &m\)/);
  assert.doesNotMatch(cb, /log_put|flog_put|rr_feed/);
});

test('loop() drains the queue into openpaw_rr_feed with the open epoch and logs every record', () => {
  const loop = fn('void loop()');
  assert.match(loop, /rr_update\(\)/);
  const up = fn('static void rr_update');
  assert.match(up, /openpaw_hrmq_pop\(&g_hrmq,/);
  assert.match(up, /openpaw_rr_feed\(&g_rr, &m, g_core\.seq,/);
  assert.match(up, /if \(gap\)[^;]*openpaw_rr_break\(&g_rr,/);
  assert.match(up, /log_put_rr\(/);
});

test('RR records go to the flash log or the RAM ring, stamped by the core', () => {
  const put = fn('static void log_put_rr');
  assert.match(put, /openpaw_flog_put_rr\(&g_flog,/);
  assert.match(put, /openpaw_ring_put_rr\(&g_ring, [^,]+, g_core\.seq\)/);
});

test('a strap drop, forget or new pair closes the series', () => {
  const su = fn('static void strap_update');
  const breaks = su.match(/rr_close\(\)/g) || [];
  assert.ok(breaks.length >= 2, `rr_close calls in strap_update: ${breaks.length}`);
  assert.match(fn('static void rr_close'), /openpaw_rr_break\(&g_rr,/);
});

test('docs say what RR logging costs in storage and that it is not run on hardware yet', () => {
  assert.match(power, /RR records/);
  assert.match(power, /2\.3 days/);
  assert.match(collar, /beat-to-beat/i);
  assert.doesNotMatch(verify, /firmware that logs them is not released yet/);
  assert.match(verify, /epoch open when the record was written/);
});
