import { GEOCODED, readJson, saveJson } from './dataFiles.js';
import { createPoliteFetch, Refused } from './http.js';
import { inferSurface } from './parseTrack.js';
import type { GeocodedTrack } from './types.js';

const KEY = process.env.BRAVE_SEARCH_API_KEY;
const ENDPOINT = 'https://api.search.brave.com/res/v1/web/search';
const politeFetch = createPoliteFetch();

type BraveResult = {
  web?: { results?: Array<{ title?: string; description?: string }> };
};

async function main() {
  if (!KEY) {
    console.error('Missing BRAVE_SEARCH_API_KEY env var.');
    process.exit(1);
  }

  const tracks = await readJson<GeocodedTrack[]>(GEOCODED);
  const candidates = tracks.filter(
    (t) => !t.fetchError && t.surface === 'unknown' && (t.city || t.country),
  );
  console.log(`Total tracks: ${tracks.length}`);
  console.log(`Candidates with surface=unknown after website pass: ${candidates.length}`);

  let queried = 0;
  let updated = 0;
  let failed = 0;

  for (let i = 0; i < candidates.length; i++) {
    const track = candidates[i];
    const progress = `[${i + 1}/${candidates.length}]`;
    const q = buildQuery(track);
    try {
      queried++;
      const text = await braveSearch(q);
      const surface = inferSurface(text);
      if (surface !== 'unknown') {
        track.surface = surface;
        track.surfaceSource = 'brave';
        updated++;
        console.log(`${progress} ${track.slug} → ${surface}`);
      } else {
        console.log(`${progress} ${track.slug} — no surface keyword in snippets`);
      }
    } catch (err) {
      if (err instanceof Refused) {
        // Found surfaces are only ever added, so what is here is safe to keep.
        await saveJson(GEOCODED, tracks);
        throw err;
      }
      failed++;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`${progress} ${track.slug} — failed: ${msg.slice(0, 80)}`);
    }

    if (updated % 25 === 0 && updated > 0) {
      await saveJson(GEOCODED, tracks);
    }
  }

  await saveJson(GEOCODED, tracks);
  console.log(`\nQueried: ${queried}, updated: ${updated}, failed: ${failed}`);
}

function buildQuery(track: GeocodedTrack): string {
  const parts = [track.name, track.city, track.state, 'rc track surface'].filter(Boolean);
  return parts.join(' ');
}

async function braveSearch(q: string): Promise<string> {
  const url = `${ENDPOINT}?q=${encodeURIComponent(q)}&count=5&safesearch=moderate`;
  const data = JSON.parse(await politeFetch(url, { accept: 'application/json', headers: { 'X-Subscription-Token': KEY! } })) as BraveResult;
  const results = data.web?.results ?? [];
  return results.map((r) => `${r.title ?? ''} ${r.description ?? ''}`).join(' ');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
