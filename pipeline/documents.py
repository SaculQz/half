"""Turn engine state and predictions into the JSON documents the website reads."""
from __future__ import annotations

import datetime as dt
from collections import defaultdict

import numpy as np

from .features import GROUPS, P_STATS
from .league import TEAM_DIV
from .ledger import iso, official
from .model import bins, score, sigmoid

METRICS = [  # key, label, higher is better, decimals, unit, words for the strengths list
    ("ortg", "Offensive rating", True, 1, "", "Scoring efficiency"),
    ("drtg", "Defensive rating", False, 1, "", "Overall defense"),
    ("net", "Net rating", True, 1, "", "Point differential"),
    ("pace", "Pace", None, 1, "", ""),
    ("efg", "Effective FG%", True, 1, "%", "Shooting"),
    ("o_efg", "Opponent eFG%", False, 1, "%", "Contesting shots"),
    ("tov", "Turnover rate", False, 1, "%", "Ball security"),
    ("o_tov", "Forced turnover rate", True, 1, "%", "Forcing turnovers"),
    ("orb", "Offensive rebound rate", True, 1, "%", "Offensive rebounding"),
    ("o_orb", "Offensive rebounds allowed", False, 1, "%", "Defensive rebounding"),
    ("ftr", "Free throw rate", True, 1, "", "Getting to the line"),
    ("o_ftr", "Free throw rate allowed", False, 1, "", "Defending without fouling"),
]


# Everyday box-score numbers, shown alongside the efficiency metrics above.
BASIC = [
    ("ppg", "Points per game", True, 1, ""), ("oppg", "Points allowed", False, 1, ""),
    ("fgp", "Field goal %", True, 1, "%"), ("tpp", "Three-point %", True, 1, "%"),
    ("reb", "Rebounds", True, 1, ""), ("ast", "Assists", True, 1, ""), ("tovpg", "Turnovers", False, 1, ""),
]
CARD_STATUSES = {"Out", "Doubtful", "Questionable", "Day-To-Day"}


# What a card said about a game before tip-off. None of it may move once the game has started.
PREGAME = ("h2h", "homeForm", "awayForm", "injuries", "why", "margin", "basis")


def freeze(card: dict, before: dict | None) -> dict:
    """Keep the pre-game half of a card as last published before tip-off. Nothing is worked out afterwards to fill a gap."""
    for k in PREGAME:
        if before and k in before:
            card[k] = before[k]
    return card


def main_factors(contrib: dict, n: int = 3) -> list[dict]:
    """The factors that move this pick most, and which side each one helps."""
    top = sorted(contrib.items(), key=lambda x: -abs(x[1]))[:n]
    return [{"name": k, "side": "home" if v > 0 else "away"} for k, v in top if abs(v) >= 0.02]


def r(x, n=1):
    return None if x is None or not np.isfinite(x) else round(float(x), n)


def team_static(sched) -> dict[int, dict]:
    out = {}
    for t in sched.drop_duplicates("home_id").itertuples():
        tid = int(t.home_id)
        if tid not in TEAM_DIV:
            continue
        ab = t.home_abbreviation
        out[tid] = {"id": tid, "abbr": ab, "slug": ab.lower(), "city": t.home_location, "name": t.home_name,
                    "fullName": t.home_display_name, "color": "#" + t.home_color,
                    "altColor": "#" + t.home_alternate_color,
                    "logo": f"https://a.espncdn.com/i/teamlogos/nba/500-dark/{ab.lower()}.png",
                    "conference": TEAM_DIV[tid][0], "division": TEAM_DIV[tid][1]}
    return out


class Builder:
    def __init__(self, eng, games, sched, weights, now, season, team_box=None, players=None):
        self.e, self.w, self.now, self.season = eng, weights, now, season
        self.g = games[games.season == season]
        self.all = games
        self.static = team_static(sched)
        self.avg36 = float(weights @ eng.lg_rate) * 36
        self.players = {} if players is None else players.to_dict("index")
        self.records = self._records()
        self.basic = self._basic(team_box)
        self.summary = self._summaries()

    # ------------------------------------------------------------ team numbers
    def _records(self):
        rec = {t: defaultdict(int) for t in self.static}
        seq = defaultdict(list)
        # The Cup final is a real game but does not count in the standings.
        d = self.g[self.g.final & (self.g.season_type == 2) & ~self.g.note.str.contains("Cup Championship")]
        for g in d.itertuples():
            for t, home in ((g.home, True), (g.away, False)):
                won = (g.home_score > g.away_score) == home
                rec[t]["w" if won else "l"] += 1
                rec[t][("h" if home else "a") + ("w" if won else "l")] += 1
                seq[t].append(won)
                opp = g.away if home else g.home
                if TEAM_DIV[opp][0] == TEAM_DIV[t][0]:
                    rec[t]["cw" if won else "cl"] += 1
        out = {}
        for t, x in rec.items():
            s = seq[t]
            k = 0
            while k < len(s) and s[-1 - k] == s[-1]:
                k += 1
            n = x["w"] + x["l"]
            out[t] = {"w": x["w"], "l": x["l"], "pct": r(x["w"] / n, 3) if n else None,
                      "home": f"{x['hw']}-{x['hl']}", "away": f"{x['aw']}-{x['al']}", "conf": f"{x['cw']}-{x['cl']}",
                      "l10": f"{sum(s[-10:])}-{len(s[-10:]) - sum(s[-10:])}",
                      "l5": f"{sum(s[-5:])}-{len(s[-5:]) - sum(s[-5:])}",
                      "streak": (("W" if s[-1] else "L") + str(k)) if s else ""}
        for conf in ("East", "West"):
            ts = sorted([t for t in out if TEAM_DIV[t][0] == conf], key=lambda t: (-(out[t]["pct"] or 0), -out[t]["w"]))
            lead = out[ts[0]]
            for i, t in enumerate(ts):
                out[t]["seed"] = i + 1
                out[t]["gb"] = ((lead["w"] - out[t]["w"]) + (out[t]["l"] - lead["l"])) / 2
        return out

    def _basic(self, tb):
        """Per-game averages for the season and the last 10. The Cup final is excluded, as in official stats."""
        out = {t: {"season": {}, "last10": {}} for t in self.static}
        if tb is None:
            return out
        g = self.g[self.g.final & (self.g.season_type == 2) & ~self.g.note.str.contains("Cup Championship")]
        opp = {(x.game_id, x.home): x.away_score for x in g.itertuples()} | {(x.game_id, x.away): x.home_score for x in g.itertuples()}
        order = {gid: i for i, gid in enumerate(g.game_id)}
        d = tb[tb.game_id.isin(order)].copy()
        d["seq"] = d.game_id.map(order)
        d["oppg"] = [opp.get((a, b)) for a, b in zip(d.game_id, d.team_id)]
        for t, x in d.sort_values("seq").groupby("team_id"):
            for key, y in (("season", x), ("last10", x.tail(10))):
                if t in out and len(y):
                    out[t][key] = {
                        "ppg": y.pts.mean(), "oppg": y.oppg.mean(), "fgp": 100 * y.fgm.sum() / y.fga.sum(),
                        "tpp": 100 * y.tpm.sum() / y.tpa.sum(), "reb": (y.orb + y.drb).mean(), "ast": y.ast.mean(),
                        "tovpg": y.tov.mean()}
        return out

    def _summaries(self):
        s = {}
        for t in self.static:
            gs = self.e.teams[t].games if self.e.teams[t].season == self.season else []
            m = {}
            for k, *_ in METRICS:
                m[k] = float(np.mean([g[k] for g in gs])) if gs else None
            m["adjOff"], m["adjDef"] = self.e.teams[t].off, self.e.teams[t].dfn
            m["elo"] = self.e.teams[t].elo
            m["sos"] = float(np.mean([g["opp_net"] for g in gs])) if gs else None
            m.update({k: self.basic[t]["season"].get(k) for k, *_ in BASIC})
            for n in (5, 10):
                m[f"netL{n}"] = float(np.mean([g["net"] for g in gs[-n:]])) if gs else None
            s[t] = m
        ranks = {t: {} for t in s}
        order = [(k, hi) for k, _, hi, *_ in METRICS + BASIC] + [("elo", True), ("sos", True), ("netL5", True), ("netL10", True)]
        for k, hi in order:
            have = [t for t in s if s[t][k] is not None]
            for i, t in enumerate(sorted(have, key=lambda t: s[t][k], reverse=hi is not False)):
                ranks[t][k] = i + 1
        return {t: {"values": {k: r(v, 0 if k == "elo" else 1) for k, v in s[t].items()}, "ranks": ranks[t],
                    "last10": self._last10(t)} for t in s}

    def _last10(self, t):
        gs = self.e.teams[t].games[-10:] if self.e.teams[t].season == self.season else []
        vals = {k: float(np.mean([g[k] for g in gs])) for k, *_ in METRICS} if gs else {}
        return {k: r(v) for k, v in (vals | self.basic[t]["last10"]).items()}

    def strengths(self, t):
        rk = self.summary[t]["ranks"]
        items = [{"label": words, "metric": lab, "rank": rk[k], "value": self.summary[t]["values"][k], "unit": u}
                 for k, lab, hi, _, u, words in METRICS if hi is not None and k != "net" and k in rk]
        items.sort(key=lambda x: x["rank"])
        return {"strengths": [x for x in items if x["rank"] <= 10][:4],
                "weaknesses": [x for x in reversed(items) if x["rank"] >= 21][:4]}

    def before(self, t, date):
        """Games a team had played before `date`, so a finished game's page never shows its own result as form."""
        gs = self.e.teams[t].games if self.e.teams[t].season == self.season else []
        return [g for g in gs if date is None or g["date"] < date]

    def recent(self, t, n, date=None):
        return [{"gameId": int(g["game_id"]), "date": str(g["date"]), "home": g["home"], "opp": g["opp"], "won": g["won"],
                 "pf": int(g["pf"]), "pa": int(g["pa"]), "ortg": r(g["ortg"]), "drtg": r(g["drtg"]),
                 "net": r(g["net"]), "pace": r(g["pace"]), "oppNet": r(g["opp_net"])}
                for g in self.before(t, date)[-n:]]

    def impact(self, pid):
        return r(float(self.w @ self.e.rates(pid)) * 36 - self.avg36)

    def schedule(self, t, n):
        d = self.g[~self.g.final & ((self.g.home == t) | (self.g.away == t)) & (self.g.tip > self.now)]
        return [{"gameId": int(g.game_id), "tip": iso(g.tip), "home": g.home == t, "opp": int(g.away if g.home == t else g.home),
                 "note": g.note} for g in d.head(n).itertuples()]

    # ------------------------------------------------------------- predictions
    def factor_text(self, name, row, hc, ac, hn, an):
        f, S = row, lambda x: f"{x:+.1f}"
        if name == "Home court":
            if not f["home_court"]:
                return "Neutral floor, so there is no home edge."
            e = f["h_venue_edge"] - f["a_venue_edge"]
            who = hn if e > 0 else an
            return f"{hn} are at home. Home and road splits this season lean towards {who}." if abs(e) > .4 else \
                f"{hn} are at home. Home and road splits this season are close to even."
        if name == "Season strength":
            return (f"Opponent-adjusted net rating: {hn} {S(f['h_net'])}, {an} {S(f['a_net'])} per 100 possessions. "
                    f"Elo: {f['h_elo']:.0f} vs {f['a_elo']:.0f}.")
        if name == "Recent form":
            a, b = (self.before(f[k], f["date"]) for k in ("home", "away"))
            t = lambda g, n: f"{sum(x['won'] for x in g[-n:])}-{len(g[-n:]) - sum(x['won'] for x in g[-n:])}"
            m = lambda g, n: S(np.mean([x["net"] for x in g[-n:]])) if g else "n/a"
            return (f"Last 5: {hn} {t(a, 5)} ({m(a, 5)} net), {an} {t(b, 5)} ({m(b, 5)}). "
                    f"Last 10: {t(a, 10)} ({m(a, 10)}) vs {t(b, 10)} ({m(b, 10)}).")
        if name == "Schedule strength":
            return f"Average opponent net rating so far: {hn} {S(f['h_sos'])}, {an} {S(f['a_sos'])}."
        if name == "Four factors":
            best = max(("efg", "shooting"), ("tov", "turnovers"), ("orb", "offensive rebounding"), ("ftr", "free throws"),
                       key=lambda k: abs(f[f"h_{k[0]}"] - f[f"a_{k[0]}"]))
            who = hn if f[f"h_{best[0]}"] > f[f"a_{best[0]}"] else an
            return f"Over the last 10 games the widest gap is {best[1]}, in favor of {who}."
        if name == "Rest & fatigue":
            d = lambda side: ("second night of a back-to-back" if f[f"{side}_b2b"] else
                              "5+ days off" if f[f"{side}_rest"] >= 5 else
                              f"{int(f[f'{side}_rest'])} day{'s' if f[f'{side}_rest'] != 1 else ''} off")
            return f"{hn}: {d('h')}. {an}: {d('a')}."
        if name == "Injuries & availability":
            if not (f["h_known"] and f["a_known"]):
                return "An injury report was not available for both teams, so this factor is switched off."
            def miss(c):
                xs = sorted([x for x in c["rows"] if x["status"] and x["p"] < .7 and x["min"] >= 14], key=lambda x: -x["min"])
                return ", ".join(f"{x['name']} ({x['status'].lower()})" for x in xs[:4]) or "no rotation players listed"
            return (f"{hn}: {miss(hc)}. {an}: {miss(ac)}. Measured against the lineups each team has been using, "
                    "so long-term absences are already in the ratings.")
        if name == "Lineup talent":
            d = float(self.w @ (hc["vec"] - ac["vec"]))
            return f"Expected rotation, weighted by minutes and chance of playing, favors {hn if d > 0 else an} by {abs(d):.1f} points."
        if name == "Starting five":
            d = float(self.w @ (hc["starters"] - ac["starters"]))
            return f"Projected starters' individual box-score production favors {hn if d > 0 else an} by {abs(d):.1f} per 48 minutes."
        if name == "Head-to-head":
            n = f["h2h_n"]
            return f"{n} meeting{'s' if n != 1 else ''} in the last two years, shrunk heavily because samples are small." if n else \
                "No meetings in the last two years."
        return f"Combined pace is {S(f['pace_sum'])} possessions against league average."

    def factors(self, row, hc, ac, contrib, z, hn, an):
        p = float(sigmoid(z))
        out = [{"name": k, "logit": r(c, 4), "points": r(100 * (p - float(sigmoid(z - c))), 1),
                "detail": self.factor_text(k, row, hc, ac, hn, an)} for k, c in contrib.items()]
        return sorted(out, key=lambda x: -abs(x["logit"]))

    def averages(self, pid):
        p = self.players.get(pid)
        if not p or not p["gp"] == p["gp"]:
            return {}
        j = p["jersey"]
        return {"jersey": str(j) if isinstance(j, str) else None, "gp": int(p["gp"]), "pts": r(p["points"]),
                "reb": r(p["rebounds"]), "ast": r(p["assists"])}

    def side(self, t, row, pre, ctx):
        started = set(ctx["starter_ids"])
        players = [{"id": x["id"], "name": x["name"], "pos": x["pos"], "status": x["status"], "reason": x["reason"],
                    "source": x["src"], "playProb": r(x["p"], 2), "minutes": r(x["min"]), "impact": self.impact(x["id"]),
                    "projectedStarter": x["id"] in started, **self.averages(x["id"])}
                   for x in sorted(ctx["rows"], key=lambda x: -x["min"]) if x["gap"] < 45 or x["status"]]
        return {"team": t, "restDays": int(row[f"{pre}_rest"]), "b2b": bool(row[f"{pre}_b2b"]),
                "players": players[:18], "reportAt": ctx["report_at"].strftime("%Y-%m-%dT%H:%M") if ctx["report_at"] else None,
                "reportCarried": bool(ctx["carried"]), "recent": self.recent(t, 10, row["date"]), **self.strengths(t)}

    def meetings(self, a, b, n=8, date=None):
        d = self.all[self.all.final & (True if date is None else self.all.date < date) & (((self.all.home == a) & (self.all.away == b)) | ((self.all.home == b) & (self.all.away == a)))]
        return [{"gameId": int(g.game_id), "date": str(g.date), "home": int(g.home), "away": int(g.away),
                 "homeScore": int(g.home_score), "awayScore": int(g.away_score), "playoffs": g.season_type == 3}
                for g in d.tail(n).itertuples()][::-1]

    # -------------------------------------------------------------- documents
    def card_extras(self, g, ctx=None):
        """Last five meetings, form and the rotation players in doubt, as they stood before the game."""
        met = self.meetings(g.home, g.away, 5, g.date)
        won = sum((m["home"] if m["homeScore"] > m["awayScore"] else m["away"]) == g.home for m in met)
        out = {"h2h": {"home": won, "away": len(met) - won},
               "homeForm": [x["won"] for x in self.before(g.home, g.date)[-5:]],
               "awayForm": [x["won"] for x in self.before(g.away, g.date)[-5:]], "injuries": []}
        if ctx:
            for t, c in ((g.away, ctx[2]), (g.home, ctx[1])):
                xs = sorted([x for x in c["rows"] if x["status"] in CARD_STATUSES and x["min"] >= 18], key=lambda x: -x["min"])
                out["injuries"] += [{"team": int(t), "name": x["name"], "status": x["status"]} for x in xs[:4]]
        return out

    def game_card(self, g, prob=None, kind=None, ctx=None):
        rec = lambda t: f"{self.records[t]['w']}-{self.records[t]['l']}"
        return {"gameId": int(g.game_id), "tip": iso(g.tip), "date": str(g.date), "home": int(g.home), "away": int(g.away),
                "homeRecord": rec(g.home), "awayRecord": rec(g.away), "venue": g.venue, "city": g.city, "tv": g.tv,
                "note": g.note, "neutral": bool(g.neutral), "final": bool(g.final),
                "homeScore": int(g.home_score) if g.final else None, "awayScore": int(g.away_score) if g.final else None,
                "homeProb": r(prob, 4), "probKind": kind, **self.card_extras(g, ctx)}

    def teams_doc(self):
        return {"season": self.season, "metrics": [
            {"key": k, "label": lab, "higherIsBetter": hi, "decimals": d, "unit": u} for k, lab, hi, d, u, *_ in METRICS + BASIC],
            "teams": [{**self.static[t], "record": self.records[t], **self.summary[t],
                       "form": [x["won"] for x in self.recent(t, 10)], "next": self.schedule(t, 1)}
                      for t in sorted(self.static, key=lambda t: self.static[t]["fullName"])]}

    def team_doc(self, t):
        rows, _, rep = self.e.roster_status(t, self.now.date(), self.now, True)
        roster = [{"id": x["id"], "name": x["name"], "pos": x["pos"], "minutes": r(x["min"]), "impact": self.impact(x["id"]),
                   "status": x["status"], "reason": x["reason"], **self.averages(x["id"])}
                  for x in sorted(rows, key=lambda x: -x["min"]) if x["gap"] < 60 or x["status"]][:18]
        return {"team": t, "games": self.recent(t, 110), "upcoming": self.schedule(t, 12), "roster": roster, **self.strengths(t)}


def tracker_doc(rows, results, backtest, games, now, rules=None):
    """Live record from the ledger, kept strictly apart from the backtest."""
    from .audit import margin_for
    picks = official(rows)
    rules = rules or {}

    def margin(x):
        # Only games that tipped off after projections began. Older picks never had one, so none is added.
        m = rules.get(x["model_version"])
        return margin_for(float(x["home_prob"]), m)["home"] if m and iso(dt.datetime.fromisoformat(x["tip"].replace("Z", "+00:00"))) >= m["since"] else None

    live = []
    counts = defaultdict(int)
    for x in rows:
        counts[x["game_id"]] += 1
    for gid, x in picks.items():
        res = results.get(gid)
        live.append({"gameId": int(gid), "tip": x["tip"], "home": x["home"], "away": x["away"], "homeProb": float(x["home_prob"]),
                     "recordedAt": iso(dt.datetime.fromisoformat(x["created_at"].replace("Z", "+00:00"))),
                     "model": x["model_version"], "hash": x["hash"], "revisions": counts[gid], "margin": margin(x),
                     "homeScore": res[0] if res else None, "awayScore": res[1] if res else None})
    live.sort(key=lambda x: (x["tip"], x["gameId"]), reverse=True)
    done = [x for x in live if x["homeScore"] is not None]
    y = np.array([x["homeScore"] > x["awayScore"] for x in done], float)
    p = np.array([x["homeProb"] for x in done], float)
    cur = backtest["current"]
    sim = [{"gameId": int(g.game_id), "date": str(g.date), "home": int(g.home), "away": int(g.away), "homeProb": r(cur[g.game_id], 4),
            "homeScore": int(g.home_score), "awayScore": int(g.away_score)}
           for g in games[games.game_id.isin(cur)].itertuples()][::-1]
    return {"asOf": iso(now), "live": {"rows": live, "summary": score(y, p), "bins": bins(y, p) if len(y) else [],
                                       "ledgerLength": len(rows), "headHash": rows[-1]["hash"] if rows else None,
                                       "startedAt": rows[0]["created_at"] if rows else None},
            "simulated": {"rows": sim}, "backtest": {k: v for k, v in backtest.items() if k != "current"}}


def model_doc(model, X, f, eng, weights, meta, backtest):
    tr = f.final & f.season.isin(range(meta["season"] - 3, meta["season"] + 1))
    groups = model.explain(X[tr])
    imp = {g: float(np.mean([abs(x[g]) for x in groups])) for g in GROUPS}
    tot = sum(imp.values())
    return {**meta, "importance": sorted([{"name": k, "share": r(v / tot, 4)} for k, v in imp.items()], key=lambda x: -x["share"]),
            "features": {k: v for k, v in GROUPS.items()},
            "statusRates": [{"status": s, "played": r(eng.avail.k[s] / eng.avail.n[s], 3), "n": int(eng.avail.n[s])}
                            for s in ("Out", "Doubtful", "Questionable", "Probable", "Available") if eng.avail.n[s]],
            "playerWeights": [{"stat": s, "value": r(v, 3)} for s, v in zip(P_STATS, weights)],
            "backtest": {k: v for k, v in backtest.items() if k != "current"}}
