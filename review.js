// Game review: how well each split was played, like an accuracy score in chess.
// Flops and Royal Flops (not Jokers Wild or Fog of War). Pure functions, no DOM.
//
// How a deal is judged, using only what the player could see (their 10 cards and the 5 boards). No sampling, no estimates:
// 1. The opponent could hold any 10 of the 17 cards you can't see: all 19,448 of those hands are checked,
//    each split the way a sensible player would (strongest pair on its best board first).
// 2. Every one of your 113,400 splits is played against every one of those hands, scoop bonus included.
// 3. A split's value is how many points ahead of the opponent it finishes on average.
//    The gap between yours and the best is what you gave away.
// Royal Flops: your royalty on each board (full house 1, quads 2, straight flush 3, royal flush 5) counts too, win or lose,
// and the imagined opponent goes for royalties first (biggest royalty first), then splits the rest strongest first.
import { RANKS, SUITS, dealCards, bestOmaha, SCOOP_BONUS, scoreDeal, royalty } from './cards.js?v=58';

export const reviewable = g => !!g && (!g.variant || g.variant === 'classic' || g.variant === 'royal');
/** Who can see accuracy and Game review while it's being tested. Set REVIEW_FOR_EVERYONE to true to turn it on for all players. */
export const REVIEW_FOR_EVERYONE = false;
export const REVIEW_USERS = ['jack'];
/** Testers who get the best split placed for them at the start of each deal (not locked in). */
export const AUTOSPLIT_USERS = ['jack', 'lukestrong'];

/** The 45 ways to pick 2 of 10 cards, as [i, j]. */
const PAIRS = []; for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) PAIRS.push([i, j]);
const PIX = {}; PAIRS.forEach(([i, j], n) => (PIX[i * 10 + j] = n));

/** Accuracy for a deal from the points given away. 0 lost = 100%. */
export const dealAccuracy = loss => 100 * Math.exp(-0.45 * loss);
/** Labels, from the points given away. */
export const LABELS = ['Best', 'Excellent', 'Good', 'Inaccuracy', 'Mistake', 'Blunder'];
export const labelOf = loss => loss < 0.04 ? 'Best' : loss < 0.2 ? 'Excellent' : loss < 0.5 ? 'Good' : loss < 1 ? 'Inaccuracy' : loss < 2 ? 'Mistake' : 'Blunder';
/** Game accuracy: the average over its deals. */
export const gameAccuracy = deals => (deals.length ? deals.reduce((a, d) => a + d.acc, 0) / deals.length : null);

/** A hand as one number, so comparing two hands is just a > b. */
const enc = v => { let x = 0; for (let i = 0; i < 6; i++) x = x * 15 + (v[i] || 0); return x; };
const pop = x => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

/** Every possible opponent hand (any 10 of the 17 unseen cards), split the way a sensible player would.
    Returns each hand's 5 board strengths (N rows of 5) and, in Royal Flops, their average royalty points per deal. */
function opponents(hand, boards, royal) {
  const seen = new Set([...hand, ...boards.flat()]);
  const U = []; for (const r of RANKS) for (const s of SUITS) if (!seen.has(r + s)) U.push(r + s);
  const n = U.length, list = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let b = 0; b < 5; b++) {
    const v = bestOmaha([U[i], U[j]], boards[b]);
    list.push([i, j, b, enc(v), royal ? royalty(v) : 0]);
  }
  // Strongest first; in Royal Flops, the biggest royalty first.
  list.sort((x, y) => y[4] - x[4] || y[3] - x[3]);
  const L = list.length, oa = new Int32Array(L), oc = new Int32Array(L), ob = new Int32Array(L), ov = new Float64Array(L), orr = new Int8Array(L);
  list.forEach(([i, j, b, v, r], x) => { oa[x] = i; oc[x] = j; ob[x] = b; ov[x] = v; orr[x] = r; });
  const out = []; let roySum = 0;
  (function rec(start, k, mask) {
    if (k === 10) {
      let filled = 0, bm = 0, used = 0; const r = [0, 0, 0, 0, 0];
      for (let x = 0; x < L; x++) {
        const a = oa[x], c = oc[x], b = ob[x];
        if (!((mask >> a) & 1) || !((mask >> c) & 1) || ((bm >> b) & 1) || ((used >> a) & 1) || ((used >> c) & 1)) continue;
        r[b] = ov[x]; roySum += orr[x]; bm |= 1 << b; used |= (1 << a) | (1 << c);
        if (++filled === 5) break;
      }
      out.push(r[0], r[1], r[2], r[3], r[4]);
      return;
    }
    for (let i = start; i <= n - (10 - k); i++) rec(i + 1, k + 1, mask | (1 << i));
  })(0, 0, 0);
  const opps = Float64Array.from(out);
  return { opps, oppRoy: roySum / (opps.length / 5) };
}

/** Solve one player's deal exactly: every split against every opponent hand. Cached, as it takes about half a second. */
const solved = new Map();
function solve(g, k, seat) {
  const royal = g.variant === 'royal', key = `${g.seed}:${k}:${seat}:${royal ? 'royal' : 'classic'}`;
  if (solved.has(key)) return solved.get(key);
  const d = dealCards(g.seed, k), hand = d[seat], boards = d.boards;
  const { opps, oppRoy } = opponents(hand, boards, royal), N = opps.length / 5, WB = Math.ceil(N / 32);
  // For each of your pairs on each board: its win chance (a tie counts half), and which opponents it beats or loses to (one bit each).
  const T = new Float64Array(225), RY = new Float64Array(225), winB = new Uint32Array(225 * WB), loseB = new Uint32Array(225 * WB);
  PAIRS.forEach(([i, j], p) => {
    for (let b = 0; b < 5; b++) {
      const hv = bestOmaha([hand[i], hand[j]], boards[b]), m = enc(hv), at = (p * 5 + b) * WB; let w = 0, t = 0;
      RY[p * 5 + b] = royal ? royalty(hv) : 0;
      for (let o = 0; o < N; o++) {
        const x = m - opps[o * 5 + b];
        if (x > 0) { w++; winB[at + (o >> 5)] |= 1 << (o & 31); } else if (x < 0) loseB[at + (o >> 5)] |= 1 << (o & 31); else t++;
      }
      T[p * 5 + b] = (w + t / 2) / N;
    }
  });
  // Points ahead on average: boards won minus boards lost, plus the scoop bonus either way.
  // Royal Flops adds your royalties and takes off the opponent's average royalties (the same whatever you do, so it never changes which split is best).
  const evOf = (ps, cw, cl) => { let s = 0, r = 0; for (let b = 0; b < 5; b++) { s += T[ps[b] * 5 + b]; r += RY[ps[b] * 5 + b]; } return 2 * s - 5 + SCOOP_BONUS * (cw - cl) / N + r - oppRoy; };
  const ptsOf = (ps, cw) => { let s = 0; for (let b = 0; b < 5; b++) s += T[ps[b] * 5 + b] + RY[ps[b] * 5 + b]; return s + SCOOP_BONUS * cw / N; };

  // All 113,400 splits. The "won all 5" and "lost all 5" sets are narrowed board by board.
  const evs = new Float64Array(113400); let total = 0;
  const top = []; // the best 40, best first: { ev, ps }
  const used = new Array(10).fill(false), ps = [0, 0, 0, 0, 0];
  const accW = [], accL = [], live = [];
  for (let b = 0; b < 5; b++) { accW.push(new Uint32Array(WB)); accL.push(new Uint32Array(WB)); live.push([false, false]); }
  accW[0].fill(0xffffffff); accL[0].fill(0xffffffff); live[0] = [true, true];
  (function rec(b) {
    for (let i = 0; i < 10; i++) if (!used[i]) {
      used[i] = true;
      for (let j = i + 1; j < 10; j++) if (!used[j]) {
        used[j] = true; const p = PIX[i * 10 + j], at = (p * 5 + b) * WB, [lw, ll] = live[b]; ps[b] = p;
        if (b < 4) {
          const nw = accW[b + 1], nl = accL[b + 1], pw = accW[b], pl = accL[b]; let zw = 0, zl = 0;
          if (lw) for (let x = 0; x < WB; x++) zw |= (nw[x] = pw[x] & winB[at + x]);
          if (ll) for (let x = 0; x < WB; x++) zl |= (nl[x] = pl[x] & loseB[at + x]);
          live[b + 1] = [lw && zw !== 0, ll && zl !== 0];
          rec(b + 1);
        } else {
          let cw = 0, cl = 0; const pw = accW[4], pl = accL[4];
          if (lw) for (let x = 0; x < WB; x++) cw += pop(pw[x] & winB[at + x]);
          if (ll) for (let x = 0; x < WB; x++) cl += pop(pl[x] & loseB[at + x]);
          const e = evOf(ps, cw, cl); evs[total++] = e;
          if (top.length < 40 || e > top[top.length - 1].ev) {
            let x = top.length; top.push(null);
            while (x > 0 && top[x - 1].ev < e) { top[x] = top[x - 1]; x--; }
            top[x] = { ev: e, ps: ps.slice() }; if (top.length > 40) top.pop();
          }
        }
        used[j] = false;
      }
      used[i] = false;
    }
  })(0);
  // Scoop counts for any one split (used for the player's own split).
  const scoops = ps => {
    let cw = 0, cl = 0;
    for (let x = 0; x < WB; x++) {
      let a = 0xffffffff, l = 0xffffffff;
      for (let b = 0; b < 5; b++) { const at = (ps[b] * 5 + b) * WB + x; a &= winB[at]; l &= loseB[at]; }
      cw += pop(a); cl += pop(l);
    }
    return [cw, cl];
  };
  const out = { hand, T, RY, evs, total, top, evOf, ptsOf, scoops };
  solved.set(key, out); if (solved.size > 6) solved.delete(solved.keys().next().value);
  return out;
}

/**
 * Judge one player's split for deal k. Returns null if they didn't play it.
 * ev is points ahead of the opponent on average; pts is their own points on average.
 * { k, seat, mine, best, mineWp, bestWp, mineRoy, bestRoy, ev, bestEv, pts, loss, acc, label, rank, total, top: [{ ev, pairs }] }
 */
export function reviewDeal(g, k, seat) {
  const P = g.picks && g.picks['d' + k], picks = P && P[seat];
  if (!picks || picks.length !== 10) return null;
  const hand = dealCards(g.seed, k)[seat];
  const pix = (a, b) => { let i = hand.indexOf(a), j = hand.indexOf(b); if (i > j) [i, j] = [j, i]; return PIX[i * 10 + j]; };
  const myP = [0, 1, 2, 3, 4].map(b => pix(picks[b * 2], picks[b * 2 + 1]));
  if (myP.some(p => p === undefined)) return null;
  const Z = solve(g, k, seat), T = Z.T;
  const [cw, cl] = Z.scoops(myP), ev = Z.evOf(myP, cw, cl);
  let rank = 1; for (let x = 0; x < Z.total; x++) if (Z.evs[x] > ev + 1e-9) rank++;
  const best = Z.top[0], loss = Math.max(0, best.ev - ev);
  const pairsOf = list => list.map(p => [hand[PAIRS[p][0]], hand[PAIRS[p][1]]]);
  const distinct = []; for (const t of Z.top) { if (!distinct.length || distinct[distinct.length - 1].ev - t.ev > 0.01) distinct.push(t); if (distinct.length === 3) break; }
  return {
    k, seat, mine: pairsOf(myP), best: pairsOf(best.ps),
    mineWp: myP.map((p, b) => T[p * 5 + b]), bestWp: best.ps.map((p, b) => T[p * 5 + b]),
    mineRoy: myP.map((p, b) => Z.RY[p * 5 + b]), bestRoy: best.ps.map((p, b) => Z.RY[p * 5 + b]),
    ev, bestEv: best.ev, pts: Z.ptsOf(myP, cw), loss,
    acc: dealAccuracy(loss), label: labelOf(loss), rank, total: Z.total,
    top: distinct.map(t => ({ ev: t.ev, pairs: pairsOf(t.ps) })),
  };
}

/** The deal's real result, and what the best split would have scored against the opponent's actual cards. */
export function whatIf(g, k, seat, best) {
  const real = scoreDeal(g, k);
  const g2 = { ...g, picks: { ...g.picks, ['d' + k]: { ...g.picks['d' + k], [seat]: best.flat() } } };
  return { real, alt: scoreDeal(g2, k) };
}

/** The 100% accuracy split for deal k, as the 10 cards in board order ([b1a, b1b, b2a, ...]).
    The exact best, so it always grades as Best in Game review. Needs no picks. */
export function bestSplit(g, k, seat) {
  const Z = solve(g, k, seat);
  return Z.top[0].ps.flatMap(p => [Z.hand[PAIRS[p][0]], Z.hand[PAIRS[p][1]]]);
}
