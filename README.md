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

**Basic strategy is computed.** For each dealer upcard I get the exact distribution of the dealer's final total (17 to 21 or bust), conditional on the dealer not having blackjack because the dealer peeks. Then for every hard total, soft total and pair I compute the expected value of stand, hit (playing optimally afterwards), double, split (each split hand played optimally, aces get one card) and late surrender, and take the largest. Cards are treated as independent draws, an infinite deck. A real 6-deck shoe moves a few borderline cells. Against Wizard of Odds' [4 to 8 deck chart](https://wizardofodds.com/games/blackjack/strategy/4-decks/) (S17, DAS, surrender; I compared the soft 13 to 16 rows against dealer 4 to 6 from its text version, and eyeballed the rest of my chart against the standard layout, not cell by cell), the two cells I found that differ are A,2 against 5 and A,4 against 4, which that chart doubles and mine hits, by 0.7 and 0.09 cents per dollar. The test suite asserts they are near-ties and nothing bigger. The house-edge test then plays this derived table against a real shoe, so any damage from the infinite-deck shortcut would show up in the measured edge.

**The engine is a real shoe.** Typed-array shoe, Fisher-Yates shuffle, a cut card at a chosen penetration, round state machine shared by the playable table and the simulator. Dealer peeks on an ace or ten, late surrender comes after the peek, no insurance, up to four hands, split aces take one card each and are not resplit unless you switch that on, 21 after a split pays 1:1. House edge is total net divided by total initial bets. Hands in one shoe are correlated, so the standard error treats each shoe as one observation (a ratio estimator) and not each hand.

**The count.** Hi-Lo tags: 2-6 are +1, 7-9 are 0, tens and aces are -1. True count is the running count divided by the exact number of decks left. Betting uses the floor of the true count (one unit at 1 or below, one more unit per true count, capped at the spread). The EV-by-true-count chart buckets by the true count rounded to the nearest whole number, and the slope is a least-squares fit of per-hand EV on bucket over true counts -3 to +5. Flat bet, basic strategy only, no index plays.

**Ruin.** The bankroll fan simulates sessions of fixed length and reports the fraction that hit zero. Next to it, the textbook formula exp(-2 mu B / sigma^2) using the measured per-hand mean and variance. The formula assumes a smooth random walk with unlimited time. It tracks the simulation roughly, not exactly, and the page says so.

**The machine.** Monte Carlo control from nothing: a simplified one-hand game (infinite deck, peek, hit/stand/double only), epsilon-greedy, Q as the running average return. The chart I derived is only used to grade it. With 30 million hands it agrees on 213 of the 215 cells where the best play wins by at least 4 cents per dollar. Splits and surrender are not learned.

## Numbers I checked against

Reference: Michael Shackleford, Wizard of Odds, [Blackjack Appendix 4, "Variance in Blackjack"](https://wizardofodds.com/games/blackjack/appendix/4/), summary table. Basic strategy, cut-card game, about ten billion hands per row. I read the figures from the raw page HTML, not a summary. The page does not say whether the dealer peeks or how often you may resplit. I assume peek and four hands, and the tests allow 0.02 percentage points of slack on top of four standard errors for that. I fixed that slack in the test harness before running the acceptance tests, and widening it later would have been a way to cheat, so it stays.

| Rules (6 decks) | Wizard of Odds | This engine, pinned-seed test (40M hands, +/- 1 SE) | This engine, six extra seeds (240M hands, +/- 1 SE) |
|---|---|---|---|
| S17, no DAS, no surrender, no resplit aces | 0.573% | 0.537% +/- 0.018 | 0.557% +/- 0.007 |
| H17, no DAS | 0.787% | 0.794% +/- 0.018 | 0.787% +/- 0.007 |
| H17, DAS | 0.628% | 0.681% +/- 0.018 | 0.639% +/- 0.007 |

Per-hand variance: 1.282 here against Wizard's 1.295 (S17), 1.298 against 1.308 (H17), 1.343 against 1.346 (H17 DAS). The first is about 1% low, consistently, which I put down to the same unknown resplit and peek details. The test allows 3%.

The six-seed means are 2.1 and 1.5 standard errors from the published figures for S17 and H17-DAS, so I am not claiming exact agreement, only agreement to about 0.02 percentage points, which is also about what the unstated rule details could plausibly move. The tests would fail at 0.1 and they do fail for a 0.16 point DAS switch and a 0.21 point H17-versus-S17 switch (those are the negative controls).

Hi-Lo slope: BlackjackInfo, [Blackjack School lesson 8](https://www.blackjackinfo.com/blackjack-school/lesson-08-money-management-part-2/), says the player's advantage increases by about 0.5% per true count. I measure 0.495% +/- 0.016% (1 SE, 20 million hands, 6 decks, S17, DAS). The test accepts 0.35% to 0.65% because it is a rule of thumb. Sign-flipped tags and uncorrelated tags both land outside that band. I also tried to confirm the 0.5% figure on Blackjack Apprenticeship, but the page returned 403 to me, so I am only citing the one I read.

## Tests

`npm test`: 67 tests. Hand-by-hand rounds with stacked shoes (blackjack payouts, peek, surrender, split aces, DAS, the four-hand cap, H17), true count arithmetic, strategy spot checks, risk-of-ruin formula against the exact +1/-1 gambler's ruin, reproducible seeds, the three house-edge acceptance tests, six negative controls that must fail (6:5 payout, DAS wrongly on, H17 wrongly against the S17 figure, a mimic-the-dealer player, flipped tags, junk tags), the RL agent against the derived chart and an untrained control.

## What I learned

- Hands within a shoe are correlated, so I compute the standard error with the shoe as the unit. For this game it barely mattered (0.0179% clustered against 0.0180% treating hands as independent), but I would rather know than assume.
- Which rule matters is lopsided. Blackjack paying 6:5 costs about 1.4 points (Wizard of Odds' figure, which I did not re-measure). Hitting soft 17 is about 0.2, and most other single rules sit below that.
- The count is worth about half a percent per true count, and a bad spread eats it. A 1-8 spread at 75% penetration with no index plays barely beats the house, and the fan chart shows how long "barely" takes to look like winning.
- The learner finds the chart with no knowledge of blackjack strategy. What it cannot find are the near-ties, which is also true of me.

## Known gaps

- No insurance, no index plays (the "Illustrious 18"), no back-counting. The EV-by-true-count slope is for basic strategy only.
- Infinite-deck strategy derivation (above). Not composition-dependent.
- Finite-horizon ruin from the simulation and infinite-horizon ruin from the formula are different quantities. They are shown together on purpose, and they are not expected to match.
- The RL learner plays a simplified game with no splits or surrender.

## Credits

Fonts self-hosted, SIL Open Font License: Bodoni Moda, Newsreader, IBM Plex Mono (via Fontsource). Suit shapes and cards are drawn as SVG in `js/cards.js`.
