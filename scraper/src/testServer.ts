// A small local server that plays every site, for the tests. Nothing here can reach the internet:
// each request goes to this server, and the address that was meant is in the header "x-asked".
import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type Asked = { url: string; headers: IncomingHttpHeaders; at: number };
type Answer = (response: ServerResponse, asked: Asked) => void;

export const answer = (status: number, body = '', headers: Record<string, string> = { 'content-type': 'text/html' }): Answer =>
  (response) => { response.writeHead(status, headers).end(body); };
export const robotsTxt = (text: string) => answer(200, text, { 'content-type': 'text/plain' });

export async function startFakeInternet(pages: Record<string, Answer | Answer[]>, now = Date.now) {
  const asked: Asked[] = [];
  const server = createServer((request, response) => {
    const entry = { url: String(request.headers['x-asked']), headers: request.headers, at: now() };
    asked.push(entry);
    const page = pages[entry.url];
    // A list gives one answer after the other, and the last one again and again.
    const next = Array.isArray(page) ? (page.length > 1 ? page.shift() : page[0]) : page;
    (next ?? answer(404, 'no such page'))(response, entry);
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const { port } = server.address() as AddressInfo;
  const fetchHere: typeof fetch = (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set('x-asked', String(input));
    return fetch(`http://127.0.0.1:${port}/`, { ...init, headers });
  };
  const close = () => new Promise<void>((done) => { server.close(() => done()); server.closeAllConnections(); });
  return { asked, port, fetch: fetchHere, urls: () => asked.map(({ url }) => url), close };
}

/** A clock that moves only when somebody waits, so a test of 3 second pauses takes no time. */
export function fakeClock() {
  let time = 0;
  return { now: () => time, sleep: async (ms: number) => { time += ms; } };
}
