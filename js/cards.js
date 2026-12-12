// SVG playing cards and chips. Suit shapes live in a <symbol> sprite inside index.html.
export const SUITS = ['spade', 'heart', 'diamond', 'club'];
const RED = new Set(['heart', 'diamond']);
const LABEL = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
export const rankLabel = (r) => LABEL[r] || String(r);

// pip positions on a 100x140 card, rows 28..112
const L = 30, C = 50, R = 70;
const PIPS = {
  1: [[C, 70]],
  2: [[C, 28], [C, 112]],
  3: [[C, 28], [C, 70], [C, 112]],
  4: [[L, 28], [R, 28], [L, 112], [R, 112]],
  5: [[L, 28], [R, 28], [C, 70], [L, 112], [R, 112]],
  6: [[L, 28], [R, 28], [L, 70], [R, 70], [L, 112], [R, 112]],
  7: [[L, 28], [R, 28], [C, 49], [L, 70], [R, 70], [L, 112], [R, 112]],
  8: [[L, 28], [R, 28], [C, 49], [L, 70], [R, 70], [C, 91], [L, 112], [R, 112]],
  9: [[L, 28], [R, 28], [L, 56], [R, 56], [C, 70], [L, 84], [R, 84], [L, 112], [R, 112]],
  10: [[L, 28], [R, 28], [C, 42], [L, 56], [R, 56], [L, 84], [R, 84], [C, 98], [L, 112], [R, 112]],
};

const pip = (x, y, suit, size) => {
  const flip = y > 70 ? ` transform="rotate(180 ${x} ${y})"` : '';
  return `<use href="#s-${suit}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}"${flip}/>`;
};

export function cardSVG(rank, suit, { back = false, cls = '', delay = 0 } = {}) {
  if (back) {
    return `<svg class="card back ${cls}" style="--d:${delay}" viewBox="0 0 100 140" role="img" aria-label="face-down card"><rect x="1.5" y="1.5" width="97" height="137" rx="8" fill="#f4eedb" stroke="#1b1b1b" stroke-opacity=".35"/><rect x="7" y="7" width="86" height="126" rx="5" fill="url(#backpat)" stroke="#6e1a1a" stroke-width="1.5"/><rect x="14" y="14" width="72" height="112" rx="3" fill="none" stroke="#f4eedb" stroke-opacity=".6" stroke-width="1"/></svg>`;
  }
  const color = RED.has(suit) ? '#b3201f' : '#15191b';
  const label = rankLabel(rank);
  let body = '';
  if (rank <= 10) {
    const size = rank === 1 ? 44 : 20;
    body = PIPS[rank].map(([x, y]) => pip(x, y, suit, size)).join('');
  } else {
    body = `<rect x="22" y="22" width="56" height="96" rx="3" fill="none" stroke="${color}" stroke-width="1.2"/>
      <rect x="26" y="26" width="48" height="88" rx="2" fill="${color}" fill-opacity=".07"/>
      <text x="50" y="84" text-anchor="middle" font-family="Bodoni Moda, serif" font-weight="700" font-size="48" fill="${color}">${label}</text>
      ${pip(34, 38, suit, 13)}${pip(66, 102, suit, 13)}`;
  }
  const idx = `<text x="12" y="22" text-anchor="middle" font-family="Bodoni Moda, serif" font-weight="700" font-size="${label.length > 1 ? 15 : 18}" fill="${color}">${label}</text>
    <use href="#s-${suit}" x="6" y="26" width="12" height="12"/>`;
  const idx2 = `<g transform="rotate(180 50 70)">${idx}</g>`;
  return `<svg class="card ${cls}" viewBox="0 0 100 140" role="img" aria-label="${label} of ${suit}s" style="color:${color};--d:${delay}"><rect x="1.5" y="1.5" width="97" height="137" rx="8" fill="#f8f3e3" stroke="#1b1b1b" stroke-opacity=".4"/>${idx}${idx2}<g fill="${color}">${body}</g></svg>`;
}

export const CHIPS = [
  { v: 1, fill: '#e9e4d2', edge: '#7d7863', text: '#1d2a22' },
  { v: 5, fill: '#a82a25', edge: '#f1ead6', text: '#f6efdc' },
  { v: 25, fill: '#1f6b3f', edge: '#f1ead6', text: '#f6efdc' },
  { v: 100, fill: '#15191b', edge: '#c8a24a', text: '#e8c66a' },
];

export function chipSVG(v, { cls = '' } = {}) {
  const c = CHIPS.find((x) => x.v === v) || CHIPS[0];
  let dashes = '';
  for (let i = 0; i < 8; i++) dashes += `<rect x="-3.2" y="-30" width="6.4" height="9" rx="1" fill="${c.edge}" transform="rotate(${i * 45})"/>`;
  return `<svg class="chip ${cls}" viewBox="-32 -32 64 64" role="img" aria-label="${v} chip"><circle r="30" fill="${c.fill}" stroke="#000" stroke-opacity=".35"/>${dashes}<circle r="19" fill="none" stroke="${c.edge}" stroke-width="1.2" stroke-dasharray="2 2.4"/><text y="5" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-weight="500" font-size="${v >= 100 ? 13 : 16}" fill="${c.text}">${v}</text></svg>`;
}

// A stack of chips worth `amount`, largest denominations first.
export function chipStack(amount) {
  const out = [];
  let left = amount;
  for (const c of [...CHIPS].reverse()) {
    while (left >= c.v && out.length < 14) { out.push(c.v); left -= c.v; }
  }
  return out.map((v, i) => `<span class="stack-chip" style="--i:${i}">${chipSVG(v)}</span>`).join('');
}
