import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keepFoundSurfaces } from './keepSurfaces.js';
import type { Track } from './types.js';

const track = (slug: string, more: Partial<Track> = {}) =>
  ({ slug, name: slug, url: `https://${slug}.liverc.com/`, scrapedAt: '2026-01-01T00:00:00Z', ...more }) as Track;

test('a surface found elsewhere stays when LiveRC names none', () => {
  const [kept] = keepFoundSurfaces([track('a', { surfaces: undefined })], [track('a', { surfaces: ['carpet'], surfaceSource: 'website' })]);
  assert.deepEqual(kept.surfaces, ['carpet']);
  assert.equal(kept.surfaceSource, 'website');
});

test('a surface that LiveRC names now wins over an older one', () => {
  const now = track('a', { surfaces: ['dirt'], surfaceSource: 'liverc' });
  assert.deepEqual(keepFoundSurfaces([now], [track('a', { surfaces: ['carpet'], surfaceSource: 'website' })]), [now]);
});

test('a track whose page failed to load keeps its surface', () => {
  const [kept] = keepFoundSurfaces([track('a', { fetchError: 'HTTP 500' })], [track('a', { surfaces: ['turf'], surfaceSource: 'liverc' })]);
  assert.deepEqual(kept.surfaces, ['turf']);
  assert.equal(kept.fetchError, 'HTTP 500');
});

test('a new track stays as it is, and a track that left LiveRC does not come back', () => {
  const now = track('new', { surfaces: undefined });
  assert.deepEqual(keepFoundSurfaces([now], [track('gone', { surfaces: ['dirt'] })]), [now]);
});
