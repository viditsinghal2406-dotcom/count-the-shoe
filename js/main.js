import { makeRules } from '../src/rules.js';
import { deriveStrategy } from '../src/strategy.js';
import { renderHeatmap, renderLegend, renderEV, renderFan, renderRLGrid, pct } from './charts.js';
import { initTable } from './table.js';
import { initTrainer } from './trainer.js';

const $ = (id) => document.getElementById(id);
const state = { rules: makeRules(), strategy: null, kind: 'hard' };

function readRules() {
  return makeRules({
    decks: +$('r-decks').value, h17: $('r-h17').value === '1', blackjackPays: +$('r-bj').value,
    das: $('r-das').checked, surrender: $('r-sur').checked, penetration: +$('r-pen').value / 100,
  });
}

// One worker per job kind; starting a new job of the same kind cancels the old one.
const workers = {};
function job(kind, message, onMsg) {
  if (workers[kind]) workers[kind].terminate();
  const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  workers[kind] = w;
  const id = Math.random();
  return new Promise((resolve, reject) => {
    w.onmessage = (e) => {
      if (e.data.id !== id) return;
      if (e.data.kind === 'done') { resolve(e.data); w.terminate(); if (workers[kind] === w) delete workers[kind]; } else onMsg && onMsg(e.data);
    };
    w.onerror = (e) => reject(e);
    w.postMessage({ ...message, id });
  });
}

// ---- edge readout ----
let edgeTimer;
function measureEdge() {
  clearTimeout(edgeTimer);
  $('edgeNum').textContent = '...';
  $('edgeSE').textContent = 'dealing 3 million hands';
  edgeTimer = setTimeout(async () => {
    const seq = (measureEdge.n = (measureEdge.n || 0) + 1);
    const d = await job('edge', { type: 'edge', rules: state.rules, hands: 3_000_000, seed: 12345 });
    if (seq !== measureEdge.n) return;
    const e = d.summary.edge;
    $('edgeNum').textContent = (e > 0 ? 'House ' : 'Player ') + pct(Math.abs(e));
    $('edgeSE').textContent = `+/- ${pct(d.summary.se * 2)} (two standard errors)`;
    $('edgeBar').style.width = Math.min(100, Math.max(2, (e / 0.025) * 100)) + '%';
  }, 350);
}

function rulesChanged() {
  state.rules = readRules();
  state.strategy = deriveStrategy(state.rules);
  $('r-pen-out').textContent = $('r-pen').value + '%';
  drawHeat();
  table.reset();
  measureEdge();
}
function drawHeat() {
  renderHeatmap($('heat'), $('heatDetail'), state.strategy, state.kind);
  renderLegend($('heatLegend'), state.rules);
}
document.querySelectorAll('#rulesForm select, #rulesForm input').forEach((el) => el.addEventListener('input', rulesChanged));
document.querySelectorAll('.chart-tabs button').forEach((b) => b.addEventListener('click', () => {
  state.kind = b.dataset.kind;
  document.querySelectorAll('.chart-tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  drawHeat();
}));

// ---- EV by true count ----
$('ev-run').addEventListener('click', async () => {
  const hands = +$('ev-hands').value;
  $('ev-run').disabled = true;
  $('ev-prog').textContent = 'dealing...';
  const d = await job('ev', { type: 'edge', rules: state.rules, hands, seed: 777, progress: true }, (m) => { $('ev-prog').textContent = Math.round(m.frac * 100) + '%'; });
  $('ev-run').disabled = false;
  $('ev-prog').textContent = '';
  renderEV($('evChart'), d);
  const { slope, se, intercept } = d.slope;
  $('evCaption').textContent = `${hands.toLocaleString()} hands. Slope ${pct(slope, 2)} per true count (+/- ${pct(se * 2, 2)}, two standard errors), crossing zero near true count ${(-intercept / slope >= 0 ? '+' : '') + (-intercept / slope).toFixed(1)}. Gold line: fitted. Dashed: the half-a-percent rule of thumb. Whiskers: two standard errors, the range that would catch the true average about 19 times in 20.`;
});

// ---- bankroll fan ----
for (const [id, out] of [['f-spread', 'f-spread-out'], ['f-bank', 'f-bank-out']]) $(id).addEventListener('input', () => { $(out).textContent = $(id).value; });
$('f-run').addEventListener('click', async () => {
  const spread = +$('f-spread').value, bankroll = +$('f-bank').value, hands = +$('f-hands').value, n = +$('f-n').value;
  $('f-run').disabled = true;
  $('f-prog').textContent = 'simulating...';
  const d = await job('fan', { type: 'fan', rules: state.rules, spread, bankroll, handsPerSession: hands, sessions: n, seed: 4242 }, (m) => { $('f-prog').textContent = Math.round(m.frac * 100) + '%'; });
  $('f-run').disabled = false;
  $('f-prog').textContent = '';
  renderFan($('fanChart'), d, bankroll, hands);
  const s = d.summary;
  $('fanCaption').textContent = `${n.toLocaleString()} players, ${hands.toLocaleString()} hands each, starting with ${bankroll} units, spread 1 to ${spread}.`;
  const rows = [
    ['Average bet', s.avgBet.toFixed(2) + ' units'],
    ['Average result per hand', (s.mu >= 0 ? '+' : '') + s.mu.toFixed(4) + ' units'],
    ['Per-hand standard deviation', s.sd.toFixed(2) + ' units'],
    ['Players who went broke within this many hands', pct(d.ruined / d.sessions, 1)],
    ['Risk of ruin by the formula (given forever)', pct(d.ror, 1)],
  ];
  $('fanStats').hidden = false;
  $('fanStats').querySelector('tbody').innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
});

// ---- RL ----
// Frames arrive from the worker in a burst; play them back at a watchable pace.
let rlTimer;
$('rl-run').addEventListener('click', async () => {
  const episodes = +$('rl-eps').value;
  clearInterval(rlTimer);
  $('rl-run').disabled = true;
  const strat = state.strategy;
  const frames = [];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paint = (m) => {
    const a = renderRLGrid($('rl-hard'), 'hard', m.policy, strat), b = renderRLGrid($('rl-soft'), 'soft', m.policy, strat);
    $('rl-status').textContent = `${m.episodes.toLocaleString()} hands played. Clear disagreements with the chart: ${a.wrong + b.wrong} of ${a.total + b.total} cells.`;
    $('rl-prog').textContent = Math.round((m.episodes / episodes) * 100) + '%';
  };
  await job('rl', { type: 'rl', rules: state.rules, episodes, frames: 40, seed: 99 }, (m) => frames.push(m));
  const play = reduce ? [frames[frames.length - 1]] : frames;
  let i = 0;
  rlTimer = setInterval(() => {
    paint(play[i++]);
    if (i >= play.length) { clearInterval(rlTimer); $('rl-run').disabled = false; $('rl-prog').textContent = 'done'; }
  }, 130);
});

for (const id of ['evChart', 'fanChart']) $(id).classList.add('chart');
const table = initTable(() => state);
initTrainer();
rulesChanged();
