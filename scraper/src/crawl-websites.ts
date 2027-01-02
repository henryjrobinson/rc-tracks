import { crawlWebsites } from './crawlWebsites.js';
import { readJson, saveJson, TRACKS, WEBSITES } from './dataFiles.js';
import type { Track, WebsiteRead } from './types.js';

const limitWords = process.argv.find((word) => word.startsWith('--limit='))?.slice('--limit='.length) ?? '130';
const limit = Number(limitWords);
if (!Number.isInteger(limit) || limit < 1) throw new Error(`--limit must be a whole number, not "${limitWords}"`);

const before = await readJson<Record<string, WebsiteRead>>(WEBSITES, {});
const begin = Date.now();
const save = async (reads: Record<string, WebsiteRead>) => saveJson(WEBSITES, Object.fromEntries(Object.entries(reads).sort(([a], [b]) => (a < b ? -1 : 1))));
const after = await crawlWebsites(await readJson<Track[]>(TRACKS), before, { limit, maxMs: 40 * 60_000, save });
const tried = Object.values(after).filter(({ triedAt }) => Date.parse(triedAt) >= begin);
const failed = tried.filter(({ problem }) => problem).length;
console.log(`\nTried ${tried.length} websites, ${failed} could not be read. ${Object.values(after).filter(({ found }) => found.length > 0).length} of all ${Object.keys(after).length} name a track.`);
// Then the fault is here or in the connection, and not at the websites.
if (tried.length >= 20 && failed > tried.length * 0.7) throw new Error('Most websites could not be read');
