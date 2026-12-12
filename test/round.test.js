import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/rng.js';
import { makeShoe, HI_LO } from '../src/shoe.js';
import { makeRules } from '../src/rules.js';
import { startRound, legalActions, act } from '../src/round.js';
import { simulateHands } from '../src/sim.js';
import { deriveStrategy } from '../src/strategy.js';

// Deal order: player, dealer up, player, dealer hole, then draws in order. Ranks: 1 = ace, 11-13 = J Q K.
function round(stack, overrides = {}, bet = 1) {
  const rules = makeRules(overrides);
  const shoe = makeShoe({ decks: 6, penetration: 0.75, rng: makeRng(1) });
  shoe.stack([...stack, ...new Array(40).fill(2)]);
  return startRound(shoe, rules, bet);
}

test('player blackjack pays 3:2, and 6:5 when configured', () => {
  assert.equal(round([1, 5, 13, 9]).net, 1.5);
  assert.equal(round([1, 5, 13, 9], { blackjackPays: 1.2 }, 10).net, 12);
});
test('dealer peeks: ace up with a ten underneath ends the round before any action', () => {
  const r = round([10, 1, 9, 13]);
  assert.ok(r.over);
  assert.equal(r.net, -1);
});
test('blackjack against blackjack pushes', () => {
  assert.equal(round([1, 1, 13, 13]).net, 0);
});
test('dealer with a ten up and no blackjack: round goes on, nothing is revealed early', () => {
  const r = round([10, 13, 9, 7]);
  assert.equal(r.over, false);
  assert.equal(r.peeked, true);
});
test('late surrender is offered only when the rule is on, and returns half', () => {
  assert.ok(!legalActions(round([10, 10, 6, 7])).includes('R'));
  const r = round([10, 10, 6, 7], { surrender: true });
  assert.ok(legalActions(r).includes('R'));
  act(r, 'R');
  assert.equal(r.net, -0.5);
});
test('surrender is not offered once you have split', () => {
  const r = round([8, 6, 8, 10, 3, 3], { surrender: true });
  act(r, 'P');
  assert.ok(!legalActions(r).includes('R'));
});
test('split aces get one card each; a 21 afterwards pays 1:1, not 3:2', () => {
  const r = round([1, 6, 1, 10, 10, 9, 2]); // dealer 16 draws a 2 -> 18
  act(r, 'P');
  assert.ok(r.over, 'both split aces are finished after one card');
  assert.equal(r.hands.length, 2);
  assert.equal(r.net, 2);
});
test('split aces cannot be resplit unless the rule allows it', () => {
  const stack = [1, 6, 1, 10, 1, 9, 10, 10, 10];
  const a = round(stack);
  act(a, 'P');
  assert.equal(a.hands.length, 2);
  const b = round(stack, { resplitAces: true });
  act(b, 'P');
  assert.ok(legalActions(b).includes('P'), 'ace on an ace may be resplit');
});
test('double after split follows the DAS rule', () => {
  const stack = [8, 6, 8, 10, 3, 5];
  const yes = round(stack, { das: true });
  act(yes, 'P');
  assert.ok(legalActions(yes).includes('D'));
  const no = round(stack, { das: false });
  act(no, 'P');
  assert.ok(!legalActions(no).includes('D'));
});
test('never more than 4 hands', () => {
  const r = round([8, 6, 8, 10, ...new Array(30).fill(8)]);
  while (legalActions(r).includes('P')) act(r, 'P');
  assert.equal(r.hands.length, 4);
});
test('double doubles the stake, takes exactly one card and settles at 2x', () => {
  const r = round([5, 6, 6, 10, 10, 9]); // player 11 doubles into 21, dealer 16 draws 9 -> bust? 16+9 = 25
  act(r, 'D');
  assert.equal(r.hands[0].cards.length, 3);
  assert.equal(r.net, 2);
});
test('dealer hits soft 17 only when H17 is on', () => {
  const stack = [13, 1, 12, 6, 10];
  const s17 = round(stack, { h17: false });
  act(s17, 'S');
  assert.equal(s17.dealer.cards.length, 2);
  assert.equal(s17.net, 1);
  const h17 = round(stack, { h17: true });
  act(h17, 'S');
  assert.equal(h17.dealer.cards.length, 3);
  assert.equal(h17.net, 1);
});
test('dealer does not draw when every player hand has busted', () => {
  const r = round([10, 6, 6, 10, 13]);
  act(r, 'H');
  assert.equal(r.net, -1);
  assert.equal(r.dealer.cards.length, 2);
});
test('push on equal totals', () => {
  const r = round([10, 10, 8, 8]); // player 18, dealer 18
  act(r, 'S');
  assert.equal(r.net, 0);
});

test('shoe: running count and true count arithmetic', () => {
  const shoe = makeShoe({ decks: 2, penetration: 0.5, rng: makeRng(5) });
  shoe.stack([2, 3, 4, 5, 6, 7, 8, 9, 10, 1]); // +5, then 0s, then -1 -1 = +3
  for (let i = 0; i < 10; i++) shoe.draw();
  assert.equal(shoe.rc, 3);
  assert.ok(Math.abs(shoe.trueCount() - 3 / ((104 - 10) / 52)) < 1e-12);
  assert.equal(HI_LO.slice(1).reduce((a, b) => a + b, 0), 0, 'a full suit balances to zero');
});
test('shoe: shuffle keeps the multiset and the cut card triggers a reshuffle', () => {
  const shoe = makeShoe({ decks: 6, penetration: 0.75, rng: makeRng(9) });
  const counts = new Array(14).fill(0);
  for (const c of shoe.cards) counts[c]++;
  for (let r = 1; r <= 13; r++) assert.equal(counts[r], 24);
  assert.equal(shoe.needsShuffle(), false);
  for (let i = 0; i < 234; i++) shoe.draw();
  assert.equal(shoe.needsShuffle(), true);
});

test('a split hand waits for its second card until its turn', () => {
  const r = round([8, 6, 8, 10, 3, 5]);
  act(r, 'P');
  assert.deepEqual(r.hands.map((h) => h.cards.length), [2, 1]);
  act(r, 'S');
  assert.equal(r.hands[1].cards.length, 2);
  assert.equal(r.hands[1].cards[1], 5);
});
test('no-peek game: a late dealer blackjack takes the doubled stake; the peek game never lets you double', () => {
  const stack = [5, 1, 6, 13]; // player 11, dealer ace up with a king underneath
  const peek = round(stack);
  assert.ok(peek.over);
  assert.equal(peek.net, -1);
  const r = round(stack, { peek: false });
  assert.equal(r.over, false);
  act(r, 'D');
  assert.equal(r.net, -2);
});
test('shoe: one deck at 90% still keeps 20 cards behind the cut card', () => {
  const shoe = makeShoe({ decks: 1, penetration: 0.9, rng: makeRng(3) });
  for (let i = 0; i < 31; i++) shoe.draw();
  assert.equal(shoe.needsShuffle(), false);
  shoe.draw();
  assert.equal(shoe.needsShuffle(), true);
  assert.equal(shoe.size - shoe.pos, 20);
});
test('one and two decks at 90% never run dry in the middle of a round', () => {
  for (const decks of [1, 2]) {
    const rules = makeRules({ decks, penetration: 0.9, resplitAces: true });
    const res = simulateHands({ rules, strategy: deriveStrategy(rules), hands: 1_000_000, seed: 6 });
    assert.equal(res.emergencies, 0);
  }
});
