// Flops UI: home, new game, tourneys, settings, match table, practice.
// Renders from state `S`; all online writes go through backend.js.
import { RN, SUITS, SYM, SUIT_NAMES, rv, isJoker, bestOmaha, handName, handKind, dealCards, randHex, newId, scoreDeal, matchTotals, fmt, botPicks } from './cards.js?v=60';
import { connect } from './backend.js?v=60';
import { BGS, BACKS, GOALS, DEFAULT_LOOK, TESTERS, ADMINS, isUnlocked, progress, newAch, countAch, doneCount, allDone } from './looks.js?v=60';
import { BADGES, HOLDERS } from './badges.js?v=60';
import { RANKS, RING, tierOf, rankIndex, rankProgress, countable, resultsOf } from './ranks.js?v=60';
import * as B2 from './big2.js?v=60';
import { reviewable, reviewDeal, whatIf, gameAccuracy, REVIEW_FOR_EVERYONE, REVIEW_USERS, AUTOSPLIT_USERS, bestSplit } from './review.js?v=60';

const VERSION = '1.0.60';
const HANDLE_RE = /^[a-z0-9_]{3,15}$/;
/** Invite links (send a game by text or WhatsApp). Off while Flops is in closed testing;
    set to true for the App Store / Google Play release. Links already sent can still be joined. */
const INVITE_LINKS = false;
const S = {
  hidden: {}, // archived games you deleted (ids)
  fb: null, auth: 'loading', authMode: 'login', api: null, me: null, myName: '', myHandle: '', netState: 'loading',
  g1: {}, g2: {}, gx: {}, games: {}, tours: {}, entrants: {}, tgames: {},
  names: {}, pending: new Set(),
  drafts: {}, active: {}, autoDone: new Set(), sortBy: 'suit', revealed: new Set(),
  practice: null, route: { view: 'home' }, tsub: null, xsub: null, tname: '',
  form: { name: '', handle: '', opp: '', deals: '5', email: '', pw: '' }, editing: null,
  msgs: {}, csub: null, chatOpen: false, handles: {}, menu: false, race: null, raceNew: false, checks: {}, rv: {}, rvFor: null, rvSeat: 'p1',
  // New game: who you picked ('bot' or a player id), the goal, search, and which pop-up is open ('game' | 'goal').
  ng: { variant: 'classic', b2n: 4, pick: null, deals: 5, target: 0, searching: false, found: null, modal: null },
  // Customise: your achievement counters (null until loaded), and which item each picker is showing.
  ach: null, lookIx: null,
  // Ranks: your result in every finished match (id → w/d/l, loaded in full once), your win count, and other players' saved win counts.
  myResults: null, myWins: 0, wins: {}, rankUp: null,
  // Big 2 practice (Developer mode for now): the match in play, and how your hand is sorted.
  b2: null, b2sort: 'rank',
};
// Set-a-goal slider stops. 0 means no limit.
const HANDS = [0, 1, 3, 5, 10, 15, 25, 50, 100, 200]; // slider bottom to top; 0 = unlimited
const POINTS = [0, 5, 10, 20, 30, 50, 100, 150, 200, 500, 1000]; // slider bottom to top; 0 = unlimited
function goalText(deals, target) {
  if (!deals && !target) return 'No limit';
  if (!target) return deals + ' hand' + (deals > 1 ? 's' : '');
  if (!deals) return 'First to ' + target;
  return deals + ' hands · ' + target + ' pts';
}
/** "Deal 3 of 5", "Deal 3 · first to 20", "Deal 3". */
/** Game types shown in Select Game. 'classic' games have no variant field. */
const GAMES = {
  classic: { name: 'Flops', sub: '10 cards · 5 boards', color: 'var(--go)' },
  jokers: { name: 'Jokers Wild', sub: 'Flops + 2 wild jokers', color: '#8b5cf6' },
  fog: { name: 'Fog of War', sub: 'Turn + River Hidden', color: '#4f6b80' },
  royal: { name: 'Royal Flops', sub: 'Flops with added royalties', cls: 'gold' },
};
const variantOf = g => (g && GAMES[g.variant] && g.variant !== 'classic' ? g.variant : 'classic');
/** Royal Flops: a dark crown, shown on a gold circle. */
const ROYAL_ICON = '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="#5a3d00" d="M3 8.5l4.2 3.6L12 5l4.8 7.1L21 8.5 19.3 18H4.7z"/><rect x="4.7" y="19" width="14.6" height="2" rx="1" fill="#5a3d00"/><circle cx="3" cy="8" r="1.6" fill="#5a3d00"/><circle cx="12" cy="4.4" r="1.6" fill="#5a3d00"/><circle cx="21" cy="8" r="1.6" fill="#5a3d00"/></svg>';
/** Big 2 (coming soon): three cards fanned like a hand, the front one a 2 of spades. */
const BIG2_ICON = '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><g transform="rotate(-22 9 13)"><rect x="3" y="4.5" width="10" height="15" rx="2" fill="#fff" opacity=".4"/></g><g transform="rotate(-6 11 12)"><rect x="5.5" y="4" width="10" height="15" rx="2" fill="#fff" opacity=".65"/></g><g transform="rotate(10 15 12)"><rect x="9.5" y="4" width="10" height="15" rx="2" fill="#fff"/><text x="12.3" y="9.9" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="5.6" fill="#0b2a3d">2</text><path d="M12 7.2c1.6 1.6 3 2.6 3 3.9a1.6 1.6 0 0 1-2.6 1.2l.5 1.9h-1.8l.5-1.9A1.6 1.6 0 0 1 9 11.1c0-1.3 1.4-2.3 3-3.9z" fill="#0b2a3d" transform="translate(6.6 6.3) scale(.7)"/></g></svg>';
const FOG_ICON = '<svg class="fogicon" viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="#fff" d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.5 1.6A3.7 3.7 0 0 1 17.5 18.5z"/></svg>';
/** Fog of War: the last 2 cards of every board stay face down until the reveal. */
const FOG_SHOWN = 3;
const isFog = g => variantOf(g) === 'fog';
const isRoyal = g => variantOf(g) === 'royal';
const gameName = g => GAMES[variantOf(g)].name;
/** "Jokers Wild · " in front of game details (nothing for plain Flops). */
const variantTag = g => (variantOf(g) === 'classic' ? '' : GAMES[variantOf(g)].name + ' · ');
/** Extra fields saved on a new game for the chosen type. */
const variantField = v => (GAMES[v] && v !== 'classic' ? { variant: v } : {});
function dealLabel(g, k) {
  return 'Deal ' + k + (g.deals ? ' of ' + g.deals : '') + (g.target ? ' · first to ' + g.target : '');
}
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const online = () => !!(S.api && S.myHandle);
/** Logged in, the server confirmed there's no profile yet: show Create username. */
const needsSetup = () => !!(S.api && S.profileIn && !S.myHandle);
const profileWait = () => !!(S.api && !S.profileIn);

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2800);
}

/* ---------------- settings: vibration, sound, four-color deck ---------------- */
const prefs = Object.assign({ vibrate: true, sound: true, fourColor: false, devMode: false }, (() => {
  try { return JSON.parse(localStorage.getItem('flops-prefs')) || {}; } catch { return {}; }
})());
/** Developer mode: a settings switch only testers (AUTOSPLIT_USERS) can see or use. */
const devMode = () => !!prefs.devMode && AUTOSPLIT_USERS.includes(S.myHandle);
function applyPrefs() { document.body.classList.toggle('four-color', !!prefs.fourColor); }
function savePrefs() { try { localStorage.setItem('flops-prefs', JSON.stringify(prefs)); } catch {} applyPrefs(); }

let actx;
function tone(freqs, dur = 0.06, vol = 0.05) {
  if (!prefs.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = actx.currentTime;
    freqs.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain(), st = t0 + i * dur;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(vol, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      o.connect(g).connect(actx.destination); o.start(st); o.stop(st + dur + 0.02);
    });
  } catch {}
}
// navigator.vibrate works on Android browsers; iPhone gets haptics once wrapped as a store app.
function buzz(p) { if (prefs.vibrate && navigator.vibrate) try { navigator.vibrate(p); } catch {} }
const fx = {
  place() { tone([660], 0.05); buzz(8); },
  unplace() { tone([440], 0.05); buzz(8); },
  lock() { tone([523, 784], 0.08); buzz([10, 40, 10]); },
  win() { tone([523, 659, 784], 0.1); buzz(20); },
  lose() { tone([392, 330], 0.12); buzz(20); },
};

/* ---------------- names and avatars ---------------- */
function nameOf(id) {
  if (!id) return 'Open seat';
  if (id === 'bot') return 'House bot';
  if (id === S.me || id === 'you') return S.myName || 'You';
  return S.names[id] || 'Player';
}
let wantIds = new Set();
function want(id) { if (id && id !== 'bot' && id !== 'you') wantIds.add(id); return nameOf(id); }
// When each player's profile (and so their win count, for the rank badge) was last fetched. A name known from
// somewhere else, like the Challenge list, still needs this, and win counts are fetched again after a few minutes.
const winsAt = new Map();
const WINS_FRESH = 5 * 60 * 1000;
async function resolveNames() {
  const now = Date.now();
  const miss = [...wantIds].filter(i => (!(i in S.names) || !(now - (winsAt.get(i) || 0) < WINS_FRESH)) && !S.pending.has(i));
  wantIds = new Set();
  if (!miss.length || !S.api) return;
  miss.forEach(i => S.pending.add(i));
  const ps = await S.api.profiles(miss, true).catch(() => ({}));
  let changed = false;
  miss.forEach(i => {
    S.pending.delete(i);
    const p = ps[i];
    if (!p) { winsAt.set(i, Date.now() - WINS_FRESH + 30000); if (!(i in S.names)) { S.names[i] = ''; changed = true; } return; } // try again in 30s
    winsAt.set(i, Date.now());
    const name = p.name || S.names[i] || '', w = p.wins || 0;
    if (name !== S.names[i] || (p.username && p.username !== S.handles[i]) || w !== (S.wins[i] || 0)) changed = true;
    S.names[i] = name;
    if (p.username) S.handles[i] = p.username;
    S.wins[i] = w;
  });
  if (changed) render();
}
/* ---------------- badges ---------------- */
/** A player's badges, found by their @username. */
function badgesOf(id) {
  const h = id === S.me || id === 'you' ? S.myHandle : S.handles[id];
  return (h && HOLDERS[h]) || [];
}
/** A name with its badges after it. text must already be escaped. */
/** A player's win count: yours counted from your matches, everyone else's from their profile. */
const winsOf = id => (id === S.me || id === 'you' ? S.myWins : S.wins[id] || 0);
function nm(id, text) {
  if (id && id !== S.me && id !== 'bot' && id !== 'you') wantIds.add(id); // make sure their win count (rank badge) gets fetched
  const bs = badgesOf(id), rx = id && id !== 'bot' ? rankIndex(winsOf(id)) : -1;
  if (!bs.length && rx < 0) return text;
  const rank = rx < 0 ? '' : `<span class="bdg bdg-rank bdg-r-${RANKS[rx].id}" role="button" tabindex="0" data-act="badge" data-b="r-${RANKS[rx].id}" aria-label="Rank: ${RANKS[rx].name}"></span>`;
  return `<span class="nmw"><span class="nmt">${text}</span>${rank}${bs.map(b => `<span class="bdg bdg-${b}" role="button" tabindex="0" data-act="badge" data-b="${b}" aria-label="Badge: ${esc(BADGES[b].name)}"></span>`).join('')}</span>`;
}
/** Tap a badge: a small card with its name, under the badge (or above it near the bottom of the screen). */
function showBadge(el) {
  const rk = RANKS.find(r => 'r-' + r.id === el.dataset.b);
  const b = rk ? { name: rk.name, kind: `Rank · ${rk.need}+ wins`, cls: 'rank bdg-' + el.dataset.b } : BADGES[el.dataset.b] && { ...BADGES[el.dataset.b], kind: 'Badge', cls: el.dataset.b };
  if (!b) return;
  hideBadge();
  const t = document.createElement('div');
  t.className = 'btip'; t.setAttribute('role', 'status');
  t.innerHTML = `<span class="bdg bdg-${b.cls}"></span><span><small>${b.kind}</small><b>${esc(b.name)}</b></span>`;
  document.body.appendChild(t);
  const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight, cx = r.left + r.width / 2;
  const left = Math.max(8, Math.min(innerWidth - w - 8, cx - 30));
  const up = r.top > innerHeight * 0.6 || r.bottom + h + 16 > innerHeight;
  t.style.left = left + 'px';
  t.style.top = (up ? r.top - h - 10 : r.bottom + 10) + 'px';
  t.style.setProperty('--ax', (cx - left) + 'px');
  t.classList.toggle('up', up);
  showBadge.t = setTimeout(hideBadge, 3000);
}
function hideBadge() {
  clearTimeout(showBadge.t);
  document.querySelectorAll('.btip').forEach(t => t.parentNode.removeChild(t));
}
document.addEventListener('pointerdown', e => { if (!e.target.closest('[data-act=badge]')) hideBadge(); }, true);
addEventListener('scroll', hideBadge, true);
addEventListener('hashchange', hideBadge);

const AV_COLORS = ['#e86fa0', '#f29c38', '#7a6ff0', '#e8505b', '#2bb3d9', '#8bc34a', '#d465d9'];
function avatar(id, cls = '') {
  if (!id) return `<span class="av ${cls}" style="background:rgba(255,255,255,.2)" aria-hidden="true">+</span>`;
  const mine = id === S.me || id === 'you';
  let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const letter = (want(id) || '?').trim().charAt(0).toUpperCase() || '?';
  return `<span class="av ${cls}" style="background:${mine ? '#16a88f' : AV_COLORS[h % AV_COLORS.length]}" aria-hidden="true">${esc(letter)}</span>`;
}
function ago(t) {
  if (!t) return '';
  const m = (Date.now() - t) / 60000;
  if (m < 1) return 'now';
  if (m < 60) return Math.floor(m) + 'm ago';
  if (m < 1440) return Math.floor(m / 60) + 'h ago';
  if (m < 10080) return Math.floor(m / 1440) + 'd ago';
  return Math.floor(m / 10080) + 'w ago';
}

/* ---------------- cards ---------------- */
/* Suits are drawn shapes (not text symbols) so all four come out exactly the same size on every phone. */
const SUIT_PATH = {
  h: 'M12 21.4l-1.4-1.3C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.6 11.6z',
  d: 'M12 1.5l8 10.5-8 10.5-8-10.5z',
  s: 'M12 1.5C9.2 5.6 3 9.2 3 13.8a4.6 4.6 0 0 0 7.9 3.2c-.2 2-1 3.6-2.6 5.3h7.4c-1.6-1.7-2.4-3.3-2.6-5.3A4.6 4.6 0 0 0 21 13.8c0-4.6-6.2-8.2-9-12.3z',
  c: 'M12 1.8a4.7 4.7 0 0 0-4.1 7A4.7 4.7 0 1 0 11 17c-.2 2.1-1 3.6-2.6 5.3h7.2C14 20.6 13.2 19.1 13 17a4.7 4.7 0 1 0 3.1-8.2A4.7 4.7 0 0 0 12 1.8z',
};
// The Q is drawn too: a tall oval with a tail that flicks out to the right.
const Q_SVG = '<svg class="q" viewBox="0 0 74 89" aria-hidden="true"><rect x="9" y="8" width="42" height="60" rx="21"/><path d="M28 53 C 37 58, 41 69, 46 75 C 50 79, 55 80, 61 77"/></svg>';
function cardHTML(c, cls = '', attrs = '') {
  if (!c) return `<span class="card slot ${cls}" ${attrs}></span>`;
  if (isJoker(c)) return `<span class="card joker ${cls}" ${attrs} aria-label="Joker, wild"><span class="jr">J<br>O<br>K<br>E<br>R</span><span class="js">★</span></span>`;
  const r = c[0] === 'T' ? '10' : c[0];
  const rank = r === 'Q' ? Q_SVG : `<span class="r${r === '10' ? ' ten' : ''}" aria-hidden="true">${r}</span>`;
  return `<span class="card s-${c[1]} ${cls}" ${attrs} aria-label="${RN[rv(c)]} of ${SUIT_NAMES[c[1]]}">${rank}<svg class="s" viewBox="0 0 24 24" aria-hidden="true"><path d="${SUIT_PATH[c[1]]}"/></svg></span>`;
}
function sortHand(h) {
  const a = h.filter(c => !isJoker(c));
  const jokers = h.filter(isJoker).sort(); // jokers always sit on the left
  if (S.sortBy === 'suit') a.sort((x, y) => SUITS.indexOf(x[1]) - SUITS.indexOf(y[1]) || rv(y) - rv(x));
  else a.sort((x, y) => rv(y) - rv(x) || SUITS.indexOf(x[1]) - SUITS.indexOf(y[1]));
  return jokers.concat(a);
}

/* ---------------- icons ---------------- */
const svg = (d, w = 24) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" aria-hidden="true">${d}</svg>`;
const ICON = {
  gear: svg('<path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/>', 28),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>', 26),
  x: svg('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>', 26),
  back: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>', 20),
  chev: svg('<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>', 18),
  home: svg('<path fill="currentColor" d="M12 3 3 10.5V21h6.5v-6h5v6H21V10.5z"/>', 26),
  plus: svg('<rect x="3" y="4" width="11" height="15" rx="2" fill="currentColor" opacity=".55"/><rect x="7" y="2" width="11" height="15" rx="2" fill="currentColor"/><path d="M18 15v6M15 18h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>', 26),
  reload: svg('<path d="M19 12a7 7 0 1 1-2.1-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M19.5 3.5v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>', 24),
  eye: svg('<path fill="currentColor" d="M12 5C6.5 5 2.7 9.2 1.5 12c1.2 2.8 5 7 10.5 7s9.3-4.2 10.5-7C21.3 9.2 17.5 5 12 5zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zm0-2.3a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z"/>', 26),
  people: svg('<circle cx="9" cy="8" r="3.6" fill="currentColor"/><path d="M2 20c0-4 3.1-6.6 7-6.6s7 2.6 7 6.6z" fill="currentColor"/><circle cx="17" cy="9" r="2.8" fill="currentColor" opacity=".6"/><path d="M15.6 13.6c3.6-.4 6.4 1.9 6.4 5.6h-4.4c0-2.3-.7-4.2-2-5.6z" fill="currentColor" opacity=".6"/>', 26),
  trophy: svg('<path fill="currentColor" d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 8V7z"/>', 26),
  more: svg('<circle cx="5" cy="12" r="2.4" fill="currentColor"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/><circle cx="19" cy="12" r="2.4" fill="currentColor"/>', 26),
  search: svg('<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="3"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>', 28),
  trash: svg('<path fill="currentColor" d="M9 2h6l1 2h4v2H4V4h4zM5 8h14l-1.2 13.1A1 1 0 0 1 16.8 22H7.2a1 1 0 0 1-1-.9zm4 2v10h1.6V10zm4.4 0v10H15V10z"/>', 26),
  flag: svg('<path fill="currentColor" d="M5 3h2v18H5zM8 4h11l-2.5 4L19 12H8z"/>', 26),
  cards: svg('<rect x="2.5" y="5" width="10" height="14" rx="2" transform="rotate(-14 7.5 12)" fill="currentColor" opacity=".5"/><rect x="11.5" y="5" width="10" height="14" rx="2" transform="rotate(14 16.5 12)" fill="currentColor" opacity=".5"/><rect x="7" y="3" width="10" height="15" rx="2" fill="currentColor"/><path d="M12 7.2c1.6 1.6 3 2.6 3 3.9a1.6 1.6 0 0 1-2.6 1.2l.5 1.9h-1.8l.5-1.9A1.6 1.6 0 0 1 9 11.1c0-1.3 1.4-2.3 3-3.9z" fill="#0b2a3d"/>', 30),
  caret: svg('<path fill="currentColor" d="M6 9h12l-6 7z"/>', 18),
  palette: svg('<path fill="currentColor" d="M12 2.5a9.5 9.5 0 0 0 0 19c1.4 0 2.2-.9 2.2-2 0-.6-.2-1-.6-1.5-.3-.4-.5-.8-.5-1.3 0-1.1.9-1.9 2-1.9h2.3c2.5 0 4.1-1.9 4.1-4.3 0-4.6-4.3-8-9.5-8zM6.6 12.6a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm3-4a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm4.8 0a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm3 4a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z"/>', 28),
  lock: svg('<rect x="4.5" y="10.5" width="15" height="11" rx="2.5" fill="currentColor"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/>', 22),
  share: svg('<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>', 22),
};

/* ---------------- routing ---------------- */
// #g-<id> match, #t-<id> tournament, plus #new, #tours, #settings, #practice, #rules, and Customise (#look, #look-bg, #look-back)
const TABS = ['home', 'new', 'tours'];
function parseRoute() {
  const h = location.hash.replace('#', '');
  // Invite links carry the sender's name after a ~ (#g-<id>~Jack) so it can be shown before logging in.
  if (h.startsWith('g-')) { const [id, from] = h.slice(2).split('~'); let name = ''; try { name = decodeURIComponent(from || ''); } catch {} return { view: 'game', id, from: name.slice(0, 24) }; }
  if (h.startsWith('t-')) return { view: 'tour', id: h.slice(2) };
  if (['practice', 'rules', 'new', 'tours', 'settings', 'look', 'look-bg', 'look-back', 'challenge', 'players', 'ranks', 'big2', 'luke'].includes(h)) return { view: h };
  if (h.startsWith('c-')) return { view: 'racer', id: h.slice(2) };
  if (h.startsWith('r-')) { const [id, k] = h.slice(2).split('.'); return { view: 'review', id, k: +k || 0 }; }
  return { view: 'home' };
}
function go(hash) { if (location.hash === '#' + hash || (!hash && !location.hash)) onRoute(); else location.hash = hash; }
function onRoute() {
  S.route = parseRoute();
  S.editing = null; S.ng.modal = null; S.menu = false; S.peek = null; S.lookIx = null;
  if (S.tsub && !(S.route.view === 'tour' && S.route.id === S.tsub.id)) { S.tsub.off(); S.tsub = null; }
  if (S.route.view === 'tour' && !S.tsub) subscribeTour(S.route.id);
  if (S.route.view === 'practice' && !S.practice) startPractice();
  if (S.route.view === 'big2' && !S.b2) loadB2();
  if (S.route.view === 'challenge') loadRace(false);
  if (S.route.view === 'players') loadPlayers();
  if (S.route.view === 'luke') loadSpy();
  if (applyUpdate()) return;
  syncGameSub();
  syncChat();
  render(); toTop();
}
window.addEventListener('hashchange', onRoute);

/* Launch screen (in index.html): stays up until the first real screen is ready, at least briefly so it doesn't flash, and never more than 8s. */
const splashStart = Date.now();
let splashTimer = null;
function splashReady() {
  if (!S.updateChecked) return false;                                // an update would reload: keep covering
  if (['error', 'off'].includes(S.netState)) return true;           // no connection: show the message
  if (S.auth === 'out' || S.auth === 'verify') return true;         // login screens
  if (S.auth === 'in') return !!S.api && (S.profileIn && (S.gamesIn || !S.myHandle) || S.netState === 'slow'); // home with your games
  return false;
}
function hideSplash(force, now) {
  const el = document.getElementById('splash');
  if (!el || el.hidden || el.classList.contains('gone') || splashTimer || !(force || splashReady())) return;
  splashTimer = setTimeout(() => {
    splashTimer = null;
    el.classList.add('gone');
    setTimeout(() => { if (el.classList.contains('gone')) el.hidden = true; }, now ? 150 : 400);
  }, now ? 0 : Math.max(0, 600 - (Date.now() - splashStart)));
}
setTimeout(() => hideSplash(true), 8000);
// iPhones save a picture of the app when you leave it and show it on return, so put the launch screen up first.
// If the app is still running when you come back, it goes away straight away.
document.addEventListener('visibilitychange', () => {
  const el = document.getElementById('splash');
  if (!el) return;
  if (document.hidden) { clearTimeout(splashTimer); splashTimer = null; el.style.transition = 'none'; el.classList.remove('gone'); el.hidden = false; }
  else { el.style.transition = 'opacity .15s ease'; requestAnimationFrame(() => hideSplash(true, true)); }
});

/** The page never scrolls; screens scroll inside #app, so "back to top" means that. */
function toTop() { app.scrollTop = 0; const gl = app.querySelector('.glist'); if (gl) gl.scrollTop = 0; }
// Block pinch-zoom (iOS ignores user-scalable=no in some cases).
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

/* ---------------- render ---------------- */
function render() {
  if (S.swiping) { S.renderLater = true; return; } // don't redraw under a finger mid-drag
  const v = S.route.view;
  if (v !== 'home') S.swipeOpen = null;
  if (S.endModal && !(currentGame() && currentGame().id === S.endModal)) S.endModal = null;
  let html = '';
  if (v === 'home') html = renderHome();
  else if (v === 'new') html = renderNew();
  else if (v === 'tours') html = renderTours();
  else if (v === 'settings') html = renderSettings();
  else if (v === 'rules') html = renderRules(true);
  else if (v === 'look') html = renderLook();
  else if (v === 'look-bg') html = renderPicker('bg');
  else if (v === 'look-back') html = renderPicker('back');
  else if (v === 'challenge') html = isAdmin() ? renderChallenge() : renderHome();
  else if (v === 'players') html = devMode() ? renderPlayers() : renderHome();
  else if (v === 'ranks') html = renderRanks();
  else if (v === 'luke') html = canSpy() ? renderSpy() : renderHome();
  else if (v === 'big2') html = devMode() && S.b2 ? renderBig2(S.b2) : renderMissing('game');
  else if (v === 'review') { const g = gameById(S.route.id); html = !g || !(canReview(g) || spyReview(g)) ? renderMissing('game') : S.route.k ? renderDealReview(g, S.route.k) : renderReview(g); }
  else if (v === 'racer') html = isAdmin() ? renderRacer(S.route.id) : renderHome();
  else if (v === 'practice') html = renderGame(S.practice);
  else if (v === 'game') { const g = S.games[S.route.id]; html = !g ? renderMissing('match') : isInvite(g) || isClosed(g) ? renderPending(g) : renderGame(g); }
  else if (v === 'tour') html = S.tours[S.route.id] ? renderTour(S.tours[S.route.id]) : renderMissing('tournament');
  // Online but not logged in (or email not verified yet): show the account screens. Practice and rules stay open.
  const gated = S.fb && S.auth !== 'in' && !['practice', 'rules'].includes(v);
  if (gated) html = renderAuth();
  else if (profileWait()) html = renderProfileWait();
  else if (needsSetup() && v === 'game') html = topBar('Flops') + inviteNote(true) + renderSetup();
  const tabs = TABS.includes(v) && !gated && !needsSetup() && !profileWait();

  // Keep focus and caret if a live update re-renders while someone is typing.
  const f = document.activeElement, fid = f && f.id && app.contains(f) ? f.id : null;
  const caret = fid && 'selectionStart' in f ? f.selectionStart : null;
  const gl = app.querySelector('.glist'), glTop = gl ? gl.scrollTop : 0;
  app.innerHTML = html + (tabs ? tabBar(v) : '') + (S.rankUp != null && !gated && !S.endModal ? renderRankUp(S.rankUp) : '');
  const gl2 = app.querySelector('.glist'); if (gl2 && glTop) gl2.scrollTop = glTop;
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  setVal('tname', S.tname); setVal('pname', S.form.name); setVal('phandle', S.form.handle); setVal('opp', S.form.opp); setVal('deals', S.form.deals); setVal('email', S.form.email); setVal('pw', S.form.pw); setVal('pwdel', '');
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); if (caret != null) try { el.setSelectionRange(caret, caret); } catch {} } }

  document.body.classList.toggle('playing', !!app.querySelector('.table'));
  document.body.classList.toggle('home', !!gl2);
  hideSplash();
  document.body.classList.toggle('tabs', tabs);
  resolveNames();
  b2Tick();
}
function topBar(title, left = '', right = '') {
  return `<header class="topbar"><div class="tl">${left}</div><h1>${title}</h1><div class="tr">${right}</div></header>`;
}
const backBtn = () => `<button class="pillbtn" data-act="back" aria-label="Back">${ICON.back}</button>`;
function backBar(title = '') { return topBar(title, backBtn()); }
function renderMissing(what) {
  return `${backBar()}<div class="empty">${S.netState === 'loading' ? 'Loading the ' + what + '…' : 'This ' + what + ' was not found. It may have been cancelled.'}</div>`;
}
function tabBar(v) {
  const t = (id, to, label, icon) => `<button class="tab ${v === id ? 'on' : ''}" data-act="go" data-to="${to}" ${v === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></button>`;
  return `<nav class="tabbar" aria-label="Main">${t('home', '', 'Home', ICON.home)}${t('new', 'new', 'New game', ICON.plus)}${t('tours', 'tours', 'Tourneys', ICON.trophy)}</nav>`;
}

/** Invites: 'invited' until the friend accepts ('playing'), declines or the sender cancels. */
const isInvite = g => g.status === 'invited';
const isClosed = g => g.status === 'declined' || g.status === 'cancelled';
function myTurnState(g) {
  const seat = g.p1 === S.me ? 'p1' : g.p2 === S.me ? 'p2' : null;
  if (isInvite(g)) return seat === 'p2' ? { label: 'Invite', cls: 'turn' } : { label: 'Waiting', cls: 'wait' };
  if (g.status === 'declined') return { label: 'Declined', cls: 'done' };
  if (!g.p2) return { label: 'Waiting', cls: 'wait' };
  const MT = matchTotals(g);
  if (MT.done) return { label: MT.resigned ? 'Resigned' : 'Final', cls: 'done' };
  const P = (g.picks || {})['d' + g.deal] || {};
  if (seat && !P[seat]) return { label: 'Your turn', cls: 'turn' };
  if (seat && P[seat] && !P[seat === 'p1' ? 'p2' : 'p1']) return { label: 'Their turn', cls: 'wait' };
  if (P.p1 && P.p2) return { label: seat ? 'Deal ready' : 'Revealed', cls: seat ? 'turn' : 'wait' };
  return { label: 'In play', cls: 'wait' };
}

/* ---------------- home ---------------- */
function notice() {
  if (S.netState === 'off') return `<div class="note">Online play isn't set up yet (add your Firebase config in <b>firebase-config.js</b>). Practice mode works.</div>`;
  if (S.netState === 'error' && S.api) return `<div class="note">Lost connection to the game server. Reconnecting…</div>`;
  if (S.netState === 'error') return `<div class="note">Couldn't connect to the game server. Check your connection and reload. Practice mode still works.</div>`;
  if (S.netState === 'slow') return `<div class="note">Can't reach the game server yet. Games may be out of date.</div>`;
  return '';
}
function gameRow(g) {
  const seat = g.p1 === S.me ? 'p1' : 'p2', oseat = seat === 'p1' ? 'p2' : 'p1';
  const opp = g[oseat], T = matchTotals(g), st = myTurnState(g);
  const diff = T[seat] - T[oseat];
  const lm = g.lastMsg, unseen = lm && lm.uid !== S.me && lm.at > seenAt(g.id);
  const sub = !g.p2 ? 'Waiting for a friend to join'
    : isInvite(g) ? `Waiting for ${esc(want(opp))} to accept · ${esc(variantTag(g) + goalText(g.deals, g.target))}`
    : g.status === 'declined' ? `<span class="lost">Declined</span> · ${esc(want(opp))} said no`
    : T.done ? endLine(g, T, seat)
    : st.cls === 'turn' ? `<span class="turn">${st.label}</span>`
    : lm ? esc((lm.uid === S.me ? 'You: ' : '') + lm.text)
    : st.label;
  const tag = g.p2 && !isInvite(g) && !isClosed(g) ? `<span class="tag ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '+' : diff < 0 ? '−' : ''}${fmt(Math.abs(diff))}</span>` : '';
  const row = `<button class="grow-row" data-act="open" data-id="${esc(g.id)}">
    ${avatar(opp, 'lg')}
    <div class="gi"><div class="t">${opp ? nm(opp, esc(want(opp))) : 'Invite link'}</div><div class="s ${unseen ? 'unread' : ''}">${g.tid ? esc(g.tname || 'Tournament') + ' · ' : ''}${isInvite(g) ? '' : esc(variantTag(g))}${sub}</div></div>
    <div class="gr">${tag}<div class="ago">${ago(g.updatedAt || g.createdAt)}</div></div>
  </button>`;
  // Drag a row left: live matches show Resign, sent invites Cancel, archived ones Delete.
  if (!g.p2) return row;
  const [act, icon, label] = isInvite(g) ? ['cancelinv', ICON.x, 'Cancel'] : T.done || isClosed(g) ? ['delgame', ICON.trash, 'Delete'] : ['resign', ICON.flag, 'Resign'];
  return swipeWrap(g.id, row, act, icon, label, act !== 'resign');
}
function swipeWrap(id, row, act, icon, label, dark) {
  const open = S.swipeOpen === id;
  return `<div class="swipe${open ? ' open' : ''}${dark ? ' del' : ''}" data-id="${esc(id)}">
    <button class="sact" data-act="${act}" data-id="${esc(id)}" ${open ? '' : 'tabindex="-1" aria-hidden="true"'}>${icon}<span>${label}</span></button>
    ${row}
  </div>`;
}
/** An invite someone sent you: Accept or Decline right in the list (or drag left to decline). */
function inviteRow(g) {
  const id = esc(g.id);
  const row = `<div class="grow-row inv">
    ${avatar(g.p1, 'lg')}
    <div class="gi"><div class="t">${nm(g.p1, esc(want(g.p1)))}</div><div class="s">${esc(variantTag(g) + goalText(g.deals, g.target))} · ${ago(g.createdAt)}</div></div>
    <div class="ibtns">
      <button class="ibtn no" data-act="decline" data-id="${id}" aria-label="Decline ${esc(want(g.p1))}'s invite">${ICON.x}</button>
      <button class="ibtn yes" data-act="accept" data-id="${id}" aria-label="Accept ${esc(want(g.p1))}'s invite">${ICON.check}</button>
    </div>
  </div>`;
  return swipeWrap(g.id, row, 'decline', ICON.x, 'Decline', true);
}

/* Drag a game row left to reveal Resign. Vertical drags still scroll the list. */
const SWIPE_W = 96;
let drag = null;
function closeSwipe(except) {
  for (const el of app.querySelectorAll('.swipe.open')) {
    if (el === except) continue;
    el.classList.remove('open');
    const b = el.querySelector('.sact'); b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
  }
  if (!except) S.swipeOpen = null;
}
function setSwipe(el, open) {
  el.classList.toggle('open', open);
  const b = el.querySelector('.sact');
  b.tabIndex = open ? 0 : -1;
  if (open) b.removeAttribute('aria-hidden'); else b.setAttribute('aria-hidden', 'true');
  S.swipeOpen = open ? el.dataset.id : null;
}
app.addEventListener('pointerdown', e => {
  if (e.button || drag) return;
  const sw = e.target.closest('.swipe');
  if (!sw || e.target.closest('.sact')) return;
  const row = sw.querySelector('.grow-row');
  drag = { sw, row, id: e.pointerId, x: e.clientX, y: e.clientY, base: sw.classList.contains('open') ? -SWIPE_W : 0, dx: 0, mode: null, v: 0, t: e.timeStamp, lx: e.clientX };
});
app.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.mode) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    drag.mode = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (drag.mode === 'y') return;
    S.swiping = true;
    closeSwipe(drag.sw);
    drag.sw.classList.add('dragging');
    try { drag.sw.setPointerCapture(e.pointerId); } catch {}
  }
  if (drag.mode !== 'x') return;
  let x = drag.base + dx;
  if (x > 0) x = 0;
  if (x < -SWIPE_W) x = -SWIPE_W - (-SWIPE_W - x) / 4; // rubber band past the button
  const dt = e.timeStamp - drag.t;
  if (dt > 0) { drag.v = (e.clientX - drag.lx) / dt; drag.t = e.timeStamp; drag.lx = e.clientX; }
  drag.dx = x;
  drag.row.style.transform = `translateX(${x}px)`;
});
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (d.mode !== 'x') return;
  d.sw.classList.remove('dragging');
  d.row.style.transform = '';
  // A quick flick, or dragging past halfway, decides open or closed.
  const flick = Math.abs(d.v) > 0.5 && Math.abs(d.dx - d.base) > 16;
  const open = e.type === 'pointercancel' ? d.base !== 0 : flick ? d.v < 0 : d.dx < -SWIPE_W / 2;
  setSwipe(d.sw, open);
  if (open) buzz(8);
  d.sw.dataset.dragged = '1'; // swallow the click that follows a drag
  setTimeout(() => { delete d.sw.dataset.dragged; }, 0);
  S.swiping = false;
  if (S.renderLater) { S.renderLater = false; render(); }
}
app.addEventListener('pointerup', endDrag);
app.addEventListener('pointercancel', endDrag);

/* Swipe the game screen sideways to look at earlier deals (right) and come back (left). */
let gdrag = null, gswallow = false;
app.addEventListener('pointerdown', e => {
  if (e.button || drag || gdrag) return;
  const tb = e.target.closest('.table');
  if (!tb || e.target.closest('.tbar, .gmenu, .endm, .jumpnow')) return;
  gdrag = { tb, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, mode: null, v: 0, t: e.timeStamp, lx: e.clientX, k: +tb.dataset.k, live: +tb.dataset.live };
});
app.addEventListener('pointermove', e => {
  const d = gdrag;
  if (!d || e.pointerId !== d.id) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (!d.mode) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    d.mode = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
    if (d.mode === 'y') return;
    S.swiping = true;
    d.tb.classList.add('gdrag');
    try { d.tb.setPointerCapture(e.pointerId); } catch {}
  }
  if (d.mode !== 'x') return;
  const can = dx > 0 ? d.k > 1 : d.k < d.live; // is there a deal that way?
  d.dx = can ? dx : dx / 4; // rubber band at either end
  const dt = e.timeStamp - d.t;
  if (dt > 0) { d.v = (e.clientX - d.lx) / dt; d.t = e.timeStamp; d.lx = e.clientX; }
  d.tb.style.setProperty('--gdx', d.dx + 'px');
});
function endDealSwipe(e) {
  const d = gdrag;
  if (!d || e.pointerId !== d.id) return;
  gdrag = null;
  if (d.mode !== 'x') return;
  gswallow = true; setTimeout(() => { gswallow = false; }, 0);
  S.swiping = false; S.renderLater = false;
  const back = d.dx > 0;
  const go = e.type !== 'pointercancel' && (back ? d.k > 1 : d.k < d.live) &&
    (Math.abs(d.dx) > Math.min(90, innerWidth * 0.25) || (Math.abs(d.v) > 0.45 && Math.abs(d.dx) > 24 && (d.v > 0) === back));
  if (!go) { // not far enough: spring back
    d.tb.classList.add('gsnap'); d.tb.classList.remove('gdrag'); d.tb.style.setProperty('--gdx', '0px');
    setTimeout(() => render(), 200);
    return;
  }
  const k = back ? d.k - 1 : d.k + 1;
  S.peek = k < d.live ? { id: d.tb.dataset.gid, k } : null;
  S.slideFrom = back ? 'left' : 'right';
  buzz(6);
  render();
}
app.addEventListener('pointerup', endDealSwipe);
app.addEventListener('pointercancel', endDealSwipe);
/** One line for a finished match in the games list, e.g. "You won · 5 hands played". */
function endLine(g, T, seat) {
  const them = want(g[seat === 'p1' ? 'p2' : 'p1']);
  const who = T.winner === 'draw' ? 'Draw' : T.winner === seat ? 'You won' : `${esc(them)} won`;
  const how = T.resigned ? (T.resigned === seat ? 'you resigned' : `${esc(them)} resigned`) : esc(endReason(g, T));
  return `<span class="${T.winner === seat ? 'won' : T.winner === 'draw' ? 'drew' : 'lost'}">${who}</span> · ${how}`;
}
/** Why a match ended (not counting resigns). */
function endReason(g, T) {
  if (g.target > 0 && Math.max(T.p1, T.p2) >= g.target) return `first to ${g.target} point${g.target === 1 ? "" : "s"}`;
  return `${T.hist.length} hand${T.hist.length === 1 ? '' : 's'} played`;
}
function renderHome() {
  const gear = `<button class="iconbtn" data-act="go" data-to="settings" aria-label="Settings">${ICON.gear}</button>`;
  if (needsSetup()) return topBar('Flops') + renderSetup();
  const palette = `<button class="iconbtn" data-act="go" data-to="look" aria-label="Customise">${ICON.palette}</button>`;
  const trophy = isAdmin() ? `<button class="iconbtn dotted" data-act="go" data-to="challenge" aria-label="Challenge${S.raceNew ? ', someone new has finished' : ''}">${ICON.trophy}${S.raceNew ? '<span class="redot"></span>' : ''}</button>` : '';
  const people = devMode() ? `<button class="iconbtn dotted" data-act="go" data-to="players" aria-label="Players">${ICON.people}</button>` : '';
  const rank = rankButton();
  const spy = canSpy() ? `<button class="iconbtn" data-act="go" data-to="luke" aria-label="@${SPY_HANDLE}'s games">${ICON.eye}</button>` : '';
  const head = topBar(esc(S.myName || 'Flops'), gear + people, spy + trophy + rank + palette).replace('class="topbar"', `class="topbar ${spy && trophy ? 'four' : spy || trophy ? 'three' : 'two'}"`);
  const mine = Object.values(S.games).filter(g => (g.p1 === S.me || g.p2 === S.me) && (INVITE_LINKS || g.p2));
  const turnFirst = (a, b) => (myTurnState(b).cls === 'turn') - (myTurnState(a).cls === 'turn') || (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
  // Invites to you sit on top; cancelled invites (and ones you declined) disappear.
  const invites = mine.filter(g => isInvite(g) && g.p2 === S.me).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const shown = mine.filter(g => !(isInvite(g) && g.p2 === S.me) && g.status !== 'cancelled' && !(g.status === 'declined' && g.p2 === S.me));
  const live = shown.filter(g => !matchTotals(g).done && !isClosed(g)).sort(turnFirst);
  const finished = shown.filter(g => g.p2 && (matchTotals(g).done || isClosed(g)) && !S.hidden[g.id]).sort(turnFirst).slice(0, 50);

  const profile = `<section class="profile">
    ${avatar(S.me || 'you', 'xl')}
    <div class="handle">${S.myHandle ? '@' + esc(S.myHandle) : 'Practice mode'}</div>
    <button class="btn go big" data-act="newgame">NEW GAME</button>
  </section>`;
  const empty = S.netState === 'loading' && S.api ? 'Loading your games…' : online() ? 'No games yet. Tap New game to play a friend.' : 'Play the practice bot from New game.';
  return `${head}${profile}${notice() ? `<div class="pad">${notice()}</div>` : ''}
    <div class="glist">
      ${invites.length ? `<div class="listhead">Game Invites (${invites.length})</div><div class="rows invs">${invites.map(inviteRow).join('')}</div>` : ''}
      <div class="listhead">Games (${live.length + (b2Row() ? 1 : 0)})</div>
      <div class="rows">${b2Row()}${live.length ? live.map(gameRow).join('') : b2Row() ? '' : `<div class="pad"><div class="empty">${empty}</div></div>`}</div>
      ${finished.length ? `<div class="listhead">Archive (${finished.length})</div><div class="rows arch">${finished.map(gameRow).join('')}</div>` : ''}
    </div>
    ${renderModal()}`;
}
/* ---------------- account: log in, sign up, verify email ---------------- */
function renderAuth() {
  if (S.auth === 'loading') return `${topBar('Flops')}<div class="pad"><div class="empty">Loading…</div></div>`;
  if (S.auth === 'verify') return `${topBar('Check your email')}
  <section class="pad stack">
    ${inviteNote(true)}
    <div><h2>Verify your email</h2><p class="muted">We sent a link to <b>${esc(S.fb.email())}</b>. Tap the link in that email, then come back here. Check your spam folder if you can't see it.</p></div>
    <button class="btn go wide" data-act="checkverify">I've verified my email</button>
    <button class="btn ghost wide" data-act="resend">Send the email again</button>
    <button class="linkbtn" data-act="logout">Use a different email</button>
  </section>`;
  const signup = S.authMode === 'signup';
  return `${topBar('Flops')}
  <section class="pad stack">
    ${inviteNote(false)}
    <div><h2>${signup ? 'Create your account' : 'Welcome back'}</h2><p class="muted">${signup ? "Sign up with your email. We'll send a link to check it's yours." : 'Log in to play your friends.'}</p></div>
    <div class="seg" role="tablist">
      <button role="tab" aria-selected="${!signup}" data-act="authmode" data-m="login">Log in</button>
      <button role="tab" aria-selected="${signup}" data-act="authmode" data-m="signup">Create account</button>
    </div>
    <form class="stack-sm" data-form="${signup ? 'signup' : 'login'}">
      <label class="field">Email<input type="email" id="email" autocomplete="email" autocapitalize="none" spellcheck="false" required></label>
      <label class="field">Password<input type="password" id="pw" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="${signup ? 8 : 1}" required></label>
      ${signup ? '<div class="small muted">At least 8 characters.</div>' : ''}
      <button class="btn go wide" type="submit">${signup ? 'Create account' : 'Log in'}</button>
    </form>
    ${signup ? '<div class="small muted center">By creating an account you agree to our <a href="privacy.html">Privacy Policy</a>.</div>' : ''}
    ${signup ? '' : '<button class="linkbtn" data-act="forgot">Forgot your password?</button>'}
    <button class="btn ghost wide" data-act="practice">Practice without an account</button>
  </section>`;
}
const AUTH_ERRORS = {
  'auth/invalid-email': "That email address doesn't look right.",
  'auth/email-already-in-use': 'There is already an account with that email. Log in instead.',
  'auth/weak-password': 'Use a longer password (at least 8 characters).',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/invalid-login-credentials': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/operation-not-allowed': 'Email sign-in is switched off in Firebase (Authentication → Sign-in method).',
};
const authErr = (e, fallback) => AUTH_ERRORS[e && e.code] || fallback;

/** Still checking your profile with the server (never mistake this for a new account). */
function renderProfileWait() {
  const msg = S.netState === 'slow' || S.netState === 'error' ? "Can't reach the game server yet. Check your connection; Flops will keep trying." : 'Loading your account…';
  return `${topBar('Flops')}<div class="pad"><div class="empty">${msg}</div></div>`;
}
function renderSetup() {
  return `<section class="pad stack">
    <div><h2>Welcome to Flops</h2><p class="muted">Pick a name and a unique @username. Friends type your username to start a game with you.</p></div>
    <form class="stack-sm" data-form="setup">
      <label class="field">Name<input type="text" id="pname" maxlength="24" placeholder="e.g. Jack" autocomplete="nickname"></label>
      <label class="field">Username<span class="at"><span>@</span><input type="text" id="phandle" maxlength="15" placeholder="e.g. jack_m" autocapitalize="none" autocorrect="off" spellcheck="false"></span></label>
      <div class="small muted">3 to 15 characters: lowercase letters, numbers or _. It can't be changed later.</div>
      <button class="btn go wide" type="submit">Let's play</button>
    </form>
    <button class="linkbtn" data-act="logout">Log out</button>
  </section>`;
}

/* ---------------- new game ---------------- */
function radio(on) { return `<span class="radio ${on ? 'on' : ''}" aria-hidden="true"></span>`; }
function playerRow(id, name, sub) {
  const on = S.ng.pick === id;
  return `<button class="grow-row pick" data-act="pick" data-id="${esc(id)}" role="radio" aria-checked="${on}">
    ${id === 'bot' ? `<span class="av lg" style="background:#f2c230" aria-hidden="true">${ICON.cards}</span>` : avatar(id, 'lg')}
    <div class="gi"><div class="t n">${nm(id, esc(name))}</div><div class="s h">${esc(sub)}</div></div>${radio(on)}</button>`;
}
function renderNew() {
  const on = online();
  const canCreate = !!S.ng.pick && (S.ng.pick === 'bot' || (on && !isB2()));
  const head = topBar('New Game',
    on ? `<button class="iconbtn" data-act="search" aria-label="Find a player by username" aria-expanded="${S.ng.searching}">${ICON.search}</button>` : '',
    `<button class="createbtn" data-act="create" ${canCreate ? '' : 'disabled'}>${S.ng.pick && S.ng.pick !== 'bot' ? 'Invite' : 'Create'}</button>`);

  // Everyone you've played, most recent first
  const seen = new Set(), recent = [];
  Object.values(S.games).filter(g => g.p2 && (g.p1 === S.me || g.p2 === S.me))
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
    .forEach(g => { const o = g.p1 === S.me ? g.p2 : g.p1; if (o && !seen.has(o)) { seen.add(o); recent.push(o); } });
  const handleOf = id => (S.handles[id] ? '@' + S.handles[id] : '');

  return `${head}
  <div class="tiles">
    <button class="tile" data-act="modal" data-m="game"><span class="ti">${ICON.cards}</span><span class="tl">${isB2() ? 'Big 2' : GAMES[S.ng.variant].name}<br><small>(${isB2() ? S.ng.b2n : 2} players)</small></span><span class="caret">${ICON.caret}</span></button>
    <button class="tile" data-act="modal" data-m="goal"><span class="ti">${ICON.flag}</span><span class="tl big">${esc(goalText(S.ng.deals, S.ng.target))}</span><span class="caret">${ICON.caret}</span></button>
  </div>
  ${notice() ? `<div class="pad">${notice()}</div>` : ''}
  ${isB2() ? `<div class="pad"><div class="empty">Big 2 is practice only for now. Online games come next.</div></div>` : ''}
  ${on && !isB2() && S.ng.searching ? `<form class="searchbar" data-form="challenge"><span class="at"><span>@</span><input type="text" id="opp" maxlength="15" placeholder="username" aria-label="Username to find" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search"></span><button class="btn sm" type="submit">Find</button></form>` : ''}
  ${!isB2() && S.ng.found && !seen.has(S.ng.found) ? `<div class="listhead">Search result</div><div class="rows">${playerRow(S.ng.found, want(S.ng.found), handleOf(S.ng.found))}</div>` : ''}
  ${on && !isB2() ? `<div class="listhead">Recently Played</div><div class="rows">${recent.length ? recent.slice(0, 10).map(id => playerRow(id, want(id), handleOf(id))).join('') : `<div class="pad"><div class="empty">No one yet. Tap 🔍 to find a friend by @username, or invite them with a link below.</div></div>`}</div>` : ''}
  <div class="listhead">Suggested Players</div>
  <div class="rows">${isB2() ? playerRow('bot', 'House bots (Practice)', `You against ${S.ng.b2n - 1} bot${S.ng.b2n > 2 ? 's' : ''}, on your phone`) : playerRow('bot', 'House bot (Practice)', 'Plays on your phone, no account needed')}</div>
  ${on && !isB2() && INVITE_LINKS ? `<div class="listhead">Invite a Friend</div><div class="rows"><button class="grow-row" data-act="invite"><span class="av lg" style="background:rgba(255,255,255,.2)" aria-hidden="true">${ICON.share}</span><div class="gi"><div class="t n">Invite with a link</div><div class="s h">Send a link by text or WhatsApp</div></div></button></div>` : ''}
  ${renderModal()}`;
}
/** Pop-ups for the new game flow: choose the game type, or set the goal. */
function renderModal() {
  const m = S.ng.modal;
  if (m === 'game') return `<div class="modal" data-act="modal" data-m="">
    <div class="mcard" role="dialog" aria-label="Select game">
      <div class="mhead"><button class="iconbtn" data-act="modal" data-m="" aria-label="Close">${ICON.x}</button><h2>Select Game</h2><span></span></div>
      <div class="shead">Games</div>
      ${Object.entries(GAMES).map(([v, gm]) => { const on = !isB2() && variantOf({ variant: S.ng.variant }) === v; return `<button class="grow-row pick" data-act="variant" data-v="${v}" role="radio" aria-checked="${on}"><span class="av lg ${gm.cls || ''}" ${gm.color ? `style="background:${gm.color}"` : ''} aria-hidden="true">${v === 'jokers' ? '<span class="jkicon">★</span>' : v === 'fog' ? FOG_ICON : v === 'royal' ? ROYAL_ICON : ICON.cards}</span><div class="gi"><div class="t n">${gm.name}</div><div class="s h">${gm.sub}</div></div>${radio(on)}</button>`; }).join('')}
      ${devMode() ? `<button class="grow-row pick" data-act="variant" data-v="big2" role="radio" aria-checked="${isB2()}"><span class="av lg" style="background:#e8365d" aria-hidden="true">${BIG2_ICON}</span><div class="gi"><div class="t n">Big 2 <span class="devtag">DEV</span></div><div class="s h">Shed your cards · 2s are high</div></div>${radio(isB2())}</button>
      ${isB2() ? `<div class="b2n" role="radiogroup" aria-label="Players">${[2, 3, 4].map(n => `<button class="${S.ng.b2n === n ? 'on' : ''}" data-act="b2n" data-n="${n}" role="radio" aria-checked="${S.ng.b2n === n}">${n} players</button>`).join('')}</div>` : ''}`
      : `<div class="shead">Coming soon</div>
      <div class="grow-row soon" aria-label="Big 2, coming soon"><span class="av lg" style="background:#e8365d" aria-hidden="true">${BIG2_ICON}</span><div class="gi"><div class="t n">Big 2</div><div class="s h">Shed your cards · 2s are high</div></div></div>`}
      <div class="mfoot"><button class="btn go wide big" data-act="gamecontinue">CONTINUE ›</button></div>
    </div></div>`;
  if (m === 'goal') {
    const hi = Math.max(0, HANDS.indexOf(S.ng.deals)), pi = Math.max(0, POINTS.indexOf(S.ng.target));
    return `<div class="modal" data-act="goalok">
    <div class="goal" role="dialog" aria-label="Set a goal">
      <button class="gclose" data-act="goalok" aria-label="Close">${ICON.x}</button>
      <h2>SET A GOAL</h2>
      <p id="gtext">${goalSentence(S.ng.deals, S.ng.target)}</p>
      <div class="gnums"><div class="gh"><b id="ghands">${S.ng.deals || '∞'}</b><span>Hands</span></div><div class="gp"><b id="gpoints">${S.ng.target || '∞'}</b><span>Points</span></div></div>
      <div class="gsliders">
        <input type="range" class="vrange h" id="rhands" min="0" max="${HANDS.length - 1}" value="${hi}" aria-label="Number of hands">
        <input type="range" class="vrange p" id="rpoints" min="0" max="${POINTS.length - 1}" value="${pi}" aria-label="Points to win">
      </div>
      <button class="btn go okbtn" data-act="goalok">OK</button>
    </div></div>`;
  }
  return '';
}
function goalSentence(deals, target) {
  if (!deals && !target) return 'No limit. Play as many hands as you like.';
  const h = deals ? `after <b class="ch">${deals} hand${deals > 1 ? 's' : ''}</b>` : '';
  const p = target ? `when someone reaches <b class="cp">${target} points</b>` : '';
  return 'A winner is determined ' + [h, p].filter(Boolean).join(' or ') + '.';
}

/* ---------------- tourneys ---------------- */
function renderTours() {
  const on = online();
  const tours = Object.values(S.tours).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return `${topBar('Tourneys')}
  <div class="pad stack">
    ${notice()}
    <section class="panel">
      <label class="field" for="tname">Tournament name<input type="text" id="tname" maxlength="40" placeholder="Friday Flops"></label>
      <label class="field" for="deals">Deals per match
        <select id="deals"><option value="1">1 deal</option><option value="3">3 deals</option><option value="5">5 deals</option><option value="9">9 deals</option></select>
      </label>
      <button class="btn go" data-act="newtour" ${on ? '' : 'disabled'}>Create tournament</button>
      <div class="small muted">Round robin: everyone plays everyone once.</div>
    </section>
  </div>
  <div class="listhead">Tournaments (${tours.length})</div>
  <div class="rows">${tours.length ? tours.map(t => `<button class="grow-row" data-act="opentour" data-id="${esc(t.id)}">${avatar(t.host, 'lg')}<div class="gi"><div class="t">${esc(t.name)}</div><div class="s">Hosted by ${nm(t.host, esc(want(t.host)))} · ${t.deals} deals per match</div></div><div class="gr"><span class="pill ${t.status === 'open' ? 'turn' : 'wait'}">${t.status === 'open' ? 'Sign-ups' : 'Running'}</span></div></button>`).join('') : '<div class="pad"><div class="empty">No tournaments yet.</div></div>'}</div>`;
}

/* ---------------- settings ---------------- */
function renderSettings() {
  const close = `<button class="iconbtn" data-act="go" data-to="" aria-label="Close settings">${ICON.x}</button>`;
  const tog = (k, label, note = '') => `<div class="srow"><div class="grow"><div>${label}</div>${note ? `<div class="small muted">${note}</div>` : ''}</div><button class="switch" role="switch" aria-checked="${!!prefs[k]}" aria-label="${label}" data-act="pref" data-k="${k}"><span></span></button></div>`;
  const acct = online();
  const nameRow = S.editing === 'name'
    ? `<form class="srow" data-form="rename"><input type="text" id="pname" maxlength="24" aria-label="Your name" autocomplete="nickname"><button class="btn sm" type="submit">Save</button><button class="btn ghost sm" type="button" data-act="canceledit">Cancel</button></form>`
    : `<button class="srow link" data-act="editname"><span class="grow">Name</span><span class="muted">${esc(S.myName)}</span>${ICON.chev}</button>`;
  return `${topBar('Settings', close)}
  <div class="settings">
    ${acct ? `<div class="shead">Account</div>${nameRow}<div class="srow"><span class="grow">Username</span><span class="muted">@${esc(S.myHandle)}</span></div><div class="srow"><span class="grow">Email</span><span class="muted ellip">${esc(S.fb.email())}</span></div>` : ''}
    <div class="shead">Options</div>
    ${tog('vibrate', 'Vibration', navigator.vibrate ? '' : "This browser can't vibrate")}
    ${tog('sound', 'Sound effects')}
    ${tog('fourColor', 'Four-color deck', 'Each suit gets its own colour')}
    <div class="shead">Help</div>
    <button class="srow link" data-act="go" data-to="rules"><span class="grow">How to play</span>${ICON.chev}</button>
    <a class="srow link" href="privacy.html"><span class="grow">Privacy policy</span>${ICON.chev}</a>
    <div class="srow"><div class="grow"><div>Fair dealing</div><div class="small muted">Every deal is shuffled from a random seed created when the match starts. No real money is involved and nothing can be cashed out.</div></div></div>
    <div class="shead">Other</div>
    ${AUTOSPLIT_USERS.includes(S.myHandle) ? tog('devMode', 'Developer mode', 'Places the best split for you at the start of each deal in Flops and Royal Flops. Nothing is locked in until you tap SET. Also adds the Players button next to Settings.') : ''}
    <div class="srow"><span class="grow">Version ${VERSION}</span></div>
    ${S.fb && S.auth === 'in' ? `<button class="srow link" data-act="logout"><span class="grow">Log out</span>${ICON.chev}</button>` : ''}
    ${acct ? (S.editing === 'delete'
      ? `<form class="srow col" data-form="delacct"><div class="small">Deleting removes your name, @${esc(S.myHandle)} and your login for good. Games you played stay in your opponents' lists. Type your password to confirm.</div><input type="password" id="pwdel" autocomplete="current-password" aria-label="Password" required><span class="row"><button class="btn sm danger" type="submit">Delete my account</button><button class="btn ghost sm" type="button" data-act="canceledit">Cancel</button></span></form>`
      : `<button class="srow link danger" data-act="delacct"><span class="grow">Delete account</span>${ICON.chev}</button>`) : ''}
  </div>`;
}

/* ---------------- customise: background and card back ---------------- */
const LOOK_KEY = 'flops-look';
const look = Object.assign({}, DEFAULT_LOOK, readJSON(LOOK_KEY) || {});
if (!BGS[look.bg]) look.bg = DEFAULT_LOOK.bg;
if (!BACKS[look.back]) look.back = DEFAULT_LOOK.back;
const LOOK_KINDS = { bg: { items: BGS, title: 'Background', route: 'look-bg' }, back: { items: BACKS, title: 'Card back', route: 'look-back' } };
/** Colours for one background, as CSS variables. */
const shade = (c, mix, pct) => `color-mix(in srgb, ${c} ${100 - pct}%, ${mix} ${pct}%)`;
const bgVars = b => `--sea:${b.bg};--navy:${b.bar};--slot:${b.slot};--slot-edge:${b.edge};--go:${b.go}` + (b.base
  ? `;--row:${shade(b.base, '#fff', 14)};--row-arch:${shade(b.base, '#fff', 7)};--row-hi:${shade(b.base, '#fff', 24)};--panel:${shade(b.base, '#000', 6)};--deep:${shade(b.base, '#000', 38)}`
  : '');
/** Testers (by @username) have every background and card back, without the achievements. */
const owns = id => TESTERS.includes(S.myHandle) || isUnlocked(id, S.ach);
/** The look to show. A locked choice (e.g. saved on this phone by another account) falls back to the default.
    While a logged-in player's counters are still loading, trust the saved choice so the screen doesn't flicker. */
const shownLook = kind => {
  const noAccount = S.netState === 'off' || S.netState === 'error' || S.auth === 'out' || S.auth === 'verify';
  return owns(look[kind]) || (!S.ach && !noAccount) ? look[kind] : DEFAULT_LOOK[kind];
};
function applyLook() {
  const b = BGS[shownLook('bg')], k = BACKS[shownLook('back')];
  let el = document.getElementById('look-css');
  if (!el) { el = document.createElement('style'); el.id = 'look-css'; document.head.appendChild(el); }
  el.textContent = `:root{${bgVars(b)};--back:${k.img}}`;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = b.bar;
}
function saveLook() {
  try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch {}
  applyLook();
  if (online()) S.api.setLook({ ...look }).catch(err => console.warn('Look not saved', err));
}
/** A look saved on your profile (from another phone) replaces this phone's. */
function takeLook(l) {
  if (!l) return;
  let changed = false;
  for (const k of ['bg', 'back']) if (l[k] && LOOK_KINDS[k].items[l[k]] && look[k] !== l[k]) { look[k] = l[k]; changed = true; }
  if (changed) { try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch {} applyLook(); }
}
const unlockedCount = kind => Object.keys(LOOK_KINDS[kind].items).filter(id => owns(id)).length;
/** A small game table in a background's colours, for the picker. */
const PREV_ROWS = [['9d', '6s', '2d', 'Qh', 'Tc'], ['6d', '5h', '7h', '9c', 'Jd'], ['4c', 'Th', 'Td', 'Js', 'Ah'], ['5d', 'Jh', '2h', 'Ks', 'Qc'], ['Kc', 'As', 'Qd', 'Qs', 'Ts']];
function tablePreview(b) {
  return `<div class="tprev" style="${esc(bgVars(b))}" aria-hidden="true">
    <div class="tp-bar"><span class="tp-pill"></span><span class="tp-t"></span><span class="tp-dots"></span></div>
    <div class="tp-rows">${PREV_ROWS.map((r, i) => `<div class="tp-row">${r.map(c => cardHTML(c)).join('')}<span class="tp-slots ${i === 2 ? 'on' : ''}">${cardHTML(null)}${cardHTML(null)}</span></div>`).join('')}</div>
    <div class="tp-foot"><span class="tp-go">SET</span></div>
  </div>`;
}
function backPreview(k) {
  const card = cls => `<div class="card back${cls}" style="${esc('--back:' + k.img)}"></div>`;
  return `<div class="bprev" aria-hidden="true">${card(' big')}<div class="bfan">${[1, 2, 3, 4, 5].map(() => card('')).join('')}</div></div>`;
}
function renderLook() {
  const row = (kind, thumb) => {
    const L = LOOK_KINDS[kind], n = Object.keys(L.items).length;
    return `<button class="grow-row lrow" data-act="go" data-to="${L.route}">${thumb}<div class="gi"><div class="t n">${L.title}</div><div class="s h">${esc(L.items[look[kind]].name)} · ${unlockedCount(kind)} of ${n} unlocked</div></div>${ICON.chev}</button>`;
  };
  return `${backBar('Customise')}
  <div class="rows">
    ${row('bg', `<span class="lthumb bgthumb" style="${esc(bgVars(BGS[look.bg]))}">${cardHTML('Ah')}${cardHTML(null)}</span>`)}
    ${row('back', `<span class="lthumb card back"></span>`)}
  </div>
  <p class="lnote small muted">Unlock more by playing real players. Games against the practice bot don't count.</p>`;
}
function lookIndex(kind) {
  const ids = Object.keys(LOOK_KINDS[kind].items), n = ids.length;
  if (S.lookIx == null) S.lookIx = Math.max(0, ids.indexOf(look[kind]));
  S.lookIx = ((S.lookIx % n) + n) % n;
  return { ids, i: S.lookIx, id: ids[S.lookIx] };
}
function renderPicker(kind) {
  const L = LOOK_KINDS[kind], { ids, i, id } = lookIndex(kind), item = L.items[id];
  const open = owns(id), using = look[kind] === id;
  const preview = kind === 'bg' ? tablePreview(item) : backPreview(item);
  const slide = S.lookSlide ? ' slidein-' + S.lookSlide : ''; S.lookSlide = null;
  let foot;
  if (open) foot = `<div class="ltag">${using ? 'In use' : 'Unlocked'}</div><button class="btn go big" data-act="lookuse" ${using ? 'disabled' : ''}>${using ? 'IN USE' : 'USE THIS'}</button>`;
  else {
    const p = progress(id, S.ach);
    foot = `<div class="lgoal">${esc(p.text)}</div>
      <div class="lbar" role="progressbar" aria-valuemin="0" aria-valuemax="${p.need}" aria-valuenow="${p.have}" aria-label="${esc(p.text)}"><b style="width:${(100 * p.have / p.need).toFixed(1)}%"></b></div>
      <div class="lprog num">${online() ? esc(p.label) : 'Log in and play real players to unlock'}</div>
      <button class="btn go big" disabled>${ICON.lock} LOCKED</button>`;
  }
  return `${backBar(L.title)}
  <div class="picker">
    <div class="lstage">
      <button class="parrow" data-act="lookstep" data-d="-1" aria-label="Previous">${ICON.back}</button>
      <div class="lshow ${open ? '' : 'locked'}${slide}">${preview}${open ? '' : `<div class="lpad">${ICON.lock}</div>`}</div>
      <button class="parrow next" data-act="lookstep" data-d="1" aria-label="Next">${ICON.back}</button>
    </div>
    <h2 class="lname">${esc(item.name)}</h2>
    <div class="ldots">${ids.map((x, j) => `<button class="${j === i ? 'on' : ''}" data-act="lookdot" data-i="${j}" aria-label="${esc(L.items[x].name)}${owns(x) ? '' : ', locked'}" ${j === i ? 'aria-current="true"' : ''}></button>`).join('')}</div>
    <div class="lfoot">${foot}</div>
  </div>`;
}
// Swipe left or right on the preview to browse.
let lswipe = null;
app.addEventListener('pointerdown', e => { if (e.target.closest('.lshow')) lswipe = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
app.addEventListener('pointerup', e => {
  if (!lswipe || lswipe.id !== e.pointerId) return;
  const dx = e.clientX - lswipe.x, dy = e.clientY - lswipe.y; lswipe = null;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { S.lookIx += dx < 0 ? 1 : -1; S.lookSlide = dx < 0 ? 'right' : 'left'; buzz(6); render(); }
});
app.addEventListener('pointercancel', () => (lswipe = null));

/* ---------------- achievements: counted from your matches against real players ---------------- */
let achTimer = null, achBusy = false;
function scheduleAch() {
  if (!S.api || !S.ach || !S.myHandle) return;
  clearTimeout(achTimer); achTimer = setTimeout(runAch, 1200);
}
async function runAch() {
  if (achBusy) return scheduleAch();
  const games = Object.values(S.games);
  if (!countAch(S.ach, games, S.me)) return; // nothing new to count
  achBusy = true;
  const before = S.ach;
  try {
    const saved = await S.api.updateAch(cur => (cur ? countAch(cur, games, S.me) : null));
    if (saved) { S.ach = saved; announceUnlocks(before, saved); render(); }
  } catch (err) { console.warn('Achievements not saved yet', err); }
  finally { achBusy = false; }
}
/** Start everyone's counters at zero the first time this version runs on their account. */
async function initAch() {
  try {
    const saved = await S.api.updateAch(cur => (cur ? null : newAch(Date.now())));
    if (saved) { S.ach = saved; applyLook(); scheduleAch(); render(); }
  } catch (err) { console.warn('Achievements not started yet', err); setTimeout(() => S.api && !S.ach && initAch(), 15000); }
}
/* ---------------- the challenge: first to unlock all 7 (private screen for ADMINS) ---------------- */
const isAdmin = () => ADMINS.includes(S.myHandle);
const SEEN_KEY = 'flops-challenge-seen';
const finishers = () => (S.race || []).filter(r => r.at).sort((a, b) => a.at - b.at);
const when = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Everyone's progress. announce: pop up any finishers you haven't seen yet. */
async function loadRace(announce) {
  if (!S.api || !isAdmin() || loadRace.busy) return;
  loadRace.busy = true;
  try {
    const m = await S.api.racers();
    S.race = Object.entries(m).filter(([, p]) => p && p.ach && p.username)
      .map(([uid, p]) => ({ uid, name: p.name || '', handle: p.username, ach: p.ach, n: doneCount(p.ach), at: p.ach.allAt || 0, wins: p.wins || 0 }));
    S.race.forEach(r => { if (r.uid !== S.me) { S.names[r.uid] = r.name; S.handles[r.uid] = r.handle; S.wins[r.uid] = r.wins; winsAt.set(r.uid, Date.now()); } });
    let seen = []; try { seen = JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch {}
    const fresh = finishers().filter(r => !seen.includes(r.uid));
    S.raceNew = fresh.length > 0;
    if (announce && fresh.length) { toast(`🏁 ${fresh.map(r => r.name || '@' + r.handle).join(' and ')} finished all 7 achievements!`); fx.win(); }
    if (S.route.view === 'challenge') { S.raceNew = false; try { localStorage.setItem(SEEN_KEY, JSON.stringify(finishers().map(r => r.uid))); } catch {} }
  } catch (err) { console.warn('Challenge not loaded', err); if (!S.race) S.race = 'error'; }
  finally { loadRace.busy = false; }
  render();
}
const pdots = n => `<span class="pdots" aria-hidden="true">${Object.keys(GOALS).map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
function renderChallenge() {
  const total = Object.keys(GOALS).length;
  if (!Array.isArray(S.race)) return `${backBar('Challenge')}<div class="empty">${S.race === 'error' ? "Couldn't load the players. Check your connection and try again." : 'Loading the players…'}</div>`;
  const fin = finishers(), top = fin.slice(0, 3);
  const pod = (r, place, h) => r
    ? `<button class="pod" data-act="go" data-to="c-${esc(r.uid)}">${avatar(r.uid, 'lg')}<span class="nmx">${nm(r.uid, esc(r.name || '@' + r.handle))}${place === 1 ? ' 👑' : ''}</span><span class="dt">${esc(when(r.at))}</span><span class="blk p${place}" style="height:${h}px">${place}</span></button>`
    : `<div class="pod empty-pod"><span class="av lg" style="background:rgba(255,255,255,.15)">?</span><span class="nmx">Nobody yet</span><span class="dt">&nbsp;</span><span class="blk p${place}" style="height:${h}px">${place}</span></div>`;
  const rest = (S.race || []).filter(r => !top.includes(r))
    .sort((a, b) => (b.at ? 1 : 0) - (a.at ? 1 : 0) || (a.at - b.at) || b.n - a.n || a.name.localeCompare(b.name));
  const row = r => `<button class="grow-row" data-act="go" data-to="c-${esc(r.uid)}">${avatar(r.uid, 'lg')}<div class="gi"><div class="t">${nm(r.uid, esc(r.name || '@' + r.handle))}</div>${pdots(r.n)}</div><div class="gr"><div class="prog">${r.at ? '🏆 #' + (fin.indexOf(r) + 1) : r.n + '/' + total}</div></div></button>`;
  return `${backBar('Challenge')}
  <div class="podium">${pod(top[1], 2, 70)}${pod(top[0], 1, 100)}${pod(top[2], 3, 50)}</div>
  ${rest.length ? `<div class="listhead">Still going</div><div class="rows">${rest.map(row).join('')}</div>` : ''}
  <p class="lnote small muted">First to unlock all ${total} wins a custom badge. Only you can see this screen. Tap a player to check their games.</p>`;
}
const unitOf = (id, have) => { const u = GOALS[id].unit; return u ? ' ' + (have === 1 && u.endsWith('s') ? u.slice(0, -1) : u) : ''; };
function renderRacer(uid) {
  const r = Array.isArray(S.race) && S.race.find(x => x.uid === uid);
  if (!r) return `${backBar()}<div class="empty">${Array.isArray(S.race) ? 'Player not found.' : 'Loading…'}</div>`;
  const total = Object.keys(GOALS).length, ck = S.checks[uid], A = ck && ck.A ? ck.A : r.ach;
  let verdict;
  if (ck === 'loading') verdict = `<div class="verdict wait">Counting their games…</div>`;
  else if (ck === 'error') verdict = `<div class="verdict no">✕<div>Couldn't load their games<small>Check your connection and try again</small></div></div>`;
  else if (ck) {
    const n = doneCount(ck.A), games = `Counted again from ${ck.games} game${ck.games === 1 ? '' : 's'}`;
    verdict = r.at
      ? (allDone(ck.A) ? `<div class="verdict ok">✓<div>Checked: all ${total} earned<small>${games}${ck.A.allAt ? ' · finished ' + esc(when(ck.A.allAt)) : ''}</small></div></div>`
        : `<div class="verdict no">✕<div>Doesn't add up: ${total - n} not earned<small>${games}</small></div></div>`)
      : `<div class="verdict info">${n} of ${total} so far<small>${games}</small></div>`;
  }
  const rows = Object.keys(GOALS).map(id => {
    const g = GOALS[id], have = g.have(A), ok = have >= g.need;
    return `<div class="chk"><span class="ic ${ok ? 'ok' : ck && ck.A ? 'no bad' : 'no'}">${ok ? '✓' : '✕'}</span><div class="g"><b>${esc((BGS[id] || BACKS[id]).name)}</b><span>${esc(g.text)}</span></div><div class="n">${have}${unitOf(id, have)}<small>needs ${g.need}</small></div></div>`;
  }).join('');
  return `${backBar(esc(r.name || '@' + r.handle))}
  <div class="phead">${avatar(uid, 'xl')}<h2>${nm(uid, esc(r.name || '@' + r.handle))}</h2><div class="h">@${esc(r.handle)} · ${r.at ? 'finished ' + esc(when(r.at)) : r.n + ' of ' + total + ' so far'}</div></div>
  ${verdict || `<div class="cbtn"><button class="btn go wide" data-act="rcheck" data-id="${esc(uid)}" ${online() ? '' : 'disabled'}>CHECK THEIR GAMES</button></div>`}
  <div class="cpanel"><div class="eyebrow">${ck && ck.A ? 'Counted from their games' : 'Saved by their phone'}</div>${rows}</div>`;
}
/** Count a player's achievements again from their actual games, so faked counters show up. */
async function checkRacer(uid) {
  const r = Array.isArray(S.race) && S.race.find(x => x.uid === uid);
  if (!r || !S.api) return;
  S.checks[uid] = 'loading'; render();
  try {
    const games = Object.values(await S.api.gamesOf(uid));
    const fresh = newAch(r.ach.since || 0);
    const counted = games.filter(g => !g.local && g.p1 && g.p2 && (g.createdAt || 0) >= fresh.since && !['invited', 'declined', 'cancelled', 'waiting'].includes(g.status)).length;
    S.checks[uid] = { A: countAch(fresh, games, uid) || fresh, games: counted };
  } catch (err) { console.warn('Check failed', err); S.checks[uid] = 'error'; }
  render();
}

/* ---------------- @lukestrong's games: every match he's played or is playing, with scores and accuracy (only @jack) ---------------- */
const SPY_HANDLE = 'lukestrong';
const canSpy = () => S.myHandle === 'jack';
/** Luke's seat in one of his games, when you're not in it yourself. */
const spySeat = g => (canSpy() && S.spy && S.spy.uid && S.spy.games && S.spy.games[g.id] && g.p1 !== S.me && g.p2 !== S.me ? (g.p1 === S.spy.uid ? 'p1' : 'p2') : null);
const spyReview = g => !!(canSpy() && S.spy && S.spy.games && S.spy.games[g.id] && reviewable(g) && reviewCount(g) > 0);
async function loadSpy() {
  if (!S.api || !canSpy() || loadSpy.busy) return;
  loadSpy.busy = true;
  if (!S.spy || !S.spy.games) S.spy = 'loading';
  render();
  try {
    const uid = await S.api.lookupHandle(SPY_HANDLE);
    if (!uid) throw new Error('no such player');
    const all = await S.api.gamesOf(uid);
    const games = {};
    Object.values(all).forEach(g => { if (g.p1 && g.p2 && !['invited', 'declined', 'cancelled', 'waiting'].includes(g.status)) games[g.id] = g; });
    S.spy = { uid, games, at: Date.now() };
  } catch (err) { console.warn("Luke's games not loaded", err); if (!S.spy || !S.spy.games) S.spy = 'error'; }
  finally { loadSpy.busy = false; }
  render();
}
/** Accuracy is worked out one game at a time, so the screen stays smooth. */
function spyAcc(g, seat, queue) {
  if (!reviewable(g)) return '<span class="muted">–</span>';
  const total = reviewCount(g);
  if (!total) return '<span class="muted">–</span>';
  let a = S.rv[g.id];
  if (!a || a.total !== total || a.n < a.total) {
    if (!queue.started && !Object.values(S.rv).some(x => x && x.busy)) { queue.started = true; a = analysis(g); }
    return '<span class="muted">…</span>';
  }
  const f = x => (x == null ? '–' : x.toFixed(1) + '%');
  return `${f(accOf(a, seat))} <span class="muted">· ${f(accOf(a, otherSeat(seat)))}</span>`;
}
function renderSpy() {
  const reload = `<button class="iconbtn" data-act="spy-reload" aria-label="Reload">${ICON.reload}</button>`;
  const head = topBar(`@${SPY_HANDLE}`, backBtn(), reload);
  const sp = S.spy;
  if (!sp || sp === 'loading') return `${head}<div class="pad"><div class="empty">Loading their games…</div></div>`;
  if (sp === 'error') return `${head}<div class="pad"><div class="empty">Couldn't load their games. Check your connection and tap reload.</div></div>`;
  const uid = sp.uid, list = Object.values(sp.games).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  const seatIn = g => (g.p1 === uid ? 'p1' : 'p2');
  const live = list.filter(g => !matchTotals(g).done), done = list.filter(g => matchTotals(g).done);
  let w = 0, d = 0, l = 0;
  done.forEach(g => { const T = matchTotals(g), st = seatIn(g); if (T.winner === 'draw') d++; else if (T.winner === st) w++; else l++; });
  const queue = {};
  const row = g => {
    const st = seatIn(g), os = otherSeat(st), opp = g[os], T = matchTotals(g);
    const name = want(opp);
    const result = T.done
      ? (T.winner === 'draw' ? '<span class="drew">Draw</span>' : T.winner === st ? '<span class="won">Won</span>' : '<span class="lost">Lost</span>') + ' · ' + (T.resigned ? (T.resigned === st ? 'he resigned' : `${esc(name)} resigned`) : esc(endReason(g, T)))
      : `<span class="turn">Playing</span> · ${esc(dealLabel(g, g.deal || 1))}`;
    const tap = spyReview(g) ? `data-act="go" data-to="r-${esc(g.id)}"` : '';
    return `<button class="grow-row spyrow" ${tap}>
      ${avatar(opp, 'lg')}
      <div class="gi"><div class="t">vs ${nm(opp, esc(name))}</div><div class="s">${esc(variantTag(g))}${result}</div><div class="s spyacc">Accuracy ${spyAcc(g, st, queue)}</div></div>
      <div class="gr"><div class="spysc num">${fmt(T[st])}<span>–</span>${fmt(T[os])}</div><div class="ago">${ago(g.updatedAt || g.createdAt)}</div></div>
    </button>`;
  };
  return `${head}
  <div class="phead">${avatar(uid, 'xl')}<h2>${nm(uid, esc(want(uid)))}</h2><div class="h">${list.length} match${list.length === 1 ? '' : 'es'} · ${w} won · ${d} drawn · ${l} lost</div></div>
  <p class="lnote small muted">Scores read Luke first. Accuracy is Luke's, then his opponent's. Tap a match for the hand-by-hand review.</p>
  <div class="listhead">Playing now (${live.length})</div>
  <div class="rows">${live.length ? live.map(row).join('') : '<div class="pad"><div class="empty">No matches running.</div></div>'}</div>
  <div class="listhead">Finished (${done.length})</div>
  <div class="rows">${done.length ? done.map(row).join('') : '<div class="pad"><div class="empty">No finished matches yet.</div></div>'}</div>`;
}

/* ---------------- Players: everyone's wins against real players (Developer mode only) ---------------- */
// Every online match is between two real players (practice games against the bot never leave the phone),
// and nobody has a match from before they made their account, so this counts every win since they joined.
const rankFor = w => { const i = rankIndex(w); return i < 0 ? '' : RANKS[i].name; };
async function loadPlayers() {
  if (!S.api || !devMode() || loadPlayers.busy) return;
  loadPlayers.busy = true;
  if (!Array.isArray(S.players)) S.players = null;
  render();
  try {
    const [profiles, games] = await Promise.all([S.api.racers(), S.api.allGames()]);
    const rows = {};
    const row = uid => rows[uid] || (rows[uid] = { uid, pl: 0, w: 0, d: 0, l: 0 });
    Object.values(games).forEach(g => {
      if (!countable(g)) return;
      const T = matchTotals(g);
      if (!T.done) return;
      [['p1', 'p2'], ['p2', 'p1']].forEach(([a, b]) => {
        const r = row(g[a]); r.pl++;
        if (T.winner === a) r.w++; else if (T.winner === b) r.l++; else r.d++;
      });
    });
    S.players = Object.values(rows).map(r => {
      const p = profiles[r.uid] || {};
      if (r.uid !== S.me) { if (p.name) S.names[r.uid] = p.name; if (p.username) S.handles[r.uid] = p.username; S.wins[r.uid] = r.w; }
      return { ...r, name: p.name || '', handle: p.username || '' };
    }).sort((x, y) => y.w - x.w || y.pl - x.pl || (x.name || x.handle).localeCompare(y.name || y.handle));
    S.playersGames = Object.keys(games).length;
  } catch (err) { console.warn('Players not loaded', err); S.players = 'error'; }
  finally { loadPlayers.busy = false; }
  render();
}
function renderPlayers() {
  const reload = `<button class="iconbtn" data-act="players-reload" aria-label="Reload">${ICON.reload}</button>`;
  if (!Array.isArray(S.players)) return `${topBar('Players', backBtn())}<div class="empty">${S.players === 'error' ? "Couldn't load the players. Check your connection and try again." : 'Counting everyone\'s matches…'}</div>`;
  const ps = S.players, matches = ps.reduce((n, r) => n + r.pl, 0) / 2;
  const row = (r, i) => `<div class="grow-row prow"><span class="pno">${i + 1}</span>${avatar(r.uid, 'lg')}<div class="gi"><div class="t">${nm(r.uid, esc(r.name || (r.handle ? '@' + r.handle : 'Unknown player')))}</div><div class="s">${r.handle ? "@" + esc(r.handle) + "<br>" : ""}${r.pl} played · ${r.w}W ${r.d}D ${r.l}L${rankFor(r.w) ? ' · ' + rankFor(r.w) : ''}</div></div><div class="gr"><div class="pw">${r.w}<small>win${r.w === 1 ? '' : 's'}</small></div></div></div>`;
  return `${topBar('Players', backBtn(), reload)}
  <p class="lnote small muted">${ps.length} player${ps.length === 1 ? '' : 's'} · ${matches} finished match${matches === 1 ? '' : 'es'}. Wins against real players since each account was made. Only Developer mode shows this.</p>
  ${ps.length ? `<div class="rows">${ps.map(row).join('')}</div>` : '<div class="empty">No finished matches yet.</div>'}`;
}

/* ---------------- ranks: badges earned by winning against real players ---------------- */
// Your wins are counted from all your finished matches (fetched in full once, then kept up to date from your live games)
// and saved on your profile as `wins`, so everyone else can show your rank badge next to your name.
let savedWins = null, winsTries = 0;
async function loadWins(profileWins) {
  if (!S.api || S.myResults || loadWins.busy) return;
  loadWins.busy = true;
  if (savedWins == null) savedWins = profileWins == null ? -1 : profileWins;
  if (profileWins != null) S.myWins = profileWins; // show the saved count while the matches load
  try {
    const games = Object.values(await S.api.gamesOf(S.me));
    S.myResults = resultsOf(games, S.me);
    countWins(true);
  } catch (err) { console.warn('Wins not counted yet', err); if (winsTries++ < 4) setTimeout(() => loadWins(), 15000 * winsTries); }
  finally { loadWins.busy = false; }
}
/** Bring your results up to date from your live games, save the count if it changed, and check for a new rank. */
function countWins(first) {
  if (!S.myResults || !S.me) return;
  Object.assign(S.myResults, resultsOf(Object.values(S.games), S.me));
  const n = Object.values(S.myResults).filter(r => r === 'w').length;
  const changed = n !== S.myWins;
  S.myWins = n;
  if (n !== savedWins) { savedWins = n; S.api.setWins(n).catch(err => { console.warn('Wins not saved yet', err); savedWins = -1; }); }
  checkRankUp();
  if (changed || first) render();
}
const RANK_KEY = () => 'flops-rank-' + S.me;
function seeRank(ix) { if (ix != null) try { localStorage.setItem(RANK_KEY(), String(ix)); } catch {} }
/** A new rank you haven't seen yet: show the pop-up once. */
function checkRankUp() {
  const ix = rankIndex(S.myWins);
  let seen = -1; try { const v = localStorage.getItem(RANK_KEY()); if (v != null) seen = +v; } catch {}
  if (ix > seen && S.rankUp !== ix) { S.rankUp = ix; fx.win(); }
  else if (ix < seen) seeRank(ix);
}
const rankSrc = id => `ranks/${id}.svg?v=1`;
const ringSvg = (pct, col) => `<svg class="rring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17.5" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="3"/><circle cx="20" cy="20" r="17.5" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(pct * 110).toFixed(1)} 200" transform="rotate(-90 20 20)"/></svg>`;
/** Home screen button: your rank badge in a ring that fills up towards the next rank. Greyed-out Bronze 1 before your first. */
function rankButton() {
  const p = rankProgress(S.myWins), r = RANKS[Math.max(0, p.ix)];
  const label = p.ix < 0 ? `Ranks: ${S.myWins} of 5 wins to Bronze 1` : `Ranks: ${r.name}, ${S.myWins} wins`;
  return `<button class="iconbtn rankbtn" data-act="go" data-to="ranks" aria-label="${label}">${ringSvg(p.pct, RING[tierOf(p.ix < 0 ? 0 : p.ix)])}<img src="${rankSrc(r.id)}" alt="" class="${p.ix < 0 ? 'grey' : ''}"></button>`;
}
// Road map positions, bottom (Bronze 1) to top (Diamond), on a 360 × 640 grid.
const ROAD = [[90, 584], [250, 549], [110, 501], [255, 445], [105, 393], [250, 340], [110, 288], [255, 236], [110, 184], [180, 82]];
function roadPath(upto) {
  let d = `M${ROAD[0][0]} ${ROAD[0][1]}`;
  for (let i = 1; i <= upto; i++) { const [x0, y0] = ROAD[i - 1], [x1, y1] = ROAD[i]; d += ` C${x0} ${(y0 + y1) / 2} ${x1} ${(y0 + y1) / 2} ${x1} ${y1}`; }
  return d;
}
function renderRanks() {
  const w = S.myWins, p = rankProgress(w), cur = p.ix;
  const r = RANKS[Math.max(0, cur)], next = RANKS[cur + 1];
  const head = `<div class="rkhead"><img src="${rankSrc(r.id)}" alt="" class="${cur < 0 ? 'grey' : ''}"><div class="rkhi"><b>${cur < 0 ? 'No rank yet' : r.name} · ${w} win${w === 1 ? '' : 's'}</b>
    <div class="rkbar"><i style="width:${(p.pct * 100).toFixed(1)}%;background:${RING[tierOf(cur < 0 ? 0 : cur)]}"></i></div>
    <small>${next ? `${next.need - w} more win${next.need - w === 1 ? '' : 's'} to ${next.name}` : 'Top rank reached'}</small></div></div>`;
  const pc = (x, y) => `left:${(x / 3.6).toFixed(2)}%;top:${(y / 6.4).toFixed(2)}%`;
  const nodes = RANKS.map((rk, i) => `<div class="rnode ${i === cur ? 'cur' : i > cur ? 'lock' : ''} ${rk.id === 'diamond' ? 'dia' : ''}" style="${pc(...ROAD[i])}"><img src="${rankSrc(rk.id)}" alt=""><b>${rk.name}</b><small>${i <= cur ? '✓ ' : ''}${rk.need} wins</small></div>`).join('');
  const you = cur < 0 ? [ROAD[0][0] + 78, ROAD[0][1] + 6] : [ROAD[cur][0], ROAD[cur][1] - 50];
  return `${backBar('Ranks')}${head}
  <div class="rkroad" role="img" aria-label="${cur < 0 ? 'No rank yet' : 'You are ' + r.name}, ${w} wins">
    <svg viewBox="0 0 360 640" aria-hidden="true"><path d="${roadPath(9)}" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="10" stroke-linecap="round" stroke-dasharray="1 16"/>${cur > 0 ? `<path d="${roadPath(cur)}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>` : ''}</svg>
    ${nodes}<span class="ryou" style="${pc(you[0], you[1])}">YOU · ${w}</span>
  </div>`;
}
function renderRankUp(ix) {
  const r = RANKS[ix];
  if (!r) return '';
  return `<div class="modal" data-act="rankok"><div class="rankup" role="dialog" aria-modal="true" aria-labelledby="rkt">
    <img src="${rankSrc(r.id)}" alt="">
    <div class="rk">Rank up!</div><h2 id="rkt">${r.name}</h2><p>You've won ${r.need} matches</p>
    <button class="btn go wide" data-act="rankok">NICE</button></div></div>`;
}

function announceUnlocks(before, after) {
  const names = Object.keys(GOALS).filter(id => !isUnlocked(id, before) && isUnlocked(id, after)).map(id => (BGS[id] || BACKS[id]).name);
  if (!names.length || TESTERS.includes(S.myHandle)) return;
  toast(`Unlocked ${names.join(' and ')}! Find it in Customise.`);
  fx.win();
}

function renderRules(full) {
  return `${full ? backBar('How to play') : ''}
  <section class="${full ? 'pad' : ''}"><div class="panel rules">
    ${full ? '' : '<h2>How Flops works</h2>'}
    <p>Two players. Each gets <b>10 hole cards</b> that only they can see. Then <b>five boards</b> of five cards each are dealt face up from the same deck, no burns.</p>
    <p>Split your 10 cards into <b>five pairs</b>, one pair per board. Each card goes on exactly one board.</p>
    <p>Like Omaha, every board's hand uses <b>exactly two</b> of your cards and <b>exactly three</b> board cards.</p>
    <p>Each board you win is <b>1 point</b>. A tied board gives each player 0.5. Win all five and you <b>scoop</b>: +2 bonus, 7 points total.</p>
    <p><b>Jokers Wild</b> is Flops with <b>two jokers</b> shuffled into the deck. A joker in your hand or on a board is wild: it automatically becomes whichever card gives you the <b>best normal poker hand</b>. It can't copy a card that's already in that hand, so there's no five of a kind; the best hand is still a royal flush.</p>
    <p><b>Royal Flops</b> is Flops with <b>royalties</b>: bonus points for big hands. A <b>full house</b> is +1, <b>four of a kind</b> +2, a <b>straight flush</b> +3 and a <b>royal flush</b> +5. You get the royalty on that board whether you win, lose or tie it, and both players get theirs. Winning the board and the scoop bonus count as usual.</p>
    <p><b>Fog of War</b> is Flops where only the <b>first three cards</b> of each board are face up. The last two stay <b>face down</b> until both players have set, then flip over and the boards are scored as normal.</p>
    <p class="muted">To play: tap a board to select it, then tap two cards from your hand. Tap a placed card to take it back. Tap SET when all five boards are filled. Hands are revealed once both players have set.</p>
  </div></section>`;
}

/* ---------------- match table ---------------- */
function seatOf(g) { return g.local ? 'p1' : g.p1 === S.me ? 'p1' : g.p2 === S.me ? 'p2' : null; }

function renderGame(g) {
  if (!g) return renderMissing('match');
  const seat = seatOf(g);
  const opp = seat === 'p2' ? 'p1' : 'p2';
  // Swiping right shows earlier deals exactly as they were revealed; the deal in play stays as you left it.
  const live = g.deal || 1;
  const peek = S.peek && S.peek.id === g.id && S.peek.k >= 1 && S.peek.k < live ? S.peek.k : 0;
  const k = peek || live;
  const Tall = matchTotals(g);
  const T = peek ? matchTotals({ ...g, deal: k, resigned: null }) : Tall; // scores as they stood after that deal
  const myTot = seat === 'p2' ? T.p2 : T.p1, opTot = seat === 'p2' ? T.p1 : T.p2;
  const themId = seat ? g[opp] : g.p2;

  if (!g.p2 && !INVITE_LINKS) return `${backBar()}<div class="pad stack"><div class="panel">
      <h2>Link not available</h2>
      <p class="muted" style="margin:0">Invite links are turned off at the moment. Ask your friend to invite you by your @username instead.</p>
      <button class="btn go wide" data-act="go" data-to="">BACK TO GAMES</button>
    </div></div>`;
  if (!g.p2) {
    const host = g.p1 === S.me;
    return `${backBar()}<div class="pad stack"><div class="panel">
      <div class="eyebrow">Invite · ${esc(variantTag(g) + goalText(g.deals, g.target))}</div>
      <h2>${host ? 'Waiting for a friend' : nm(g.p1, esc(want(g.p1))) + ' wants a game'}</h2>
      ${host ? (INVITE_LINKS ? `<p class="muted" style="margin:0">Send this game's invite link to a friend. When they open it and tap Join, the game starts.</p>
        <button class="btn go wide" data-act="share" data-id="${esc(g.id)}">Share invite link</button>` : `<p class="muted" style="margin:0">Invite links are turned off during testing. Cancel this game and invite your friend by @username from New game instead.</p>`) + `
        <button class="btn ghost wide" data-act="cancel" data-id="${esc(g.id)}">Cancel this game</button>`
      : online() ? `<button class="btn go wide" data-act="join" data-id="${esc(g.id)}">Join game</button>`
      : `<p class="muted" style="margin:0">${S.api ? 'Pick a username on the home screen first, then open this link again.' : 'Online play isn\'t available right now.'}</p>`}
    </div>${renderRules(false)}</div>`;
  }

  const d = dealCards(g.seed, k, g.variant);
  const P = (g.picks || {})['d' + k] || {};
  const locked = seat && P[seat];
  const result = scoreDeal(g, k);
  if (result && seat && !peek && !S.revealed.has(g.id + ':' + k)) {
    S.revealed.add(g.id + ':' + k);
    if (P[seat] && Date.now() - (g.updatedAt || 0) < 60000 || g.local) (result[seat] >= result[seat === 'p1' ? 'p2' : 'p1'] ? fx.win : fx.lose)();
  }
  const dkey = g.id + ':' + k;
  const hand = seat ? d[seat] : null;
  if (seat && !S.drafts[dkey]) S.drafts[dkey] = locked ? P[seat].slice() : Array(10).fill(null);
  // Developer mode (testers only): the best split is placed at the start of the deal. It's only a draft: nothing is sent until SET.
  // Working it out takes about half a second, so the table shows first and the cards are placed just after. Once per deal, so CLEAR stays cleared.
  if (seat && devMode() && !locked && !result && !Tall.done && !peek && reviewable(g) && !S.autoDone.has(dkey) && S.drafts[dkey].every(c => !c)) {
    S.autoDone.add(dkey);
    setTimeout(() => {
      const dr = S.drafts[dkey], P2 = g.picks && g.picks['d' + k];
      if (!dr || dr.some(Boolean) || (P2 && P2[seat])) return; // cards already placed by hand, or locked in
      S.drafts[dkey] = bestSplit(g, k, seat); render();
    }, 50);
  }
  const draft = seat ? (locked ? P[seat] : S.drafts[dkey]) : null;
  const active = S.active[dkey] ?? 0;
  const meLabel = seat ? 'You' : 'P1', themLabel = seat ? 'Them' : 'P2';
  const mySeat = seat || 'p1', opSeat = seat ? opp : 'p2';
  const backs = n => Array(n).fill('<span class="card back"></span>').join('');
  const myId = seat ? g[seat] : g.p1, opId = seat ? themId : g.p2;
  const placed = seat && !result ? new Set(draft.filter(Boolean)) : new Set();
  const full = placed.size === 10;
  const over = !!T.resigned;
  const editing = seat && !locked && !result && !over;
  // Who won, in words
  const verdict = !Tall.done ? '' : peek ? '' : T.resigned
    ? (seat ? (T.resigned === seat ? `You resigned · ${want(themId)} wins` : `${want(themId)} resigned · You win!`) : `${want(g[T.resigned])} resigned · ${want(g[T.winner])} wins`)
    : T.winner === 'draw' ? 'Match drawn'
    : seat ? (T.winner === seat ? 'You win the match' : `${want(themId)} wins the match`) : `${want(g[T.winner])} wins`;

  // Top bar: back, match title, options menu (resign)
  const head = `
  <div class="tbar">
    <button class="pillbtn" data-act="go" data-to="" aria-label="Back to home">${ICON.back}</button>
    <div class="ttl"><div class="vs">${seat ? nm(themId, esc(want(themId))) : nm(g.p1, esc(want(g.p1))) + ' vs ' + nm(g.p2, esc(want(g.p2)))}</div><div class="sub">${g.tid ? esc(g.tname || 'Tournament') + ' · ' : ''}${esc(variantTag(g))}${T.done ? 'Match over' : dealLabel(g, k)}${g.local ? ' · practice' : ''}</div></div>
    <div class="tools">${peek ? `<button class="jumpnow" data-act="peeknow" aria-label="Back to deal ${live}">Deal ${live} ›</button>` : seat && !T.done ? `<button class="iconbtn more" data-act="menu" aria-label="Game options" aria-expanded="${S.menu}">${ICON.more}</button>` : ''}</div>
  </div>
  ${S.menu && seat && !T.done && !peek ? `<div class="gmenu" role="menu">
    <button role="menuitem" class="danger" data-act="resign">Resign</button>
  </div>` : ''}`;

  // Opponent: avatar, name, total, status, cards face down
  const opStatus = T.resigned === opSeat ? 'Resigned' : over ? 'Wins' : result ? `${fmt(result[opSeat])} this deal` : P[opSeat] ? 'Locked in' : 'Thinking…';
  const oppZone = `
  <div class="player">
    ${avatar(opId)}
    <div class="pinfo"><div class="nm">${nm(opId, esc(want(opId)))}</div><div class="pts"><span class="num">${fmt(opTot)}</span> · <span class="${P[opSeat] && !result ? 'ok' : ''}">${opStatus}</span></div></div>
    ${result || over ? '' : `<div class="fan" aria-label="Opponent's cards, face down">${backs(10)}</div>`}
  </div>`;

  // Five boards. While playing: board, then your pair. At reveal: their pair, board, your pair.
  const rows = d.boards.map((b, i) => {
    // Fog of War hides the last 2 board cards until the reveal, then flips them over.
    const fog = isFog(g);
    const boardCards = `<div class="bc">${b.map((c, j) => (fog && j >= FOG_SHOWN ? (result ? cardHTML(c, 'flip') : '<span class="card back" aria-label="Hidden card"></span>') : cardHTML(c))).join('')}</div>`;
    if (result) {
      const br = result.boards[i];
      const mv = mySeat === 'p2' ? br.c : br.a, ov = mySeat === 'p2' ? br.a : br.c;
      const myPair = P[mySeat].slice(i * 2, i * 2 + 2), opPair = P[opSeat].slice(i * 2, i * 2 + 2);
      const iw = br.w === mySeat, ow = br.w === opSeat;
      const royal = isRoyal(g), rc = br.w === 'tie' ? 't' : iw ? 'w' : 'l', rt = br.w === 'tie' ? 'Tied' : iw ? `${meLabel} won` : `${themLabel} won`;
      // Royal Flops: your points on this board in place of W/T/L, in the same colours.
      const tag = royal ? `<span class="res ${rc} num" title="${rt} · ${fmt(mySeat === 'p2' ? br.pc : br.pa)} pts">${fmt(mySeat === 'p2' ? br.pc : br.pa)}</span>` : `<span class="res ${rc}" title="${rt}">${rc.toUpperCase()}</span>`;
      // Royal Flops shows the general hand ("Full house") and any royalty in gold ("+1"); the others show the full hand.
      const hand = (v, r) => royal ? `${esc(handKind(v))}${r ? ` <b class="roy">+${r}</b>` : ''}` : esc(handName(v));
      const myR = mySeat === 'p2' ? br.rc : br.ra, opR = mySeat === 'p2' ? br.ra : br.rc;
      return `<div class="brow rev ${royal ? 'royal' : ''}">
        <div class="bn">${tag}</div>
        <div class="pair">${opPair.map(c => cardHTML(c, 'flip')).join('')}</div>${boardCards}<div class="pair mine">${myPair.map(c => cardHTML(c, 'flip')).join('')}</div>
        <div class="hn"><span class="${ow ? 'win' : ''}">${themLabel}: ${hand(ov, opR)}</span><span class="${iw ? 'win' : ''}">${meLabel}: ${hand(mv, myR)}</span></div></div>`;
    }
    if (seat) {
      const mine = [draft[i * 2], draft[i * 2 + 1]];
      // The full hand until the reveal, in every game. Royal Flops only switches to the general hand and its royalty once both players have locked in and the cards are shown.
      const preview = mine[0] && mine[1] ? esc(handName(bestOmaha(mine, fog ? b.slice(0, FOG_SHOWN) : b))) : '';
      const isActive = editing && i === active;
      const slots = mine.map((c, j) => (c ? cardHTML(c, '', locked ? '' : `role="button" tabindex="0" data-act="unplace" data-slot="${i * 2 + j}" aria-label="Take back"`) : cardHTML(null))).join('');
      return `<div class="brow ${isActive ? 'active' : ''}" ${locked ? '' : `role="button" tabindex="0" data-act="board" data-b="${i}" aria-label="Board ${i + 1}"`}>
        <div class="bn">${i + 1}</div>${boardCards}<div class="pair mine">${slots}</div>
        <div class="hn"><span></span><span>${preview}</span></div></div>`;
    }
    return `<div class="brow"><div class="bn">${i + 1}</div>${boardCards}<div class="pair">${backs(2)}</div><div class="hn"></div></div>`;
  }).join('');

  // You: avatar, name, total, a hint, then chat and the round action button
  const chatBtn = g.local ? '' : (() => {
    const n = unread(g.id);
    return `<button class="round chat" data-act="chat" aria-label="Chat${n ? `, ${n} unread` : ''}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 3C6.5 3 2 6.6 2 11c0 2.4 1.3 4.5 3.4 6L4.6 21l4.3-2.4c1 .3 2 .4 3.1.4 5.5 0 10-3.6 10-8s-4.5-8-10-8z"/></svg>${n ? `<span class="badge">${n > 9 ? '9+' : n}</span>` : ''}</button>`;
  })();

  let hint = '', goBtn = '', bottom = '';
  const doneBtn = g.local ? '<button class="round go" data-act="practice-new" aria-label="Play another practice match">AGAIN</button>' : '<button class="round go" data-act="go" data-to="" aria-label="Back to home">DONE</button>';
  if (result) {
    const mp = result[mySeat], op = result[opSeat];
    const scoopMe = result.scoop === mySeat, scoopThem = result.scoop && !scoopMe;
    hint = `${fmt(mp)} this deal`;
    bottom = `<div class="summary">
      <div class="big num">${fmt(mp)} – ${fmt(op)}</div>
      ${scoopMe ? `<div class="scoop">${seat ? 'You' : 'P1'} scooped all five boards · +2</div>` : scoopThem ? `<div class="scoop">${seat ? 'They' : 'P2'} scooped all five boards · +2</div>` : ''}
      ${T.done ? `<div class="verdict">${esc(verdict)}</div>` : ''}
      ${T.done && canReview(g) && !peek ? `<button class="btn sm rvbtn" data-act="go" data-to="r-${esc(g.id)}">GAME REVIEW</button>` : ''}
    </div>`;
    goBtn = peek ? '' : T.done ? doneBtn : seat ? `<button class="round go" data-act="next" aria-label="Deal ${k + 1}">NEXT</button>` : '';
  } else if (over) {
    hint = T.resigned === mySeat ? 'Resigned' : 'Wins';
    bottom = `<div class="summary"><div class="verdict">${esc(verdict)}</div>${T.hist.length ? `<div class="sub num">Final score ${fmt(myTot)} – ${fmt(opTot)}</div>` : ''}${canReview(g) && !peek ? `<button class="btn sm rvbtn" data-act="go" data-to="r-${esc(g.id)}">GAME REVIEW</button>` : ''}</div>`;
    goBtn = doneBtn;
  } else if (seat) {
    bottom = `<div class="hand">${sortHand(hand).map(c => cardHTML(c, placed.has(c) ? 'used' : '', placed.has(c) || locked ? 'aria-disabled="true"' : `role="button" tabindex="0" data-act="place" data-card="${c}"`)).join('')}</div>`;
    // Your status reads the same as your opponent's: 'Thinking…' until you set your cards, then 'Locked in'. The same for everyone, Developer mode or not.
    if (locked) { hint = '<span class="ok">Locked in</span>'; goBtn = '<button class="round go done" disabled aria-label="Locked in">✓</button>'; }
    else {
      hint = 'Thinking…';
      goBtn = `<button class="round go" data-act="lock" ${full ? '' : 'disabled'} aria-label="Lock in your boards">SET</button>`;
    }
  } else {
    hint = 'Watching';
    bottom = `<div class="summary"><div class="sub">Hands show once both players lock in.</div></div>`;
  }

  // While placing cards: Clear and Sort sit between Chat and SET.
  const tools = editing ? `<button class="round tool" data-act="clear" ${placed.size ? '' : 'disabled'} aria-label="Clear my boards">CLEAR</button><button class="round tool" data-act="sort" aria-label="Sort by ${S.sortBy === 'suit' ? 'rank' : 'suit'}">SORT</button>` : '';
  const meZone = `
  <div class="player me">
    ${avatar(myId, 'mine')}
    <div class="pinfo"><div class="nm">${nm(myId, esc(seat ? 'Me' : want(g.p1)))}</div><div class="pts"><span class="num">${fmt(myTot)}</span> · ${hint}</div></div>
    ${chatBtn}${tools}${goBtn}
  </div>`;

  if (Tall.done && !g.local && g.status !== 'done' && seat && S.api) S.api.markDone(g.id).catch(() => {});
  if (Tall.done && seat && !peek) scheduleEnd(g, !!result && !Tall.resigned);
  const endPop = Tall.done && seat && S.endModal === g.id && !peek ? renderEnd(g, Tall, seat, verdict) : '';
  const slide = S.slideFrom ? ' slidein-' + S.slideFrom : ''; S.slideFrom = null;
  return `<div class="table ${result ? 'revealed' : ''}${slide}" data-gid="${esc(g.id)}" data-k="${k}" data-live="${live}">${head}${oppZone}<div class="boards">${rows}</div>${meZone}${bottom}</div>${endPop}`;
}

/* ---------------- invites: nobody can play until the friend accepts ---------------- */
function renderPending(g) {
  const toMe = g.p2 === S.me, other = toMe ? g.p1 : g.p2, name = esc(want(other));
  const goal = esc(variantTag(g) + goalText(g.deals, g.target));
  let title, text, btns;
  if (g.status === 'cancelled') { title = 'Invite cancelled'; text = toMe ? `${name} cancelled this invite.` : 'You cancelled this invite.'; btns = '<button class="btn go wide big" data-act="go" data-to="">BACK TO GAMES</button>'; }
  else if (g.status === 'declined') { title = 'Invite declined'; text = toMe ? 'You declined this invite.' : `${name} declined your invite.`; btns = '<button class="btn go wide big" data-act="go" data-to="">BACK TO GAMES</button>'; }
  else if (toMe) { title = 'Game invite'; text = `<b>${name}</b> wants to play ${gameName(g)} with you.`; btns = `<button class="btn go wide big" data-act="accept" data-id="${esc(g.id)}">ACCEPT</button><button class="btn ghost wide" data-act="decline" data-id="${esc(g.id)}">Decline</button>`; }
  else { title = 'Invite sent'; text = `Waiting for <b>${name}</b> to accept. The game starts as soon as they do.`; btns = `<button class="btn go wide big" data-act="go" data-to="">BACK TO GAMES</button><button class="btn ghost wide" data-act="cancelinv" data-id="${esc(g.id)}">Cancel invite</button>`; }
  return `${backBar(name)}
  <section class="pending">
    ${avatar(other, 'xl')}
    <h2>${title}</h2>
    <p>${text}</p>
    <div class="pgoal">${ICON.flag}<span>${goal}</span></div>
    <div class="ebtns">${btns}</div>
  </section>`;
}

/* ---------------- match over: winner pop-up, shown once per match ---------------- */
const endSeenLocal = new Set();
function endSeen(id) { if (endSeenLocal.has(id)) return true; try { return !!localStorage.getItem('flops-end-' + id); } catch { return false; } }
function markEndSeen(id) { endSeenLocal.add(id); if (!id.startsWith('practice-')) try { localStorage.setItem('flops-end-' + id, '1'); } catch {} }
function scheduleEnd(g, afterReveal) {
  if (endSeen(g.id) || S.endModal === g.id || S.endPending === g.id) return;
  S.endPending = g.id;
  // Give the last deal's cards time to flip over before announcing the winner.
  setTimeout(() => {
    if (S.endPending === g.id) S.endPending = null;
    const cur = currentGame();
    if (!cur || cur.id !== g.id || endSeen(g.id)) return;
    const T = matchTotals(cur), seat = seatOf(cur);
    if (!T.done || !seat) return;
    S.endModal = g.id;
    if (T.winner === seat) fx.win(); else if (T.winner !== 'draw') fx.lose();
    render();
  }, afterReveal ? 1500 : 250);
}
function renderEnd(g, T, seat, verdict) {
  const opp = seat === 'p1' ? 'p2' : 'p1', themId = g[opp], myId = g[seat];
  const won = T.winner === seat, draw = T.winner === 'draw';
  const title = draw ? "It's a draw" : won ? 'You win!' : `${esc(want(themId))} wins`;
  const how = T.resigned ? esc(verdict.split(' · ')[0]) : `Match over · ${esc(endReason(g, T))}`;
  const side = (id, pts, me, w) => `<div class="eside ${w ? 'w' : ''}">${avatar(id, 'lg')}<div class="enm">${nm(id, me ? 'You' : esc(want(id)))}</div><div class="epts num">${fmt(pts)}</div>${w ? `<div class="ecrown">${ICON.trophy}</div>` : ''}</div>`;
  return `<div class="modal endm" data-act="endok">
    <div class="endcard ${won ? 'won' : draw ? 'drew' : 'lost'}" role="dialog" aria-modal="true" aria-labelledby="endt">
      <div class="ebadge" aria-hidden="true">${draw ? ICON.cards : won ? ICON.trophy : ICON.flag}</div>
      <h2 id="endt">${title}</h2>
      <p class="ehow">${how}</p>
      <div class="escore">${side(myId, T[seat], true, T.winner === seat)}<div class="edash">–</div>${side(themId, T[opp], false, T.winner === opp)}</div>
      ${endAccuracy(g, seat)}
      <div class="ebtns">
        ${canReview(g) ? `<button class="btn wide" data-act="rvopen" data-id="${esc(g.id)}">GAME REVIEW</button>` : ''}
        ${g.local ? '<button class="btn go wide big" data-act="practice-new">PLAY AGAIN</button>' : '<button class="btn go wide big" data-act="endhome">BACK TO GAMES</button>'}
        <button class="btn ghost wide" data-act="endok">See the cards</button>
      </div>
    </div></div>`;
}

/* ---------------- game review: accuracy, like chess (Flops and Royal Flops) ---------------- */
const LBL = { Best: ['#33c46b', '★'], Excellent: ['#7ec850', '!'], Good: ['#8fb3c7', '✓'], Inaccuracy: ['#e6b422', '?!'], Mistake: ['#f08a2c', '?'], Blunder: ['#f0436a', '??'] };
const gameById = id => S.games[id] || (S.practice && S.practice.id === id ? S.practice : null) || (S.spy && S.spy.games && S.spy.games[id]) || null;
const seatName = (g, seat) => (g[seat] === S.me || g[seat] === 'you' ? 'You' : want(g[seat]));
const otherSeat = seat => (seat === 'p1' ? 'p2' : 'p1');
/** Deals to review: every scored deal, plus (when someone resigned) the unfinished deal if either player had locked in. */
function reviewCount(g) {
  const T = matchTotals(g), n = T.hist.length, P = g.picks && g.picks['d' + (n + 1)];
  return n + (T.resigned && P && (P.p1 || P.p2) ? 1 : 0);
}
const canReview = g => (REVIEW_FOR_EVERYONE || REVIEW_USERS.includes(S.myHandle)) && reviewable(g) && matchTotals(g).done && reviewCount(g) > 0;
/** The analysis of a finished game, worked out a deal at a time in the background so the screen never freezes. */
function analysis(g) {
  const total = reviewCount(g);
  let a = S.rv[g.id];
  if (!a || a.total !== total) a = S.rv[g.id] = { p1: [], p2: [], n: 0, total, busy: false };
  if (a.n < a.total && !a.busy) {
    a.busy = true;
    const step = () => {
      if (S.rv[g.id] !== a) return;
      const k = a.n + 1;
      try { a.p1.push(reviewDeal(g, k, 'p1')); a.p2.push(reviewDeal(g, k, 'p2')); } catch (err) { console.warn('Review failed', err); a.p1.push(null); a.p2.push(null); }
      a.n++;
      if (a.n < a.total) setTimeout(step, 0); else a.busy = false;
      const v = S.route.view;
      if ((v === 'review' && S.route.id === g.id) || S.endModal === g.id) { if (a.n === a.total || a.n % 5 === 0) render(); }
      else if (v === 'luke' && a.n === a.total) render();
    };
    setTimeout(step, 30);
  }
  return a;
}
const accOf = (a, seat) => gameAccuracy(a[seat].filter(Boolean));
/** An accuracy as text: '…' while still working it out, '–' if they didn't lock in any deal. */
const pctTxt = (x, done) => (x == null ? (done ? '–' : '…') : x.toFixed(1));
const pctHtml = (x, done) => `${pctTxt(x, done)}${x == null && done ? '' : '<small>%</small>'}`;
const chipL = (l, big) => (l ? `<span class="lchip ${big ? 'big' : ''}" style="--c:${LBL[l][0]}"><i>${LBL[l][1]}</i>${l}</span>` : '<span class="lchip wait">…</span>');
const mc = c => `<span class="mc s-${c[1]}">${c[0] === 'T' ? '10' : c[0]}<b>${SYM[c[1]]}</b></span>`;
const ct = c => `<span class="ct s-${c[1]}">${c[0] === 'T' ? '10' : c[0]}${SYM[c[1]]}</span>`;
const pct = x => Math.round(x * 100) + '%';
const sameP = (a, b) => a.slice().sort().join() === b.slice().sort().join();

/** Accuracy row on the match-over pop-up. */
function endAccuracy(g, seat) {
  if (!canReview(g)) return '';
  const a = analysis(g), o = otherSeat(seat);
  const ready = a.n === a.total; // long games fill in over a few seconds: show the number once it's final
  return `<div class="eacc"><div class="v hi">${pctHtml(ready ? accOf(a, seat) : null, ready)}</div><div class="mid">Accuracy</div><div class="v">${pctHtml(ready ? accOf(a, o) : null, ready)}</div></div>`;
}
function renderReview(g) {
  const a = analysis(g), T = matchTotals(g), me = spySeat(g) || seatOf(g) || 'p1', them = otherSeat(me);
  const side = s => `<div class="who">${avatar(g[s], 'lg')}<span class="wn">${nm(g[s], esc(seatName(g, s)))}</span><span class="big">${pctHtml(accOf(a, s), a.n === a.total)}</span><span class="sc">${fmt(T[s])} pts</span></div>`;
  const count = (s, l) => a[s].filter(x => x && x.label === l).length;
  const cellR = (s, i) => { const x = a[s][i], done = i < a.n; return `<span class="p">${done && !x ? '<span class="lchip wait">Not played</span>' : chipL(x && x.label)}<small>${esc(seatName(g, s))}${x ? ' · ' + Math.round(x.acc) + '%' : ''}</small></span>`; };
  const rows = Array.from({ length: a.total }, (_, i) => `<button class="drow" data-act="go" data-to="r-${esc(g.id)}.${i + 1}"><span class="k">Deal ${i + 1}</span>${cellR(me, i)}${cellR(them, i)}${ICON.chev}</button>`).join('');
  const resignNote = T.resigned ? `<p class="lnote small muted">${esc(seatName(g, T.resigned))} resigned after ${T.hist.length} deal${T.hist.length === 1 ? '' : 's'}.${a.total > T.hist.length ? ' The last deal was never finished, so it shows only what was locked in.' : ''}</p>` : '';
  return `${backBar('Game review')}${resignNote}
  <div class="rsum">${side(me)}<div class="vs">Accuracy</div>${side(them)}</div>
  ${a.n < a.total ? `<p class="rprog small muted">Working out deal ${a.n + 1} of ${a.total}…</p>` : ''}
  <div class="rtab"><span></span><span class="h n">${esc(seatName(g, me))}</span><span class="h n">${esc(seatName(g, them))}</span>${Object.keys(LBL).map(l => `<span class="rl"><i class="lico" style="--c:${LBL[l][0]}">${LBL[l][1]}</i>${l}</span><span class="n">${count(me, l)}</span><span class="n">${count(them, l)}</span>`).join('')}</div>
  <p class="lnote small muted">Accuracy judges each split on what the player could see: their 10 cards and the 5 boards, not their opponent's cards. A good split can still lose to lucky cards.</p>
  <div class="listhead">Deals</div><div class="rows">${rows}</div>`;
}
/** Points ahead (or behind) with a sign, e.g. +0.53 or −1.20. */
const ahead = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2);
/** The same in words: '0.53 pts ahead' or '1.20 pts behind'. */
const aheadWords = (v, f = x => x.toFixed(2)) => `${f(Math.abs(v))} pt${Math.abs(v) === 1 ? '' : 's'} ${v < 0 ? 'behind' : 'ahead'}`;
/** Why the best split is better, in a sentence or two, from the win chances. */
function explain(x) {
  if (x.loss < 0.04) return 'You found the best split for this deal.';
  // Each board's worth to the split: twice the win chance (a board won is +1 for you and not +1 for them), plus any royalty (Royal Flops).
  const worth = (wp, r) => 2 * wp + (r || 0);
  let worst = -1, drop = 0, gain = -1, up = 0;
  for (let b = 0; b < 5; b++) {
    const dlt = (worth(x.bestWp[b], x.bestRoy[b]) - worth(x.mineWp[b], x.mineRoy[b])) / 2;
    if (dlt > drop) { drop = dlt; worst = b; }
    if (-dlt > up) { up = -dlt; gain = b; }
  }
  if (worst < 0) return 'Your split was close to the best: the difference is in the chance of scooping, or of being scooped.';
  const d = dealCards(x.g.seed, x.k), bw = d.boards[worst];
  const ry = r => (r ? ` for a <b>+${r}</b> royalty` : '');
  let s = `On <b>board ${worst + 1}</b>, ${x.best[worst].map(ct).join(' ')} makes ${esc(handName(bestOmaha(x.best[worst], bw)))}${ry(x.bestRoy[worst])} and wins <b>${pct(x.bestWp[worst])}</b> of the time. Your ${x.mine[worst].map(ct).join(' ')} made ${esc(handName(bestOmaha(x.mine[worst], bw)))}${ry(x.mineRoy[worst])} (<b>${pct(x.mineWp[worst])}</b>).`;
  if (gain >= 0 && up > 0.03) s += ` Your split did better on board ${gain + 1} (${pct(x.bestWp[gain])} → ${pct(x.mineWp[gain])}), but not enough to make up for it.`;
  return s;
}
function renderDealReview(g, k) {
  const a = analysis(g), T = matchTotals(g), n = a.total;
  if (k < 1 || k > n) return renderReview(g);
  if (S.rvFor !== g.id) { S.rvFor = g.id; S.rvSeat = spySeat(g) || seatOf(g) || 'p1'; }
  const seat = S.rvSeat, opp = otherSeat(seat), me = spySeat(g) || seatOf(g) || 'p1';
  const x = a[seat][k - 1];
  const seg = [me, otherSeat(me)].map(s => `<button class="${s === seat ? 'on' : ''}" data-act="rvseat" data-s="${s}" aria-pressed="${s === seat}">${esc(seatName(g, s))}</button>`).join('');
  const lo = Math.max(1, Math.min(k - 3, n - 6)), hi = Math.min(n, lo + 6);
  const strip = [];
  for (let j = lo; j <= hi; j++) { const y = a[seat][j - 1]; strip.push(`<button class="d ${j === k ? 'on' : ''}" data-act="go" data-to="r-${esc(g.id)}.${j}" aria-label="Deal ${j}${y ? ', ' + y.label : ''}"><i style="--c:${y ? LBL[y.label][0] : 'rgba(255,255,255,.25)'}">${y ? LBL[y.label][1] : '…'}</i>D${j}</button>`); }
  const nav = `<div class="dnav"><button class="ar" data-act="go" data-to="r-${esc(g.id)}.${k - 1}" ${k > 1 ? '' : 'disabled'} aria-label="Previous deal">‹</button><span class="ds">${strip.join('')}</span><button class="ar" data-act="go" data-to="r-${esc(g.id)}.${k + 1}" ${k < n ? '' : 'disabled'} aria-label="Next deal">›</button></div>`;
  const head = `${backBar(`Deal ${k} of ${n}`)}<div class="seg">${seg}</div>${nav}`;
  if (!x) return `${head}<div class="empty">${a.n < k ? 'Working out this deal…' : k > T.hist.length ? `${esc(seatName(g, seat))} didn't lock in this deal before the game ended.` : "This deal couldn't be reviewed."}</div>`;
  x.g = g;
  const d = dealCards(g.seed, k), who = seatName(g, seat), you = who === 'You';
  const verdict = `<div class="vcard"><div class="vtop">${chipL(x.label, true)}<span class="vacc">${Math.round(x.acc)}<small>% accuracy</small></span></div>
    <div class="vline"><span>${you ? 'Your' : esc(who) + "'s"} split</span>${aheadWords(x.ev)} on average</div>
    <div class="vline"><span>Best split</span>${aheadWords(x.bestEv)} on average</div>
    <div class="vline"><span>Gave away</span>${x.loss.toFixed(2)} pts</div>
    <div class="vrank">Ranked #${x.rank.toLocaleString('en')} of ${x.total.toLocaleString('en')} possible splits.</div></div>`;
  const boards = d.boards.map((bd, b) => {
    const same = sameP(x.mine[b], x.best[b]);
    const cell = (h, pr, wp, cls, r) => `<div class="cell"><span class="h">${h}</span><span class="pr">${pr.map(mc).join('')}</span><span class="nm2">${esc(handName(bestOmaha(pr, bd)))}${r ? ` <b class="roy">+${r}</b>` : ''}</span><span class="wp"><span class="wbar ${same ? '' : cls}"><i style="width:${Math.round(wp * 100)}%"></i></span>${pct(wp)}</span></div>`;
    return `<div class="bcard ${same ? '' : 'diff'}"><div class="bhead"><span class="bn">Board ${b + 1}</span><span class="bd">${bd.map(mc).join('')}</span>${same ? '' : '<span class="tag2">CHANGE</span>'}</div>
      <div class="cmp">${cell(you ? 'Yours' : esc(who), x.mine[b], x.mineWp[b], 'lo', x.mineRoy[b])}${cell('Best', x.best[b], x.bestWp[b], 'hi', x.bestRoy[b])}</div></div>`;
  }).join('');
  const finished = k <= T.hist.length; // an unfinished deal (after a resign) has no result to show
  const { real, alt } = finished ? whatIf(g, k, seat, x.best) : {}, op = finished ? g.picks['d' + k][opp] : null;
  const res = w => `<span class="rs ${w === 'tie' ? 't' : w === seat ? 'w' : 'l'}">${w === 'tie' ? 'Tie' : w === seat ? 'Won' : 'Lost'}</span>`;
  const happened = !finished ? '' : d.boards.map((bd, b) => { const pr = op.slice(b * 2, b * 2 + 2); return `<div class="hrow"><span class="bn">${b + 1}</span><span class="on">${pr.map(ct).join(' ')} · ${esc(handName(bestOmaha(pr, bd)))}</span>${res(real.boards[b].w)}${res(alt.boards[b].w)}</div>`; }).join('');
  const oname = seatName(g, opp), margin = r => r[seat] - r[opp], diff = finished ? margin(alt) - margin(real) : 0, luck = finished ? margin(real) - x.ev : 0;
  const note = diff > 0 ? `Against ${esc(oname === 'You' ? 'your' : oname + "'s")} actual cards, the best split would have finished ${fmt(diff)} pts further ahead.`
    : diff < 0 ? `Against ${esc(oname === 'You' ? 'your' : oname + "'s")} actual cards, this split actually did better than the best split would have.`
    : `Against ${esc(oname === 'You' ? 'your' : oname + "'s")} actual cards, the best split would have scored the same.`;
  const luckTxt = luck >= 2 ? 'Lucky' : luck <= -2 ? 'Unlucky' : 'About as expected';
  const alts = x.top.map((t, i) => `<div class="alt ${sameSplit(t.pairs, x.mine) ? 'mine' : ''}"><span class="k">#${i + 1}</span><span class="ps">${t.pairs.map(p => `<span>${p.map(ct).join('')}</span>`).join('')}</span><span class="v">${ahead(t.ev)}</span></div>`).join('')
    + (x.top.some(t => sameSplit(t.pairs, x.mine)) ? '' : `<div class="alt mine"><span class="k">${you ? 'You' : '#' + x.rank.toLocaleString('en')}</span><span class="ps">${x.mine.map(p => `<span>${p.map(ct).join('')}</span>`).join('')}</span><span class="v">${ahead(x.ev)}</span></div>`);
  return `${head}${verdict}
  <div class="expl">${explain(x)}</div>
  <div class="sec">Board by board</div>${boards}
  ${!finished ? `<div class="sec">What actually happened</div><div class="luck">This deal was never finished: ${esc(seatName(g, T.resigned))} resigned before it was played out.</div>` : `<div class="sec">What actually happened</div>
  <div class="hp"><div class="hrow h"><span>Board</span><span>${esc(oname === 'You' ? 'You' : oname)} had</span><span>${you ? 'You' : esc(who)}</span><span>Best split</span></div>${happened}</div>
  <div class="tot"><div>${you ? 'You' : esc(who)} scored<b>${fmt(real[seat])} – ${fmt(real[opp])}</b></div><div>With the best split<b>${fmt(alt[seat])} – ${fmt(alt[opp])}</b></div></div>
  <div class="luck"><b>${luckTxt}:</b> on average this split finishes ${aheadWords(x.ev)}, and here it finished ${margin(real) ? aheadWords(margin(real), fmt) : 'level'}. ${note}</div>`}
  <div class="sec">Other good splits</div><div class="alts">${alts}</div>`;
}
const sameSplit = (a, b) => a.every((p, i) => sameP(p, b[i]));

/* ---------------- tournaments ---------------- */
function standings(t) {
  const ents = Object.keys(S.entrants[t.id] || {});
  const players = t.players && t.players.length ? t.players : ents;
  const rows = {};
  players.forEach(p => (rows[p] = { id: p, pl: 0, w: 0, d: 0, l: 0, pts: 0, ag: 0 }));
  const games = Object.values(S.tgames[t.id] || {});
  games.forEach(g => {
    const T = matchTotals(g);
    [['p1', 'p2'], ['p2', 'p1']].forEach(([a, b]) => {
      const r = rows[g[a]]; if (!r) return;
      r.pts += T[a]; r.ag += T[b];
      if (T.done) { r.pl++; if (T.winner === a) r.w++; else if (T.winner === b) r.l++; else r.d++; }
    });
  });
  const rank = Object.values(rows).sort((x, y) => (y.w + y.d / 2) - (x.w + x.d / 2) || (y.pts - y.ag) - (x.pts - x.ag) || y.pts - x.pts);
  return { rows: rank, games };
}

function renderTour(t) {
  const ents = Object.keys(S.entrants[t.id] || {});
  const isHost = t.host === S.me, joined = ents.includes(S.me);
  if (t.status === 'open') {
    return `${backBar()}<div class="stack"><div><div class="eyebrow">Tournament · sign-ups open</div><h2 style="font-size:30px;margin-top:4px">${esc(t.name)}</h2><div class="small muted">Hosted by ${nm(t.host, esc(want(t.host)))} · round robin · ${t.deals} deals per match</div></div>
      <section class="panel"><div class="eyebrow">Players (${ents.length})</div>
        <div class="list">${ents.length ? ents.map(id => `<div class="item"><div class="grow t">${nm(id, esc(want(id)))}</div>${id === t.host ? '<span class="pill wait">Host</span>' : ''}</div>`).join('') : '<div class="empty">No one has joined yet.</div>'}</div>
        ${joined ? `<button class="btn ghost" data-act="tleave">Leave tournament</button>` : `<button class="btn" data-act="tjoin" ${online() ? '' : 'disabled'}>Join tournament</button>`}
        ${isHost ? `<button class="btn" data-act="tstart" ${ents.length >= 2 ? '' : 'disabled'}>Start with ${ents.length} player${ents.length === 1 ? '' : 's'} (${(ents.length * (ents.length - 1)) / 2} matches)</button><button class="linkbtn" data-act="tcancel">Cancel tournament</button>` : '<div class="small muted">The host starts the tournament once everyone has joined.</div>'}
      </section></div>`;
  }
  const { rows, games } = standings(t);
  const doneCount = games.filter(g => matchTotals(g).done).length;
  const champ = games.length && doneCount === games.length && rows[0];
  const mine = games.filter(g => g.p1 === S.me || g.p2 === S.me);
  const others = games.filter(g => !(g.p1 === S.me || g.p2 === S.me));
  const gi = g => { const st = myTurnState(g), T = matchTotals(g); return `<button class="item" data-act="open" data-id="${esc(g.id)}"><div class="grow"><div class="t">${nm(g.p1, esc(want(g.p1)))} vs ${nm(g.p2, esc(want(g.p2)))}</div><div class="small muted">Deal ${Math.min(g.deal, g.deals)} of ${g.deals} · <span class="num">${fmt(T.p1)}–${fmt(T.p2)}</span></div></div><span class="pill ${st.cls}">${st.label}</span></button>`; };
  return `${backBar()}<div class="stack">
    <div><div class="eyebrow">Tournament · ${champ ? 'complete' : 'in progress'}</div><h2 style="font-size:30px;margin-top:4px">${esc(t.name)}</h2><div class="small muted">Round robin · ${t.deals} deals per match · ${doneCount} of ${games.length} matches finished</div></div>
    ${champ ? `<div class="note"><b>${nm(champ.id, esc(want(champ.id)))}</b> ${champ.id === S.me ? 'win' : 'wins'} the tournament.</div>` : ''}
    <section class="panel"><div class="eyebrow">Standings</div><div class="tablewrap"><table>
      <thead><tr><th>#</th><th>Player</th><th class="n">P</th><th class="n">W</th><th class="n">D</th><th class="n">L</th><th class="n">Pts</th><th class="n">+/−</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${nm(r.id, esc(want(r.id)))}</td><td class="n">${r.pl}</td><td class="n">${r.w}</td><td class="n">${r.d}</td><td class="n">${r.l}</td><td class="n">${fmt(r.pts)}</td><td class="n">${r.pts - r.ag >= 0 ? '+' : ''}${fmt(r.pts - r.ag)}</td></tr>`).join('')}</tbody>
    </table></div><div class="small muted">Ranked by match wins (draw = 0.5), then board-point difference.</div></section>
    ${mine.length ? `<section class="stack" style="gap:10px"><div class="eyebrow">Your matches</div><div class="list">${mine.map(gi).join('')}</div></section>` : ''}
    ${others.length ? `<section class="stack" style="gap:10px"><div class="eyebrow">Other matches</div><div class="list">${others.map(gi).join('')}</div></section>` : ''}
  </div>`;
}

/* ---------------- practice ---------------- */
/* ---------------- Big 2: practice against 1-3 bots (Developer mode for now) ---------------- */
const isB2 = () => S.ng.variant === 'big2' && devMode();
const B2_BOTS = [['Ava', '#d264d8'], ['Ben', '#7a6ff0'], ['Cleo', '#e89a2c']];
const B2_KEY = 'flops-big2';
const b2Name = i => (i === 0 ? 'You' : B2_BOTS[i - 1][0]);
function startBig2(n = 4, deals = 5, target = 0) {
  const seed = randHex(16);
  S.b2 = { id: 'b2-' + randHex(4), n, deals, target, k: 1, seed, st: B2.newHand(seed + ':1', n), tot: Array(n).fill(0), hist: [], over: false, sel: [], at: Date.now() };
  b2Auto(); saveB2();
}
function saveB2() { try { localStorage.setItem(B2_KEY, JSON.stringify(S.b2)); } catch {} }
function loadB2() { const b = readJSON(B2_KEY); if (b && b.st && b.st.hands) { S.b2 = b; b2Auto(); } }
/** A row on Home for a Big 2 practice match that isn't finished. */
function b2Row() {
  if (!devMode()) return '';
  if (!S.b2) loadB2();
  const b = S.b2;
  if (!b || b.over) return '';
  const mine = b.tot[0];
  return `<button class="grow-row" data-act="go" data-to="big2"><span class="av lg" style="background:#e8365d" aria-hidden="true">${BIG2_ICON}</span>
    <div class="gi"><div class="t">Big 2 practice</div><div class="s">${b.n} players · Hand ${b.k}${b.deals ? ' of ' + b.deals : ''}${b.st.turn === 0 && b.st.winner == null ? ' · <span class="turn">Your turn</span>' : ''}</div></div>
    <div class="gr"><span class="tag ${mine > 0 ? 'up' : mine < 0 ? 'down' : ''}">${mine > 0 ? '+' : mine < 0 ? '−' : ''}${Math.abs(mine)}</span><div class="ago">${ago(b.at)}</div></div></button>`;
}
/** Single on the table and the next player has one card: only your highest can be picked (or nothing, if it can't win). */
function b2Locked(b) {
  const s = b.st;
  if (s.turn !== 0 || s.winner != null || !s.table || s.table.cards.length !== 1 || !B2.mustHighest(s, 0)) return null;
  const hi = B2.highest(s.hands[0]);
  return B2.whyNot(s, 0, [hi]) ? new Set(s.hands[0]) : new Set(s.hands[0].filter(c => c !== hi));
}
function b2Auto() {
  const b = S.b2, lock = b2Locked(b);
  b.sel = lock ? b.st.hands[0].filter(c => !lock.has(c)) : [];
}
function b2Toggle(c) {
  const b = S.b2;
  if (!b || b.st.winner != null) return;
  const lock = b2Locked(b);
  if (lock && lock.has(c)) return;
  b.sel = b.sel.includes(c) ? b.sel.filter(x => x !== c) : [...b.sel, c];
  tone([660], 0.04); buzz(6);
  render();
}
function b2After() {
  const b = S.b2, s = b.st;
  b.at = Date.now();
  if (s.winner != null) {
    const pts = B2.handPoints(s);
    b.tot = b.tot.map((t, i) => t + pts[i]);
    b.hist.push({ pts, left: s.hands.map(h => h.slice()) });
    b.over = (!!b.deals && b.k >= b.deals) || (!!b.target && Math.max(...b.tot) >= b.target);
    b.sel = [];
  } else if (s.turn === 0) b2Auto();
  saveB2();
  render();
}
function b2Play() {
  const b = S.b2;
  if (!b || B2.whyNot(b.st, 0, b.sel)) return;
  b.st = B2.play(b.st, 0, b.sel); b.sel = [];
  buzz(8);
  b2After();
}
function b2Pass() {
  const b = S.b2;
  if (!b || !B2.canPass(b.st, 0)) return;
  b.st = B2.pass(b.st, 0); b.sel = [];
  b2After();
}
function b2Next() {
  const b = S.b2;
  if (!b || b.st.winner == null || b.over) return;
  b.k++;
  b.st = B2.newHand(b.seed + ':' + b.k, b.n);
  b2Auto(); saveB2(); render();
}
let b2Timer = null;
/** Bots take their turn a moment after the screen shows it's theirs. */
function b2Tick() {
  const b = S.b2;
  if (b2Timer || !b || S.route.view !== 'big2' || b.st.winner != null || b.st.turn === 0) return;
  b2Timer = setTimeout(() => {
    b2Timer = null;
    const b = S.b2;
    if (!b || S.route.view !== 'big2' || b.st.winner != null || b.st.turn === 0) return;
    const i = b.st.turn, m = B2.botMove(b.st, i);
    b.st = m ? B2.play(b.st, i, m) : B2.pass(b.st, i);
    b2After();
  }, 900);
}
const B2_POS = { 2: [null, 't'], 3: [null, 'tl', 'tr'], 4: [null, 'l', 't', 'r'] };
function b2Seat(b, i) {
  const s = b.st, n = s.hands[i].length, pos = B2_POS[b.n][i];
  const fan = `<span class="b2fan">${Array.from({ length: Math.min(n, 8) }, (_, j, a = Math.min(n, 8)) => `<span class="card back" style="transform:rotate(${((j - (a - 1) / 2) * 7).toFixed(1)}deg)"></span>`).join('')}</span>`;
  const turn = s.winner == null && s.turn === i;
  return `<div class="b2seat ${pos} ${n === 1 ? 'one' : ''} ${turn ? 'turn' : ''}">
    <span class="av" style="background:${B2_BOTS[i - 1][1]}">${b2Name(i)[0]}</span><b>${b2Name(i)}</b>${n ? fan : ''}
    <span class="cnt">${n} card${n === 1 ? '' : 's'}</span>
    <span class="st">${turn ? 'Thinking…' : s.passed[i] ? 'Passed' : ''}</span></div>`;
}
const b2Sorted = h => (S.b2sort === 'suit' ? h.slice().sort((a, b) => B2.SUITO.indexOf(a[1]) - B2.SUITO.indexOf(b[1]) || B2.val(a) - B2.val(b)) : B2.asc(h));
function renderBig2(b) {
  const s = b.st, me = s.hands[0], myTurn = s.turn === 0 && s.winner == null;
  const head = `<div class="tbar">
    <button class="pillbtn" data-act="go" data-to="" aria-label="Back to home">${ICON.back}</button>
    <div class="ttl"><div class="vs">Big 2 · ${b.n} players</div><div class="sub">Hand ${b.k}${b.deals ? ' of ' + b.deals : ''}${b.target ? ' · first to ' + b.target : ''} · practice</div></div><div></div></div>`;
  // The table: last play in the middle
  const last = s.table;
  const lastBy = last ? (last.by === 0 ? 'You' : b2Name(last.by)) : '';
  const centre = last
    ? `<div class="b2pile">${last.cards.map(c => cardHTML(c)).join('')}</div><div class="b2lbl">${lastBy} played ${esc(B2.comboName(last.cards))}</div>`
    : `<div class="b2lbl">${s.log.length ? (s.turn === 0 ? 'Everyone passed · your lead' : `${b2Name(s.turn)} leads`) : `${s.turn === 0 ? 'You start' : b2Name(s.turn) + ' starts'} · ${esc(B2.comboName([s.mustHave]))} must be played`}</div>`;
  // Your hand, two rows
  const lock = b2Locked(b), sel = new Set(b.sel);
  const why = myTurn ? B2.whyNot(s, 0, b.sel) : '';
  const c = myTurn && !why ? B2.combo(b.sel) : null;
  const hand = b2Sorted(me), top = Math.ceil(hand.length / 2);
  const per = Math.max(top, 1), room = Math.min(window.innerWidth || 390, 560) - 24;
  const w = Math.min(60, Math.floor(room / (per * 0.84 + 0.16)));
  const cardEl = x => cardHTML(x, (sel.has(x) ? 'sel ' : '') + (lock && lock.has(x) ? 'lock' : ''), myTurn && !(lock && lock.has(x)) ? `role="button" tabindex="0" data-act="b2card" data-c="${x}"` : '');
  const rows = `<div class="b2hand" style="--w:${w}px"><div class="rw">${hand.slice(0, top).map(cardEl).join('')}</div><div class="rw">${hand.slice(top).map(cardEl).join('')}</div></div>`;
  // The red line: the player after you has one card and it's a single (on the table, or the one you've picked to lead).
  const nextOne = myTurn && B2.mustHighest(s, 0);
  const single = s.table ? s.table.cards.length === 1 : b.sel.length === 1;
  const warn = nextOne && single ? `<div class="b2warn">${b2Name(1)} has one card left. You MUST play your highest</div>` : '';
  const hint = s.winner != null ? '' : myTurn
    ? (b.sel.length && why ? why : s.table ? `Your turn · beat ${esc(B2.comboName(s.table.cards))}` : s.mustHave ? `Your turn · play ${esc(B2.comboName([s.mustHave]))}` : 'Your turn · you lead')
    : `${b2Name(s.turn)} is thinking…`;
  const label = c ? 'PLAY ' + (c.t === 1 ? B2.comboName(b.sel) : c.t === 2 ? 'PAIR' : c.t === 3 ? 'THREE' : B2.FIVE[c.k].toUpperCase()) : 'PLAY';
  const bar = `<div class="b2bar"><button class="b2sort" data-act="b2sort" aria-label="Sort by ${S.b2sort === 'rank' ? 'suit' : 'rank'}">SORT</button>
    <button class="btn b2pass" data-act="b2pass" ${B2.canPass(s, 0) ? '' : 'disabled'}>PASS</button>
    <button class="btn go b2play" data-act="b2play" ${c ? '' : 'disabled'}>${esc(label)}</button></div>`;
  const mine = `<div class="b2me"><span>You · ${b.tot[0]} pts · ${me.length} card${me.length === 1 ? '' : 's'}</span>${hint ? `<span class="hint ${myTurn ? 'go' : ''}">${hint}</span>` : ''}</div>`;
  const seats = Array.from({ length: b.n - 1 }, (_, j) => b2Seat(b, j + 1)).join('');
  return `<div class="table b2 n${b.n}">${head}<div class="b2mid"><div class="b2felt"></div>${seats}<div class="b2centre">${centre}</div></div>${mine}${warn}${rows}${bar}</div>${s.winner != null ? renderB2End(b) : ''}`;
}
function renderB2End(b) {
  const h = b.hist[b.hist.length - 1], s = b.st;
  const order = [...Array(b.n).keys()].sort((x, y) => b.tot[y] - b.tot[x]);
  const best = Math.max(...b.tot), champs = order.filter(i => b.tot[i] === best);
  const title = b.over ? (champs.length > 1 ? "It's a draw" : champs[0] === 0 ? 'You won the match!' : `${b2Name(champs[0])} won the match`) : s.winner === 0 ? 'You won the hand!' : `${b2Name(s.winner)} won the hand`;
  const rows = [...Array(b.n).keys()].map(i => {
    const left = h.left[i];
    return `<div class="b2res ${i === s.winner ? 'win' : ''}"><span class="av" style="background:${i === 0 ? 'var(--go)' : B2_BOTS[i - 1][1]}">${b2Name(i)[0]}</span>
      <div class="gi"><b>${b2Name(i)}</b><div class="b2left">${left.length ? B2.asc(left).map(x => cardHTML(x)).join('') : '<small>Out</small>'}</div></div>
      <div class="b2pts"><b class="${h.pts[i] > 0 ? 'up' : h.pts[i] < 0 ? 'down' : ''}">${h.pts[i] > 0 ? '+' : ''}${h.pts[i]}</b><small>${b.tot[i]} total</small></div></div>`;
  }).join('');
  return `<div class="modal"><div class="mcard b2end" role="dialog" aria-modal="true" aria-labelledby="b2t">
    <h2 id="b2t">${title}</h2><p class="muted">${b.over ? 'Final scores' : `Hand ${b.k}${b.deals ? ' of ' + b.deals : ''}`} · points per card left: ×1 up to 7, ×2 for 8–10, ×3 for 11–12, ×4 for 13+</p>
    ${rows}
    <div class="b2foot">${b.over ? `<button class="btn wide" data-act="go" data-to="">HOME</button><button class="btn go wide" data-act="b2again">PLAY AGAIN</button>` : `<button class="btn go wide" data-act="b2next">NEXT HAND</button>`}</div>
  </div></div>`;
}
function startPractice(deals = 5, target = 0, variant = 'classic') {
  S.practice = { id: 'practice-' + randHex(4), local: true, p1: 'you', p2: 'bot', deals, target, deal: 1, seed: randHex(16), picks: {}, ...variantField(variant) };
  botMove(S.practice);
}
function botMove(g) {
  const d = dealCards(g.seed, g.deal, g.variant);
  // In Fog of War the bot only sees what you see: the first 3 cards of each board.
  const seen = isFog(g) ? d.boards.map(b => b.slice(0, FOG_SHOWN)) : d.boards;
  g.picks['d' + g.deal] = { p2: botPicks(d.p2, seen) };
}

/* ---------------- actions ---------------- */
const currentGame = () => (S.route.view === 'practice' ? S.practice : S.games[S.route.id]);
const errMsg = (e, fallback) => (e && e.code === 'permission-denied' ? "You don't have permission to do that." : fallback);
const inviteUrl = id => location.origin + location.pathname + '#g-' + id + (S.myName ? '~' + encodeURIComponent(S.myName) : '');

/* ---------------- invite links survive signing up ----------------
   A new player opening a link has to sign up, confirm their email and pick a username first.
   The invite is remembered on this phone (for a week) and they're brought back to it at the end. */
const INV_KEY = 'flops-invite';
function rememberInvite(id, from) { try { localStorage.setItem(INV_KEY, JSON.stringify({ id, from: from || '', at: Date.now() })); } catch {} }
function pendingInvite() {
  if (!INVITE_LINKS) return null;
  try { const v = JSON.parse(localStorage.getItem(INV_KEY) || 'null'); if (v && v.id && Date.now() - v.at < 7 * 864e5) return v; } catch {}
  return null;
}
function forgetInvite() { try { localStorage.removeItem(INV_KEY); } catch {} }
/** Once logged in with a username, open the remembered invite. */
function resumeInvite() {
  const inv = pendingInvite();
  if (!inv || S.auth !== 'in' || !S.myHandle) return false;
  forgetInvite();
  if (S.route.view === 'game' && S.route.id === inv.id) { render(); return true; }
  go('g-' + inv.id);
  return true;
}
function inviteNote(after) {
  const inv = pendingInvite();
  if (!inv) return '';
  const who = inv.from ? `<b>${esc(inv.from)}</b>` : 'A friend';
  return `<div class="invnote">${ICON.cards}<span>${after ? `Once that's done, we'll take you to ${inv.from ? esc(inv.from) + "'s" : 'the'} game.` : `${who} invited you to play Flops. Create an account (or log in) to join the game.`}</span></div>`;
}

app.addEventListener('click', e => {
  if (gswallow) { gswallow = false; return; } // the tap that ends a deal swipe isn't a tap
  const sw = e.target.closest('.swipe');
  if (sw && sw.dataset.dragged) return;
  // While a Resign button is showing, a tap anywhere else just closes it.
  if (S.swipeOpen && !e.target.closest('.sact')) { closeSwipe(); return; }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.classList.contains('modal') && e.target !== el) return; // a tap inside a pop-up doesn't close it
  act(el.dataset.act, el, e);
});
app.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-act]')) { e.preventDefault(); act(e.target.dataset.act, e.target, e); }
});
document.addEventListener('input', e => {
  const id = e.target.id, v = e.target.value;
  if (id === 'tname') S.tname = v;
  if (id === 'pname') S.form.name = v;
  if (id === 'phandle') S.form.handle = v;
  if (id === 'opp') S.form.opp = v;
  if (id === 'deals') S.form.deals = v;
  if (id === 'rhands' || id === 'rpoints') {
    if (id === 'rhands') S.ng.deals = HANDS[+v]; else S.ng.target = POINTS[+v];
    document.getElementById('ghands').textContent = S.ng.deals || '∞';
    document.getElementById('gpoints').textContent = S.ng.target || '∞';
    document.getElementById('gtext').innerHTML = goalSentence(S.ng.deals, S.ng.target);
  }
  if (id === 'email') S.form.email = v;
  if (id === 'pw') S.form.pw = v;
});
const cleanHandle = s => s.trim().replace(/^@/, '').toLowerCase();

app.addEventListener('submit', async e => {
  const form = e.target.dataset.form;
  if (!form) return;
  e.preventDefault();
  const api = S.api, btn = e.target.querySelector('[type=submit]');
  const busy = on => { if (btn) btn.disabled = on; };

  if ((form === 'login' || form === 'signup') && S.fb) {
    const email = S.form.email.trim(), pw = S.form.pw;
    busy(true);
    try {
      if (form === 'signup') await S.fb.signUp(email, pw); else await S.fb.signIn(email, pw);
      S.form.pw = ''; // onUser takes it from here
    } catch (err) { busy(false); toast(authErr(err, form === 'signup' ? "Couldn't create the account. Try again." : "Couldn't log in. Try again.")); }
    return;
  }
  if (form === 'delacct' && api) {
    const pw = document.getElementById('pwdel')?.value || '';
    busy(true);
    try {
      await api.deleteAccount(S.myHandle, pw);
      try { Object.keys(localStorage).filter(k => k.startsWith('flops-')).forEach(k => localStorage.removeItem(k)); } catch {}
      location.hash = ''; location.reload();
    } catch (err) { busy(false); toast(authErr(err, "Couldn't delete your account. Try again.")); }
    return;
  }
  if (!api) return;

  if (form === 'setup') {
    const name = S.form.name.trim().slice(0, 24), handle = cleanHandle(S.form.handle);
    if (!name) return toast('Type your name first.');
    if (!HANDLE_RE.test(handle)) return toast('Usernames are 3 to 15 lowercase letters, numbers or _.');
    busy(true);
    try {
      let r;
      try { r = await api.claimHandle(handle, name); }
      catch (err) { // an old login pass can still say "not verified": renew it and try once more
        if (!err || err.code !== 'permission-denied') throw err;
        await S.fb.freshToken(true);
        r = await api.claimHandle(handle, name);
      }
      if (r === 'taken') { busy(false); return toast('@' + handle + ' is taken. Try another.'); }
      S.myName = name; S.myHandle = handle; S.names[S.me] = name;
      initAch();
      try { localStorage.setItem('flops-name', name); localStorage.setItem('flops-prof-' + S.me, JSON.stringify({ name, username: handle, hidden: S.hidden })); } catch {}
      if (!resumeInvite()) render();
    } catch (err) { busy(false); toast(errMsg(err, "Couldn't save. Try again.")); }
    return;
  }
  if (form === 'rename') {
    const name = S.form.name.trim().slice(0, 24);
    if (!name) return toast('Type a name first.');
    busy(true);
    try { await api.setName(name); S.myName = name; S.names[S.me] = name; S.editing = null; render(); }
    catch (err) { busy(false); toast(errMsg(err, "Couldn't save your name. Try again.")); }
    return;
  }
  if (form === 'challenge') {
    const handle = cleanHandle(S.form.opp);
    if (!HANDLE_RE.test(handle)) return toast('Type their @username: 3 to 15 letters, numbers or _.');
    if (handle === S.myHandle) return toast("That's you! Type a friend's username.");
    busy(true);
    try {
      const uid = await api.lookupHandle(handle);
      busy(false);
      if (!uid) return toast('No player called @' + handle + '.');
      S.handles[uid] = handle; S.ng.found = uid; S.ng.pick = uid;
      want(uid); render();
    } catch (err) { busy(false); toast(errMsg(err, "Couldn't search. Try again.")); }
  }
});

async function act(a, el, e) {
  const g = currentGame();
  const api = S.api;
  switch (a) {
    case 'badge': showBadge(el); return;
    case 'rcheck': checkRacer(el.dataset.id); return;
    case 'players-reload': S.players = null; loadPlayers(); return;
    case 'spy-reload': loadSpy(); return;
    case 'rankok': seeRank(S.rankUp); S.rankUp = null; return render();
    case 'rvopen': if (S.endModal) markEndSeen(S.endModal); S.endModal = null; return go('r-' + el.dataset.id);
    case 'rvseat': S.rvSeat = el.dataset.s === 'p2' ? 'p2' : 'p1'; return render();
    case 'go': return go(el.dataset.to || '');
    case 'back': return history.length > 1 ? history.back() : go('');
    case 'practice': startPractice(S.ng.deals, S.ng.target, S.ng.variant); return go('practice');
    case 'practice-new': if (S.endModal) markEndSeen(S.endModal); S.endModal = null; startPractice(S.practice ? S.practice.deals : 5, S.practice ? S.practice.target : 0, variantOf(S.practice)); render(); return toTop();
    case 'newgame': S.ng.modal = 'game'; return render();
    case 'modal': S.ng.modal = el.dataset.m || null; return render();
    case 'variant': S.ng.variant = el.dataset.v === 'big2' && devMode() ? 'big2' : GAMES[el.dataset.v] ? el.dataset.v : 'classic'; return render();
    case 'b2n': S.ng.b2n = [2, 3, 4].includes(+el.dataset.n) ? +el.dataset.n : 4; return render();
    case 'b2card': return b2Toggle(el.dataset.c);
    case 'b2play': return b2Play();
    case 'b2pass': return b2Pass();
    case 'b2sort': S.b2sort = S.b2sort === 'rank' ? 'suit' : 'rank'; return render();
    case 'b2next': return b2Next();
    case 'b2again': startBig2(S.b2 ? S.b2.n : 4, S.b2 ? S.b2.deals : 5, S.b2 ? S.b2.target : 0); render(); return toTop();
    case 'gamecontinue': S.ng.modal = null; return S.route.view === 'new' ? render() : go('new');
    case 'goalok': S.ng.modal = null; return render();
    case 'pick': S.ng.pick = S.ng.pick === el.dataset.id ? null : el.dataset.id; return render();
    case 'search': S.ng.searching = !S.ng.searching; render(); if (S.ng.searching) document.getElementById('opp')?.focus(); return;
    case 'create': {
      const pick = S.ng.pick;
      if (!pick) return;
      if (pick === 'bot' && isB2()) { startBig2(S.ng.b2n, S.ng.deals, S.ng.target); return go('big2'); }
      if (pick === 'bot') { startPractice(S.ng.deals, S.ng.target, S.ng.variant); return go('practice'); }
      if (isB2()) return;
      if (!S.api) return;
      el.disabled = true;
      const id = newId('g'), now = Date.now();
      try {
        await S.api.createGame({ id, p1: S.me, p2: pick, status: 'invited', deals: S.ng.deals, target: S.ng.target, deal: 1, seed: randHex(16), picks: {}, tid: null, createdAt: now, updatedAt: now, ...variantField(S.ng.variant) });
        S.ng.pick = null; S.ng.found = null; S.ng.searching = false; S.form.opp = '';
        toast(`Invite sent to ${want(pick)}`);
        go('');
      } catch (err) { toast(errMsg(err, "Couldn't start the game. Try again.")); el.disabled = false; }
      return;
    }
    case 'open': return go('g-' + el.dataset.id);
    case 'accept': case 'decline': case 'cancelinv': {
      const id = el.dataset.id, g = S.games[id];
      if (!g || !isInvite(g)) return render();
      const status = a === 'accept' ? 'playing' : a === 'decline' ? 'declined' : 'cancelled';
      S.swipeOpen = null;
      el.disabled = true;
      try {
        await S.api.setStatus(id, status);
        if (a === 'accept') { fx.lock(); return go('g-' + id); }
        toast(a === 'decline' ? 'Invite declined' : 'Invite cancelled');
        if (S.route.view === 'game') go(''); else render();
      } catch (err) { el.disabled = false; toast(errMsg(err, "Couldn't update the invite. Try again.")); render(); }
      return;
    }
    case 'delgame': {
      // Removes a finished match from your archive only. Your opponent keeps theirs.
      const id = el.dataset.id;
      S.swipeOpen = null; S.hidden[id] = true; buzz(8); render();
      try { await S.api.hideGame(id); }
      catch (err) { delete S.hidden[id]; render(); toast(errMsg(err, "Couldn't delete the game. Try again.")); }
      return;
    }
    case 'endok': if (S.endModal) markEndSeen(S.endModal); S.endModal = null; return render();
    case 'endhome': if (S.endModal) markEndSeen(S.endModal); S.endModal = null; return go('');
    case 'opentour': return go('t-' + el.dataset.id);
    case 'lookstep': S.lookIx += +el.dataset.d; S.lookSlide = +el.dataset.d > 0 ? 'right' : 'left'; return render();
    case 'lookdot': S.lookSlide = +el.dataset.i > S.lookIx ? 'right' : 'left'; S.lookIx = +el.dataset.i; return render();
    case 'lookuse': {
      const kind = S.route.view === 'look-bg' ? 'bg' : S.route.view === 'look-back' ? 'back' : null;
      if (!kind) return;
      const { id } = lookIndex(kind);
      if (!owns(id)) return;
      look[kind] = id; saveLook(); fx.lock();
      toast(`${LOOK_KINDS[kind].items[id].name} is on`);
      return render();
    }
    case 'chat': return openChat();
    case 'sort': S.sortBy = S.sortBy === 'suit' ? 'rank' : 'suit'; S.menu = false; return render();
    case 'menu': S.menu = !S.menu; return render();
    case 'resign': {
      S.menu = false;
      const fromList = !!el.dataset.id;
      if (fromList) S.swipeOpen = null;
      const g = fromList ? S.games[el.dataset.id] : currentGame();
      const seat = g && seatOf(g);
      if (!seat || matchTotals(g).done) return render();
      const them = g.local ? 'The bot' : want(g[seat === 'p1' ? 'p2' : 'p1']);
      if (!confirm(`Resign this match? ${them} will win.`)) return render();
      markEndSeen(g.id);
      if (g.local) { g.resigned = seat; fx.lose(); return render(); }
      try { await S.api.resign(g.id, seat); fx.lose(); }
      catch (err) { toast(errMsg(err, "Couldn't resign. Try again.")); render(); }
      return;
    }
    case 'pref': prefs[el.dataset.k] = !prefs[el.dataset.k]; savePrefs(); if (el.dataset.k === 'sound') tone([660], 0.05); if (el.dataset.k === 'vibrate') buzz(15); return render();
    case 'editname': S.editing = 'name'; S.form.name = S.myName; render(); document.getElementById('pname')?.focus(); return;
    case 'canceledit': S.editing = null; return render();
    case 'authmode': S.authMode = el.dataset.m; return render();
    case 'forgot': {
      const email = S.form.email.trim();
      if (!email) { toast('Type your email above, then tap "Forgot your password?"'); document.getElementById('email')?.focus(); return; }
      try { await S.fb.resetPassword(email); toast('If there is an account for ' + email + ", we've emailed a reset link."); }
      catch (err) { toast(authErr(err, "Couldn't send the reset email. Try again.")); }
      return;
    }
    case 'resend':
      try { await S.fb.resendVerification(); toast('Sent. Check your inbox and spam folder.'); }
      catch (err) { toast(authErr(err, "Couldn't send the email. Try again in a minute.")); }
      return;
    case 'checkverify':
      el.disabled = true;
      try { if (await S.fb.checkVerified()) return startOnline(); toast("Not verified yet. Tap the link in the email first."); }
      catch (err) { toast(authErr(err, "Couldn't check. Try again.")); }
      el.disabled = false; return;
    case 'peeknow': // Back to the deal in play
      S.peek = null; S.slideFrom = 'right'; render(); return;
    case 'logout':
      try { await S.fb.signOut(); } catch {}
      location.hash = ''; location.reload(); return;
    case 'share': {
      const url = inviteUrl(el.dataset.id);
      try {
        if (navigator.share) await navigator.share({ title: 'Flops', text: 'Play me at Flops', url });
        else { await navigator.clipboard.writeText(url); toast('Invite link copied. Send it to a friend.'); }
      } catch (err) { if (err && err.name !== 'AbortError') toast(url); }
      return;
    }
  }

  if (a === 'board' || a === 'place' || a === 'unplace' || a === 'clear') {
    if (!g) return;
    const dkey = g.id + ':' + g.deal, draft = S.drafts[dkey];
    if (!draft) return;
    if (a === 'board') { if (e.target.closest('[data-act=unplace]')) return; S.active[dkey] = +el.dataset.b; return render(); }
    if (a === 'clear') { S.drafts[dkey] = Array(10).fill(null); S.active[dkey] = 0; S.menu = false; fx.unplace(); return render(); }
    if (a === 'unplace') { e.stopPropagation(); const s = +el.dataset.slot; draft[s] = null; S.active[dkey] = Math.floor(s / 2); fx.unplace(); return render(); }
    // place: fill the active board, or the next board with room
    const c = el.dataset.card;
    if (draft.includes(c)) return;
    let b = S.active[dkey] ?? 0;
    const hasRoom = i => !draft[i * 2] || !draft[i * 2 + 1];
    if (!hasRoom(b)) { const nb = [0, 1, 2, 3, 4].find(hasRoom); if (nb === undefined) return; b = nb; }
    if (!draft[b * 2]) draft[b * 2] = c; else draft[b * 2 + 1] = c;
    S.active[dkey] = hasRoom(b) ? b : ([1, 2, 3, 4].map(o => (b + o) % 5).find(hasRoom) ?? b);
    fx.place();
    return render();
  }

  if (a === 'lock') {
    if (!g) return;
    const seat = seatOf(g), draft = S.drafts[g.id + ':' + g.deal];
    if (!seat || !draft || draft.some(x => !x)) return;
    fx.lock();
    if (g.local) { g.picks['d' + g.deal][seat] = draft.slice(); return render(); }
    el.disabled = true;
    try { await api.savePicks(g.id, g.deal, seat, draft.slice()); }
    catch (err) { toast(errMsg(err, "Couldn't save your boards. Check your connection and try again.")); el.disabled = false; }
    return;
  }
  if (a === 'next') {
    if (!g) return;
    const k = g.deal;
    if (!scoreDeal(g, k) || matchTotals(g).done) return;
    if (g.local) { g.deal = k + 1; botMove(g); render(); return toTop(); }
    el.disabled = true;
    try { await api.setDeal(g.id, k + 1); toTop(); }
    catch (err) { toast(errMsg(err, "Couldn't deal the next hand. Try again.")); el.disabled = false; }
    return;
  }
  if (!api) return;

  if (a === 'invite') {
    if (!INVITE_LINKS) return;
    const id = newId('g'), now = Date.now();
    el.disabled = true;
    try {
      await api.createGame({ id, p1: S.me, p2: null, status: 'waiting', deals: S.ng.deals, target: S.ng.target, deal: 1, seed: randHex(16), picks: {}, tid: null, createdAt: now, updatedAt: now, ...variantField(S.ng.variant) });
      go('g-' + id);
    } catch (err) { toast(errMsg(err, "Couldn't create the invite. Try again.")); el.disabled = false; }
    return;
  }
  if (a === 'join') {
    const id = el.dataset.id;
    el.disabled = true;
    try {
      const r = await api.joinGame(id);
      forgetInvite();
      if (r === 'ok') go('g-' + id);
      else { toast(r === 'gone' ? 'That game was cancelled.' : 'That game already has two players.'); el.disabled = false; }
    } catch (err) { toast(errMsg(err, "Couldn't join. Try again.")); el.disabled = false; }
    return;
  }
  if (a === 'cancel') { try { await api.deleteGame(el.dataset.id); go(''); } catch (err) { toast(errMsg(err, "Couldn't cancel the game.")); } return; }
  if (a === 'delacct') { S.editing = 'delete'; render(); document.getElementById('pwdel')?.focus(); return; }
  if (a === 'newtour') {
    const name = S.tname.trim().slice(0, 40) || 'Flops tournament';
    const id = newId('t');
    el.disabled = true;
    try { await api.createTour({ id, name, host: S.me, deals: +S.form.deals || 5, status: 'open', players: [], createdAt: Date.now() }); S.tname = ''; go('t-' + id); }
    catch (err) { toast(errMsg(err, "Couldn't create the tournament.")); el.disabled = false; }
    return;
  }

  const t = S.tours[S.route.id];
  if (!t) return;
  if (a === 'tjoin') { try { await api.joinTour(t.id); } catch (err) { toast(errMsg(err, "Couldn't join. Try again.")); } return; }
  if (a === 'tleave') { try { await api.leaveTour(t.id); } catch (err) { toast(errMsg(err, "Couldn't leave. Try again.")); } return; }
  if (a === 'tcancel' && t.host === S.me) { try { await api.deleteTour(t.id); go('tours'); } catch (err) { toast(errMsg(err, "Couldn't cancel.")); } return; }
  if (a === 'tstart' && t.host === S.me) {
    const ps = Object.keys(S.entrants[t.id] || {});
    if (ps.length < 2) return;
    el.disabled = true; el.textContent = 'Dealing matches…';
    const now = Date.now(), games = [];
    let n = 0;
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) {
        const [p1, p2] = Math.random() < 0.5 ? [ps[i], ps[j]] : [ps[j], ps[i]];
        games.push({ id: newId('g'), p1, p2, status: 'playing', deals: t.deals, deal: 1, seed: randHex(16), picks: {}, tid: t.id, tname: t.name, createdAt: now + n++, updatedAt: now });
      }
    try { await api.startTour(t.id, games, ps); }
    catch (err) { toast(errMsg(err, "Couldn't start the tournament. Try again.")); el.disabled = false; }
  }
}

/* ---------------- chat (online matches) ---------------- */
const chatEl = document.getElementById('chat'), chatMsgs = document.getElementById('chat-msgs');
const chatForm = document.getElementById('chat-form'), chatInput = document.getElementById('chat-input');
function seenAt(gid) { try { return +localStorage.getItem('flops-seen-' + gid) || 0; } catch { return 0; } }
function unread(gid) { const seen = seenAt(gid); return (S.msgs[gid] || []).filter(m => m.uid !== S.me && m.at > seen).length; }
function markSeen(gid) {
  const ms = S.msgs[gid] || [];
  if (ms.length) try { localStorage.setItem('flops-seen-' + gid, ms[ms.length - 1].at); } catch {}
}
/** Listen to the open match's messages; stop when leaving it. */
function syncChat() {
  const id = S.api && S.route.view === 'game' ? S.route.id : null;
  if ((S.csub && S.csub.id) === id) return;
  if (S.csub) { S.csub.off(); S.csub = null; }
  closeChat();
  if (!id) return;
  const off = S.api.watchMessages(id, ms => {
    S.msgs[id] = ms;
    if (S.chatOpen) { markSeen(id); renderChat(); }
    render();
  }, err => console.error(err));
  S.csub = { id, off };
}
function renderChat() {
  const g = S.games[S.route.id];
  if (!g) return;
  const ms = S.msgs[g.id] || [];
  chatMsgs.innerHTML = ms.length
    ? ms.map(m => `<div class="msg ${m.uid === S.me ? 'me' : ''}"><div class="who">${nm(m.uid, esc(m.uid === S.me ? 'You' : want(m.uid)))}</div><div class="txt">${esc(m.text)}</div></div>`).join('')
    : '<div class="empty">No messages yet. Say hi.</div>';
  chatMsgs.scrollTop = chatMsgs.scrollHeight;
  chatForm.hidden = !seatOf(g);
}
function openChat() {
  if (!S.csub) return;
  S.chatOpen = true; chatEl.hidden = false;
  markSeen(S.csub.id); renderChat(); render();
}
function closeChat() {
  if (!S.chatOpen) return;
  S.chatOpen = false; chatEl.hidden = true;
  if (S.csub) render();
}
chatEl.addEventListener('click', e => { const bd = e.target.closest('[data-act=badge]'); if (bd) return showBadge(bd); if (e.target === chatEl || e.target.closest('[data-chat=close]')) closeChat(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.chatOpen) closeChat(); });
chatForm.addEventListener('submit', async e => {
  e.preventDefault();
  const text = chatInput.value.trim().slice(0, 200);
  if (!text || !S.csub) return;
  chatInput.value = '';
  try { await S.api.sendMessage(S.csub.id, text); }
  catch (err) { chatInput.value = text; toast(errMsg(err, "Couldn't send. Try again.")); }
});

/* ---------------- data wiring ---------------- */
// Your games come from two live queries (you as p1, you as p2), plus tournament games and any single match you open by link.
function mergeGames() {
  S.games = Object.assign({}, ...Object.values(S.tgames), S.gx, S.g1, S.g2);
  if (!INVITE_LINKS) clearLinkGames();
  scheduleAch();
  countWins();
}
/** While invite links are off, delete your own link games nobody has joined (made before links were turned off). */
const clearedLinks = new Set();
function clearLinkGames() {
  if (!S.api) return;
  for (const g of Object.values(S.games)) {
    if (g.p1 === S.me && !g.p2 && !g.tid && !clearedLinks.has(g.id)) {
      clearedLinks.add(g.id);
      S.api.deleteGame(g.id).catch(() => {});
    }
  }
}

function subscribeTour(id) {
  if (!S.api) return;
  const offs = [
    S.api.watchEntrants(id, m => { S.entrants[id] = m; render(); }, () => {}),
    S.api.watchTourGames(id, m => { S.tgames[id] = m; mergeGames(); render(); }, () => {}),
  ];
  S.tsub = { id, off: () => offs.forEach(f => f()) };
}
/** Watch the open match directly, so invite links work before you're one of its players. */
function syncGameSub() {
  const id = S.api && S.route.view === 'game' ? S.route.id : null;
  if ((S.xsub && S.xsub.id) === id) return;
  if (S.xsub) { S.xsub.off(); S.xsub = null; S.gx = {}; mergeGames(); }
  if (!id) return;
  const off = S.api.watchGame(id, g => {
    S.gx = g ? { [id]: g } : {};
    if (S.netState === 'loading' && !g) S.netState = 'ok';
    mergeGames(); render();
  }, err => console.error(err));
  S.xsub = { id, off };
}

async function boot() {
  applyPrefs();
  applyLook();
  // Always open on Home. Phones reopen the last address (e.g. #practice), so only
  // match and tournament links (#g-…, #t-…), which are used for invites, are kept.
  if (location.hash && !/^#[gt]-/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  S.route = parseRoute();
  try { S.form.name = localStorage.getItem('flops-name') || ''; } catch {}
  if (S.route.view === 'game' && INVITE_LINKS) {
    rememberInvite(S.route.id, S.route.from);
    if (!S.form.name) S.authMode = 'signup'; // new on this phone: start on Create account
  }
  render();

  let fb = null;
  try { fb = await connect(); } catch (err) { console.error(err); S.netState = 'error'; return render(); }
  if (!fb) { S.netState = 'off'; applyLook(); return render(); }
  S.fb = fb;
  fb.onUser(async user => {
    if (!user) { S.auth = 'out'; S.ach = null; applyLook(); return render(); }
    if (!user.emailVerified) { S.auth = 'verify'; return render(); }
    await fb.freshToken().catch(() => {}); // offline: carry on, the database will catch up
    startOnline();
  });
}
let started = false;
/** Logged in with a verified email: load the profile and start the live lists. */
async function startOnline() {
  if (started) return;
  started = true;
  S.auth = 'in';
  const api = S.api = S.fb.backend(); S.me = api.me;
  // Show the profile saved on this phone straight away; the server copy replaces it when it arrives.
  const saved = readJSON('flops-prof-' + S.me);
  if (saved && saved.username) applyProfile(saved);
  render();
  loadProfile(api);

  const slow = setTimeout(() => { if (S.netState === 'loading') { S.netState = 'slow'; render(); } }, 10000);
  watchGames(() => clearTimeout(slow));
  api.watchTours(m => { S.tours = m; render(); }, () => {});
  if (S.route.view === 'tour') subscribeTour(S.route.id);
  syncGameSub();
  syncChat();
}
function readJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }
function applyProfile(prof) {
  S.myName = prof.name || ''; S.myHandle = prof.username || '';
  S.hidden = { ...(prof.hidden || {}), ...S.hidden };
  if (prof.ach) S.ach = prof.ach;
  takeLook(prof.look);
  applyLook();
  S.profileIn = true;
  if (S.myName) { S.names[S.me] = S.myName; S.form.name = S.myName; }
}
/** Ask the server for your profile, retrying until it answers (a dropped connection is not "no username"). */
let profTimer = null;
async function loadProfile(api, tries = 0) {
  if (S.api !== api) return;
  clearTimeout(profTimer); profTimer = null;
  try {
    const prof = await api.myProfile();
    applyProfile(prof);
    if (S.myHandle) { if (prof.ach) scheduleAch(); else initAch(); }
    if (S.myHandle) loadWins(prof.wins);
    if (isAdmin()) loadRace(true);
    try { localStorage.setItem('flops-prof-' + S.me, JSON.stringify({ name: S.myName, username: S.myHandle, hidden: S.hidden })); } catch {}
    if (!resumeInvite()) render(); // a link opened before signing up: go back to it
  } catch (err) {
    console.warn('Profile not loaded yet', err);
    if (tries >= 2 && !S.profileIn && S.netState === 'loading') { S.netState = 'slow'; render(); }
    profTimer = setTimeout(() => loadProfile(api, tries + 1), Math.min(15000, 1000 * 2 ** tries));
  }
}
/** Your games list. If the connection drops it reconnects by itself instead of staying empty. */
let gamesOff = null, gamesRetry = 0;
function watchGames(onLive) {
  if (gamesOff) gamesOff();
  gamesOff = S.api.watchMyGames((which, m, fromCache) => {
    if (!fromCache) { onLive && onLive(); gamesRetry = 0; S.netState = 'ok'; }
    S.gamesIn = true; S[which] = m; mergeGames(); render();
  }, err => {
    console.error(err); onLive && onLive();
    S.netState = 'error'; render();
    if (gamesOff) { gamesOff(); gamesOff = null; }
    setTimeout(() => { if (!gamesOff && S.api) watchGames(); }, Math.min(30000, 2000 * 2 ** gamesRetry++));
  });
}
// Back in the app after a while: if the games list gave up, start it again now.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !S.api) return;
  if (!gamesOff || S.netState === 'error') { gamesRetry = 0; watchGames(); }
  if (profTimer) loadProfile(S.api); // was waiting to retry: try now
});
boot();

/* ---------------- self-update ----------------
   Phones keep a saved copy of the app, so after each release they could show the old version for a while.
   version.json is always fetched fresh; if it names a newer version, reload once at a fresh address.
   Keep version.json in step with VERSION above. */
async function checkUpdate() {
  try { await findUpdate(); } finally { S.updateChecked = true; if (!S.update) hideSplash(); }
}
async function findUpdate() {
  try {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 3000); // don't hold up the launch screen on a bad connection
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store', signal: ctl.signal });
    if (!r.ok) return;
    const v = (await r.json()).version;
    if (!v || v === VERSION) return;
    try { if (sessionStorage.getItem('flops-update') === v) return; } catch {} // already tried this version; don't loop
    S.update = v;
    applyUpdate();
  } catch {}
}
function applyUpdate() {
  // Never reload in the middle of a match; wait until you leave it (onRoute calls this again).
  if (!S.update || S.route.view === 'game' || S.route.view === 'practice') return false;
  try { sessionStorage.setItem('flops-update', S.update); } catch {}
  location.replace(location.pathname + '?v=' + encodeURIComponent(S.update) + location.hash);
  return true;
}
checkUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
// Back from the email app on the "Check your email" screen: if the link was tapped, carry on without asking.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || S.auth !== 'verify' || !S.fb) return;
  try { if (await S.fb.checkVerified()) startOnline(); } catch {}
});
// Keep "5m ago" labels fresh on the home screen.
setInterval(() => { if (S.route.view === 'home' && !document.hidden) render(); }, 60000);
