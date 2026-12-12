import { makeRng } from '../src/rng.js';
import { HI_LO } from '../src/shoe.js';
import { cardSVG, SUITS, rankLabel } from './cards.js';

const $ = (id) => document.getElementById(id);
const sign = (n) => (n > 0 ? '+' : '') + n;

export function initTrainer() {
  const rng = makeRng((Date.now() ^ 0xc0ffee) >>> 0);
  const score = { run: [0, 0], tru: [0, 0] };
  let seq = [], timer = null, truth = 0, tq = null;

  function paintScore() {
    $('tr-rr').textContent = score.run[0]; $('tr-rt').textContent = score.run[1];
    $('tr-tr').textContent = score.tru[0]; $('tr-tt').textContent = score.tru[1];
  }
  document.querySelectorAll('#trainerUI .mode-tabs button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('#trainerUI .mode-tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    const run = b.dataset.mode === 'run';
    $('tr-run').hidden = !run; $('tr-true').hidden = run;
    $('tr-result').textContent = '';
    clearInterval(timer);
    if (!run && !tq) nextQuestion();
  }));
  $('tr-sp').addEventListener('input', () => { $('tr-sp-out').textContent = (+$('tr-sp').value).toFixed(1); });

  function deckOrder(n) {
    const cards = [];
    for (let d = 0; d < Math.ceil(n / 52); d++) for (let i = 0; i < 52; i++) cards.push((i % 13) + 1);
    for (let i = cards.length - 1; i > 0; i--) { const j = rng.int(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    return cards.slice(0, n);
  }
  const pick = () => SUITS[rng.int(4)];

  $('tr-go').addEventListener('click', () => {
    clearInterval(timer);
    const n = +$('tr-n').value, per = +$('tr-per').value, ms = +$('tr-sp').value * 1000 * per;
    seq = deckOrder(n);
    truth = seq.reduce((s, r) => s + HI_LO[r], 0);
    $('tr-result').textContent = '';
    $('tr-guess').value = ''; $('tr-guess').disabled = true; $('tr-check').disabled = true; $('tr-go').disabled = true;
    let i = 0;
    const step = () => {
      if (i >= seq.length) {
        clearInterval(timer);
        $('tr-stage').innerHTML = '<span class="hint">All dealt. What is the running count?</span>';
        $('tr-guess').disabled = false; $('tr-check').disabled = false; $('tr-go').disabled = false; $('tr-go').textContent = 'Go again';
        $('tr-guess').focus();
        return;
      }
      $('tr-stage').innerHTML = seq.slice(i, i + per).map((r) => cardSVG(r, pick())).join('');
      i += per;
    };
    step();
    timer = setInterval(step, ms);
  });
  $('tr-check').addEventListener('click', () => {
    const g = $('tr-guess').value;
    if (g === '') return;
    const ok = +g === truth;
    score.run[1]++; if (ok) score.run[0]++;
    paintScore();
    let run = 0;
    const chips = seq.map((r) => { run += HI_LO[r]; const t = HI_LO[r]; return `<span class="${t > 0 ? 'p' : t < 0 ? 'm' : ''}" title="running ${run}">${rankLabel(r)} ${sign(t)}</span>`; }).join('');
    $('tr-result').innerHTML = `${ok ? 'Right.' : `Off by ${Math.abs(+g - truth)}.`} The count was <b>${sign(truth)}</b>. ${seq.length % 52 === 0 && truth === 0 ? 'Whole decks always end at zero, so that one was a self-check.' : ''}<div class="seq">${chips}</div>`;
    $('tr-check').disabled = true;
  });

  function nextQuestion() {
    const decksLeft = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6][rng.int(9)];
    let rc, ratio;
    do { rc = rng.int(25) - 8; ratio = rc / decksLeft; } while (Math.abs(ratio - Math.trunc(ratio)) === 0.5);
    tq = { rc, decksLeft, answer: Math.round(ratio) };
    $('tr-tq').innerHTML = `Running count <b>${sign(rc)}</b>, about <b>${decksLeft}</b> deck${decksLeft === 1 ? '' : 's'} left in the shoe. True count?`;
    $('tr-tguess').value = '';
    $('tr-result').textContent = '';
    $('tr-tcheck').disabled = false;
  }
  $('tr-tnext').addEventListener('click', nextQuestion);
  $('tr-tcheck').addEventListener('click', () => {
    const g = $('tr-tguess').value;
    if (g === '' || !tq) return;
    const ok = +g === tq.answer;
    score.tru[1]++; if (ok) score.tru[0]++;
    paintScore();
    $('tr-result').innerHTML = `${ok ? 'Right.' : 'Not quite.'} ${sign(tq.rc)} divided by ${tq.decksLeft} is ${(tq.rc / tq.decksLeft).toFixed(2)}, which rounds to <b>${sign(tq.answer)}</b>.`;
    $('tr-tcheck').disabled = true;
  });
  paintScore();
}
