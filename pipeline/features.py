"""Leak-free feature engine.

Games are processed one calendar day at a time:
  1. build features for every game that day from the current state;
  2. only then update the state with that day's results.
So no feature can see its own game, a same-day game, or anything later. Upcoming games go
through exactly the same code path as historical ones (step 2 is simply skipped).
"""
from __future__ import annotations

import datetime as dt
from collections import defaultdict, deque
from dataclasses import dataclass, field
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

from .config import FIRST_SEASON, REPORT_LEAD_MINUTES, WEIGHT_FIT_SEASONS
from .sources import carried_report, norm_name, report_as_of

ET = ZoneInfo("America/New_York")

# Per-minute box-score rates that describe a player. Their value weights are learned.
P_STATS = ["pts", "miss_fg", "miss_ft", "tpm", "ast", "orb", "drb", "stl", "blk", "tov", "pf", "pm"]
NP = len(P_STATS)

# Chance of playing given the official designation, used until enough reports have been seen;
# after that it is re-estimated online from past games only (see Availability).
STATUS_PRIOR = {"Out": 0.01, "Doubtful": 0.08, "Questionable": 0.52, "Probable": 0.90,
                "Available": 0.93, "Day-To-Day": 0.52}


@dataclass
class Player:
    name: str = ""
    team: int = 0
    pos: str = ""
    totals: np.ndarray = field(default_factory=lambda: np.zeros(NP))
    mins: float = 0.0            # decayed minutes behind `totals`
    exp_min: float = 0.0         # recency-weighted minutes when active
    games: int = 0
    last_played: dt.date | None = None
    starts: deque = field(default_factory=lambda: deque(maxlen=10))


@dataclass
class Team:
    elo: float = 1500.0
    off: float = 0.0             # opponent-adjusted points per 100 vs league average
    dfn: float = 0.0             # positive = concedes fewer than average
    pace: float = 0.0            # relative to league average
    season: int = 0
    games: list = field(default_factory=list)          # this season, oldest first
    lineup_vec: np.ndarray | None = None   # recent average of the lineup that actually played


class Availability:
    """Online estimate of P(plays | status), shrunk towards STATUS_PRIOR."""

    def __init__(self):
        self.n = defaultdict(float)
        self.k = defaultdict(float)

    def p(self, status: str) -> float:
        prior = STATUS_PRIOR.get(status, 0.5)
        return (self.k[status] + 200 * prior) / (self.n[status] + 200)

    def see(self, status: str, played: bool):
        self.n[status] += 1
        self.k[status] += played


@dataclass
class Params:
    elo_k: float = 20.0
    elo_hca: float = 70.0
    elo_carry: float = 0.75
    adj_k: float = 0.055
    adj_carry: float = 0.65
    player_decay: float = 0.985
    player_prior_min: float = 350.0
    lineup_alpha: float = 0.10


def _mean(xs, default=0.0):
    return float(np.mean(xs)) if len(xs) else default


class Engine:
    def __init__(self, reports: dict | None = None, params: Params | None = None,
                 live: dict[int, dict[int, dict]] | None = None, now: dt.datetime | None = None):
        self.now = now                         # today's injury list says nothing about a game already underway
        self.p = params or Params()
        self.reports = reports or {}
        self.live = live                       # {team: {athlete_id: {...}}}; upcoming games only
        self.teams: dict[int, Team] = defaultdict(Team)
        self.players: dict[int, Player] = defaultdict(Player)
        self.by_team: dict[int, set[int]] = defaultdict(set)
        self.h2h: dict[tuple, list] = defaultdict(list)
        self.avail = Availability()
        self.pending: dict[int, list] = defaultdict(list)   # unplayed games before the one being forecast
        self.lg_eff = 107.0
        self.lg_pace = 95.0
        self.lg_rate = np.zeros(NP)            # league per-minute rates (decayed)
        self.lg_min = 1e-9

    # ------------------------------------------------------------ player side
    def rates(self, pid: int) -> np.ndarray:
        """Per-minute rates shrunk to a below-average player (replacement level)."""
        pl = self.players[pid]
        base = self.lg_rate.copy()
        base[0] *= 0.88                        # replacement scorers score less...
        base[-1] -= 2.0 / 48                   # ...and lose their minutes
        k = self.p.player_prior_min
        return (pl.totals + k * base) / (pl.mins + k)

    def roster_status(self, tid: int, date: dt.date, tip: dt.datetime, upcoming: bool):
        """Who can play, with P(play). Returns (rows, injuries_known, report_time)."""
        rep, rep_at, live = None, None, None
        cutoff = tip.astimezone(ET).replace(tzinfo=None) - dt.timedelta(minutes=REPORT_LEAD_MINUTES)
        found = report_as_of(self.reports, tid, date, cutoff)
        carried = False
        if not found and upcoming and not use_live:
            found = carried_report(self.reports, tid, date, cutoff)
            carried = found is not None
        if found:
            rep_at, rep = found
        use_live = upcoming and self.live is not None and (self.now is None or tip > self.now)
        if use_live:
            live = self.live.get(tid, {})
        known = rep is not None or live is not None
        rows = []
        for pid in self.by_team[tid]:
            pl = self.players[pid]
            if pl.exp_min < 3 or pl.last_played is None:
                continue
            gap = (date - pl.last_played).days
            if gap > 400:
                continue
            status, why, src = None, "", None
            if live is not None and pid in live:
                status, why, src = live[pid]["status"], live[pid]["reason"], "espn"
            elif live is None and rep is not None and norm_name(pl.name) in rep:
                status, why, _ = rep[norm_name(pl.name)]
                src = "official"
            if status:
                p = self.avail.p(status)
                if carried and status != "Available":                    # yesterday's news: pull towards a coin flip
                    p = 0.75 * p + 0.25 * 0.5
            elif gap <= 12:
                p = 0.95
            elif gap <= 45:
                p = 0.60 if known else 0.25
            else:
                # Unlisted and unseen for a long time: early season it usually means "new season".
                p = 0.70 if gap > 100 and len(self.teams[tid].games) < 3 else 0.05
            rows.append({"id": pid, "name": pl.name, "pos": pl.pos, "p": p, "status": status, "reason": why,
                         "src": src, "min": pl.exp_min, "gap": gap,
                         "start": _mean(list(pl.starts)[-5:])})
        return rows, known, (rep_at, carried)

    def lineup_vector(self, rows, use_p=True):
        """Minutes-weighted per-48 stat vector of an expected lineup (sums to 5 players)."""
        rows = sorted(rows, key=lambda r: -r["min"] * (r["p"] if use_p else 1))
        mins, vec = 0.0, np.zeros(NP)
        for r in rows[:13]:
            m = min(r["min"] * (r["p"] if use_p else 1.0), 40)
            mins += m
            vec += m * self.rates(r["id"])
        repl = self.lg_rate.copy()
        repl[0] *= 0.88
        repl[-1] -= 2.0 / 48
        if mins > 240:
            vec *= 240 / mins
        elif mins > 0:
            # Remaining players absorb some of the missing minutes; the rest go to replacements.
            stretch = min(240 / mins, 1.12)
            vec = vec * stretch + (240 - mins * stretch) * repl
        else:
            vec = 240 * repl
        return vec

    # --------------------------------------------------------------- features
    def side(self, tid: int, opp: int, date, tip, home: bool, upcoming: bool):
        t = self.teams[tid]
        gs = t.games
        n = len(gs)
        rows, known, rep_at = self.roster_status(tid, date, tip, upcoming)
        vec = self.lineup_vector(rows)
        full = self.lineup_vector(rows, use_p=False)
        base = t.lineup_vec if t.lineup_vec is not None else full
        starters = sorted([r for r in rows if r["min"] > 8], key=lambda r: (-r["start"] * r["p"], -r["min"] * r["p"]))[:5]
        svec = np.zeros(NP)
        for r in starters:
            svec += r["p"] * self.rates(r["id"]) * 48 + (1 - r["p"]) * self.lg_rate * 48 * 0.9
        # Fatigue depends on the calendar, so games still to be played before this one count too.
        cal = [(g["date"], g["home"]) for g in gs] + [x for x in self.pending[tid] if x[0] < date]
        last = cal[-1][0] if cal else None
        rest = min((date - last).days - 1, 5) if last else 3
        # Margins are shrunk towards 0 (n+k) so three games never look like thirty.
        shr = lambda xs, k: float(np.sum(xs)) / (len(xs) + k)
        venue = [g["net"] for g in gs if g["home"] == home]
        allnet = [g["net"] for g in gs]
        l5, l10 = gs[-5:], gs[-10:]
        f = {
            "elo": t.elo, "off": t.off, "def": t.dfn, "net": t.off + t.dfn, "pace": t.pace,
            "win_pct": (sum(g["won"] for g in gs) + 5) / (n + 10),
            "net_l5": shr([g["net"] for g in l5], 3), "net_l10": shr([g["net"] for g in l10], 4),
            "adjnet_l10": shr([g["net"] + g["opp_net"] for g in l10], 4),
            "win_l5": (sum(g["won"] for g in l5) + 1.5) / (len(l5) + 3),
            "win_l10": (sum(g["won"] for g in l10) + 2) / (len(l10) + 4),
            "venue_edge": shr(venue, 10) - shr(allnet, 10),
            "sos": shr([g["opp_net"] for g in gs], 5),
            "efg": shr([g["efg"] - g["o_efg"] for g in l10], 4),
            "tov": shr([g["o_tov"] - g["tov"] for g in l10], 4),
            "orb": shr([g["orb"] - g["o_orb"] for g in l10], 4),
            "ftr": shr([g["ftr"] - g["o_ftr"] for g in l10], 4),
            "rest": rest, "b2b": float(last is not None and rest == 0),
            "g4": float(sum((date - d).days <= 5 for d, _ in cal[-5:])),
            "road_trip": float(self._streak(cal, home)),
            "known": float(known), "n": n,
        }
        ctx = {"vec": vec, "delta": vec - base, "starters": svec, "rows": rows,
               "starter_ids": [r["id"] for r in starters], "report_at": rep_at[0], "carried": rep_at[1]}
        return f, ctx

    @staticmethod
    def _streak(cal, home):
        k = 0
        for _, was_home in reversed(cal):
            if was_home:
                break
            k += 1
        return 0 if home else min(k, 5)

    def new_season(self, tid: int, season: int):
        t = self.teams[tid]
        if t.season == season:
            return
        t.elo = 1505 + (t.elo - 1505) * self.p.elo_carry
        t.off *= self.p.adj_carry
        t.dfn *= self.p.adj_carry
        t.pace *= 0.7
        t.games, t.season = [], season

    def features(self, g, upcoming: bool):
        for tid in (g.home, g.away):
            self.new_season(tid, g.season)
        tip = g.tip.to_pydatetime()
        h, hc = self.side(g.home, g.away, g.date, tip, True, upcoming)
        a, ac = self.side(g.away, g.home, g.date, tip, False, upcoming)
        key = tuple(sorted((g.home, g.away)))
        met = [m for m in self.h2h[key] if (g.date - m[0]).days < 730][-8:]
        h2h = float(sum(m[1] if m[2] == g.home else -m[1] for m in met)) / (len(met) + 6)
        row = {"game_id": g.game_id, "season": g.season, "season_type": g.season_type, "date": g.date,
               "home": g.home, "away": g.away,
               "home_court": 0.0 if g.neutral else 1.0, "playoffs": float(g.season_type == 3),
               "h2h": h2h, "h2h_n": len(met), "pace_sum": h["pace"] + a["pace"]}
        for k in h:
            row[f"h_{k}"], row[f"a_{k}"] = h[k], a[k]
        for i, s in enumerate(P_STATS):
            row[f"lv_{s}"] = hc["vec"][i] - ac["vec"][i]
            row[f"ld_{s}"] = hc["delta"][i] - ac["delta"][i]
            row[f"st_{s}"] = hc["starters"][i] - ac["starters"][i]
        return row, hc, ac

    # ------------------------------------------------------------ state update
    def update(self, g, box: dict, players: list, hc, ac) -> np.ndarray | None:
        """Fold one finished game into the state. Returns the lineup difference that played."""
        H, A = box.get(g.home), box.get(g.away)
        margin = g.home_score - g.away_score
        th, ta = self.teams[g.home], self.teams[g.away]
        # Elo with margin of victory (dampened for favourites running up the score).
        hca = 0 if g.neutral else self.p.elo_hca
        diff = th.elo + hca - ta.elo
        exp = 1 / (1 + 10 ** (-diff / 400))
        mov = ((abs(margin) + 3) ** 0.8) / (7.5 + 0.006 * (diff if margin > 0 else -diff))
        d = self.p.elo_k * mov * ((margin > 0) - exp)
        th.elo += d
        ta.elo -= d
        self.h2h[tuple(sorted((g.home, g.away)))].append((g.date, float(np.clip(margin, -25, 25)), g.home))
        if H is None or A is None:
            return None

        poss = 0.5 * sum(b["fga"] - b["orb"] + b["tov"] + 0.44 * b["fta"] for b in (H, A))
        mins = {g.home: 0.0, g.away: 0.0}
        for r in players:
            mins[r.team_id] = mins.get(r.team_id, 0) + r.min
        tm = max(mins[g.home], mins[g.away], 240.0)
        pace = poss * 240 / tm
        eh, ea = 100 * H["pts"] / poss, 100 * A["pts"] / poss
        hc_pts = 0 if g.neutral else 1.2
        nh, na = th.off + th.dfn, ta.off + ta.dfn
        k = self.p.adj_k
        for t, o, e_for, e_ag, sgn in ((th, ta, eh, ea, 1), (ta, th, ea, eh, -1)):
            t._n = (k * (e_for - (self.lg_eff + t.off - o.dfn + sgn * hc_pts)),
                    k * ((self.lg_eff + o.off - t.dfn - sgn * hc_pts) - e_ag),
                    0.08 * (pace - (self.lg_pace + t.pace + o.pace)))
        for t in (th, ta):
            t.off += t._n[0]; t.dfn += t._n[1]; t.pace += t._n[2]
        self.lg_eff += 0.002 * ((eh + ea) / 2 - self.lg_eff)
        self.lg_pace += 0.002 * (pace - self.lg_pace)

        def four(b, o):
            return {"efg": 100 * (b["fgm"] + 0.5 * b["tpm"]) / b["fga"], "tov": 100 * b["tov"] / poss,
                    "orb": 100 * b["orb"] / max(b["orb"] + o["drb"], 1), "ftr": 100 * b["fta"] / b["fga"]}
        fh, fa = four(H, A), four(A, H)
        for t, tid, me, op, ef, ea_, onet, won, home, opp in (
                (th, g.home, fh, fa, eh, ea, na, margin > 0, True, g.away),
                (ta, g.away, fa, fh, ea, eh, nh, margin < 0, False, g.home)):
            t.games.append({"date": g.date, "game_id": g.game_id, "home": home, "opp": opp, "won": bool(won),
                            "net": ef - ea_, "ortg": ef, "drtg": ea_, "pace": pace, "opp_net": onet,
                            "pf": g.home_score if home else g.away_score,
                            "pa": g.away_score if home else g.home_score,
                            **me, **{f"o_{k2}": v for k2, v in op.items()}})

        # Learn how often each injury designation actually plays - from completed games only.
        played = {r.athlete_id for r in players if r.min > 0}
        for c in (hc, ac):
            for r in c["rows"]:
                if r["status"]:
                    self.avail.see(r["status"], r["id"] in played)

        # Lineup that actually played, valued with *pre-game* player rates.
        actual = {}
        for tid in (g.home, g.away):
            v, m = np.zeros(NP), 0.0
            for r in players:
                if r.team_id == tid and r.min > 0:
                    v += r.min * self.rates(r.athlete_id)
                    m += r.min
            actual[tid] = v * (240 / m) if m > 100 else None
        for tid, t in ((g.home, th), (g.away, ta)):
            v = actual[tid]
            if v is not None:
                a = self.p.lineup_alpha
                t.lineup_vec = v if t.lineup_vec is None else (1 - a) * t.lineup_vec + a * v

        # Player state.
        for r in players:
            pl = self.players[r.athlete_id]
            if pl.team != r.team_id:
                self.by_team[pl.team].discard(r.athlete_id)
                self.by_team[r.team_id].add(r.athlete_id)
                pl.team = r.team_id
            pl.name, pl.pos = r.name, r.pos or ""
            if r.min <= 0:
                continue
            s = np.array([r.pts, r.fga - r.fgm, r.fta - r.ftm, r.tpm, r.ast, r.orb, r.drb, r.stl, r.blk,
                          r.tov, r.pf, r.pm], dtype=float)
            dcy = self.p.player_decay
            pl.totals = pl.totals * dcy + s
            pl.mins = pl.mins * dcy + r.min
            a = 0.25 if pl.games < 8 else 0.12
            pl.exp_min = r.min if pl.games == 0 else (1 - a) * pl.exp_min + a * r.min
            pl.games += 1
            pl.last_played = g.date
            pl.starts.append(float(r.starter))
            self.lg_rate = (self.lg_rate * self.lg_min + s) / (self.lg_min + r.min)
            self.lg_min = min(self.lg_min + r.min, 1.5e6)
        self.lg_rate[-1] = 0.0
        return None if actual[g.home] is None or actual[g.away] is None else actual[g.home] - actual[g.away]


def build(games: pd.DataFrame, team_box: pd.DataFrame, player_box: pd.DataFrame, reports: dict,
          live=None, params: Params | None = None, now: dt.datetime | None = None, horizon_days: int = 3,
          keep_days: int = 0):
    """Run the engine over history. Returns (engine, features, upcoming contexts).

    `eng.recent` keeps the pre-game context of games finished in the last `keep_days` days, for display.
    """
    eng = Engine(reports, params, live, now)
    eng.recent = {}
    tb: dict = defaultdict(dict)
    for r in team_box.to_dict("records"):
        tb[r["game_id"]][r["team_id"]] = r
    pb: dict = defaultdict(list)
    for r in player_box.itertuples(index=False):
        pb[r.game_id].append(r)
    last_final = games[games.final].date.max()
    rows, ups = [], {}
    for date, day in games.groupby("date", sort=True):
        pend = []
        for g in day.itertuples(index=False):
            upcoming = not g.final
            if upcoming and (date < last_final or (date - last_final).days > horizon_days + 1):
                continue
            row, hc, ac = eng.features(g, upcoming)
            row["final"] = g.final
            row["y"] = float(g.home_score > g.away_score) if g.final else np.nan
            row["margin"] = float(g.home_score - g.away_score) if g.final else np.nan
            rows.append(row)
            if upcoming:
                ups[g.game_id] = (row, hc, ac)
            else:
                pend.append((g, row, hc, ac))
                if (last_final - date).days < keep_days:
                    eng.recent[g.game_id] = (row, hc, ac)
        for g in day.itertuples(index=False):
            if not g.final:
                eng.pending[g.home].append((date, True))
                eng.pending[g.away].append((date, False))
        for g, row, hc, ac in pend:                 # step 2: only after the whole day is featurised
            v = eng.update(g, tb.get(g.game_id, {}), pb.get(g.game_id, []), hc, ac)
            for i, s in enumerate(P_STATS):
                row[f"act_{s}"] = np.nan if v is None else v[i]
    return eng, pd.DataFrame(rows), ups


def fit_value_weights(f: pd.DataFrame) -> np.ndarray:
    """Points-per-game value of each player stat, from early seasons that are never tested on."""
    from sklearn.linear_model import RidgeCV
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    d = f[f.final & f.season.isin(WEIGHT_FIT_SEASONS)].dropna(subset=[f"act_{s}" for s in P_STATS])
    X = d[[f"act_{s}" for s in P_STATS]].to_numpy()
    m = make_pipeline(StandardScaler(with_mean=False), RidgeCV(np.logspace(0, 4, 20)))
    m.fit(X, d.margin)
    return m[-1].coef_ / m[0].scale_


# ------------------------------------------------------------------ final matrix
PAIRS = ["net", "off", "def", "win_pct", "net_l5", "net_l10", "adjnet_l10", "win_l5", "win_l10",
         "venue_edge", "sos", "efg", "tov", "orb", "ftr", "b2b", "g4", "road_trip"]
FEATURES = ["home_court", "elo_d", *[f"{p}_d" for p in PAIRS], "rest_d", "h2h",
            "lineup_d", "absence_d", "starters_d", "pace_gap", "pace_sum", "playoffs", "early"]

GROUPS = {
    "Home court": ["home_court", "venue_edge_d", "road_trip_d"],
    "Season strength": ["elo_d", "net_d", "off_d", "def_d", "win_pct_d", "early", "playoffs"],
    "Recent form": ["net_l5_d", "net_l10_d", "adjnet_l10_d", "win_l5_d", "win_l10_d"],
    "Schedule strength": ["sos_d"],
    "Four factors": ["efg_d", "tov_d", "orb_d", "ftr_d"],
    "Rest & fatigue": ["rest_d", "b2b_d", "g4_d"],
    "Injuries & availability": ["absence_d"],
    "Lineup talent": ["lineup_d"],
    "Starting five": ["starters_d"],
    "Head-to-head": ["h2h"],
    "Pace": ["pace_gap", "pace_sum"],
}


def matrix(f: pd.DataFrame, w: np.ndarray) -> pd.DataFrame:
    X = pd.DataFrame(index=f.index)
    X["home_court"] = f.home_court
    X["elo_d"] = (f.h_elo - f.a_elo) / 100
    for p in PAIRS:
        X[f"{p}_d"] = f[f"h_{p}"] - f[f"a_{p}"]
    X["rest_d"] = f.h_rest.clip(upper=3) - f.a_rest.clip(upper=3)
    X["h2h"] = f.h2h
    for col, pre in (("lineup_d", "lv_"), ("absence_d", "ld_"), ("starters_d", "st_")):
        X[col] = f[[f"{pre}{s}" for s in P_STATS]].to_numpy() @ w
    X["absence_d"] *= (f.h_known * f.a_known)     # no report -> no claim about absences
    X["pace_gap"] = (f.h_pace - f.a_pace).abs()
    X["pace_sum"] = f.pace_sum
    X["playoffs"] = f.playoffs
    X["early"] = (np.minimum(f.h_n, f.a_n) < 10).astype(float) * X.net_d
    return X[FEATURES].astype(float)
