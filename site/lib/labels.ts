import type { Surface } from '../../scraper/src/types';
import type { SiteTrack } from './tracks';

export const sentenceCase = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Racers know foam tile by its brand, RCP. */
export const surfaceLabel = (surface: Surface) => (surface === 'foam' ? 'Foam tile (RCP)' : sentenceCase(surface));

export const placeOf = ({ city, state, countryName }: SiteTrack) => [city, state, countryName].filter(Boolean).join(', ');
