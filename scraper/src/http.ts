import { assertPublicUrl, publicOnly } from './publicAddress.js';
import { isAllowed, parseRobots, type Robots } from './robots.js';

/** Says who asks and where to read about it. The address is the one of this repo. */
export const USER_AGENT = 'rc-tracks/1.0 (+https://github.com/henryjrobinson/rc-tracks)';

const LIVERC = 'liverc.com';
/** The pause between the end of one request and the start of the next one to the same site. */
export const LIVERC_PAUSE_MS = 3000;
const OTHER_PAUSE_MS = 1100;
/** A site that wants a longer pause is not read, because its robots.txt could otherwise hold up the whole run. */
const LONGEST_PAUSE_MS = 30_000;
const RETRY_PAUSE_MS = 2000;
const MAX_REDIRECTS = 5;
/** Answers that mean "do not ask". A 503 is one, because sites also use it to block or slow down programs. */
const REFUSALS = new Set([401, 403, 407, 429, 503]);

/** Node's fetch never shows a 407. It throws a fault whose cause has no message, and a broken connection always has one. */
const isHidden407 = (error: unknown) => error instanceof TypeError && error.cause instanceof Error && error.cause.message === '';

/** The site does not want this request, or its robots.txt could not be read. Never ask again in this run. */
export class Refused extends Error {}
/** A fault that can go away by itself, so a second try makes sense. */
class PassingFault extends Error {}
class NotFound extends Error {}

export type PoliteOptions = {
  accept?: string;
  timeoutMs?: number;
  maxBytes?: number;
  /** Use the first part of a page that is too big. Without this, such a page is a fault. */
  cutAtLimit?: boolean;
  /** How many more times to ask after a passing fault. A refusal is never asked again. */
  retries?: number;
  /** Extra headers, such as a key. They go only to the site of the address, never to one it redirects to. */
  headers?: Record<string, string>;
  /** Read and obey the robots.txt of the site, as is always done for LiveRC. For every website that we crawl. */
  obeyRobots?: boolean;
};
export type PoliteFetch = (url: string, options?: PoliteOptions) => Promise<string>;
type Page = { text: string; type: string };
type World = { fetch: typeof fetch; sleep: (ms: number) => Promise<unknown>; now: () => number };

const isLiveRc = (site: string) => site === LIVERC;
/** All of LiveRC is one site, because every track page comes from the same company. */
const siteOf = ({ hostname }: URL) => (hostname === LIVERC || hostname.endsWith(`.${LIVERC}`) ? LIVERC : hostname);

const reasonOf = (error: unknown) => {
  if (!(error instanceof Error)) return String(error);
  return error.cause instanceof Error ? `${error.message}: ${error.cause.message}` : error.message;
};

/**
 * Makes the one function that sends requests. It remembers which sites refused, when each was last asked,
 * and each robots.txt, so make it once per run. Call it for one page at a time.
 */
export function createPoliteFetch(world: World = { fetch, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), now: Date.now }): PoliteFetch {
  const refused = new Map<string, string>();
  const lastEnd = new Map<string, number>();
  const robots = new Map<string, Robots>();

  function refuse(site: string, reason: string): never {
    refused.set(site, reason);
    throw new Refused(reason);
  }

  async function readRobots(site: string, origin: string): Promise<Robots> {
    const url = isLiveRc(site) ? `https://${LIVERC}/robots.txt` : `${origin}/robots.txt`;
    try {
      const { text, type } = await request(url, { accept: 'text/plain', retries: isLiveRc(site) ? 2 : 0, ...(!isLiveRc(site) && { timeoutMs: 12_000, maxBytes: 600_000, cutAtLimit: true }) }, true);
      // A web page here is an error page or a check for robots. For LiveRC its rules are then unknown, so it does not count as "no rules".
      // Many small websites answer every address with their home page, and that has no rules in it.
      if (isLiveRc(site) && !/^text\/plain\b/i.test(type)) throw new Error(`it is not a text file (${type || 'no type'})`);
      return parseRobots(text, 'rc-tracks');
    } catch (error) {
      if (error instanceof NotFound) return parseRobots('', 'rc-tracks');
      return refuse(site, `robots.txt of ${site} could not be read, so nothing more is asked: ${reasonOf(error)}`);
    }
  }

  /** Sends one request and does not follow a redirect. */
  async function hop(url: URL, isOwnSite: boolean, options: PoliteOptions, forRobots: boolean): Promise<Page | { location: string }> {
    const site = siteOf(url);
    const stopped = refused.get(site);
    if (stopped) throw new Refused(stopped);
    if ((isLiveRc(site) || options.obeyRobots) && !forRobots) {
      if (!robots.has(site)) {
        const rules = await readRobots(site, url.origin);
        if (rules.pauseMs > LONGEST_PAUSE_MS) refuse(site, `robots.txt of ${site} asks for a pause of more than ${LONGEST_PAUSE_MS / 1000} seconds`);
        robots.set(site, rules);
      }
      if (!isAllowed(robots.get(site)!, url.href)) throw new Refused(`robots.txt of ${site} does not allow ${url.href}`);
    }

    const pause = Math.max(isLiveRc(site) ? LIVERC_PAUSE_MS : OTHER_PAUSE_MS, robots.get(site)?.pauseMs ?? 0);
    const last = lastEnd.get(site);
    if (last !== undefined) await world.sleep(Math.max(0, last + pause - world.now()));

    try {
      const response = await world.fetch(url.href, {
        headers: { ...(isOwnSite ? options.headers : {}), 'User-Agent': USER_AGENT, Accept: options.accept ?? 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
        redirect: 'manual',
        // Node's fetch takes this, but the browser's types do not know it.
        dispatcher: publicOnly,
      } as RequestInit);
      const { status } = response;
      const location = response.headers.get('location');
      if (!response.ok) await response.body?.cancel();
      if (REFUSALS.has(status)) return refuse(site, `${site} refused with HTTP ${status} for ${url.href}`);
      if (status >= 300 && status < 400 && location) return { location };
      if (status >= 500) throw new PassingFault(`HTTP ${status} for ${url.href}`);
      if (status === 404 || status === 410) throw new NotFound(`HTTP ${status} for ${url.href}`);
      if (!response.ok) throw new Error(`HTTP ${status} for ${url.href}`);
      return { text: await readBody(response, url.href, options), type: response.headers.get('content-type') ?? '' };
    } catch (error) {
      if (isHidden407(error)) return refuse(site, `${site} refused with HTTP 407 for ${url.href}`);
      // What fetch itself throws is a broken connection ("TypeError") or the time limit ("TimeoutError").
      if (error instanceof TypeError || (error as Error).name === 'TimeoutError') throw new PassingFault(`${reasonOf(error)} (${url.href})`);
      throw error;
    } finally {
      lastEnd.set(site, world.now());
    }
  }

  async function follow(address: string, options: PoliteOptions, forRobots: boolean): Promise<Page> {
    const start = new URL(address);
    let url = start;
    for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
      assertPublicUrl(url);
      const result = await hop(url, url.origin === start.origin, options, forRobots);
      if (!('location' in result)) return result;
      const next = new URL(result.location, url);
      if (isLiveRc(siteOf(url)) && !isLiveRc(siteOf(next))) throw new Error(`${url.href} leads to another site: ${next.href}`);
      url = next;
    }
    throw new Error(`more than ${MAX_REDIRECTS} redirects for ${address}`);
  }

  async function request(address: string, options: PoliteOptions, forRobots: boolean): Promise<Page> {
    for (let tries = 1; ; tries++) {
      try {
        return await follow(address, options, forRobots);
      } catch (error) {
        if (!(error instanceof PassingFault) || tries > (options.retries ?? 0)) throw error;
        await world.sleep(RETRY_PAUSE_MS * tries);
      }
    }
  }

  return async (url, options = {}) => (await request(url, options, false)).text;
}

/** Reads the page in pieces, so the limit also ends the download. */
async function readBody(response: Response, url: string, { maxBytes = 10_000_000, cutAtLimit = false }: PoliteOptions): Promise<string> {
  if (!response.body) return '';
  const pieces: Uint8Array[] = [];
  let size = 0;
  // Leaving the loop early also closes the connection.
  for await (const piece of response.body) {
    pieces.push(piece);
    size += piece.length;
    if (size <= maxBytes) continue;
    if (!cutAtLimit) throw new Error(`more than ${maxBytes} bytes for ${url}`);
    break;
  }
  return new TextDecoder().decode(Buffer.concat(pieces).subarray(0, maxBytes));
}
