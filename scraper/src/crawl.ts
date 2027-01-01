import { crawlTracks } from './crawlTracks.js';
import { readJson, saveJson, TRACKS } from './dataFiles.js';
import { createPoliteFetch } from './http.js';
import type { Track } from './types.js';

async function main() {
  const args = new Set(process.argv.slice(2));
  const politeFetch = createPoliteFetch();

  // A sample shows that the pages can still be read. Saving five tracks would throw the others away.
  if (args.has('--sample')) {
    console.log(JSON.stringify(await crawlTracks([], { politeFetch, limit: 5 }), null, 2));
    return;
  }

  const previous = await readJson<Track[]>(TRACKS, []);
  const tracks = await crawlTracks(previous, { politeFetch, acceptFewer: args.has('--accept-fewer') });
  await saveJson(TRACKS, tracks);
  console.log(`\nWrote ${tracks.length} tracks to ${TRACKS}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
