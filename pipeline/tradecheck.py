"""How well do player ratings predict what a real mid-season trade does to a team?

Every in-season trade since 2004-05 is replayed with only the numbers known that day: the team's projected
five-man value before and after the deal, against how its results (adjusted for opponents) really changed.
Also measures how players' impact moves with age. Writes data/model/tradecheck.json, used by Trade Lab.
"""
from __future__ import annotations

import datetime as dt
import json

import numpy as np
import pandas as pd

from . import gems, impact, official as nba
from .contracts import CHECK, REPLACEMENT
from .simdata import strengths


def share_minutes(mpg: dict[int, float]) -> dict[int, float]:
    """240 minutes between the 11 men who play most, nobody above 42. The same rule as src/lib/sim/lineup.ts."""
    s = dict(sorted(mpg.items(), key=lambda x: -x[1])[:11])
    for _ in range(12):
        total, open_ = sum(s.values()), {i: v for i, v in s.items() if v < 42}
        base = sum(open_.values())
        if abs(total - 240) < 0.1 or not base:
            break
        for i, v in open_.items():
            s[i] = min(42, max(0, v + (240 - total) * v / base))
    return s


def aging(m: dict, first: int, last: int) -> dict[str, float]:
    """Average change in impact from one season to the next at each age, smoothed over neighbouring ages."""
    parts = []
    for y in range(first, last):
        a, b = nba.player_seasons(y), nba.player_seasons(y + 1)
        ra = impact.rate(impact.features(a, None, nba.rosters(y).inches), m).net
        rb = impact.rate(impact.features(b, None, nba.rosters(y + 1).inches), m).net
        parts.append(pd.DataFrame({"age": a.age.round(), "m1": a["min"], "i1": ra}).join(pd.DataFrame({"m2": b["min"], "i2": rb}), how="inner"))
    d = pd.concat(parts)
    d = d[(d.m1 >= 500) & (d.m2 >= 500)]
    w, c = 2 / (1 / d.m1 + 1 / d.m2), d.i2 - d.i1
    out = {}
    for age in range(19, 40):
        k = w * np.exp(-0.5 * ((d.age - age) / 1.2) ** 2)
        out[str(age)] = round(float((k * c).sum() / k.sum()), 3)
    return out


def grow(x: float, age: float, curve: dict[str, float], years: int) -> float:
    for k in range(years):
        x += curve[str(int(min(39, max(19, round(age) + k))))]
    return x


def moves(g: pd.DataFrame) -> pd.DataFrame:
    """Players who appeared for one team and, within three weeks, for another."""
    t = g.groupby(["player_id", "team_id"]).date.agg(["min", "max", "size"]).reset_index().sort_values(["player_id", "min"])
    n = t.shift(-1)
    ok = (t.player_id == n.player_id) & (t["size"] >= 15) & (n["size"] >= 10)
    t, n = t[ok], n[ok]
    ok = [(b - a).days <= 21 for a, b in zip(t["max"], n["min"])]
    return pd.DataFrame({"p": t.player_id, "f": t.team_id, "t": n.team_id.astype(int), "d": n["min"]})[ok]


def cases(y: int, m: dict, curve: dict) -> list[tuple]:
    g = nba.game_logs(y)
    ros, pace = nba.rosters(y), nba.team_seasons(y).pace.mean()
    age = pd.to_numeric(nba.player_seasons(y).age, errors="coerce")
    t = g.groupby(["game_id", "team_id"]).agg(pts=("pts", "sum"), m=("matchup", "first"), d=("date", "first")).reset_index()
    x = t[t.m.str.contains("vs")].merge(t[t.m.str.contains("@")], on="game_id", suffixes=("", "_a"))
    G = pd.DataFrame({"date": x.d, "home": x.team_id, "away": x.team_id_a, "margin": x.pts - x.pts_a})
    hca = G.margin.mean()
    full = strengths(G, {k: 0.0 for k in set(G.home)}, 3, hca)
    mv, out = moves(g), []
    for team in sorted(set(mv.f) | set(mv.t)):
        q = mv[(mv.f == team) | (mv.t == team)]
        d0 = q.d.min()
        q = q[[(d - d0).days <= 14 for d in q.d]]
        pre = g[g.date < d0]
        if pre.date.nunique() < 35:
            continue
        tot = gems._totals(pre, pace)
        net, mpg = impact.rate(impact.features(tot, None, ros.inches), m).net, tot["min"] / tot.gp
        own = pre[pre.team_id == team]
        days = sorted(own.date.unique())
        cut = days[-min(15, len(days))]
        r = own.groupby("player_id").agg(last=("date", "max"), n=("date", "size"))
        gone, come = set(q[q.f == team].p), set(q[q.t == team].p)
        before = set(r[(r["last"] >= cut) & (r.n >= 8)].index) | gone
        after = (before - gone) | come

        def level(who, years=0):
            return sum(v / 48 * grow(net.get(i, REPLACEMENT), age.get(i, 27), curve, years)
                       for i, v in share_minutes({i: mpg.get(i, 0) for i in who}).items())

        def results(z):
            return [z_.margin - hca + full[z_.away] if z_.home == team else hca - z_.margin + full[z_.home]
                    for z_ in z[(z.home == team) | (z.away == team)].itertuples()]
        a, b = results(G[G.date < d0]), results(G[G.date >= d0 + dt.timedelta(days=3)])
        if len(a) >= 30 and len(b) >= 18:
            out.append((level(after) - level(before), level(after, 2) - level(before, 2), np.mean(b) - np.mean(a), 1 / (1 / len(a) + 1 / len(b))))
    return out


def run(m: dict, last: int, first: int = 2005) -> dict:
    curve = aging(m, nba.FIRST, last)
    r = pd.DataFrame([c for y in range(first, last + 1) for c in cases(y, m, curve)], columns=["now", "later", "real", "w"])
    X = np.c_[np.ones(len(r)), r.now]
    A = (X * r.w.to_numpy()[:, None]).T @ X
    b = np.linalg.solve(A, (X * r.w.to_numpy()[:, None]).T @ r.real)
    s2 = float((r.w * (r.real - X @ b) ** 2).sum() / (len(r) - 2))
    # Results over 30 to 50 games are noisy by themselves (13 points a game). What is left over is real change the numbers missed.
    left = float(np.sqrt(max(0, np.average((r.real - X @ b) ** 2 - 169 / r.w, weights=r.w))))
    out = {"seasons": [first, last], "teams": len(r), "slope": round(float(b[1]), 2), "slopeError": round(float(np.sqrt(np.linalg.inv(A)[1, 1] * s2)), 2),
           "unexplained": round(left, 1), "spreadNow": round(float(r.now.std()), 2), "spreadLater": round(float(r.later.std()), 2), "aging": curve}
    CHECK.write_text(json.dumps(out, indent=1))
    return out
