import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keepFoundSurfaces } from './keepSurfaces.js';
import type { Track } from './types.js';

const track = (slug: string, more: Partial<Track> = {}) =>
  ({ slug, name: slug, url: `https://${slug}.liverc.com/`, scrapedAt: '2026-01-01T00:00:00Z', ...more }) as Track;

test('a surface found elsewhere stays when LiveRC names none', () => {
  const [kept] = keepFoundSurfaces([track('a', { layouts: undefined })], [track('a', { layouts: [{ surface: 'carpet' }], surfaceSource: 'website' })]);
  assert.deepEqual(kept.layouts, [{ surface: 'carpet' }]);
  assert.equal(kept.surfaceSource, 'website');
});

test('a surface that LiveRC names now wins over an older one', () => {
  const now = track('a', { layouts: [{ surface: 'dirt' }], surfaceSource: 'liverc' });
  assert.deepEqual(keepFoundSurfaces([now], [track('a', { layouts: [{ surface: 'carpet' }], surfaceSource: 'website' })]), [now]);
});

test('a track whose page failed to load keeps its surface', () => {
  const [kept] = keepFoundSurfaces([track('a', { fetchError: 'HTTP 500' })], [track('a', { layouts: [{ surface: 'turf' }], surfaceSource: 'liverc' })]);
  assert.deepEqual(kept.layouts, [{ surface: 'turf' }]);
  assert.equal(kept.fetchError, 'HTTP 500');
});

test('a new track stays as it is, and a track that left LiveRC does not come back', () => {
  const now = track('new', { layouts: undefined });
  assert.deepEqual(keepFoundSurfaces([now], [track('gone', { layouts: [{ surface: 'dirt' }] })]), [now]);
});
