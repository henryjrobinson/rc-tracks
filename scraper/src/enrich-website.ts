import { GEOCODED, readJson, saveJson } from './dataFiles.js';
import { createPoliteFetch } from './http.js';
import { namedTrackSurfaces } from './parseTrack.js';
import { hasSurface, type GeocodedTrack } from './types.js';

const PER_SITE_TIMEOUT = 12_000;
const MAX_BYTES = 600_000;

async function main() {
  const politeFetch = createPoliteFetch();
  const tracks = await readJson<GeocodedTrack[]>(GEOCODED);
  const candidates = tracks.filter((t) => t.website && !hasSurface(t));
  console.log(`Total tracks: ${tracks.length}`);
  console.log(`Candidates with website + unknown surface: ${candidates.length}`);

  let updated = 0;
  let fetched = 0;
  let failed = 0;

  for (let i = 0; i < candidates.length; i++) {
    const track = candidates[i];
    const progress = `[${i + 1}/${candidates.length}]`;
    const url = track.website!;
    try {
      fetched++;
      const html = await politeFetch(url, { timeoutMs: PER_SITE_TIMEOUT, maxBytes: MAX_BYTES, cutAtLimit: true });
      const text = stripHtml(html);
      const surfaces = namedTrackSurfaces(text);
      if (surfaces.length > 0) {
        track.surfaces = surfaces;
        track.surfaceSource = 'website';
        updated++;
        console.log(`${progress} ${track.slug} → ${surfaces.join(', ')}`);
      } else {
        console.log(`${progress} ${track.slug} — its website names no surface`);
      }
    } catch (err) {
      // A refusal counts as a failure too: it closes that one website, and the others stay open.
      failed++;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`${progress} ${track.slug} — fetch failed: ${msg.slice(0, 80)}`);
    }

    if (updated % 25 === 0 && updated > 0) {
      await saveJson(GEOCODED, tracks);
    }
  }

  await saveJson(GEOCODED, tracks);
  console.log(`\nFetched: ${fetched}, updated: ${updated}, failed: ${failed}`);
  console.log(`Wrote ${tracks.length} tracks to ${GEOCODED}`);
}

function stripHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
