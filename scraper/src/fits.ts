import type { Layout, Track } from './types.js';

export type Wanted = { racing: string; surfaces: ReadonlySet<string>; indoor: string };

/** One track of the venue must have everything that is asked. Off-road on carpet beside on-road on asphalt is not off-road on asphalt. */
export function fits({ layouts = [], indoor = false }: Pick<Track, 'layouts' | 'indoor'>, wanted: Wanted): boolean {
  const venue: Layout = {};
  return [...layouts, venue].some((layout) =>
    (!wanted.racing || layout.racing === wanted.racing) &&
    (wanted.surfaces.size === 0 || (layout.surface !== undefined && wanted.surfaces.has(layout.surface))) &&
    (!wanted.indoor || (layout.indoor ?? indoor) === (wanted.indoor === 'indoor')));
}
