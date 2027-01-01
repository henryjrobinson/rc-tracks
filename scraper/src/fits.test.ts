// The filter of the site. It is here because the site has no test runner.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits } from './fits.js';
import type { Layout } from './types.js';

const norcal = { indoor: false, layouts: [{ racing: 'offroad', surface: 'carpet' }, { racing: 'onroad', surface: 'asphalt' }] as Layout[] };
const ask = (racing = '', surfaces: string[] = [], indoor = '') => ({ racing, surfaces: new Set(surfaces), indoor });

test('racing and surface must be on the same track', () => {
  assert.ok(fits(norcal, ask('offroad', ['carpet'])));
  assert.ok(fits(norcal, ask('onroad', ['asphalt'])));
  assert.equal(fits(norcal, ask('offroad', ['asphalt'])), false);
  assert.ok(fits(norcal, ask('', ['asphalt'])) && fits(norcal, ask('offroad')) && fits(norcal, ask()));
});

test('a venue with an indoor and an outdoor track is found by both', () => {
  const both = { indoor: true, layouts: [{ racing: 'oval', surface: 'dirt', indoor: false }, { racing: 'oval', surface: 'carpet', indoor: true }] as Layout[] };
  assert.ok(fits(both, ask('', [], 'outdoor')) && fits(both, ask('', [], 'indoor')));
  assert.equal(fits(both, ask('oval', ['dirt'], 'indoor')), false);
});

test('a venue without any track named is found until a track is asked for', () => {
  assert.ok(fits({}, ask()) && fits({}, ask('', [], 'outdoor')));
  assert.equal(fits({}, ask('oval')) || fits({}, ask('', ['dirt'])), false);
});
