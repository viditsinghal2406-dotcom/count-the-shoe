import { makeRules } from '../src/rules.js';
import { deriveStrategy } from '../src/strategy.js';
import { renderHeatmap, renderLegend, renderEV, renderFan, renderRLGrid, pct } from './charts.js';
import { MIN_BEHIND } from '../src/shoe.js';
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
    const stop = () => { w.terminate(); if (workers[kind] === w) delete workers[kind]; };
    const fail = (err) => { stop(); reject(err); };
    w.onmessage = (e) => {
      if (e.data.id !== id) return;
      try {
        if (e.data.kind === 'done') { stop(); resolve(e.data); } else if (onMsg) onMsg(e.data);
      } catch (err) { fail(err); }
    };
    w.onerror = (e) => fail(new Error(e.message || 'the worker failed to run'));
    w.postMessage({ ...message, id });
  });
}

// Run a button's job: disable it, and always give it back, even when the job fails.
async function withButton(buttonId, progressId, fn) {
  const button = $(buttonId), progress = $(progressId);
  button.disabled = true;
  progress.textContent = 'working...';
  try {
    await fn(progress);
  } catch (err) {
    console.error(err);
    progress.textContent = `That run failed (${err.message}). Try again.`;
  } finally {
    button.disabled = false;
  }
}

// ---- edge readout ----
let edgeTimer, edgeRun = 0;
function measureEdge() {
  clearTimeout(edgeTimer);
  const run = ++edgeRun;
  $('edgeNum').textContent = '...';
  $('edgeSE').textContent = 'dealing 3 million hands';
  edgeTimer = setTimeout(async () => {
    try {
      const d = await job('edge', { type: 'edge', rules: state.rules, hands: 3_000_000, seed: 12345 });
      if (run !== edgeRun) return;
      const e = d.summary.edge;
      $('edgeNum').textContent = (e > 0 ? 'House ' : 'Player ') + pct(Math.abs(e));
      $('edgeSE').textContent = `+/- ${pct(d.summary.se * 2)} (two standard errors)`;
      $('edgeBar').style.width = Math.min(100, Math.max(2, (e / 0.025) * 100)) + '%';
    } catch (err) {
      console.error(err);
      $('edgeSE').textContent = `could not measure (${err.message})`;
    }
  }, 350);
}

// The cut card always leaves at least 20 cards behind it, which only bites on one- and two-deck shoes.
function penetrationLabel() {
  const size = state.rules.decks * 52, asked = state.rules.penetration;
  const used = Math.min(asked, (size - MIN_BEHIND) / size);
  const text = Math.round(asked * 100) + '%';
  return used < asked ? `${text} (held to ${Math.floor(used * 100)}% so a round can't run out)` : text;
}

function rulesChanged() {
  state.rules = readRules();
  state.strategy = deriveStrategy(state.rules);
  $('r-pen-out').textContent = penetrationLabel();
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

// Redraw from the last results when the window or phone orientation changes.
const drawn = {};
let resizeTimer;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => Object.values(drawn).forEach((draw) => draw()), 150); });

// ---- EV by true count ----
$('ev-run').addEventListener('click', () => withButton('ev-run', 'ev-prog', async (progress) => {
  const hands = +$('ev-hands').value;
  const d = await job('ev', { type: 'edge', rules: state.rules, hands, seed: 777, progress: true }, (m) => { progress.textContent = Math.round(m.frac * 100) + '%'; });
  progress.textContent = '';
  drawn.ev = () => renderEV($('evChart'), d);
  drawn.ev();
  const { slope, se, intercept } = d.slope;
  $('evCaption').textContent = `${hands.toLocaleString()} hands. Slope ${pct(slope, 2)} per true count (+/- ${pct(se * 2, 2)}, two standard errors), crossing zero near true count ${(-intercept / slope >= 0 ? '+' : '') + (-intercept / slope).toFixed(1)}. Gold line: fitted. Dashed: the half-a-percent rule of thumb. Whiskers: two standard errors, the range that would catch the true average about 19 times in 20.`;
}));

// ---- bankroll fan ----
for (const [id, out] of [['f-spread', 'f-spread-out'], ['f-bank', 'f-bank-out']]) $(id).addEventListener('input', () => { $(out).textContent = $(id).value; });
$('f-run').addEventListener('click', () => withButton('f-run', 'f-prog', async (progress) => {
  const spread = +$('f-spread').value, bankroll = +$('f-bank').value, hands = +$('f-hands').value, n = +$('f-n').value;
  const d = await job('fan', { type: 'fan', rules: state.rules, spread, bankroll, handsPerSession: hands, sessions: n, seed: 4242 }, (m) => { progress.textContent = Math.round(m.frac * 100) + '%'; });
  progress.textContent = '';
  drawn.fan = () => renderFan($('fanChart'), d, bankroll, hands);
  drawn.fan();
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
}));

// ---- RL ----
// Paint frames as the worker sends them, at most once per screen refresh.
$('rl-run').addEventListener('click', () => withButton('rl-run', 'rl-prog', async (progress) => {
  const episodes = +$('rl-eps').value;
  const strategy = state.strategy;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let latest = null, queued = false;
  const paint = () => {
    queued = false;
    const a = renderRLGrid($('rl-hard'), 'hard', latest.policy, strategy), b = renderRLGrid($('rl-soft'), 'soft', latest.policy, strategy);
    const wrong = a.wrong + b.wrong;
    $('rl-status').textContent = `${latest.episodes.toLocaleString()} hands played. ${wrong + a.close + b.close} of ${a.total + b.total} cells differ from the chart, ${wrong} of them by 4 cents or more.`;
    progress.textContent = Math.round((latest.episodes / episodes) * 100) + '%';
  };
  await job('rl', { type: 'rl', rules: state.rules, episodes, frames: 40, seed: 99 }, (m) => {
    latest = m;
    if (!reduce && !queued) { queued = true; requestAnimationFrame(paint); }
  });
  if (latest) paint();
  progress.textContent = 'done';
}));

for (const id of ['evChart', 'fanChart']) $(id).classList.add('chart');
const table = initTable(() => state);
initTrainer();
rulesChanged();

// Nothing on the page should sit empty waiting for a click. The learner is the heavy one, so it waits until you get near it.
$('ev-run').click();
$('f-run').click();
new IntersectionObserver((entries, observer) => {
  if (entries.some((e) => e.isIntersecting)) { observer.disconnect(); $('rl-run').click(); }
}, { rootMargin: '300px' }).observe($('rl'));
