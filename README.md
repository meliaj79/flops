# Flops

Heads-up, five-board Omaha for your phone. Play friends live from their own devices, run round-robin tournaments, or practise against a bot.

## Rules

- Two players. Each is dealt **10 hole cards** that only they can see.
- **Five boards** of five cards are dealt face up from the same deck, one below another, no burns.
- Split your 10 cards into **five pairs**, one pair per board. A card can only be used once.
- As in Omaha, each board's hand uses **exactly two** of your cards and **exactly three** board cards.
- Each board won is **1 point**. A tied board is 0.5 each. Winning all five boards (a **scoop**) adds a **+2 bonus**, so 7 points.
- Both players lock in their boards, then everything is revealed and scored.

## Project layout

```
index.html            Page shell; loads fonts, Firebase and the app
styles.css            All styling (phone-first)
cards.js              Game logic: hand evaluator, seeded deals, scoring, practice bot
app.js                Screens and controls: lobby, table, tournaments, practice
backend.js            Online play through Firebase (Firestore + email accounts)
firebase-config.js    Your Firebase project settings (fill this in)
firestore.rules       Database security rules (paste into Firebase)
```

There is no build step. The files are plain HTML, CSS and JavaScript modules.

## 1. Put it on GitHub Pages

1. Create a new repository on GitHub (for example `flops`) and upload these files.
2. In the repository, go to **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. After a minute your game is live at `https://<your-username>.github.io/flops/`.

Practice mode works straight away. Online play needs step 2.

## 2. Turn on online play (Firebase, free tier)

1. Go to <https://console.firebase.google.com>, click **Add project**, and follow the prompts. Google Analytics is not needed.
2. **Authentication:** Build → Authentication → Get started → Sign-in method → enable **Email/Password** (leave *Email link* and *Anonymous* off). Verification and password-reset emails are sent by Firebase; you can edit their wording under Authentication → **Templates**.
3. **Database:** Build → Firestore Database → Create database. Pick a location near you, start in **production mode**.
4. **Rules:** In Firestore → **Rules**, replace everything with the contents of `firestore.rules`, then **Publish**.
5. **Web app config:** Project settings (gear icon) → *Your apps* → click the **</>** (Web) icon, register an app, and copy the `firebaseConfig` values into `firebase-config.js`. Commit and push.
6. **Allow your domain:** Authentication → Settings → **Authorized domains** → add `<your-username>.github.io`.

Open the site, create an account, verify your email, choose a name and @username, and tell your friends your username.

> The Firebase config values are not secret. They only identify your project, and `firestore.rules` controls who can read and write.

## Playing

- **First open:** create an account with your email and a password, tap the link in the verification email, then pick your name and a unique **@username**. *Forgot your password?* on the log-in screen emails a reset link. Practice mode works without an account.
- **Username:** Usernames are first come, first served and can't be changed.
- **Home** lists your games: whose turn it is, the latest chat message, your score lead (green) or deficit (red), and when it was last played. Your turn comes first.
- **New game:** tap **NEW GAME**, choose the game, then pick an opponent: someone you've played recently, a friend found with 🔍 by @username, or the practice bot. Tap the flag box to **set a goal**: a number of hands, a points target, or both (whichever comes first). Then tap **Create**. You can also **invite with a link**.
- **At the table:** tap a board, then tap two cards from your hand. Tap a placed card to take it back. Tap **SET** when all five boards are filled.
- **Chat:** in an online match, tap the green speech bubble to message your opponent.
- **Tourneys:** create a tournament; players tap **Join**, and the host taps **Start**. Every player gets one match against every other player. Standings rank by match wins (draw = 0.5), then board-point difference.
- **Settings** (gear icon): vibration (Android), sound effects, four-color deck, change your name, how to play, delete account.
- On a phone, use *Add to Home Screen* so Flops opens like an app.

## Good to know

- **Updating from an older version?** Paste `firestore.rules` into Firebase again and **Publish** whenever it changes, or usernames and chat won't work.

- **Accounts work on any device.** Log in with the same email and password on a new phone and your games are there. Settings has **Log out** and **Delete account** (asks for your password).
- **Hidden cards are trust-based.** Both phones compute the deal from a shared seed stored with the match, and the app only shows you your own hand. Someone with developer tools could work out the other hand, so this suits friendly games, not real-money play.
- **Cost:** a group of friends will stay well inside Firebase's free Spark plan.

## Running locally

ES modules need a web server (opening the file directly won't work):

```
python3 -m http.server 8000
```

Then open <http://localhost:8000>. To test online play locally, add `localhost` to Firebase's authorized domains (it usually is by default).

## Privacy policy
`privacy.html` is published at https://meliaj79.github.io/flops/privacy.html and linked from Settings and the sign-up screen. Use that address in App Store Connect and Google Play Console. Update the page and its "Last updated" date if the app starts collecting anything new.

## Updates
The app checks `version.json` (always fetched fresh) when it opens and when you switch back to it. If the version there is newer than `VERSION` in `app.js`, it reloads itself once, but never in the middle of a match. When releasing, bump `VERSION`, `version.json` and the `?v=` numbers in `index.html` and `app.js` together.
