import type { SiteTrack } from './tracks';

export const sentenceCase = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export const placeOf = ({ city, state, countryName }: SiteTrack) => [city, state, countryName].filter(Boolean).join(', ');
