import { makeRng } from './rng.js';

// Monte Carlo control from nothing: the agent plays a simplified hand (infinite deck, dealer peeks, hit / stand /
// double only, no splits, no surrender) and learns Q(state, action) as the average return. It is never told the rules
// of strategy. State: (hard-or-soft, hand total, dealer upcard, is-this-the-first-decision).
// Reward is net units: win 1, lose -1, push 0, doubled hands count double.

const S = 0, H = 1, D = 2;
const idx = (first, soft, total, up) => (((first * 2 + soft) * 22 + total) * 11 + up) * 3;

function draw(rng) {
  const r = rng.int(13) + 1;
  return r > 10 ? 10 : r;
}

// Returns an object with the Q table and a snapshot function giving the greedy policy as letters.
export function makeLearner({ h17, seed }) {
  const rng = makeRng(seed);
  const size = 2 * 2 * 22 * 11 * 3;
  const Q = new Float64Array(size);
  const N = new Float64Array(size);
  let episodes = 0, burned = false;

  function episode(epsilon) {
    // deal; peek means dealer blackjack and player blackjack rounds carry no decision, so skip them
    const p1 = draw(rng), p2 = draw(rng), up = draw(rng), hole = draw(rng);
    if ((up === 1 && hole === 10) || (up === 10 && hole === 1)) return;
    if ((p1 === 1 && p2 === 10) || (p1 === 10 && p2 === 1)) return;
    let total = p1 + p2, aces = (p1 === 1 ? 1 : 0) + (p2 === 1 ? 1 : 0);
    let first = 1;
    const visited = [];
    let reward;
    for (;;) {
      const soft = aces > 0 && total + 10 <= 21 ? 1 : 0;
      const eff = soft ? total + 10 : total;
      const base = idx(first, soft, soft ? eff : total, up);
      const nActions = first ? 3 : 2;
      // The first action is always drawn at random (exploring start), so every action of every opening
      // hand keeps getting samples. Later actions are epsilon-greedy.
      let a;
      if (first || rng.float() < epsilon) a = rng.int(nActions);
      else {
        a = S;
        for (let k = 1; k < nActions; k++) if (Q[base + k] > Q[base + a]) a = k;
      }
      visited.push(base + a);
      if (a === S) { reward = settleWithHole(eff, up, hole); break; }
      const c = draw(rng);
      total += c; if (c === 1) aces++;
      if (total > 21) { reward = a === D ? -2 : -1; break; }
      if (a === D) {
        const e2 = aces > 0 && total + 10 <= 21 ? total + 10 : total;
        reward = 2 * settleWithHole(e2, up, hole);
        break;
      }
      first = 0;
      const e = aces > 0 && total + 10 <= 21 ? total + 10 : total;
      if (e === 21) { reward = settleWithHole(21, up, hole); break; }
    }
    for (const i of visited) { N[i]++; Q[i] += (reward - Q[i]) / N[i]; }
  }
  function settleWithHole(eff, up, hole) {
    let total = up + hole, aces = (up === 1 ? 1 : 0) + (hole === 1 ? 1 : 0);
    for (;;) {
      const soft = aces > 0 && total + 10 <= 21;
      const e = soft ? total + 10 : total;
      if (e > 17 || (e === 17 && !(h17 && soft))) { total = e > 21 ? 22 : e; break; }
      const c = draw(rng);
      total += c; if (c === 1) aces++;
    }
    if (total > 21) return 1;
    return eff > total ? 1 : eff < total ? -1 : 0;
  }

  return {
    train(n, startEps, endEps, totalPlanned) {
      for (let i = 0; i < n; i++) {
        // Returns gathered while the later play was still bad are biased against "hit". After a quarter of the
        // run, forget how many samples there were, so the next ones overwrite that early average.
        if (!burned && episodes + i >= totalPlanned / 4) { N.fill(0); burned = true; }
        const t = Math.min(1, (episodes + i) / totalPlanned);
        episode(startEps + (endEps - startEps) * t);
      }
      episodes += n;
    },
    get episodes() { return episodes; },
    // Greedy action letters for first decisions: hard[total][up], soft[eff][up].
    policy() {
      const hard = [], soft = [];
      const pick = (first, sf, t, up) => {
        const base = idx(first, sf, t, up);
        let a = S;
        for (let k = 1; k < 3; k++) if (Q[base + k] > Q[base + a]) a = k;
        return 'SHD'[a];
      };
      for (let t = 4; t <= 20; t++) { hard[t] = []; for (let up = 1; up <= 10; up++) hard[t][up] = pick(1, 0, t, up); }
      for (let e = 12; e <= 20; e++) { soft[e] = []; for (let up = 1; up <= 10; up++) soft[e][up] = pick(1, 1, e, up); }
      return { hard, soft };
    },
  };
}
