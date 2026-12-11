import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRules } from '../src/rules.js';
import { deriveStrategy } from '../src/strategy.js';
import { simulateHands } from '../src/sim.js';
import { evSlope } from '../src/stats.js';
import { HI_LO } from '../src/shoe.js';

// BlackjackInfo, Blackjack School lesson 8: "the player's advantage increases by about .5%" per true count.
// It is a rule of thumb, so the band is wide. Flat bet, basic strategy only, no index plays.
const LO = 0.0035, HI = 0.0065;
const rules = makeRules({ decks: 6, h17: false, das: true });
const strategy = deriveStrategy(rules);
const slopeFor = (tags, hands, seed) => evSlope(simulateHands({ rules, strategy, hands, seed, tags }), -3, 5);

test('Hi-Lo: EV per hand rises about 0.5% per true count', () => {
  const s = slopeFor(HI_LO, 20_000_000, 301);
  console.log(`  slope ${(s.slope * 100).toFixed(3)}% per true count +/- ${(s.se * 100).toFixed(3)}%, intercept ${(s.intercept * 100).toFixed(3)}%`);
  assert.ok(s.se * 4 < 0.001, 'slope SE too large to mean anything');
  assert.ok(s.slope > LO && s.slope < HI, `slope ${s.slope}`);
});

test('control: sign-flipped tags give a negative slope, outside the band', () => {
  const flipped = HI_LO.map((x) => -x);
  const s = slopeFor(flipped, 4_000_000, 302);
  assert.ok(s.slope < 0 && !(s.slope > LO && s.slope < HI), `slope ${s.slope}`);
});

test('control: tags that ignore the cards give a slope near zero, outside the band', () => {
  const random = [0, 1, -1, 1, -1, 0, 1, -1, 0, 1, -1, 0, 1, -1]; // arbitrary, uncorrelated with value
  const s = slopeFor(random, 4_000_000, 303);
  assert.ok(Math.abs(s.slope) < 0.002 && !(s.slope > LO && s.slope < HI), `slope ${s.slope}`);
});
