// Rank badges, earned by winning matches against real players.
// Every finished online match counts, back to when the account was made (practice games against the bot never leave the phone).
import { matchTotals } from './cards.js?v=59';

export const RANKS = [
  { id: 'bronze1', name: 'Bronze 1', need: 5 },
  { id: 'bronze2', name: 'Bronze 2', need: 15 },
  { id: 'bronze3', name: 'Bronze 3', need: 25 },
  { id: 'silver1', name: 'Silver 1', need: 50 },
  { id: 'silver2', name: 'Silver 2', need: 75 },
  { id: 'silver3', name: 'Silver 3', need: 100 },
  { id: 'gold1', name: 'Gold 1', need: 150 },
  { id: 'gold2', name: 'Gold 2', need: 200 },
  { id: 'gold3', name: 'Gold 3', need: 250 },
  { id: 'diamond', name: 'Diamond', need: 500 },
];
/** Colour of the progress ring for each tier. */
export const RING = { bronze: '#e8a872', silver: '#e4eaf0', gold: '#f7cd4e', diamond: '#8fe3ff' };
export const tierOf = ix => (ix < 0 ? 'bronze' : RANKS[ix].id.replace(/\d$/, ''));

/** Index into RANKS of the highest rank reached with this many wins, or -1 before the first. */
export function rankIndex(wins) {
  let ix = -1;
  RANKS.forEach((r, i) => { if ((wins || 0) >= r.need) ix = i; });
  return ix;
}
/** How far through to the next rank: { from, to, pct } (to is null at Diamond). */
export function rankProgress(wins) {
  const ix = rankIndex(wins), from = ix < 0 ? 0 : RANKS[ix].need, next = RANKS[ix + 1];
  if (!next) return { ix, from, to: null, pct: 1 };
  return { ix, from, to: next.need, pct: Math.max(0, Math.min(1, ((wins || 0) - from) / (next.need - from))) };
}

/** A finished match between two real players. */
export const countable = g => !!(g && !g.local && g.p1 && g.p2 && g.p1 !== g.p2 && !['invited', 'declined', 'cancelled', 'waiting'].includes(g.status));
/** Result of each finished match for this player: id → 'w' | 'd' | 'l'. */
export function resultsOf(games, me) {
  const out = {};
  for (const g of games) {
    if (!countable(g) || (g.p1 !== me && g.p2 !== me)) continue;
    const T = matchTotals(g);
    if (!T.done) continue;
    const seat = g.p1 === me ? 'p1' : 'p2';
    out[g.id] = T.winner === seat ? 'w' : T.winner === 'draw' ? 'd' : 'l';
  }
  return out;
}
