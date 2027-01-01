# rc-tracks

Worldwide directory of RC tracks. Track details come from the public track pages on [LiveRC](https://live.liverc.com/).

## Layout

- `scraper/` — Node/TypeScript crawler. Fetches the LiveRC index, then each track subdomain, and writes structured JSON.
- `site/` — Next.js search site. Reads its own `site/data/*.json` at build time.
- `site/data/` — Output: `tracks.json` (from LiveRC) and `tracks.geocoded.json` (with lat/lng).

## Scraper

```sh
cd scraper
npm install
npm run crawl       # writes ../site/data/tracks.json
npm run geocode     # writes ../site/data/tracks.geocoded.json (uses Nominatim, ~1 req/sec)
```

### Surfaces

A track shows a surface only when a source names it, and it can show more than one. LiveRC comes first. `npm run enrich-website` reads the websites of the other tracks, and `geocode` keeps what it found. Nothing is worked out from the kind of racing or from a web search, because those were often wrong. Foam tile is shown as "Foam tile (RCP)".

When somebody has seen the track, add it to `site/data/confirmed-surfaces.json`. That wins over LiveRC and over the website, and the weekly scrape never changes it:

```json
{ "track-slug": { "surfaces": ["foam", "asphalt"], "how": "Visited the track", "on": "2027-01-15" } }
```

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

The site takes its track type and list of surfaces from `scraper/src/types.ts`, so its build needs the whole repo.

Static export, no backend. Every push to `main` goes live on Vercel, the weekly refresh included:

- https://rc-tracks.vercel.app
- https://camberbot.com/rctracks/ shows the same page. The rule for it is in `frontend/public/_redirects` of rc-setup-assistant.

## Refresh

A weekly GitHub Action re-runs the crawler and commits updated JSON.
