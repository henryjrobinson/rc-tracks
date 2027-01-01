import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import { createPoliteFetch, Refused, USER_AGENT } from './http.js';
import { answer, fakeClock, robotsTxt, startFakeInternet } from './testServer.js';

const ROBOTS = 'https://liverc.com/robots.txt';
const A = 'https://a.liverc.com/';
const B = 'https://b.liverc.com/';
const SHOP = 'https://track.example/';
const openRobots = { [ROBOTS]: robotsTxt('User-agent: *\nDisallow: /admin/') };

async function setUp(t: TestContext, pages: Parameters<typeof startFakeInternet>[0]) {
  const clock = fakeClock();
  const net = await startFakeInternet(pages, clock.now);
  t.after(net.close);
  return { net, clock, politeFetch: createPoliteFetch({ fetch: net.fetch, ...clock }) };
}

test('says who asks, with the address of this repo and no email address', async (t) => {
  const { net, politeFetch } = await setUp(t, { [SHOP]: answer(200, 'hello') });
  assert.equal(await politeFetch(SHOP), 'hello');
  assert.equal(net.asked[0].headers['user-agent'], USER_AGENT);
  assert.equal(USER_AGENT, 'rc-tracks/1.0 (+https://github.com/henryjrobinson/rc-tracks)');
});

for (const status of [401, 403, 407, 429, 503]) {
  test(`a ${status} is a refusal: no second try, and no more requests to that site`, async (t) => {
    const { net, politeFetch } = await setUp(t, { ...openRobots, [A]: answer(status), [B]: answer(200, 'b') });
    await assert.rejects(politeFetch(A, { retries: 2 }), Refused);
    await assert.rejects(politeFetch(B, { retries: 2 }), Refused);
    assert.deepEqual(net.urls(), [ROBOTS, A]);
  });
}

test('a refusal by one track website leaves the other websites open', async (t) => {
  const { politeFetch } = await setUp(t, { [SHOP]: answer(403), 'https://other.example/': answer(200, 'fine') });
  await assert.rejects(politeFetch(SHOP), Refused);
  assert.equal(await politeFetch('https://other.example/'), 'fine');
});

test('another server fault is tried again, up to the limit', async (t) => {
  const { net, politeFetch } = await setUp(t, { ...openRobots, [A]: [answer(500), answer(502), answer(200, 'a')], [B]: answer(500) });
  assert.equal(await politeFetch(A, { retries: 2 }), 'a');
  await assert.rejects(politeFetch(B, { retries: 2 }), /500/);
  assert.equal(net.urls().filter((url) => url === B).length, 3);
});

test('a broken connection is tried again, a missing page is not', async (t) => {
  const { net, politeFetch } = await setUp(t, { [SHOP]: [(response) => { response.destroy(); }, answer(200, 'back')] });
  assert.equal(await politeFetch(SHOP, { retries: 1 }), 'back');
  await assert.rejects(politeFetch(`${SHOP}gone`, { retries: 2 }), /404/);
  assert.equal(net.urls().filter((url) => url.endsWith('gone')).length, 1);
});

test('leaves 3 seconds between LiveRC requests, also for a second try and after a redirect', async (t) => {
  const { net, politeFetch } = await setUp(t, {
    ...openRobots,
    [A]: [answer(500), answer(301, '', { location: B })],
    [B]: answer(200, 'b'),
  });
  assert.equal(await politeFetch(A, { retries: 1 }), 'b');
  assert.deepEqual(net.urls(), [ROBOTS, A, A, B]);
  net.asked.slice(1).forEach(({ at }, i) => assert.ok(at - net.asked[i].at >= 3000, `${at - net.asked[i].at} ms`));
});

test('stops reading a page that is too big, and does not ask again', async (t) => {
  const { net, politeFetch } = await setUp(t, { [SHOP]: answer(200, 'x'.repeat(5000)) });
  await assert.rejects(politeFetch(SHOP, { maxBytes: 1000, retries: 2 }), /1000 bytes/);
  assert.equal(net.asked.length, 1);
  assert.equal((await politeFetch(SHOP, { maxBytes: 1000, cutAtLimit: true })).length, 1000);
});

test('the limit ends the download itself, not only the text', async (t) => {
  // This page never ends, so only a reader that stops by itself comes back.
  const { politeFetch } = await setUp(t, { [SHOP]: (response) => {
    const timer = setInterval(() => response.write('x'.repeat(1000)), 1);
    response.on('close', () => clearInterval(timer));
  } });
  assert.equal((await politeFetch(SHOP, { maxBytes: 3000, cutAtLimit: true, timeoutMs: 5000 })).length, 3000);
});

test('gives up on a page that starts and then hangs', async (t) => {
  const { politeFetch } = await setUp(t, { [SHOP]: (response) => { response.writeHead(200); response.write('start'); } });
  await assert.rejects(politeFetch(SHOP, { timeoutMs: 100 }), /time/i);
});

test('sends a key only to the site it is for', async (t) => {
  const { net, politeFetch } = await setUp(t, {
    [SHOP]: answer(302, '', { location: 'https://other.example/' }),
    'https://other.example/': answer(200, 'x'),
  });
  await politeFetch(SHOP, { headers: { 'x-key': 'k' } });
  assert.deepEqual(net.asked.map(({ headers }) => headers['x-key']), ['k', undefined]);
});

test('a LiveRC page that leads to another site is a fault', async (t) => {
  const { net, politeFetch } = await setUp(t, { ...openRobots, [A]: answer(302, '', { location: SHOP }) });
  await assert.rejects(politeFetch(A), /another site/);
  assert.ok(!net.urls().includes(SHOP));
});

test('reads robots.txt of LiveRC once, and asks for no page that it forbids', async (t) => {
  const { net, politeFetch } = await setUp(t, { ...openRobots, [A]: answer(200, 'a'), [B]: answer(200, 'b') });
  await politeFetch(A);
  await politeFetch(B);
  await assert.rejects(politeFetch(`${A}admin/`), Refused);
  assert.deepEqual(net.urls(), [ROBOTS, A, B]);
});

test('waits longer when robots.txt asks for it', async (t) => {
  const { net, politeFetch } = await setUp(t, { [ROBOTS]: robotsTxt('User-agent: *\nCrawl-delay: 10'), [A]: answer(200), [B]: answer(200) });
  await politeFetch(A);
  await politeFetch(B);
  assert.ok(net.asked[1].at - net.asked[0].at >= 10_000);
  assert.ok(net.asked[2].at - net.asked[1].at >= 10_000);
});

test('a site without a robots.txt has no rules', async (t) => {
  const { politeFetch } = await setUp(t, { [ROBOTS]: answer(404), [A]: answer(200, 'a') });
  assert.equal(await politeFetch(A), 'a');
});

for (const [name, robots] of Object.entries({
  'answers 500': answer(500),
  'answers 403': answer(403),
  'is a web page': answer(200, '<html>'),
  'leads to another site': answer(302, '', { location: SHOP }),
  'breaks the connection': (response) => { response.destroy(); },
} satisfies Parameters<typeof startFakeInternet>[0])) {
  test(`asks LiveRC for no page when robots.txt ${name}`, async (t) => {
    const { net, politeFetch } = await setUp(t, { [ROBOTS]: robots, [A]: answer(200, 'a') });
    await assert.rejects(politeFetch(A, { retries: 2 }), (error: Error) => error instanceof Refused && /robots\.txt/.test(error.message));
    await assert.rejects(politeFetch(B), Refused);
    assert.ok(net.urls().every((url) => url === ROBOTS));
  });
}

test('only http.ts sends requests, and no file names a personal email address', () => {
  const files = readdirSync(import.meta.dirname).filter((name) => name.endsWith('.ts') && !name.startsWith('test') && !name.endsWith('.test.ts'));
  assert.ok(files.length > 8);
  for (const name of files) {
    const text = readFileSync(`${import.meta.dirname}/${name}`, 'utf-8');
    if (name !== 'http.ts') assert.doesNotMatch(text, /\bfetch\(|User-Agent/, name);
    assert.doesNotMatch(text, /@gmail\.com/, name);
  }
});
