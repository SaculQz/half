"""Walk-forward backtest: every season is predicted by a model trained only on earlier ones."""
from __future__ import annotations

import numpy as np
from sklearn.linear_model import LogisticRegression

from .config import TEST_SEASONS, TRAIN_START
from .model import bins, fit_before, score


def run(X, f, current: int, current_model) -> dict:
    seasons = [s for s in range(TEST_SEASONS[0], current + 1) if (f.final & (f.season == s)).any()]
    ys, ps, elo, noinj, per = [], [], [], [], []
    rows_now = None
    cut = X.copy()
    cut[["absence_d", "lineup_d", "starters_d"]] = 0.0
    for s in seasons:
        v = f.final & (f.season == s)
        m = current_model if s == current else fit_before(X, f, s)
        y, p = f.y[v].to_numpy(), m.proba(X[v])
        ys.append(y); ps.append(p)
        per.append({"season": s, "inProgress": s == current, "homeWinRate": float(y.mean()), **score(y, p)})
        noinj.append(fit_before(cut, f, s, calibrate=False).proba(cut[v]))
        tr = f.final & f.season.between(TRAIN_START, s - 1)
        e = LogisticRegression(C=1.0).fit(X.loc[tr, ["home_court", "elo_d"]], f.y[tr])
        elo.append(e.predict_proba(X.loc[v, ["home_court", "elo_d"]])[:, 1])
        if s == current:
            rows_now = dict(zip(f.game_id[v].astype(int), p))
    y, p = np.concatenate(ys), np.concatenate(ps)
    v = f.final & f.season.isin(seasons)
    wp = (f.h_win_pct - f.a_win_pct)[v].to_numpy()
    rec_pick = np.where(wp == 0, 1, wp > 0)
    fav = np.maximum(p, 1 - p)
    tiers = []
    for name, lo, hi in (("Toss-up (50-55%)", .5, .55), ("Lean (55-65%)", .55, .65),
                         ("Likely (65-75%)", .65, .75), ("Strong (75%+)", .75, 1.01)):
        k = (fav >= lo) & (fav < hi)
        tiers.append({"tier": name, **score(y[k], p[k])})
    return {"overall": score(y, p), "seasons": per, "bins": bins(y, p), "tiers": tiers,
            "baselines": [
                {"name": "This model", **score(y, p)},
                {"name": "Same model without player data", **score(y, np.concatenate(noinj))},
                {"name": "Elo rating + home court", **score(y, np.concatenate(elo))},
                {"name": "Pick the better record", "n": len(y), "correct": int((rec_pick == y).sum()),
                 "accuracy": float((rec_pick == y).mean()), "logLoss": None, "brier": None, "ece": None},
                {"name": "Always pick the home team", "n": len(y), "correct": int(y.sum()),
                 "accuracy": float(y.mean()), "logLoss": None, "brier": None, "ece": None}],
            "current": rows_now or {}}
