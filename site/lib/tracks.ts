import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { GeocodedTrack, Surface } from '../../scraper/src/types';

export type SiteTrack = GeocodedTrack & { countryName?: string };

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });

/**
 * Reads the tracks when the site is built. A missing or broken file stops the build, because a page without tracks must not go live.
 * The country names are worked out here and not in the browser: browsers name some countries differently, and the built page must match.
 */
export async function loadTracks(): Promise<SiteTrack[]> {
  const tracks = JSON.parse(await readFile(resolve(process.cwd(), 'data/tracks.geocoded.json'), 'utf-8')) as GeocodedTrack[];
  if (tracks.length === 0) throw new Error('data/tracks.geocoded.json has no tracks');
  // What somebody saw at the track wins over every website. The weekly scrape never writes this file.
  const confirmed = JSON.parse(await readFile(resolve(process.cwd(), 'data/confirmed-surfaces.json'), 'utf-8')) as Record<string, { surfaces: Surface[] }>;
  return tracks.map((track) => ({ ...track, surfaces: confirmed[track.slug]?.surfaces ?? track.surfaces, countryName: track.countryCode && countryNames.of(track.countryCode) }));
}
