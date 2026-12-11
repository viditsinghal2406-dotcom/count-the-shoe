import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRules } from '../src/rules.js';
import { edgeCheck, REF, HANDS } from './harness.js';

const h17 = makeRules({ decks: 6, h17: true, das: false, surrender: false, resplitAces: false });

test('6 decks, H17, no DAS: house edge matches Wizard of Odds 0.787%', () => {
  const c = edgeCheck({ rules: h17, ref: REF.h17, seed: 201 });
  console.log(`  measured edge ${(c.edge * 100).toFixed(4)}% +/- ${(c.se * 100).toFixed(4)}% (SE), reference 0.787%`);
  assert.ok(c.tight && c.within, `edge ${c.edge}, band ${c.band}`);
});
test('6 decks, H17, DAS: house edge matches Wizard of Odds 0.628%', () => {
  const c = edgeCheck({ rules: { ...h17, das: true }, ref: REF.h17das, seed: 202 });
  console.log(`  measured edge ${(c.edge * 100).toFixed(4)}% +/- ${(c.se * 100).toFixed(4)}% (SE), reference 0.628%`);
  assert.ok(c.tight && c.within, `edge ${c.edge}, band ${c.band}`);
});
test('control: an H17 engine is rejected against the S17 reference (0.21% apart)', () => {
  const c = edgeCheck({ rules: h17, ref: { ev: -0.00573 }, hands: HANDS, seed: 203 });
  assert.ok(c.tight);
  assert.equal(c.within, false, `diff ${c.diff}`);
});
