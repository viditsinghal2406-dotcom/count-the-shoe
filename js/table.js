import { makeRng } from '../src/rng.js';
import { makeShoe } from '../src/shoe.js';
import { startRound, legalActions, act, handTotal, isSoft } from '../src/round.js';
import { decide, cellFor } from '../src/strategy.js';
import { cardValue } from '../src/rules.js';
import { cardSVG, chipSVG, chipStack, SUITS, rankLabel } from './cards.js';

const $ = (id) => document.getElementById(id);
const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const ACTION_NAME = { H: 'hit', S: 'stand', D: 'double', P: 'split', R: 'surrender' };
const START_BANK = 1000;

export function initTable(getState) {
  let shoe, round = null, rcStart = 0, bank = START_BANK, bet = 25, rng = makeRng((Date.now() ^ 0x5eed) >>> 0);
  const stats = { hands: 0, decisions: 0, matched: 0, cost: 0 };
  let hintsOn = false, showCount = false;

  function newShoe() {
    const { rules } = getState();
    shoe = makeShoe({ decks: rules.decks, penetration: rules.penetration, rng });
    round = null;
    $('t-msg').textContent = 'Fresh shoe. Pick a bet and deal.';
    renderIdle();
  }

  // chips
  $('t-chiprow').innerHTML = [5, 25, 100].map((v) => `<button type="button" class="chipbtn" data-v="${v}" aria-label="Add ${v} dollars to the bet">${chipSVG(v)}</button>`).join('');
  $('t-chiprow').addEventListener('click', (e) => {
    const b = e.target.closest('.chipbtn');
    if (!b || round) return;
    bet = Math.min(bank, bet + +b.dataset.v);
    updateBet();
  });
  $('t-clear').addEventListener('click', () => { bet = Math.min(bank, 25); updateBet(); });
  $('t-showcount').addEventListener('change', (e) => { showCount = e.target.checked; renderCount(); });
  $('t-hints').addEventListener('change', (e) => { hintsOn = e.target.checked; if (round && !round.over) showHint(); });
  $('t-deal').addEventListener('click', deal);
  $('t-actions').addEventListener('click', (e) => { const b = e.target.closest('button[data-act]'); if (b) play(b.dataset.act); });
  document.addEventListener('keydown', (e) => {
    if (!round || round.over || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    const k = e.key.toUpperCase();
    if ('HSDPR'.includes(k) && k.length === 1 && legalNow().includes(k)) play(k);
  });

  const committed = () => (round ? round.hands.reduce((s, h) => s + h.bet, 0) : 0);
  function updateBet() { $('t-bet').textContent = money(bet); $('t-deal').disabled = bet < 5 || bet > bank; renderBank(); }
  function renderBank() { $('t-bank').textContent = money(bank - (round && !round.over ? committed() : 0)); }

  function legalNow() {
    const a = legalActions(round);
    const free = bank - committed();
    const h = round.hands[round.active];
    return a.split('').filter((x) => !((x === 'D' || x === 'P') && free < h.bet)).join('');
  }

  function deal() {
    if (bank < 5) { bank = START_BANK; bet = 25; updateBet(); $('t-msg').textContent = 'Rebought for $1,000. The house sends its regards.'; $('t-deal').textContent = 'Deal'; return; }
    let msg = '';
    if (shoe.needsShuffle()) { shoe.shuffle(); msg = 'Cut card came out. New shoe, count back to zero. '; }
    bet = Math.min(bet, bank);
    rcStart = shoe.rc;
    round = startRound(shoe, getState().rules, bet);
    stats.hands++;
    $('t-msg').textContent = msg;
    render();
    if (round.over) finishRound(); else { $('t-betting').hidden = true; $('t-actions').hidden = false; refreshActions(); showHint(); }
  }

  function describe(h) {
    return `${isSoft(h) ? 'soft' : 'hard'} ${handTotal(h)}`;
  }

  function play(a) {
    const h = round.hands[round.active];
    const up = round.dealer.cards[0];
    const legal = legalNow();
    if (!legal.includes(a)) return;
    // judge the move before making it
    const best = decide(getState().strategy, h, up, legal);
    const cell = cellFor(getState().strategy, h, cardValue(up), legal.includes('P'));
    const cost = Math.max(0, cell[best] - cell[a]);
    const label = legal.includes('P') && cardValue(h.cards[0]) === cardValue(h.cards[1]) ? `pair of ${rankLabel(h.cards[0])}s` : describe(h);
    stats.decisions++;
    const li = document.createElement('li');
    if (a === best || cost < 1e-9) {
      stats.matched++;
      li.className = 'ok';
      li.textContent = `${label} vs ${rankLabel(up) === 'A' ? 'A' : cardValue(up)}: ${ACTION_NAME[a]}. Matches the chart.`;
    } else {
      stats.cost += cost;
      li.className = 'bad';
      li.textContent = `${label} vs ${rankLabel(up) === 'A' ? 'A' : cardValue(up)}: you chose ${ACTION_NAME[a]}, chart says ${ACTION_NAME[best]}. Cost ${(cost * 100).toFixed(1)} cents per dollar.`;
    }
    $('t-log').prepend(li);
    while ($('t-log').children.length > 30) $('t-log').lastChild.remove();
    act(round, a);
    render();
    if (round.over) finishRound(); else { refreshActions(); showHint(); }
    renderLedger();
  }

  function refreshActions() {
    const legal = legalNow();
    $('t-actions').querySelectorAll('button').forEach((b) => { b.hidden = b.dataset.act === 'R' && !getState().rules.surrender; b.disabled = !legal.includes(b.dataset.act); });
  }
  function showHint() {
    if (!hintsOn || !round || round.over) { if (round && !round.over) $('t-msg').textContent = ''; return; }
    const best = decide(getState().strategy, round.hands[round.active], round.dealer.cards[0], legalNow());
    $('t-msg').innerHTML = `Chart says: <span class="hint-badge">${ACTION_NAME[best]}</span>`;
  }

  function finishRound() {
    bank += round.net;
    $('t-actions').hidden = true;
    $('t-betting').hidden = false;
    const n = round.net;
    let text;
    if (round.dealerBlackjack) text = round.playerBlackjack ? 'Both blackjack. Push.' : 'Dealer has blackjack.';
    else if (round.playerBlackjack) text = `Blackjack! Paid ${getState().rules.blackjackPays === 1.5 ? '3 to 2' : '6 to 5'}.`;
    else text = n > 0 ? `You win ${money(n)}.` : n < 0 ? `You lose ${money(-n)}.` : 'Push.';
    $('t-msg').textContent = text;
    bet = Math.max(5, Math.min(bet, bank));
    if (bank < 5) { $('t-msg').textContent += ' You are out of chips.'; $('t-deal').textContent = 'Rebuy $1,000'; $('t-deal').disabled = false; bet = 0; $('t-bet').textContent = money(0); } else updateBet();
    renderBank();
    renderCount();
    renderLedger();
  }

  function suitFor(owner, i) {
    owner.suits = owner.suits || [];
    while (owner.suits.length <= i) owner.suits.push(SUITS[rng.int(4)]);
    return owner.suits[i];
  }
  const BACK = (d) => cardSVG(0, 'spade', { back: true, delay: d });
  const cardHTML = (owner, i, d, old) => cardSVG(owner.cards[i], suitFor(owner, i), { cls: old ? 'old' : '', delay: d });

  function render() {
    const r = round;
    const fresh = !r.drawn;
    const shown = r.over ? r.dealer.cards.length : 1;
    const dr = r.dealerRendered || 0;
    let dh = '';
    for (let i = 0; i < shown; i++) dh += cardHTML(r.dealer, i, fresh ? 1 : Math.max(0, i - dr + 1), i < dr);
    if (!r.over) dh += BACK(fresh ? 3 : 0);
    r.dealerRendered = shown;
    $('t-dealer').innerHTML = dh;
    $('t-dtotal').textContent = r.over ? (r.dealerBlackjack ? '(blackjack)' : `(${handTotal(r.dealer)}${handTotal(r.dealer) > 21 ? ', bust' : ''})`) : `(showing ${cardValue(r.dealer.cards[0]) === 1 ? 'A' : cardValue(r.dealer.cards[0])})`;
    $('t-player').innerHTML = r.hands.map((h, hi) => {
      const rendered = h.rendered || 0;
      const cards = h.cards.map((_, i) => cardHTML(h, i, fresh ? i * 2 : Math.max(0, i - rendered), i < rendered)).join('');
      h.rendered = h.cards.length;
      const total = handTotal(h);
      let meta = `<span>${total > 21 ? 'bust' : (isSoft(h) ? 'soft ' : '') + total}</span><span class="stakechips">${chipStack(h.bet)}</span><span>${money(h.bet)}</span>`;
      if (r.over) meta += `<span class="result ${h.result > 0 ? 'win' : h.result < 0 ? 'lose' : ''}">${h.result > 0 ? '+' : ''}${money(h.result)}</span>`;
      return `<div class="phand ${!r.over && hi === r.active ? 'active' : ''}"><div class="hand">${cards}</div><div class="meta">${meta}</div></div>`;
    }).join('');
    r.drawn = true;
    renderBank();
    renderCount();
    $('t-left').textContent = Math.max(0, shoe.size - shoe.pos);
  }

  function visibleRC() {
    if (!round) return shoe.rc;
    if (round.over) return shoe.rc;
    let rc = rcStart + shoe.tags[round.dealer.cards[0]];
    for (const h of round.hands) for (const c of h.cards) rc += shoe.tags[c];
    return rc;
  }
  function renderCount() {
    const el = $('t-count');
    if (!showCount) { el.textContent = 'hidden'; return; }
    const rc = visibleRC();
    const decks = Math.max(0.25, shoe.decksLeft());
    el.textContent = `${rc > 0 ? '+' : ''}${rc} / ${(rc / decks > 0 ? '+' : '') + (rc / decks).toFixed(1)}`;
  }
  function renderLedger() {
    $('t-hands').textContent = stats.hands;
    $('t-acc').textContent = stats.decisions ? `${stats.matched} of ${stats.decisions} (${Math.round((100 * stats.matched) / stats.decisions)}%)` : 'n/a';
    $('t-cost').textContent = stats.cost.toFixed(2);
  }
  function renderIdle() {
    $('t-dealer').innerHTML = '';
    $('t-player').innerHTML = '';
    $('t-dtotal').textContent = '';
    $('t-actions').hidden = true;
    $('t-betting').hidden = false;
    $('t-left').textContent = shoe.size - shoe.pos;
    updateBet();
    renderCount();
  }

  newShoe();
  return { reset: newShoe };
}
