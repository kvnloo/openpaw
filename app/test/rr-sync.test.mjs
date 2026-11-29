// Chest-strap RR records downloaded from the collar's log become stored, exportable
// OpenPaw events (physiology.rr_intervals), dated by the epoch they belong to.
// node --test app/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeRecord, hexToBytes, rrToEvents, ALGORITHM_VERSION } from '../openpaw-ble.js';

const golden = JSON.parse(readFileSync(new URL('./golden.json', import.meta.url)));
const g = golden.find((x) => x.name === 'rr');
const opts = (dated) => ({ dogId: 'synthetic-dog', deviceId: 'OpenPaw-T1', dated, firmwareVersion: '0.5.0' });
const rrRec = (seq, rr_1024, brk = false) => ({ rr: true, version: 3, seq, brk, rr_1024, rr_ms: rr_1024.map((x) => Math.round((x * 1000) / 1024)) });
// dateBacklog's output shape: one entry per dated epoch record
const datedEpoch = (seq, timestamp) => ({ rec: { seq, uptime_s: seq * 5 }, timestamp, boot_seq: 0 });

test('an RR record becomes one physiology.rr_intervals event at the time of its epoch', () => {
  const r = decodeRecord(hexToBytes(g.hex));
  const { events, undated } = rrToEvents([r], opts([datedEpoch(g.seq, '2026-01-01T00:10:00.000Z')]));
  assert.equal(undated.length, 0);
  assert.equal(events.length, 1);
  const e = events[0];
  assert.equal(e.schema_version, '0.1');
  assert.equal(e.event_type, 'measurement');
  assert.equal(e.dog_id, 'synthetic-dog');
  assert.equal(e.timestamp, '2026-01-01T00:10:00.000Z');
  assert.equal(e.payload.metric, 'physiology.rr_intervals');
  assert.equal(e.payload.unit, 'ms');
  assert.deepEqual(e.payload.value, r.rr_ms);
  assert.equal(e.payload.series_break, true, 'the series broke before the first beat');
  assert.equal(e.provenance.origin, 'sensor');
  assert.equal(e.provenance.source_id, 'OpenPaw-T1');
  assert.equal(e.provenance.device_seq, g.seq);
  assert.equal(e.provenance.algorithm_version, ALGORITHM_VERSION);
  assert.equal(e.provenance.firmware_version, '0.5.0');
});

test('an RR record whose epoch has no date is returned undated and makes no event', () => {
  const { events, undated } = rrToEvents([rrRec(5, [900]), rrRec(6, [910])], opts([datedEpoch(5, '2026-01-01T00:00:25.000Z')]));
  assert.equal(events.length, 1);
  assert.equal(events[0].provenance.device_seq, 5);
  assert.deepEqual(undated.map((r) => r.seq), [6]);
});

test('event ids depend on the record, not on where the download started', () => {
  const a = rrRec(10, [800, 810, 820, 830, 840, 850, 860]);
  const b = rrRec(10, [870, 880]);
  const dated = [datedEpoch(10, '2026-01-01T00:00:50.000Z')];
  const first = rrToEvents([a, b], opts(dated)).events.map((e) => e.event_id);
  const resumed = rrToEvents([b], opts(dated)).events.map((e) => e.event_id);
  assert.notEqual(first[0], first[1], 'two records in one epoch get two ids');
  assert.equal(resumed[0], first[1], 'the same record downloaded again overwrites, not duplicates');
  assert.ok(first.every((id) => !id.endsWith(':physiology.rr_intervals')), 'never collides with an epoch metric id');
});

test('the app stores RR records from a backlog download', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /pendingSync\.rr\.push\(/, 'log chunks keep their RR records');
  assert.match(html, /rrToEvents\(/, 'finishAnchoredSync turns them into events');
});
