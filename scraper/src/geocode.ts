import { GEOCODE_CACHE, GEOCODED, readJson, saveJson, TRACKS } from './dataFiles.js';
import { createPoliteFetch, Refused } from './http.js';
import { keepFoundSurfaces } from './keepSurfaces.js';
import type { Track, GeocodedTrack } from './types.js';

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';

type CacheEntry = { lat?: number; lon?: number; queriedAt: string; query: string; error?: string };
type Cache = Record<string, CacheEntry>;
type NominatimResult = { lat: string; lon: string };

async function main() {
  const politeFetch = createPoliteFetch();
  const crawled = await readJson<Track[]>(TRACKS);
  const previous = await readJson<GeocodedTrack[]>(GEOCODED, []);
  const tracks = keepFoundSurfaces(crawled, previous);
  const cache = await readJson<Cache>(GEOCODE_CACHE, {});

  let hits = 0;
  let misses = 0;
  let failures = 0;
  const out: GeocodedTrack[] = [];

  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i];
    const query = buildQuery(track);
    const progress = `[${i + 1}/${tracks.length}]`;

    if (!query) {
      out.push(track);
      console.log(`${progress} ${track.slug} — skipped (no address)`);
      continue;
    }

    if (cache[query]) {
      const c = cache[query];
      hits++;
      out.push({ ...track, lat: c.lat, lon: c.lon, geocodedAt: c.queriedAt, geocodeError: c.error });
      continue;
    }

    misses++;
    try {
      const url = `${NOMINATIM}?q=${encodeURIComponent(query)}&format=json&limit=1`;
      const results = JSON.parse(await politeFetch(url, { accept: 'application/json' })) as NominatimResult[];
      const top = results[0];
      const entry: CacheEntry = top
        ? { lat: Number(top.lat), lon: Number(top.lon), queriedAt: new Date().toISOString(), query }
        : { queriedAt: new Date().toISOString(), query, error: 'no result' };
      cache[query] = entry;
      out.push({ ...track, lat: entry.lat, lon: entry.lon, geocodedAt: entry.queriedAt, geocodeError: entry.error });
      const loc = top ? `${entry.lat?.toFixed(3)}, ${entry.lon?.toFixed(3)}` : 'no result';
      console.log(`${progress} ${track.slug} — ${loc}`);
    } catch (err) {
      if (err instanceof Refused) throw err;
      failures++;
      const msg = err instanceof Error ? err.message : String(err);
      // Not in the cache: the next run asks again. Only "no result" is an answer worth keeping.
      out.push({ ...track, geocodeError: msg, geocodedAt: new Date().toISOString() });
      console.warn(`${progress} ${track.slug} — FAILED: ${msg}`);
    }

    if (misses % 20 === 0) await saveJson(GEOCODE_CACHE, cache);
  }

  await saveJson(GEOCODE_CACHE, cache);
  await saveJson(GEOCODED, out);
  console.log(`\nWrote ${out.length} tracks to ${GEOCODED}`);
  console.log(`Cache hits: ${hits}, misses: ${misses}, failures: ${failures}`);
}

function buildQuery(track: Track): string | undefined {
  const parts = [track.street, track.city, track.state, track.postalCode, track.country]
    .map((s) => s?.trim())
    .filter((s): s is string => Boolean(s));
  if (parts.length === 0) return undefined;
  if (parts.length === 1 && parts[0].length < 4) return undefined;
  return parts.join(', ');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
