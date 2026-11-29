// OpenPaw collar protocol: decode BLE records and turn them into OpenPaw events.
// Shared by the browser app (app/index.html) and node tests (app/test/).
// Wire format is defined in firmware/openpaw-collar/openpaw_core.h (openpaw_encode).
// SPDX-License-Identifier: GPL-3.0-only

export const RECORD_SIZE = 20;
const uuid = (n) => `c0de000${n}-0be4-4f3a-9c1e-6f70656e7061`;
export const UUIDS = {
  service: uuid(1),
  live: uuid(2),
  log: uuid(3),
  control: uuid(4),
  status: uuid(5),
};
// LOWRATE: still mode, 10 Hz. NOSAMPLE: the IMU was not read this epoch (no movement or posture values).
export const FLAGS = { HR_VALID: 1, CHARGING: 2, CLIPPED: 4, GAP: 8, LOWRATE: 16, NOSAMPLE: 32 };
export const BOARDS = { 1: 'xiao-nrf52840-sense', 2: 't1000-e' };
export const ALGORITHM_VERSION = 'openpaw-collar-core/1';

function view(bytes) {
  if (bytes instanceof DataView) return bytes;
  if (bytes instanceof ArrayBuffer) return new DataView(bytes);
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

export const ANCHOR_VERSION = 2;
export const RR_VERSION = 3;
export const RR_PER_RECORD = 7;

// One 20-byte record -> object, or null for the end-of-dump marker (version 0xFF).
// Version 2 is a time anchor (openpaw_anchor_t): {anchor: true, seq, uptime_s, unix_s, boot_seq}.
// Version 3 holds up to 7 chest-strap RR intervals (openpaw_rr_rec_t): {rr: true, seq, brk,
// rr_1024, rr_ms}; seq = the epoch open at its first beat (or, if that epoch was already
// stored when the record closed, the epoch open then), brk = the series broke before it.
export function decodeRecord(bytes, offset = 0) {
  const v = view(bytes);
  const version = v.getUint8(offset);
  if (version === 0xff) return null;
  if (version === ANCHOR_VERSION) {
    return {
      anchor: true,
      version,
      seq: v.getUint32(offset + 2, true),
      uptime_s: v.getUint32(offset + 6, true),
      unix_s: v.getUint32(offset + 10, true),
      boot_seq: v.getUint32(offset + 14, true),
    };
  }
  if (version === RR_VERSION) {
    const b1 = v.getUint8(offset + 1);
    const n = b1 & 0x7f;
    if (n === 0 || n > RR_PER_RECORD) throw new Error(`rr record with ${n} beats (1-${RR_PER_RECORD} allowed)`);
    const rr_1024 = Array.from({ length: n }, (_, i) => v.getUint16(offset + 6 + 2 * i, true));
    return {
      rr: true,
      version,
      seq: v.getUint32(offset + 2, true),
      brk: Boolean(b1 & 0x80),
      rr_1024,
      rr_ms: rr_1024.map((x) => Math.round((x * 1000) / 1024)),
    };
  }
  if (version !== 1) throw new Error(`unsupported record version ${version}`);
  const flags = v.getUint8(offset + 1);
  const noSample = Boolean(flags & FLAGS.NOSAMPLE);
  const m = (x) => (noSample ? null : x);  // a no-sample epoch has no movement or posture values
  return {
    version,
    flags,
    seq: v.getUint32(offset + 2, true),
    uptime_s: v.getUint32(offset + 6, true),
    vedba_mean_mg: m(v.getUint16(offset + 10, true)),
    vedba_max_mg: m(v.getUint16(offset + 12, true)),
    active_frac: m(v.getUint8(offset + 14)),
    pitch_deg: m(v.getInt8(offset + 15)),
    roll_deg: m(v.getInt8(offset + 16) * 2),
    bursts: m(v.getUint8(offset + 17)),
    hr_bpm: v.getUint8(offset + 18),
    battery_pct: v.getUint8(offset + 19),
    clipped: Boolean(flags & FLAGS.CLIPPED),
    gap: Boolean(flags & FLAGS.GAP),
    low_rate: Boolean(flags & FLAGS.LOWRATE),
    no_sample: noSample,
  };
}

// A log notification carries N whole records. Returns {records, anchors, rr, done}.
export function decodeChunk(bytes) {
  const v = view(bytes);
  if (v.byteLength % RECORD_SIZE !== 0) throw new Error(`chunk length ${v.byteLength} is not a multiple of ${RECORD_SIZE}`);
  const records = [];
  const anchors = [];
  const rr = [];
  let done = false;
  for (let o = 0; o < v.byteLength; o += RECORD_SIZE) {
    const r = decodeRecord(v, o);
    if (r === null) { done = true; break; }
    (r.anchor ? anchors : r.rr ? rr : records).push(r);
  }
  return { records, anchors, rr, done };
}

export function decodeStatus(bytes) {
  const v = view(bytes);
  return {
    proto: v.getUint8(0),
    board: BOARDS[v.getUint8(1)] || `unknown-${v.getUint8(1)}`,
    epoch_s: v.getUint16(2, true),
    next_seq: v.getUint32(4, true),
    uptime_s: v.getUint32(8, true),
    stored: v.getUint32(12, true),
    // First seq of the current boot. 16-byte status (firmware 0.1.x, RAM only) restarts seq at 0.
    boot_seq: v.byteLength >= 20 ? v.getUint32(16, true) : 0,
  };
}

// Where a backlog download should start. proto >= 2 (time anchors): resume right after
// the cursor, also into earlier boots, because dateBacklog can date them. Older firmware
// cannot date earlier boots, so never ask for them.
export function syncFrom(lastSeq, status) {
  const next = lastSeq == null ? 0 : lastSeq + 1;
  if ((status.proto || 1) >= PROTO_TIME_ANCHOR) return next > (status.next_seq ?? Infinity) ? 0 : next;
  return Math.max(next, status.boot_seq || 0);
}

// Give each downloaded epoch a wall-clock time. Records are split into boots where
// uptime goes backwards (or where an anchor says a boot began); each boot is dated by an
// anchor {seq, uptime_s, unix_s, boot_seq} with that boot_seq: logged by the collar,
// kept by the app, or the live connection's own. A boot no anchor covers (the collar ran
// while no phone connected) cannot be dated and is returned in `undated`.
// cursor {seq, uptime_s, boot_seq}: the last record synced before, so a download that
// resumes mid-boot knows which boot its first records belong to.
export function dateBacklog({ records, anchors = [], cursor = null }) {
  const recs = [...records].sort((a, b) => a.seq - b.seq);
  const segs = [];
  let cur = null;
  let prev = cursor;
  for (const r of recs) {
    const restart = !prev || r.uptime_s < prev.uptime_s || anchors.some((a) => a.boot_seq > prev.seq && a.boot_seq <= r.seq);
    if (!cur || restart) {
      // this boot began at a seq in (lo, hi]; or exactly at the cursor's boot if it continues it
      const exact = !cur && cursor && !restart ? cursor.boot_seq : null;
      cur = { lo: prev ? prev.seq : -1, hi: r.seq, exact, recs: [] };
      segs.push(cur);
    }
    cur.recs.push(r);
    prev = r;
  }
  const dated = [];
  const undated = [];
  for (const s of segs) {
    const fits = anchors.filter((a) => (s.exact != null ? a.boot_seq === s.exact : a.boot_seq > s.lo && a.boot_seq <= s.hi));
    if (!fits.length) { undated.push(...s.recs); continue; }
    const best = Math.max(...fits.map((a) => a.boot_seq));
    const a = fits.filter((x) => x.boot_seq === best).at(-1);
    const clock = makeClock(a.unix_s * 1000, a.uptime_s);
    for (const r of s.recs) dated.push({ rec: r, timestamp: clock(r.uptime_s), boot_seq: a.boot_seq });
  }
  return { dated, undated };
}

// Sync cursor {seq, uptime_s, boot_seq}: the newest epoch synced so far; never moves back.
export function advanceCursor(cursor, entries) {
  let c = cursor;
  for (const e of entries) if (!c || e.seq > c.seq) c = { seq: e.seq, uptime_s: e.uptime_s, boot_seq: e.boot_seq ?? null };
  return c;
}

// Anchors the app keeps per collar (so a later download can date a boot whose anchor it
// already received); de-duplicated, sorted by seq, newest `max` kept.
export function rememberAnchors(list, anchors, max = 64) {
  const key = (a) => `${a.boot_seq}:${a.seq}:${a.unix_s}`;
  const m = new Map((list || []).map((a) => [key(a), a]));
  for (const a of anchors) m.set(key(a), { seq: a.seq, uptime_s: a.uptime_s, unix_s: a.unix_s, boot_seq: a.boot_seq });
  return [...m.values()].sort((a, b) => a.seq - b.seq).slice(-max);
}

// Standard Device Information Service strings (model 0x2A24, firmware 0x2A26).
export function decodeDisString(bytes) {
  const v = view(bytes);
  const raw = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  return new TextDecoder().decode(raw).replace(/\0+$/, '').trim();
}

// One human line for the connect banner and bug reports.
export function deviceLabel({ model, firmware, board }) {
  return `${model || board}, firmware ${firmware || 'unknown'}`;
}

// Newest collar release; a drift test keeps it equal to OPENPAW_FW_VERSION in the sketch.
export const LATEST_FIRMWARE = '0.5.0';
export const FIRMWARE_RELEASE_URL = `https://github.com/kvnloo/openpaw/releases/tag/collar-v${LATEST_FIRMWARE}`;

// Direct link to a board's .uf2 in the newest release (the release page also lists -dfu.zip and
// checksum files, which don't work with drag and drop), or null for a board we don't build.
export function firmwareFileUrl(board) {
  if (!Object.values(BOARDS).includes(board)) return null;
  return `https://github.com/kvnloo/openpaw/releases/download/collar-v${LATEST_FIRMWARE}/openpaw-collar-${board}.uf2`;
}

function semver(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(v || '').trim());
  return m ? m.slice(1).map(Number) : null;
}

// Notice for firmware older than the newest release, or null (newest, newer, or unreadable: no guess).
export function firmwareNotice(firmware, board) {
  const have = semver(firmware), want = semver(LATEST_FIRMWARE);
  if (!have) return null;
  const older = have[0] - want[0] || have[1] - want[1] || have[2] - want[2];
  if (older >= 0) return null;
  const file = Object.values(BOARDS).includes(board) ? `openpaw-collar-${board}.uf2` : null;
  const get = file ? `download ${file} and drag it onto the collar in update mode` : 'download the file for your board from the release page and drag it onto the collar in update mode';
  return { file, href: firmwareFileUrl(board) || FIRMWARE_RELEASE_URL, page: FIRMWARE_RELEASE_URL, text: `This collar runs firmware ${have.join('.')}; ${LATEST_FIRMWARE} is the newest. To update, ${get} (guide step 2). Your stored data stays in this browser.` };
}

export function encodeDumpFrom(fromSeq) {
  const b = new Uint8Array(5);
  b[0] = 0x01;
  new DataView(b.buffer).setUint32(1, fromSeq >>> 0, true);
  return b;
}
// Status proto from which the collar accepts set-time and logs time anchors (firmware after 0.2.0).
export const PROTO_TIME_ANCHOR = 2;
// Tell the collar the wall-clock time: 0x20 + unix seconds (u32 LE).
export function encodeSetTime(unixMs) {
  const b = new Uint8Array(5);
  b[0] = 0x20;
  new DataView(b.buffer).setUint32(1, Math.floor(unixMs / 1000) >>> 0, true);
  return b;
}
export const CMD_STOP = Uint8Array.of(0x02);
export const CMD_FIND_ME = Uint8Array.of(0x10);
// The collar as a chest strap's BLE central (firmware 0.5.0 and later; older firmware ignores both):
// 0x30 opens one 30 s window to link any Heart Rate strap, 0x31 forgets it.
export const CMD_STRAP_PAIR = Uint8Array.of(0x30);
export const CMD_STRAP_FORGET = Uint8Array.of(0x31);

// The bpm the collar logged in one record, or null (no strap reading this epoch).
export function collarHr(rec) {
  if (!rec || rec.no_sample || !(rec.flags & FLAGS.HR_VALID) || !rec.hr_bpm) return null;
  return rec.hr_bpm;
}

// The collar does not report its strap link, so the app reads it from the records:
// askedAt / forgotAt = when this page sent 0x30 / 0x31, lastHrAt + lastHr = newest record with a bpm.
const STRAP_LOOK_MS = 30e3 + 15e3;  // the collar's pair window + time for the next records to arrive
const STRAP_LOST_MS = 30e3;         // six 5 s epochs without a bpm
export function strapStatus({ askedAt = null, forgotAt = null, lastHrAt = null, lastHr = null, now }) {
  if (forgotAt != null && (askedAt == null || forgotAt >= askedAt)) {
    if (lastHrAt == null || lastHrAt <= forgotAt) return { state: 'forgotten', text: 'Strap forgotten. The collar no longer looks for it.' };
  }
  const since = (t) => (t == null ? -Infinity : t);
  const start = Math.max(since(askedAt), since(forgotAt));
  if (lastHrAt != null && lastHrAt >= start) {
    if (now - lastHrAt <= STRAP_LOST_MS) return { state: 'linked', text: `Strap linked through the collar: ${lastHr} bpm in the latest record.` };
    return { state: 'lost', text: 'No bpm from the strap for over 30 s. The collar keeps retrying it for an hour; after that, pair again.' };
  }
  if (askedAt == null) return null;
  if (now - askedAt < STRAP_LOOK_MS) return { state: 'looking', text: 'The collar is looking for a strap for 30 s. Put the strap on the dog now, electrodes wet.' };
  return { state: 'none', text: 'No bpm in the collar\'s records. Check the strap is on and wet, then pair again. Firmware 0.4.0 and earlier cannot pair a strap.' };
}

// Standard BLE Heart Rate Measurement (0x2A37), e.g. a Polar H10 chest strap.
// Returns bpm, RR intervals in ms (for HRV), and whether skin contact is detected.
export function parseHeartRate(bytes) {
  const v = view(bytes);
  const flags = v.getUint8(0);
  let o = 1;
  const bpm = flags & 0x01 ? v.getUint16(o, true) : v.getUint8(o);
  o += flags & 0x01 ? 2 : 1;
  const contactSupported = Boolean(flags & 0x04);
  const contact = contactSupported ? Boolean(flags & 0x02) : null;
  if (flags & 0x08) o += 2;  // energy expended
  const rr_ms = [];
  if (flags & 0x10) for (; o + 1 < v.byteLength; o += 2) rr_ms.push(Math.round((v.getUint16(o, true) / 1024) * 1000));
  return { bpm, rr_ms, contact };
}

// Map device uptime to wall-clock time. The collar has no clock; the app records
// (wall time, device uptime) when it reads the status characteristic.
export function makeClock(anchorWallMs, anchorUptimeS) {
  return (uptime_s) => new Date(anchorWallMs + (uptime_s - anchorUptimeS) * 1000).toISOString();
}

// One collar record -> OpenPaw v0.1 measurement events (schema/openpaw-event.schema.json).
export function recordToEvents(rec, { dogId, deviceId, clock, epochS = 5, origin = 'sensor', firmwareVersion = null }) {
  const ts = clock(rec.uptime_s);
  const base = (metric, value, unit, extra = {}) => ({
    schema_version: '0.1',
    event_id: `${deviceId}:${rec.seq}:${metric}`,
    dog_id: dogId,
    timestamp: ts,
    episode_id: null,
    event_type: 'measurement',
    provenance: {
      origin,
      source_id: deviceId,
      algorithm_version: ALGORITHM_VERSION,
      confidence: null,
      device_seq: rec.seq,
      device_uptime_s: rec.uptime_s,
      quality: { clipped: rec.clipped, gap: rec.gap, low_rate: Boolean(rec.low_rate), no_sample: Boolean(rec.no_sample) },
      ...(firmwareVersion ? { firmware_version: firmwareVersion } : {}),
    },
    payload: { metric, value, unit, window_s: epochS, method: extra.method || null, ...extra.payload },
  });
  if (rec.no_sample) {
    // Not a measurement of the dog: only "the collar did not read its sensor this epoch".
    const ev = [base('device.no_sample', 1, 'count', { method: 'IMU not read this epoch (record flag 0x20)' })];
    if (rec.battery_pct !== 255) ev.push(base('device.battery', rec.battery_pct, 'percent'));
    return ev;
  }
  const ev = [
    base('movement.vedba_mean', rec.vedba_mean_mg, 'mg', { method: 'vectorial dynamic body acceleration, EMA gravity tau 2 s' }),
    base('movement.vedba_max', rec.vedba_max_mg, 'mg'),
    base('movement.active_fraction', Math.round((rec.active_frac / 255) * 1000) / 1000, 'ratio', { payload: { threshold_mg: 120 } }),
    base('movement.bursts', rec.bursts, 'count', { payload: { threshold_mg: 1500 } }),
    base('posture.pitch', rec.pitch_deg, 'deg'),
    base('posture.roll', rec.roll_deg, 'deg'),
  ];
  if (rec.hr_bpm) ev.push(base('physiology.heart_rate', rec.hr_bpm, 'bpm'));
  if (rec.battery_pct !== 255) ev.push(base('device.battery', rec.battery_pct, 'percent'));
  return ev;
}

// RR records from the collar's log (version 3) -> physiology.rr_intervals events.
// dated = dateBacklog's dated list: a record takes the time of the epoch whose seq it carries
// (the epoch open at its first beat, or up to one epoch later; see decodeRecord); without one it is returned in `undated` (a later
// download of that epoch can date it). The id is built from the beats themselves, so the
// same record downloaded again overwrites its stored event wherever the download began.
export function rrToEvents(rrRecs, { dogId, deviceId, dated, firmwareVersion = null }) {
  const timeOf = new Map(dated.map((d) => [d.rec.seq, d.timestamp]));
  const events = [];
  const undated = [];
  for (const r of rrRecs) {
    const ts = timeOf.get(r.seq);
    if (ts === undefined) { undated.push(r); continue; }
    events.push({
      schema_version: '0.1',
      event_id: `${deviceId}:${r.seq}:rr:${r.brk ? 'b' : ''}${r.rr_1024.map((x) => x.toString(16)).join('.')}`,
      dog_id: dogId,
      timestamp: ts,
      episode_id: null,
      event_type: 'measurement',
      provenance: {
        origin: 'sensor',
        source_id: deviceId,
        algorithm_version: ALGORITHM_VERSION,
        confidence: null,
        device_seq: r.seq,
        ...(firmwareVersion ? { firmware_version: firmwareVersion } : {}),
      },
      payload: {
        metric: 'physiology.rr_intervals',
        value: r.rr_ms,
        unit: 'ms',
        window_s: Math.round(r.rr_ms.reduce((s, x) => s + x, 0)) / 1000,
        method: 'beat-to-beat RR from a chest strap, logged by the collar (record version 3)',
        series_break: r.brk,
      },
    });
  }
  return { events, undated };
}

export function heartRateToEvents(hr, { dogId, deviceId, timestamp, seq }) {
  const ev = [{
    schema_version: '0.1',
    event_id: `${deviceId}:hr:${seq}`,
    dog_id: dogId,
    timestamp,
    episode_id: null,
    event_type: 'measurement',
    provenance: { origin: 'sensor', source_id: deviceId, algorithm_version: null, confidence: null, skin_contact: hr.contact },
    payload: { metric: 'physiology.heart_rate', value: hr.bpm, unit: 'bpm', window_s: 1, method: 'BLE Heart Rate Service (chest strap)' },
  }];
  if (hr.rr_ms.length) {
    ev.push({ ...ev[0], event_id: `${deviceId}:rr:${seq}`, payload: { metric: 'physiology.rr_intervals', value: hr.rr_ms, unit: 'ms', window_s: 1, method: 'beat-to-beat RR from chest strap' } });
  }
  return ev;
}

export function toJsonl(events) {
  return events.map((e) => JSON.stringify(e)).join('\n') + (events.length ? '\n' : '');
}
