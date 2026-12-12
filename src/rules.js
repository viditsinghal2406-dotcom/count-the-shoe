export const DEFAULT_RULES = {
  decks: 6,
  h17: false,          // dealer hits soft 17
  das: true,           // double after split
  blackjackPays: 1.5,  // 1.5 for 3:2, 1.2 for 6:5
  surrender: false,    // late surrender, after the dealer peeks
  resplitAces: false,
  maxHands: 4,
  peek: true,          // dealer checks for blackjack before you act; false = no-peek game (a test control)
  penetration: 0.75,   // fraction of the shoe dealt before the cut card
};

export function makeRules(overrides = {}) {
  return { ...DEFAULT_RULES, ...overrides };
}

export const cardValue = (rank) => (rank > 10 ? 10 : rank);
