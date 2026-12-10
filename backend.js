// Online play through Firebase: Firestore + email/password accounts with email verification.
// connect() resolves null when Firebase isn't configured; the app then runs in practice-only mode.
import { firebaseConfig } from './firebase-config.js?v=7';

export async function connect() {
  const fb = window.firebase;
  if (!firebaseConfig || !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('PASTE')) return null;
  if (!fb || !fb.auth || !fb.firestore) throw new Error("Firebase didn't load (offline, or blocked by a content blocker)");
  fb.initializeApp(firebaseConfig);
  const auth = fb.auth();
  const db = fb.firestore();
  // Keep a copy of your games and profile on the phone, so the app opens with them even on a weak connection.
  try { await db.enablePersistence({ synchronizeTabs: true }); } catch (err) { console.warn('No offline cache:', err.code || err); }

  return {
    /** cb(user or null) whenever someone logs in or out. */
    onUser: cb => auth.onAuthStateChanged(cb),
    async signUp(email, password) {
      const cred = await auth.createUserWithEmailAndPassword(email, password);
      await cred.user.sendEmailVerification();
    },
    signIn: (email, password) => auth.signInWithEmailAndPassword(email, password),
    resetPassword: email => auth.sendPasswordResetEmail(email),
    resendVerification: () => auth.currentUser.sendEmailVerification(),
    /** Re-check verification after the player taps the link in their email. Resolves true once verified. */
    async checkVerified() {
      await auth.currentUser.reload();
      if (!auth.currentUser.emailVerified) return false;
      await auth.currentUser.getIdToken(true); // refresh so the database sees the verified email
      return true;
    },
    /** The login pass the database reads says whether the email is verified, and it's only renewed hourly.
        If the account is verified but the pass still says it isn't (verified while the app was closed), renew it now. */
    async freshToken(force) {
      const u = auth.currentUser;
      if (!u) return;
      if (force || !(await u.getIdTokenResult()).claims.email_verified) await u.getIdToken(true);
    },
    signOut: () => auth.signOut(),
    email: () => (auth.currentUser && auth.currentUser.email) || '',
    /** The game backend for the logged-in, verified player. */
    backend: () => makeBackend(db, auth, auth.currentUser.uid, fb),
  };
}

function makeBackend(db, auth, me, fb) {
  const toMap = s => { const m = {}; s.docs.forEach(d => (m[d.id] = d.data())); return m; };
  const now = () => Date.now();
  const nameCache = {};

  return {
    me,

    /* ---- profile: display name + unique @username ---- */
    /** Your profile, or {} only when the server confirms you haven't made one yet.
        Throws when it can't be checked (e.g. no connection), so a slow start never looks like a new account. */
    async myProfile() {
      const s = await db.doc('players/' + me).get();
      if (s.exists) return s.data();
      if (s.metadata.fromCache) throw new Error('profile not reachable');
      return {};
    },
    /** Claim a username and save your name in one go. Resolves 'ok' or 'taken'. */
    claimHandle(handle, name) {
      const ref = db.doc('usernames/' + handle);
      return db.runTransaction(async tx => {
        const s = await tx.get(ref);
        if (s.exists && s.data().uid !== me) return 'taken';
        if (!s.exists) tx.set(ref, { uid: me, at: now() });
        tx.set(db.doc('players/' + me), { name, username: handle, updatedAt: now() }, { merge: true });
        nameCache[me] = { name, username: handle };
        return 'ok';
      });
    },
    /** Your win count against real players, so others can show your rank badge. */
    setWins(wins) { return db.doc('players/' + me).set({ wins, updatedAt: now() }, { merge: true }); },
    async setName(name) {
      await db.doc('players/' + me).set({ name, updatedAt: now() }, { merge: true });
      nameCache[me] = { ...nameCache[me], name };
    },
    /** Username → player id, or null. */
    async lookupHandle(handle) {
      const s = await db.doc('usernames/' + handle).get();
      return s.exists ? s.data().uid : null;
    },
    /** Map of id → { name, username, wins } for other players. fresh: read the database again instead of the saved copy. */
    async profiles(ids, fresh) {
      const out = {};
      await Promise.all(ids.map(async id => {
        if (!fresh && id in nameCache) { out[id] = nameCache[id]; return; }
        try { const s = await db.doc('players/' + id).get(); const d = s.exists ? s.data() : {}; nameCache[id] = { name: d.name || '', username: d.username || '', wins: d.wins || 0 }; out[id] = d; }
        catch { if (id in nameCache) out[id] = nameCache[id]; }
      }));
      return out;
    },
    /** Confirm the password, then remove your username, profile and the account itself. */
    async deleteAccount(handle, password) {
      const user = auth.currentUser;
      await user.reauthenticateWithCredential(fb.auth.EmailAuthProvider.credential(user.email, password));
      const batch = db.batch();
      if (handle) batch.delete(db.doc('usernames/' + handle));
      batch.delete(db.doc('players/' + me));
      await batch.commit();
      await user.delete();
    },

    /* ---- live lists ---- */
    /** Your games: two queries (you as p1, you as p2). next(which, map, fromCache). */
    watchMyGames(next, error) {
      // includeMetadataChanges: also hear the server's "your saved copy is right" confirmation,
      // which carries no new data; without it the app can't tell it's connected when nothing changed.
      const q = seat => db.collection('games').where(seat, '==', me).limit(200)
        .onSnapshot({ includeMetadataChanges: true }, s => next(seat === 'p1' ? 'g1' : 'g2', toMap(s), s.metadata.fromCache), error);
      const offs = [q('p1'), q('p2')];
      return () => offs.forEach(f => f());
    },
    /** One match by id (for invite links). next(game or null). */
    watchGame(gid, next, error) {
      return db.doc('games/' + gid).onSnapshot(s => next(s.exists ? s.data() : null), error);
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
    /** Give up the match; seat is 'p1' or 'p2'. */
    resign(gid, seat) { return db.doc('games/' + gid).update({ resigned: seat, status: 'done', updatedAt: now() }); },
    /** Invites: 'playing' (accepted), 'declined' or 'cancelled'. */
    setStatus(gid, status) { return db.doc('games/' + gid).update({ status, updatedAt: now() }); },
    markDone(gid) { return db.doc('games/' + gid).update({ status: 'done' }); },
    /** Your chosen background and card back, saved on your profile so they follow you to other devices. */
    setLook(look) { return db.doc('players/' + me).set({ look }, { merge: true }); },
    /** Achievement counters. fn(current or undefined) returns the new counters, or null for no change.
        Runs as a transaction so two phones can't count the same match twice. Resolves the saved counters. */
    updateAch(fn) {
      const ref = db.doc('players/' + me);
      return db.runTransaction(async tx => {
        const s = await tx.get(ref);
        if (!s.exists) return null;
        const cur = s.data().ach, next = fn(cur);
        if (next) tx.update(ref, { ach: next });
        return next || cur || null;
      });
    },
    /** Every player with their achievement counters (for the private Challenge screen). Map of id → profile. */
    async racers() { return toMap(await db.collection('players').limit(500).get()); },
    /** Every online match ever played (for the private Players screen in Developer mode). Map of id → game. */
    async allGames() { return toMap(await db.collection('games').get()); },
    /** Every match a player has been in, to count their achievements again. Map of id → game. */
    async gamesOf(uid) {
      const [a, b] = await Promise.all(['p1', 'p2'].map(seat => db.collection('games').where(seat, '==', uid).get()));
      return { ...toMap(a), ...toMap(b) };
    },
    /** Hide a finished match from your own archive (saved on your profile, so it syncs across devices). */
    hideGame(gid) { return db.doc('players/' + me).set({ hidden: { [gid]: true } }, { merge: true }); },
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
    /** Post a message and keep the latest one on the match, for the home screen. */
    sendMessage(gid, text) {
      const at = now(), batch = db.batch();
      batch.set(db.collection(`games/${gid}/messages`).doc(), { uid: me, text, at });
      batch.update(db.doc('games/' + gid), { lastMsg: { uid: me, text, at }, updatedAt: at });
      return batch.commit();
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
