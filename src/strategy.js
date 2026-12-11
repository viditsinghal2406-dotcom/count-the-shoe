import { cardValue } from './rules.js';
import { isSoft } from './round.js';

// Basic strategy derived from scratch: exact EV recursion over an infinite deck.
// "Infinite deck" means every draw is an independent card: P(10-value) = 4/13, P(each of A..9) = 1/13.
// Dealer peeks, so every EV below is conditional on the dealer NOT having blackjack.
// EVs are per unit of the original bet; a double or a split counts both stakes.

const prob = (v) => (v === 10 ? 4 / 13 : 1 / 13);

// Dealer final-total distribution for an upcard (1 = ace .. 10): [P17, P18, P19, P20, P21, Pbust].
export function dealerDistribution(up, h17) {
  const memo = new Map();
  function final(total, hasAce) {
    const soft = hasAce && total + 10 <= 21;
    const eff = soft ? total + 10 : total;
    if (eff > 21) return [0, 0, 0, 0, 0, 1];
    if (eff > 17 || (eff === 17 && !(h17 && soft))) {
      const d = [0, 0, 0, 0, 0, 0];
      d[eff - 17] = 1;
      return d;
    }
    const key = total * 2 + (hasAce ? 1 : 0);
    if (memo.has(key)) return memo.get(key);
    const d = [0, 0, 0, 0, 0, 0];
    for (let v = 1; v <= 10; v++) {
      const sub = final(total + v, hasAce || v === 1);
      for (let i = 0; i < 6; i++) d[i] += prob(v) * sub[i];
    }
    memo.set(key, d);
    return d;
  }
  // Hole card: peek tells us it did not make blackjack.
  const d = [0, 0, 0, 0, 0, 0];
  let weight = 0;
  for (let v = 1; v <= 10; v++) {
    if ((up === 1 && v === 10) || (up === 10 && v === 1)) continue;
    weight += prob(v);
    const sub = final(up + v, up === 1 || v === 1);
    for (let i = 0; i < 6; i++) d[i] += prob(v) * sub[i];
  }
  return d.map((x) => x / weight);
}

function standEV(eff, d) {
  let ev = d[5]; // dealer busts
  for (let i = 0; i < 5; i++) {
    const dt = 17 + i;
    if (eff > dt) ev += d[i];
    else if (eff < dt) ev -= d[i];
  }
  return ev;
}

const effective = (total, hasAce) => (hasAce && total + 10 <= 21 ? total + 10 : total);

// Everything for one upcard.
function evsForUpcard(up, rules) {
  const d = dealerDistribution(up, rules.h17);
  const stand = (t, a) => standEV(effective(t, a), d);
  const bestMemo = new Map();
  const hitMemo = new Map();
  // Best EV once you have decided on at least one more card is not a double: stand or keep hitting.
  function best(t, a) {
    if (t > 21) return -1;
    const key = t * 2 + (a ? 1 : 0);
    if (bestMemo.has(key)) return bestMemo.get(key);
    const v = Math.max(stand(t, a), hit(t, a));
    bestMemo.set(key, v);
    return v;
  }
  function hit(t, a) {
    const key = t * 2 + (a ? 1 : 0);
    if (hitMemo.has(key)) return hitMemo.get(key);
    let ev = 0;
    for (let v = 1; v <= 10; v++) ev += prob(v) * best(t + v, a || v === 1);
    hitMemo.set(key, ev);
    return ev;
  }
  const doubleEV = (t, a) => {
    let ev = 0;
    for (let v = 1; v <= 10; v++) ev += prob(v) * (t + v > 21 ? -1 : stand(t + v, a || v === 1));
    return 2 * ev;
  };
  const cell = (t, a) => ({ S: stand(t, a), H: hit(t, a), D: doubleEV(t, a), R: -0.5 });

  // Splitting pair value p: each new hand gets one more card and is then played out.
  function splitEV(p) {
    let total = 0;
    for (let c = 1; c <= 10; c++) {
      const t = p + c;
      const a = p === 1 || c === 1;
      let w;
      if (p === 1) w = stand(t, a); // split aces: one card, no hitting
      else {
        w = Math.max(stand(t, a), hit(t, a));
        if (rules.das) w = Math.max(w, doubleEV(t, a));
      }
      total += prob(c) * w;
    }
    return 2 * total;
  }

  const hard = [];
  for (let t = 4; t <= 20; t++) hard[t] = cell(t, false);
  const soft = []; // indexed by effective total 12..20 (A,A = 12 ... A,9 = 20)
  for (let e = 12; e <= 20; e++) soft[e] = cell(e - 10, true);
  const pair = [];
  for (let p = 1; p <= 10; p++) {
    const base = p === 1 ? soft[12] : hard[2 * p];
    pair[p] = { ...base, P: splitEV(p) };
  }
  return { hard, soft, pair };
}

export function deriveStrategy(rules) {
  const byUp = [];
  for (let up = 1; up <= 10; up++) byUp[up] = evsForUpcard(up, rules);
  return { rules, byUp };
}

// EVs available to this exact hand against this upcard, as {S,H,D,P,R}.
export function cellFor(strategy, hand, up, usePair) {
  const t = strategy.byUp[up];
  if (usePair) return t.pair[cardValue(hand.cards[0])];
  if (isSoft(hand)) return t.soft[hand.total + 10];
  return t.hard[hand.total];
}

// Pick the legal action with the highest EV. `legal` is the string from legalActions().
export function decide(strategy, hand, upRank, legal) {
  const up = cardValue(upRank);
  const usePair = legal.includes('P');
  const cell = cellFor(strategy, hand, up, usePair);
  let bestA = 'S';
  let bestV = -Infinity;
  for (const a of 'SHDPR') {
    if (!legal.includes(a)) continue;
    if (cell[a] > bestV) { bestV = cell[a]; bestA = a; }
  }
  return bestA;
}

// For the heatmap: best action with everything allowed, the gap to the runner-up,
// and what you do when the double is not available.
export function summarizeCell(cell, { surrender }) {
  const order = ['S', 'H', 'D', 'P', 'R'].filter((a) => cell[a] !== undefined && (a !== 'R' || surrender));
  const ranked = order.map((a) => [a, cell[a]]).sort((x, y) => y[1] - x[1]);
  const fallback = ranked.filter(([a]) => a === 'S' || a === 'H')[0][0];
  return { best: ranked[0][0], gap: ranked[0][1] - ranked[1][1], fallback, ev: cell };
}
