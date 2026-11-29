# Flops

Heads-up, five-board Omaha for your phone. Play friends live from their own devices, run round-robin tournaments, or practise against a bot.

## Rules

- Two players. Each is dealt **10 hole cards** that only they can see.
- **Five boards** of five cards are dealt face up from the same deck, one below another, no burns.
- Split your 10 cards into **five pairs**, one pair per board. A card can only be used once.
- As in Omaha, each board's hand uses **exactly two** of your cards and **exactly three** board cards.
- Each board won is **1 point**. A tied board is ½ each. Winning all five boards (a **scoop**) adds a **+2 bonus**, so 7 points.
- Both players lock in their boards, then everything is revealed and scored.

## Project layout

```
index.html            Page shell; loads fonts, Firebase and the app
styles.css            All styling (phone-first)
cards.js              Game logic: hand evaluator, seeded deals, scoring, practice bot
app.js                Screens and controls: lobby, table, tournaments, practice
backend.js            Online play through Firebase (Firestore + anonymous sign-in)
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
2. **Authentication:** Build → Authentication → Get started → Sign-in method → enable **Anonymous**.
3. **Database:** Build → Firestore Database → Create database. Pick a location near you, start in **production mode**.
4. **Rules:** In Firestore → **Rules**, replace everything with the contents of `firestore.rules`, then **Publish**.
5. **Web app config:** Project settings (gear icon) → *Your apps* → click the **</>** (Web) icon, register an app, and copy the `firebaseConfig` values into `firebase-config.js`. Commit and push.
6. **Allow your domain:** Authentication → Settings → **Authorized domains** → add `<your-username>.github.io`.

Open the site, choose a name, and send the link to your friends.

> The Firebase config values are not secret. They only identify your project, and `firestore.rules` controls who can read and write.

## Playing

- **Open a table** creates a match (1, 3, 5 or 9 deals). Friends see it under *Open tables* and tap **Join**.
- On your turn: tap a board, then tap two cards from your hand. Tap a placed card to take it back. **Lock in** when all five boards are set.
- The match screen fits on one phone screen: your opponent's cards face down at the top, the five boards in the middle, your 10 cards in a row at the bottom.
- **Chat:** in an online match, tap the speech bubble to message your opponent. A red badge shows unread messages.
- **Tournaments:** name one and create it. Players tap **Join**, and the host taps **Start**. Every player gets one match against every other player. Standings rank by match wins (draw = ½), then board-point difference.
- On a phone, use *Add to Home Screen* so Flops opens like an app.

## Good to know

- **Updating from an older version?** Paste `firestore.rules` into Firebase again and **Publish**, or chat messages won't send.

- **Identity is per device.** Anonymous sign-in remembers you in that browser. If you clear site data or switch phones, you appear as a new player.
- **Hidden cards are trust-based.** Both phones compute the deal from a shared seed stored with the match, and the app only shows you your own hand. Someone with developer tools could work out the other hand, so this suits friendly games, not real-money play.
- **Cost:** a group of friends will stay well inside Firebase's free Spark plan.

## Running locally

ES modules need a web server (opening the file directly won't work):

```
python3 -m http.server 8000
```

Then open <http://localhost:8000>. To test online play locally, add `localhost` to Firebase's authorized domains (it usually is by default).
