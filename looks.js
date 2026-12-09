// Customise: table backgrounds, card backs, and the achievements that unlock them.
// Achievements only count matches against real players, and only matches started after the
// player's counters were created (ach.since), so everyone starts from zero.
import { matchTotals } from './cards.js?v=55';

/** Table backgrounds. Ocean is the app's own look. base: a plain colour the list rows and panels are shaded from. */
export const BGS = {
  ocean: { name: 'Ocean', bg: '#0a86b4', bar: '#0b2a3d', slot: '#0c9c9e', edge: '#3fd99a', go: '#33c46b' },
  felt: { base: '#146c3e', name: 'Casino Felt', bg: 'radial-gradient(120% 80% at 50% 40%, #1f8a52 0%, #146c3e 60%, #0e5530 100%)', bar: '#0f2418', slot: 'rgba(0,0,0,.18)', edge: '#f2c230', go: '#e0a91b' },
  midnight: { base: '#1d2330', name: 'Midnight', bg: 'linear-gradient(180deg, #1a1f2b 0%, #121620 100%)', bar: '#07090d', slot: 'rgba(255,255,255,.07)', edge: '#7c8cff', go: '#5b6cff' },
  royal: { base: '#4c2a85', name: 'Royal Purple', bg: 'radial-gradient(120% 80% at 50% 30%, #6a3fb0 0%, #4c2a85 60%, #3a1f68 100%)', bar: '#1f1038', slot: 'rgba(0,0,0,.2)', edge: '#e7b6ff', go: '#c026d3' },
  sunset: { base: '#d9456a', name: 'Sunset', bg: 'linear-gradient(180deg, #f97316 0%, #e8456b 55%, #b0287a 100%)', bar: '#3b0d2c', slot: 'rgba(0,0,0,.16)', edge: '#ffe08a', go: '#3b0d2c' },
  wine: { base: '#7a1b2a', name: 'Burgundy', bg: 'radial-gradient(120% 80% at 50% 40%, #9b2335 0%, #7a1b2a 60%, #5e1420 100%)', bar: '#2a0910', slot: 'rgba(0,0,0,.2)', edge: '#f2c230', go: '#d4a017' },
  wood: { base: '#7a4e2d', name: 'Wood Table', bg: 'repeating-linear-gradient(92deg, rgba(0,0,0,.06) 0 3px, transparent 3px 11px, rgba(255,255,255,.035) 11px 13px, transparent 13px 22px), linear-gradient(180deg, #8a5a34 0%, #6e4426 100%)', bar: '#2b1a0e', slot: 'rgba(0,0,0,.2)', edge: '#f5d08a', go: '#2f9e57' },
  arctic: { base: '#4aa3d3', name: 'Arctic', bg: 'linear-gradient(180deg, #7cc8ec 0%, #4fa9d8 100%)', bar: '#123a5a', slot: 'rgba(255,255,255,.22)', edge: '#ffffff', go: '#1d8fd1' },
};

/** The diamond-lattice back in any colour: panel, lattice lines, inner edge. */
function lattice(panel, line, edge) {
  let d = '';
  for (let x = -80; x <= 74; x += 7) d += `M${x} 0L${x + 70} 70M${x + 70} 0L${x} 70`;
  const s = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 50 70' preserveAspectRatio='none'><clipPath id='c'><rect x='3.5' y='3.5' width='43' height='63' rx='3.5'/></clipPath><rect width='50' height='70' rx='6' fill='#fff'/><rect x='3.5' y='3.5' width='43' height='63' rx='3.5' fill='${panel}'/><path clip-path='url(#c)' stroke='${line}' stroke-width='1.6' d='${d}'/><rect x='3.5' y='3.5' width='43' height='63' rx='3.5' fill='none' stroke='${edge}' stroke-width='.8'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(s).replace(/'/g, '%27')}")`;
}
const file = f => `url("${new URL(f, location.href).href}")`;
/** Card backs. Blue lattice is the default. */
export const BACKS = {
  red: { name: 'Lattice Red', img: lattice('#3d0b14', '#a62e44', '#ffb0bd') },
  green: { name: 'Lattice Green', img: lattice('#0b3d1e', '#2ea65a', '#a8ffc4') },
  blue: { name: 'Lattice Blue', img: lattice('#0b2a3d', '#2e7fa6', '#9be3ff') },
  irish: { name: 'Irish Open', img: file('backs/irish-open.webp') },
  wsop: { name: 'WSOP', img: file('backs/wsop.webp') },
  paradise: { name: 'WSOP Paradise', img: file('backs/wsop-paradise.webp') },
};
export const DEFAULT_LOOK = { bg: 'ocean', back: 'blue' };
/** @usernames that get every background and card back unlocked, for testing. */
export const TESTERS = ['jack'];
/** @usernames that can see the private Challenge screen. */
export const ADMINS = ['jack'];

/* ---------------- achievements ---------------- */
const MODES = ['classic', 'jokers', 'fog', 'royal'];
const maxLoss = a => Math.max(0, ...Object.values(a.losses || {}));
/** What unlocks each item. Items not listed are free. have(a) reads the player's counters. */
export const GOALS = {
  royal: { text: 'Win 2 games in a row', need: 2, have: a => a.best || 0, unit: 'in a row' },
  sunset: { text: 'Play 500 hands', need: 500, have: a => a.hands || 0, unit: 'hands' },
  wine: { text: 'Win 5 games', need: 5, have: a => a.wins || 0, unit: 'wins' },
  wood: { text: 'Lose to the same player 3 times', need: 3, have: maxLoss, unit: '' }, // never name the player
  arctic: { text: 'Play 3 different game modes', need: 3, have: a => MODES.filter(m => (a.modes || {})[m]).length, unit: 'modes' },
  irish: { text: 'Win 10 games', need: 10, have: a => a.wins || 0, unit: 'wins' },
  wsop: { text: 'Scoop 1 deal', need: 1, have: a => a.scoops || 0, unit: 'scoops' },
};
export const isUnlocked = (id, ach) => !GOALS[id] || (!!ach && GOALS[id].have(ach) >= GOALS[id].need);
export function progress(id, ach) {
  const g = GOALS[id], have = Math.min(g.need, ach ? g.have(ach) : 0);
  return { have, need: g.need, text: g.text, label: `${have} / ${g.need}${g.unit ? ' ' + g.unit : ''}` };
}

/** How many of the 7 achievements these counters cover. */
export const doneCount = a => Object.keys(GOALS).filter(id => isUnlocked(id, a)).length;
export const allDone = a => doneCount(a) === Object.keys(GOALS).length;

/** Fresh counters. */
export const newAch = now => ({ since: now, wins: 0, streak: 0, best: 0, hands: 0, scoops: 0, losses: {}, modes: {}, d: {}, done: {} });

/**
 * Count any new deals and finished matches into the counters.
 * Returns the updated counters, or null when nothing changed.
 * - Hands and scoops count per deal as each one is scored (deals played before a resign still count).
 * - A match that ends by resigning counts no win, loss or mode. Resigning yourself does reset your win streak.
 * - allAt: when the player first had all 7 (the time of the match that completed them). Set once, never moved.
 */
export function countAch(ach, games, me) {
  const A = JSON.parse(JSON.stringify(ach));
  A.losses = A.losses || {}; A.modes = A.modes || {}; A.d = A.d || {}; A.done = A.done || {};
  let changed = false;
  const list = games
    .filter(g => g && g.id && !g.local && g.p1 && g.p2 && (g.p1 === me || g.p2 === me) && (g.createdAt || 0) >= A.since && !A.done[g.id]
      && !['invited', 'declined', 'cancelled', 'waiting'].includes(g.status))
    .sort((x, y) => (x.updatedAt || 0) - (y.updatedAt || 0));
  for (const g of list) {
    countGame(g);
    if (!A.allAt && allDone(A)) { A.allAt = g.updatedAt || g.createdAt || Date.now(); changed = true; }
  }
  if (!A.allAt && allDone(A)) { A.allAt = Date.now(); changed = true; } // finished before finish times were kept
  return changed ? A : null;

  function countGame(g) {
    const seat = g.p1 === me ? 'p1' : 'p2', opp = seat === 'p1' ? g.p2 : g.p1;
    const T = matchTotals(g), n = T.hist.length, prev = A.d[g.id] || 0;
    for (let k = prev; k < n; k++) { A.hands++; if (T.hist[k].scoop === seat) A.scoops++; changed = true; }
    if (n > prev) A.d[g.id] = n;
    if (!T.done) return;
    A.done[g.id] = 1; delete A.d[g.id]; changed = true;
    if (T.resigned) { if (T.resigned === seat) A.streak = 0; return; }
    if (T.winner === seat) { A.wins++; A.streak++; A.best = Math.max(A.best, A.streak); }
    else { A.streak = 0; if (T.winner !== 'draw') A.losses[opp] = (A.losses[opp] || 0) + 1; }
    A.modes[g.variant && MODES.includes(g.variant) ? g.variant : 'classic'] = 1;
  }
}
