"""How far the forecasts can be trusted, worked out again from scratch.

    python -m pipeline audit

Every number here is out of sample: each season is forecast by a model trained on earlier seasons only, and the
calibration, the margin slope and the margin spread for a season also come only from the seasons before it.
Ranges come from resampling whole days of games, because games on one day share news and circumstances.
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression, RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .config import DEV_SEASONS, MODEL_DIR, TEST_SEASONS, TRAIN_START
from .model import Blend, bins, fit_temperature, log_loss, score, sigmoid

FILE, MARGINS = MODEL_DIR / "audit.json", MODEL_DIR / "margins.json"
RESAMPLES = 2000
SIMPLE = [("Net rating, home court and rest", ["home_court", "net_d", "b2b_d", "rest_d"]),
          ("Elo rating and home court", ["home_court", "elo_d"]), ("Win record and home court", ["home_court", "win_pct_d"])]


def slope_and_spread(z, margin) -> tuple[float, float]:
    """Points per unit of log-odds through the origin, and the miss that 8 in 10 games stay within."""
    z, margin = np.asarray(z, float), np.asarray(margin, float)
    k = float((z * margin).sum() / (z ** 2).sum())
    return k, float(np.quantile(np.abs(margin - k * z), 0.8))


def margin_for(prob: float, m: dict) -> dict:
    """Projected home margin. It comes from the win probability alone, so the two always agree and are frozen together."""
    p = min(max(prob, 1e-4), 1 - 1e-4)
    return {"home": round(m["slope"] * float(np.log(p / (1 - p))), 1), "within": round(m["within80"])}


def margins() -> dict:
    return json.loads(MARGINS.read_text()) if MARGINS.exists() else {}


def walk_forward(X, f, last: int) -> pd.DataFrame:
    """Raw and calibrated log-odds for every finished game since 2016-17, each from earlier seasons only."""
    out = []
    for s in range(DEV_SEASONS[0] - 3, last + 1):
        tr, v = f.final & f.season.between(TRAIN_START, s - 1), f.final & (f.season == s)
        if v.any():
            a, b = Blend().fit(X[tr], f.y[tr], f.season[tr]).parts(X[v])
            out.append(pd.DataFrame({"season": s, "lr": a, "xgb": b, "raw": (a + b) / 2}, index=f.index[v]))
    d = pd.concat(out).join(f[["date", "y", "margin", "h_n", "a_n", "playoffs", "h_known", "a_known"]])
    for col, name in (("raw", "z"), ("lr", "z_lr"), ("xgb", "z_xgb")):
        d[name] = np.nan
        for s in range(DEV_SEASONS[0], last + 1):
            c = d.season.between(s - 3, s - 1)
            d.loc[d.season == s, name] = fit_temperature(d[col][c].to_numpy(), d.y[c].to_numpy()) * d[col][d.season == s]
    return d


def run(X, f, season: int, version: str, now: str) -> dict:
    d = walk_forward(X, f, season)
    t = d[d.season >= TEST_SEASONS[0]].copy()
    y = t.y.to_numpy()

    def walk(fit):
        o = pd.Series(np.nan, index=t.index)
        for s in sorted(t.season.unique()):
            v = t.index[t.season == s]
            o[v] = fit(f.final & f.season.between(TRAIN_START, s - 1), v)
        return o.to_numpy()

    days = np.unique(t.date.astype(str), return_inverse=True)[1]
    rng = np.random.default_rng(20261222)
    weights = [np.bincount(rng.integers(0, days.max() + 1, days.max() + 1), minlength=days.max() + 1)[days] for _ in range(RESAMPLES)]
    ci = lambda x: [round(float(q), 5) for q in np.percentile([np.average(x, weights=w) for w in weights], [2.5, 97.5])]
    loss = lambda p: -(y * np.log(p) + (1 - y) * np.log(1 - p))

    p = sigmoid(t.z)
    hit = (p > .5) == (y == 1)
    fav = np.maximum(p, 1 - p)

    # 1. Against simple methods, game by game.
    rivals = [(n, walk(lambda tr, v, c=c: LogisticRegression(C=1.0).fit(X.loc[tr, c], f.y[tr]).predict_proba(X.loc[v, c])[:, 1])) for n, c in SIMPLE]
    rivals.append(("The usual home win rate, every game", walk(lambda tr, v: f.y[tr].mean())))
    parts = [("Logistic regression alone", sigmoid(t.z_lr)), ("XGBoost alone", sigmoid(t.z_xgb))]
    line = lambda name, q: {"name": name, "accuracy": float(((q > .5) == (y == 1)).mean()), "logLoss": log_loss(y, q),
                            "worse": float((loss(q) - loss(p)).mean()), "range": ci(loss(q) - loss(p))}

    # 2. Projected margin: slope and spread for each season come from the three before it.
    t["m"], covered = np.nan, []
    for s in sorted(t.season.unique()):
        c = d[d.season.between(s - 3, s - 1)]
        k, within = slope_and_spread(c.z, c.margin)
        v = t.season == s
        t.loc[v, "m"] = k * t.z[v]
        covered.append((np.abs(t.margin[v] - t.m[v]) <= within).to_numpy())
    miss = np.abs(t.margin - t.m).to_numpy()
    ridge = lambda c: walk(lambda tr, v: make_pipeline(StandardScaler(with_mean=False), RidgeCV(np.logspace(0, 5, 20))).fit(X.loc[tr, c], f.margin[tr]).predict(X.loc[v, c]))
    m_rivals = [("Separate margin model with every input", ridge(list(X.columns))), ("Net rating and home court", ridge(["home_court", "net_d"])),
                ("The usual home margin, every game", walk(lambda tr, v: f.margin[tr].mean()))]

    # 3. Calibration: a slope of 1 means the percentages are the right size. Above 1 they are too cautious, below 1 too bold.
    z = t.z.to_numpy()[:, None]
    fit = lambda w=None: LogisticRegression(C=1e9).fit(z, y, sample_weight=w)
    slopes = [fit(w).coef_[0][0] for w in weights[:400]]

    few = np.minimum(t.h_n, t.a_n) < 10
    groups = [("Regular games, both teams past 10 games", ~few & (t.playoffs == 0)), ("A team has played fewer than 10", few),
              ("Playoffs", t.playoffs == 1), ("No injury report for a team", (t.h_known * t.a_known) == 0)]
    now_ = t.season == season
    n_now = int(now_.sum())
    out = {
        "asOf": now, "version": version, "n": len(t), "through": str(t.date.max()), "seasons": [int(t.season.min()), season],
        "accuracy": float(hit.mean()), "accuracyRange": ci(hit.astype(float)), "logLoss": log_loss(y, p), "logLossRange": ci(loss(p)),
        "rivals": [line(n, q) for n, q in rivals], "parts": [line(n, q) for n, q in parts],
        "calibration": {"slope": float(fit().coef_[0][0]), "range": [float(q) for q in np.percentile(slopes, [2.5, 97.5])],
                        "top": {"from": .85, "n": int((fav >= .85).sum()), "said": float(fav[fav >= .85].mean()), "won": float(hit[fav >= .85].mean())},
                        "highest": float(fav.max()), "bins": bins(y, p)},
        "margin": {"mae": float(miss.mean()), "median": float(np.median(miss)), "within5": float((miss <= 5).mean()), "within10": float((miss <= 10).mean()),
                   "covered80": float(np.concatenate(covered).mean()), "variance": float(1 - ((t.margin - t.m) ** 2).sum() / ((t.margin - t.margin.mean()) ** 2).sum()),
                   "rivals": [{"name": n, "mae": float(np.abs(t.margin - q).mean())} for n, q in m_rivals]},
        "groups": [{"name": n, "n": int(k.sum()), **{a: score(y[k], p[k])[a] for a in ("accuracy", "logLoss")}, "expected": float(fav[k].mean())}
                   for n, k in ((n, k.to_numpy()) for n, k in groups) if k.sum() >= 100],
        "home": {"season": season, "n": n_now, "won": float(y[now_].mean()) if n_now else None, "said": float(p[now_].mean()) if n_now else None,
                 "se": float(np.sqrt((p[now_] * (1 - p[now_])).sum()) / n_now) if n_now else None},
    }
    # The margin rule for this model version. Written once and never revised, so old projections cannot move.
    saved = margins()
    if version not in saved:
        c = d[d.season.between(season - 3, season - 1)]
        k, within = slope_and_spread(c.z, c.margin)
        saved[version] = {"slope": round(k, 4), "within80": round(within, 2), "since": now, "learnedFrom": [season - 3, season - 1], "games": len(c)}
        MARGINS.write_text(json.dumps(saved, indent=1))
    FILE.write_text(json.dumps(out, indent=1))
    return out
