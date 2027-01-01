// The site imports this file too, so it must not import anything.

/** What a track can be made of. The one list, for the scraper and the site. */
export const SURFACES = ['dirt', 'carpet', 'asphalt', 'turf', 'foam'] as const;
export type Surface = (typeof SURFACES)[number];
export const isKnownSurface = (surface: Surface | 'unknown' | undefined): surface is Surface => surface !== undefined && surface !== 'unknown';

/**
 * The surface that the site may state. One from a web search is only a word somewhere in five search results,
 * often about another track, so it stays in the data as a lead and is not shown.
 */
export const statedSurface = ({ surface, surfaceSource }: Pick<Track, 'surface' | 'surfaceSource'>): Surface | undefined =>
  isKnownSurface(surface) && surfaceSource !== 'brave' ? surface : undefined;

export type LiveStatus = 'live' | 'race' | 'idle' | 'unknown';

export type IndexEntry = {
  slug: string;
  url: string;
  name: string;
  liveStatus?: LiveStatus;
  lastActiveText?: string;
  lastActiveAt?: string;
  currentEvent?: string;
};

export type LifetimeStats = {
  laps?: number;
  practiceSessions?: number;
  races?: number;
  entries?: number;
  events?: number;
};

export type MonthlyStats = {
  resultsThisMonth?: number;
  sessionsThisMonth?: number;
  videosThisMonth?: number;
};

export type Track = IndexEntry & {
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  countryCode?: string;
  phone?: string;
  email?: string;
  website?: string;
  facebook?: string;
  description?: string;
  surface?: Surface | 'unknown';
  surfaceSource?: 'liverc' | 'website' | 'brave';
  indoor?: boolean;
  scales?: string[];
  classes?: string[];
  dimensions?: string;
  lifetime?: LifetimeStats;
  monthly?: MonthlyStats;
  scrapedAt: string;
  fetchError?: string;
};

export type GeocodedTrack = Track & {
  lat?: number;
  lon?: number;
  geocodedAt?: string;
  geocodeError?: string;
};
