# Count the Shoe: plan

## Stack
Static site, vanilla JS (ES modules), no framework, no build step. SVG for cards, chips and charts. `node:test` for tests. GitHub Pages via Actions. Heavy sims in a module Web Worker that contains no math, only calls into `src/`.

## Engine (`src/`)
- `rng.js`: same seeded xoshiro128** as roulette-graveyard.
- `shoe.js`: typed-array shoe of ranks 1..13, Fisher-Yates, cut card at a penetration fraction, Hi-Lo running count, true count = running count / decks left (exact, not rounded to half decks). Tags are injectable so negative controls can break them.
- `round.js`: one round as a small state machine (`startRound`, `legalActions`, `act`). Dealer peeks on A/10 up, late surrender after the peek, never insurance, up to 4 hands, split aces get one card and (optionally) can be resplit, 21 after a split is not a natural, double any two cards with DAS as a toggle. The playable table and the simulator drive the same functions.
- `strategy.js`: basic strategy is derived, not typed in (see below).
- `sim.js`: hands in shoe-sized clusters (flat bet, EV by true-count bucket, house edge), and bankroll sessions with a bet spread.
- `stats.js`: ratio-estimator SE over shoes, weighted slope of EV on true count, risk-of-ruin formula, percentile fans.

## How basic strategy is derived
Infinite-deck recursion, exact. For each dealer upcard: the dealer's final-total distribution (17..21, bust) conditional on no blackjack when the peek happened. Then, for every hard total, soft total and pair, the EV of stand, hit (playing optimally afterwards), double, surrender and split (each split hand played optimally, DAS respected, no further resplits in the EV, split aces one card). Best EV wins; the gap to second best is kept, because that is the heatmap's shading and the RL stretch's target. Checked against Wizard of Odds Appendix 5 (infinite deck) on all hard and soft cells. Finite decks change a few marginal cells; the house-edge test runs the derived table against a real 6-deck shoe.

## Reference figures
(Also checked: Wizard of Odds 4-8 deck S17 chart, text version, for soft doubles.)
1. House edge: Wizard of Odds, Blackjack Appendix 4 ("Variance in Blackjack"), Summary Table (checked in the raw HTML, not just a summary). Shackleford's simulation of about ten billion hands per table, basic strategy, cut-card game:
   - 6 decks, S17, no DAS, no surrender, no resplit aces: EV -0.00573 (edge 0.573%), variance 1.295. Primary case.
   - 6 decks, H17, same otherwise: -0.00787 (0.787%), variance 1.308. Checks the H17 toggle.
   - 6 decks, H17, DAS: -0.00628 (0.628%), variance 1.346. Checks the DAS toggle.
   The page does not say whether the dealer peeks or how many times you can resplit. I assume peek, resplit to 4 hands, double on any two cards. The fixed slack of 0.02 percentage points (on top of 4 standard errors) covers the resplit and cut-card details only. It does not cover the peek, which is tested by a no-peek negative control.
2. Hi-Lo slope: BlackjackInfo Blackjack School lesson 8: "the player's advantage increases by about .5%" per true count. Rule of thumb, no index plays. I test for a slope inside 0.35%..0.65% per true count, flat bet, and that sign-flipped and random tags land outside it.

## Tests that must be able to fail
- House edge: |measured - reference| < 4 SE + slack and 4 SE + slack < 0.1%, SE from shoe-level clusters (hands in a shoe are correlated). Pinned seeds. Controls through the same harness: 6:5 payout, H17 engine against the S17 reference, mimic-the-dealer strategy, a no-peek dealer that takes doubled and split bets.
- Per-hand variance vs the published 1.295.
- Slope with controls (flipped and random tags).
- Unit tests: exact hand-by-hand rounds with stacked shoes (blackjack pays, peek, surrender, split aces, DAS, 4-hand cap, dealer H17), strategy spot checks against well-known cells, true count arithmetic, risk-of-ruin formula against the exact +1/-1 gambler's ruin.

## UI (green felt)
Single long page. Felt green, brass and cream, card-index serif. Sections: the table (playable, with a basic-strategy check after each move), count trainer, heatmap, EV by true count, bankroll fan, explain text woven in between, sources. Fonts self-hosted woff2. Reduced-motion respected. 375px checked.

## Stretch
RL last, only if everything above is solid: Monte Carlo control on a simplified one-hand game (infinite deck, stand/hit/double), learned policy diffed against the derived chart as a heatmap that converges. Splits and surrender are out of scope for the learner.

## Known simplifications
- No insurance, no deviations (index plays), no Wong-out. The EV-by-true-count slope is for basic strategy only, which understates what a real counter gets.
- Bankroll risk of ruin uses the continuous-time formula exp(-2 mu B / sigma^2) next to the simulation; they are not expected to agree exactly.
