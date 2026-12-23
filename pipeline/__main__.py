"""Command line entry point.

    python -m pipeline train      retrain on all completed seasons and re-run the backtest
    python -m pipeline update     refresh data, record predictions, publish the site's data
    python -m pipeline audit      measure how good the forecasts are, with error ranges and simple rivals
    python -m pipeline verify     check the prediction ledger has not been altered
    python -m pipeline history    once a season: refit player impact, rebuild past seasons and the question bank
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import logging
import sys

import numpy as np
import pandas as pd

from . import audit, backtest, bank, contracts, documents, gems, impact, official, simdata, sources, tradecheck
from .config import FIRST_SEASON, MODEL_DIR, RAW, ROOT, TRAIN_START, season_for
from .features import build, fit_value_weights, matrix
from .ledger import iso, new_rows, verify
from .model import Blend, fit_before
from .store import get_store

log = logging.getLogger("halfcourt")
UTC = dt.timezone.utc


def load(now, refresh=True):
    season = season_for(now.date())
    if refresh:
        sources.download(season)
    ys = range(FIRST_SEASON, season + 1)
    games = sources.load_games(ys)
    sched = pd.read_parquet(RAW / f"nba_schedule_{season}.parquet")
    ids = {t["fullName"]: i for i, t in documents.team_static(sched).items()}
    return season, games, sched, sources.load_team_box(ys), sources.load_player_box(ys), sources.load_injury_reports(ys, ids)


def apply_scoreboard(games: pd.DataFrame, now: dt.datetime):
    """Overlay same-day time changes and final scores that the daily archive does not have yet."""
    fresh: dict[int, tuple[int, int]] = {}
    drop = []
    for back in (1, 0, -1):
        day = (now.astimezone(sources.dt.timezone.utc) - dt.timedelta(hours=8, days=back)).date()
        for s in sources.fetch_scoreboard(day):
            m = games.game_id == s["game_id"]
            if not m.any() or games.loc[m, "final"].iloc[0]:
                continue
            if s["completed"]:
                fresh[s["game_id"]] = (int(s["home_score"]), int(s["away_score"]))
            elif s["status"] in ("STATUS_POSTPONED", "STATUS_CANCELED"):
                drop.append(s["game_id"])
            else:
                games.loc[m, "tip"] = pd.Timestamp(s["tip"])
    return games[~games.game_id.isin(drop)].reset_index(drop=True), fresh


def train(data, now):
    season, games, sched, tb, pb, rep = data
    eng, f, _ = build(games, tb, pb, rep)
    w = fit_value_weights(f)
    X = matrix(f, w)
    model = fit_before(X, f, season)
    log.info("backtesting")
    bt = backtest.run(X, f, season, model)
    n = int((f.final & f.season.between(TRAIN_START, season - 1)).sum())
    digest = hashlib.sha256(json.dumps([model.coef.tolist(), model.temp, w.tolist()]).encode()
                            + bytes(model.bst.save_raw("json"))).hexdigest()[:8]
    bt.pop("current")
    model.save(MODEL_DIR, {"season": season, "version": f"{season}-{digest}", "trainedAt": iso(now), "trainGames": n,
                           "trainSeasons": [TRAIN_START, season - 1], "valueWeights": w.tolist(), "backtest": bt})
    log.info("trained %s: %s", f"{season}-{digest}", bt["overall"])
    audit.run(X, f, season, f"{season}-{digest}", iso(now))


def update(args, now):
    data = load(now, not args.offline)
    season, games, sched, tb, pb, rep = data
    meta_path = MODEL_DIR / "model.json"
    if not meta_path.exists() or json.loads(meta_path.read_text())["season"] != season:
        log.info("no model for this season yet - training")
        train(data, now)
    model, meta = Blend.load(MODEL_DIR)
    w = np.array(meta["valueWeights"])

    live, fresh, live_error = None, {}, None
    if not args.offline:
        try:
            games, fresh = apply_scoreboard(games, now)
            live = sources.fetch_live_injuries()
        except Exception as e:                           # the archive alone is still a valid input
            live_error = str(e)[:200]
            log.warning("ESPN live feed unavailable, using the daily archive only: %s", live_error)

    eng, f, ups = build(games, tb, pb, rep, live=live, now=now, keep_days=7)
    X = matrix(f, w)
    z = pd.Series(model.logit(X), index=f.game_id.astype(int))
    p = 1 / (1 + np.exp(-z))
    b = documents.Builder(eng, games, sched, w, now, season, tb, sources.load_player_season(season))
    byid = {int(g.game_id): g for g in b.g.itertuples()}

    # The published accuracy report is worked out again once a week. It never changes a forecast.
    try:
        seen = json.loads(audit.FILE.read_text())["asOf"] if audit.FILE.exists() else "2000-01-01T00:00:00Z"
        if not args.dry_run and now - pd.Timestamp(seen).to_pydatetime() > dt.timedelta(days=7):
            audit.run(X, f, season, meta["version"], iso(now))
    except Exception:
        log.exception("the accuracy report was not refreshed; the last one stays up")

    # 1. Record predictions for games that have not tipped off.
    ux = X[f.game_id.isin(list(ups))]
    explain = dict(zip(f.game_id[ux.index].astype(int), model.explain(ux)))
    xrow = {int(f.game_id[i]): ux.loc[i] for i in ux.index}
    cand = [{"game_id": gid, "tip": iso(byid[gid].tip), "home": int(byid[gid].home), "away": int(byid[gid].away),
             "home_prob": float(p[gid]),
             "inputs_hash": hashlib.sha256(np.round(xrow[gid].to_numpy(), 6).tobytes()).hexdigest()[:16]}
            for gid in ups if gid not in fresh]
    store = get_store()
    old = store.read()
    before = {c["gameId"]: c for c in (store.get_document("games") or {}).get("games", [])}
    rule = audit.margins().get(meta["version"])
    if rule is None:
        print("::warning::No margin rule for this model version. Run `python -m pipeline audit`.")
    add = new_rows(old, cand, now, meta["version"])
    if not args.dry_run:
        store.append(add)
    rows = old + add
    log.info("ledger: %d rows, %d new", len(rows), len(add))

    # 2. Build documents.
    finals = {int(g.game_id): (int(g.home_score), int(g.away_score)) for g in b.g[b.g.final].itertuples()} | fresh
    season_now = f.final & (f.season == season)
    bt = {**meta["backtest"], "current": {int(i): float(p[int(i)]) for i in f.game_id[season_now]}}
    ps = f[season_now]
    y_now, p_now = ps.y.to_numpy(), p[ps.game_id.astype(int)].to_numpy()
    from .model import score
    bt["seasons"] = [x for x in bt["seasons"] if x["season"] != season] + [
        {"season": season, "inProgress": True, "homeWinRate": float(y_now.mean()), **score(y_now, p_now)}]
    recorded = {}
    for x in rows:
        if sources.pd.Timestamp(x["created_at"]) < sources.pd.Timestamp(x["tip"]):
            recorded[x["game_id"]] = float(x["home_prob"])

    last = b.g[b.g.final].date.max()
    cards, docs = [], {}
    for gid, g in byid.items():
        if gid in ups:
            tipped = g.tip.to_pydatetime() <= now
            if tipped and gid not in recorded:
                cards.append(b.game_card(g, ctx=ups[gid]))   # missed it: say so, never back-fill
            else:
                # A recorded pick is shown exactly as recorded, before the game as well as after.
                prob = recorded.get(gid, float(p[gid]))
                card = b.game_card(g, prob, "recorded" if gid in recorded else "preview", ups[gid])
                if tipped:
                    documents.freeze(card, before.get(gid))
                else:
                    card |= {"why": documents.main_factors(explain[gid]), "margin": audit.margin_for(prob, rule) if rule else None,
                             "basis": {"stats": str(last), "checked": iso(now), "injuries": "espn" if live is not None else "official"}}
                cards.append(card)
            if gid in fresh:
                cards[-1].update(final=True, homeScore=fresh[gid][0], awayScore=fresh[gid][1])
        elif g.final and (last - g.date).days < 7:
            cards.append(b.game_card(g, recorded.get(gid, bt["current"].get(gid)),
                                     "recorded" if gid in recorded else "simulated", eng.recent.get(gid)))
            if gid in recorded:
                documents.freeze(cards[-1], before.get(gid))
    # Every listed game gets a page. A recorded game's page is frozen at tip-off; a finished game that
    # was never recorded shows the backtest, and one still in progress shows no forecast at all.
    recent = {k: v for k, v in eng.recent.items() if k in byid}
    rx = X[f.game_id.isin(list(recent))]
    explain |= dict(zip(f.game_id[rx.index].astype(int), model.explain(rx)))
    bycard = {c["gameId"]: c for c in cards}
    for gid, (row, hc, ac) in (ups | recent).items():
        g = byid[gid]
        tipped = g.tip.to_pydatetime() <= now
        if gid not in bycard or (tipped and gid in recorded):
            continue
        blind = bycard[gid]["homeProb"] is None
        hn, an = b.static[g.home]["name"], b.static[g.away]["name"]
        docs[f"matchup:{gid}"] = {
            "generatedAt": iso(g.tip if tipped else now), "game": bycard[gid],
            "logit": None if blind else round(float(z[gid]), 4),
            "factors": [] if blind else b.factors(row, hc, ac, explain[gid], float(z[gid]), hn, an),
            "home": b.side(g.home, row, "h", hc), "away": b.side(g.away, row, "a", ac),
            "meetings": b.meetings(g.home, g.away, date=g.date),
            "history": [{"at": x["created_at"], "homeProb": float(x["home_prob"])} for x in rows if x["game_id"] == gid]}
    reports = [at for k, v in rep.items() if k[1] >= last for at, *_ in v[-1:]]
    docs |= {
        "games": {"generatedAt": iso(now), "games": sorted(cards, key=lambda c: (c["tip"], c["gameId"]))},
        "teams": b.teams_doc(),
        "tracker": documents.tracker_doc(rows, finals, bt, b.g, now, audit.margins()),
        "model": documents.model_doc(model, X, f, eng, w, {k: meta[k] for k in (
            "season", "version", "trainedAt", "trainGames", "trainSeasons")}, bt)
        | {"audit": json.loads(audit.FILE.read_text()) if audit.FILE.exists() else None, "marginRule": rule},
        "meta": {"generatedAt": iso(now), "season": season, "dataThrough": str(last), "modelVersion": meta["version"],
                 "injurySource": "espn-live" if live is not None else "official-archive",
                 "injuryReportAt": max(reports).strftime("%Y-%m-%dT%H:%M") if reports else None,
                 "liveError": bool(live_error)}}
    for t in b.static:
        docs[f"team:{b.static[t]['slug']}"] = b.team_doc(t)
    if not args.dry_run:
        store.put_documents(docs)
    log.info("published %d documents", len(docs))

    # 3. Hidden Gems and the Simulator. The forecasts above are already saved, so trouble here only delays these pages.
    try:
        more = extras(args, season, games, fresh, now)
        json.dumps(more, allow_nan=False)
        if not args.dry_run:
            store.put_documents(more)
        log.info("published %d player and simulator documents", len(more))
    except Exception:
        log.exception("player pages and simulator inputs were not refreshed; the last good ones stay up")
        print("::warning::Player pages and simulator inputs were not refreshed")


def extras(args, season, games, fresh, now) -> dict:
    official.download_current(season, refresh=not args.offline)
    model = impact.load()
    check = json.loads((MODEL_DIR / "gemcheck.json").read_text())
    docs = {"sim": simdata.season_doc(games, fresh, season, now, model)}
    if official.game_logs(season).date.nunique() >= 20:      # too early in a season there is nothing to say yet
        docs |= gems.documents(season, model, check)
        docs["pool"] = simdata.player_pool(season, model, 150, current=True)
        docs["teamyear"] = {"teams": simdata.team_year(season, model, live=True)}
    if not args.offline and "pool" in docs:
        try:
            doc = contracts.document(season, model)
            json.dumps(doc, allow_nan=False)
            docs["trade"] = doc
        except Exception as e:                               # the last good salaries stay up
            log.warning("Trade Lab was not refreshed: %s", e)
            print(f"::warning::Trade Lab was not refreshed: {str(e)[:200]}")
    return docs


def history(now):
    """Everything that only changes when a season ends. Uses finished seasons only."""
    last = season_for(now.date()) - 1
    official.download_all(last)
    model = impact.fit(last)
    tradecheck.run(model, last)
    (MODEL_DIR / "gemcheck.json").write_text(json.dumps(gems.history_check(model, 2015, last), indent=1))
    public = ROOT / "data" / "history"
    public.mkdir(parents=True, exist_ok=True)
    teams = []
    for y in range(official.FIRST, last + 1):
        teams += simdata.team_year(y, model)
        (public / f"players-{y}.json").write_text(json.dumps(simdata.player_pool(y, model, 500), separators=(",", ":"), ensure_ascii=False, allow_nan=False))
    (public / "teams.json").write_text(json.dumps(teams, separators=(",", ":"), allow_nan=False))
    (ROOT / "data" / "bank.json").write_text(json.dumps(bank.build(last), separators=(",", ":"), ensure_ascii=False, allow_nan=False))


def run_audit(now, offline):
    season, games, _, tb, pb, rep = load(now, not offline)
    meta = json.loads((MODEL_DIR / "model.json").read_text())
    _, f, _ = build(games, tb, pb, rep)
    out = audit.run(matrix(f, np.array(meta["valueWeights"])), f, season, meta["version"], iso(now))
    print(json.dumps({k: v for k, v in out.items() if k != "calibration"}, indent=1))


def main():
    ap = argparse.ArgumentParser(prog="pipeline", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["train", "update", "verify", "history", "audit"])
    ap.add_argument("--offline", action="store_true", help="use files already in cache/, make no network calls")
    ap.add_argument("--dry-run", action="store_true", help="compute everything but write nothing")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", datefmt="%H:%M:%S")
    now = dt.datetime.now(UTC).replace(microsecond=0)
    if args.command == "train":
        train(load(now, not args.offline), now)
    elif args.command == "audit":
        run_audit(now, args.offline)
    elif args.command == "history":
        history(now)
    elif args.command == "update":
        update(args, now)
    else:
        rows = get_store().read()
        verify(rows)
        print(f"Ledger intact: {len(rows)} predictions.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
