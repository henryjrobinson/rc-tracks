import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { mergeLayouts, namedLayouts, venueLayouts, websiteFindings } from './layouts.js';
import { RACING, SURFACES, surfacesOf, type Layout } from './types.js';

const namedSurfaces = (text: string) => surfacesOf({ layouts: namedLayouts(text) });
const namedTrackSurfaces = (text: string) => surfacesOf({ layouts: websiteFindings(text) });
const root = resolve(import.meta.dirname, '../..');

test('both readers can find every surface in the list', () => {
  for (const read of [namedSurfaces, namedTrackSurfaces]) assert.deepEqual(SURFACES.flatMap((surface) => read(`a ${surface} track`)), [...SURFACES]);
});

test('a description can name more than one surface', () => {
  assert.deepEqual(namedSurfaces('Indoor carpet oval and RCP mini z track'), ['carpet', 'foam']);
  assert.deepEqual(namedSurfaces('Have both a concrete and dirt track.'), ['dirt', 'concrete']);
  assert.deepEqual(namedSurfaces('An AstroTurf off-road track'), ['turf']);
});

test('RCP tile is foam, and foam tires are not a surface', () => {
  assert.deepEqual(namedSurfaces('Indoor 1/28 raceway with RCP track surface'), ['foam']);
  assert.deepEqual(namedSurfaces('Mini-Z foam tile track'), ['foam']);
  assert.deepEqual(namedSurfaces('foam tires only'), []);
});

test('a surface is never worked out from the kind of racing', () => {
  assert.deepEqual(namedSurfaces('Outdoor off-road racing for 1/8 buggies'), []);
  assert.deepEqual(namedSurfaces('indoor temperature controlled 1/28 and Mini Z raceway. outdoor parking lot racing'), []);
  assert.deepEqual(namedSurfaces('A purpose built asphalt surface, with concrete kerbing and a pit'), ['asphalt']);
});

test('on a website, a surface counts only close to a word for a track', () => {
  assert.deepEqual(namedTrackSurfaces('New in the shop: clay compound tires, carpet spikes and concrete anchors'), []);
  assert.deepEqual(namedTrackSurfaces('Our track is indoor carpet. Next to it is a dirt oval.'), ['dirt', 'carpet']);
});

test('each kind of racing keeps its own surface, place and scales', () => {
  assert.deepEqual(namedLayouts('We run an indoor off road turf track, an outdoor off road dirt track and an indoor 1/10 scale oval.'), [
    { racing: 'offroad', surface: 'dirt', indoor: false }, { racing: 'offroad', surface: 'turf', indoor: true }, { racing: 'oval', indoor: true, scales: ['1/10'] },
  ]);
  assert.deepEqual(namedLayouts('Outdoor Dirt Oval & Offroad for 1/10 electric, and indoor carpet oval'), [
    { racing: 'offroad', surface: 'dirt', indoor: false, scales: ['1/10'] }, { racing: 'oval', surface: 'dirt', indoor: false, scales: ['1/10'] }, { racing: 'oval', surface: 'carpet', indoor: true },
  ]);
  assert.deepEqual(namedLayouts('Indoor carpet Oval and RCP mini z track'), [{ racing: 'oval', surface: 'carpet', indoor: true }, { racing: 'miniz', surface: 'foam' }]);
});

test('one surface counts for a whole list of racing', () => {
  for (const text of ['A carpet track that hosts on-road, off- road and oval racing', 'Carpet road course/oval track/off-road track']) {
    assert.deepEqual(namedLayouts(text), (['offroad', 'onroad', 'oval'] as const).map((racing) => ({ racing, surface: 'carpet' })), text);
  }
  assert.deepEqual(namedLayouts('We race on/off road on carpet'), [{ racing: 'offroad', surface: 'carpet' }, { racing: 'onroad', surface: 'carpet' }]);
});

test('a surface never moves to another track', () => {
  assert.deepEqual(namedLayouts('a public off-road track, RC crawler course, and asphalt circuit'), [{ racing: 'offroad' }, { racing: 'crawling' }, { surface: 'asphalt' }]);
  assert.deepEqual(namedLayouts('Dirt Oval - Featuring Late Models - Rock Crawler Courses'), [{ racing: 'oval', surface: 'dirt' }, { racing: 'crawling' }]);
  assert.deepEqual(namedLayouts('Carpet oval. Off-road track coming soon.'), [{ racing: 'oval', surface: 'carpet' }]);
  assert.deepEqual(mergeLayouts([{ racing: 'offroad', surface: 'carpet' }, { racing: 'offroad', indoor: false }]).length, 2);
});

test('on a website, racing counts only beside a surface, and the words are kept', () => {
  assert.deepEqual(websiteFindings('Off-road tires | Carpet spikes | Dirt Oval rules | Visit our indoor carpet off-road track | Crawler parts'), [
    { racing: 'offroad', surface: 'carpet', indoor: true, words: 'Visit our indoor carpet off-road track' },
  ]);
});

test('a product, a closed track and a rule on a website are not tracks', () => {
  for (const text of ['JConcepts 1/10 Dirt Oval Latemodel Body', 'Asphalt Track (permanently closed)', 'There will be no indoor carpet track this year', 'Dirt Oval RTR']) assert.deepEqual(websiteFindings(text), [], text);
});

test('a surface beside the second track does not count for the first', () => {
  assert.deepEqual(namedLayouts('a fantastic OffRoad Track and OnRoad Asphalt Track'), [{ racing: 'offroad' }, { racing: 'onroad', surface: 'asphalt' }]);
  assert.deepEqual(namedLayouts('the crawler course or outdoor off road dirt track'), [{ racing: 'offroad', surface: 'dirt', indoor: false }, { racing: 'crawling' }]);
});

test('a track for 1/28 cars is a Mini-Z track', () => {
  assert.deepEqual(namedLayouts('We run a 1:28 scale RCP track'), [{ racing: 'miniz', surface: 'foam', scales: ['1/28'] }]);
});

test('the website adds tracks to LiveRC, and a loose surface only when LiveRC names none', () => {
  const website: Layout[] = [{ surface: 'carpet' }, { racing: 'onroad', surface: 'asphalt' }];
  assert.deepEqual(venueLayouts([{ racing: 'oval', surface: 'dirt' }], website), [{ racing: 'onroad', surface: 'asphalt' }, { racing: 'oval', surface: 'dirt' }]);
  assert.deepEqual(venueLayouts([{ racing: 'oval' }], website), [{ racing: 'onroad', surface: 'asphalt' }, { racing: 'oval' }, { surface: 'carpet' }]);
  assert.deepEqual(venueLayouts(), []);
});

test('every confirmed track has known words, and says how it is known and since when', () => {
  const confirmed = JSON.parse(readFileSync(join(root, 'site/data/confirmed-tracks.json'), 'utf-8')) as Record<string, { layouts: Layout[]; how: string; on: string }>;
  for (const [slug, { layouts, how, on }] of Object.entries(confirmed)) {
    assert.ok(layouts.length > 0, slug);
    for (const { racing, surface, indoor, scales, ...rest } of layouts) {
      assert.ok(surface ? SURFACES.includes(surface) : racing, slug);
      assert.ok(racing === undefined || RACING.includes(racing), slug);
      assert.ok(indoor === undefined || typeof indoor === 'boolean', slug);
      assert.ok((scales ?? []).every((scale) => /^1\/\d{1,2}$/.test(scale)), slug);
      assert.deepEqual(rest, {}, slug);
    }
    assert.ok(how, slug);
    assert.match(on, /^\d{4}-\d{2}-\d{2}$/, slug);
  }
});

test('the list of surfaces and the track type are written once, for the scraper and the site', () => {
  const files = ['scraper/src', 'site/app', 'site/lib'].flatMap((folder) => readdirSync(join(root, folder)).map((name) => join(folder, name)));
  const code = files.filter((name) => /\.tsx?$/.test(name) && !/\.test\.ts$/.test(name));
  const withText = (text: RegExp) => code.filter((name) => text.test(readFileSync(join(root, name), 'utf-8')));
  assert.deepEqual(withText(/['"]asphalt['"]/), ['scraper/src/types.ts']);
  assert.deepEqual(withText(/type (Track|LifetimeStats|MonthlyStats|LiveStatus)\b = /), ['scraper/src/types.ts']);
});
