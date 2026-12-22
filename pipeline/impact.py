"""Player impact: points per 100 possessions a player is worth to his team, on each end.

Fitted on real five-man lineups. Each season's lineup results are predicted from the five players'
statistics in the season *before*, so the weights are already sized for looking forward and never see
the results they are judged on.
"""
from __future__ import annotations

import json
import logging

import numpy as np
import pandas as pd

from . import official as nba
from .config import MODEL_DIR

log = logging.getLogger("halfcourt.impact")
RATES = ["pts", "tsa", "fg3a", "ast", "tov", "oreb", "dreb", "stl", "blk", "pf"]
COLS = RATES + ["eff", "onoff", "ondef", "ht"]
PATH = MODEL_DIR / "impact.json"
STEADY = 400                     # possessions of league-average play mixed into every player's rates
ONCOURT = 3000


def features(d: pd.DataFrame, teams: pd.DataFrame | None, inches: pd.Series | None) -> pd.DataFrame:
    """d: totals per player with `poss`. Everything is relative to league average and pulled towards it for small samples."""
    d = d.copy()
    d["tsa"] = d.fga + 0.44 * d.fta
    P = d.poss.clip(lower=1)
    k = P / (P + STEADY)
    lg = {c: 100 * d[c].sum() / P.sum() for c in RATES}
    f = pd.DataFrame(index=d.index)
    for c in RATES:
        f[c] = (100 * d[c] / P - lg[c]) * k
    f["eff"] = 100 * (d.pts - d.tsa * lg["pts"] / lg["tsa"]) / P * k
    f["onoff"] = f["ondef"] = 0.0
    if teams is not None and "off_rating" in d:
        t = teams.reindex(d.team_id)
        share = (d["min"].to_numpy() / (t["gp"].to_numpy() * 48)).clip(0.02, 0.9)
        kk = P / (P + ONCOURT)
        for col, out in (("off_rating", "onoff"), ("def_rating", "ondef")):
            without = (t[col].to_numpy() - share * d[col]) / (1 - share)
            f[out] = ((d[col] - without) * kk).fillna(0.0)
    f["ht"] = 0.0 if inches is None else (inches.reindex(d.index) - 79).fillna(0.0)
    return f


def season_features(y: int) -> tuple[pd.DataFrame, pd.Series]:
    d = nba.player_seasons(y)
    return features(d, nba.team_seasons(y), nba.rosters(y).inches), d.poss


def _lineups(y: int) -> pd.DataFrame:
    l = nba.read("lineups", y, ["group_id", "poss", "off_rating", "def_rating", "season_type", "per_mode", "measure_type"])
    l = l[(l.season_type == "regular-season") & (l.per_mode == "totals") & (l.measure_type == "advanced") & (l.poss >= 40)]
    return l.assign(ids=[[int(x) for x in s.strip("-").split("-")] for s in l.group_id])


def _ridge(X, y, w, lam=0.05):
    s = X.std(0)
    Z = np.c_[np.ones(len(X)), X / s]
    A = (Z * w[:, None]).T @ Z + np.diag([0.0] + [lam * w.sum()] * X.shape[1])
    b = np.linalg.solve(A, (Z * w[:, None]).T @ y)
    b[1:] /= s
    return b


def _corr(a, b, w):
    a, b = a - np.average(a, weights=w), b - np.average(b, weights=w)
    return float((w * a * b).sum() / np.sqrt((w * a * a).sum() * (w * b * b).sum()))


def fit(last: int) -> dict:
    X, O, D, W, Y = [], [], [], [], []
    prev, poss = season_features(nba.FIRST_LINEUPS)
    for y in range(nba.FIRST_LINEUPS + 1, last + 1):
        lg = nba.team_seasons(y).off_rating.mean()
        ok = set(poss.index[poss > 800])
        for r in _lineups(y).itertuples():
            if all(i in ok for i in r.ids):
                X.append(prev.loc[r.ids, COLS].sum().to_numpy())
                O.append(r.off_rating - lg); D.append(lg - r.def_rating); W.append(r.poss); Y.append(y)
        prev, poss = season_features(y)
    X, O, D, W, Y = np.array(X), np.array(O), np.array(D), np.array(W, float), np.array(Y)
    tr = Y <= last - 5                                   # hold out the five most recent seasons to check it
    bo, bd = _ridge(X[tr], O[tr], W[tr]), _ridge(X[tr], D[tr], W[tr])
    pred = bo[0] + bd[0] + X[~tr] @ (bo[1:] + bd[1:])
    real, w = (O + D)[~tr], W[~tr]
    big = w >= 300
    slope = float(np.polyfit(pred, real, 1, w=np.sqrt(w))[0])
    test = {"lineups": int((~tr).sum()), "possessions": int(w.sum()), "seasons": [last - 4, last], "slope": round(slope, 2),
            "corr": round(_corr(pred, real, w), 3), "corrBig": round(_corr(pred[big], real[big], w[big]), 3), "bigLineups": int(big.sum())}
    bo, bd = _ridge(X, O, W), _ridge(X, D, W)
    err = np.sqrt(np.average((pred - real)[big] ** 2, weights=w[big]))
    out = {"fittedThrough": last, "cols": COLS, "off": bo.round(5).tolist(), "def": bd.round(5).tolist(), "lineups": len(Y),
           "test": test, "residualBig": round(float(err), 2)}
    PATH.write_text(json.dumps(out, indent=1))
    log.info("impact: %s", test)
    return out


def load() -> dict:
    return json.loads(PATH.read_text())


def rate(f: pd.DataFrame, m: dict) -> pd.DataFrame:
    """Points per 100 possessions above an average player."""
    X = f[m["cols"]].to_numpy()
    out = pd.DataFrame({"off": X @ np.array(m["off"][1:]), "def": X @ np.array(m["def"][1:])}, index=f.index)
    out["net"] = out.off + out["def"]
    return out
