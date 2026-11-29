// No-terminal Claude path: the landing page and the build guide open /build-collar in a Claude Code
// cloud session from the browser (claude.ai/code prefill parameters, documented at
// https://code.claude.com/docs/en/web-quickstart#pre-fill-sessions). The terminal route stays as
// the second option; it needs Claude Code installed and the repo cloned.
// node --test site/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const site = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const guide = readFileSync(new URL('../../docs/COLLAR.md', import.meta.url), 'utf8');
const WEB = 'https://claude.ai/code?prompt=%2Fbuild-collar&amp;repositories=kvnloo%2Fopenpaw';
const WEB_MD = 'https://claude.ai/code?prompt=%2Fbuild-collar&repositories=kvnloo%2Fopenpaw';

test('the prefill URL carries the command and the public repo, URL-encoded', () => {
  const u = new URL(WEB_MD);
  assert.equal(u.origin + u.pathname, 'https://claude.ai/code');
  assert.equal(u.searchParams.get('prompt'), '/build-collar');
  assert.equal(u.searchParams.get('repositories'), 'kvnloo/openpaw');
});

test('the landing Claude card leads with a browser button, before the terminal block', () => {
  const card = site.slice(site.indexOf('<div class="claude">'), site.indexOf('<!-- MEASURES -->'));
  const btn = card.indexOf(`href="${WEB}"`);
  assert.ok(btn > 0, 'Claude card has the claude.ai/code link');
  assert.ok(btn < card.indexOf('term-wrap'), 'browser button comes before the terminal block');
  assert.match(card, /class="btn btn-gold[^"]*"[^>]*href="https:\/\/claude\.ai\/code\?/);
  assert.match(card, /Open in Claude/);
});

test('the landing card says what the browser route needs, and no longer says the terminal is the way', () => {
  const card = site.slice(site.indexOf('<div class="claude">'), site.indexOf('<!-- MEASURES -->'));
  assert.match(card, /nothing to install/i);
  assert.match(card, /GitHub/);
  assert.match(card, /Pro|Max/);
  assert.doesNotMatch(card, /Open the repo in Claude Code and run one command/);
  assert.match(card, /in a terminal/i);
});

test('the build guide offers the same browser link first', () => {
  const line = guide.split('\n').find((l) => l.startsWith('**Using Claude?**'));
  assert.ok(line, 'guide has the Using Claude line');
  assert.ok(line.includes(`(${WEB_MD})`), 'guide links the prefilled cloud session');
  assert.ok(line.indexOf(WEB_MD) < line.indexOf('terminal'), 'browser route before terminal route');
});
