// OpenPaw Track: the line a tracker tile shows before anything is logged today.
// Same shape as the logged line ("2 cups", "3× today", "avg 3"), at zero, so the tile reads as
// today's tally from the first visit. Rating scales have no zero: they say "no rating" and keep
// the range ("1-5") so the scale is still visible. A counted scale (Episode) says "none today".
// SPDX-License-Identifier: GPL-3.0-only

// The unit as a noun that agrees with n ("1 cup", "2 doses", "1 person"). Built-in units are
// spelled out; any other unit drops a final "s" at exactly 1 (the quick-chip rule) and is
// otherwise printed as stored, so abbreviations ("min", "mg") never change.
const SINGULAR = { people: 'person' };
const PLURAL = { dose: 'doses' };
export function unitText(unit, n) {
  if (!unit) return '';
  if (n === 1) return SINGULAR[unit] || (/[^s]s$/.test(unit) ? unit.slice(0, -1) : unit);
  return PLURAL[unit] || unit;
}

export function emptyLine(t) {
  if (t.type === 'check') return '0× today';
  if (t.type === 'scale') {
    if (t.count) return 'none today';
    const range = t.unit && (t.unit.match(/\d+\s*-\s*\d+/) || [t.unit])[0];
    return range ? `no rating · ${range}` : 'no rating';
  }
  return t.unit ? `0 ${unitText(t.unit, 0)} today` : '0 today';
}
