// Chart drawing only. Numbers come in already computed.
import { summarizeCell } from '../src/strategy.js';

const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];
const upLabel = (u) => (u === 1 ? 'A' : String(u));
const fmt = (x, d = 3) => (x >= 0 ? '+' : '-') + Math.abs(x).toFixed(d);
export const pct = (x, d = 2) => (x * 100).toFixed(d) + '%';

// ---------- strategy heatmap ----------
function rowsFor(kind) {
  if (kind === 'hard') return Array.from({ length: 16 }, (_, i) => ({ key: 20 - i, label: String(20 - i) }));
  if (kind === 'soft') return Array.from({ length: 8 }, (_, i) => ({ key: 20 - i, label: 'A,' + (9 - i) }));
  return [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((p) => ({ key: p, label: p === 1 ? 'A,A' : p === 10 ? '10,10' : `${p},${p}` }));
}
const NAMES = { S: 'Stand', H: 'Hit', D: 'Double', P: 'Split', R: 'Surrender' };

export function renderHeatmap(el, detailEl, strategy, kind) {
  const rules = strategy.rules;
  const rows = rowsFor(kind);
  el.style.gridTemplateColumns = `3.2rem repeat(${UPS.length}, minmax(0, 1fr))`;
  let html = '<div></div>' + UPS.map((u) => `<div class="hd">${upLabel(u)}</div>`).join('');
  for (const row of rows) {
    html += `<div class="rh">${row.label}</div>`;
    for (const up of UPS) {
      const cell = strategy.byUp[up][kind][row.key];
      const s = summarizeCell(cell, rules);
      let text = s.best === 'D' ? 'D' + s.fallback.toLowerCase() : s.best;
      const near = s.gap < 0.02;
      html += `<button type="button" class="cell a-${s.best}" style="opacity:${near ? 0.62 : 1}" data-kind="${kind}" data-key="${row.key}" data-up="${up}" aria-pressed="false" aria-label="${kind} ${row.label} against ${upLabel(up)}: ${NAMES[s.best]}">${text}${near ? '<span class="dot">~</span>' : ''}</button>`;
    }
  }
  el.innerHTML = html;
  const show = (btn) => {
    el.querySelectorAll('.cell[aria-pressed=true]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    btn.setAttribute('aria-pressed', 'true');
    const up = +btn.dataset.up, key = +btn.dataset.key;
    const cell = strategy.byUp[up][kind][key];
    const s = summarizeCell(cell, rules);
    const rowLabel = rows.find((r) => r.key === key).label;
    const lines = Object.keys(NAMES).filter((a) => cell[a] !== undefined && (a !== 'R' || rules.surrender)).sort((a, b) => cell[b] - cell[a]);
    detailEl.innerHTML = `<div>${kind === 'pair' ? 'Pair' : kind === 'soft' ? 'Soft' : 'Hard'} ${rowLabel} vs dealer ${upLabel(up)}. Best play: <b>${NAMES[s.best]}</b>${s.best === 'D' ? ` (${NAMES[s.fallback].toLowerCase()} if you can't double)` : ''}. The runner-up costs ${(s.gap * 100).toFixed(1)} cents per dollar.</div>` +
      `<table>${lines.map((a, i) => `<tr class="${i === 0 ? 'best' : ''}"><td>${NAMES[a]}</td><td>${fmt(cell[a])}</td></tr>`).join('')}</table><div>Expected result per dollar of original bet, given the dealer has no blackjack.</div>`;
  };
  el.querySelectorAll('.cell').forEach((b) => b.addEventListener('click', () => show(b)));
  const first = el.querySelector(kind === 'hard' ? '.cell[data-key="16"][data-up="10"]' : kind === 'soft' ? '.cell[data-key="18"][data-up="9"]' : '.cell[data-key="8"][data-up="10"]');
  if (first) show(first);
}

export function renderLegend(el, rules) {
  const items = [['S', 'Stand', '#f2d977'], ['H', 'Hit', '#f0b19f'], ['D', 'Double (Dh: hit if not allowed, Ds: stand)', '#8ec2d6'], ['P', 'Split', '#9bcf8f']];
  if (rules.surrender) items.push(['R', 'Surrender', '#cfcfcf']);
  el.innerHTML = items.map(([, name, c]) => `<span><i style="background:${c}"></i>${name}</span>`).join('');
}

// Draw at the size actually on screen, so text stays readable on a phone and the chart fits a sideways one.
function frameSize(svg, idealW, idealH) {
  const box = svg.parentElement.clientWidth || idealW;
  const W = Math.round(Math.max(300, Math.min(idealW, box)));
  const wanted = W < idealW ? Math.max(300, W * 0.85) : idealH;
  const H = Math.round(Math.min(wanted, Math.max(220, (innerHeight * 0.85 * W) / box)));
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  return [W, H];
}

// ---------- EV by true count ----------
export function renderEV(svg, data) {
  const [W, H] = frameSize(svg, 720, 340), m = { l: 58, r: 16, t: 14, b: 44 };
  const bars = data.buckets.filter((b) => b.n >= 2000 && b.tc >= -6 && b.tc <= 8);
  if (!bars.length) { svg.innerHTML = ''; return; }
  const lo = Math.min(0, ...bars.map((b) => b.ev - 2 * b.se)), hi = Math.max(0, ...bars.map((b) => b.ev + 2 * b.se));
  const pad = (hi - lo) * 0.06;
  const y0 = lo - pad, y1 = hi + pad;
  const xs = (i) => m.l + ((i + 0.5) / bars.length) * (W - m.l - m.r);
  const bw = ((W - m.l - m.r) / bars.length) * 0.62;
  const ys = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * (H - m.t - m.b);
  let out = '<g class="ax">';
  const step = niceStep((y1 - y0) / 5);
  for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) out += `<line x1="${m.l}" x2="${W - m.r}" y1="${ys(v)}" y2="${ys(v)}" ${Math.abs(v) < 1e-12 ? 'stroke-opacity="1" stroke-width="1.5"' : ''}/><text x="${m.l - 6}" y="${ys(v) + 4}" text-anchor="end">${(v * 100).toFixed(1)}%</text>`;
  out += '</g>';
  bars.forEach((b, i) => {
    const x = xs(i), pos = b.ev >= 0;
    out += `<rect x="${x - bw / 2}" y="${pos ? ys(b.ev) : ys(0)}" width="${bw}" height="${Math.abs(ys(b.ev) - ys(0))}" fill="${pos ? '#6fbf73' : '#d9665a'}"><title>True count ${b.tc}: ${(b.ev * 100).toFixed(2)}% per hand, ${b.n.toLocaleString()} hands</title></rect>`;
    out += `<line x1="${x}" x2="${x}" y1="${ys(b.ev + 2 * b.se)}" y2="${ys(b.ev - 2 * b.se)}" stroke="#f3ecd6" stroke-width="1.3"/>`;
    out += `<text x="${x}" y="${H - m.b + 16}" text-anchor="middle">${b.tc > 0 ? '+' : ''}${b.tc}</text>`;
  });
  const first = bars[0].tc, last = bars[bars.length - 1].tc;
  const xAt = (tc) => xs(0) + ((tc - first) / (last - first || 1)) * (xs(bars.length - 1) - xs(0));
  const { slope, intercept } = data.slope;
  out += `<line x1="${xAt(first)}" y1="${ys(intercept + slope * first)}" x2="${xAt(last)}" y2="${ys(intercept + slope * last)}" stroke="#cfa94a" stroke-width="2"/>`;
  out += `<line x1="${xAt(first)}" y1="${ys(intercept + 0.005 * first)}" x2="${xAt(last)}" y2="${ys(intercept + 0.005 * last)}" stroke="#f3ecd6" stroke-width="1.3" stroke-dasharray="5 4"/>`;
  out += `<text x="${(W + m.l) / 2}" y="${H - 6}" text-anchor="middle">true count before the deal</text>`;
  out += `<text transform="translate(14 ${(H - m.b) / 2}) rotate(-90)" text-anchor="middle">average result per dollar bet</text>`;
  svg.innerHTML = out;
}
function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
}

// ---------- bankroll fan ----------
export function renderFan(svg, d, bankroll, hands) {
  const [W, H] = frameSize(svg, 720, 360), m = { l: 58, r: 16, t: 14, b: 44 };
  const [p5, p25, p50, p75, p95] = d.bands;
  const maxV = Math.max(bankroll * 1.3, ...p95);
  const xs = (i) => m.l + (i / (d.points - 1)) * (W - m.l - m.r);
  const ys = (v) => m.t + (1 - v / maxV) * (H - m.t - m.b);
  const poly = (hi, lo) => hi.map((v, i) => `${xs(i)},${ys(v)}`).join(' ') + ' ' + lo.map((v, i) => [xs(i), ys(v)]).reverse().map((p) => p.join(',')).join(' ');
  const line = (a) => a.map((v, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)} ${ys(v).toFixed(1)}`).join('');
  let out = '<g class="ax">';
  const step = niceStep(maxV / 5);
  for (let v = 0; v <= maxV; v += step) out += `<line x1="${m.l}" x2="${W - m.r}" y1="${ys(v)}" y2="${ys(v)}"/><text x="${m.l - 6}" y="${ys(v) + 4}" text-anchor="end">${Math.round(v)}</text>`;
  const xstep = niceStep(hands / 5);
  for (let h = 0; h <= hands; h += xstep) out += `<text x="${m.l + (h / hands) * (W - m.l - m.r)}" y="${H - m.b + 16}" text-anchor="middle">${h}</text>`;
  out += '</g>';
  out += `<clipPath id="fanclip"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath><g clip-path="url(#fanclip)">`;
  for (const s of d.samples) out += `<path d="${line(s)}" fill="none" stroke="#f3ecd6" stroke-opacity=".16" stroke-width="1"/>`;
  out += `<polygon points="${poly(p95, p5)}" fill="#cfa94a" fill-opacity=".16"/><polygon points="${poly(p75, p25)}" fill="#cfa94a" fill-opacity=".32"/>`;
  out += '</g>';
  out += `<line x1="${m.l}" x2="${W - m.r}" y1="${ys(bankroll)}" y2="${ys(bankroll)}" stroke="#f3ecd6" stroke-dasharray="5 4" stroke-opacity=".7"/>`;
  out += `<path d="${line(p50)}" fill="none" stroke="#f6e3a1" stroke-width="2.4"/>`;
  out += `<text x="${(W + m.l) / 2}" y="${H - 6}" text-anchor="middle">hands played</text><text transform="translate(14 ${(H - m.b) / 2}) rotate(-90)" text-anchor="middle">bankroll, in units</text>`;
  svg.innerHTML = out;
}

// ---------- RL diff grid ----------
export function renderRLGrid(el, kind, policy, strategy) {
  const rows = kind === 'hard' ? Array.from({ length: 16 }, (_, i) => 20 - i) : Array.from({ length: 9 }, (_, i) => 20 - i);
  el.style.gridTemplateColumns = `2.4rem repeat(10, minmax(0, 1fr))`;
  let html = '<div class="h"></div>' + UPS.map((u) => `<div class="h">${upLabel(u)}</div>`).join('');
  let wrong = 0, close = 0, total = 0;
  for (const key of rows) {
    html += `<div class="h">${kind === 'hard' ? key : key === 12 ? 'A,A' : 'A,' + (key - 11)}</div>`;
    for (const up of UPS) {
      const cell = strategy.byUp[up][kind][key];
      const ranked = ['S', 'H', 'D'].map((a) => [a, cell[a]]).sort((a, b) => b[1] - a[1]);
      const want = ranked[0][0];
      const got = policy[kind][key][up];
      const gap = ranked[0][1] - ranked[1][1];
      total++;
      let cls = 'ok';
      if (got !== want) { cls = gap < 0.04 ? 'near' : 'no'; if (cls === 'no') wrong++; else close++; }
      html += `<div class="${cls}" title="learned ${got}, chart ${want}, gap ${(gap * 100).toFixed(1)} cents">${got}</div>`;
    }
  }
  el.innerHTML = html;
  return { wrong, close, total };
}
