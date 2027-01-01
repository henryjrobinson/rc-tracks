import { surfacesOf, type GeocodedTrack, type Track } from './types.js';

/**
 * The weekly crawl starts from an empty list and only reads LiveRC. Surfaces found on track websites
 * are in the previous list alone, so without this every crawl loses them.
 * A surface that LiveRC names now always wins over an older one.
 */
export function keepFoundSurfaces(tracks: Track[], previous: GeocodedTrack[]): Track[] {
  const before = new Map(previous.map((track) => [track.slug, track]));
  return tracks.map((track) => {
    const old = before.get(track.slug);
    if (surfacesOf(track).length > 0 || !old || surfacesOf(old).length === 0) return track;
    return { ...track, layouts: old.layouts, surfaceSource: old.surfaceSource };
  });
}
