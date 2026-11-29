// Online play through Firebase (Firestore + anonymous sign-in).
// connect() resolves null when Firebase isn't configured; the app then runs in practice-only mode.
import { firebaseConfig } from './firebase-config.js';

export async function connect() {
  const fb = window.firebase;
  if (!fb || !firebaseConfig || !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('PASTE')) return null;
  fb.initializeApp(firebaseConfig);
  const auth = fb.auth();
  const db = fb.firestore();
  const cred = await auth.signInAnonymously();
  return makeBackend(db, cred.user.uid);
}

function makeBackend(db, me) {
  const toMap = s => { const m = {}; s.docs.forEach(d => (m[d.id] = d.data())); return m; };
  const now = () => Date.now();
  const nameCache = {};

  return {
    me,

    /* ---- player names ---- */
    async myName() {
      const s = await db.doc('players/' + me).get();
      return s.exists ? s.data().name || '' : '';
    },
    async setName(name) {
      await db.doc('players/' + me).set({ name, updatedAt: now() });
      nameCache[me] = name;
    },
    async profiles(ids) {
      const out = {};
      await Promise.all(ids.map(async id => {
        if (id in nameCache) { out[id] = nameCache[id]; return; }
        try { const s = await db.doc('players/' + id).get(); out[id] = nameCache[id] = s.exists ? s.data().name || '' : ''; }
        catch { out[id] = ''; }
      }));
      return out;
    },

    /* ---- live lists ---- */
    watchGames(next, error) {
      return db.collection('games').orderBy('createdAt', 'desc').limit(300)
        .onSnapshot(s => next(toMap(s), s.metadata.fromCache), error);
    },
    watchTours(next, error) {
      return db.collection('tournaments').orderBy('createdAt', 'desc').limit(40)
        .onSnapshot(s => next(toMap(s)), error);
    },
    watchEntrants(tid, next, error) {
      return db.collection(`tournaments/${tid}/entrants`).onSnapshot(s => next(toMap(s)), error);
    },
    watchTourGames(tid, next, error) {
      return db.collection('games').where('tid', '==', tid).onSnapshot(s => next(toMap(s)), error);
    },

    /* ---- matches ---- */
    createGame(g) { return db.doc('games/' + g.id).set(g); },
    // Dotted path so the opponent's picks for this deal are left alone.
    savePicks(gid, k, seat, cards) {
      return db.doc('games/' + gid).update({ [`picks.d${k}.${seat}`]: cards, updatedAt: now() });
    },
    // Idempotent: both players tapping "next deal" write the same number.
    setDeal(gid, k) { return db.doc('games/' + gid).update({ deal: k, updatedAt: now() }); },
    markDone(gid) { return db.doc('games/' + gid).update({ status: 'done' }); },
    deleteGame(gid) { return db.doc('games/' + gid).delete(); },
    /** Take the empty seat. Resolves 'ok', 'taken' or 'gone'. */
    joinGame(gid) {
      const ref = db.doc('games/' + gid);
      return db.runTransaction(async tx => {
        const s = await tx.get(ref);
        if (!s.exists) return 'gone';
        const d = s.data();
        if (d.p2 || d.p1 === me) return 'taken';
        tx.update(ref, { p2: me, status: 'playing', updatedAt: now() });
        return 'ok';
      });
    },

    /* ---- chat ---- */
    watchMessages(gid, next, error) {
      return db.collection(`games/${gid}/messages`).orderBy('at').limitToLast(100)
        .onSnapshot(s => next(s.docs.map(d => d.data())), error);
    },
    sendMessage(gid, text) {
      return db.collection(`games/${gid}/messages`).add({ uid: me, text, at: now() });
    },

    /* ---- tournaments ---- */
    async createTour(t) {
      await db.doc('tournaments/' + t.id).set(t);
      await db.doc(`tournaments/${t.id}/entrants/${me}`).set({ uid: me, joinedAt: now() });
    },
    joinTour(tid) { return db.doc(`tournaments/${tid}/entrants/${me}`).set({ uid: me, joinedAt: now() }); },
    leaveTour(tid) { return db.doc(`tournaments/${tid}/entrants/${me}`).delete(); },
    deleteTour(tid) { return db.doc('tournaments/' + tid).delete(); },
    /** Create every round-robin match, then mark the tournament running. */
    async startTour(tid, games, players) {
      for (let i = 0; i < games.length; i += 400) {
        const batch = db.batch();
        games.slice(i, i + 400).forEach(g => batch.set(db.doc('games/' + g.id), g));
        await batch.commit();
      }
      await db.doc('tournaments/' + tid).update({ status: 'running', players });
    },
  };
}
