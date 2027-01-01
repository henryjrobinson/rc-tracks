import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAllowed, parseRobots } from './robots.js';

const allowed = (text: string, path: string) => isAllowed(parseRobots(text, 'rc-tracks'), `https://a.liverc.com${path}`);

test('follows the group for everybody, and not the group of another robot', () => {
  const text = 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private # not for robots\n';
  assert.equal(allowed(text, '/'), true);
  assert.equal(allowed(text, '/private/x'), false);
});

test('a group that names this scraper replaces the group for everybody', () => {
  assert.equal(allowed('User-agent: *\nAllow: /\n\nUser-agent: x\nUser-agent: RC-Tracks/1.0\nDisallow: /', '/'), false);
  assert.equal(allowed('User-agent: *\nDisallow: /\n\nUser-agent: rc-tracks\nDisallow:', '/'), true);
});

test('the longest rule wins, and "allow" wins between two of the same length', () => {
  assert.equal(allowed('User-agent: *\nDisallow: /\nAllow: /tracks', '/tracks/1'), true);
  assert.equal(allowed('User-agent: *\nDisallow: /a\nAllow: /a', '/a'), true);
});

test('matches wildcards and a fixed end', () => {
  for (const [rule, path] of [['/a', '/abc'], ['/*.pdf$', '/x/y.pdf'], ['/a*b*c', '/a1b2c3'], ['/a$', '/a'], ['/*?q=', '/s?q=1']]) assert.equal(allowed(`User-agent: *\nDisallow: ${rule}`, path), false, `${rule} ${path}`);
  for (const [rule, path] of [['/b', '/abc'], ['/*.pdf$', '/y.pdf?x=1'], ['/a$', '/ab'], ['/ab*b$', '/ab'], ['/a.b', '/axb']]) assert.equal(allowed(`User-agent: *\nDisallow: ${rule}`, path), true, `${rule} ${path}`);
});

test('reads the pause that the site asks for', () => {
  assert.equal(parseRobots('User-agent: *\nCrawl-delay: 7.5\n', 'rc-tracks').pauseMs, 7500);
  assert.equal(parseRobots('User-agent: x\nCrawl-delay: 7\n', 'rc-tracks').pauseMs, 0);
  assert.equal(parseRobots('', 'rc-tracks').pauseMs, 0);
});

test('reads a file with a byte order mark and Windows line ends', () => {
  assert.equal(allowed('\uFEFFUser-agent: *\r\nDisallow: /\r\n', '/'), false);
});
