import { createPoliteFetch, type PoliteFetch } from './http.js';
import { websiteFindings } from './layouts.js';
import { hostOf, isOwnSite, readText, trackPages } from './websitePages.js';
import type { Finding, Track, WebsiteRead } from './types.js';

const PAGE = { timeoutMs: 12_000, maxBytes: 1_500_000, cutAtLimit: true, obeyRobots: true };
const DAY_MS = 86_400_000;
const AGAIN_AFTER_DAYS = 28;
/** Different websites at the same time. One website is always asked for one page at a time. */
const AT_ONCE = 8;

type Reads = Record<string, WebsiteRead>;
type Venue = Pick<Track, 'slug' | 'city' | 'website'>;
type Options = { limit: number; maxMs: number; now?: () => number; makeFetch?: () => PoliteFetch; save?: (reads: Reads) => Promise<void> };

/** The venues whose website was not read for four weeks, the longest ago first. A new one comes before all others. */
export function dueVenues(tracks: Venue[], reads: Reads, now: number): Venue[] {
  const cities = new Map<string, Set<string>>();
  const withSite = tracks.filter(({ website }) => website && URL.canParse(website) && isOwnSite(website));
  for (const { website, city } of withSite) cities.set(hostOf(website!), (cities.get(hostOf(website!)) ?? new Set()).add((city ?? '').toLowerCase()));
  const lastTry = ({ slug }: Venue) => Date.parse(reads[slug]?.triedAt ?? '1970-01-01');
  return withSite
    // The home page of a chain or a federation says nothing about one of its venues.
    .filter(({ website }) => cities.get(hostOf(website!))!.size === 1 || new URL(website!).pathname !== '/')
    .filter((venue) => now - lastTry(venue) >= AGAIN_AFTER_DAYS * DAY_MS)
    .sort((a, b) => lastTry(a) - lastTry(b));
}

/** Reads the home page and the pages that most likely describe the tracks. Throws when the home page cannot be read. */
export async function readWebsite(website: string, before: WebsiteRead | undefined, politeFetch: PoliteFetch, triedAt: string, isOutOfTime = () => false): Promise<WebsiteRead> {
  const found: Finding[] = [];
  const pages: string[] = [];
  const add = (html: string, page: string) => {
    pages.push(page);
    found.push(...websiteFindings(readText(html)).map((finding) => ({ ...finding, page })));
  };
  const home = await politeFetch(website, PAGE);
  add(home, website);
  for (const page of trackPages(home, website)) {
    try {
      if (isOutOfTime()) throw new Error('no time left in this run');
      add(await politeFetch(page, PAGE), page);
    } catch (error) {
      // A page that fails today can be back next month, so what it said stays.
      console.warn(`  ${page}: ${(error as Error).message.slice(0, 100)}`);
      found.push(...(before?.found.filter((old) => old.page === page) ?? []));
    }
  }
  const seen = new Set<string>();
  const once = found.filter(({ page, words, ...layout }) => { const key = JSON.stringify(layout); return !seen.has(key) && seen.add(key); });
  return { triedAt, pages, found: once };
}

/** Reads the websites that are due, and gives all reads. A website that fails keeps what it said before. */
export async function crawlWebsites(tracks: Venue[], reads: Reads, { limit, maxMs, now = Date.now, makeFetch = () => createPoliteFetch(), save }: Options): Promise<Reads> {
  const begin = now();
  const listed = new Set(tracks.map(({ slug }) => slug));
  const all: Reads = Object.fromEntries(Object.entries(reads).filter(([slug]) => listed.has(slug)));
  // Venues that share a website stand in one group, so that it never gets two requests at once.
  const groups = [...Map.groupBy(dueVenues(tracks, all, begin).slice(0, limit), ({ website }) => hostOf(website!)).values()];
  const isOutOfTime = () => now() - begin >= maxMs;
  let done = 0;
  const work = async () => {
    for (let group = groups.shift(); group && !isOutOfTime(); group = groups.shift()) {
      const politeFetch = makeFetch();
      for (const { slug, website } of group) {
        if (isOutOfTime()) return;
        const triedAt = new Date(now()).toISOString();
        try {
          all[slug] = await readWebsite(website!, all[slug], politeFetch, triedAt, isOutOfTime);
          console.log(`${slug}: ${all[slug].pages.length} pages, ${all[slug].found.length} tracks named`);
        } catch (error) {
          const problem = (error as Error).message.slice(0, 200);
          all[slug] = { pages: all[slug]?.pages ?? [], found: all[slug]?.found ?? [], triedAt, problem };
          console.warn(`${slug}: ${problem}`);
        }
        if (++done % 25 === 0) await save?.(all);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  await save?.(all);
  return all;
}
