# L Games

A small arcade of kids' games at https://schuster.me/l-games (this Vercel project; schuster.me forwards `/l-games/*` here).

- `app/`: the arcade page, the store terms page, the "Create a new game" page (`app/create/`) and the APIs (Monster Packs store, `api/ideas`).
- `public/<slug>/`: each game (static files).
- `lib/`: the games list, store deals and prices, Stripe, database, and for "Create a new game": the lessons (`lessons.ts`), questions (`ideas.ts`), form check (`idea-schema.ts`) and review email (`idea-email.ts`, `mailer.ts`).
- `tests/`: Vitest (game rules, store, ideas, site checks). `TEST_DATABASE_URL=postgres://… pnpm test tests/*.int.test.ts` for the database tests (including the whole Raise, Buy, Battle flow).

## Raise, Buy, Battle (accounts)

`/l-games/raise-buy-battle`, from an idea sent through "Create a new game": raise 20 original dragons in 20 worlds, buy eggs and dragon fruit with silver dollars, battle rivals, and send fight requests to friends by username.

- **Accounts:** a made-up username (3–16 letters, numbers or _) and a password, plus a "a grown-up said I can" tick. No email or real names, so a forgotten password can't be reset. Passwords are scrypt-hashed; sessions are a random token in an HttpOnly cookie (only its hash is stored, 30 days). 10 wrong passwords per username per 15 minutes, 30 new accounts per hour.
- **Server-side rules:** `lib/dragons.ts` (species, levels, prices, seeded battles), `lib/db/rbb-store.ts` (silver and XP change in single SQL updates, so double taps can't spend twice), `app/api/rbb/{signup,login,logout,state,play,fights,fights/[id]}`. Tables `rbb_players`, `rbb_sessions`, `rbb_dragons`, `rbb_fights`, `rbb_login_fails` (migration 0002).
- **Friends:** fight requests only (20 a day, 3 waiting per friend), no chat. The battle is worked out on the server when the friend accepts; the winner gets 25 silver and the other player 5.
- Needs `DATABASE_URL`; without it the game says it opens soon.

## Goal Rush and Gridiron Legends (accounts)

`/l-games/goal-rush` (soccer) and `/l-games/gridiron-legends` (football), from two ideas sent through "Create a new game". They use the same L Games account as Raise, Buy, Battle.

- **Your team:** a made-up team name and roster (11 soccer players, 10 football players, rated about 50–60 to start). Train players for coins (+2 rating; better players cost more), or sign new players from a market of 6 (a new player replaces your weakest in that position; a fresh set arrives after each signing).
- **The season:** 7 matches then The Final, each harder. Before every match you pick a tactic (attack, balanced or defend), which trades scoring for defending. Wins pay coins and move you on; losses pay a few coins and you can try again. Winning The Final gives a trophy and starts a harder season.
- **Friends:** look up a friend's team by username (name, record and players; never their coins) and challenge them with a tactic; they accept with their own. The winner gets 50 coins and the other player 10. There's no chat. Limits: 20 challenges a day, 3 waiting per friend.
- **How it's built:** the screens are shared in `public/sports-kit/`, and each game's `logic.js` holds its name, colours and words. All rules (rosters, market, season, seeded match simulation with no draws: penalties or overtime) are in `lib/sports.ts`; data is in `lib/db/sports-store.ts` (coins, ratings and season progress change in single SQL updates, so double taps can't spend twice or skip a match); API in `app/api/sports/[sport]/{state,play,team,challenges,challenges/[id]}`. Tables `sport_teams`, `sport_players`, `sport_challenges` (migration 0004).

## Inbox (for grown-ups)

`/l-games/inbox` lists every game idea and update request, newest first, with times in Chicago time and the sending device's short id, so you can tell kids apart without names. Each one has a status (🆕 New, 📋 Planned, ✅ Built, 🚫 Skipped), you can filter by status, and **📋 Copy for Claude** copies the full text, ready to paste into a Claude session. It's locked with a password set in Vercel as `INBOX_PASSWORD` (at least 8 characters; 10 wrong tries locks it for 15 minutes; **🔒 Lock the inbox** signs you out). Claude sessions can read the same list as JSON from `/api/inbox/export` on a Vercel preview deployment, which is behind Vercel sign-in.

## Suggest an update

`/l-games/update` asks for changes to games that are already here: pick a game, pick a kind of update (add something new, harder, easier, rewards, looks or sounds, controls, fix something, other; each with a design tip), then write directions. Tapping a ready-made suggestion for that game (`SUGGESTIONS` in `lib/updates.ts`) starts the box from it. A short checklist helps write clear directions. Requests are logged in `game_updates` and emailed to `IDEAS_EMAIL_TO`, with limits of 5 per device and 30 in total per hour. It shows the same game-design lessons as "Create a new game", and the visit count is shared. `?game=<slug>` opens it with that game already picked.

## Create a new game

`/l-games/create` teaches game design and collects ideas:

- Each visit on a device unlocks the next of 18 lessons (basics first, then core loops, difficulty curves, balancing, playtesting…). It's counted in that device's browser, once per tab, so a refresh doesn't skip one. After the last lesson they come round again as review.
- 4 tap-to-answer questions (kind of game, how you win, what makes it hard, what you earn), each with a design tip, then a name and a short description (20–1000 letters). No names or contact details are asked for.
- Sending logs the idea in the `game_ideas` table (when `DATABASE_URL` is set) and emails it to `IDEAS_EMAIL_TO` through Resend (when `RESEND_API_KEY` is set). With neither, the page says "the idea box opens soon".
- Flood limits: 3 ideas per device and 30 in total per hour; a hidden trap field drops robots.

## Environment variables

All optional; set them in Vercel. Without them the games work, and the store and idea box say "opening soon".

| Variable | What it's for |
| --- | --- |
| `DATABASE_URL` | Neon Postgres: store purchases and the game-idea log. Migrations run on production builds. |
| `STRIPE_SECRET_KEY` | Monster Packs real-money deals. Selling needs Vercel Pro. |
| `SITE_URL` | Where Stripe sends players back (default https://schuster.me). |
| `RESEND_API_KEY` | Emails new game ideas (sending access, domain `mail.schuster.me`). |
| `IDEAS_EMAIL_FROM` | Sender of idea emails (default `L Games <ideas@mail.schuster.me>`). |
| `INBOX_PASSWORD` | Unlocks `/l-games/inbox` (at least 8 characters). Unset = the inbox stays locked. |
| `IDEAS_EMAIL_TO` | Who reviews ideas, comma-separated (default: info@companychicago.com, jeff@jeffschuster.com and jeffsgotmilk@gmail.com, in `lib/env.ts`). |
