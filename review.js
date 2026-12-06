// Game review: how well each split was played, like an accuracy score in chess.
// Plain Flops only (not Jokers Wild or Fog of War). Pure functions, no DOM.
//
// How a deal is judged, using only what the player could see (their 10 cards and the 5 boards):
// 1. Imagine many possible opponents: random 10-card hands from the cards you can't see, each split sensibly.
// 2. For each of your 45 possible pairs on each board, the chance it beats those opponents there.
// 3. A split's value = expected boards won + the scoop bonus times the chance of winning all 5.
// 4. Try all 113,400 splits. The gap between yours and the best is what you gave away.
import { RANKS, SUITS, dealCards, bestOmaha, cmp, SCOOP_BONUS, scoreDeal } from './cards.js?v=46';

export const reviewable = g => !!g && (!g.variant || g.variant === 'classic');
/** Who can see accuracy and Game review while it's being tested. Set REVIEW_FOR_EVERYONE to true to turn it on for all players. */
export const REVIEW_FOR_EVERYONE = false;
export const REVIEW_USERS = ['jack'];
/** Testers who get the best split placed for them at the start of each deal (not locked in). */
export const AUTOSPLIT_USERS = ['jack'];

/** Same seed, same answer: both phones (and every re-open) agree on the numbers. */
function rng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h ^ 0x9e3779b9, b = h ^ 0x243f6a88, c = h ^ 0xb7e15162, d = h;
  return () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); d = (d + 1) | 0;
    t = (t + d) | 0; c = (c + t) | 0; return (t >>> 0) / 4294967296;
  };
}
const strength = v => v[0] * 15 + v[1] + (v[2] || 0) / 15;
const SAMPLES = 200;

/** The 45 ways to pick 2 of 10 cards, as [i, j]. */
const PAIRS = []; for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) PAIRS.push([i, j]);
const PIX = {}; PAIRS.forEach(([i, j], n) => (PIX[i * 10 + j] = n));

/** Win chance (0..1, ties count half) of each of the 45 pairs on each board.
    Opponents: SAMPLES random 10-card hands from the unseen cards, each split greedily (strongest pair and board first). */
function pairTable(hand, boards, key) {
  const seen = new Set([...hand, ...boards.flat()]);
  const U = []; for (const r of RANKS) for (const s of SUITS) if (!seen.has(r + s)) U.push(r + s);
  const n = U.length;
  // Every pair the opponent could hold, on every board, worked out once.
  const oV = [], oS = new Float64Array(n * n * 5);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let b = 0; b < 5; b++) {
    const v = bestOmaha([U[i], U[j]], boards[b]); oV[(i * n + j) * 5 + b] = v; oS[(i * n + j) * 5 + b] = strength(v);
  }
  const rnd = rng(key), idx = Array.from({ length: n }, (_, i) => i), opp = [];
  const opts = new Array(225);
  for (let t = 0; t < SAMPLES; t++) {
    for (let i = 0; i < 10; i++) { const j = i + Math.floor(rnd() * (n - i)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const h = idx.slice(0, 10).sort((a, b) => a - b);
    let m = 0;
    for (let p = 0; p < 45; p++) { const a = h[PAIRS[p][0]], c = h[PAIRS[p][1]]; for (let b = 0; b < 5; b++) opts[m++] = { a, c, b, k: (a * n + c) * 5 + b }; }
    opts.sort((x, y) => oS[y.k] - oS[x.k]);
    const used = new Set(), out = new Array(5); let filled = 0;
    for (const o of opts) {
      if (out[o.b] || used.has(o.a) || used.has(o.c)) continue;
      out[o.b] = oV[o.k]; used.add(o.a); used.add(o.c);
      if (++filled === 5) break;
    }
    opp.push(out);
  }
  const T = new Float64Array(45 * 5);
  for (let p = 0; p < 45; p++) for (let b = 0; b < 5; b++) {
    const v = bestOmaha([hand[PAIRS[p][0]], hand[PAIRS[p][1]]], boards[b]);
    let w = 0; for (let t = 0; t < SAMPLES; t++) { const c = cmp(v, opp[t][b]); w += c > 0 ? 1 : c === 0 ? 0.5 : 0; }
    T[p * 5 + b] = w / SAMPLES;
  }
  return T;
}
const value = wps => { let s = 0, all = 1; for (const w of wps) { s += w; all *= w; } return s + SCOOP_BONUS * all; };

/** Accuracy for a deal from the points given away. 0 lost = 100%. */
export const dealAccuracy = loss => 100 * Math.exp(-0.9 * loss);
/** Labels, from the points given away. */
export const LABELS = ['Best', 'Excellent', 'Good', 'Inaccuracy', 'Mistake', 'Blunder'];
export const labelOf = loss => loss < 0.02 ? 'Best' : loss < 0.1 ? 'Excellent' : loss < 0.25 ? 'Good' : loss < 0.5 ? 'Inaccuracy' : loss < 1 ? 'Mistake' : 'Blunder';
/** Game accuracy: the average over its deals. */
export const gameAccuracy = deals => (deals.length ? deals.reduce((a, d) => a + d.acc, 0) / deals.length : null);

/**
 * Judge one player's split for deal k. Returns null if they didn't play it.
 * { k, seat, mine, best, mineWp, bestWp, ev, bestEv, loss, acc, label, rank, total, top: [{ ev, pairs }] }
 */
export function reviewDeal(g, k, seat) {
  const P = g.picks && g.picks['d' + k], picks = P && P[seat];
  if (!picks || picks.length !== 10) return null;
  const d = dealCards(g.seed, k), hand = d[seat], boards = d.boards;
  const T = pairTable(hand, boards, `${g.seed}:${k}:${seat}:review`);
  const pix = (a, b) => { let i = hand.indexOf(a), j = hand.indexOf(b); if (i > j) [i, j] = [j, i]; return PIX[i * 10 + j]; };
  const myP = [0, 1, 2, 3, 4].map(b => pix(picks[b * 2], picks[b * 2 + 1]));
  if (myP.some(p => p === undefined)) return null;
  const mineWp = myP.map((p, b) => T[p * 5 + b]), ev = value(mineWp);

  // Try every split: best, how many beat yours, and the strongest few.
  let rank = 1, total = 0; const top = []; // [{ ev, ps }] kept sorted, best first
  const used = new Array(10).fill(false), ps = [0, 0, 0, 0, 0], wps = [0, 0, 0, 0, 0];
  (function rec(b) {
    if (b === 5) {
      const e = value(wps); total++;
      if (e > ev + 1e-9) rank++;
      if (top.length < 40 || e > top[top.length - 1].ev) {
        top.push({ ev: e, ps: ps.slice() }); top.sort((x, y) => y.ev - x.ev); if (top.length > 40) top.pop();
      }
      return;
    }
    for (let i = 0; i < 10; i++) if (!used[i]) {
      used[i] = true;
      for (let j = i + 1; j < 10; j++) if (!used[j]) {
        used[j] = true; const p = PIX[i * 10 + j]; ps[b] = p; wps[b] = T[p * 5 + b];
        rec(b + 1); used[j] = false;
      }
      used[i] = false;
    }
  })(0);
  return finish();

  function finish() {
    const pairsOf = list => list.map(p => [hand[PAIRS[p][0]], hand[PAIRS[p][1]]]);
    const best = top[0], bestWp = best.ps.map((p, b) => T[p * 5 + b]);
    const loss = Math.max(0, best.ev - ev);
    const distinct = []; for (const t of top) { if (!distinct.length || distinct[distinct.length - 1].ev - t.ev > 0.01) distinct.push(t); if (distinct.length === 3) break; }
    return {
      k, seat, mine: pairsOf(myP), best: pairsOf(best.ps), mineWp, bestWp, ev, bestEv: best.ev, loss,
      acc: dealAccuracy(loss), label: labelOf(loss), rank: loss < 1e-9 ? 1 : rank, total,
      top: distinct.map(t => ({ ev: t.ev, pairs: pairsOf(t.ps) })),
    };
  }
}

/** The deal's real result, and what the best split would have scored against the opponent's actual cards. */
export function whatIf(g, k, seat, best) {
  const real = scoreDeal(g, k);
  const g2 = { ...g, picks: { ...g.picks, ['d' + k]: { ...g.picks['d' + k], [seat]: best.flat() } } };
  return { real, alt: scoreDeal(g2, k) };
}

/** The 100% accuracy split for deal k, as the 10 cards in board order ([b1a, b1b, b2a, ...]).
    Same numbers as Game review, so it always grades as Best there. Needs no picks. */
export function bestSplit(g, k, seat) {
  const d = dealCards(g.seed, k), hand = d[seat], boards = d.boards;
  const T = pairTable(hand, boards, `${g.seed}:${k}:${seat}:review`);
  let bestEv = -1, best = null;
  const used = new Array(10).fill(false), ps = [0, 0, 0, 0, 0], wps = [0, 0, 0, 0, 0];
  (function rec(b) {
    if (b === 5) { const e = value(wps); if (e > bestEv + 1e-12) { bestEv = e; best = ps.slice(); } return; }
    for (let i = 0; i < 10; i++) if (!used[i]) {
      used[i] = true;
      for (let j = i + 1; j < 10; j++) if (!used[j]) {
        used[j] = true; const p = PIX[i * 10 + j]; ps[b] = p; wps[b] = T[p * 5 + b];
        rec(b + 1); used[j] = false;
      }
      used[i] = false;
    }
  })(0);
  return best.flatMap(p => [hand[PAIRS[p][0]], hand[PAIRS[p][1]]]);
}
