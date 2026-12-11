import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRules } from '../src/rules.js';
import { deriveStrategy, dealerDistribution, summarizeCell } from '../src/strategy.js';

const best = (st, kind, key, up) => summarizeCell(st.byUp[up][kind][key], st.rules).best;

for (const h17 of [false, true]) {
  test(`dealer distributions sum to 1 (h17=${h17})`, () => {
    for (let up = 1; up <= 10; up++) {
      const d = dealerDistribution(up, h17);
      assert.ok(Math.abs(d.reduce((a, b) => a + b, 0) - 1) < 1e-12);
    }
  });
}
test('peek conditioning: with an ace up the dealer cannot be sitting on 21 via a ten', () => {
  // P(final 21 | ace up, no BJ) < P(final 21 | ten up, no BJ-by-ace) is false in general; check the simple fact:
  // without the peek, A-up would give P(21) >= 4/13. With it, those hands are removed.
  const d = dealerDistribution(1, false);
  assert.ok(d[4] < 0.2);
});
test('H17 makes the dealer worse off for the player: stand EV on 18 vs ace drops', () => {
  const s = deriveStrategy(makeRules({ h17: false })).byUp[1].hard[18].S;
  const h = deriveStrategy(makeRules({ h17: true })).byUp[1].hard[18].S;
  assert.ok(h < s);
});

const base = deriveStrategy(makeRules({ h17: false, das: true, surrender: false }));
const cases = [
  ['hard', 16, 10, 'H'], ['hard', 16, 6, 'S'], ['hard', 12, 4, 'S'], ['hard', 12, 3, 'H'], ['hard', 13, 2, 'S'],
  ['hard', 11, 6, 'D'], ['hard', 10, 9, 'D'], ['hard', 9, 3, 'D'], ['hard', 9, 2, 'H'], ['hard', 17, 10, 'S'], ['hard', 8, 6, 'H'],
  ['soft', 18, 9, 'H'], ['soft', 18, 6, 'D'], ['soft', 17, 3, 'D'], ['soft', 19, 6, 'S'], ['soft', 13, 2, 'H'],
  ['pair', 8, 10, 'P'], ['pair', 1, 10, 'P'], ['pair', 10, 6, 'S'], ['pair', 9, 7, 'S'], ['pair', 9, 8, 'P'], ['pair', 5, 9, 'D'],
  ['pair', 4, 5, 'P'], ['pair', 2, 7, 'P'], ['pair', 7, 8, 'H'], ['pair', 6, 2, 'P'],
];
for (const [kind, key, up, want] of cases) {
  test(`basic strategy (6D S17 DAS): ${kind} ${key} vs ${up === 1 ? 'A' : up} is ${want}`, () => {
    assert.equal(best(base, kind, key, up), want);
  });
}
// Infinite-deck EVs differ slightly from a 6-deck shoe, so two soft doubles that a 4-8 deck chart prints as D
// come out as hits here. They must be near-ties, or the derivation is wrong rather than merely infinite-deck.
test('known infinite-deck vs multi-deck differences are near-ties (A2 vs 5, A4 vs 4)', () => {
  for (const [e, up] of [[13, 5], [15, 4]]) {
    const c = base.byUp[up].soft[e];
    assert.ok(c.H > c.D && c.H - c.D < 0.01, `soft ${e} vs ${up}: gap ${c.H - c.D}`);
  }
});
test('no DAS shifts the marginal splits: 4,4 vs 5 and 6,6 vs 2 stop being splits', () => {
  const nd = deriveStrategy(makeRules({ das: false }));
  assert.notEqual(best(nd, 'pair', 4, 5), 'P');
  assert.notEqual(best(nd, 'pair', 6, 2), 'P');
});
test('surrender rule: 16 vs 10 and 15 vs 10 surrender, 16 vs 9 surrender with H17 off? (only the sure ones)', () => {
  const sur = deriveStrategy(makeRules({ surrender: true }));
  assert.equal(best(sur, 'hard', 16, 10), 'R');
  assert.equal(best(sur, 'hard', 15, 10), 'R');
  assert.equal(best(sur, 'hard', 8, 10), 'H');
});
test('H17: 11 vs ace becomes a double and 17 vs ace surrenders', () => {
  const h = deriveStrategy(makeRules({ h17: true, surrender: true }));
  assert.equal(best(h, 'hard', 11, 1), 'D');
  assert.equal(best(h, 'hard', 17, 1), 'R');
});
test('every cell has a finite EV and the gap to the runner-up is non-negative', () => {
  for (let up = 1; up <= 10; up++) {
    for (const kind of ['hard', 'soft', 'pair']) {
      base.byUp[up][kind].forEach((cell, key) => {
        if (!cell) return;
        const c = summarizeCell(cell, base.rules);
        assert.ok(Number.isFinite(c.gap) && c.gap >= 0, `${kind} ${key} vs ${up}`);
      });
    }
  }
});
