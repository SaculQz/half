"""Trade Lab inputs: who is on each roster, what he earns this season, and what his numbers say.

Salaries come from ESPN's public roster feed, the same source as the site's injury list. The feed still shows
some of last summer's old deals, so salaries.json holds the figures ESPN published on December 15 for players whose
salary is missing or out of date there. Whoever is in neither, or where the sources cannot both be right, has no
salary (None), and the page then refuses to say a trade works under the cap rules. Team totals leave out money
owed to players who were waived.
If the feed looks wrong as a whole, nothing is published and the last good version stays up.
"""
from __future__ import annotations

import json
import logging
import re
from pathlib import Path

import numpy as np
import pandas as pd

from . import impact, official as nba
from .config import ESPN, MODEL_DIR
from .gems import f
from .league import TEAM_DIV
from .sources import _get, norm_name

log = logging.getLogger("halfcourt.contracts")
RULES = Path(__file__).with_name("caprules.json")
PUBLISHED = Path(__file__).with_name("salaries.json")
CHECK = MODEL_DIR / "tradecheck.json"
LOW, HIGH = 50_000, 75_000_000        # a full-season salary outside this range is a feed error
REPLACEMENT = -2.0                    # points per 100 possessions: a player anyone could sign for the minimum
ENOUGH, ENOUGH_BEFORE = 150, 300      # minutes needed this season, or last season instead


def fetch_rosters() -> dict[int, dict]:
    return {t: _get(f"{ESPN}/teams/{t}/roster").json() for t in sorted(TEAM_DIV)}


def parse_roster(doc: dict, season: int) -> list[dict]:
    out = []
    for a in doc.get("athletes", []):
        c = a.get("contract") or {}
        now = (c.get("season") or {}).get("year") == season
        by_year = {(x.get("season") or {}).get("year"): x.get("salary") for x in a.get("contracts", [])}
        pay = c.get("salary") if now else by_year.get(season)
        ok = isinstance(pay, (int, float)) and LOW <= pay <= HIGH
        listed = by_year.get(season)
        if ok and listed and abs(listed - pay) > 1:       # the feed disagrees with itself
            ok = False
        num = lambda k: int(c[k]) if now and ok and isinstance(c.get(k), (int, float)) and LOW <= c[k] <= HIGH else None
        flag = lambda k: bool(now and (c.get(k) or {}).get("active"))
        out.append({
            "id": int(a["id"]), "name": a["displayName"], "pos": (a.get("position") or {}).get("abbreviation", ""),
            "age": a.get("age"), "exp": (a.get("experience") or {}).get("years"), "num": a.get("jersey"),
            "inches": a.get("height"), "status": (a.get("injuries") or [{}])[0].get("status"),
            "pay": int(pay) if ok else None, "zero": pay == 0,
            "out": num("outgoingTradeValue"), "in": num("incomingTradeValue"),
            "years": c.get("yearsRemaining") if now and ok else None,
            "flags": [k for k, on in (("restricted", bool(now and c.get("tradeRestriction"))), ("poison", flag("poisonPillProvision")),
                                      ("kicker", flag("tradeKicker")), ("min", bool(now and c.get("minimumSalaryException")))) if on]})
    return out


def acquired(text) -> dict:
    """The league's own note on how a team got him: "Signed on 11/16/26", "Traded from OKC on 07/19/26"."""
    m = re.search(r"^(Signed|Traded|Awarded).*?(\d\d)/(\d\d)/(\d\d)$", str(text or "").strip())
    return {"how": m[1].lower(), "on": f"20{m[4]}-{m[2]}-{m[3]}"} if m else {"how": "draft" if "Draft" in str(text) else None, "on": None}


def correct(p: dict, pub: dict) -> None:
    """Swap in the published salary, unless he has signed somewhere since it was published."""
    p["src"] = "feed" if p["pay"] is not None else None
    if p["how"] in ("signed", "awarded") and p["on"] and p["on"] > pub["asOf"]:
        p.update(pay=None, out=None, years=None, src=None, **{"in": None})      # a new deal nobody has reported here yet
    elif p["name"] in pub["disagree"]:
        p.update(pay=None, out=None, years=None, src="disagree", **{"in": None})
    elif p["name"] in pub["pay"]:
        m, last = pub["pay"][p["name"]]
        pay = round(m * 1e6)
        p.update(pay=pay, out=pay, years=last - pub["season"] + 1, src="published", **{"in": pay})
    if p["name"] in pub["held"]:
        p["flags"].append("held")
    if p["twoWay"]:                                        # two-way pay is separate and does not count against the cap
        p.update(pay=None, out=None, years=None, src=None, **{"in": None})


def check(teams: dict[int, list[dict]]) -> None:
    ps = [p for t in teams.values() for p in t]
    if len(teams) != 30 or any(len(t) < 13 for t in teams.values()):
        raise RuntimeError("the roster feed is incomplete")
    if len({p["id"] for p in ps}) != len(ps):
        raise RuntimeError("the roster feed lists a player on two teams")
    known = sum(p["pay"] is not None for p in ps) / len(ps)
    if known < 0.5:                                        # about one in six is on a two-way deal, which has no salary here
        raise RuntimeError(f"only {known:.0%} of players have a salary")


def statlines(season: int, model: dict) -> pd.DataFrame:
    """One row per player: this season's numbers, or last season's for someone who has barely played."""
    parts = []
    for y, need in ((season, ENOUGH), (season - 1, ENOUGH_BEFORE)):
        d = nba.player_seasons(y)
        # The on-court numbers belong to the team he was on, so they are used only for the current season.
        r = impact.rate(impact.features(d, nba.team_seasons(y) if y == season else None, nba.rosters(y).inches), model)
        d = d.join(r.rename(columns={"off": "io", "def": "id_"})[["io", "id_"]])
        parts.append(d[d["min"] >= need].assign(year=y))
    return pd.concat([parts[0], parts[1][~parts[1].index.isin(parts[0].index)]])


def document(season: int, model: dict, rosters: dict[int, dict] | None = None) -> dict:
    raw = {t: parse_roster(d, season) for t, d in (rosters or fetch_rosters()).items()}
    check(raw)
    pub = json.loads(PUBLISHED.read_text())
    pub = pub if pub["season"] == season else None
    s = statlines(season, model)
    ros = nba.rosters(season)
    keys: dict[str, list[int]] = {}
    for i, n in pd.concat([ros.player.map(norm_name) if "player" in ros else pd.Series(dtype=str), s.player_name.map(norm_name)]).items():
        if i not in keys.setdefault(n, []):
            keys[n].append(int(i))
    players = []
    for t, ps in raw.items():
        for p in ps:
            ids = keys.get(norm_name(p["name"]), [])
            if len(ids) > 1:                               # two players share the name: use the one on this team
                ids = [i for i in ids if i in ros.index and nba.TEAM.get(int(ros.team_id[i])) == t]
            i = ids[0] if len(ids) == 1 else None
            x = s.loc[i] if i in s.index else None
            here = i in ros.index and nba.TEAM.get(int(ros.team_id[i])) == t      # the league's roster agrees he is on this team
            stats = None if x is None else {
                "y": int(x.year), "gp": int(x.gp), "mpg": f(x["min"] / x.gp), "ppg": f(x.pts / x.gp), "rpg": f(x.reb / x.gp), "apg": f(x.ast / x.gp),
                "spg": f(x.stl / x.gp), "bpg": f(x.blk / x.gp), "tpa": f(x.fg3a / x.gp), "tpm": f(x.fg3m / x.gp, 2), "fga": f(x.fga / x.gp), "orb": f(x.oreb / x.gp), "tov": f(x.tov / x.gp),
                "ts": f(100 * x.ts_pct), "usage": f(100 * x.usg_pct), "off": f(x.io, 2), "def": f(x.id_, 2)}
            q = {**p, "team": t, "nba": i, "s": stats, "twoWay": bool(here and int(ros.supplemental_status[i] or 0) == 1),
                 **(acquired(ros.how_acquired[i]) if here else {"how": None, "on": None})}
            q.pop("zero")
            if pub:
                correct(q, pub)
            players.append(q)
    rules = json.loads(RULES.read_text())
    known = [p for p in players if p["pay"] is not None and not p["twoWay"]]
    return {"season": season, "rules": rules if rules["season"] == season else None, "published": pub and {k: pub[k] for k in ("asOf", "source")},
            "check": json.loads(CHECK.read_text()) if CHECK.exists() else None,
            "replacement": REPLACEMENT, "price": price(known, rules), "known": len(known), "players": players}


def price(known: list[dict], rules: dict) -> float:
    """Dollars paid across the league, above the minimum, for each point per game above a replacement player."""
    rated = [p for p in known if p["s"]]
    points = sum(max(0.0, p["s"]["off"] + p["s"]["def"] - REPLACEMENT) * p["s"]["mpg"] / 48 for p in rated)
    return round(sum(max(0, p["pay"] - rules["minSalary"]) for p in rated) / points)
