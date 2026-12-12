import { deriveStrategy } from '../src/strategy.js';
import { simulateHands } from '../src/sim.js';
import { edgeSummary } from '../src/stats.js';

// Published figures: Wizard of Odds, Blackjack Appendix 4, Summary Table (EV per initial bet, basic strategy, cut card).
export const REF = {
  wong: { ev: -0.00573, variance: 1.295 },       // 6 decks, S17, no DAS, no surrender, no RSA
  h17: { ev: -0.00787, variance: 1.308 },        // 6 decks, H17, no DAS
  h17das: { ev: -0.00628, variance: 1.346 },     // 6 decks, H17, DAS
};

// The source does not state the resplit limit or where the cut card sits, so allow a small fixed slack for those
// on top of the statistical band. The slack is NOT there for the dealer peek: a no-peek game moves the edge far more
// than the slack can absorb (about 0.2 points with this strategy), and it is a negative control (nopeek.test.js).
export const SLACK = 0.0002;
export const HANDS = 40_000_000;

export function edgeCheck({ rules, ref, hands = HANDS, seed, chooser }) {
  const strategy = deriveStrategy(rules);
  const s = edgeSummary(simulateHands({ rules, strategy, hands, seed, chooser }));
  const band = 4 * s.se + SLACK;
  return { ...s, band, diff: s.edge - -ref.ev, within: Math.abs(s.edge + ref.ev) < band, tight: band < 0.001 };
}
