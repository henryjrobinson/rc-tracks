import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { Agent, fetch as undiciFetch } from 'undici';
import { createPoliteFetch } from './http.js';
import { isPublicAddress, makePublicLookup } from './publicAddress.js';
import { answer, fakeClock, robotsTxt, startFakeInternet } from './testServer.js';

test('knows public addresses from those of this computer and its network', () => {
  for (const address of ['8.8.8.8', '76.76.21.21', '2606:4700::1111']) assert.equal(isPublicAddress(address), true, address);
  for (const address of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '168.63.129.16', '100.100.1.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', 'example.com', '']) {
    assert.equal(isPublicAddress(address), false, address);
  }
});

test('an address in numbers, in any spelling, and another port are not asked', async (t) => {
  const net = await startFakeInternet({});
  t.after(net.close);
  const politeFetch = createPoliteFetch({ fetch: net.fetch, ...fakeClock() });
  for (const url of ['http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://169.254.169.254/latest/', 'http://club.example:8080/', 'file:///etc/passwd']) {
    await assert.rejects(politeFetch(url), /not on the public internet|usual port|not a web address/, url);
  }
  assert.deepEqual(net.urls(), []);
});

test('a website cannot lead to this network with a redirect', async (t) => {
  const net = await startFakeInternet({ 'https://club.example/': answer(302, '', { location: 'http://169.254.169.254/latest/' }) });
  t.after(net.close);
  await assert.rejects(createPoliteFetch({ fetch: net.fetch, ...fakeClock() })('https://club.example/'), /not on the public internet/);
  assert.deepEqual(net.urls(), ['https://club.example/']);
});

test('a name that leads to this computer gets no connection', async (t) => {
  let asked = 0;
  const server = createServer((_, response) => { asked++; response.end('secret'); });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  t.after(() => new Promise<void>((done) => { server.close(() => done()); }));
  const { port } = server.address() as AddressInfo;
  for (const found of [[{ address: '127.0.0.1', family: 4 }], [{ address: '8.8.8.8', family: 4 }, { address: '127.0.0.1', family: 4 }], []]) {
    const dispatcher = new Agent({ connect: { lookup: makePublicLookup((_, __, done) => done(null, found)) } });
    await assert.rejects(undiciFetch(`http://club.example:${port}/`, { dispatcher }), ({ cause }: Error) => /not on the public internet/.test(String(cause)));
  }
  assert.equal(asked, 0);
});

test('the real request function uses this check', async () => {
  await assert.rejects(createPoliteFetch()('http://localhost/'), /localhost is not on the public internet/);
});

test('a website that asks for a very long pause is not read', async (t) => {
  for (const delay of ['31', '999999999', 'Infinity']) {
    const clock = fakeClock();
    const net = await startFakeInternet({ 'https://club.example/robots.txt': robotsTxt(`User-agent: *\nCrawl-delay: ${delay}`), 'https://club.example/': answer(200, 'hello') });
    t.after(net.close);
    await assert.rejects(createPoliteFetch({ fetch: net.fetch, ...clock })('https://club.example/', { obeyRobots: true }), /pause of more than 30 seconds/);
    assert.ok(clock.now() < 5000);
  }
});
