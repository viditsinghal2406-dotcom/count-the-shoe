// A shoe is a typed array of ranks 1..13 (1 = ace, 11-13 = J Q K). Value of a rank is min(rank, 10).
// Hi-Lo tags by rank. Index 0 unused.
export const HI_LO = [0, -1, 1, 1, 1, 1, 1, 0, 0, 0, -1, -1, -1, -1];

export const MIN_BEHIND = 20;

export function makeShoe({ decks, penetration, rng, tags = HI_LO }) {
  const size = decks * 52;
  const cards = new Uint8Array(size);
  for (let i = 0; i < size; i++) cards[i] = (i % 13) + 1;
  // The cut card never leaves fewer than MIN_BEHIND cards, so a round cannot run the shoe dry and
  // reshuffle cards that are still on the table. Only one- and two-deck shoes are affected.
  const cut = Math.min(size * penetration, size - MIN_BEHIND);
  const shoe = { cards, size, pos: 0, rc: 0, penetration: cut / size, tags, emergencies: 0 };

  shoe.shuffle = () => {
    for (let i = size - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      const t = cards[i]; cards[i] = cards[j]; cards[j] = t;
    }
    shoe.pos = 0;
    shoe.rc = 0;
  };
  shoe.draw = () => {
    if (shoe.pos >= size) { shoe.emergencies++; shoe.shuffle(); } // last resort; the cut card should make this unreachable
    const c = cards[shoe.pos++];
    shoe.rc += tags[c];
    return c;
  };
  // The cut card sits at `penetration` of the shoe; the round in progress is finished, then we reshuffle.
  shoe.needsShuffle = () => shoe.pos >= cut;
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
