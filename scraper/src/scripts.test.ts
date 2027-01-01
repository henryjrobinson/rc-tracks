// Runs the real programs against the local server, in a copy of the folders, to see what ends up in the files.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { answer, robotsTxt, startFakeInternet } from './testServer.js';
import type { GeocodedTrack } from './types.js';

const SCRAPER = resolve(import.meta.dirname, '..');
const track = (slug: string, more: Partial<GeocodedTrack> = {}) => ({ slug, url: `https://${slug}.liverc.com/`, name: slug, city: 'Plano', surface: 'unknown', scrapedAt: '2026-01-01', ...more });

async function setUp(t: TestContext, tracks: unknown[], pages: Parameters<typeof startFakeInternet>[0]) {
  const root = mkdtempSync(join(tmpdir(), 'rc-tracks-'));
  const net = await startFakeInternet({ 'https://liverc.com/robots.txt': robotsTxt(''), ...pages });
  t.after(async () => { await net.close(); rmSync(root, { recursive: true }); });
  const data = join(root, 'site/data');
  mkdirSync(data, { recursive: true });
  cpSync(join(SCRAPER, 'src'), join(root, 'scraper/src'), { recursive: true });
  cpSync(join(SCRAPER, 'package.json'), join(root, 'scraper/package.json'));
  symlinkSync(join(SCRAPER, 'node_modules'), join(root, 'scraper/node_modules'));
  for (const name of ['tracks.json', 'tracks.geocoded.json']) writeFileSync(join(data, name), JSON.stringify(tracks));
  // Every request of the program goes to the local server, whatever its address.
  writeFileSync(join(root, 'scraper/local.mjs'), `const real = fetch;
globalThis.fetch = (url, init) => { const headers = new Headers(init?.headers); headers.set('x-asked', String(url)); return real('http://127.0.0.1:${net.port}/', { ...init, headers }); };`);

  const run = (script: string, ...args: string[]) => new Promise<{ code: number | null; output: string }>((done, fail) => {
    const child = spawn(process.execPath, ['--import', './local.mjs', '--import', 'tsx', `src/${script}.ts`, ...args], {
      cwd: join(root, 'scraper'), env: { PATH: process.env.PATH, BRAVE_SEARCH_API_KEY: 'test-key' },
    });
    let output = '';
    child.stdout.on('data', (part) => { output += part; });
    child.stderr.on('data', (part) => { output += part; });
    child.on('error', fail);
    child.on('close', (code) => done({ code, output }));
  });
  const read = (name: string) => readFileSync(join(data, name), 'utf-8');
  return { net, run, read, files: () => readdirSync(data).sort() };
}

const index = (...slugs: string[]) => answer(200, slugs.map((s) => `<a href="//${s}.liverc.com/"><strong>${s}</strong></a>`).join(''));
const trackPage = answer(200, '<title>New name</title><address>1 Road<br>Austin, TX 75001<br>United States</address>');

test('crawl: a refusal keeps the file as it was and ends with an error', async (t) => {
  const { net, run, read, files } = await setUp(t, [track('a'), track('b')], {
    'https://live.liverc.com/': index('a', 'b'), 'https://a.liverc.com/': answer(429), 'https://b.liverc.com/': trackPage,
  });
  const before = read('tracks.json');
  const { code, output } = await run('crawl');
  assert.equal(code, 1, output);
  assert.match(output, /429/);
  assert.equal(read('tracks.json'), before);
  assert.deepEqual(files(), ['tracks.geocoded.json', 'tracks.json']);
  assert.equal(net.asked.length, 3);
});

test('crawl: saves a full crawl, and a sample saves nothing', async (t) => {
  const { run, read } = await setUp(t, [track('a')], { 'https://live.liverc.com/': index('a'), 'https://a.liverc.com/': trackPage });
  const before = read('tracks.json');
  const sample = await run('crawl', '--sample');
  assert.equal(sample.code, 0, sample.output);
  assert.equal(read('tracks.json'), before);
  const full = await run('crawl');
  assert.equal(full.code, 0, full.output);
  assert.equal(JSON.parse(read('tracks.json'))[0].city, 'Austin');
});

test('enrich-website: a website that refuses is skipped and the next one is read', async (t) => {
  const { run, read } = await setUp(t, [track('a', { website: 'https://a.example/' }), track('b', { website: 'https://b.example/' })], {
    'https://a.example/': answer(403), 'https://b.example/': answer(200, '<p>Indoor carpet track</p>'),
  });
  const { code, output } = await run('enrich-website');
  assert.equal(code, 0, output);
  assert.deepEqual(JSON.parse(read('tracks.geocoded.json')).map((x: GeocodedTrack) => [x.surface, x.surfaceSource]), [['unknown', undefined], ['carpet', 'website']]);
});

const search = (q: string) => `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=5&safesearch=moderate`;

test('enrich-brave: keeps what it found before a refusal, then stops with an error', async (t) => {
  const { net, run, read } = await setUp(t, [track('a'), track('b'), track('c')], {
    [search('a Plano rc track surface')]: answer(200, JSON.stringify({ web: { results: [{ title: 'dirt track' }] } })),
    [search('b Plano rc track surface')]: answer(429),
  });
  const { code, output } = await run('enrich-brave');
  assert.equal(code, 1, output);
  assert.deepEqual(JSON.parse(read('tracks.geocoded.json')).map((x: GeocodedTrack) => x.surface), ['dirt', 'unknown', 'unknown']);
  assert.equal(net.asked.length, 2);
  assert.equal(net.asked[0].headers['x-subscription-token'], 'test-key');
});

const place = (q: string) => `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`;

test('geocode: a refusal keeps the files as they were and ends with an error', async (t) => {
  const { net, run, read, files } = await setUp(t, [track('a'), track('b', { city: 'Waco' })], { [place('Plano')]: answer(429) });
  const before = read('tracks.geocoded.json');
  const { code, output } = await run('geocode');
  assert.equal(code, 1, output);
  assert.equal(read('tracks.geocoded.json'), before);
  assert.deepEqual(files(), ['tracks.geocoded.json', 'tracks.json']);
  assert.equal(net.asked.length, 1);
});

test('geocode: a fault is not kept as the answer, so the next run asks again', async (t) => {
  const { run, read } = await setUp(t, [track('a')], { [place('Plano')]: answer(404) });
  const { code, output } = await run('geocode');
  assert.equal(code, 0, output);
  assert.deepEqual(JSON.parse(read('geocode-cache.json')), {});
  assert.match(JSON.parse(read('tracks.geocoded.json'))[0].geocodeError, /404/);
});
