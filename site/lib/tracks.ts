import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { GeocodedTrack, Layout } from '../../scraper/src/types';

export type SiteTrack = GeocodedTrack & { countryName?: string };

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });

/**
 * Reads the tracks when the site is built. A missing or broken file stops the build, because a page without tracks must not go live.
 * The country names are worked out here and not in the browser: browsers name some countries differently, and the built page must match.
 */
export async function loadTracks(): Promise<SiteTrack[]> {
  const tracks = JSON.parse(await readFile(resolve(process.cwd(), 'data/tracks.geocoded.json'), 'utf-8')) as GeocodedTrack[];
  if (tracks.length === 0) throw new Error('data/tracks.geocoded.json has no tracks');
  // What somebody who knows the venue told wins over every website. The weekly scrape never writes this file.
  const confirmed = JSON.parse(await readFile(resolve(process.cwd(), 'data/confirmed-tracks.json'), 'utf-8')) as Record<string, { layouts: Layout[] }>;
  return tracks.map((track) => ({ ...track, layouts: confirmed[track.slug]?.layouts ?? track.layouts, countryName: track.countryCode && countryNames.of(track.countryCode) }));
}
