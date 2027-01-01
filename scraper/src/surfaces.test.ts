import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { namedSurfaces, namedTrackSurfaces } from './parseTrack.js';
import { SURFACES, type Surface } from './types.js';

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

test('every confirmed surface is in the list, and says who saw it and when', () => {
  const confirmed = JSON.parse(readFileSync(join(root, 'site/data/confirmed-surfaces.json'), 'utf-8')) as Record<string, { surfaces: Surface[]; how: string; on: string }>;
  for (const [slug, { surfaces, how, on }] of Object.entries(confirmed)) {
    assert.ok(surfaces.length > 0 && surfaces.every((surface) => SURFACES.includes(surface)), slug);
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
