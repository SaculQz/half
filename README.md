# Halfcourt

NBA win probabilities from a real statistical model, plus standings, player scouting and six daily games. Everything runs on real NBA records.

| Section | Address | What it does |
|---|---|---|
| Matchups | `/` | The day's games: win probabilities, form, injuries and head-to-head, with every forecast kept on record |
| Standings | `/standings` | Both conferences, with links to every team page |
| Gems | `/gems` | Finds players whose numbers have outrun their reputation |
| Games | `/play` | Six daily challenges, practice, leaderboards, badges |
| Free & Pro | `/pricing` | What each plan includes |
| More | `/more` | Everything else, in four groups |

Those six are the tabs at the bottom of the screen (`src/components/nav.tsx`). The rows on More are listed in `src/components/more/rows.tsx`: `/trade`, `/compare`, `/players`, `/teams/directory`, `/history` (finished seasons from `data/history`), `/leaders`, `/play/profile`, `/account` (favorites), `/account/saved`, `/account/membership`, `/account/settings` and `/support`. Add a row only when its page works.

`/support` opens a prefilled GitHub issue in `FEEDBACK_REPO` (default `SaculQz/half`, so the repository must stay public), or an email if `SUPPORT_EMAIL` is set. That address is visible to visitors.

**The Simulator is switched off.** Its pages redirect home and its APIs answer 404, but all its code is still here and tested. To bring it back, set `SIMULATOR = true` in `src/lib/features.ts` and add a link to `/simulator`.

**Live scores** come from ESPN's public scoreboard, which is free, undocumented and publishes no limits or push feed, so the site polls it. `src/lib/live-feed.ts` keeps one copy per browser tab for every page; `src/lib/live-source.ts` and the CDN keep one copy for all visitors. `nextPoll` in `src/lib/live.ts` sets the pace: 7 seconds during games, 15 seconds around tip-off, up to 5 minutes before that, and nothing once every game is over. Clocks are only ever shown as received. "Last updated" is ESPN's time, not ours. The browser polling counts towards Vercel's monthly request allowance (about 1,300 requests for each person watching a full game), so raise `LIVE_MS` if that runs short.

**The Live Game Tracker** (Pro) sits on each game's own page once it starts. `/api/tracker/[id]` reads ESPN's file for that game, at most once every 8 seconds for all viewers of one server, and `src/lib/game-tracker.ts` works it into shooting, runs, ratings, players and sentences. Members' browsers ask every 12 seconds. The win probability graph is ESPN's, appears only after the game, and only if it covers every quarter and ends on the winner. **Scoring share** is each side's part of the points so far, not a win chance, and is labeled that way. The pregame prediction always stays on screen, unchanged; live percentages sit below it and reach the browser only through `/api/tracker/*`, which answer 402 without Pro. Free members get a blurred placeholder made of plain shapes. Add `?as=free` to any address to see the site as a free member.

- **Website**: Next.js, TypeScript, Tailwind CSS, Recharts
- **Model and data jobs**: Python, logistic regression + XGBoost
- **Storage**: Supabase, or plain JSON files if you skip it
- **Hosting**: Vercel for the site, GitHub Actions for the hourly update

Nothing here needs a paid API or an API key for NBA data.

## 1. Run it on your computer

Install [Node.js](https://nodejs.org) 22.18 or newer, then in this folder:

```
npm install
npm run dev
```

Open http://localhost:3000. The site shows the real data that was bundled when it was built and tells you how old it is.

### Refresh the data yourself

Install [Python](https://www.python.org/downloads/) 3.11 or newer.

```
python -m venv .venv
.venv\Scripts\activate          (Windows)
source .venv/bin/activate       (Mac or Linux)
pip install -r pipeline/requirements.txt
python -m pipeline update
```

The first run downloads about 22 MB of history and takes a few minutes. Later runs take under a minute.

| Command | What it does |
|---|---|
| `python -m pipeline update` | Gets new data, records forecasts, publishes to the site |
| `python -m pipeline train` | Retrains the model and reruns the backtest |
| `python -m pipeline verify` | Checks that no recorded forecast was altered |
| `python -m pipeline history` | **Once a summer, after the Finals data is in:** refits player impact and rebuilds past seasons and the question bank |

Add `--dry-run` to compute without saving, or `--offline` to use already downloaded files.
The model retrains by itself when a new season starts.

## 2. Put it online for free

1. Create a GitHub repository and push this folder to it. Include `data/`; leave out `cache/` and `node_modules/` (already ignored).
2. On Vercel, choose **Add New > Project**, pick the repository and deploy. No settings are needed.
3. On GitHub, open **Actions**, enable workflows, choose **Update forecasts** and press **Run workflow**.

From then on GitHub updates the data hourly from morning to night (Eastern) and commits it, and Vercel redeploys. Git history doubles as a public record of the forecasts.

## 3. Turn on accounts

The site works without this. Progress is then kept on each visitor's own device, and the Sign In window says accounts are not open yet. Everything below is free, apart from a mail service that needs a domain name for good delivery.

**A. The database**

1. Create a free project at supabase.com. Pick a region close to Vercel's (US East by default).
2. Open **SQL Editor** and run the files in `supabase/migrations/` one at a time, in order: `0001_init.sql`, `0002_play.sql`, `0003_members.sql`, `0004_accounts.sql`.

**B. Connect the site**

3. In **Project Settings > API Keys**, copy the project URL, the publishable key (`sb_publishable_...`) and a secret key (`sb_secret_...`). The new kind of key is needed for step 8.
4. In Vercel, **Settings > Environment Variables**, add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`. Mark the last one **Sensitive**, then redeploy. Type the secret key into Vercel only, never in a file or in chat.
5. In Supabase, **Authentication > URL Configuration**, set the Site URL to your site's address and add `https://YOUR-SITE/api/auth/callback` to the redirect list.

**C. Email**

6. Supabase's own mail service sends only to members of your Supabase team, and two messages an hour. It is enough to try things yourself. For real visitors, connect a mail service under **Authentication > Emails > SMTP Settings** (Resend and Brevo have free plans).
7. Then, under **Authentication > Emails > Templates**, paste the three files from `supabase/templates/` into **Confirm signup**, **Reset password** and **Change email address**. They add a code people can type, and links that work on any device. Then set `EMAIL_CODES=true` in Vercel so the site asks for the code. New free projects can only edit these templates after connecting a mail service. The stock emails work too, but their links only sign people in when opened within five minutes in the same browser.

Under **Authentication > Sign In / Providers > Email**, keep **Confirm email** and **Secure email change** on, and set the minimum password length to 8.

**D. Protection**

8. In **Authentication > Rate Limits**, turn on **Enable IP address forwarding**. Without it Supabase counts every visitor as one person, because all sign-ins come through the site's server. The site also has limits of its own.

**E. Google and Apple (optional).** The buttons appear by themselves within ten minutes of switching a provider on in Supabase.

- **Google, free**: in Google Cloud Console create an OAuth client of type "Web application" with `https://YOUR-PROJECT.supabase.co/auth/v1/callback` as its redirect address. Paste its ID and secret into Supabase under **Authentication > Sign In / Providers > Google**.
- **Apple**: needs a paid Apple Developer membership ($99 a year). Leave it off unless you have one.

**Where things are kept.** Passwords, sessions and email addresses live in Supabase Auth. Profiles, pictures, badges and results live in tables with row level security on and no policy for visitors, so only the site's server can reach them, after checking who is asking. Sessions are cookies that scripts on the page cannot read.

**Achievements** are listed in `src/lib/play/progress.ts` and saved in the `achievements` table the moment they are earned. The server can add them but not remove them.

**Guest progress** moves into a new account when someone finishes signing up. Every round is replayed on the server first. It counts for streaks, badges and history, and never for leaderboards, because a guest can start a round over.

**How cheating is prevented.** Answers stay on the server until they are earned. For members every move is checked and stored by the server, the score is worked out there, and the database allows one result per person per round. Visitors cannot read or write any of these tables.

To try accounts on your own computer without a project, run `node supabase/tests/mock-supabase.mjs` and follow the note at the top of that file.

### Settings

| Variable | Effect |
|---|---|
| `PRO_OPEN=false` | Enforces the Free and Pro split for Matchups, Gems and the Trade Lab. Until you set it, those are open to everyone. The extra games always need a Pro account |
| `PRICE_MONTHLY`, `PRICE_YEARLY` | Prices in cents. Default 999 and 7999 |
| `BILLING_TEST=true` | Pretend payments, for a copy of the site on your computer or a Vercel preview. Ignored on the live site |
| `EMAIL_CODES=true` | Shows a box for the code in confirmation emails. Set it once the templates in `supabase/templates/` are in use |
| `SITE_DATA=supabase` | Also serves forecasts and pages from the database instead of the files in this repository. Needs `SUPABASE_URL` and `SUPABASE_SECRET_KEY` as GitHub Actions secrets and one successful update first |

### Membership

- **Who has Pro** is decided by the database function `plan_of` and checked by the server on every request. The browser is never asked.
- **Limits** are rows in the `plan_limits` table: null is unlimited, 0 is not included. If you change one, change the same number in `src/lib/plans.ts`, which the pricing page and signed-out visitors use.
- **Payments** go through one file, `src/lib/billing.ts`. Only a test provider exists: no card, no money, and it refuses to run on the live site. A real provider would be added there and would report to `/api/billing/webhook` with signed messages.
- **To try it**: start `MOCK_SQL=1 node supabase/tests/mock-supabase.mjs`, then the site with the settings at the top of that file plus `PRO_OPEN=false` and `BILLING_TEST=true`. Make an account (messages appear at `http://localhost:54321/mail`) and use the buttons on `/account/membership`.
- **What it cannot do**: this repository is public, so the data files in it can be read on GitHub by anyone. Make the repository private before charging for access to them.

No payment system is connected. To give someone Pro by hand, run `update profiles set plan = 'pro' where username = 'Name';` in the SQL editor.

## Costs and limits

Checked December 2026. Confirm on each provider's pricing page.

| Service | Free allowance | Watch out for |
|---|---|---|
| Vercel Hobby | Free | **Personal, non-commercial use only.** Ads, subscriptions or affiliate links need Pro, from $20 a month |
| Supabase Free | 500 MB database, 5 GB egress | Pauses after a week without activity. Hourly updates prevent that during the season, not in summer |
| GitHub Actions | Free for public repositories; 2,000 minutes a month for private | Scheduled runs can be late, so the last forecast before a game may be an hour or two old. Public repositories pause schedules after 60 days without activity |

## Data sources

| Data | Source | Updates | Limits |
|---|---|---|---|
| Schedule, results, box scores since 2009-10 | [SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data) archive of ESPN data | Daily, overnight | Volunteer-run. If it is late, the site runs on older results and says so |
| Official injury reports since December 2018 | SportsDataverse archive of the NBA's reports | Daily | Same. Used for training and backtests |
| Current injuries, time changes, live scores | ESPN public JSON | Each update; live scores every 7 seconds during games | Undocumented, no guarantee. If it fails, forecasts fall back to the official archive and live scores show a notice |

| Rosters, this season's salaries | ESPN public JSON, corrected by `pipeline/salaries.json` (figures ESPN published on December 15, 2026) | Each update | The feed still carries some of last summer's deals. A player signed after December 15 has no salary until the file is updated |
| Cap figures, matching rules, hard caps, exceptions | `pipeline/caprules.json`, with sources and dates | By hand, each July and before the deadline | Hard caps as of July 10, trade exceptions as of December 15 |

Considered and not used:

- **BALLDONTLIE**: the free tier has only teams, players and games at 5 requests a minute. Injuries start at $9.99 a month and everything else at $39.99. It is the most sensible paid upgrade if ESPN's feed ever breaks.
- **stats.nba.com**: rich, but unofficial and widely reported to block cloud servers.

## Hidden Gems, Simulator (switched off) and Games

- **Player impact** is points per 100 possessions above average, learned from 10,215 real five-man lineups (2008-09 to 2025-26) using each player's statistics from the season before. On five held-out seasons its predictions were the right size (slope 1.01) but uncertain: correlation 0.38 for lineups with 300 or more possessions.
- **Gem Score** is a fixed formula, written out at the top of `pipeline/gems.py` and on the page. In 11 past seasons, top-25 gems gained 0.8 minutes a game after New Year against 0.4 for others, while their Game Score held level. It finds players who are already good; it does not predict improvement.
- **Season simulator**, checked on 21 seasons stopped at this point of the year: final wins fell inside its 80% range 79% of the time, with an average miss of 4.3 wins.
- **Player absences**, checked on 14,429 games: teams lost 1.13 points for each point predicted, so results are scaled by that.
- **Question bank**: 1,761 trivia questions, 2,859 players and 196 starting lineups, all built from official records from 1996-97 on. The build compares two sources (99.3% of 14,569 player seasons identical; official totals win where they differ) and refuses to publish if any check fails.

## Trade Lab

- **Rules.** Salary matching, both aprons, adding salaries together, hard caps, recently signed players, the deadline and roster size. The answer is always one of three: breaks a rule, passes the checks we can run, or cannot be confirmed. It never says a trade is legal, because dead money, unused exceptions and private contract terms are not in the data.
- **Grades.** 50% this season, 30% two seasons on, 20% contract value. `pipeline/tradecheck.py` replays 430 team changes in real mid-season trades since 2004-05: results moved 0.63 (give or take 0.26) points per point predicted, so projections are scaled by that. About 2.3 points of real change per team was not predicted at all.
- **Aging** is the average change in impact between seasons at each age since 1996-97, among players with 500 minutes in both.
- **Not included**: draft picks, because no free verified source for pick ownership was found.

## Advanced matchup analysis

Part of Pro, in `src/lib/advanced.ts`. It adds each attack's distance from the league average to the opposing defense's, compares the last 10 games with the season, and shows how the win chance would move if a key player sat out or came back. The last part uses the player ratings and the absence scale described above, and lists only players whose rating says they help their team.

## How the model works

Every game becomes 29 numbers comparing the two teams: opponent-adjusted offense and defense, Elo, last 5 and last 10 games, home and road splits, schedule strength, shooting/turnovers/rebounding/free throws, rest and back-to-backs, head-to-head, pace, expected lineup value, projected starters, and how far tonight's availability is from the lineups the team has been using.

A logistic regression and an XGBoost model each make a forecast. The two are averaged and calibrated.

**Backtest: 5,707 games, 2022-23 to December 20, 2026**

| Method | Winners picked | Log loss |
|---|---|---|
| This model | 67.1% | 0.608 |
| Same model without player data | 66.1% | 0.617 |
| Elo + home court | 65.3% | 0.621 |
| Better record | 63.3% | |
| Home team | 55.4% | |

### Preventing data leakage

- Each season is forecast by a model trained only on earlier seasons.
- Inputs for a day are computed before that day's results are read (`Engine.features`, then `Engine.update`).
- Injuries come from the report published at least an hour before tip-off, not from who played.
- Settings were chosen on 2019-20 to 2021-22 and then left alone.
- `test_scrambling_the_future_changes_nothing` rewrites every later result and checks that no input moves.

### Known weaknesses

- Player value comes from box scores, so it favors big men and undersells perimeter defenders.
- Trades and rookies take a few games to register.
- It does not use betting odds and makes no wagering suggestions.
- The two halves are not equally useful: over the test seasons logistic regression alone scored slightly better than the blend (0.0012 in log loss). That was seen only on the test seasons, so the model was not switched because of it.
- This season home teams have won less often than forecast. Letting the home edge adjust day by day helped on 2019-20 to 2021-22 but not on the seasons after, so it was not added.
- Live forecasts use ESPN's injury list, while the backtest uses the league's official report. ESPN keeps no history, so that difference cannot be measured.
- No play-by-play lineups, player tracking, minutes limits or coaching news.

### Projected margin

`margin_for` in `pipeline/audit.py` turns the recorded win probability into points, so the two always agree and both stop at tip-off. The rule for each model version is written once to `data/model/margins.json`. It misses by 10.8 points on average, against 12.3 for always saying the usual home margin. A separate margin model with every input was 0.04 points better, too little to be worth two answers that can disagree.

### Check it yourself

`python -m pipeline audit` retrains every past season from scratch and writes `data/model/audit.json`: error ranges, simple rivals, calibration and weak spots. The update job repeats it weekly.

## The forecast ledger

- Forecasts are recorded from 48 hours before tip-off. A changed forecast is a new row; the last one before the game is graded.
- Every row contains a fingerprint of the row before it, so altering history breaks the chain and stops the pipeline.
- If no forecast was recorded before a game, the site says so. It is never filled in later.
- Backtest results are shown separately and labelled.

## Project layout

```
src/app/            pages and the live-score endpoint
src/components/     interface and charts
src/lib/            data access, scoring, formatting, colors
pipeline/           download, features, model, backtest, ledger, publishing
supabase/           database schema and tests
data/model/         the trained model
data/snapshot/      data used when Supabase is not configured
data/ledger.jsonl   recorded forecasts when Supabase is not configured
.github/workflows/  hourly update and tests
```

Tests: `npm test`, `npm run typecheck`, and `python -m pytest pipeline/tests`.

## Before you charge money

Team names and logos are NBA trademarks and are loaded from ESPN's image server. ESPN's data has its own terms. For a commercial product, get proper permission or licensed data, and replace the logos if you do not have rights to them (the site already falls back to team abbreviations). Sports prediction products can also face local rules on gambling-related advertising.
