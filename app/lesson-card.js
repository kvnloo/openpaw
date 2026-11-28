// Foot row of a Learn lesson card: how many sources the lesson cites, plus a visual "Read" cue.
// The cue is aria-hidden; the card link already names the lesson. The first unread lesson is the
// "next" card: its cue reads "Start here" (nothing read yet) or "Up next", with the same words for
// screen readers in a visually hidden span.
// SPDX-License-Identifier: GPL-3.0-only

const NEXT = { start: 'Start here', next: 'Up next' };

export function nextLessonId(lessons, readMap) {
  const l = lessons.find((x) => !readMap[x.id]);
  return l ? l.id : null;
}

export function lessonFoot(lesson, isRead, next) {
  const n = lesson.sources.length;
  const cue = NEXT[next] || (isRead ? 'Read again' : 'Read');
  const sr = NEXT[next] ? `<span class="sr"> (${NEXT[next].toLowerCase()})</span>` : '';
  return `<p class="lfoot mono">${n} source${n === 1 ? '' : 's'}${sr}<span class="go" aria-hidden="true">${cue} \u2192</span></p>`;
}
