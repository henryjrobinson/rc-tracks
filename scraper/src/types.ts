// The site imports this file too, so it must not import anything.

/** What a track can be made of. The one list, for the scraper and the site. */
export const SURFACES = ['dirt', 'carpet', 'asphalt', 'concrete', 'turf', 'foam'] as const;
export type Surface = (typeof SURFACES)[number];

/** The kinds of racing that have a track of their own. */
export const RACING = ['offroad', 'onroad', 'oval', 'miniz', 'drift', 'crawling', 'drag'] as const;
export type Racing = (typeof RACING)[number];

/** One track at a venue. A venue can have carpet for off-road and asphalt for on-road. What its source does not say is left out. */
export type Layout = { racing?: Racing; surface?: Surface; indoor?: boolean; scales?: string[] };

/** A track that a website names, with the page and the words that say so. */
export type Finding = Layout & { page: string; words: string };
/** The last look at the website of a venue. `problem` is why it could not be read, and then `found` is from before. */
export type WebsiteRead = { triedAt: string; pages: string[]; found: Finding[]; problem?: string };

export const surfacesOf = ({ layouts }: Pick<Track, 'layouts'>): Surface[] =>
  SURFACES.filter((surface) => layouts?.some((layout) => layout.surface === surface));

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
  /** What the venue says on LiveRC. Left out when it says nothing. */
  layouts?: Layout[];
  indoor?: boolean;
  scales?: string[];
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
