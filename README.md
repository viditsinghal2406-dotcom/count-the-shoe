# Count the Shoe

A playable blackjack table, a Hi-Lo count trainer and a basic-strategy chart that I derived instead of copying, all backed by a simulator I checked against published house-edge figures. Everything runs in the browser, no server, no build step.

**Live:** https://viditsinghal2406-dotcom.github.io/count-the-shoe/

![The table, mid-hand, with the count showing and the chart grading my mistakes](docs/table.png)

![Average result per hand by true count, with the fitted slope and the half-a-percent rule of thumb](docs/ev-by-true-count.png)

## Run it

```
npm test                       # about two minutes, most of it simulated hands
python -m http.server 8000     # then open http://localhost:8000
```

Node 22 or newer. No dependencies. ES modules, so open it through a server, not as a file.

## The math

**Basic strategy is computed.** For each dealer upcard I get the exact distribution of the dealer's final total (17 to 21 or bust), conditional on the dealer not having blackjack because the dealer peeks. Then for every hard total, soft total and pair I compute the expected value of stand, hit (playing optimally afterwards), double, split (each split hand played optimally, aces get one card) and late surrender, and take the largest. Cards are treated as independent draws, an infinite deck. The derivation is checked cell by cell against Wizard of Odds' [infinite-deck expected returns, Appendix 5](https://wizardofodds.com/games/blackjack/appendix/5/) (S17, DAS, dealer has no blackjack): the best of stand, hit and double matches on all 240 hard and soft cells (5 to 20, and A,2 to A,9, against every upcard) to the four decimals printed there. Pairs are not compared, because that table resplits without limit. A finite shoe differs: Wizard's [4 to 8 deck chart](https://wizardofodds.com/games/blackjack/strategy/4-decks/) doubles A,2 against 5 and A,4 against 4, where the infinite-deck values (theirs and mine) say hit, by 0.7 and 0.09 cents per dollar. I compared that chart only on the soft 13 to 16 rows against dealer 4 to 6, so there may be other finite-deck differences I have not listed. The house-edge test plays the derived table against a real 6-deck shoe.

**The engine is a real shoe.** Typed-array shoe, Fisher-Yates shuffle, a cut card at a chosen penetration, round state machine shared by the playable table and the simulator. Dealer peeks on an ace or ten, late surrender comes after the peek, no insurance, up to four hands, split aces take one card each and are not resplit unless you switch that on, 21 after a split pays 1:1. House edge is total net divided by total initial bets. Hands in one shoe are correlated, so the standard error treats each shoe as one observation (a ratio estimator) and not each hand.

**The count.** Hi-Lo tags: 2-6 are +1, 7-9 are 0, tens and aces are -1. True count is the running count divided by the exact number of decks left. Betting uses the floor of the true count (one unit at 1 or below, one more unit per true count, capped at the spread). The EV-by-true-count chart buckets by the true count rounded to the nearest whole number, and the slope is a least-squares fit of per-hand EV on bucket over true counts -3 to +5. Flat bet, basic strategy only, no index plays (departures from the chart driven by the count).

**Ruin.** The bankroll fan simulates sessions of fixed length and reports the fraction that hit zero. Next to it, the textbook formula exp(-2 mu B / sigma^2) using the measured per-hand mean and variance. The formula assumes a smooth random walk with unlimited time. It tracks the simulation roughly, not exactly, and the page says so.

**The machine.** Monte Carlo control from nothing: a simplified one-hand game (infinite deck, peek, hit/stand/double only). The opening move is always picked at random, later moves are epsilon-greedy, Q is the running average return, and after a quarter of the run the sample counts are reset so early bad play does not stay baked into the averages. The chart I derived is only used to grade it. With 30 million hands (the test's seed) it matches on all 215 cells where the best play wins by at least 4 cents per dollar, and on 237 of all 250. The 13 it misses, with the gap in cents: hard 9 v 2 (1.3), hard 10 v 10 (3.4), hard 11 v A (3.4), hard 12 v 3 (1.9), hard 16 v 10 (0.1), soft 12 v 5 (3.1), soft 13 v 5 (0.7), soft 15 v 3 (3.6), soft 16 v 3 (1.6), soft 17 v 2 (0.7), soft 18 v 2 (0.2), soft 18 v 10 (3.4), soft 18 v A (0.7). Some of those are close to coin flips; several are not, at 3 cents and up. The page uses a different seed and offers shorter runs, which miss more, including a few cells above 4 cents. Splits and surrender are not learned.

## Numbers I checked against

Reference: Michael Shackleford, Wizard of Odds, [Blackjack Appendix 4, "Variance in Blackjack"](https://wizardofodds.com/games/blackjack/appendix/4/), summary table. Basic strategy, cut-card game, about ten billion hands per row. I read the figures from the raw page HTML, not a summary.

That page does not say whether the dealer peeks, how often you may resplit, or where the cut card sits. I assume a peek game, four hands and 75% penetration. The tests allow 0.02 percentage points of slack on top of the statistical band, and that slack is for the resplit and cut-card details only. It could not cover the peek: a no-peek dealer, playing this same strategy, measures about 0.2 points worse and is a negative control. So the close match is also evidence that the source is a peek game.

| Rules (6 decks) | Wizard of Odds | Default test: one seed, 40M hands (+/- 1 SE) | Pooled check: six seeds, 240M hands (+/- 1 SE) |
|---|---|---|---|
| S17, no DAS, no surrender, no resplit aces | 0.573% | 0.536% +/- 0.018 | 0.556% +/- 0.007 (-2.3 SE) |
| H17, no DAS | 0.787% | 0.789% +/- 0.018 | 0.786% +/- 0.007 (-0.2 SE) |
| H17, DAS | 0.628% | 0.687% +/- 0.018 | 0.649% +/- 0.007 (+2.8 SE) |

What is actually enforced, in two layers:

- `npm test` accepts a difference up to four standard errors plus 0.02, about 0.092 points. That is coarse. It reliably catches an error of about 0.12 points or more, and can miss smaller ones. The H17 DAS row, for one, sits more than three standard errors high on its pinned seed and still passes.
- `POOLED=1 node --test test/pooled.test.js` uses 240M hands per row and three standard errors plus 0.02, about 0.042 points. It takes several minutes, so it is not part of `npm test`.

The S17 row comes out 0.017 points below the published figure in the pooled run, in the player's favour, at 2.3 standard errors. I do not have an explanation for it. H17 with DAS misses the other way, 0.021 points above the published figure at 2.8 standard errors, also unexplained. Both are inside what the pooled check allows, which is not the same as explained.

Per-hand variance, engine against Wizard: 1.282 against 1.295 (S17), 1.298 against 1.308 (H17), 1.343 against 1.346 (H17 DAS). The shortfall is uneven (about 1% on the first row, much less on the last) and unexplained. The test allows 3%.

Hi-Lo slope: BlackjackInfo, [Blackjack School lesson 8](https://www.blackjackinfo.com/blackjack-school/lesson-08-money-management-part-2/), says the player's advantage increases by about 0.5% per true count. I measure 0.487% +/- 0.016% (1 SE, 20 million hands, 6 decks, S17, DAS). The test accepts 0.35% to 0.65% because it is a rule of thumb. Sign-flipped tags and uncorrelated tags both land outside that band. I also tried to confirm the 0.5% figure on Blackjack Apprenticeship, but the page returned 403 to me, so I am only citing the one I read.

## Tests

`npm test`: 77 tests, 3 of them the pooled checks that are skipped unless `POOLED=1`. Hand-by-hand rounds with stacked shoes (blackjack payouts, peek and no-peek, surrender, split aces, DAS, the four-hand cap, H17), a cut card that cannot let one- or two-deck shoes run dry, true count arithmetic, strategy spot checks, all 240 hard and soft cells against Appendix 5, risk-of-ruin formula against the exact +1/-1 gambler's ruin, reproducible seeds, the three house-edge acceptance tests, the RL agent against the derived chart, and negative controls that must fail: 6:5 payout, DAS wrongly on, H17 wrongly against the S17 figure, a no-peek dealer, a mimic-the-dealer player, flipped tags, junk tags, an H17 derivation against the S17 table and an untrained learner.

## What I learned

- Hands within a shoe are correlated, so I compute the standard error with the shoe as the unit. For this game it barely mattered (0.0179% clustered against 0.0180% treating hands as independent), but I would rather know than assume.
- Which rule matters is lopsided. In my engine, paying blackjack 6:5 in place of 3:2 moves the house edge from 0.54% to 1.90%, about 1.36 points (6 decks, S17, no DAS, 40M hands each on the same seed). Hitting soft 17 is about 0.2.
- The count is worth about half a percent per true count, and a bad spread eats it. A 1-8 spread at 75% penetration with no index plays barely beats the house, and the fan chart shows how long "barely" takes to look like winning.
- The learner gets the big decisions with no knowledge of blackjack strategy. Cells a few cents apart stay wrong even after 30 million hands.

## Known gaps

- No insurance, no index plays (the "Illustrious 18"), no back-counting. The EV-by-true-count slope is for basic strategy only.
- Infinite-deck strategy derivation (above). Not composition-dependent.
- Finite-horizon ruin from the simulation and infinite-horizon ruin from the formula are different quantities. They are shown together on purpose, and they are not expected to match.
- The RL learner plays a simplified game with no splits or surrender.

## Credits

Fonts self-hosted, SIL Open Font License: Bodoni Moda, Newsreader, IBM Plex Mono (via Fontsource). Suit shapes and cards are drawn as SVG in `js/cards.js`.
