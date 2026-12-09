// Big 2 game logic: deal, hand types, who can beat what, the one-card rule, scoring and the practice bot.
// Pure functions only (no DOM, no network). A hand's state is a plain object so it can be saved or sent later.

export const ORDER = '3456789TJQKA2'; // 3 low, 2 high
export const SUITO = 'dchs'; // ♦ < ♣ < ♥ < ♠
export const val = c => ORDER.indexOf(c[0]) * 4 + SUITO.indexOf(c[1]);
export const asc = cs => cs.slice().sort((a, b) => val(a) - val(b));

/* ---------- seeded deal ---------- */
function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
/** Deal one hand. 4 players: 13 each. 3 players: 17 each, the last card goes to whoever holds 3♦ (if it is the 3♦, to a random player). 2 players: 13 each. */
export function deal(seed, n) {
  const r = rng(seed);
  const deck = [];
  for (const x of ORDER) for (const s of SUITO) deck.push(x + s);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const per = n === 3 ? 17 : 13;
  const hands = Array.from({ length: n }, (_, i) => deck.slice(i * per, i * per + per));
  if (n === 3) { const i = hands.findIndex(h => h.includes('3d')); hands[i < 0 ? Math.floor(r() * 3) : i].push(deck[51]); }
  return hands.map(asc);
}

/* ---------- hand types ---------- */
export const FIVE = ['', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
const NAT = '23456789TJQKA'; // natural order for straights: 2 is low, A can be low or high
/** What a set of cards is, or null if it isn't a legal play.
    t: 1 single, 2 pair, 3 three of a kind, 5 five-card hand. k: five-card kind (1 straight … 5 straight flush). hi: strength within the type. */
export function combo(cards) {
  const cs = asc(cards), n = cs.length;
  if (!n || n === 4 || n > 5) return null;
  const same = cs.every(c => c[0] === cs[0][0]);
  if (n === 1) return { t: 1, hi: val(cs[0]) };
  if (n === 2) return same ? { t: 2, hi: val(cs[1]) } : null;
  if (n === 3) return same ? { t: 3, hi: ORDER.indexOf(cs[0][0]) } : null;
  const cnt = {};
  cs.forEach(c => { cnt[c[0]] = (cnt[c[0]] || 0) + 1; });
  const groups = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
  if (groups[0][1] === 4) return { t: 5, k: 4, hi: ORDER.indexOf(groups[0][0]) };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { t: 5, k: 3, hi: ORDER.indexOf(groups[0][0]) };
  const flush = cs.every(c => c[1] === cs[0][1]);
  const st = straightTop(cs);
  if (st) return { t: 5, k: flush ? 5 : 1, hi: st.top * 4 + SUITO.indexOf(st.card[1]) };
  if (flush) { const v = cs.map(val).sort((a, b) => b - a); return { t: 5, k: 2, hi: v.reduce((s, x) => s * 52 + x, 0) }; }
  return null;
}
/** Five different ranks in a row. A-2-3-4-5 (5 high) and 2-3-4-5-6 (6 high) count; J-Q-K-A-2 doesn't. */
function straightTop(cs) {
  if (new Set(cs.map(c => c[0])).size !== 5) return null;
  for (const aceLow of [false, true]) {
    const nat = c => (c[0] === 'A' ? (aceLow ? 1 : 14) : NAT.indexOf(c[0]) + 2);
    const s = cs.slice().sort((a, b) => nat(a) - nat(b));
    if (s.every((c, i) => i === 0 || nat(c) === nat(s[i - 1]) + 1)) return { top: nat(s[4]), card: s[4] };
  }
  return null;
}
export const beats = (a, b) => !b || (a.t === b.t && (a.t !== 5 ? a.hi > b.hi : a.k > b.k || (a.k === b.k && a.hi > b.hi)));
const RW = { 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', T: 'Tens', J: 'Jacks', Q: 'Queens', K: 'Kings', A: 'Aces', 2: 'Twos' };
/** "pair of 7s", "Flush", "J♦". */
export function comboName(cards) {
  const c = combo(cards);
  if (!c) return '';
  const r = cards[0][0] === 'T' ? '10' : cards[0][0];
  if (c.t === 1) return r + { d: '♦', c: '♣', h: '♥', s: '♠' }[cards[0][1]];
  if (c.t === 2) return 'pair of ' + r + 's';
  if (c.t === 3) return 'three ' + RW[cards[0][0]].toLowerCase();
  return FIVE[c.k];
}
export const typeWord = c => (!c ? '' : c.t === 1 ? 'single' : c.t === 2 ? 'pair' : c.t === 3 ? 'three of a kind' : '5-card hand');

/* ---------- a hand in play ---------- */
/** State of one hand: everyone's cards, whose turn, what's on the table, who passed since it was played. */
export function newHand(seed, n) {
  const hands = deal(seed, n);
  // The lowest card dealt (3♦ unless it's out with 2 players) starts, and must be in the first play.
  let low = null, turn = 0;
  hands.forEach((h, i) => { if (!low || val(h[0]) < val(low)) { low = h[0]; turn = i; } });
  return { n, hands, turn, table: null, passed: hands.map(() => false), mustHave: low, winner: null, log: [] };
}
export const nextSeat = (s, i) => (i + 1) % s.n;
/** One-card rule: when the player straight after you has one card left, a single you play must be your highest card. */
export const mustHighest = (s, i) => s.hands[nextSeat(s, i)].length === 1;
export const highest = h => asc(h)[h.length - 1];
/** Why these cards can't be played right now, or '' if they can. */
export function whyNot(s, i, cards) {
  if (s.winner != null || s.turn !== i) return 'Not your turn';
  if (!cards.length) return 'Pick some cards';
  if (cards.some(c => !s.hands[i].includes(c))) return 'Not your cards';
  const c = combo(cards);
  if (!c) return cards.length === 4 ? 'Four cards need a fifth' : "That isn't a hand";
  if (s.mustHave && !cards.includes(s.mustHave)) return 'Your first play must include ' + comboName([s.mustHave]);
  if (s.table) {
    const t = combo(s.table.cards);
    if (c.t !== t.t) return 'Play a ' + typeWord(t);
    if (!beats(c, t)) return "That doesn't beat " + comboName(s.table.cards);
  }
  if (c.t === 1 && mustHighest(s, i) && cards[0] !== highest(s.hands[i])) return 'You must play your highest';
  return '';
}
export const canPass = (s, i) => s.winner == null && s.turn === i && !!s.table;
export function play(s, i, cards) {
  const hands = s.hands.slice();
  hands[i] = hands[i].filter(c => !cards.includes(c));
  const out = { ...s, hands, table: { cards: asc(cards), by: i }, passed: s.passed.map(() => false), mustHave: null, log: [...s.log, { by: i, cards: asc(cards) }] };
  if (!hands[i].length) { out.winner = i; return out; }
  out.turn = nextSeat(s, i);
  return out;
}
/** Passing doesn't lock you out: you can still play later in the same round. The round ends when it gets back to whoever played last. */
export function pass(s, i) {
  const passed = s.passed.slice(); passed[i] = true;
  const turn = nextSeat(s, i);
  if (turn === s.table.by) return { ...s, turn, table: null, passed: passed.map(() => false), log: [...s.log, { by: i, pass: true }, { clear: true }] };
  return { ...s, turn, passed, log: [...s.log, { by: i, pass: true }] };
}

/* ---------- scoring ---------- */
/** Points per card left: ×1 for 1-7 cards, ×2 for 8-10, ×3 for 11-12, ×4 for 13 or more. */
export const mult = n => (n >= 13 ? 4 : n >= 11 ? 3 : n >= 8 ? 2 : 1);
export const penalty = n => n * mult(n);
/** Points from a finished hand: everyone else loses their penalty and the winner collects the lot. */
export function handPoints(s) {
  const pts = s.hands.map(h => -penalty(h.length));
  pts[s.winner] = -pts.reduce((a, b) => a + b, 0);
  return pts;
}

/* ---------- practice bot ---------- */
function* choose(arr, k, start = 0, pick = []) {
  if (pick.length === k) { yield pick; return; }
  for (let i = start; i <= arr.length - (k - pick.length); i++) yield* choose(arr, k, i + 1, [...pick, arr[i]]);
}
/** Every legal play you could make from a hand. */
export function allCombos(hand) {
  const h = asc(hand), out = [];
  for (const k of [1, 2, 3, 5]) for (const cs of choose(h, k)) { const c = combo(cs); if (c) out.push({ cards: cs, c }); }
  return out;
}
const top = m => Math.max(...m.cards.map(val));
/** The bot's move: cards to play, or null to pass. */
export function botMove(s, i, rand = Math.random) {
  const hand = s.hands[i];
  const moves = allCombos(hand).filter(m => !whyNot(s, i, m.cards));
  if (!moves.length) return null;
  const danger = s.hands.some((h, j) => j !== i && h.length <= 2);
  if (!s.table) {
    // Lead: get rid of the lowest card in the biggest hand it fits in. Don't spend 2s or aces early.
    const low = s.mustHave || asc(hand).find(c => moves.some(m => m.cards.includes(c))) || hand[0];
    const withLow = moves.filter(m => m.cards.includes(low));
    const cheap = withLow.filter(m => hand.length <= 6 || !m.cards.some(c => c[0] === '2' || (c[0] === 'A' && m.c.t !== 1)));
    const pool = cheap.length ? cheap : withLow.length ? withLow : moves;
    const size = m => (m.c.t === 5 ? 5 : m.c.t) * (danger && m.c.t === 1 ? 0.5 : 1);
    pool.sort((a, b) => size(b) - size(a) || top(a) - top(b));
    return pool[0].cards;
  }
  // Follow: the cheapest play that beats it, saving 2s unless someone is about to go out.
  moves.sort((a, b) => top(a) - top(b));
  const m = moves[0];
  const costly = m.cards.some(c => c[0] === '2') || (m.c.t === 1 && m.cards[0][0] === 'A');
  if (costly && !danger && hand.length > 4 && rand() < 0.6) return null;
  return m.cards;
}
