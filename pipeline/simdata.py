"""Inputs for the Simulator. The simulations themselves run in src/lib/sim.

Team strength is points per game better than an average team: a ridge fit to this season's margins and
opponents, started from part of last season's level. The settings below were chosen on 2005-06 to
2025-26 (see data/model/simcheck.json).
"""
from __future__ import annotations

import datetime as dt
import json

import numpy as np
import pandas as pd

from . import impact, official as nba
from .config import MODEL_DIR
from .gems import f
from .league import TEAM_DIV

CARRY, PRIOR_GAMES, CAP = 0.6, 10, 30
MODEL = {"hca": 2.0, "game": 12.53, "drift": 2.5}      # sqrt(12.53^2 + 2 * 2.5^2) = the 13.0 points seen in real games
CHECK = MODEL_DIR / "simcheck.json"


def strengths(g: pd.DataFrame, prior: dict[int, float], k: float, hca: float) -> dict[int, float]:
    """g has home, away and margin. Blowouts count as at most CAP points."""
    T = sorted(prior)
    ix = {t: i for i, t in enumerate(T)}
    A = np.eye(len(T)) * k
    b = np.array([prior[t] for t in T], float) * k
    h, a = g.home.map(ix).to_numpy(), g.away.map(ix).to_numpy()
    m = np.clip(g.margin.to_numpy(float), -CAP, CAP) - hca
    np.add.at(A, (h, h), 1); np.add.at(A, (a, a), 1); np.add.at(A, (h, a), -1); np.add.at(A, (a, h), -1)
    np.add.at(b, h, m); np.add.at(b, a, -m)
    s = np.linalg.solve(A, b)
    return {t: float(x) for t, x in zip(T, s - s.mean())}


def season_doc(games: pd.DataFrame, fresh: dict, season: int, now: dt.datetime, model: dict, roster_status: dict[int, str] | None = None) -> dict:
    """games: the site's own schedule table. fresh: finals from today that the archive does not have yet."""
    r = games[(games.season_type == 2) & ~games.note.str.contains("Cup Championship")].copy()
    for gid, (hs, as_) in fresh.items():
        r.loc[r.game_id == gid, ["home_score", "away_score", "final"]] = [hs, as_, True]
    r["margin"] = r.home_score - r.away_score
    ids = sorted(TEAM_DIV)
    zero = {t: 0.0 for t in ids}
    old = strengths(r[(r.season == season - 1) & r.final.astype(bool)], zero, 3, MODEL["hca"])
    cur = r[r.season == season]
    done, todo = cur[cur.final.astype(bool)], cur[~cur.final.astype(bool)]
    s = strengths(done, {t: CARRY * old[t] for t in ids}, PRIOR_GAMES, MODEL["hca"])
    rec = {t: {"w": 0, "l": 0, "confW": 0, "confL": 0} for t in ids}
    h2h: dict[str, int] = {}
    for g in done.itertuples():
        w, l = (g.home, g.away) if g.margin > 0 else (g.away, g.home)
        rec[w]["w"] += 1; rec[l]["l"] += 1
        h2h[f"{w}-{l}"] = h2h.get(f"{w}-{l}", 0) + 1
        if TEAM_DIV[w][0] == TEAM_DIV[l][0]:
            rec[w]["confW"] += 1; rec[l]["confL"] += 1
    return {"season": season, "through": str(done.date.max()), "model": MODEL, "h2h": h2h,
            "teams": [{"id": t, "conf": TEAM_DIV[t][0], "strength": round(s[t], 2), **rec[t]} for t in ids],
            "games": [[int(g.home), int(g.away)] for g in todo.itertuples()],
            "check": json.loads(CHECK.read_text()) if CHECK.exists() else None}


PLAYER_COLS = ["id", "name", "team", "pos", "inches", "gp", "mpg", "ppg", "rpg", "apg", "ts", "usage", "off", "def"]


def player_pool(y: int, model: dict, minutes: int, current: bool = False) -> dict:
    """Every regular of one season as compact rows."""
    d = nba.player_seasons(y)
    ros = nba.rosters(y)
    r = impact.rate(impact.features(d, nba.team_seasons(y), ros.inches), model)
    team = d.team_id
    if current:                                         # where he plays now, not where he started the season
        team = ros.team_id.reindex(d.index).fillna(d.team_id).astype(int)
        d = d[d.index.isin(ros.index)]
    rows = []
    for i, p in d[d["min"] >= minutes].sort_values("min", ascending=False).iterrows():
        inch = ros.inches.get(i)
        rows.append([int(i), p.player_name, nba.TEAM[int(team[i])], ros.position.get(i) or "", f(inch, 0), int(p.gp), f(p["min"] / p.gp), f(p.pts / p.gp),
                     f(p.reb / p.gp), f(p.ast / p.gp), f(100 * p.ts_pct), f(100 * p.usg_pct), f(r.off[i]), f(r["def"][i])])
    return {"season": y, "cols": PLAYER_COLS, "rows": rows}


def finals_teams(y: int):
    """(champion, runner-up, date of the last game), from the last playoff game played."""
    g = nba.game_logs(y, "playoffs")
    if g.empty:
        return None
    last = g[g.date == g.date.max()]
    w, l = last[last.wl == "W"].team_id.unique(), last[last.wl == "L"].team_id.unique()
    return (int(w[0]), int(l[0]), g.date.max()) if len(w) == 1 and len(l) == 1 else None


# Names the franchises used at the time, where they differ from today's.
OLD = {"Seattle SuperSonics": ("SEA", "#00653a"), "Vancouver Grizzlies": ("VAN", "#00a4a7"), "New Jersey Nets": ("NJ", "#0a2c5e"),
       "Charlotte Bobcats": ("CHA", "#f26532"), "New Orleans Hornets": ("NOH", "#0093b1"), "Washington Bullets": ("WAS", "#c8102e"),
       "New Orleans/Oklahoma City Hornets": ("NOK", "#0093b1")}


def team_year(y: int, model: dict, live: bool = False) -> list[dict]:
    t = nba.team_seasons(y)
    d = nba.player_seasons(y)
    lg = {"o": float(t.off_rating.mean()), "pace": float(t.pace.mean())}
    fin = None if live else finals_teams(y)
    po = set() if live else set(nba.game_logs(y, "playoffs").team_id.unique())
    out = []
    for i, x in t.sort_values("net_rating", ascending=False).iterrows():
        top = d[(d.team_id == i) & (d.gp >= 10)].assign(ppg=lambda q: q.pts / q.gp).nlargest(3, "ppg")
        old = OLD.get(x.team_name)
        out.append({"y": y, "id": nba.TEAM[int(i)], "name": x.team_name, **({"abbr": old[0], "color": old[1]} if old else {}), "w": int(x.w), "l": int(x.l),
                    "o": f(x.off_rating - lg["o"]), "d": f(lg["o"] - x.def_rating), "pace": f(x.pace), "lo": f(lg["o"]), "lp": f(lg["pace"]),
                    "fin": None if live else "champion" if fin and fin[0] == i else "finals" if fin and fin[1] == i else "playoffs" if i in po else "missed",
                    "top": [[p.player_name, f(p.ppg)] for p in top.itertuples()]})
    return out
