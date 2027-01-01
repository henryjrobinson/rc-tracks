import { LIVERC_PAUSE_MS, Refused, type PoliteFetch } from './http.js';
import { parseIndex } from './parseIndex.js';
import { parseTrack } from './parseTrack.js';
import type { IndexEntry, Track } from './types.js';

const INDEX_URL = 'https://live.liverc.com/';
const RETRIES = 2;
/** LiveRC is down, or something blocks this program. Asking for 1,200 more pages helps nobody. */
const MAX_FAILED_IN_A_ROW = 5;
/** The workflow stops the whole job after 90 minutes (.github/workflows/scrape.yml). The other steps need some of that. */
export const MAX_CRAWL_MS = 80 * 60_000;
/** LiveRC loses a few tracks in a normal week, at most 2.4% of any detail so far. A bigger loss is a broken crawl. */
const KEEP_AT_LEAST = 0.95;
const COUNTED = ['name', 'city', 'countryCode', 'description', 'lifetime'] as const;

export type CrawlOptions = {
  politeFetch: PoliteFetch;
  now?: () => number;
  say?: (line: string) => void;
  /** Read only this many tracks. */
  limit?: number;
  /** A person looked and says that LiveRC really lists fewer tracks now. */
  acceptFewer?: boolean;
};

/** Reads every track on LiveRC. It gives a complete list or throws, so a caller cannot save half a crawl. */
export async function crawlTracks(previous: Track[], options: CrawlOptions): Promise<Track[]> {
  const { politeFetch, now = Date.now, say = console.log, limit = Infinity, acceptFewer = false } = options;
  const before = new Map(previous.filter((track) => !track.fetchError).map((track) => [track.slug, track]));
  const begin = now();

  const entries = parseIndex(await politeFetch(INDEX_URL, { retries: RETRIES })).slice(0, limit);
  if (entries.length === 0) throw new Error('the LiveRC index lists no tracks. Its layout may have changed.');
  if (!acceptFewer && entries.length < before.size * KEEP_AT_LEAST) {
    throw new Error(`the LiveRC index lists ${entries.length} tracks and the last crawl had ${before.size}. Nothing is saved.`);
  }
  say(`Found ${entries.length} tracks.`);

  const tracks: Track[] = [];
  let failed = 0;
  let failedInARow = 0;
  for (const [i, entry] of entries.entries()) {
    const shortestEnd = now() - begin + (entries.length - i) * LIVERC_PAUSE_MS;
    if (shortestEnd > MAX_CRAWL_MS) throw new Error(`no time for the last ${entries.length - i} tracks. Nothing is saved.`);
    const progress = `[${i + 1}/${entries.length}] ${entry.slug}`;
    try {
      const track = parseTrack(entry, await politeFetch(entry.url, { retries: RETRIES }), new Date().toISOString());
      tracks.push(track);
      failedInARow = 0;
      say(`${progress}: ${[track.name, track.city, track.state, track.countryCode].filter(Boolean).join(', ')}`);
    } catch (error) {
      if (error instanceof Refused) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      failed++;
      failedInARow++;
      tracks.push(keepOld(entry, before.get(entry.slug), reason));
      say(`${progress}: FAILED, ${reason}`);
      if (failedInARow === MAX_FAILED_IN_A_ROW) throw new Error(`${failedInARow} tracks in a row failed. Nothing is saved. The last fault: ${reason}`);
    }
  }

  if (!acceptFewer) checkNothingLost([...before.values()], tracks);
  const listed = new Set(tracks.map(({ slug }) => slug));
  const gone = [...before.keys()].filter((slug) => !listed.has(slug));
  say(`Read: ${tracks.length - failed}, failed: ${failed}, no longer on LiveRC: ${gone.length}${gone.length ? ` (${gone.join(', ')})` : ''}`);
  return tracks;
}

/** A track whose page failed keeps the details of the last crawl, with what the index says about it now. */
function keepOld(entry: IndexEntry, old: Track | undefined, fetchError: string): Track {
  return old ? { ...old, ...entry, name: old.name } : { ...entry, scrapedAt: new Date().toISOString(), fetchError };
}

function checkNothingLost(before: Track[], after: Track[]): void {
  const usable = after.filter((track) => !track.fetchError);
  for (const detail of COUNTED) {
    const had = before.filter((track) => track[detail]).length;
    const has = usable.filter((track) => track[detail]).length;
    if (has < had * KEEP_AT_LEAST) throw new Error(`only ${has} tracks have a ${detail} and the last crawl had ${had}. Nothing is saved.`);
  }
}
