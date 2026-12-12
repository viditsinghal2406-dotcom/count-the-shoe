// Thin wrapper: all the math lives in ../src and is the same code the tests run.
import { deriveStrategy } from '../src/strategy.js';
import { simulateHands, simulateSessions, mergeHands, mergeSessions, rampBet } from '../src/sim.js';
import { edgeSummary, bucketTable, evSlope, sessionSummary, riskOfRuin, fan } from '../src/stats.js';
import { makeLearner } from '../src/rl.js';

self.onmessage = (e) => {
  const { type, id, rules } = e.data;
  const say = (msg) => self.postMessage({ id, ...msg });
  if (type === 'edge') {
    const { hands, seed, chunk = 500_000 } = e.data;
    const strategy = deriveStrategy(rules);
    let acc = null;
    for (let done = 0, i = 0; done < hands; done += chunk, i++) {
      acc = mergeHands(acc, simulateHands({ rules, strategy, hands: Math.min(chunk, hands - done), seed: seed + i }));
      if (e.data.progress) say({ kind: 'progress', frac: Math.min(1, (done + chunk) / hands) });
    }
    const summary = edgeSummary(acc);
    say({ kind: 'done', summary, buckets: bucketTable(acc), slope: evSlope(acc, -3, 5) });
  } else if (type === 'fan') {
    const { spread, bankroll, handsPerSession, sessions, seed } = e.data;
    const strategy = deriveStrategy(rules);
    const betFn = rampBet(spread);
    const per = 250;
    let acc = null;
    for (let done = 0, i = 0; done < sessions; done += per, i++) {
      acc = mergeSessions(acc, simulateSessions({ rules, strategy, betFn, bankroll, handsPerSession, sessions: Math.min(per, sessions - done), seed: seed + i, sampleEvery: Math.max(1, Math.round(handsPerSession / 100)) }));
      say({ kind: 'progress', frac: Math.min(1, (done + per) / sessions) });
    }
    const s = sessionSummary(acc);
    const bands = fan(acc).map((a) => Array.from(a));
    const samples = [];
    for (let k = 0; k < Math.min(30, acc.sessions); k++) samples.push(Array.from(acc.paths.subarray(k * acc.points, (k + 1) * acc.points)));
    say({ kind: 'done', summary: s, ror: riskOfRuin(s.mu, s.variance, bankroll), bands, samples, points: acc.points, sampleEvery: acc.sampleEvery, ruined: acc.ruined, sessions: acc.sessions });
  } else if (type === 'rl') {
    const { episodes, frames, seed } = e.data;
    const learner = makeLearner({ h17: rules.h17, seed });
    const per = Math.floor(episodes / frames);
    say({ kind: 'frame', episodes: 0, policy: learner.policy() });
    for (let f = 1; f <= frames; f++) {
      learner.train(per, 0.3, 0.02, per * frames);
      say({ kind: 'frame', episodes: learner.episodes, policy: learner.policy() });
    }
    say({ kind: 'done' });
  }
};
