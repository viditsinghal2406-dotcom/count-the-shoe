import { cardValue } from './rules.js';

// One round of blackjack as a small state machine. The playable table and the simulator both drive this.
// Money is in units of whatever `bet` is; net is absolute (a won 2-unit bet nets +2).

function newHand(bet, fromSplit) {
  return { cards: [], bet, total: 0, aces: 0, done: false, fromSplit, aceLock: false, surrendered: false, doubled: false, result: 0 };
}
function addCard(h, rank) {
  const v = cardValue(rank);
  h.cards.push(rank);
  h.total += v;
  if (v === 1) h.aces++;
}
export const isSoft = (h) => h.aces > 0 && h.total + 10 <= 21;
export const handTotal = (h) => (isSoft(h) ? h.total + 10 : h.total);
const isNatural = (h) => h.cards.length === 2 && handTotal(h) === 21;

export function startRound(shoe, rules, bet) {
  const player = newHand(bet, false);
  const dealer = newHand(0, false);
  const r = { shoe, rules, bet, hands: [player], dealer, active: 0, over: false, net: 0, dealerBlackjack: false, playerBlackjack: false, peeked: false };
  addCard(player, shoe.draw());
  addCard(dealer, shoe.draw());
  addCard(player, shoe.draw());
  addCard(dealer, shoe.draw());
  const up = cardValue(dealer.cards[0]);
  const dealerNatural = isNatural(dealer);
  r.peeked = rules.peek && (up === 1 || up === 10);
  r.playerBlackjack = isNatural(player);
  if (r.playerBlackjack) {
    r.dealerBlackjack = dealerNatural;
    r.net = dealerNatural ? 0 : bet * rules.blackjackPays;
    player.result = r.net;
    finish(r);
  } else if (r.peeked && dealerNatural) {
    // Peek: only the original bet is at risk.
    r.dealerBlackjack = true;
    r.net = -bet;
    player.result = r.net;
    finish(r);
  }
  return r;
}

function finish(r) {
  r.over = true;
  for (const h of r.hands) h.done = true;
}

// Returns a string of single-letter actions: S stand, H hit, D double, P split, R surrender.
export function legalActions(r) {
  const h = r.hands[r.active];
  const canSplitMore = r.hands.length < r.rules.maxHands;
  const pair = h.cards.length === 2 && cardValue(h.cards[0]) === cardValue(h.cards[1]);
  if (h.aceLock) return pair && h.cards[0] === 1 && h.cards[1] === 1 && r.rules.resplitAces && canSplitMore ? 'SP' : 'S';
  let a = 'SH';
  if (h.cards.length === 2 && (!h.fromSplit || r.rules.das)) a += 'D';
  if (pair && canSplitMore) a += 'P';
  if (r.rules.surrender && r.hands.length === 1 && !h.fromSplit && h.cards.length === 2) a += 'R';
  return a;
}

// A split hand gets its second card when its turn comes, as at a real table.
function dealSecondCard(r, h) {
  h.needsCard = false;
  addCard(h, r.shoe.draw());
  if (h.splitAces) {
    h.aceLock = true;
    const pairAgain = h.cards[1] === 1 && r.rules.resplitAces && r.hands.length < r.rules.maxHands;
    if (!pairAgain) h.done = true;
  } else if (handTotal(h) === 21) h.done = true;
}

function nextHand(r) {
  for (; r.active < r.hands.length; r.active++) {
    const h = r.hands[r.active];
    if (h.needsCard) dealSecondCard(r, h);
    if (!h.done) return;
  }
  dealerAndSettle(r);
}

function dealerAndSettle(r) {
  const { dealer, rules, shoe } = r;
  const live = r.hands.some((h) => !h.surrendered && h.total <= 21);
  if (live) {
    for (;;) {
      const t = handTotal(dealer);
      if (t > 17 || (t === 17 && !(rules.h17 && isSoft(dealer)))) break;
      addCard(dealer, shoe.draw());
    }
  }
  const dt = handTotal(dealer);
  let net = 0;
  // only reachable without a peek: a dealer blackjack found now takes everything, doubles and splits included
  r.dealerBlackjack = isNatural(dealer);
  for (const h of r.hands) {
    if (r.dealerBlackjack) h.result = -h.bet;
    else if (h.surrendered) h.result = -0.5 * h.bet;
    else if (h.total > 21) h.result = -h.bet;
    else {
      const pt = handTotal(h);
      if (dt > 21 || pt > dt) h.result = h.bet;
      else if (pt < dt) h.result = -h.bet;
      else h.result = 0;
    }
    net += h.result;
  }
  r.net = net;
  r.over = true;
}

export function act(r, action) {
  const { shoe } = r;
  const h = r.hands[r.active];
  if (action === 'S') {
    h.done = true;
  } else if (action === 'H') {
    addCard(h, shoe.draw());
    if (h.total > 21 || handTotal(h) === 21) h.done = true;
  } else if (action === 'D') {
    h.bet *= 2;
    h.doubled = true;
    addCard(h, shoe.draw());
    h.done = true;
  } else if (action === 'R') {
    h.surrendered = true;
    h.done = true;
  } else if (action === 'P') {
    const rank = h.cards[1];
    const aces = h.cards[0] === 1;
    const second = newHand(h.bet, true);
    h.cards.length = 1;
    h.total = cardValue(h.cards[0]);
    h.aces = h.cards[0] === 1 ? 1 : 0;
    h.fromSplit = true;
    addCard(second, rank);
    r.hands.splice(r.active + 1, 0, second);
    h.splitAces = second.splitAces = aces;
    second.needsCard = true;
    dealSecondCard(r, h);
  } else throw new Error('bad action ' + action);
  nextHand(r);
}
