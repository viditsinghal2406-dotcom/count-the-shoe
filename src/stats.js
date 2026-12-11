import { TC_MIN } from './sim.js';

// House edge as a ratio of sums, with a standard error that respects the fact that hands within one
// shoe are correlated: treat each shoe as one observation (ratio estimator).
export function edgeSummary(res) {
  const R = res.sumNet / res.sumBet;
  const m = res.shoeNet.length;
  let ss = 0;
  for (let i = 0; i < m; i++) {
    const e = res.shoeNet[i] - R * res.shoeBet[i];
    ss += e * e;
  }
  const se = Math.sqrt((m / (m - 1)) * ss) / res.sumBet;
  const mean = res.sumY / res.hands;
  const variance = res.sumY2 / res.hands - mean * mean;
  return { edge: -R, ev: R, se, variance, hands: res.hands, shoes: m };
}

// EV per hand (units of the bet) in each true-count bucket, with a hand-level SE.
export function bucketTable(res) {
  const out = [];
  for (let i = 0; i < res.bucketN.length; i++) {
    const n = res.bucketN[i];
    if (n === 0) continue;
    const mean = res.bucketY[i] / n;
    const variance = res.bucketY2[i] / n - mean * mean;
    out.push({ tc: i + TC_MIN, n, ev: mean, se: Math.sqrt(variance / n) });
  }
  return out;
}

// Least-squares slope of per-hand EV on true count over buckets lo..hi, from the hand-level sums.
export function evSlope(res, lo, hi) {
  let N = 0, Sx = 0, Sxx = 0, Sy = 0, Sxy = 0, Syy = 0;
  for (let i = 0; i < res.bucketN.length; i++) {
    const x = i + TC_MIN;
    if (x < lo || x > hi) continue;
    const n = res.bucketN[i];
    N += n; Sx += n * x; Sxx += n * x * x;
    Sy += res.bucketY[i]; Sxy += x * res.bucketY[i]; Syy += res.bucketY2[i];
  }
  const sxx = Sxx - (Sx * Sx) / N;
  const sxy = Sxy - (Sx * Sy) / N;
  const slope = sxy / sxx;
  const intercept = Sy / N - slope * (Sx / N);
  const sst = Syy - (Sy * Sy) / N;
  const sse = sst - slope * sxy;
  const se = Math.sqrt(sse / (N - 2) / sxx);
  return { slope, intercept, se, n: N };
}

// Risk of ruin from the Brownian approximation: exp(-2 mu B / sigma^2), per-hand mean and variance in units.
export function riskOfRuin(mu, variance, bankroll) {
  if (mu <= 0) return 1;
  return Math.exp((-2 * mu * bankroll) / variance);
}

export function sessionSummary(res) {
  const mu = res.sumNet / res.handsPlayed;
  const variance = res.sumNet2 / res.handsPlayed - mu * mu;
  return { mu, variance, sd: Math.sqrt(variance), avgBet: res.sumBet / res.handsPlayed, ruinRate: res.ruined / res.sessions };
}

// Percentile fan across sessions at each sampled point. Ruined sessions are included at 0.
export function fan(res, quantiles = [0.05, 0.25, 0.5, 0.75, 0.95]) {
  const { paths, points, sessions } = res;
  const out = quantiles.map(() => new Float32Array(points));
  const col = new Float32Array(sessions);
  for (let p = 0; p < points; p++) {
    for (let s = 0; s < sessions; s++) col[s] = paths[s * points + p];
    col.sort();
    quantiles.forEach((q, k) => { out[k][p] = col[Math.min(sessions - 1, Math.floor(q * sessions))]; });
  }
  return out;
}
