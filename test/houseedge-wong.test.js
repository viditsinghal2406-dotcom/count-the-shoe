import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRules } from '../src/rules.js';
import { edgeCheck, REF, HANDS } from './harness.js';

const wong = makeRules({ decks: 6, h17: false, das: false, surrender: false, resplitAces: false });

test('6 decks, S17, no DAS: house edge matches Wizard of Odds 0.573%', () => {
  const c = edgeCheck({ rules: wong, ref: REF.wong, seed: 101 });
  console.log(`  measured edge ${(c.edge * 100).toFixed(4)}% +/- ${(c.se * 100).toFixed(4)}% (SE), reference 0.573%, variance ${c.variance.toFixed(4)} vs 1.295`);
  assert.ok(c.tight, `band too wide: ${c.band}`);
  assert.ok(c.within, `edge ${c.edge}, reference ${-REF.wong.ev}, band ${c.band}`);
  // per-hand variance is the number risk of ruin runs on; it should land near the published one
  assert.ok(Math.abs(c.variance / REF.wong.variance - 1) < 0.03, `variance ${c.variance}`);
});

// Negative controls: the same harness must reject engines that are wrong.
test('control: 6:5 blackjack is rejected against the 3:2 reference', () => {
  const c = edgeCheck({ rules: { ...wong, blackjackPays: 1.2 }, ref: REF.wong, hands: 3_000_000, seed: 102 });
  assert.equal(c.within, false);
});
test('control: DAS switched on is rejected against the no-DAS reference', () => {
  const c = edgeCheck({ rules: { ...wong, das: true }, ref: REF.wong, hands: HANDS, seed: 103 });
  assert.ok(c.tight);
  assert.equal(c.within, false, `diff ${c.diff}`);
});
test('control: dealer-mimic strategy (hit to 17, never double or split) is rejected', () => {
  const chooser = (h, up, legal) => (h.total + (h.aces && h.total + 10 <= 21 ? 10 : 0) < 17 ? 'H' : 'S');
  const c = edgeCheck({ rules: wong, ref: REF.wong, hands: 3_000_000, seed: 104, chooser });
  assert.equal(c.within, false);
  assert.ok(c.edge > 0.04, `mimic-the-dealer should cost several percent, got ${c.edge}`);
});
