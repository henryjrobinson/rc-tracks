import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crawlWebsites, dueVenues, readWebsite } from './crawlWebsites.js';
import { createPoliteFetch } from './http.js';
import { answer, fakeClock, robotsTxt, startFakeInternet } from './testServer.js';
import { trackPages } from './websitePages.js';
import type { WebsiteRead } from './types.js';

const HOME = 'https://club.example/';
const DAY = 86_400_000;
const NOW = Date.parse('2027-02-01T00:00:00Z');
const read = (daysAgo: number, more: Partial<WebsiteRead> = {}): WebsiteRead => ({ triedAt: new Date(NOW - daysAgo * DAY).toISOString(), pages: [], found: [], ...more });
const venue = (slug: string, website = `https://${slug}.example/`, city = 'Plano') => ({ slug, website, city });

async function setUp(t: { after: (fn: () => Promise<void>) => void }, pages: Parameters<typeof startFakeInternet>[0]) {
  const net = await startFakeInternet(pages);
  t.after(net.close);
  return { net, politeFetch: createPoliteFetch({ fetch: net.fetch, ...fakeClock() }) };
}

test('follows the links that describe the tracks, and no shop, rules, file or other site', () => {
  const link = (href: string, words: string) => `<a href="${href}">${words}</a>`;
  const html = [link('/about-us', 'About'), link('/silver-dollar-rc-raceway/', 'Silver Dollar RC Raceway'), link('/shop/carpet-tires', 'Carpet tires'), link('/track-rules', 'Track rules'),
    link('/track.pdf', 'Track map'), link('https://other.example/track', 'Track'), link('/contact', 'Contact'), link('mailto:a@b.example', 'track'), link('/#track', 'Track')].join('');
  assert.deepEqual(trackPages(html, HOME), ['https://club.example/silver-dollar-rc-raceway/', 'https://club.example/about-us']);
});

test('reads at most five more pages', () => {
  const html = Array.from({ length: 30 }, (_, i) => `<a href="/track-${i}">Track</a>`).join('');
  assert.equal(trackPages(html, HOME).length, 5);
});

test('keeps the page and the words, and what a page said that fails today', async (t) => {
  const { politeFetch } = await setUp(t, {
    [HOME]: answer(200, '<nav><a href="/tracks">Tracks</a><a href="/indoor">Indoor</a></nav>'),
    'https://club.example/tracks': answer(200, '<h1>Outdoor Dirt Oval</h1><p>Tires for sale</p>'),
    'https://club.example/indoor': answer(500),
  });
  const old = { racing: 'onroad' as const, surface: 'carpet' as const, page: 'https://club.example/indoor', words: 'Carpet on-road track' };
  const { pages, found } = await readWebsite(HOME, read(30, { found: [old] }), politeFetch, 'now');
  assert.deepEqual(pages, [HOME, 'https://club.example/tracks']);
  assert.deepEqual(found, [{ racing: 'oval', surface: 'dirt', indoor: false, words: 'Outdoor Dirt Oval', page: 'https://club.example/tracks' }, old]);
});

test('obeys robots.txt of a website', async (t) => {
  const { net, politeFetch } = await setUp(t, {
    'https://club.example/robots.txt': robotsTxt('User-agent: *\nDisallow: /tracks'), [HOME]: answer(200, '<a href="/tracks">Tracks</a>'), 'https://club.example/tracks': answer(200, 'Dirt oval'),
  });
  assert.deepEqual((await readWebsite(HOME, undefined, politeFetch, 'now')).found, []);
  assert.deepEqual(net.urls(), ['https://club.example/robots.txt', HOME]);
});

test('a website whose robots.txt has a fault is not read, and one with a web page there has no rules', async (t) => {
  const closed = await setUp(t, { 'https://club.example/robots.txt': answer(500), [HOME]: answer(200, 'Dirt oval') });
  await assert.rejects(readWebsite(HOME, undefined, closed.politeFetch, 'now'), /robots\.txt/);
  const open = await setUp(t, { 'https://club.example/robots.txt': answer(200, '<p>Welcome</p>'), [HOME]: answer(200, 'Dirt oval') });
  assert.equal((await readWebsite(HOME, undefined, open.politeFetch, 'now')).found.length, 1);
});

test('takes new websites first, then the one read the longest ago, and none within four weeks', () => {
  const tracks = [venue('fresh'), venue('old'), venue('older'), venue('new'), venue('fb', 'https://www.facebook.com/club'), venue('broken', 'nonsense')];
  assert.deepEqual(dueVenues(tracks, { fresh: read(5), old: read(30), older: read(60) }, NOW).map(({ slug }) => slug), ['new', 'older', 'old']);
});

test('a home page shared by venues in different cities is not read', () => {
  const tracks = [venue('a', 'https://chain.example/'), venue('b', 'https://chain.example/', 'Waco'), venue('c', 'https://chain.example/waco', 'Waco'), venue('d', 'https://two.example/'), venue('e', 'https://two.example/')];
  assert.deepEqual(dueVenues(tracks, {}, NOW).map(({ slug }) => slug), ['c', 'd', 'e']);
});

test('a website that fails keeps what it said, and a venue that left LiveRC goes', async (t) => {
  const { politeFetch } = await setUp(t, { [HOME]: answer(403) });
  const found = [{ racing: 'oval' as const, surface: 'dirt' as const, page: HOME, words: 'Dirt oval' }];
  const all = await crawlWebsites([venue('club')], { club: read(40, { found }), gone: read(1) }, { limit: 10, maxMs: 1e6, now: () => NOW, makeFetch: () => politeFetch });
  assert.deepEqual(Object.keys(all), ['club']);
  assert.deepEqual(all.club.found, found);
  assert.match(all.club.problem!, /403/);
  assert.equal(Date.parse(all.club.triedAt), NOW);
});

test('stops between venues of one website and between pages when the time is over, and keeps what was there', async () => {
  let time = NOW;
  const found = [{ racing: 'oval' as const, surface: 'dirt' as const, page: 'https://club.example/tracks', words: 'Dirt oval' }];
  const asked: string[] = [];
  const makeFetch = () => async (url: string) => { asked.push(url); time += 1000; return '<a href="/tracks">Tracks</a>'; };
  const before = { a: read(40, { found }), b: read(35) };
  const all = await crawlWebsites([venue('a', HOME), venue('b', HOME)], before, { limit: 10, maxMs: 500, now: () => time, makeFetch });
  assert.deepEqual(asked, [HOME]);
  assert.deepEqual(all.a.found, found);
  assert.deepEqual(all.b, before.b);
});
