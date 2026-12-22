# Halfcourt

NBA win probabilities from a real statistical model, with every factor explained and every forecast kept on record.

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

Add `--dry-run` to compute without saving, or `--offline` to use already downloaded files.
The model retrains by itself when a new season starts.

## 2. Put it online for free

1. Create a GitHub repository and push this folder to it. Include `data/`; leave out `cache/` and `node_modules/` (already ignored).
2. On Vercel, choose **Add New > Project**, pick the repository and deploy. No settings are needed.
3. On GitHub, open **Actions**, enable workflows, choose **Update forecasts** and press **Run workflow**.

From then on GitHub updates the data hourly from morning to night (Eastern) and commits it, and Vercel redeploys. Git history doubles as a public record of the forecasts.

## 3. Add Supabase (recommended once it is running)

With Supabase the site updates without redeploying, and the database itself refuses to edit, delete or back-date a forecast.

1. Create a project at supabase.com.
2. Open **SQL Editor**, paste `supabase/migrations/0001_init.sql` and run it once.
3. In **Project Settings > API Keys**, copy the project URL, the publishable key and the secret key.
4. In GitHub, **Settings > Secrets and variables > Actions**, add `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
5. Run the **Update forecasts** workflow once and wait for it to pass.
6. In Vercel, **Settings > Environment Variables**, add `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, then redeploy.

Do step 5 before step 6, otherwise the site points at an empty database.
Keep the **secret** key in GitHub only. Never put it in Vercel, in a file, or in chat.

The recorded track record starts over when you switch, because the database rejects rows it did not receive at the time. Switch early.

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
| Current injuries, time changes, live scores | ESPN public JSON | Each update; live scores every minute | Undocumented, no guarantee. If it fails, forecasts fall back to the official archive and live scores show a notice |

Considered and not used:

- **BALLDONTLIE**: the free tier has only teams, players and games at 5 requests a minute. Injuries start at $9.99 a month and everything else at $39.99. It is the most sensible paid upgrade if ESPN's feed ever breaks.
- **stats.nba.com**: rich, but unofficial and widely reported to block cloud servers.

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
- It was never tested against betting odds. There is no evidence it beats them.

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
