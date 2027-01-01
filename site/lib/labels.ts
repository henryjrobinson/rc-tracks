import type { Layout, Racing, Surface } from '../../scraper/src/types';
import type { SiteTrack } from './tracks';

export const sentenceCase = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Racers know foam tile by its brand, RCP. */
export const surfaceLabel = (surface: Surface) => (surface === 'foam' ? 'Foam tile (RCP)' : sentenceCase(surface));

export const RACING_LABELS: Record<Racing, string> = { offroad: 'Off-road', onroad: 'On-road', oval: 'Oval', miniz: 'Mini-Z', drift: 'Drift', crawling: 'Crawling', drag: 'Drag' };

/** "Off-road: dirt, outdoor, 1/8", for a place without room for tags. */
export function layoutLine({ racing, surface, indoor, scales = [] }: Layout): string {
  const more = [surface && surfaceLabel(surface), indoor !== undefined && (indoor ? 'indoor' : 'outdoor'), ...scales].filter(Boolean).join(', ');
  return [racing && RACING_LABELS[racing], more].filter(Boolean).join(': ');
}

export const placeOf = ({ city, state, countryName }: SiteTrack) => [city, state, countryName].filter(Boolean).join(', ');
