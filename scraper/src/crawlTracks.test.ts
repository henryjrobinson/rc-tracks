import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { crawlTracks, MAX_CRAWL_MS } from './crawlTracks.js';
import { createPoliteFetch, Refused } from './http.js';
import { answer, fakeClock, robotsTxt, startFakeInternet } from './testServer.js';
import type { Track } from './types.js';

const INDEX = 'https://live.liverc.com/';
const url = (slug: string) => `https://${slug}.liverc.com/`;
const index = (slugs: string[]) => answer(200, slugs.map((s) => `<a href="//${s}.liverc.com/"><strong>${s}</strong></a>`).join(''));
const page = (city: string) => answer(200, `<title>Track</title><address>1 Road<br>${city}, TX 75001<br>United States</address>`);
const old = (slug: string, more: Partial<Track> = {}): Track => ({ slug, url: url(slug), name: `Old ${slug}`, city: 'Old city', scrapedAt: '2026-01-01', ...more });

async function setUp(t: TestContext, slugs: string[], pages: Parameters<typeof startFakeInternet>[0]) {
  const clock = fakeClock();
  const net = await startFakeInternet({
    'https://liverc.com/robots.txt': robotsTxt(''),
    [INDEX]: index(slugs),
    ...Object.fromEntries(slugs.map((slug) => [url(slug), page('New city')])),
    ...pages,
  }, clock.now);
  t.after(net.close);
  const options = { politeFetch: createPoliteFetch({ fetch: net.fetch, ...clock }), now: clock.now, say: () => {} };
  return { net, clock, options };
}

test('a full crawl gives the new details of every track', async (t) => {
  const { options } = await setUp(t, ['a', 'b'], {});
  assert.deepEqual((await crawlTracks([old('a')], options)).map(({ slug, city }) => [slug, city]), [['a', 'New city'], ['b', 'New city']]);
});

test('a refusal ends the crawl at once, without a result', async (t) => {
  const { net, options } = await setUp(t, ['a', 'b', 'c'], { [url('b')]: answer(429) });
  await assert.rejects(crawlTracks([old('a')], options), Refused);
  assert.equal(net.urls().filter((u) => u === url('b')).length, 1);
  assert.ok(!net.urls().includes(url('c')));
});

test('a track whose page fails keeps what the last crawl found', async (t) => {
  const { options } = await setUp(t, ['a', 'b'], { [url('a')]: answer(500) });
  const [a] = await crawlTracks([old('a', { email: 'x@y.example' }), old('b')], options);
  assert.deepEqual([a.name, a.city, a.email, a.scrapedAt, a.fetchError], ['Old a', 'Old city', 'x@y.example', '2026-01-01', undefined]);
});

test('a new track whose page fails is listed with its fault', async (t) => {
  const { options } = await setUp(t, ['a', 'b'], { [url('a')]: answer(500) });
  assert.match((await crawlTracks([], options))[0].fetchError!, /500/);
});

test('five failed tracks in a row end the crawl', async (t) => {
  const slugs = ['a', 'b', 'c', 'd', 'e', 'f'];
  const { net, options } = await setUp(t, slugs, Object.fromEntries(slugs.map((s) => [url(s), answer(500)])));
  await assert.rejects(crawlTracks(slugs.map((s) => old(s)), options), /5 tracks in a row/);
  assert.ok(!net.urls().includes(url('f')));
});

test('an index that lost many tracks ends the crawl before it asks for a track', async (t) => {
  const { net, options } = await setUp(t, ['a', 'b'], {});
  await assert.rejects(crawlTracks(['a', 'b', 'c'].map((s) => old(s)), options), /2 tracks.*3/);
  assert.equal(net.asked.length, 2);
  assert.equal((await crawlTracks(['a', 'b', 'c'].map((s) => old(s)), { ...options, acceptFewer: true })).length, 2);
});

test('pages that lost their details give no result', async (t) => {
  const { options } = await setUp(t, ['a', 'b'], { [url('a')]: answer(200, '<title>Please wait</title>') });
  await assert.rejects(crawlTracks([old('a'), old('b')], options), /city/);
});

test('a crawl that cannot end in time stops early', async (t) => {
  const slugs = ['a', 'b', 'c'];
  const { net, clock, options } = await setUp(t, slugs, {});
  const slow = async (...args: Parameters<typeof options.politeFetch>) => {
    const text = await options.politeFetch(...args);
    if (args[0] === url('a')) await clock.sleep(MAX_CRAWL_MS);
    return text;
  };
  await assert.rejects(crawlTracks([], { ...options, politeFetch: slow }), /time/);
  assert.ok(!net.urls().includes(url('b')));
});
