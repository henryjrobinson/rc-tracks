// The site imports this file too, so it must not import anything.

/** What a track can be made of. The one list, for the scraper and the site. */
export const SURFACES = ['dirt', 'carpet', 'asphalt', 'concrete', 'turf', 'foam'] as const;
export type Surface = (typeof SURFACES)[number];
export const hasSurface = ({ surfaces }: Pick<Track, 'surfaces'>): boolean => surfaces !== undefined && surfaces.length > 0;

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
  /** Every surface that the source names. One place can have a carpet oval and a foam track. Left out when no source names one. */
  surfaces?: Surface[];
  surfaceSource?: 'liverc' | 'website';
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
