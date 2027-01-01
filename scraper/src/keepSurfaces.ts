import type { GeocodedTrack, Track } from './types.js';

const isKnown = (surface: Track['surface']) => surface !== undefined && surface !== 'unknown';

/**
 * The weekly crawl starts from an empty list and only reads LiveRC. Surfaces found on track websites or
 * with a web search are in the previous list alone, so without this every crawl loses them.
 * A surface that LiveRC names now always wins over an older one.
 */
export function keepFoundSurfaces(tracks: Track[], previous: GeocodedTrack[]): Track[] {
  const before = new Map(previous.map((track) => [track.slug, track]));
  return tracks.map((track) => {
    const old = before.get(track.slug);
    if (isKnown(track.surface) || !old || !isKnown(old.surface)) return track;
    return { ...track, surface: old.surface, surfaceSource: old.surfaceSource };
  });
}
