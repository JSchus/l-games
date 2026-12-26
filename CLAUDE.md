# L Games: notes for Claude

A small public arcade of kids' games, served at **https://schuster.me/l-games**. This is its own repo and Vercel project; schuster.me forwards `/l-games/*` here, so players see schuster.me/l-games and their saves (browser localStorage, per site) are kept. The GitHub owner is `JSchus`.

## Privacy
- **Never put the kid's first name in anything public:** pages, game files, comments in `public/`, titles or texts. Use "L" / "L Games". `tests/site.test.ts` checks this.
- Keep the localStorage keys as they are (`logans-games:…`): changing them would wipe players' saves.

## Stack
- Next.js 15 with `basePath: "/l-games"`. Arcade page `app/page.tsx`; terms `app/terms/page.tsx`.
- Each game is static files in `public/<slug>/` (`index.html`, `style.css`, `logic.js` pure rules, `game.js` screens). `next.config.ts` rewrites `/l-games/<slug>` to its `index.html`, so asset paths in `index.html` must be absolute (`/l-games/<slug>/…`). The list is `lib/games.ts`.
- Games: Monster Packs, Race & Stream (`#autopilot` for tests), Space Lane Shooter (`#autopilot`), THE GAME (`#debug`), Guard the Bed (`#autopilot`, `#autopilot-fast`), Cook Dynasty (`#autopilot`, `#autopilot-fast`).
- **Cook Dynasty** (`public/cook-dynasty/`): restaurant game; days of lunch rush, customers leave after 5 restaurant minutes (1 minute = 4 seconds), coins buy upgrades and new menu items. Pure rules plus an autopilot cook (`botAction`) in `logic.js`, tested in `tests/cook-dynasty.test.ts`. Saves in localStorage only (`logans-games:cook-dynasty`). Buttons react on `pointerdown` and the day screen is built once and only updated, so taps never land on a replaced button.
- **Guard the Bed** (`public/guard-the-bed/`): bed-defense battle on sky islands against 3 computer teams; the whole match (moves, building, merchants, the computer players' brains) is a pure simulation in `logic.js`, tested in `tests/guard-the-bed.test.ts`. Saves in localStorage only (`logans-games:guard-the-bed`). Online play against friends would need the shared account and a server; not built yet.
- **Raise, Buy, Battle** (`public/raise-buy-battle/`) was the first game with **accounts**: a made-up username + password (scrypt-hashed), HttpOnly session cookie `rbb_session` (Path=/l-games), no email or real names, and no chat between players. All rules and numbers are server-side (`lib/dragons.ts`, `lib/db/rbb-store.ts`, `app/api/rbb/*`, tables `rbb_*`); `game.js` only shows them. Needs `DATABASE_URL`. Never add free-text messages between players or ask for personal details.
- **Goal Rush** (`public/goal-rush/`) and **Gridiron Legends** (`public/gridiron-legends/`) are team-sports games that use the **same L Games account** (`rbb_players`, sign-in at `/api/rbb/*`). They share their screens in `public/sports-kit/` (each game's `logic.js` only holds settings) and their rules in `lib/sports.ts`; data in `lib/db/sports-store.ts`, tables `sport_teams`, `sport_players`, `sport_challenges`; API `app/api/sports/[sport]/*`. Team and player names are made up from pick lists, never typed. Never use real leagues, clubs, players or game names.
- "Create a new game" (`app/create/`, `app/api/ideas`): a lesson per visit (`lib/lessons.ts`), 4 questions (`lib/ideas.ts`), then the idea is logged in `game_ideas` and emailed for review via Resend (`RESEND_API_KEY`) to everyone in `IDEAS_EMAIL_TO` (default list in `lib/env.ts`). Never ask kids for names or contact details there.
- "Suggest an update" (`app/update/`, `app/api/updates`): pick a game, a kind of change (`lib/updates.ts`, with a tip each) and write directions, starting from ready-made `SUGGESTIONS` per game if wanted. Logged in `game_updates` and emailed like ideas. **When adding a game, add its suggestions to `SUGGESTIONS`** (a test checks every game has some). Both pages share the lesson card and visit counter (`app/create/shared.tsx`). `/l-games/update?game=<slug>` opens with that game picked.
- **Inbox** (`/l-games/inbox`, `app/inbox/`, `lib/inbox.ts`, `app/api/inbox/*`): every idea and update, with statuses (new, planned, built, skipped; column `status`) and "Copy for Claude". Locked with `INBOX_PASSWORD` (set by John in Vercel; the cookie is an HMAC of it, so changing it signs everyone out). **To read submissions from a Claude session:** push any branch, then fetch `/l-games/api/inbox/export` on that branch's Vercel *preview* deployment (previews are behind Vercel sign-in, and the export opens there without the password). Mark what you build as "built".
- Monster Packs real-money store: `lib/store.ts` (prices server-side), `lib/stripe.ts`, `app/api/{offers,checkout,claim}`, table `game_purchases` (Drizzle, `drizzle/`). Closed ("opening soon") until `STRIPE_SECRET_KEY` and `DATABASE_URL` are set in Vercel. `SITE_URL` (default https://schuster.me) is where Stripe sends players back. Selling needs Vercel Pro.

## Hard rules
- Never ask for, print or commit secrets (`STRIPE_SECRET_KEY`, `DATABASE_URL`, `RESEND_API_KEY`). John sets them in Vercel.
- No AI model names in commits, PR text or code.
- Games must be original: their own names, art and creatures, no copies of existing games.
- Schema changes go in a new additive Drizzle migration (`pnpm db:generate`); `scripts/migrate.mjs` runs on production builds only, and only when `DATABASE_URL` is set.

## How John likes to work
- Plain language, one step at a time, for anything he has to do (he uses a Mac and an iPhone, no local terminal).
- Every change on a branch with a pull request he merges himself; afterwards, tell him what to check on the live site.
- Times in Chicago time.

## Before opening a PR
`pnpm typecheck && pnpm lint && pnpm test && pnpm build`, and play the changed game in a browser (headless Chromium + Playwright), including a phone-size check.
