import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRules } from '../src/rules.js';
import { deriveStrategy } from '../src/strategy.js';
import { simulateHands, mergeHands } from '../src/sim.js';
import { edgeSummary } from '../src/stats.js';
import { REF, SLACK, HANDS } from './harness.js';

// The tighter check: 240M hands per rule set, |measured - reference| < 3 SE + slack. It takes several minutes,
// so it only runs with POOLED=1 (bash: POOLED=1 node --test test/pooled.test.js).
const cases = [
  ['S17, no DAS', { h17: false, das: false }, REF.wong, 11],
  ['H17, no DAS', { h17: true, das: false }, REF.h17, 21],
  ['H17, DAS', { h17: true, das: true }, REF.h17das, 31],
];
for (const [name, overrides, ref, seed] of cases) {
  test(`pooled 240M hands, ${name}`, { skip: !process.env.POOLED && 'set POOLED=1 to run' }, () => {
    const rules = makeRules(overrides);
    const strategy = deriveStrategy(rules);
    let all = null;
    for (let i = 0; i < 6; i++) all = mergeHands(all, simulateHands({ rules, strategy, hands: HANDS, seed: seed + i }));
    const s = edgeSummary(all);
    const gap = (s.edge + ref.ev) / s.se;
    console.log(`  ${name}: ${(s.edge * 100).toFixed(4)}% +/- ${(s.se * 100).toFixed(4)}% vs ${(-ref.ev * 100).toFixed(3)}% (${gap.toFixed(1)} SE), variance ${s.variance.toFixed(4)} vs ${ref.variance}`);
    assert.ok(Math.abs(s.edge + ref.ev) < 3 * s.se + SLACK, `edge ${s.edge}`);
  });
}
