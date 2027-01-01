import * as cheerio from 'cheerio';
import { SURFACES, type IndexEntry, type LifetimeStats, type MonthlyStats, type Surface, type Track } from './types.js';

const TITLE_SUFFIX = / :: Broadcast and Results :: LiveRC$/i;
const NOSPAM = /noSpam\(\s*'([^']+)'\s*,\s*'([^']+)'\s*\)/i;
const MAPS_Q = /[?&]q=([^&"']+)/;
const CONTACT_PREFIX = /^(P|W|E):/i;
const SCALE_RE = /\b1\s*\/\s*(5|8|10|12|18|24|28|32|36|64)(?:th|nd|st|rd)?\b/gi;
const DIMENSION_RE = /\b(\d{2,4})\s*[x×]\s*(\d{2,4})\s*(?:m|ft|feet)?\b/i;

export function parseTrack(entry: IndexEntry, html: string, scrapedAt: string): Track {
  const $ = cheerio.load(html);

  const titleName = $('title').first().text().trim().replace(TITLE_SUFFIX, '').trim();
  const name = titleName || entry.name;

  const addressEl = $('address').first();
  const lines = extractAddressLines($, addressEl);
  const { street, city, state, postalCode, country } = extractFromLines(lines);

  const phone = addressEl.find('a[href^="tel:"]').first().attr('href')?.replace(/^tel:\s*/i, '').trim();

  const websiteRaw = addressEl
    .find('a[target="_blank"]')
    .toArray()
    .map((a) => $(a).attr('href') ?? '')
    .find((href) => /^https?:\/\//.test(href) && !/google\.com\/maps/i.test(href));
  const website = websiteRaw && !/^http:\/\/[^/]*@/.test(websiteRaw) ? websiteRaw : undefined;

  const email = extractEmail($, addressEl);

  const mapsHref = $('iframe[src*="google.com/maps"]').first().attr('src') ?? '';
  const mapsQ = MAPS_Q.exec(mapsHref)?.[1];
  const mapsAddress = mapsQ ? decodeURIComponent(mapsQ.replace(/\+/g, ' ')) : undefined;
  const countryCode = inferCountryCode(mapsAddress, country);

  const description = extractDescription($, addressEl);
  const surfaces = namedSurfaces(description ?? '');
  const indoor = /\bindoor\b/i.test(description ?? '');

  const facebook = $('a[href*="facebook.com"]').toArray()
    .map((a) => $(a).attr('href') ?? '')
    .find((href) => /^https?:\/\/(www\.)?facebook\.com\/[A-Za-z0-9_.-]+/.test(href));

  const scales = extractScales(description ?? '');
  const dimensions = extractDimensions(description ?? '');
  const lifetime = extractLifetimeStats($);
  const monthly = extractMonthlyStats($);

  return {
    ...entry,
    name,
    street,
    city,
    state,
    postalCode,
    country,
    countryCode,
    phone,
    email,
    website,
    facebook: facebook && !/sharer|share\.php|dialog/.test(facebook) ? facebook : undefined,
    description: description?.slice(0, 800),
    surfaces: surfaces.length ? surfaces : undefined,
    surfaceSource: surfaces.length ? 'liverc' : undefined,
    indoor,
    scales: scales.length ? scales : undefined,
    dimensions,
    lifetime: hasAny(lifetime) ? lifetime : undefined,
    monthly: hasAny(monthly) ? monthly : undefined,
    scrapedAt,
  };
}

function extractAddressLines($: cheerio.CheerioAPI, addressEl: cheerio.Cheerio<any>): string[] {
  const clone = addressEl.clone();
  clone.find('strong').remove();
  const html = clone.html() ?? '';
  return html
    .split(/<br\s*\/?>/i)
    .map((s) =>
      s
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
}

function extractFromLines(lines: string[]): {
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
} {
  const stop = lines.findIndex((l) => CONTACT_PREFIX.test(l));
  const addrLines = (stop === -1 ? lines : lines.slice(0, stop)).filter(Boolean);
  if (addrLines.length === 0) return {};

  if (addrLines.length === 1) return { street: addrLines[0] };

  const country = addrLines[addrLines.length - 1];
  const cityLine = addrLines[addrLines.length - 2];
  const street = addrLines.slice(0, -2).join(', ') || undefined;
  const parsed = parseCityStateZip(cityLine);

  return { street, ...parsed, country };
}

function parseCityStateZip(line: string): { city?: string; state?: string; postalCode?: string } {
  const us = /^(.+?),\s*([A-Z]{2})\s+([\dA-Z][\dA-Z\s-]{2,10})\s*$/.exec(line);
  if (us) return { city: us[1].trim(), state: us[2], postalCode: us[3].trim() };

  const cityStateZip = /^(.+?),\s*([^,]+?)\s+([A-Z\d][A-Z\d\s-]{2,10})\s*$/i.exec(line);
  if (cityStateZip) return { city: cityStateZip[1].trim(), state: cityStateZip[2].trim(), postalCode: cityStateZip[3].trim() };

  const ukLike = /^(.+?)\s+([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\s*$/i.exec(line);
  if (ukLike) return { city: ukLike[1].trim(), postalCode: ukLike[2].replace(/\s+/g, ' ').toUpperCase() };

  const cityComma = /^(.+?),\s*(.+)$/.exec(line);
  if (cityComma) return { city: cityComma[1].trim(), state: cityComma[2].trim() };

  const trailingZip = /^(.+?)\s+(\S{3,10})\s*$/.exec(line);
  if (trailingZip && /\d/.test(trailingZip[2])) return { city: trailingZip[1].trim(), postalCode: trailingZip[2].trim() };

  return { city: line };
}

function extractEmail($: cheerio.CheerioAPI, addressEl: cheerio.Cheerio<any>): string | undefined {
  const inner = addressEl.html() ?? '';
  const m = NOSPAM.exec(inner);
  if (m) return `${decodeEntities(m[1])}@${decodeEntities(m[2])}`.toLowerCase();

  const visible = addressEl
    .find('a')
    .toArray()
    .map((a) => decodeEntities($(a).text() ?? ''));
  const direct = visible.find((t) => /\S+@\S+\.\S+/.test(t));
  return direct?.match(/\S+@\S+\.\S+/)?.[0]?.toLowerCase();
}

function extractDescription($: cheerio.CheerioAPI, addressEl: cheerio.Cheerio<any>): string | undefined {
  const sibling = addressEl
    .closest('.row')
    .nextAll('.row')
    .first()
    .find('.col-md-12')
    .first();

  if (sibling.length) {
    const clone = sibling.clone();
    clone.find('hr, script, style').remove();
    const text = clone.text().replace(/\s+/g, ' ').trim();
    if (text.length > 30) return text;
  }

  return undefined;
}

function decodeEntities(s: string): string {
  return s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function inferCountryCode(mapsAddr: string | undefined, country: string | undefined): string | undefined {
  if (mapsAddr) {
    const tail = mapsAddr.split(',').pop()?.trim().toUpperCase();
    if (tail && /^[A-Z]{2}$/.test(tail)) return tail;
  }
  if (!country) return undefined;
  const c = country.trim().toLowerCase();
  const map: Record<string, string> = {
    'united states': 'US', 'united states of america': 'US', 'usa': 'US', 'u.s.a.': 'US',
    'canada': 'CA', 'united kingdom': 'GB', 'uk': 'GB', 'great britain': 'GB',
    'england': 'GB', 'scotland': 'GB', 'wales': 'GB', 'northern ireland': 'GB',
    'australia': 'AU', 'new zealand': 'NZ', 'germany': 'DE', 'france': 'FR',
    'italy': 'IT', 'spain': 'ES', 'netherlands': 'NL', 'belgium': 'BE',
    'sweden': 'SE', 'norway': 'NO', 'denmark': 'DK', 'finland': 'FI',
    'mexico': 'MX', 'japan': 'JP', 'china': 'CN', 'south korea': 'KR', 'korea': 'KR',
    'brazil': 'BR', 'argentina': 'AR', 'switzerland': 'CH', 'austria': 'AT',
    'ireland': 'IE', 'portugal': 'PT', 'czech republic': 'CZ', 'czechia': 'CZ',
    'poland': 'PL', 'hungary': 'HU', 'romania': 'RO', 'thailand': 'TH',
    'singapore': 'SG', 'malaysia': 'MY', 'indonesia': 'ID', 'philippines': 'PH',
    'vietnam': 'VN', 'india': 'IN', 'south africa': 'ZA', 'israel': 'IL',
    'turkey': 'TR', 'russia': 'RU', 'ukraine': 'UA',
  };
  return map[c];
}

/** RCP is the brand of foam tile that most 1/28 tracks use. Foam alone can also mean tires. */
const SURFACE_WORDS: Record<Surface, string> = {
  dirt: String.raw`\b(?:dirt|clay)\b`,
  carpet: String.raw`\b(?:carpet|crc\s*fasttrak)\b`,
  asphalt: String.raw`\b(?:asphalt|tarmac|blacktop)\b`,
  concrete: String.raw`\bconcrete\b(?!\s+(?:kerb|curb|wall|barrier))`,
  turf: String.raw`\b(?:astro\s*)?turf\b`,
  foam: String.raw`\b(?:rcp|(?:eva\s+)?foam\s+(?:tiles?|track))\b`,
};
const TRACK_WORDS = String.raw`\b(?:tracks?|ovals?|surfaces?|raceways?|circuits?)\b`;
const UP_TO_TWO_WORDS = String.raw`\W+(?:\w+\W+){0,2}`;

const findSurfaces = (text: string, pattern: (word: string) => string): Surface[] =>
  SURFACES.filter((surface) => new RegExp(pattern(SURFACE_WORDS[surface]), 'i').test(text));

/** The surfaces that a track names in its own description. It never works one out from the kind of racing. */
export const namedSurfaces = (description: string): Surface[] => findSurfaces(description, (word) => word);

/** For a whole website, where "clay" can be a tire in the shop: the word counts only close to a word for a track. */
export const namedTrackSurfaces = (page: string): Surface[] =>
  findSurfaces(page, (word) => `${word}${UP_TO_TWO_WORDS}${TRACK_WORDS}|${TRACK_WORDS}${UP_TO_TWO_WORDS}${word}|${word}(?<=track)`);

function extractScales(text: string): string[] {
  const found = new Set<string>();
  let m: RegExpExecArray | null;
  SCALE_RE.lastIndex = 0;
  while ((m = SCALE_RE.exec(text)) !== null) {
    found.add(`1/${m[1]}`);
  }
  return [...found].sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
}

function extractDimensions(text: string): string | undefined {
  const m = DIMENSION_RE.exec(text);
  if (!m) return undefined;
  const [, a, b] = m;
  const an = Number(a), bn = Number(b);
  if (an < 20 || bn < 10 || an > 800 || bn > 500) return undefined;
  return `${a}x${b}`;
}

function extractLifetimeStats($: cheerio.CheerioAPI): LifetimeStats {
  const out: LifetimeStats = {};
  const panel = $('.panel-heading').filter((_, el) => /Lifetime Track Stats/i.test($(el).text())).first().closest('.panel');
  if (!panel.length) return out;

  panel.find('table tr').each((_, tr) => {
    const $tr = $(tr);
    const label = $tr.find('th').first().text().trim().toLowerCase();
    const valueText = $tr.find('td').first().text().trim();
    const n = parseStatNumber(valueText);
    if (n == null) return;
    if (label.startsWith('lap')) out.laps = n;
    else if (label.startsWith('practice')) out.practiceSessions = n;
    else if (label.startsWith('race')) out.races = n;
    else if (label.startsWith('entr')) out.entries = n;
    else if (label.startsWith('event')) out.events = n;
  });
  return out;
}

function extractMonthlyStats($: cheerio.CheerioAPI): MonthlyStats {
  const out: MonthlyStats = {};
  $('.panel .stats').each((_, el) => {
    const label = $(el).text().trim().toLowerCase();
    const huge = $(el).closest('.panel-heading').find('.huge').first().text().trim();
    const n = parseStatNumber(huge);
    if (n == null) return;
    if (/results\s+this\s+month/.test(label)) out.resultsThisMonth = n;
    else if (/sessions\s+this\s+month/.test(label)) out.sessionsThisMonth = n;
    else if (/videos\s+this\s+month/.test(label)) out.videosThisMonth = n;
  });
  return out;
}

function parseStatNumber(s: string): number | undefined {
  const cleaned = s.replace(/[,\s]/g, '');
  if (!/^\d+$/.test(cleaned)) return undefined;
  return Number(cleaned);
}

function hasAny(obj: Record<string, unknown>): boolean {
  return Object.values(obj).some((v) => v != null);
}
