import { makeRng } from './rng.js';
import { makeShoe, HI_LO } from './shoe.js';
import { startRound, legalActions, act } from './round.js';
import { decide } from './strategy.js';

export const TC_MIN = -10;
export const TC_MAX = 10;
const NB = TC_MAX - TC_MIN + 1;

// Play one full round with a strategy function (hand, upRank, legal) -> action letter.
export function playAuto(shoe, rules, bet, chooser) {
  const r = startRound(shoe, rules, bet);
  while (!r.over) {
    const legal = legalActions(r);
    act(r, chooser(r.hands[r.active], r.dealer.cards[0], legal));
  }
  return r;
}

export const flatBet = () => 1;
// Common ramp: 1 unit up to true count 1, then one unit per true count, capped at the spread.
export const rampBet = (spread) => (tc) => Math.max(1, Math.min(spread, Math.floor(tc)));

// Hands in shoe-sized clusters. Reports house edge (sum net / sum initial bet), per-hand variance of
// net/bet, and EV by true-count bucket (true count rounded to nearest integer before the deal).
export function simulateHands({ rules, strategy, hands, seed, betFn = flatBet, tags = HI_LO, chooser }) {
  const rng = makeRng(seed);
  const shoe = makeShoe({ decks: rules.decks, penetration: rules.penetration, rng, tags });
  const pick = chooser || ((h, up, legal) => decide(strategy, h, up, legal));
  const bucketN = new Float64Array(NB);
  const bucketY = new Float64Array(NB);
  const bucketY2 = new Float64Array(NB);
  const shoeNet = [];
  const shoeBet = [];
  let sumY = 0, sumY2 = 0, sumNet = 0, sumBet = 0;
  let curNet = 0, curBet = 0, n = 0;
  while (n < hands) {
    if (shoe.needsShuffle()) {
      shoeNet.push(curNet); shoeBet.push(curBet);
      curNet = 0; curBet = 0;
      shoe.shuffle();
    }
    const tc = shoe.trueCount();
    const bet = betFn(tc);
    const r = playAuto(shoe, rules, bet, pick);
    const y = r.net / bet;
    const b = Math.min(TC_MAX, Math.max(TC_MIN, Math.round(tc))) - TC_MIN;
    bucketN[b]++; bucketY[b] += y; bucketY2[b] += y * y;
    sumY += y; sumY2 += y * y; sumNet += r.net; sumBet += bet;
    curNet += r.net; curBet += bet;
    n++;
  }
  shoeNet.push(curNet); shoeBet.push(curBet);
  return { hands: n, sumY, sumY2, sumNet, sumBet, bucketN, bucketY, bucketY2, shoeNet, shoeBet, emergencies: shoe.emergencies };
}

// Sessions of `handsPerSession` hands starting from `bankroll` units, bet ramp by true count.
// Ruin = bankroll <= 0. Paths are sampled every `sampleEvery` hands; a ruined path stays at 0.
export function simulateSessions({ rules, strategy, betFn, bankroll, handsPerSession, sessions, seed, sampleEvery = 10, tags = HI_LO }) {
  const rng = makeRng(seed);
  const shoe = makeShoe({ decks: rules.decks, penetration: rules.penetration, rng, tags });
  const pick = (h, up, legal) => decide(strategy, h, up, legal);
  const points = Math.floor(handsPerSession / sampleEvery) + 1;
  const paths = new Float32Array(sessions * points);
  let ruined = 0, handsPlayed = 0, sumNet = 0, sumNet2 = 0, sumBet = 0;
  for (let s = 0; s < sessions; s++) {
    let bk = bankroll;
    paths[s * points] = bk;
    let dead = false;
    for (let h = 1; h <= handsPerSession; h++) {
      if (!dead) {
        if (shoe.needsShuffle()) shoe.shuffle();
        const bet = betFn(shoe.trueCount());
        const r = playAuto(shoe, rules, bet, pick);
        bk += r.net;
        handsPlayed++; sumNet += r.net; sumNet2 += r.net * r.net; sumBet += bet;
        if (bk <= 0) { dead = true; ruined++; bk = 0; }
      }
      if (h % sampleEvery === 0) paths[s * points + h / sampleEvery] = bk;
    }
  }
  return { paths, points, sessions, sampleEvery, ruined, handsPlayed, sumNet, sumNet2, sumBet };
}

// Combine results from independent runs (different seeds) of simulateHands.
export function mergeHands(a, b) {
  if (!a) return b;
  const add = (x, y) => x.map((v, i) => v + y[i]);
  return {
    hands: a.hands + b.hands, sumY: a.sumY + b.sumY, sumY2: a.sumY2 + b.sumY2, sumNet: a.sumNet + b.sumNet, sumBet: a.sumBet + b.sumBet,
    bucketN: add(a.bucketN, b.bucketN), bucketY: add(a.bucketY, b.bucketY), bucketY2: add(a.bucketY2, b.bucketY2),
    shoeNet: a.shoeNet.concat(b.shoeNet), shoeBet: a.shoeBet.concat(b.shoeBet),
  };
}

// Combine session runs that share the same settings.
export function mergeSessions(a, b) {
  if (!a) return b;
  const paths = new Float32Array(a.paths.length + b.paths.length);
  paths.set(a.paths);
  paths.set(b.paths, a.paths.length);
  return {
    paths, points: a.points, sessions: a.sessions + b.sessions, sampleEvery: a.sampleEvery, ruined: a.ruined + b.ruined,
    handsPlayed: a.handsPlayed + b.handsPlayed, sumNet: a.sumNet + b.sumNet, sumNet2: a.sumNet2 + b.sumNet2, sumBet: a.sumBet + b.sumBet,
  };
}
