import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { inferSurface } from './parseTrack.js';
import { isKnownSurface, SURFACES } from './types.js';

test('knows a surface from "unknown" and from nothing', () => {
  assert.ok(SURFACES.every(isKnownSurface));
  assert.equal(isKnownSurface('unknown'), false);
  assert.equal(isKnownSurface(undefined), false);
});

test('the parser can find every surface in the list', () => {
  assert.deepEqual(SURFACES.map((surface) => inferSurface(`a ${surface} track`)), [...SURFACES]);
});

test('the list of surfaces and the track type are written once, for the scraper and the site', () => {
  const root = resolve(import.meta.dirname, '../..');
  const files = ['scraper/src', 'site/app', 'site/lib'].flatMap((folder) => readdirSync(join(root, folder)).map((name) => join(folder, name)));
  const code = files.filter((name) => /\.tsx?$/.test(name) && !/\.test\.ts$/.test(name));
  const withText = (text: RegExp) => code.filter((name) => text.test(readFileSync(join(root, name), 'utf-8')));
  assert.deepEqual(withText(/['"]asphalt['"]/), ['scraper/src/parseTrack.ts', 'scraper/src/types.ts']);
  assert.deepEqual(withText(/type (Track|LifetimeStats|MonthlyStats|LiveStatus)\b = /), ['scraper/src/types.ts']);
});
