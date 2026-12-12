import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRules } from '../src/rules.js';
import { deriveStrategy, summarizeCell } from '../src/strategy.js';
import { makeLearner } from '../src/rl.js';

// Compare the learner's first-decision policy with the derived chart (hard and soft hands, S/H/D only).
export function compare(learner, strategy, minGap) {
  const pol = learner.policy();
  let total = 0, agree = 0;
  for (let up = 1; up <= 10; up++) {
    const check = (cell, got) => {
      const ev = { S: cell.S, H: cell.H, D: cell.D };
      const ranked = Object.entries(ev).sort((a, b) => b[1] - a[1]);
      if (ranked[0][1] - ranked[1][1] < minGap) return;
      total++;
      if (ranked[0][0] === got) agree++;
    };
    for (let t = 5; t <= 20; t++) check(strategy.byUp[up].hard[t], pol.hard[t][up]);
    for (let e = 12; e <= 20; e++) check(strategy.byUp[up].soft[e], pol.soft[e][up]);
  }
  return { total, agree };
}

const rules = makeRules({ h17: false });
const strategy = deriveStrategy(rules);

test('RL: Monte Carlo control agrees with the derived chart on at least 97% of cells with a 4-cent gap', () => {
  const learner = makeLearner({ h17: false, seed: 5 });
  learner.train(30_000_000, 0.3, 0.02, 30_000_000);
  const { total, agree } = compare(learner, strategy, 0.04);
  console.log(`  RL agrees on ${agree}/${total} cells with EV gap >= 0.04`);
  assert.ok(total > 100);
  assert.ok(agree / total >= 0.97, `${agree}/${total}`);
});
test('control: an untrained agent does not match the chart', () => {
  const learner = makeLearner({ h17: false, seed: 5 });
  const { total, agree } = compare(learner, strategy, 0.04);
  assert.ok(agree / total < 0.7, `${agree}/${total}`);
});
