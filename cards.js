// Flops game logic: cards, Omaha hand evaluation, seeded deals, scoring and the practice bot.
// Pure functions only — no DOM, no network — so this file is easy to test.

export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';
export const SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
export const SUIT_NAMES = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
export const RN = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
const plural = r => (r === 6 ? 'Sixes' : RN[r] + 's');
export const rv = c => RANKS.indexOf(c[0]) + 2;

/* ---------- Jokers Wild: two jokers ('X1', 'X2') that become the best possible card ---------- */
export const isJoker = c => !!c && c[0] === 'X';
const wildCache = new Map();
/** Best standard hand when some cards are jokers. A joker becomes any card not already in the hand,
    so the best result is still a normal poker hand (no five of a kind). */
function evalWild(cs) {
  const real = cs.filter(c => !isJoker(c)), w = cs.length - real.length;
  const key = real.slice().sort().join('') + '|' + w;
  if (wildCache.has(key)) return wildCache.get(key);
  const used = new Set(real);
  // Suits only matter for flushes: offer the flush suit (when all real cards share one) plus enough other suits per rank.
  const suits = new Set(real.map(c => c[1]));
  const fs = suits.size === 1 ? [...suits][0] : null;
  const cands = [];
  for (const r of RANKS) {
    if (fs && !used.has(r + fs)) cands.push(r + fs);
    let n = 0;
    for (const s of SUITS) if (s !== fs && !used.has(r + s) && n < w) { cands.push(r + s); n++; }
  }
  let best = null;
  const take = v => { if (!best || cmp(v, best) > 0) best = v; };
  if (w === 1) for (const a of cands) take(eval5(real.concat(a)));
  else for (let i = 0; i < cands.length; i++) for (let j = i + 1; j < cands.length; j++) take(eval5(real.concat(cands[i], cands[j])));
  wildCache.set(key, best);
  return best;
}

/** Rank a 5-card hand. Returns an array; compare two with cmp(). */
export function eval5(cs) {
  if (cs.some(isJoker)) return evalWild(cs);
  const rs = cs.map(rv).sort((a, b) => b - a);
  const flush = cs.every(c => c[1] === cs[0][1]);
  const cnt = {};
  rs.forEach(r => (cnt[r] = (cnt[r] || 0) + 1));
  const g = Object.entries(cnt).map(([r, n]) => [+r, n]).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const u = [...new Set(rs)];
  let st = 0;
  if (u.length === 5) {
    if (u[0] - u[4] === 4) st = u[0];
    else if (u[0] === 14 && u[1] === 5) st = 5; // wheel A-2-3-4-5
  }
  if (st && flush) return [8, st];
  if (g[0][1] === 4) return [7, g[0][0], g[1][0]];
  if (g[0][1] === 3 && g[1][1] === 2) return [6, g[0][0], g[1][0]];
  if (flush) return [5, ...rs];
  if (st) return [4, st];
  if (g[0][1] === 3) return [3, g[0][0], g[1][0], g[2][0]];
  if (g[0][1] === 2 && g[1][1] === 2) return [2, g[0][0], g[1][0], g[2][0]];
  if (g[0][1] === 2) return [1, g[0][0], g[1][0], g[2][0], g[3][0]];
  return [0, ...rs];
}

export function cmp(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Omaha rule: exactly two hole cards plus exactly three board cards.
    The board can be shorter than five (Fog of War judges a hand on the 3 visible cards). */
export function bestOmaha(hole, board) {
  let best = null;
  const n = board.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      for (let k = j + 1; k < n; k++) {
        const v = eval5([hole[0], hole[1], board[i], board[j], board[k]]);
        if (!best || cmp(v, best) > 0) best = v;
      }
  return best;
}

export function handName(v) {
  switch (v[0]) {
    case 8: return v[1] === 14 ? 'Royal flush' : `Straight flush, ${RN[v[1]]} high`;
    case 7: return `Four ${plural(v[1])}`;
    case 6: return `${plural(v[1])} full of ${plural(v[2])}`;
    case 5: return `Flush, ${RN[v[1]]} high`;
    case 4: return `Straight, ${RN[v[1]]} high`;
    case 3: return `Three ${plural(v[1])}`;
    case 2: return `Two pair, ${plural(v[1])} and ${plural(v[2])}`;
    case 1: return `Pair of ${plural(v[1])}`;
    default: return `${RN[v[1]]} high`;
  }
}

/* ---------- seeded deal: both phones compute the same cards from game.seed + deal number ---------- */
function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
}
function sfc32(a, b, c, d) {
  return () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); d = (d + 1) | 0;
    t = (t + d) | 0; c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}
const dealCache = {};
/** Deal k of a game: 10 cards each, then five 5-card boards, no burns (45 of 52 cards).
    Jokers Wild (variant 'jokers') shuffles two jokers into the deck (45 of 54). */
export function dealCards(seed, k, variant) {
  const jw = variant === 'jokers';
  const key = seed + ':' + k + (jw ? ':j' : '');
  if (dealCache[key]) return dealCache[key];
  const h = hashSeed(key);
  const rnd = sfc32(h(), h(), h(), h());
  const deck = [];
  for (const r of RANKS) for (const s of SUITS) deck.push(r + s);
  if (jw) deck.push('X1', 'X2');
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return (dealCache[key] = {
    p1: deck.slice(0, 10),
    p2: deck.slice(10, 20),
    boards: [0, 1, 2, 3, 4].map(b => deck.slice(20 + b * 5, 25 + b * 5)),
  });
}

export const randHex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
export const newId = p => p + Array.from(crypto.getRandomValues(new Uint8Array(9)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

/* ---------- scoring ---------- */
export const SCOOP_BONUS = 2;
export const TIE_SPLIT = 0.5;

/* ---------- Royal Flops: bonus points (royalties) for big hands ---------- */
/** Royalty for a hand: full house 1, four of a kind 2, straight flush 3, royal flush 5. Paid win, lose or tie. */
export const royalty = v => (v[0] === 8 ? (v[1] === 14 ? 5 : 3) : v[0] === 7 ? 2 : v[0] === 6 ? 1 : 0);
/** The hand's general name, e.g. 'Full house' (Royal Flops shows this for royalty hands instead of 'Nines full of Tens'). */
export const handKind = v => (v[0] === 8 ? (v[1] === 14 ? 'Royal flush' : 'Straight flush') : ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind'][v[0]]);

/** Score deal k. Returns null until both players have locked in. picks are 10 cards: [b1a, b1b, b2a, b2b, ...].
    Each board has its winner (w) and each player's points on it (pa for p1, pc for p2).
    Royal Flops (variant 'royal') adds each player's royalty (ra, rc) to their points on every board, win, lose or tie. */
export function scoreDeal(g, k) {
  const P = g.picks && g.picks['d' + k];
  if (!P || !P.p1 || !P.p2) return null;
  const d = dealCards(g.seed, k, g.variant), royal = g.variant === 'royal';
  const boards = d.boards.map((b, i) => {
    const a = bestOmaha(P.p1.slice(i * 2, i * 2 + 2), b);
    const c = bestOmaha(P.p2.slice(i * 2, i * 2 + 2), b);
    const r = cmp(a, c), w = r > 0 ? 'p1' : r < 0 ? 'p2' : 'tie';
    const ra = royal ? royalty(a) : 0, rc = royal ? royalty(c) : 0;
    const pa = (w === 'p1' ? 1 : w === 'tie' ? TIE_SPLIT : 0) + ra, pc = (w === 'p2' ? 1 : w === 'tie' ? TIE_SPLIT : 0) + rc;
    return { a, c, w, ra, rc, pa, pc };
  });
  let p1 = 0, p2 = 0;
  boards.forEach(b => { p1 += b.pa; p2 += b.pc; });
  let scoop = null;
  if (boards.every(b => b.w === 'p1')) { p1 += SCOOP_BONUS; scoop = 'p1'; }
  if (boards.every(b => b.w === 'p2')) { p2 += SCOOP_BONUS; scoop = 'p2'; }
  return { boards, p1, p2, scoop };
}

export function matchTotals(g) {
  let p1 = 0, p2 = 0;
  const hist = [];
  for (let k = 1; k <= (g.deal || 1); k++) {
    const s = scoreDeal(g, k);
    if (!s) break;
    p1 += s.p1; p2 += s.p2; hist.push(s);
  }
  // Match goal: g.deals hands (0 = no limit) and/or first to g.target points (0 or missing = no target).
  // A tie at the finish line keeps the match going until someone is ahead.
  const n = hist.length;
  const byHands = g.deals > 0 && n >= g.deals;
  const byPoints = g.target > 0 && Math.max(p1, p2) >= g.target && p1 !== p2;
  // A player can resign at any time (g.resigned = 'p1' or 'p2'); the other player wins.
  const resigned = g.resigned || null;
  const done = !!resigned || (n > 0 && (byHands || byPoints));
  const winner = resigned ? (resigned === 'p1' ? 'p2' : 'p1') : done ? (p1 > p2 ? 'p1' : p2 > p1 ? 'p2' : 'draw') : null;
  return { p1, p2, hist, done, winner, resigned };
}

export const fmt = n => (Math.round(n * 2) / 2).toString(); // halves show as .5, e.g. 3.5

/* ---------- practice bot: tries 500 random splits, keeps the strongest ---------- */
export function botPicks(hand, boards) {
  let best = null, bestScore = -1;
  const h = hand.slice();
  for (let n = 0; n < 500; n++) {
    for (let i = h.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [h[i], h[j]] = [h[j], h[i]]; }
    let s = 0;
    for (let b = 0; b < 5; b++) {
      const v = bestOmaha([h[b * 2], h[b * 2 + 1]], boards[b]);
      s += v[0] * 15 + v[1] + (v[2] || 0) / 15;
    }
    if (s > bestScore) { bestScore = s; best = h.slice(); }
  }
  return best;
}
