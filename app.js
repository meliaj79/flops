// Flops UI: lobby, match table, tournaments, practice. Renders from state `S`; all online writes go through backend.js.
import { RN, SUITS, SYM, SUIT_NAMES, rv, bestOmaha, handName, dealCards, randHex, newId, scoreDeal, matchTotals, fmt, botPicks } from './cards.js';
import { connect } from './backend.js';

const S = {
  api: null, me: null, myName: '', netState: 'loading',
  games: {}, tours: {}, entrants: {}, tgames: {},
  names: {}, pending: new Set(),
  drafts: {}, active: {}, sortBy: 'suit',
  practice: null, route: { view: 'home' }, tsub: null, tname: '', nameDraft: '',
};
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const online = () => !!(S.api && S.myName);

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2800);
}

/* ---------------- names ---------------- */
function nameOf(id) {
  if (!id) return 'Open seat';
  if (id === 'bot') return 'House bot';
  if (id === S.me || id === 'you') return 'You';
  return S.names[id] || 'Player';
}
let wantIds = new Set();
function want(id) { if (id && id !== 'bot' && id !== 'you') wantIds.add(id); return nameOf(id); }
async function resolveNames() {
  const miss = [...wantIds].filter(i => !(i in S.names) && !S.pending.has(i));
  wantIds = new Set();
  if (!miss.length || !S.api) return;
  miss.forEach(i => S.pending.add(i));
  const ps = await S.api.profiles(miss).catch(() => ({}));
  miss.forEach(i => (S.names[i] = ps[i] || ''));
  render();
}

/* ---------------- cards ---------------- */
function cardHTML(c, cls = '', attrs = '') {
  if (!c) return `<span class="card slot ${cls}" ${attrs}></span>`;
  const r = c[0] === 'T' ? '10' : c[0];
  return `<span class="card s-${c[1]} ${cls}" ${attrs} aria-label="${RN[rv(c)]} of ${SUIT_NAMES[c[1]]}"><span class="r">${r}</span><span class="s">${SYM[c[1]]}</span></span>`;
}
function sortHand(h) {
  const a = h.slice();
  if (S.sortBy === 'suit') a.sort((x, y) => SUITS.indexOf(x[1]) - SUITS.indexOf(y[1]) || rv(y) - rv(x));
  else a.sort((x, y) => rv(y) - rv(x) || SUITS.indexOf(x[1]) - SUITS.indexOf(y[1]));
  return a;
}

/* ---------------- routing (#g-<id>, #t-<id>, #practice, #rules) ---------------- */
function parseRoute() {
  const h = location.hash.replace('#', '');
  if (h.startsWith('g-')) return { view: 'game', id: h.slice(2) };
  if (h.startsWith('t-')) return { view: 'tour', id: h.slice(2) };
  if (h === 'practice') return { view: 'practice' };
  if (h === 'rules') return { view: 'rules' };
  return { view: 'home' };
}
function go(hash) { if (location.hash === '#' + hash || (!hash && !location.hash)) onRoute(); else location.hash = hash; }
function onRoute() {
  S.route = parseRoute();
  if (S.tsub && !(S.route.view === 'tour' && S.route.id === S.tsub.id)) { S.tsub.off(); S.tsub = null; }
  if (S.route.view === 'tour' && !S.tsub) subscribeTour(S.route.id);
  if (S.route.view === 'practice' && !S.practice) startPractice();
  render(); window.scrollTo(0, 0);
}
window.addEventListener('hashchange', onRoute);

/* ---------------- render ---------------- */
function render() {
  const v = S.route.view;
  let html = '';
  if (v === 'home') html = renderHome();
  else if (v === 'rules') html = renderRules(true);
  else if (v === 'practice') html = renderGame(S.practice);
  else if (v === 'game') html = S.games[S.route.id] ? renderGame(S.games[S.route.id]) : renderMissing('match');
  else if (v === 'tour') html = S.tours[S.route.id] ? renderTour(S.tours[S.route.id]) : renderMissing('tournament');
  app.innerHTML = html;
  const ti = document.getElementById('tname'); if (ti) ti.value = S.tname;
  const ni = document.getElementById('pname'); if (ni) ni.value = S.nameDraft;
  resolveNames();
}
function renderMissing(what) {
  return `${backBar()}<div class="empty">${S.netState === 'loading' ? 'Loading the ' + what + '…' : 'This ' + what + ' was not found. It may have been cancelled.'}</div>`;
}
function backBar() { return `<div class="gbar"><button class="btn ghost sm" data-act="home">← Lobby</button><div class="grow"></div></div>`; }

function myTurnState(g) {
  const seat = g.p1 === S.me ? 'p1' : g.p2 === S.me ? 'p2' : null;
  if (!g.p2) return { label: 'Waiting', cls: 'wait' };
  if (matchTotals(g).done) return { label: 'Final', cls: 'done' };
  const P = (g.picks || {})['d' + g.deal] || {};
  if (seat && !P[seat]) return { label: 'Your move', cls: 'turn' };
  if (seat && P[seat] && !P[seat === 'p1' ? 'p2' : 'p1']) return { label: 'Locked in', cls: 'wait' };
  if (P.p1 && P.p2) return { label: seat ? 'Deal ready' : 'Revealed', cls: seat ? 'turn' : 'wait' };
  return { label: 'In play', cls: 'wait' };
}

function renderHome() {
  const all = Object.values(S.games).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const mine = all.filter(g => g.p1 === S.me || g.p2 === S.me);
  const live = mine.filter(g => !matchTotals(g).done);
  const finished = mine.filter(g => g.p2 && matchTotals(g).done).slice(0, 8);
  const open = all.filter(g => !g.p2 && g.p1 !== S.me && !g.tid);
  const tours = Object.values(S.tours).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const on = online();
  const dis = on ? '' : 'disabled';

  const gameItem = g => {
    const st = myTurnState(g), opp = g.p1 === S.me ? g.p2 : g.p1, t = matchTotals(g);
    const myS = g.p1 === S.me ? t.p1 : t.p2, opS = g.p1 === S.me ? t.p2 : t.p1;
    return `<button class="item" data-act="open" data-id="${esc(g.id)}"><div class="grow"><div class="t">vs ${esc(want(opp))}</div><div class="small muted">${g.tid ? esc(g.tname || 'Tournament') + ' · ' : ''}Deal ${Math.min(g.deal, g.deals)} of ${g.deals}${g.p2 ? ` · <span class="num">${fmt(myS)}–${fmt(opS)}</span>` : ''}</div></div><span class="pill ${st.cls}">${st.label}</span></button>`;
  };

  let notice = '';
  if (S.netState === 'off') notice = `<div class="note">Online play isn't set up yet (add your Firebase config in <b>firebase-config.js</b>). Practice mode works.</div>`;
  else if (S.netState === 'error') notice = `<div class="note">Couldn't connect to the game server. Check your connection and reload. Practice mode still works.</div>`;
  else if (S.netState === 'slow') notice = `<div class="note">Can't reach the game server yet. Lists may be out of date.</div>`;

  const namePanel = S.api && !S.myName ? `
    <section class="panel"><div class="eyebrow">Pick a table name</div>
      <div class="small muted">Friends see this name in the lobby.</div>
      <form class="namebox" data-form="name"><input type="text" id="pname" maxlength="24" placeholder="e.g. Jules" autocomplete="nickname"><button class="btn" type="submit">Save</button></form>
    </section>` : '';

  return `
  <header class="brand"><div><div class="logo">Flops<span>.</span></div><div class="tag">10 cards · 5 boards · heads up</div></div><button class="linkbtn" data-act="rules">How to play</button></header>
  <div class="stack">
    ${notice}${namePanel}
    <section class="panel">
      <label class="field" for="deals">Match length
        <select id="deals"><option value="1">1 deal</option><option value="3">3 deals</option><option value="5" selected>5 deals</option><option value="9">9 deals</option></select>
      </label>
      <div class="row">
        <button class="btn grow" data-act="new" ${dis}>Open a table</button>
        <button class="btn ghost grow" data-act="practice">Practice vs bot</button>
      </div>
      ${S.myName ? `<div class="small muted">Playing as <b>${esc(S.myName)}</b> · <button class="linkbtn small" data-act="rename">change</button></div>` : ''}
    </section>

    <section class="stack" style="gap:10px"><div class="eyebrow">Your matches</div>
      <div class="list">${live.length ? live.map(gameItem).join('') : `<div class="empty">${S.netState === 'loading' ? 'Loading tables…' : 'No matches yet. Open a table, then tell a friend to open Flops and join it.'}</div>`}</div>
    </section>

    <section class="stack" style="gap:10px"><div class="eyebrow">Open tables</div>
      <div class="list">${open.length ? open.map(g => `<div class="item"><div class="grow"><div class="t">${esc(want(g.p1))}</div><div class="small muted">${g.deals} deal${g.deals > 1 ? 's' : ''}</div></div><button class="btn sm" data-act="join" data-id="${esc(g.id)}" ${dis}>Join</button></div>`).join('') : '<div class="empty">No one is waiting for an opponent right now.</div>'}</div>
    </section>

    <section class="stack" style="gap:10px"><div class="eyebrow">Tournaments</div>
      <div class="panel" style="gap:10px">
        <label class="field" for="tname">Tournament name<input type="text" id="tname" maxlength="40" placeholder="Friday Flops"></label>
        <button class="btn ghost" data-act="newtour" ${dis}>Create tournament</button>
        <div class="small muted">Round robin: everyone plays everyone once. Match length comes from the setting above.</div>
      </div>
      <div class="list">${tours.length ? tours.map(t => `<button class="item" data-act="opentour" data-id="${esc(t.id)}"><div class="grow"><div class="t">${esc(t.name)}</div><div class="small muted">Hosted by ${esc(want(t.host))} · ${t.deals} deals per match</div></div><span class="pill ${t.status === 'open' ? 'turn' : 'wait'}">${t.status === 'open' ? 'Sign-ups' : 'Running'}</span></button>`).join('') : '<div class="empty">No tournaments yet.</div>'}</div>
    </section>

    ${finished.length ? `<section class="stack" style="gap:10px"><div class="eyebrow">Finished</div><div class="list">${finished.map(gameItem).join('')}</div></section>` : ''}
  </div>
  <div class="footer">Flops · five-board Omaha</div>`;
}

function renderRules(full) {
  return `${full ? backBar() : ''}
  <section class="panel rules">
    <h2>How Flops works</h2>
    <p>Two players. Each gets <b>10 hole cards</b> that only they can see. Then <b>five boards</b> of five cards each are dealt face up from the same deck, no burns.</p>
    <p>Split your 10 cards into <b>five pairs</b>, one pair per board. Each card goes on exactly one board.</p>
    <p>Like Omaha, every board's hand uses <b>exactly two</b> of your cards and <b>exactly three</b> board cards.</p>
    <p>Each board you win is <b>1 point</b>. A tied board gives each player ½. Win all five and you <b>scoop</b>: +2 bonus, 7 points total.</p>
    <p class="muted">To play: tap a board to select it, then tap two cards from your hand. Tap a placed card to take it back. Lock in when all five boards are set. Hands are revealed once both players lock in.</p>
  </section>`;
}

/* ---------------- match table ---------------- */
function seatOf(g) { return g.local ? 'p1' : g.p1 === S.me ? 'p1' : g.p2 === S.me ? 'p2' : null; }

function renderGame(g) {
  if (!g) return renderMissing('match');
  const seat = seatOf(g);
  const opp = seat === 'p2' ? 'p1' : 'p2';
  const k = g.deal || 1;
  const T = matchTotals(g);
  const myTot = seat === 'p2' ? T.p2 : T.p1, opTot = seat === 'p2' ? T.p1 : T.p2;
  const themId = seat ? g[opp] : g.p2;

  if (!g.p2) {
    return `${backBar()}<div class="stack"><div class="panel"><div class="eyebrow">Table open · ${g.deals} deal${g.deals > 1 ? 's' : ''}</div><h2>Waiting for an opponent</h2><p class="muted" style="margin:0">Tell a friend to open Flops on their phone. Your table shows up under <b>Open tables</b> for them to join.</p>${g.p1 === S.me ? `<button class="btn ghost" data-act="cancel" data-id="${esc(g.id)}">Close this table</button>` : `<button class="btn" data-act="join" data-id="${esc(g.id)}" ${online() ? '' : 'disabled'}>Join this table</button>`}</div>${renderRules(false)}</div>`;
  }

  const d = dealCards(g.seed, k);
  const P = (g.picks || {})['d' + k] || {};
  const locked = seat && P[seat];
  const result = scoreDeal(g, k);
  const dkey = g.id + ':' + k;
  const hand = seat ? d[seat] : null;
  if (seat && !S.drafts[dkey]) S.drafts[dkey] = locked ? P[seat].slice() : Array(10).fill(null);
  const draft = seat ? (locked ? P[seat] : S.drafts[dkey]) : null;
  const active = S.active[dkey] ?? 0;
  const meLabel = seat ? 'You' : 'P1', themLabel = seat ? 'Them' : 'P2';

  const head = `
  <div class="gbar">
    <button class="btn ghost sm" data-act="home" aria-label="Back to lobby">←</button>
    <div class="grow"><div class="vs">${esc(seat ? 'You' : want(g.p1))} vs ${esc(want(themId))}</div><div class="small muted">${g.tid ? esc(g.tname || 'Tournament') + ' · ' : ''}Deal ${k} of ${g.deals}${g.local ? ' · practice' : ''}</div></div>
    <div class="score"><span>${fmt(myTot)}</span><span class="dash">–</span><span>${fmt(opTot)}</span></div>
  </div>`;

  const boards = d.boards.map((b, i) => {
    const mine = draft ? [draft[i * 2], draft[i * 2 + 1]] : [null, null];
    if (result) {
      const br = result.boards[i];
      const mySeat = seat || 'p1', opSeat = seat ? opp : 'p2';
      const mv = mySeat === 'p2' ? br.c : br.a, ov = mySeat === 'p2' ? br.a : br.c;
      const myPair = P[mySeat].slice(i * 2, i * 2 + 2), opPair = P[opSeat].slice(i * 2, i * 2 + 2);
      const iw = br.w === mySeat, ow = br.w === opSeat;
      const chip = br.w === 'tie' ? '<span class="res t">½–½</span>' : iw ? `<span class="res w">${meLabel} +1</span>` : `<span class="res l">${themLabel} +1</span>`;
      return `<div class="board"><div class="head"><span class="bn">BOARD ${i + 1}</span><span class="hn"></span>${chip}</div>
        <div class="cards">${b.map(c => cardHTML(c)).join('')}</div>
        <div class="line ${iw ? 'win' : ''}"><span class="who">${meLabel}</span>${myPair.map(c => cardHTML(c, 'flip')).join('')}<span class="hn">${esc(handName(mv))}</span></div>
        <div class="line ${ow ? 'win' : ''}"><span class="who">${themLabel}</span>${opPair.map(c => cardHTML(c, 'flip')).join('')}<span class="hn">${esc(handName(ov))}</span></div></div>`;
    }
    if (seat) {
      const preview = mine[0] && mine[1] ? handName(bestOmaha(mine, b)) : '';
      const isActive = !locked && i === active;
      const slots = mine.map((c, j) => (c ? cardHTML(c, '', locked ? '' : `role="button" tabindex="0" data-act="unplace" data-slot="${i * 2 + j}"`) : cardHTML(null))).join('');
      return `<div class="board ${isActive ? 'active' : ''}" ${locked ? '' : `role="button" tabindex="0" data-act="board" data-b="${i}"`}><div class="head"><span class="bn">BOARD ${i + 1}</span><span class="hn">${esc(preview || (isActive ? 'Tap two cards for this board' : ''))}</span></div><div class="cards">${b.map(c => cardHTML(c)).join('')}<span class="sep"></span>${slots}</div></div>`;
    }
    return `<div class="board"><div class="head"><span class="bn">BOARD ${i + 1}</span></div><div class="cards">${b.map(c => cardHTML(c)).join('')}</div></div>`;
  }).join('');

  let tray;
  if (result) {
    const mySeat = seat || 'p1';
    const mp = result[mySeat], op = result[mySeat === 'p1' ? 'p2' : 'p1'];
    const scoopMe = result.scoop === mySeat, scoopThem = result.scoop && !scoopMe;
    let verdict = '';
    if (T.done) verdict = myTot > opTot ? (seat ? 'You win the match' : `${want(g.p1)} wins`) : myTot < opTot ? (seat ? `${want(themId)} wins the match` : `${want(g.p2)} wins`) : 'Match drawn';
    tray = `<div class="tray"><div class="summary">
      <div class="eyebrow">Deal ${k} result</div>
      <div class="big num">${fmt(mp)} – ${fmt(op)}</div>
      ${scoopMe ? `<div class="scoop">${seat ? 'You' : 'P1'} scooped all five boards. +2 bonus</div>` : scoopThem ? `<div class="scoop">${seat ? 'They' : 'P2'} scooped all five boards. +2 bonus</div>` : ''}
      ${T.done ? `<div style="font-weight:700;font-size:18px">${esc(verdict)} <span class="num">${fmt(myTot)}–${fmt(opTot)}</span></div>` : ''}
      </div>
      ${T.done ? (g.local ? '<button class="btn wide" data-act="practice-new">Play another practice match</button>' : '<button class="btn wide ghost" data-act="home">Back to lobby</button>') : seat ? `<button class="btn wide" data-act="next">Deal ${k + 1}</button>` : ''}
    </div>`;
  } else if (seat && locked) {
    tray = `<div class="tray"><div class="summary"><div class="eyebrow">Locked in</div><div>Waiting for ${esc(want(themId))} to set their boards…</div></div></div>`;
  } else if (seat) {
    const placed = new Set(draft.filter(Boolean));
    const full = placed.size === 10;
    tray = `<div class="tray">
      <div class="trayhead"><span class="small muted">${full ? 'All boards set' : `Board ${active + 1}: tap ${draft[active * 2] ? 'one more card' : 'two cards'}`}</span>
      <span class="row" style="gap:6px"><button class="btn ghost sm" data-act="sort">${S.sortBy === 'suit' ? 'By rank' : 'By suit'}</button><button class="btn ghost sm" data-act="clear" ${placed.size ? '' : 'disabled'}>Clear</button></span></div>
      <div class="hand">${sortHand(hand).map(c => cardHTML(c, 'big' + (placed.has(c) ? ' used' : ''), placed.has(c) ? 'aria-disabled="true"' : `role="button" tabindex="0" data-act="place" data-card="${c}"`)).join('')}</div>
      <button class="btn wide" data-act="lock" ${full ? '' : 'disabled'}>Lock in</button>
    </div>`;
  } else {
    tray = `<div class="tray"><div class="summary small muted">You're watching this match. Hands show once both players lock in.</div></div>`;
  }

  const hist = T.hist.length > (result ? 1 : 0)
    ? `<div class="small muted num" style="padding-top:12px">${T.hist.map((h, i) => `D${i + 1} ${fmt(seat === 'p2' ? h.p2 : h.p1)}–${fmt(seat === 'p2' ? h.p1 : h.p2)}${h.scoop ? '*' : ''}`).join(' · ')}</div>`
    : '';
  if (T.done && !g.local && g.status !== 'done' && seat && S.api) S.api.markDone(g.id).catch(() => {});
  return head + `<div class="boards">${boards}</div>` + hist + tray;
}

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
      if (T.done) { r.pl++; if (T[a] > T[b]) r.w++; else if (T[a] < T[b]) r.l++; else r.d++; }
    });
  });
  const rank = Object.values(rows).sort((x, y) => (y.w + y.d / 2) - (x.w + x.d / 2) || (y.pts - y.ag) - (x.pts - x.ag) || y.pts - x.pts);
  return { rows: rank, games };
}

function renderTour(t) {
  const ents = Object.keys(S.entrants[t.id] || {});
  const isHost = t.host === S.me, joined = ents.includes(S.me);
  if (t.status === 'open') {
    return `${backBar()}<div class="stack"><div><div class="eyebrow">Tournament · sign-ups open</div><h2 style="font-size:30px;margin-top:4px">${esc(t.name)}</h2><div class="small muted">Hosted by ${esc(want(t.host))} · round robin · ${t.deals} deals per match</div></div>
      <section class="panel"><div class="eyebrow">Players (${ents.length})</div>
        <div class="list">${ents.length ? ents.map(id => `<div class="item"><div class="grow t">${esc(want(id))}</div>${id === t.host ? '<span class="pill wait">Host</span>' : ''}</div>`).join('') : '<div class="empty">No one has joined yet.</div>'}</div>
        ${joined ? `<button class="btn ghost" data-act="tleave">Leave tournament</button>` : `<button class="btn" data-act="tjoin" ${online() ? '' : 'disabled'}>Join tournament</button>`}
        ${isHost ? `<button class="btn" data-act="tstart" ${ents.length >= 2 ? '' : 'disabled'}>Start with ${ents.length} player${ents.length === 1 ? '' : 's'} (${(ents.length * (ents.length - 1)) / 2} matches)</button><button class="linkbtn" data-act="tcancel">Cancel tournament</button>` : '<div class="small muted">The host starts the tournament once everyone has joined.</div>'}
      </section></div>`;
  }
  const { rows, games } = standings(t);
  const doneCount = games.filter(g => matchTotals(g).done).length;
  const champ = games.length && doneCount === games.length && rows[0];
  const mine = games.filter(g => g.p1 === S.me || g.p2 === S.me);
  const others = games.filter(g => !(g.p1 === S.me || g.p2 === S.me));
  const gi = g => { const st = myTurnState(g), T = matchTotals(g); return `<button class="item" data-act="open" data-id="${esc(g.id)}"><div class="grow"><div class="t">${esc(want(g.p1))} vs ${esc(want(g.p2))}</div><div class="small muted">Deal ${Math.min(g.deal, g.deals)} of ${g.deals} · <span class="num">${fmt(T.p1)}–${fmt(T.p2)}</span></div></div><span class="pill ${st.cls}">${st.label}</span></button>`; };
  return `${backBar()}<div class="stack">
    <div><div class="eyebrow">Tournament · ${champ ? 'complete' : 'in progress'}</div><h2 style="font-size:30px;margin-top:4px">${esc(t.name)}</h2><div class="small muted">Round robin · ${t.deals} deals per match · ${doneCount} of ${games.length} matches finished</div></div>
    ${champ ? `<div class="note"><b>${esc(want(champ.id))}</b> ${champ.id === S.me ? 'win' : 'wins'} the tournament.</div>` : ''}
    <section class="panel"><div class="eyebrow">Standings</div><div class="tablewrap"><table>
      <thead><tr><th>#</th><th>Player</th><th class="n">P</th><th class="n">W</th><th class="n">D</th><th class="n">L</th><th class="n">Pts</th><th class="n">+/−</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${esc(want(r.id))}</td><td class="n">${r.pl}</td><td class="n">${r.w}</td><td class="n">${r.d}</td><td class="n">${r.l}</td><td class="n">${fmt(r.pts)}</td><td class="n">${r.pts - r.ag >= 0 ? '+' : ''}${fmt(r.pts - r.ag)}</td></tr>`).join('')}</tbody>
    </table></div><div class="small muted">Ranked by match wins (draw = ½), then board-point difference.</div></section>
    ${mine.length ? `<section class="stack" style="gap:10px"><div class="eyebrow">Your matches</div><div class="list">${mine.map(gi).join('')}</div></section>` : ''}
    ${others.length ? `<section class="stack" style="gap:10px"><div class="eyebrow">Other matches</div><div class="list">${others.map(gi).join('')}</div></section>` : ''}
  </div>`;
}

/* ---------------- practice ---------------- */
function startPractice(deals = 5) {
  S.practice = { id: 'practice-' + randHex(4), local: true, p1: 'you', p2: 'bot', deals, deal: 1, seed: randHex(16), picks: {} };
  botMove(S.practice);
}
function botMove(g) { const d = dealCards(g.seed, g.deal); g.picks['d' + g.deal] = { p2: botPicks(d.p2, d.boards) }; }

/* ---------------- actions ---------------- */
const currentGame = () => (S.route.view === 'practice' ? S.practice : S.games[S.route.id]);
const errMsg = (e, fallback) => (e && e.code === 'permission-denied' ? "You don't have permission to do that." : fallback);

app.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el) act(el.dataset.act, el, e); });
app.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-act]')) { e.preventDefault(); act(e.target.dataset.act, e.target, e); }
});
document.addEventListener('input', e => { if (e.target.id === 'tname') S.tname = e.target.value; if (e.target.id === 'pname') S.nameDraft = e.target.value; });
app.addEventListener('submit', async e => {
  if (e.target.dataset.form !== 'name') return;
  e.preventDefault();
  const name = S.nameDraft.trim().slice(0, 24);
  if (!name) return toast('Type a name first.');
  try { await S.api.setName(name); S.myName = name; S.names[S.me] = name; try { localStorage.setItem('flops-name', name); } catch {} render(); }
  catch (err) { toast(errMsg(err, "Couldn't save your name. Try again.")); }
});

async function act(a, el, e) {
  const g = currentGame();
  const api = S.api;
  switch (a) {
    case 'home': return go('');
    case 'rules': return go('rules');
    case 'rename': S.nameDraft = S.myName; S.myName = ''; return render();
    case 'practice': startPractice(+(document.getElementById('deals')?.value || 5)); return go('practice');
    case 'practice-new': startPractice(S.practice?.deals || 5); render(); return window.scrollTo(0, 0);
    case 'open': return go('g-' + el.dataset.id);
    case 'opentour': return go('t-' + el.dataset.id);
    case 'sort': S.sortBy = S.sortBy === 'suit' ? 'rank' : 'suit'; return render();
  }

  if (a === 'board' || a === 'place' || a === 'unplace' || a === 'clear') {
    if (!g) return;
    const dkey = g.id + ':' + g.deal, draft = S.drafts[dkey];
    if (!draft) return;
    if (a === 'board') { if (e.target.closest('[data-act=unplace]')) return; S.active[dkey] = +el.dataset.b; return render(); }
    if (a === 'clear') { S.drafts[dkey] = Array(10).fill(null); S.active[dkey] = 0; return render(); }
    if (a === 'unplace') { e.stopPropagation(); const s = +el.dataset.slot; draft[s] = null; S.active[dkey] = Math.floor(s / 2); return render(); }
    // place: fill the active board, or the next board with room
    const c = el.dataset.card;
    if (draft.includes(c)) return;
    let b = S.active[dkey] ?? 0;
    const hasRoom = i => !draft[i * 2] || !draft[i * 2 + 1];
    if (!hasRoom(b)) { const nb = [0, 1, 2, 3, 4].find(hasRoom); if (nb === undefined) return; b = nb; }
    if (!draft[b * 2]) draft[b * 2] = c; else draft[b * 2 + 1] = c;
    S.active[dkey] = hasRoom(b) ? b : ([1, 2, 3, 4].map(o => (b + o) % 5).find(hasRoom) ?? b);
    return render();
  }

  if (a === 'lock') {
    if (!g) return;
    const seat = seatOf(g), draft = S.drafts[g.id + ':' + g.deal];
    if (!seat || !draft || draft.some(x => !x)) return;
    if (g.local) { g.picks['d' + g.deal][seat] = draft.slice(); return render(); }
    el.disabled = true;
    try { await api.savePicks(g.id, g.deal, seat, draft.slice()); }
    catch (err) { toast(errMsg(err, "Couldn't save your boards. Check your connection and try again.")); el.disabled = false; }
    return;
  }
  if (a === 'next') {
    if (!g) return;
    const k = g.deal;
    if (!scoreDeal(g, k) || k >= g.deals) return;
    if (g.local) { g.deal = k + 1; botMove(g); render(); return window.scrollTo(0, 0); }
    el.disabled = true;
    try { await api.setDeal(g.id, k + 1); window.scrollTo(0, 0); }
    catch (err) { toast(errMsg(err, "Couldn't deal the next hand. Try again.")); el.disabled = false; }
    return;
  }
  if (!api) return;

  if (a === 'new') {
    const deals = +(document.getElementById('deals')?.value || 5), id = newId('g');
    el.disabled = true;
    try {
      await api.createGame({ id, p1: S.me, p2: null, status: 'waiting', deals, deal: 1, seed: randHex(16), picks: {}, tid: null, createdAt: Date.now(), updatedAt: Date.now() });
      go('g-' + id);
    } catch (err) { toast(errMsg(err, "Couldn't open a table. Try again.")); el.disabled = false; }
    return;
  }
  if (a === 'join') {
    const id = el.dataset.id;
    el.disabled = true;
    try {
      const r = await api.joinGame(id);
      if (r === 'ok') go('g-' + id);
      else { toast(r === 'gone' ? 'That table was closed.' : 'That table is already taken.'); el.disabled = false; }
    } catch (err) { toast(errMsg(err, "Couldn't join. Try again.")); el.disabled = false; }
    return;
  }
  if (a === 'cancel') { try { await api.deleteGame(el.dataset.id); go(''); } catch (err) { toast(errMsg(err, "Couldn't close the table.")); } return; }
  if (a === 'newtour') {
    const name = S.tname.trim().slice(0, 40) || 'Flops tournament';
    const deals = +(document.getElementById('deals')?.value || 5), id = newId('t');
    el.disabled = true;
    try { await api.createTour({ id, name, host: S.me, deals, status: 'open', players: [], createdAt: Date.now() }); S.tname = ''; go('t-' + id); }
    catch (err) { toast(errMsg(err, "Couldn't create the tournament.")); el.disabled = false; }
    return;
  }

  const t = S.tours[S.route.id];
  if (!t) return;
  if (a === 'tjoin') { try { await api.joinTour(t.id); } catch (err) { toast(errMsg(err, "Couldn't join. Try again.")); } return; }
  if (a === 'tleave') { try { await api.leaveTour(t.id); } catch (err) { toast(errMsg(err, "Couldn't leave. Try again.")); } return; }
  if (a === 'tcancel' && t.host === S.me) { try { await api.deleteTour(t.id); go(''); } catch (err) { toast(errMsg(err, "Couldn't cancel.")); } return; }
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

/* ---------------- data wiring ---------------- */
function subscribeTour(id) {
  if (!S.api) return;
  const offs = [
    S.api.watchEntrants(id, m => { S.entrants[id] = m; render(); }, () => {}),
    S.api.watchTourGames(id, m => { S.tgames[id] = m; Object.assign(S.games, m); render(); }, () => {}),
  ];
  S.tsub = { id, off: () => offs.forEach(f => f()) };
}

async function boot() {
  S.route = parseRoute();
  if (S.route.view === 'practice') startPractice();
  try { S.nameDraft = localStorage.getItem('flops-name') || ''; } catch {}
  render();

  let api = null;
  try { api = await connect(); } catch (err) { console.error(err); S.netState = 'error'; return render(); }
  if (!api) { S.netState = 'off'; return render(); }
  S.api = api; S.me = api.me;
  S.myName = await api.myName().catch(() => '');
  if (S.myName) S.names[S.me] = S.myName;

  const slow = setTimeout(() => { if (S.netState === 'loading') { S.netState = 'slow'; render(); } }, 10000);
  api.watchGames((m, fromCache) => {
    if (!fromCache) { clearTimeout(slow); S.netState = 'ok'; }
    Object.values(S.games).forEach(g => { if (g.tid && !m[g.id]) m[g.id] = g; }); // keep older tournament games
    S.games = m; render();
  }, err => { console.error(err); clearTimeout(slow); S.netState = 'error'; render(); });
  api.watchTours(m => { S.tours = m; render(); }, () => {});
  if (S.route.view === 'tour') subscribeTour(S.route.id);
  render();
}
boot();
