import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRules } from '../src/rules.js';
import { edgeCheck, REF, HANDS } from './harness.js';

// A game without the peek loses doubled and split bets to a dealer blackjack. The strategy here is still the one
// derived for the peek game, which makes it cost about 0.2 points (measured), well outside the band.
test('control: a no-peek dealer is rejected against the reference', () => {
  const rules = makeRules({ das: false, peek: false });
  const c = edgeCheck({ rules, ref: REF.wong, hands: HANDS, seed: 401 });
  console.log(`  no-peek edge ${(c.edge * 100).toFixed(4)}% +/- ${(c.se * 100).toFixed(4)}%, band ${(c.band * 100).toFixed(3)}`);
  assert.ok(c.tight);
  assert.equal(c.within, false, `diff ${c.diff}`);
});
