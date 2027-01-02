import * as cheerio from 'cheerio';

const MAX_MORE_PAGES = 5;
/** Sites that are not the venue's own. They want no programs, or need a login. */
const NOT_OWN = ['facebook.com', 'youtube.com', 'youtu.be', 'instagram.com', 'x.com', 'twitter.com', 'tiktok.com', 'google.com', 'goo.gl', 'liverc.com', 'linktr.ee'];
const GOOD_LINKS: [RegExp, number][] = [[/\b(?:tracks?|facilit(?:y|ies)|raceways?|speedways?|layouts?|surfaces?)\b/i, 3], [/\b(?:off-?road|on-?road|ovals?|carpet|dirt|turf|mini-?z|indoors?|outdoors?)\b/i, 2], [/\babout\b/i, 2]];
const BAD_LINKS = /\b(?:shop|store|cart|products?|collections?|categor(?:y|ies)|tag|login|account|calendar|events?|results?|rules?|fees?|pric(?:es|ing)|cameras?|videos?|gallery|photos?|news|blog|privacy|terms|tires?|parts|feed|wp-json)\b/i;

export const hostOf = (address: string) => new URL(address).hostname.replace(/^www\./, '');
export const isOwnSite = (address: string) => {
  const host = hostOf(address);
  return !NOT_OWN.some((other) => host === other || host.endsWith(`.${other}`));
};

/** The text that people read. Each block ends with " | ", because a heading or a menu item is not a part of the sentence after it. */
export function readText(html: string): string {
  const $ = cheerio.load(html);
  $('script, style, noscript, svg, template, select').remove();
  $('address, article, aside, br, button, dd, div, dt, footer, h1, h2, h3, h4, h5, h6, header, hr, li, main, nav, p, section, table, td, th, tr').before(' | ').append(' | ');
  return $('body').text().replace(/[’′]/g, "'").replace(/\s+/g, ' ').trim();
}

/** The pages of the same site that most likely describe the tracks, best first. */
export function trackPages(html: string, address: string): string[] {
  const $ = cheerio.load(html);
  const home = new URL(address);
  const scores = new Map<string, number>();
  for (const link of $('a[href]').toArray()) {
    const url = URL.parse($(link).attr('href')!, home);
    if (!url || !/^https?:$/.test(url.protocol) || hostOf(url.href) !== hostOf(address)) continue;
    url.hash = '';
    if (url.pathname === home.pathname && url.search === home.search || /\.(?!html?$|php$|aspx?$)\w{2,5}$/i.test(url.pathname)) continue;
    const words = `${$(link).text()} ${url.pathname.replace(/[\/_]/g, ' ')}`;
    if (BAD_LINKS.test(words.replace(/-/g, ' '))) continue;
    const score = GOOD_LINKS.reduce((sum, [pattern, points]) => sum + (pattern.test(words) || pattern.test(words.replace(/-/g, ' ')) ? points : 0), 0);
    if (score > 0) scores.set(url.href, Math.max(score, scores.get(url.href) ?? 0));
  }
  return [...scores].sort((a, b) => b[1] - a[1]).slice(0, MAX_MORE_PAGES).map(([url]) => url);
}
