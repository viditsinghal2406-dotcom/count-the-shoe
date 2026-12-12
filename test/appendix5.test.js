import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRules } from '../src/rules.js';
import { deriveStrategy } from '../src/strategy.js';
import { HARD, SOFT } from './wizard-appendix5.js';

// Every hard total 5..20 and soft hand A,2..A,9 against every upcard: the best of stand, hit and double must equal
// the published infinite-deck expected return. (Pairs are not compared: the source resplits without limit.)
// The source prints 4 decimals, so the tolerance is just over half a unit in the last place.
const TOL = 0.00006;
const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];

function mismatches(rules) {
  const s = deriveStrategy(rules);
  const bad = [];
  let cells = 0;
  const check = (kind, key, label, expected) => UPS.forEach((up, i) => {
    const c = s.byUp[up][kind][key];
    const got = Math.max(c.S, c.H, c.D);
    cells++;
    if (Math.abs(got - expected[i]) > TOL) bad.push(`${label} vs ${up === 1 ? 'A' : up}: ${got.toFixed(5)} != ${expected[i]}`);
  });
  for (const [t, v] of Object.entries(HARD)) check('hard', +t, `hard ${t}`, v);
  for (const [c, v] of Object.entries(SOFT)) check('soft', 11 + +c, `A,${c}`, v);
  return { bad, cells };
}

test('derived EVs match Wizard of Odds Appendix 5 on every hard and soft cell', () => {
  const { bad, cells } = mismatches(makeRules({ h17: false, das: true }));
  assert.equal(cells, 240);
  assert.deepEqual(bad, []);
});
test('control: an H17 derivation does not match the S17 table', () => {
  assert.ok(mismatches(makeRules({ h17: true })).bad.length > 30);
});
