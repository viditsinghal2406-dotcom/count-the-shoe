// A shoe is a typed array of ranks 1..13 (1 = ace, 11-13 = J Q K). Value of a rank is min(rank, 10).
// Hi-Lo tags by rank. Index 0 unused.
export const HI_LO = [0, -1, 1, 1, 1, 1, 1, 0, 0, 0, -1, -1, -1, -1];

export function makeShoe({ decks, penetration, rng, tags = HI_LO }) {
  const size = decks * 52;
  const cards = new Uint8Array(size);
  for (let i = 0; i < size; i++) cards[i] = (i % 13) + 1;
  const shoe = { cards, size, pos: 0, rc: 0, penetration, tags };

  shoe.shuffle = () => {
    for (let i = size - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      const t = cards[i]; cards[i] = cards[j]; cards[j] = t;
    }
    shoe.pos = 0;
    shoe.rc = 0;
  };
  shoe.draw = () => {
    if (shoe.pos >= size) shoe.shuffle(); // only if a round outruns the shoe, which a sane penetration prevents
    const c = cards[shoe.pos++];
    shoe.rc += tags[c];
    return c;
  };
  // The cut card sits at `penetration` of the shoe; the round in progress is finished, then we reshuffle.
  shoe.needsShuffle = () => shoe.pos >= size * penetration;
  shoe.decksLeft = () => (size - shoe.pos) / 52;
  shoe.trueCount = () => shoe.rc / shoe.decksLeft();
  // Test helper: a shoe that deals exactly these ranks in order.
  shoe.stack = (ranks) => {
    for (let i = 0; i < ranks.length; i++) cards[i] = ranks[i];
    shoe.pos = 0;
    shoe.rc = 0;
  };
  shoe.shuffle();
  return shoe;
}
