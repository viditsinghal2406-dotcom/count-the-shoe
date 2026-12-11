import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/rng.js';
import { riskOfRuin, evSlope, edgeSummary } from '../src/stats.js';
import { makeRules } from '../src/rules.js';
import { deriveStrategy } from '../src/strategy.js';
import { simulateHands, simulateSessions, rampBet } from '../src/sim.js';

// Risk of ruin formula against the exact answer for a +1/-1 walk: ((q/p)^k).
test('risk of ruin formula is close to exact gambler ruin for a small edge', () => {
  const p = 0.51, q = 0.49, k = 100;
  const exact = Math.pow(q / p, k);
  const mu = p - q, variance = 1 - mu * mu;
  const approx = riskOfRuin(mu, variance, k);
  assert.ok(Math.abs(approx / exact - 1) < 0.05, `${approx} vs ${exact}`);
});
test('control: the formula is not just returning a constant', () => {
  assert.ok(riskOfRuin(0.01, 1, 50) > riskOfRuin(0.01, 1, 100));
  assert.ok(riskOfRuin(0.02, 1, 50) < riskOfRuin(0.01, 1, 50));
  assert.equal(riskOfRuin(-0.01, 1, 50), 1);
});

test('simulation is reproducible from its seed and differs between seeds', () => {
  const rules = makeRules();
  const strategy = deriveStrategy(rules);
  const a = simulateHands({ rules, strategy, hands: 50_000, seed: 7 });
  const b = simulateHands({ rules, strategy, hands: 50_000, seed: 7 });
  const c = simulateHands({ rules, strategy, hands: 50_000, seed: 8 });
  assert.equal(a.sumNet, b.sumNet);
  assert.notEqual(a.sumNet, c.sumNet);
});

test('bankroll sessions: a bigger bankroll ruins less often, and ruin is absorbing', () => {
  const rules = makeRules();
  const strategy = deriveStrategy(rules);
  const run = (bankroll) => simulateSessions({ rules, strategy, betFn: rampBet(8), bankroll, handsPerSession: 500, sessions: 400, seed: 11, sampleEvery: 25 });
  const small = run(20), big = run(200);
  assert.ok(small.ruined > big.ruined, `${small.ruined} vs ${big.ruined}`);
  // any session that ends at zero stays at zero once it hits it
  for (let s = 0; s < small.sessions; s++) {
    let hit = false;
    for (let p = 0; p < small.points; p++) {
      const v = small.paths[s * small.points + p];
      if (hit) assert.equal(v, 0);
      if (v === 0) hit = true;
    }
  }
});
