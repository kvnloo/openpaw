// Learn gives the lesson grid one focal point: the first unread lesson in course order is the "next" card.
// Its foot cue reads "Start here" before anything is read and "Up next" after, in gold at rest, and the
// card border is lifted. With every lesson read there is no next card. The cue stays aria-hidden; the
// card's accessible name gains " (start here)" / " (up next)" so screen readers get the same pointer.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lessonFoot, nextLessonId } from '../lesson-card.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const L = [{ id: 'a', sources: [1] }, { id: 'b', sources: [1, 2] }, { id: 'c', sources: [1] }];

test('nextLessonId is the first unread lesson in order, or null when all are read', () => {
  assert.equal(nextLessonId(L, {}), 'a');
  assert.equal(nextLessonId(L, { a: 't' }), 'b');
  assert.equal(nextLessonId(L, { a: 't', c: 't' }), 'b');
  assert.equal(nextLessonId(L, { b: 't' }), 'a');
  assert.equal(nextLessonId(L, { a: 't', b: 't', c: 't' }), null);
  assert.equal(nextLessonId([], {}), null);
});

test('the next card cue says Start here before any read, Up next after', () => {
  assert.match(lessonFoot(L[0], false, 'start'), /aria-hidden="true">Start here \u2192</);
  assert.match(lessonFoot(L[1], false, 'next'), /aria-hidden="true">Up next \u2192</);
  assert.match(lessonFoot(L[1], false), /aria-hidden="true">Read \u2192</);
  assert.match(lessonFoot(L[0], false, 'start'), /<span class="sr"> \(start here\)<\/span>/);
  assert.match(lessonFoot(L[1], false, 'next'), /<span class="sr"> \(up next\)<\/span>/);
  assert.doesNotMatch(lessonFoot(L[1], false), /class="sr"/);
  assert.match(read('learn.html'), /\.sr\s*\{[^}]*clip/);
});

test('the list marks one next card and styles it as the focal point', () => {
  const js = read('learn.js');
  assert.match(js, /nextLessonId\(LESSONS, readLessons\)/);
  assert.match(js, /lcard\$\{[^}]*' next'/);
  const css = read('learn.html');
  assert.match(css, /\.lcard\.next\s*\{[^}]*border-color/);
  assert.match(css, /\.lcard\.next \.go\s*\{[^}]*color:\s*var\(--gold\)/);
});
