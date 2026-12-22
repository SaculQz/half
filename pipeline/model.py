"""Win-probability model: logistic regression + XGBoost, averaged in log-odds.

Working in log-odds keeps every prediction exactly explainable: the logistic terms and the
XGBoost TreeSHAP values both add up in that space, so factor contributions sum to the
prediction with nothing left over.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.linear_model import LogisticRegression

from .config import TRAIN_START
from .features import FEATURES, GROUPS

XGB = dict(objective="binary:logistic", eta=0.03, max_depth=2, subsample=0.7, colsample_bytree=0.5,
           min_child_weight=30, reg_lambda=10, verbosity=0, seed=7, nthread=2)
ROUNDS = 300
LR_C = 0.01
SEASON_DECAY = 1.0     # recency weighting did not help on the development seasons


def sigmoid(z):
    return 1 / (1 + np.exp(-np.asarray(z, float)))


class Blend:
    def __init__(self):
        self.scale = self.coef = None
        self.intercept = 0.0
        self.bst: xgb.Booster | None = None
        self.temp = 1.0

    def fit(self, X: pd.DataFrame, y, season, decay: float = SEASON_DECAY):
        sw = decay ** (np.max(season) - np.asarray(season, float))
        self.scale = X.std().replace(0, 1).to_numpy()
        lr = LogisticRegression(C=LR_C, max_iter=5000).fit(X.to_numpy() / self.scale, y, sample_weight=sw)
        self.coef, self.intercept = lr.coef_[0], float(lr.intercept_[0])
        self.bst = xgb.train(XGB, xgb.DMatrix(X, y, weight=sw), ROUNDS)
        return self

    def parts(self, X: pd.DataFrame):
        lr = self.intercept + (X.to_numpy() / self.scale) @ self.coef
        return lr, self.bst.predict(xgb.DMatrix(X), output_margin=True)

    def logit(self, X):
        a, b = self.parts(X)
        return self.temp * (a + b) / 2

    def proba(self, X):
        return sigmoid(self.logit(X))

    def explain(self, X: pd.DataFrame) -> list[dict]:
        """Per-game contributions by factor group, in log-odds (positive favours the home team)."""
        lin = (X.to_numpy() / self.scale) * self.coef
        shap = self.bst.predict(xgb.DMatrix(X), pred_contribs=True)
        total = self.temp * (lin + shap[:, :-1]) / 2
        bias = self.temp * (self.intercept + shap[:, -1]) / 2
        idx = {c: i for i, c in enumerate(X.columns)}
        out = []
        for r in range(len(X)):
            d = {g: float(sum(total[r, idx[c]] for c in cols)) for g, cols in GROUPS.items()}
            # The base rate is the average home edge, so it belongs with home court.
            d["Home court"] += float(bias[r])
            out.append(d)
        return out

    def save(self, folder: Path, meta: dict):
        folder.mkdir(parents=True, exist_ok=True)
        self.bst.save_model(folder / "xgb.json")
        (folder / "model.json").write_text(json.dumps({
            "features": FEATURES, "scale": self.scale.tolist(), "coef": self.coef.tolist(),
            "intercept": self.intercept, "temp": self.temp, **meta}, indent=1))

    @classmethod
    def load(cls, folder: Path):
        m, d = cls(), json.loads((folder / "model.json").read_text())
        if d["features"] != FEATURES:
            raise RuntimeError("Saved model uses a different feature list. Re-run `python -m pipeline train`.")
        m.scale, m.coef = np.array(d["scale"]), np.array(d["coef"])
        m.intercept, m.temp = d["intercept"], d["temp"]
        m.bst = xgb.Booster()
        m.bst.load_model(folder / "xgb.json")
        return m, d


def fit_temperature(z, y) -> float:
    """One-parameter calibration on out-of-sample log-odds."""
    grid = np.linspace(0.7, 1.3, 61)
    return float(grid[np.argmin([log_loss(y, sigmoid(t * z)) for t in grid])])


def fit_before(X, f, season: int, calibrate=True, decay=SEASON_DECAY) -> Blend:
    """Train only on seasons strictly before `season`; calibrate on forward-chained predictions."""
    def one(s):
        tr = f.final & f.season.between(TRAIN_START, s - 1)
        return Blend().fit(X[tr], f.y[tr], f.season[tr], decay)
    m = one(season)
    if calibrate:
        zs, ys = [], []
        for s in range(season - 3, season):
            v = f.final & (f.season == s)
            zs.append(one(s).logit(X[v]))
            ys.append(f.y[v])
        m.temp = fit_temperature(np.concatenate(zs), np.concatenate(ys))
    return m


# -------------------------------------------------------------------- scoring
def log_loss(y, p):
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


def score(y, p) -> dict:
    y, p = np.asarray(y, float), np.asarray(p, float)
    if len(y) == 0:
        return {"n": 0, "correct": 0, "accuracy": None, "logLoss": None, "brier": None, "ece": None}
    hit = (p > 0.5) == (y == 1)
    return {"n": len(y), "correct": int(hit.sum()), "accuracy": float(hit.mean()), "logLoss": log_loss(y, p),
            "brier": float(np.mean((p - y) ** 2)), "ece": ece(y, p)}


def bins(y, p) -> list[dict]:
    """Reliability of the *favourite's* probability, in 5-point buckets."""
    y, p = np.asarray(y, float), np.asarray(p, float)
    fav, won = np.maximum(p, 1 - p), np.where(p > 0.5, y, 1 - y)
    out = []
    for lo in np.arange(0.5, 1.0, 0.05):
        m = (fav >= lo) & (fav < lo + 0.05 + (1e-9 if lo > 0.94 else 0))
        n = int(m.sum())
        out.append({"lo": round(float(lo), 2), "hi": round(float(lo + 0.05), 2), "n": n,
                    "predicted": float(fav[m].mean()) if n else None, "actual": float(won[m].mean()) if n else None,
                    "se": float(np.sqrt(fav[m].mean() * (1 - fav[m].mean()) / n)) if n else None})
    return out


def ece(y, p) -> float:
    b = [x for x in bins(y, p) if x["n"]]
    return float(sum(x["n"] * abs(x["predicted"] - x["actual"]) for x in b) / sum(x["n"] for x in b))
