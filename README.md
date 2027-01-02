# rc-tracks

Worldwide directory of RC tracks. Track details come from the public track pages on [LiveRC](https://live.liverc.com/).

## Layout

- `scraper/` — Node/TypeScript crawler. Fetches the LiveRC index, then each track subdomain, and writes structured JSON.
- `site/` — Next.js search site. Reads its own `site/data/*.json` at build time.
- `site/data/` — Output: `tracks.json` (from LiveRC), `tracks.geocoded.json` (with lat/lng) and `websites.json` (from the venues' own websites).

## Scraper

```sh
cd scraper
npm install
npm run crawl       # writes ../site/data/tracks.json
npm run geocode     # writes ../site/data/tracks.geocoded.json (uses Nominatim, ~1 req/sec)
```

### Tracks at a venue

One venue can have several tracks, such as carpet for off-road and asphalt for on-road. Each track has `layouts`: a list with the racing, the surface, indoor or outdoor, and the scales. `scraper/src/layouts.ts` reads them from the description.

- What a source does not say is left out. A surface is never worked out from the kind of racing or from another track at the venue, and never taken from a web search.
- LiveRC comes first. The website of the venue adds tracks. Where LiveRC names a surface, it adds only tracks of which it names the racing too.
- The filters for racing, surface, and indoor or outdoor must all fit the same track.
- Foam tile is shown as "Foam tile (RCP)".

When somebody knows a venue, add it to `site/data/confirmed-tracks.json`. That replaces everything from LiveRC and the website, and the weekly scrape never changes it:

```json
{ "track-slug": { "layouts": [{ "racing": "miniz", "surface": "foam", "indoor": true, "scales": ["1/28"] }], "how": "Visited the track", "on": "2027-01-15" } }
```

### Websites of the venues

`npm run crawl-websites` reads the websites of the venues, and the "Website crawl" workflow does it every Wednesday. Each run takes the 130 that were read the longest ago, so each website is read about once a month.

- It reads the home page and at most five more pages of the same site, chosen by the words in their links.
- It obeys `robots.txt` of each website, and asks one website for one page at a time.
- It does not read Facebook and other sites that are not the venue's own.
- It asks only addresses on the public internet, and skips a website whose `robots.txt` wants a pause of more than 30 seconds.
- `site/data/websites.json` holds each track it found, with the page and the words that say so. A website that cannot be read keeps what it said before.

Every request goes through `scraper/src/http.ts`, which keeps these rules:

- It says who it is: `rc-tracks/1.0 (+https://github.com/henryjrobinson/rc-tracks)`. For a question or a complaint, [open an issue](https://github.com/henryjrobinson/rc-tracks/issues).
- It reads `robots.txt` of liverc.com once per run and obeys it. If that file cannot be read, it asks LiveRC for nothing else.
- It waits 3 seconds between requests to LiveRC, or longer when `robots.txt` asks for it. A run takes about 70 minutes for 1,200 tracks.
- When LiveRC answers 401, 403, 407, 429 or 503, the run stops at once and does not try again.

A run that stops, or that finds over 5% fewer tracks or details than the last one, saves nothing and ends with an error. If LiveRC really lists that many fewer tracks, start the "Weekly scrape" workflow by hand with `accept_fewer`, or run `npm run crawl -- --accept-fewer`. `npm run test-sample` reads five tracks, prints them and saves nothing.

## Site

```sh
cd site
npm install
npm run dev
```

The site takes its track type and its lists of surfaces and racing from `scraper/src/types.ts`, so its build needs the whole repo.

Static export, no backend. Every push to `main` goes live on Vercel, the weekly refresh included:

- https://rc-tracks.vercel.app
- https://camberbot.com/rctracks/ shows the same page. The rule for it is in `frontend/public/_redirects` of rc-setup-assistant.

## Refresh

A weekly GitHub Action re-runs the crawler and commits updated JSON.
