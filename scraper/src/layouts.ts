import { RACING, SURFACES, surfacesOf, type Finding, type Layout, type Racing, type Surface } from './types.js';

/** RCP is the brand of foam tile that most 1/28 tracks use. Foam alone can also mean tires. */
const SURFACE_WORDS: Record<Surface, string> = {
  dirt: String.raw`\b(?:dirt|clay)\b`,
  carpet: String.raw`\b(?:carpet|crc\s*fasttrak)\b`,
  asphalt: String.raw`\b(?:asphalt|tarmac|blacktop)\b`,
  concrete: String.raw`\bconcrete\b(?!\s+(?:kerb|curb|wall|barrier))`,
  turf: String.raw`\b(?:astro\s*)?turf\b|\bastro\b`,
  foam: String.raw`\b(?:rcp|(?:eva\s+)?foam\s+(?:tiles?|track))\b`,
};
const RACING_WORDS: Record<Racing, string> = {
  offroad: String.raw`\boff[\s-]*road\b`,
  onroad: String.raw`\b(?:on[\s-]*road|touring(?:\s+cars?)?|road\s+course)\b`,
  oval: String.raw`\b(?:tri-?)?ovals?\b`,
  miniz: String.raw`\bmini[\s-]?z(?:'?s)?\b`,
  drift: String.raw`\bdrift(?:ing)?\b`,
  crawling: String.raw`\b(?:rock\s+)?crawl(?:er|ers|ing)\b`,
  drag: String.raw`\bdrag\s+(?:strip|racing|track)\b`,
};
const TRACK_WORDS = String.raw`\b(?:tracks?|ovals?|surfaces?|raceways?|circuits?)\b`;
const UP_TO_TWO_WORDS = String.raw`\W+(?:\w+\W+){0,2}`;
const SCALE = /\b1\s*[/:]\s*(\d{1,2})(?:th|rd|nd|st)?\b/gi;
/** On a website these words mean a product, an event somewhere else, a rule, or a track that is gone. */
const NOT_A_TRACK = /\b(?:rules?|tires?|tyres?|wheels?|spikes?|bod(?:y|ies)|lexan|rtr|kits?|brushless|styling|market|today's|rcx|closed|no (?:indoor|outdoor|longer)|coming soon)\b/i;
const NOT_THERE_YET = /\b(?:coming soon|will (?:be|have)|planned|future)\b/i;

const matches = (word: string, text: string) => new RegExp(word, 'i').test(text);

// "Off-road, on-road and oval" is one list, so what stands beside it counts for each of them.
const ANY_RACING = `(?:${Object.values(RACING_WORDS).join('|')})`;
const RACING_LIST = new RegExp(String.raw`${ANY_RACING}(?:(?:\s*(?:,\s*(?:and|or)\b|,|&|\band\b|\bor\b)|(?:\s+tracks?)?\s*/)\s*${ANY_RACING})+`, 'gi');
const SCALE_LIST = /\b1\s*[/:]\s*\d{1,2}(?:th|rd|nd|st)?(?:(?:\s*scale)?\s*(?:,\s*and\b|,|&|\band\b|\bor\b)\s*1\s*[/:]\s*\d{1,2}(?:th|rd|nd|st)?)+/gi;

/** Joins the lists, so that the text can be cut at each other comma and "and". */
function cut(text: string): string[] {
  const join = (list: string) => list.replace(/,|&|\band\b|\bor\b/gi, '+');
  return text
    .replace(/\bon[\s-]*(?:\/|&|and)\s*off[\s-]*road\b/gi, 'on-road / off-road')
    .replace(/\boff[\s-]*(?:\/|&|and)\s*on[\s-]*road\b/gi, 'off-road / on-road')
    .replace(SCALE_LIST, join)
    .replace(RACING_LIST, join)
    .split(/[.!?;•|](?!\d)|,|&|\s-\s|\b(?:and|or|plus|as well as|with|to)\b/i);
}

function readPart(part: string): Layout[] {
  const surfaces = SURFACES.filter((surface) => matches(SURFACE_WORDS[surface], part));
  const scales = [...new Set([...part.matchAll(SCALE)].map(([, size]) => `1/${size}`))].sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
  const named = RACING.filter((kind) => matches(RACING_WORDS[kind], part));
  // 1/28 is the size of a Mini-Z, and "1/28 raceway" is how many of these tracks say it.
  const racing: Racing[] = named.length === 0 && scales.length > 0 && scales.every((scale) => scale === '1/28' || scale === '1/27') ? ['miniz'] : named;
  const [isIn, isOut] = [/\bindoors?\b/i.test(part), /\boutdoors?\b/i.test(part)];
  const indoor = isIn === isOut ? undefined : isIn;
  const isTrack = surfaces.length > 0 || isIn || isOut || matches(String.raw`${TRACK_WORDS}|\b(?:rac(?:e|es|ing)|courses?|strip)\b`, part);
  const more = { ...(indoor !== undefined && { indoor }), ...(scales.length > 0 && { scales }) };
  const withRacing = isTrack && !NOT_THERE_YET.test(part) ? racing : [];
  // With two surfaces in one part, nobody can tell which one the racing is on.
  if (surfaces.length !== 1 || withRacing.length === 0) return [...surfaces.map((surface) => ({ surface, ...(surfaces.length === 1 && more) })), ...withRacing.map((kind) => ({ racing: kind, ...more }))];
  return withRacing.map((kind) => ({ racing: kind, surface: surfaces[0], ...more }));
}

const says = (layout: Layout, other: Layout) =>
  (other.racing === undefined || other.racing === layout.racing) && (other.surface === undefined || other.surface === layout.surface) &&
  (other.indoor === undefined || other.indoor === layout.indoor) && (other.scales ?? []).every((scale) => layout.scales?.includes(scale));

/** Each track once. Two are the same only when they agree on everything but the scales, so a surface never moves to another track. */
export function mergeLayouts(layouts: Layout[]): Layout[] {
  const merged: Layout[] = [];
  for (const layout of layouts) {
    const same = merged.find((one) => one.racing === layout.racing && one.surface === layout.surface && one.indoor === layout.indoor);
    if (!same) merged.push({ ...layout });
    else if (layout.scales) same.scales = [...new Set([...(same.scales ?? []), ...layout.scales])].sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
  }
  return merged
    .filter((layout) => !merged.some((other) => other !== layout && says(other, layout)))
    .sort((a, b) => order(a) - order(b));
}
const order = ({ racing, surface }: Layout) => (racing ? RACING.indexOf(racing) : RACING.length) * 10 + (surface ? SURFACES.indexOf(surface) : 9);

/** The tracks that a venue names in its own description. What it does not say is left out, and never worked out from the kind of racing. */
export const namedLayouts = (description: string): Layout[] => mergeLayouts(cut(description).flatMap(readPart));

/**
 * For a page of a website, where "clay" can be a tire in the shop: a surface counts only close to a word for a track.
 * Racing counts only beside such a surface, and a link to the rules is not a track.
 */
export function websiteFindings(text: string): (Layout & { words: string })[] {
  const near = (word: string) => new RegExp(`(?:${word})${UP_TO_TWO_WORDS}${TRACK_WORDS}|${TRACK_WORDS}${UP_TO_TWO_WORDS}(?:${word})|(?:${word})(?<=track)`, 'i');
  return cut(text)
    .filter((part) => part.split(/\s+/).length <= 25 && !NOT_A_TRACK.test(part))
    .flatMap((part) => readPart(part)
      .filter(({ surface }) => surface && near(SURFACE_WORDS[surface]).test(part))
      .map((layout) => ({ ...layout, words: part.replace(/\s+/g, ' ').trim().slice(0, 160) })));
}

/** LiveRC and the website together. Where LiveRC names a surface, the website only adds tracks of which it names the racing too. */
export function venueLayouts(liveRc: Layout[] = [], website: (Layout | Finding)[] = []): Layout[] {
  const isNamed = surfacesOf({ layouts: liveRc }).length > 0;
  const added = website.filter(({ racing }) => racing || !isNamed).map((track): Layout => {
    const { page, words, ...layout } = track as Finding;
    return layout;
  });
  return mergeLayouts([...liveRc, ...added]);
}
