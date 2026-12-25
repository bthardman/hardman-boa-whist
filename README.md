<p align="center">
  <img src="public/logo/logo.png" alt="Hardman Boa-Whist" width="320" />
</p>

<p align="center">
  <strong>The Hardman family's favourite card game, now on your phone.</strong><br />
  <a href="https://hardman-boa-whist.pages.dev/">▶ Play it at hardman-boa-whist.pages.dev</a>
</p>

---

Boa-Whist is a trick-taking card game for 2–7 players. Everyone is dealt 7 cards, guesses how many tricks they'll win, and then tries to win **exactly** that many: no more, no fewer. Hearts are always trumps. Hit your bid and you score a point. First to the target score wins.

Each player uses their own phone. Open the link and you drop in at the table; the server deals the cards, checks every move and keeps score.

<p align="center">
  <img src="docs/screenshots/lobby.png" alt="Lobby: everyone waiting round the table" width="200" />
  <img src="docs/screenshots/bidding.png" alt="Bidding: how many tricks will you win?" width="200" />
  <img src="docs/screenshots/trick.png" alt="Playing a trick" width="200" />
  <img src="docs/screenshots/round-scores.png" alt="Round scores" width="200" />
</p>

## How to play

### 1. Join the table

1. Everyone opens **https://hardman-boa-whist.pages.dev/** on their own phone or computer. If nobody has played for a while, the game server takes up to a minute to wake up, but you don't have to wait for it.
2. Tap the logo to get to the table. While the server wakes you can pick who you are, practice or use the scoresheet, and everyone who's waiting joins the same table once it's ready. If there's no internet, a red banner says so.
3. The first time, tap who you are. Your device remembers you, so from then on your character **drops in at the table by itself**, on everyone's screen. Tap your character to make it jump.
4. When at least two people are there, anyone can press **Play**. There's a 3-second countdown, and anyone can cancel it. It's also cancelled automatically if someone joins, leaves or drops their connection. On your own, **Play** starts a [practice game](#practice) instead.

Not in the list? Tap **I'm not here** to [make a profile](#profiles), or **Just visiting** to play as a guest: type your name (up to 16 letters, and not a family member's or a computer player's) and you get a picture made from your initials. A guest's name is only for that visit; next time the device goes back to its usual owner.

> Everyone joins the same table, so there's no room code to share. If you arrive while a game is under way, you **watch it live** (everyone's cards stay hidden) and join the table automatically when it finishes.

### 2. Bid

Each round, every player is dealt **7 cards**. Starting with the first player (drawn at random each game) and going round the table, each player picks a bid from **0 to 7**: the number of tricks they think they'll win.

**The last bidder can't make the bids add up to 7.** There are exactly 7 tricks in a round, so this means at least one person is guaranteed to miss. The app greys out the forbidden number for the last bidder.

### 3. Play the tricks

- The first player leads any card. Everyone then plays one card in turn.
- **You must follow suit** if you can (play a card of the same suit that was led). If you can't, you may play anything, including a trump.
- **Hearts ♥ are always trumps.** The highest heart wins the trick. If no hearts were played, the highest card of the suit that was led wins.
- Aces are high (2 is lowest, A is highest).
- Whoever wins a trick leads the next one.

Under each player you'll see a tracker like **Won 1 of 2**: tricks won so far out of what they bid. Tap it to see the tricks they've won this round, card by card.

Players who have already played to the current trick (or already bid) are dimmed, so you can see who's still to go.

The top of the screen shows the **bid balance**, e.g. **Bids 9/7 · 2 over**: the total bid against the 7 tricks. Over means not everyone can make their bid; under means there are tricks to spare. The same appears on the table between tricks and in the 📊 scores.

**Reactions:** tap your own picture to send a quick reaction ("What a play", "Slider", "Ouch", "Haha", "Got 'em", "Incoming"). Everyone at the table sees it as a speech bubble, and your character jumps.

### 4. Score

After all 7 tricks, the round summary shows each player's bid and how many tricks they won:

| Result | Points |
| --- | --- |
| Won **exactly** the number of tricks you bid | **+1** |
| Won more or fewer than your bid | 0 |

The next round deals automatically after a short pause (or press **Deal round N** to skip ahead). The first bidder moves one seat clockwise every round.

### 5. Win

The first player to reach the target score (**5 points** by default) wins. If two or more players reach it on the same round with the same score, play continues until one player is ahead on their own.

When the game ends you can start a rematch with the same players, or tap **See everyone's stats**.

## Rules at a glance

| | |
| --- | --- |
| Players | 2–7 |
| Cards | Standard 52-card deck, 7 cards each, every round |
| Trumps | Hearts, always |
| Bids | 0–7; the last bidder can't make the total 7 |
| Follow suit? | Yes, if you can |
| Scoring | 1 point for hitting your bid exactly |
| Winning | First to the target score (1–5, default 5), with a clear lead |

## Profiles

The original eight are built in: nobody can change their names or photos, or delete them, and they never need a passcode. Anyone else can make a profile with **I'm not here** on the "Who's this?" screen.

Tap your name at the top of the lobby to:

- **sit out**, so you're not dealt in. Press **Join the table** to come back.
- **switch person**, if someone else is using the device.

If you made your own profile, you can also:

- **take or choose a photo.** Drag and zoom until your face fills the outline, and it's cut out to go on your character. It then shows everywhere: the table, the scores, the stats and the scoresheet.
- **change your name.**
- **delete your profile.** Games you played stay in the stats under your name.

Making or changing a profile needs the **family passcode**, once on each device. On a new phone or tablet, enter it and pick yourself: your profile is there already. Everyone with a profile gets their own stats, head-to-heads and badges.

Photos are cut out and shrunk on your device, and only the small cut-out is stored. The list of profiles can't be seen without the passcode. The photos themselves have long random addresses that only people at the table are given.

## Settings

Tap **Settings** in the lobby, or ⚙️ during a game.

- **Points to win** (1–5): set in the lobby before the game starts.
- **Game pace** (Relaxed, Normal, Quick): how long the table pauses between tricks and rounds. Applies to everyone.
- **Text size**, **sound effects volume**, **music volume**, **flash the screen edge when it's my turn** and **keep the screen on during games**: these only apply to your own device.

The family table remembers its points to win and pace (saved with the stats), so they're still set next time, even after the server has restarted or gone to sleep.

The 📊 button during a game shows the full scoreboard.

**Keep the screen on** (on by default) stops your phone or tablet going to sleep while you're at the table: during a game, on the result screen, and while you're seated in the lobby. A phone that sleeps drops its connection, so this keeps you in the game. It needs a reasonably recent browser (Safari 16.4 or later on iPhone and iPad); where it isn't supported, the setting doesn't appear.

## Install it as an app

The game can sit on your home screen like an app and open full screen, with no browser bar:

- **iPhone or iPad:** open the game in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open the browser menu (⋮) and tap **Install app** (or **Add to Home screen**).
- **Computer:** in Chrome or Edge, click the install icon at the right-hand end of the address bar.

**Settings** shows these steps for your device, or an **Install Boa-Whist** button where the browser offers one. It's the same game either way; installing just gives it a proper icon and the whole screen.

## Stats and history

Tap **Stats** in the lobby, or **See everyone's stats** after a game.

- **Family:** each family member's wins, games and win rate, the bid they make most often ("Usually bids 1"), and any **badges** they've earned. Tap someone to see what their badges mean. Every finished online game counts.
- **Rivals:** head-to-head records: for each pair of family members, who finished higher in the games they both played.
- Family and Rivals each switch between **Online** and **In person** (games scored on the [scoresheet](#scoresheet-for-real-cards)).
- **Practice:** games played alone against computer players, kept completely separate so practice never changes anyone's family record. It has its own wins, badges and list of latest games, and shows how far everyone has climbed [the ladder](#the-ladder) and everyone's longest [run](#the-run).
- **Recent:** the last 20 finished games with other people: when, who won, and everyone's final score. Guests appear here by name, but don't get stats of their own.

**Badges** only show the habits someone actually has:

| Badge | Earned by |
| --- | --- |
| 🛷 Slider | Sliding: a trick is won by a 7 or lower, and you played after it and went under or threw away rather than beat it |
| 🐦 Early bird | Getting your tricks in early: reaching your bid within the first (bid + 1) tricks, e.g. bid 2 and win 2 of the first 3 |
| ❤️ Final card heart | Winning the last trick of a round with a heart to make your bid exactly |
| 📈 High caller | Bidding high for the table: 5+ with two players, 4+ with three or four, 3+ with five or more |
| 0️⃣ Zero caller | Bidding 0 |

How often these happen depends a lot on the table (two-player games are full of sliders), so a badge means doing it noticeably more than your fair share at the tables you played at: at least 1.3 times as often (1.5 for Final card heart), more than a couple of times, and after at least 10 rounds.

Only games played to the end count. A game that's ended early (**End game**, or everyone leaving) isn't recorded.

## If someone drops out

If a player loses connection mid-game, their seat is marked **Away**. The table waits 20 seconds for them to come back, then plays a sensible move for them, using the same thinking as a Medium computer player. Anyone at the table can tap **Play now** to skip the wait. When the player reconnects, they carry on from where they left off.

**Switching device mid-game:** if your seat shows **Away** (say your phone died), open the game on another device. It watches the game and offers **Take over your seat**: tap your picture, confirm, and carry on with your cards.

In the lobby, a seat is released if its player has been gone for 30 seconds. If **everyone** leaves a game, it ends after 3 minutes so the table is free again for the next people to arrive.

## Practice

On your own at the table? Press **Play** and pick up where you left off on the **ladder**, see how long you can last in **The Run**, or set up a **Custom game**: how many computers (1–6), how good they are and the points to win. If other people are at the table but you'd rather practice, tap **Practice instead**.

### The ladder

<img src="docs/screenshots/ladder.png" alt="The practice ladder, on level 7" width="260" />

Twenty levels, each one short game. It starts with two computers who make plenty of mistakes and ends with six Hard ones, first to 5. Win to unlock the next level. If you lose, just try again: you never drop back down.

Each level has three stars, and you need to win to get any of them:

1. **Win.**
2. **Win without missing many bids** (one at most, or none on some levels).
3. **Win and do the challenge**, such as making a bid of 0, getting a slider, or making a bid of 3 or more.

You don't have to get them all in the same game: a star is yours once you've earned it. A crown marks a Hard computer sitting with easier ones. Your level and stars show in the **Practice** stats, and follow you to your other devices.

### The Run

<p>
  <img src="docs/screenshots/run-bidding.png" alt="Bidding in The Run, with two charms by your cards" width="200" />
  <img src="docs/screenshots/run-charms.png" alt="Picking a charm after beating a boss" width="200" />
</p>

How many hands can you last against three computers? You have **three lives**, and lose one each time you miss your bid. There's no finish line: the run goes on until your lives are gone, and your score is the number of hands you lasted. The computers' scores don't matter, but they get better every five hands.

**Charms** bend the rules. You pick your first after hand 2 and another after each boss, and can hold two. Each works once, then comes back after the next boss hand.

| Charm | What it does |
| --- | --- |
| Second Wind | Swap one card for a new one before you bid |
| Peek | See one card from each computer's hand before you bid |
| Last Word | Let everyone else bid first, then you bid last |
| Second Thoughts | Change your bid by one after the first trick |
| Wiggle Room | Being one trick out still counts (works by itself) |
| Boss Shield | Missing a boss hand doesn't cost a life (works by itself) |
| Slider | Win a trick with a 7 or lower and your other charm is ready again (works by itself) |

**Every fifth hand is a boss hand** with a twist. Make your bid to get a life back, up to three. You're told which boss is next, and see all six before any comes round again.

| Boss | The twist |
| --- | --- |
| No Zeros | Nobody can bid 0 |
| Half Blind | You only see four of your seven cards until you bid |
| First Word | You have to bid first |
| Secret Bids | The computers' bids stay hidden until the hand is over |
| No Repeats | You can't bid the same as you did last hand |
| Full House | One more computer joins for that hand |

Hearts are always trumps, and the bids still can't add up to 7. Ending a run early, or starting another game instead of carrying on, still counts the hands you finished.

### Playing with no signal

Practice games run on your own device, so they **need no signal**: they work on the Underground.

1. **Open the game once while you have signal.** It saves itself to your device (about 3 MB) and says so. After that it opens with no signal, any time. Installing it as an app is a good idea, and on an iPhone or iPad it's the reliable way: Safari can clear the saved copy if you don't open the game for about a week. The installed app keeps its own copy, so open it once with signal after installing.
2. With no connection, press **Play** as usual: it starts a practice game.

The game is saved after every move, so you can lock your phone, switch apps or close it and **carry on** later. The **×** at the top of the game is the way out: exit to the menu and keep the game, or end it. It also stands still while it's off screen. Finished games go into your **Practice** stats, waiting on the device until you're back online.

Computer players only appear in practice, never at the family table. They show up as **Player 2**, **Player 3** and so on, each a robot in its own colour. They follow the same rules as everyone else:

- **Easy** plays by rules of thumb and sometimes misjudges a bid or plays a loose card.
- **Medium** looks ahead a little before each bid and card.
- **Hard** imagines hundreds of ways the hidden cards could be dealt, plays each one out (expecting sharp opponents), and picks whatever most often lands exactly on its bid. It reads the bids already made and expects the table to add up to about 7. Once its own bid is out of reach, it plays to make you miss yours, for example sliding a trick onto someone who bid 0.

They don't cheat: they only know their own hand and what has been played in front of everyone.

When there's a new version, the app updates itself the next time you open it with signal, never in the middle of an online game.

## Scoresheet for real cards

Playing in person? Tap **Scoresheet** in the lobby (it doesn't need the game server, or any signal once the app is [saved to your device](#practice)) and one person keeps score.

1. **Seat everyone.** Tap yourself, then everyone clockwise. Add visitors by name, and tap two seats on the table to swap them. Choose the points to win.
2. **Draw the first dealer.** It's picked at random, and the deal then moves one seat clockwise after every hand. Everyone's character stands round the table, and the dealer deals the cards out.
3. **Enter the bids.** It asks each person in turn, starting on the dealer's left. The dealer bids last and can't make the total 7. Tap a face to change a bid.
4. **After the hand,** tap **Score the hand**, then everyone who got their bid and save. Points are added and the deal moves on. The first to the target with a clear lead wins.
5. **Stop whenever you like.** The **×** at the top lets you **end the game there and save it** (whoever's in front wins, and a tie is shared), or **exit to the menu** and carry on later.

Changed your mind about how long to play? **Settings** has the points to win. It can only go to more than the top score, so changing it never finishes the game.

**Undo** steps back as far as you need. **Sheet** shows the game written out like a paper scoresheet: a column each with their picture at the top, the bid small in the corner, the running score big, and who dealt down the side. Tap an old result to correct it. **Table** swaps back to everyone round the table; you can enter bids and results on either. The cards the characters play are only for show: the app never sees your real ones. The game is saved on the device after every tap, so a locked phone or a refresh loses nothing.

<p align="center"><img src="docs/screenshots/scoresheet.png" alt="The scoresheet: everyone's character round the table, throwing in cards, with their bids shown big" width="280" /></p>

Finished games go to **Stats** under **In person**, kept apart from online games. With no signal they wait on the device and are sent later. Without seeing your cards, in-person stats have the bid badges (High caller, Zero caller) but not Slider, Early bird or Final card heart.

## Running it locally

You'll need [Node.js](https://nodejs.org/) 22 or later (the stats tests and the local stats API use its built-in SQLite).

```bash
npm install
```

Start the game server (port 3000):

```bash
npm run start-server
```

In a second terminal, start the Vite dev server for the front end (port 5173):

```bash
npm run dev
```

Then open http://localhost:5173. To try a multiplayer game on one computer, open extra windows in private/incognito mode: each one counts as a different player.

To run it the way it's deployed (one server for the game and the built front end):

```bash
npm run build
```

```bash
npm run start-server
```

Then open http://localhost:3000.

**Stats locally:** the stats normally live on Cloudflare (see Deployment). To try them on your computer, run the same stats code against a local SQLite file (`stats-local.db`):

```bash
npm run stats-server
```

This also stores profiles; the family passcode is `family` unless you set `FAMILY_PASSCODE`.

Then start the game server pointing at it:

```bash
STATS_URL=http://localhost:8788 STATS_SECRET=local-stats-secret npm run start-server
```

### Tests

```bash
npm test
```

This runs the rule tests (bidding, tricks, scoring), the server tests (a real server with real connections: joining, watching, taking over a seat, guests, profiles, private games, abandoned games, finished games reaching the stats, and that nobody can act at a table they're not at), the stats tests (storage, totals, streaks, sliders and the other badges, head-to-head, saved table settings, upgrading an older database, and that only the game server can record online family results), the profile tests (the passcode, photos, names), the ladder tests (stars, levels, and that better computers really do make more bids), the offline tests (whole games, closing the app after every move and carrying on) and the computer-player tests. `npm run typecheck` checks the types. GitHub Actions runs both on every push.

### Project layout

| Path | What's there |
| --- | --- |
| `server/server.ts` | Starts the server (reads `PORT`, `CORS_ORIGIN`, `STATS_URL`, `STATS_SECRET`) |
| `server/gameServer.ts` | Builds the web server and Socket.IO game (used by `server.ts` and the tests) |
| `server/handlers.ts` | Every message from devices, checked against the seat the device joined as |
| `server/flow.ts` | The game itself: start countdown, dealing, bids, tricks, scoring |
| `server/automation.ts` | Turns the server takes: offline players, computer players, abandoned games |
| `server/tables.ts` | The family table, private practice tables, watchers, taking over a seat |
| `server/view.ts` | What each device is sent (only its own hand) |
| `server/identity.ts`, `server/publicId.ts` | Each device's secret token and the public id everyone else sees |
| `server/stats.ts` | Tallies each trick and round (sliders, early tricks, bids…) and sends every finished game to the stats API |
| `server/settings.ts` | Loads and saves the family table's settings, so a restart doesn't reset them |
| `server/utils/` | Game rules: dealing, follow-suit and trick winners, bidding rules, scoring |
| `server/bot/` | Computer players: what each one may see, the strategies from Beginner to Hard, and the Monte Carlo search |
| `shared/types.ts` | Types shared by the client and server |
| `shared/stats.ts` | The finished-game record and the stats the app shows |
| `functions/api/` | The stats and profiles API, run by Cloudflare Pages: `/api/profiles` (needs the family passcode), `GET /api/pictures/<id>`, `POST /api/games` (from the game server), `POST /api/local-games` (from the scoresheet, offline play and The Run), `GET /api/stats`, and `/api/settings` (the family table's saved settings) |
| `stats/` | Stats and profile storage (Cloudflare D1 / SQLite), plus a local version for tests and `npm run stats-server` |
| `src/` | Svelte front end (lobby, game board, bidding, scoreboard, settings, stats, scoresheet) |
| `src/components/CharacterTable.svelte` | Everyone's character round the card table: the lobby's waiting area (`Plaza.svelte`) and the scoresheet's animated table (`ScoringTable.svelte`) |
| `src/components/GameTable.svelte`, `src/utils/tableLayout.ts` | The table in a game: everyone's character standing behind it, dealing, putting down cards and picking up tricks, and where they all fit on any screen |
| `src/utils/me.ts`, `src/utils/profiles.ts` | Who this device belongs to, and everyone's names and photos |
| `shared/ladder.ts` | The practice ladder: every level, its stars and challenges |
| `shared/run.ts`, `server/run.ts` | The Run: its rules (lives, charms, bosses), and how they're applied at a table |
| `src/components/run/` | The Run's screens |
| `src/offline/` | Practice games: runs the code in `server/` on the device itself, in a background worker, and saves the game |
| `src/socket.ts` | The app's connection: the game server, or the offline game |
| `pwa/` | The service worker that keeps a copy of the app on the device, and the build step that lists its files |
| `src/utils/scoresheet.ts` | The scoresheet's rules: dealing order, bids, points, corrections |
| `public/` | Card images, player avatars (WebP), fonts, the logo, the app icons and manifest, and `_headers` (how long phones keep each file) |

The server is authoritative: it shuffles and deals, validates every bid and card, works out who won each trick, and only sends each player their own hand. Each device proves who it is with a secret token that's never shown to anyone else, so nobody can take over someone's seat or see their cards.

### Deployment

The front end and the game server are hosted separately, both on free plans:

| Part | Where | Settings |
| --- | --- | --- |
| Front end (the page you open) and stats | [Cloudflare Pages](https://pages.cloudflare.com/): `hardman-boa-whist.pages.dev` | Build command `npm run build`, output `dist`, build variable `VITE_SOCKET_URL=https://hardman-boa-whist.onrender.com`. Stats: a D1 database bound as `DB`, and the secret `STATS_SECRET`. Profiles: the secret `FAMILY_PASSCODE` |
| Game server | [Render](https://render.com/) web service: `hardman-boa-whist.onrender.com` | Installs dependencies and runs `npm run build`, start `npm run start-server`, `CORS_ORIGIN=https://hardman-boa-whist.pages.dev` (comma-separated; `https://*.hardman-boa-whist.pages.dev` also allows preview builds), `STATS_URL=https://hardman-boa-whist.pages.dev`, `STATS_SECRET` (the same value as on Cloudflare), health check path `/health` |

Both redeploy automatically when `main` changes. In Render, set **Auto-Deploy** to **After CI checks pass** so a failing build never reaches the live game. A deploy restarts the server, which ends any game in progress, so avoid pushing mid-game. Render's free plan puts the server to sleep after 15 minutes with no traffic (an open game keeps it awake). Because the page itself comes from Cloudflare, it loads instantly and shows its own "waking up" screen while the server starts, calling `/awake` to wake it. The Render address still serves the game too, as a fallback.

**Stats** are stored in a free [Cloudflare D1](https://developers.cloudflare.com/d1/) database, next to the front end. The tables are created automatically the first time a game is saved. When a game finishes, the game server sends the result to `POST /api/games` on the Pages site, signed with `STATS_SECRET` so nobody else can post results; it retries for a while if Cloudflare can't be reached. The app reads `GET /api/stats`. The family table's settings are saved the same way (`/api/settings`, also signed). Scoresheet and offline games come straight from someone's phone, which can't keep a secret, so `POST /api/local-games` isn't signed: it can only add or correct in-person games and add practice games, never touch online family ones, and stops at 300 in-person or 1,000 practice games a month. Databases made before newer stats were added are upgraded automatically. To set it up once:

1. In Cloudflare, go to **Storage & Databases → D1** and create a database (e.g. `boa-whist-stats`).
2. In the Pages project, go to **Settings → Bindings**, add a **D1 database** binding with the variable name `DB`, and pick that database.
3. In the Pages project, go to **Settings → Variables and Secrets** and add a secret `STATS_SECRET` set to a long random value.
4. On Render, add the environment variables `STATS_URL=https://hardman-boa-whist.pages.dev` and `STATS_SECRET` (the same value).
5. Redeploy the Pages project so the binding and secret take effect.

Without these, the game works as normal and the Stats screen says stats aren't available.

**Profiles** use the same database. To switch them on, add one more secret to the Pages project, `FAMILY_PASSCODE`, set to a word or phrase the family will remember (capitals don't matter), then redeploy. Change it any time to lock out devices that know the old one: they'll be asked again the next time someone edits a profile. After 30 wrong guesses it stops checking for 15 minutes. Without it, everything else works and making a profile says it isn't switched on yet.
