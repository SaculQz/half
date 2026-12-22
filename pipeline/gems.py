"""Hidden Gems: find players whose numbers have run ahead of their reputation.

The Gem Score (0-100) is a fixed weighted average of five parts, each on a 0-100 scale:

  30%  Impact       percentile of points per 100 possessions he is worth (see impact.py)
  25%  Overlooked   how far that sits above his profile (scoring, minutes and shot share)
  20%  Form         last 10 games against his earlier games, as a z-score
  15%  Growth       impact per 100 possessions against last season (rookies: against their first half)
  10%  Efficiency   true shooting in his last 15 games against his earlier games, as a z-score

A part that cannot be measured counts as a neutral 50. The total is then pulled towards 50 for small
samples: score = 50 + (raw - 50) * minutes / (minutes + 250).
"""
from __future__ import annotations

import datetime as dt
import logging
import math

import numpy as np
import pandas as pd

from . import impact, official as nba

log = logging.getLogger("halfcourt.gems")
WEIGHTS = {"impact": 0.30, "overlooked": 0.25, "form": 0.20, "growth": 0.15, "efficiency": 0.10}
MIN_GAMES, MIN_MINUTES, ACTIVE_DAYS = 10, 200, 21
STAR = 90                        # profile percentile: household names are not gems
RECENT, RECENT_TS = 10, 15
CATEGORIES = ("underrated", "breakout", "rookie", "bench", "defender", "hot", "efficient")


def phi(z):
    return 0.5 * (1 + math.erf(z / math.sqrt(2)))


def game_score(g: pd.DataFrame) -> pd.Series:
    """John Hollinger's public Game Score formula."""
    return (g.pts + 0.4 * g.fgm - 0.7 * g.fga - 0.4 * (g.fta - g.ftm) + 0.7 * g.oreb + 0.3 * g.dreb + g.stl
            + 0.7 * g.ast + 0.7 * g.blk - 0.4 * g.pf - g.tov)


def ts(g):
    att = g.fga.sum() + 0.44 * g.fta.sum()
    return float(50 * g.pts.sum() / att) if att > 0 else None


def pct(s: pd.Series) -> pd.Series:
    return s.rank(pct=True) * 100


def _totals(g: pd.DataFrame, pace: float) -> pd.DataFrame:
    d = g.groupby("player_id")[nba.COUNT].sum()
    d["gp"] = g.groupby("player_id").size()
    d["poss"] = d["min"] * pace / 48
    d["team_id"] = g.groupby("player_id").team_id.last()
    return d


def _form_z(a: pd.DataFrame, b: pd.DataFrame) -> float | None:
    """Recent (b) against earlier (a) game score per minute, using his own game-to-game spread."""
    if len(a) < 5 or len(b) < 5 or a["min"].sum() < 60 or b["min"].sum() < 60:
        return None
    ra, rb = a.gs.sum() / a["min"].sum(), b.gs.sum() / b["min"].sum()
    allg = pd.concat([a, b])
    mean = allg.gs.sum() / allg["min"].sum()
    # Spread of a game's score around his average, per square root of a minute.
    s2 = float((((allg.gs - mean * allg["min"]) ** 2) / allg["min"].clip(lower=4)).mean())
    se = math.sqrt(s2 / a["min"].sum() + s2 / b["min"].sum())
    return (rb - ra) / se if se > 0 else None


def _ts_z(a, b) -> float | None:
    na, nb = (float(x.fga.sum() + 0.44 * x.fta.sum()) for x in (a, b))
    if na < 50 or nb < 40:
        return None
    # One true-shooting attempt is worth about 1.1 points with a spread of about 1.15.
    return (ts(b) - ts(a)) / 50 / (1.15 * math.sqrt(1 / na + 1 / nb))


def compute(season: int, model: dict, cutoff: dt.date | None = None) -> pd.DataFrame:
    """Everything known on `cutoff` (or today). With a cutoff, only games before it are used."""
    logs = nba.game_logs(season)
    if cutoff:
        logs = logs[logs.date < cutoff]
    logs = logs.copy()
    logs["gs"] = game_score(logs)
    teams = nba.team_seasons(season)
    pace = float(teams.pace.mean())
    ros = nba.rosters(season)
    last_day = logs.date.max()
    tot = _totals(logs, pace)
    st = nba.starts(season).merge(logs[["game_id", "player_id"]], on=["game_id", "player_id"])
    started = st.groupby("player_id").started.sum()

    if cutoff is None:                                   # today: add the league's own on-court numbers
        off = nba.player_seasons(season)
        for c in ("off_rating", "def_rating", "net_rating", "usg_pct"):
            tot[c] = off[c]
        now = impact.rate(impact.features(tot, teams, ros.inches), model)
    else:
        now = impact.rate(impact.features(tot, None, ros.inches), model)
    prev_d = nba.player_seasons(season - 1)
    prev = impact.rate(impact.features(prev_d, None, nba.rosters(season - 1).inches), model)
    plain = impact.rate(impact.features(tot, None, ros.inches), model)      # like for like with last season

    d = tot.join(now.rename(columns={"off": "io", "def": "id", "net": "inet"}))
    d["name"] = logs.groupby("player_id").player_name.last()
    # Share of the team's shots, free throws and turnovers he uses while on the floor.
    tm = logs.groupby("team_id")[["fga", "fta", "tov", "min"]].sum()
    t = tm.reindex(d.team_id)
    use = d.fga + 0.44 * d.fta + d.tov
    d["usage"] = 100 * use.to_numpy() * (t["min"].to_numpy() / 5) / (d["min"].to_numpy() * (t.fga + 0.44 * t.fta + t.tov).to_numpy())
    d["mpg"], d["ppg"] = d["min"] / d.gp, d.pts / d.gp
    d["starts"] = started.reindex(d.index).fillna(0).astype(int)
    d["last"] = logs.groupby("player_id").date.last()
    for c in ("age", "exp", "position", "height", "num"):
        d[c] = ros[c].reindex(d.index)
    d["onRoster"] = d.index.isin(ros.index)
    # A mid-season trade: his roster team is where he plays now.
    d["team"] = ros.team_id.reindex(d.index).fillna(d.team_id).astype(int)
    ok = (d.gp >= MIN_GAMES) & (d["min"] >= MIN_MINUTES)
    if cutoff is None:
        ok &= d.onRoster & (d["last"] >= last_day - dt.timedelta(days=ACTIVE_DAYS))
    d = d[ok].copy()

    d["pImpact"], d["pOff"], d["pDef"] = pct(d.inet), pct(d.io), pct(d.id)
    d["pUsage"] = pct(d.usage)
    d["profile"] = pct((pct(d.ppg) * 2 + pct(d.mpg) + pct(d.usage)) / 4)
    z1, z2, r1, r2, half = {}, {}, {}, {}, {}
    by = {k: v for k, v in logs[logs.player_id.isin(d.index)].groupby("player_id")}
    for pid, g in by.items():
        z1[pid] = _form_z(g.iloc[:-RECENT], g.iloc[-RECENT:])
        z2[pid] = _ts_z(g.iloc[:-RECENT_TS], g.iloc[-RECENT_TS:])
        n = len(g) // 2
        half[pid] = _form_z(g.iloc[:n], g.iloc[n:])
    d["zForm"], d["zTs"], d["zHalf"] = pd.Series(z1, dtype=float), pd.Series(z2, dtype=float), pd.Series(half, dtype=float)

    d["rookie"] = d.exp.astype(str).eq("R")
    p_ok = prev_d["min"].reindex(d.index).fillna(0) >= 300
    d["growth"] = (plain.net.reindex(d.index) - prev.net.reindex(d.index)).where(p_ok)
    for c, s in (("prevMpg", prev_d["min"] / prev_d.gp), ("prevPpg", prev_d.pts / prev_d.gp), ("prevImpact", prev.net), ("prevDef", prev["def"])):
        d[c] = s.reindex(d.index).where(p_ok)
    d["plainDef"] = plain["def"].reindex(d.index)

    c = pd.DataFrame(index=d.index)
    c["impact"] = d.pImpact
    c["overlooked"] = (50 + d.pImpact - d.profile).clip(0, 100)
    c["form"] = d.zForm.map(lambda z: 100 * phi(z), na_action="ignore")
    c["growth"] = pct(d.growth)
    rk = d.rookie & d.zHalf.notna()
    c.loc[rk, "growth"] = d.zHalf[rk].map(lambda z: 100 * phi(z))
    c["efficiency"] = d.zTs.map(lambda z: 100 * phi(z), na_action="ignore")
    raw = sum(c[k].fillna(50) * w for k, w in WEIGHTS.items())
    d["score"] = 50 + (raw - 50) * d["min"] / (d["min"] + 250)
    for k in WEIGHTS:
        d["c_" + k] = c[k]
    d["star"] = d.profile >= STAR

    age = pd.to_numeric(d.age, errors="coerce")
    role = d.mpg - d.prevMpg
    share = d.starts / d.gp
    lgts = 50 * logs.pts.sum() / (logs.fga.sum() + 0.44 * logs.fta.sum())
    d["ts"] = 50 * d.pts / (d.fga + 0.44 * d.fta).clip(lower=1)
    tests = {
        "underrated": (d.pImpact >= 70) & (d.profile <= 65) & (d.pImpact - d.profile >= 20),
        "breakout": (age <= 25) & ~d.rookie & (c.growth >= 70) & (role >= 2) & (d.pImpact >= 45),
        "rookie": d.rookie & (d.zHalf >= 0.5),
        "bench": (share < 0.4) & (d.mpg >= 12) & (d.pImpact >= 60),
        "defender": (d.pDef >= 85) & (d.pUsage <= 60) & ((d.rookie) | (age <= 25) | (d.plainDef - d.prevDef >= 0.3)),
        "hot": (d.zForm >= 1.0) & (d.pImpact >= 25),
        "efficient": (d.zTs >= 1.0) & (d.ts >= lgts - 3),
    }
    for k, m in tests.items():
        d["is_" + k] = m.fillna(False) & ~d.star
    d.attrs.update(logs=by, lgts=float(lgts), lastDay=last_day, pace=pace, teams=teams)
    return d


# ---------------------------------------------------------------- documents

STATS = [("pts36", "Points"), ("reb36", "Rebounds"), ("ast36", "Assists"), ("stl36", "Steals"), ("blk36", "Blocks"),
         ("tov36", "Turnovers"), ("ts", "True shooting"), ("fg3", "Three-point %"), ("usage", "Usage rate"),
         ("io", "Offense impact"), ("id", "Defense impact")]
NUMBER = {2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine"}


def f(x, n=1):
    return None if x is None or pd.isna(x) or not np.isfinite(float(x)) else round(float(x), n)


def ordinal(n: float) -> str:
    n = int(round(n))
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def explain(p, lgts: float) -> list[str]:
    """Plain sentences built only from his own numbers. No language model is involved."""
    last = p["name"].split()[-1]
    if last in ("Jr.", "Sr.", "II", "III", "IV"):
        last = p["name"].split()[-2]
    out = []
    side = "offense" if p.io - p.id > 1 else "defense" if p.id - p.io > 1 else None
    s = f"{last}'s numbers are worth {abs(p.inet):.1f} points per 100 possessions {'more' if p.inet >= 0 else 'less'} than an average player's, better than {p.pImpact:.0f}% of regulars"
    s += f", and most of it comes on {side}." if side and p.inet > 0.5 else "."
    out.append(s)
    if p.pImpact - p.profile >= 15:
        out.append(f"He does it quietly: {p.ppg:.1f} points in {p.mpg:.0f} minutes a game while using {p.usage:.0f}% of the team's plays (20% is an even share).")
    if p.zForm is not None and not pd.isna(p.zForm) and p.zForm >= 1:
        out.append(f"He is trending up. Over his last {RECENT} games he has averaged {p.rPts:.1f} points, {p.rReb:.1f} rebounds and {p.rAst:.1f} assists, against {p.ePts:.1f}, {p.eReb:.1f} and {p.eAst:.1f} before that.")
    if not pd.isna(p.zTs) and p.zTs >= 1:
        out.append(f"His shooting has sharpened too: {p.rTs:.1f}% true shooting over the last {RECENT_TS} games, up from {p.eTs:.1f}%. The league average is {lgts:.1f}%.")
    if not pd.isna(p.growth) and p.growth >= 0.7:
        out.append(f"His impact is up {p.growth:.1f} points per 100 possessions on last season"
                   + (f", with his minutes up from {p.prevMpg:.0f} to {p.mpg:.0f} a game." if p.mpg - p.prevMpg >= 2 else "."))
    if p.is_defender:
        out.append(f"On defense he collects {36 * p.stl / p['min']:.1f} steals and {36 * p.blk / p['min']:.1f} blocks per 36 minutes, and his defensive impact ranks in the {ordinal(p.pDef)} percentile.")
    if p.is_rookie and not pd.isna(p.zHalf):
        out.append("He is a rookie, and he has been better in the second half of his games so far than in the first.")
    if p.is_bench:
        out.append(f"He has started only {p.starts} of his {p.gp} games.")
    return out[:4]


def headlines(p) -> dict[str, str]:
    """One short line per category he is in, for the cards."""
    per36 = lambda c: 36 * p[c] / p["min"]
    out = {
        "underrated": f"Better impact than {p.pImpact:.0f}% of regulars, on just {p.ppg:.1f} points a game",
        "breakout": f"{p.prevMpg:.0f} minutes a game last season, {p.mpg:.0f} now, and his impact went up with them" if not pd.isna(p.prevMpg) else "",
        "rookie": "A rookie who keeps getting better as the season goes on",
        "bench": f"{p.inet:+.1f} points per 100 possessions with {p.starts} start{'' if p.starts == 1 else 's'} in {p.gp} games",
        "defender": f"{per36('stl'):.1f} steals and {per36('blk'):.1f} blocks per 36 minutes, {ordinal(p.pDef)} percentile defensive impact",
        "hot": f"{p.rPts:.1f} points, {p.rReb:.1f} rebounds, {p.rAst:.1f} assists over his last {RECENT}. Before that: {p.ePts:.1f}, {p.eReb:.1f}, {p.eAst:.1f}",
        "efficient": f"{p.rTs:.0f}% true shooting in his last {RECENT_TS} games, up from {p.eTs:.0f}%",
    }
    return {k: v for k, v in out.items() if p["is_" + k] and v}


def caution(p) -> str | None:
    if p["min"] < 400:
        return f"Small sample: {p['min']:.0f} minutes so far, so his score is held closer to 50."
    if not pd.isna(p.zForm) and p.zForm <= -1:
        return f"His last {RECENT} games have been weaker than what came before."
    if not pd.isna(p.zTs) and p.zTs >= 2:
        return "Hot shooting often cools off, so expect some of that jump to fade."
    return None


def documents(season: int, model: dict, check: dict | None) -> dict[str, dict]:
    d = compute(season, model)
    logs, lgts, teams = d.attrs["logs"], d.attrs["lgts"], d.attrs["teams"]
    m = d["min"]
    for k, c in (("pts36", "pts"), ("reb36", "reb"), ("ast36", "ast"), ("stl36", "stl"), ("blk36", "blk"), ("tov36", "tov")):
        d[k] = 36 * d[c] / m
    d["fg3"] = (100 * d.fg3m / d.fg3a.where(d.fg3a >= 30))
    pc = {k: (100 - pct(d[k]) if k == "tov36" else pct(d[k])) for k, _ in STATS}
    for pre, n, sl in (("r", RECENT, slice(-RECENT, None)), ("e", RECENT, slice(None, -RECENT))):
        for c in ("pts", "reb", "ast"):
            d[pre + c.title()] = pd.Series({i: logs[i].iloc[sl][c].mean() for i in d.index})
    d["rTs"] = pd.Series({i: ts(logs[i].iloc[-RECENT_TS:]) for i in d.index}, dtype=float)
    d["eTs"] = pd.Series({i: ts(logs[i].iloc[:-RECENT_TS]) for i in d.index}, dtype=float)
    abbr = {}
    for g in logs.values():
        abbr |= dict(zip(g.team_abbreviation, g.team_id))
    cards, docs = [], {}
    order = d[~d.star].score.rank(ascending=False, method="first")
    for pid, p in d.sort_values("score", ascending=False).iterrows():
        tags = [k for k in CATEGORIES if p["is_" + k]]
        card = {
            "id": int(pid), "name": p["name"], "team": nba.TEAM[int(p.team)], "pos": p.position or "", "age": f(p.age, 0),
            "exp": 0 if p.rookie else int(p.exp) if str(p.exp).isdigit() else None, "height": p.height, "jersey": p.num if isinstance(p.num, str) else None,
            "score": f(p.score, 0), "rank": None if p.star else int(order[pid]), "star": bool(p.star), "tags": tags,
            "gp": int(p.gp), "starts": int(p.starts), "min": int(p["min"]), "mpg": f(p.mpg), "ppg": f(p.ppg), "rpg": f(p.reb / p.gp), "apg": f(p.ast / p.gp),
            "ts": f(p.ts), "usage": f(p.usage), "impact": f(p.inet), "off": f(p.io), "def": f(p.id),
            "parts": {k: f(p["c_" + k], 0) for k in WEIGHTS}, "profile": f(p.profile, 0), "pImpact": f(p.pImpact, 0),
            "z": {"form": f(p.zForm, 2), "ts": f(p.zTs, 2), "half": f(p.zHalf, 2)},
            "growth": f(p.growth), "role": f(p.mpg - p.prevMpg),
            "spark": [f(x) for x in logs[pid].gs.rolling(5, min_periods=3).mean().iloc[-20:]],
            "lines": headlines(p),
        }
        cards.append(card)
        g = logs[pid]
        opp = [nba.TEAM.get(abbr.get(x.split()[-1], 0)) for x in g.matchup]
        docs[f"player:{pid}"] = {
            "card": card, "explain": explain(p, lgts), "caution": caution(p), "leagueTs": f(lgts),
            "official": {"off": f(p.get("off_rating")), "def": f(p.get("def_rating")), "net": f(p.get("net_rating")),
                         "teamNet": f(teams.net_rating.get(int(p.team)))},
            "stats": [{"key": k, "label": l, "value": f(p[k]), "pct": f(pc[k][pid], 0)} for k, l in STATS],
            "recent": {"games": RECENT, "pts": f(p.rPts), "reb": f(p.rReb), "ast": f(p.rAst), "ts": f(p.rTs)},
            "earlier": {"pts": f(p.ePts), "reb": f(p.eReb), "ast": f(p.eAst), "ts": f(p.eTs)},
            "lastSeason": None if pd.isna(p.prevMpg) else {"mpg": f(p.prevMpg), "ppg": f(p.prevPpg), "impact": f(p.prevImpact)},
            "games": [{"d": str(x.date), "o": o, "h": "vs." in x.matchup, "w": x.wl == "W", "min": int(x.min), "pts": int(x.pts), "reb": int(x.reb),
                       "ast": int(x.ast), "stl": int(x.stl), "blk": int(x.blk), "fga": int(x.fga), "fta": int(x.fta), "gs": f(x.gs)}
                      for x, o in zip(g.itertuples(), opp)]}
    docs["gems"] = {"season": season, "through": str(d.attrs["lastDay"]), "weights": WEIGHTS, "leagueTs": f(lgts),
                    "rules": {"games": MIN_GAMES, "minutes": MIN_MINUTES, "star": STAR}, "impactTest": {**model["test"], "learnedFrom": model["lineups"]}, "check": check, "players": cards}
    return docs


def history_check(model: dict, first: int, last: int) -> dict:
    """What happened next to past gems? Scores each season as of New Year's Day, then looks at the rest of it."""
    rows = []
    for y in range(first, last + 1):
        if y == 2021:                                    # that season had barely started on 1 January
            continue
        cut = dt.date(y, 1, 1)
        x = compute(y, model, cutoff=cut)
        g = nba.game_logs(y).assign(gs=lambda q: game_score(q))
        a, b = g[g.date < cut], g[g.date >= cut]
        n = b.groupby("player_id").agg(g2=("gs", "size"), m2=("min", "mean"), s2=("gs", "mean"), p2=("pts", "mean"))
        x = x.join(n).join(a.groupby("player_id").gs.mean().rename("s1"))
        x = x[(x.g2 >= 15) & ~x.star]
        x["season"], x["rank"] = y, x.score.rank(ascending=False)
        rows.append(x)
    v = pd.concat(rows)
    top = v["rank"] <= 25

    def group(q):
        return {"n": len(q), "minutes": f((q.m2 - q.mpg).mean()), "level": f((q.s2 - q.s1).mean())}
    past = [{"season": int(p.season), "name": p["name"], "team": nba.TEAM[int(p.team_id)], "score": f(p.score, 0), "mpg": f(p.mpg), "mpgAfter": f(p.m2),
             "ppg": f(p.ppg), "ppgAfter": f(p.p2)} for _, p in v[v["rank"] <= 3].sort_values(["season", "rank"], ascending=[False, True]).iterrows()]
    return {"seasons": [first, last], "top": group(v[top]), "rest": group(v[~top]), "past": past}
