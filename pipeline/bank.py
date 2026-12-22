"""The Games question bank. Every fact comes from official season, game, draft and playoff records.

Built once per season from finished seasons only, so no answer can change while it is in use:

    python -m pipeline bank

Nothing is written unless every check in `validate` passes.
"""
from __future__ import annotations

import itertools
import logging
import random
from collections import Counter, defaultdict

import numpy as np
import pandas as pd

from . import official as nba
from .simdata import finals_teams
from .sources import norm_name

log = logging.getLogger("halfcourt.bank")
FIRST = nba.FIRST
WEST = {1610612742, 1610612743, 1610612744, 1610612745, 1610612746, 1610612747, 1610612763, 1610612750, 1610612740, 1610612760,
        1610612756, 1610612757, 1610612758, 1610612759, 1610612762}


def yr(y: int) -> str:
    return f"{y - 1}–{str(y)[2:]}"


class Data:
    def __init__(self, last: int):
        self.last = last
        self.logs = {y: nba.game_logs(y) for y in range(FIRST, last + 1)}
        self.po = {y: nba.game_logs(y, "playoffs") for y in range(FIRST, last + 1)}
        self.teams = {y: nba.team_seasons(y) for y in range(FIRST, last + 1)}
        self.fin = {y: finals_teams(y) for y in range(FIRST, last + 1)}
        self.ros = {y: nba.rosters(y) for y in range(FIRST, last + 1)}
        # The file named for a season holds the draft held just before it: draft_2004 is June 2003.
        self.draft = {y - 1: nba.read("draft", y) for y in range(FIRST, last + 1) if (nba.DIR / f"draft_{y}.parquet").exists()}
        rows = []
        for y, g in self.logs.items():
            a = g.groupby("player_id").agg(name=("player_name", "last"), gp=("game_id", "nunique"), **{c: (c, "sum") for c in nba.COUNT})
            a["y"] = y
            rows.append(a.reset_index())
        self.seasons = pd.concat(rows, ignore_index=True)
        # Where a game record was later corrected by a point or a rebound, the official season total wins.
        self.fixed = 0
        for y in range(FIRST, last + 1):
            o = nba.player_seasons(y)
            m = (self.seasons.y == y) & self.seasons.player_id.isin(o.index)
            for c in ("gp", "pts", "reb", "ast", "stl", "blk", "fg3m"):
                new = o[c].reindex(self.seasons.player_id[m]).to_numpy(float)
                self.fixed += int((new != self.seasons.loc[m, c].to_numpy(float)).sum())
                self.seasons[c] = self.seasons[c].astype(float)
                self.seasons.loc[m, c] = new
        for c in ("pts", "reb", "ast", "stl", "blk", "min"):
            self.seasons[c + "pg"] = self.seasons[c] / self.seasons.gp
        self.name = self.seasons.sort_values("y").groupby("player_id").name.last().to_dict()
        self.tname = {(y, i): n for y, t in self.teams.items() for i, n in t.team_name.items()}
        self.careers = self._careers()

    def _careers(self) -> dict[int, dict]:
        exp0 = {}                                       # experience when we first see him: 0 means we have his whole career
        for y in range(FIRST, self.last + 1):
            for i, e in self.ros[y].exp.items():
                if i not in exp0:
                    exp0[i] = (y, 0 if str(e) == "R" else int(e) if str(e).isdigit() else 99)
        alls = pd.concat([g.assign(y=y) for y, g in self.logs.items()], ignore_index=True)
        out = {}
        S = {i: x for i, x in self.seasons.groupby("player_id")}
        champs = defaultdict(set)
        for y, fi in self.fin.items():
            if fi:
                g = self.po[y]
                for i in g[g.team_id == fi[0]].player_id.unique():
                    champs[int(i)].add(y)
        pick = {}
        for y, d in self.draft.items():
            for r in d.itertuples():
                pick[int(r.person_id)] = (y, int(r.overall_pick), int(r.team_id), r.organization, r.organization_type)
        pos, inch, birth, school, num = {}, {}, {}, {}, {}
        for y in range(FIRST, self.last + 1):
            for r in self.ros[y].itertuples():
                pos[r.Index], inch[r.Index] = r.position, r.inches
                if isinstance(r.birth_date, str): birth[r.Index] = r.birth_date
                if isinstance(r.school, str): school[r.Index] = r.school
        for i, g in alls.groupby("player_id", sort=False):
            i = int(i)
            stints = []
            for t, n, y in zip(g.team_id, g.team_name, g.y):
                if not stints or stints[-1]["t"] != t:
                    stints.append({"t": int(t), "n": n, "a": int(y), "b": int(y), "g": 0})
                stints[-1]["b"], stints[-1]["n"] = int(y), n
                stints[-1]["g"] += 1
            s = S[i]
            first = int(s.y.min())
            seen = exp0.get(i)
            # Complete if his first season here was his rookie season, or he was drafted no earlier than June 1996.
            whole = first > FIRST and (seen is None or seen[1] <= seen[0] - first) or (first == FIRST and seen is not None and seen == (FIRST, 0)) or \
                (i in pick and pick[i][0] >= 1996)
            tot = s[["gp", *nba.COUNT]].sum()
            out[i] = {"name": self.name[i], "stints": stints, "first": first, "last": int(s.y.max()), "whole": bool(whole), "gp": int(tot.gp),
                      "ppg": tot.pts / tot.gp, "rpg": tot.reb / tot.gp, "apg": tot.ast / tot.gp, "mpg": tot["min"] / tot.gp, "pts": int(tot.pts),
                      "seasons": int(s.y.nunique()), "best": s[s.gp >= 20].sort_values("ptspg").iloc[-1] if (s.gp >= 20).any() else None,
                      "champ": sorted(champs.get(i, ())), "pick": pick.get(i), "pos": pos.get(i) or "", "inches": inch.get(i), "school": school.get(i),
                      "birth": birth.get(i)}
        return out


def fame(c: dict) -> float:
    """How well known a player is likely to be: long careers, big scoring and recent years count."""
    peak = c["best"].ptspg if c["best"] is not None else 0
    return float(peak * 1.6 + min(c["gp"], 1100) / 40 + 3 * len(c["champ"]) + max(0, c["last"] - 2010) * 0.7)


def difficulty(x: float) -> str:
    return "easy" if x >= 62 else "medium" if x >= 46 else "hard"


# ---------------------------------------------------------------- trivia

def trivia(D: Data, rnd: random.Random) -> list[dict]:
    out: list[dict] = []
    C = D.careers

    def add(cat, q, right, wrong, note, level, teams=(), key=None):
        wrong = [w for w in dict.fromkeys(wrong) if w != right][:3]
        if len(wrong) == 3:
            opts = [right, *wrong]
            rnd.shuffle(opts)
            out.append({"id": f"{cat[:2]}{len(out)}", "cat": cat, "q": q, "options": opts, "answer": opts.index(right), "note": note, "level": level,
                        "teams": sorted({nba.TEAM[int(t)] for t in teams}), "key": key or q})

    # Season leaders. A player qualifies with 85% of the schedule or the league's minimum total. Because that rule has
    # changed over the years, a question is only asked when the same player also leads everyone with half a season.
    label = {"pts": ("scoring", "points", 1400), "reb": ("rebounding", "rebounds", 800), "ast": ("assists", "assists", 400), "stl": ("steals", "steals", 125), "blk": ("blocks", "blocks", 100)}
    for y in range(FIRST, D.last + 1):
        n = int(D.teams[y].gp.max())
        ss = D.seasons[D.seasons.y == y]
        for c, (what, unit, total) in label.items():
            r = ss[(ss.gp >= 0.7 * n) | (ss[c] >= total * n / 82)].sort_values(c + "pg", ascending=False).head(9)
            strict = ss[(ss.gp >= 0.85 * n) | (ss[c] >= total * n / 82)].sort_values(c + "pg", ascending=False)
            loose = ss[ss.gp >= 0.5 * n].sort_values(c + "pg", ascending=False)
            a, b = r.iloc[0], r.iloc[1]
            if a[c + "pg"] - b[c + "pg"] < 0.1 or len({a.player_id, strict.player_id.iloc[0], loose.player_id.iloc[0]}) > 1:
                continue
            opts = [D.name[i] for i in r.player_id[1:7]]
            rnd.shuffle(opts)
            add("Season leaders", f"Who led the NBA in {unit} per game in {yr(y)}?", D.name[a.player_id], opts,
                f"{D.name[a.player_id]} averaged {a[c + 'pg']:.1f} {unit}. {D.name[b.player_id]} was next at {b[c + 'pg']:.1f}.",
                "easy" if c == "pts" and y >= 2010 else "hard" if y < 2005 or c in ("stl", "blk") else "medium",
                D.logs[y][D.logs[y].player_id == a.player_id].team_id.unique())
        r = D.seasons[D.seasons.y == y].sort_values("fg3m", ascending=False).head(8)
        if r.fg3m.iloc[0] > r.fg3m.iloc[1]:
            i = r.player_id.iloc[0]
            add("Season leaders", f"Who made the most three-pointers in the {yr(y)} regular season?", D.name[i], [D.name[j] for j in r.player_id[1:6]],
                f"{D.name[i]} made {int(r.fg3m.iloc[0])}.", "medium" if y >= 2012 else "hard", D.logs[y][D.logs[y].player_id == i].team_id.unique())

    # Champions and Finals.
    for y, fi in D.fin.items():
        if not fi:
            continue
        w, l, _ = fi
        nm = lambda t: D.tname[(y, t)]
        best = [nm(t) for t in D.teams[y].sort_values("net_rating", ascending=False).index if t not in (w,)][:6]
        opts = [nm(l), *[x for x in best if x != nm(l)]]
        add("Champions", f"Which team won the {y} NBA championship?", nm(w), opts[:3], f"The {nm(w)} beat the {nm(l)} in the Finals.", "easy" if y >= 2008 else "medium", (w, l))
        rivals = [nm(t) for t in D.teams[y].sort_values("net_rating", ascending=False).index if (t in WEST) == (l in WEST) and t != l][:5]
        add("Champions", f"Who did the {nm(w)} beat in the {y} NBA Finals?", nm(l), rivals, f"The {nm(w)} beat the {nm(l)}.", "medium" if y >= 2005 else "hard", (w, l))
        g = D.po[y]
        fg = g[g.team_id.isin([w, l])].copy()
        ab = {t: a for t, a in zip(fg.team_id, fg.team_abbreviation)}
        fg = fg[[ab[l if t == w else w] in m.split() for t, m in zip(fg.team_id, fg.matchup)]]
        ng = fg.game_id.nunique()
        if 4 <= ng <= 7:
            add("Champions", f"How many games did the {y} NBA Finals last?", str(ng), [x for x in ("4", "5", "6", "7") if x != str(ng)],
                f"The {nm(w)} beat the {nm(l)} {4}-{ng - 4}.", "medium" if y >= 2010 else "hard", (w, l))
            tot = fg.groupby("player_id").pts.sum().sort_values(ascending=False)
            if tot.iloc[0] - tot.iloc[1] >= 2:
                i = tot.index[0]
                add("Champions", f"Who scored the most total points in the {y} NBA Finals?", D.name[i], [D.name[j] for j in tot.index[1:5]],
                    f"{D.name[i]} scored {int(tot.iloc[0])} points in {fg[fg.player_id == i].game_id.nunique()} games.", "medium" if y >= 2008 else "hard", (w, l))

    # Drafts.
    for y, d in D.draft.items():
        d = d.sort_values("overall_pick")
        p = {int(r.overall_pick): r for r in d.itertuples()}
        tn = lambda r: f"{r.team_city} {r.team_name}"
        for n, lev in ((1, "easy"), (2, "hard"), (3, "hard")):
            if n in p and all(k in p for k in range(1, 7)):
                others = [p[k].player_name for k in range(1, 7) if k != n]
                rnd.shuffle(others)
                add("Draft", f"Who was the No. {n} pick in the {y} NBA draft?", p[n].player_name, others, f"{p[n].player_name} was taken by the {tn(p[n])}.",
                    lev if y >= 2003 or n > 1 else "medium", (p[n].team_id,) if int(p[n].team_id) in nba.TEAM else ())
        for r in d.itertuples():
            c = C.get(int(r.person_id))
            if not c or fame(c) < 50 or int(r.team_id) not in nba.TEAM:
                continue
            others = [tn(p[k]) for k in p if abs(k - r.overall_pick) <= 6 and p[k].team_id != r.team_id]
            rnd.shuffle(others)
            add("Draft", f"Which team selected {c['name']} in the {y} NBA draft?", tn(r), others, f"He went No. {r.overall_pick} to the {tn(r)}.",
                difficulty(fame(c) - 6), (r.team_id,))
            if r.organization_type == "College/University" and isinstance(r.organization, str):
                o2 = [x.organization for x in d.itertuples() if x.organization_type == "College/University" and x.organization != r.organization and x.overall_pick <= 30]
                rnd.shuffle(o2)
                add("Draft", f"Which college did {c['name']} play for before the {y} NBA draft?", r.organization, o2, f"He was drafted out of {r.organization} at No. {r.overall_pick}.",
                    difficulty(fame(c) - 4))

    # Big games.
    allg = pd.concat([g.assign(y=y) for y, g in D.logs.items()])
    hi = allg[allg.pts >= 55].sort_values("pts", ascending=False)
    for r in hi.itertuples():
        same = hi[(hi.y.between(r.y - 4, r.y + 4)) & (hi.player_id != r.player_id)].player_id.unique()
        if len(same) < 3:
            same = allg[(allg.y == r.y) & (allg.pts >= 45) & (allg.player_id != r.player_id)].player_id.unique()
        o = [D.name[i] for i in same]
        rnd.shuffle(o)
        day = f"{pd.Timestamp(r.date):%B} {pd.Timestamp(r.date).day}, {pd.Timestamp(r.date).year}"
        opp = r.matchup.split()[-1]
        on = {a: n for a, n in zip(D.logs[r.y].team_abbreviation, D.logs[r.y].team_name)}
        add("Big games", f"Who scored {int(r.pts)} points against the {on[opp]} on {day}?", D.name[r.player_id], o,
            f"{D.name[r.player_id]} shot {int(r.fgm)} of {int(r.fga)} for the {r.team_name}.", "easy" if r.pts >= 70 else "medium" if r.y >= 2015 else "hard", (r.team_id,))

    # Team seasons.
    for y, t in D.teams.items():
        t = t.assign(p=t.w / t.gp).sort_values("p", ascending=False)
        a = t.iloc[0]
        if t.w.iloc[0] > t.w.iloc[1]:
            add("Teams", f"Which team had the best regular-season record in {yr(y)}?", a.team_name, list(t.team_name[1:6]), f"The {a.team_name} went {int(a.w)}-{int(a.l)}.",
                "medium" if y >= 2008 else "hard", (t.index[0],))
        z = t.iloc[-1]
        if t.w.iloc[-1] < t.w.iloc[-2]:
            add("Teams", f"Which team had the worst regular-season record in {yr(y)}?", z.team_name, list(t.team_name[-6:-1]), f"The {z.team_name} went {int(z.w)}-{int(z.l)}.", "hard", (t.index[-1],))
        o = t.sort_values("off_rating", ascending=False)
        if o.off_rating.iloc[0] - o.off_rating.iloc[1] >= 0.3:
            add("Teams", f"Which team had the NBA's most efficient offense in {yr(y)}?", o.team_name.iloc[0], list(o.team_name[1:6]),
                f"The {o.team_name.iloc[0]} scored {o.off_rating.iloc[0]:.1f} points per 100 possessions.", "hard", (o.index[0],))
        if a.w >= 60:
            w = int(a.w)
            add("Teams", f"How many games did the {a.team_name} win in the {yr(y)} regular season?", str(w), [str(w + k) for k in rnd.sample([-6, -4, -3, -2, 2, 3, 4], 3) if w + k <= 82],
                f"They finished {w}-{int(a.l)}.", "hard", (t.index[0],))

    # Careers. Only players whose whole career is in the records.
    known = [i for i, c in C.items() if c["whole"] and c["gp"] >= 350 and fame(c) >= 48]
    allt = {t: D.tname[(D.last, t)] for t in nba.TEAM}
    for i in known:
        c = C[i]
        played = {s["t"] for s in c["stints"]}
        if 3 <= len(played) <= 9:
            real = [allt[t] for t in played]
            fake = [allt[t] for t in allt if t not in played]
            no = rnd.choice(fake)
            add("Careers", f"{c['name']} never played a regular-season game for which of these franchises{'' if c['last'] < D.last else f' through {yr(D.last)}'}?", no, rnd.sample(real, 3),
                "His teams: " + ", ".join(dict.fromkeys(s["n"] for s in c["stints"])) + ".", difficulty(fame(c) - 4), played, key=f"never{i}")
        if len(played) >= 2 and c["stints"][0]["g"] >= 20:
            s0 = c["stints"][0]
            others = [s["n"] for s in c["stints"][1:] if s["t"] != s0["t"]] + rnd.sample([allt[t] for t in allt if t not in played], 3)
            add("Careers", f"Which team did {c['name']} play his first NBA game for?", s0["n"], others, f"He debuted for the {s0['n']} in {yr(c['first'])}.",
                difficulty(fame(c)), (s0["t"],), key=f"first{i}")
        b = c["best"]
        if b is not None and b.ptspg >= 20:
            peers = [D.name[j] for j in D.seasons[(D.seasons.y == b.y) & (D.seasons.gp >= 40) & (D.seasons.ptspg.between(b.ptspg - 6, b.ptspg + 6)) & ((D.seasons.ptspg - b.ptspg).abs() >= 0.15)].player_id if j != i]
            if len(peers) >= 3:
                add("Careers", f"Which player averaged {b.ptspg:.1f} points and {b.astpg:.1f} assists a game in {yr(int(b.y))}?", c["name"], rnd.sample(peers, 3),
                    f"It was {c['name']}'s highest-scoring season{'' if c['last'] < D.last else ' so far'}.", "medium" if fame(c) >= 60 else "hard",
                    D.logs[int(b.y)][D.logs[int(b.y)].player_id == i].team_id.unique(), key=f"avg{i}")
    return out


# ---------------------------------------------------------------- the player pool shared by the other games

CRITERIA = [  # key, label; each is tested on seasons since 1996-97
    ("ppg25", "Averaged 25+ points in a season"), ("ppg20", "Averaged 20+ points in a season"), ("rpg10", "Averaged 10+ rebounds in a season"), ("apg8", "Averaged 8+ assists in a season"),
    ("spg2", "Averaged 2+ steals in a season"), ("bpg2", "Averaged 2+ blocks in a season"), ("g50", "Scored 50+ in a game"),
    ("td", "Recorded a triple-double"), ("champ", "Won a championship"), ("no1", "Picked first or second in the draft"), ("tm6", "Played for 6+ franchises"),
    ("s15", "Played 15+ seasons"), ("t200", "Made 200+ threes in a season"), ("top10", "Top-10 draft pick"), ("r2", "Second-round draft pick"), ("r20", "Grabbed 20+ rebounds in a game"),
]


def pool(D: Data) -> list[dict]:
    """Every player since 1996-97 with the facts the games check guesses against."""
    allg = pd.concat(D.logs.values())
    hi = allg.groupby("player_id").agg(p=("pts", "max"), r=("reb", "max"))
    dd = allg[["pts", "reb", "ast", "stl", "blk"]].ge(10).sum(axis=1).ge(3)
    td = set(allg[dd].player_id)
    q = D.seasons[D.seasons.gp >= 41]                     # half a season, so one hot week does not count
    half = {c: set(q[q[c + "pg"] >= n].player_id) for c, n in (("pts", 20), ("reb", 10), ("ast", 8), ("stl", 2), ("blk", 2))}
    p25 = set(q[q.ptspg >= 25].player_id)
    t200 = set(D.seasons[D.seasons.fg3m >= 200].player_id)
    out = []
    for i, c in D.careers.items():
        has = set()
        for key, ok in (("ppg20", i in half["pts"]), ("ppg25", i in p25), ("rpg10", i in half["reb"]), ("apg8", i in half["ast"]), ("spg2", i in half["stl"]), ("bpg2", i in half["blk"]),
                        ("g50", hi.p[i] >= 50), ("r20", hi.r[i] >= 20), ("td", i in td), ("champ", bool(c["champ"])), ("t200", i in t200),
                        ("no1", bool(c["pick"]) and c["pick"][1] <= 2), ("top10", bool(c["pick"]) and c["pick"][1] <= 10), ("r2", bool(c["pick"]) and c["pick"][1] > (29 if c["pick"][0] <= 2003 else 30)),
                        ("tm6", len({s["t"] for s in c["stints"]}) >= 6), ("s15", c["seasons"] >= 15)):
            if ok:
                has.add(key)
        b = c["best"]
        out.append({"id": i, "n": c["name"], "a": c["first"], "b": c["last"], "teams": sorted({nba.TEAM[s["t"]] for s in c["stints"]}), "has": sorted(has),
                    "pos": c["pos"], "in": None if c["inches"] is None or pd.isna(c["inches"]) else int(c["inches"]), "gp": c["gp"], "whole": c["whole"],
                    "avg": [round(float(c[k]), 1) for k in ("ppg", "rpg", "apg")], "seasons": c["seasons"], "rings": len(c["champ"]),
                    "best": None if b is None else [int(b.y), round(float(b.ptspg), 1), round(float(b.rebpg), 1), round(float(b.astpg), 1)],
                    "pick": None if not c["pick"] else [c["pick"][0], c["pick"][1]], "school": c["school"], "fame": round(fame(c), 1),
                    "path": [[nba.TEAM[s["t"]], s["n"], s["a"], s["b"], s["g"]] for s in c["stints"]]})
    return sorted(out, key=lambda p: -p["fame"])


def second_round_fix(D: Data, P: list[dict]) -> None:
    """Round comes from the draft file itself rather than from the pick number."""
    rd = {int(r.person_id): int(r.round_number) for d in D.draft.values() for r in d.itertuples()}
    for p in P:
        p["has"] = sorted((set(p["has"]) - {"r2"}) | ({"r2"} if rd.get(p["id"]) == 2 else set()))


# ---------------------------------------------------------------- higher or lower

def duel_stats(D: Data) -> list[dict]:
    out = []
    P = {i: c for i, c in D.careers.items() if c["whole"] and c["gp"] >= 400 and fame(c) >= 48}
    for key, label, val, dec in (("ppg", "career points per game", lambda c: c["ppg"], 1), ("rpg", "career rebounds per game", lambda c: c["rpg"], 1), ("apg", "career assists per game", lambda c: c["apg"], 1),
                                 ("gp", "career games played", lambda c: c["gp"], 0), ("pts", "career points", lambda c: c["pts"], 0)):
        out.append({"key": key, "label": label, "dec": dec, "scope": f"Regular season, through {yr(D.last)}", "rows": [[i, round(float(val(c)), dec), None] for i, c in P.items()]})
    s = D.seasons[(D.seasons.gp >= 50) & (D.seasons.y >= 2005)]
    s = s[s.player_id.map(lambda i: fame(D.careers[i]) >= 50)]
    for key, label, col, floor in (("sppg", "points per game", "ptspg", 15), ("srpg", "rebounds per game", "rebpg", 7), ("sapg", "assists per game", "astpg", 5)):
        out.append({"key": key, "label": label, "dec": 1, "scope": "Regular season", "rows": [[int(r.player_id), round(float(getattr(r, col)), 1), int(r.y)] for r in s[s[col] >= floor].itertuples()]})
    t3 = D.seasons[(D.seasons.fg3m >= 120) & (D.seasons.y >= 2005)]
    out.append({"key": "s3pm", "label": "threes made", "dec": 0, "scope": "Regular season", "rows": [[int(r.player_id), int(r.fg3m), int(r.y)] for r in t3.itertuples() if fame(D.careers[int(r.player_id)]) >= 48]})
    return out


# ---------------------------------------------------------------- starting fives

def fives(D: Data) -> list[dict]:
    """Real starting lineups: Finals games, conference finals Game 7s and the regular fives of each season's best teams."""
    out, seen = [], set()
    group = lambda p: "G" if "G" in p else "C" if p.startswith("C") else "F"
    back = {v: k for k, v in nba.TEAM.items()}
    for y in range(D.last, nba.FIRST_STARTERS - 1, -1):
        s = nba.espn_starters(y)
        both = pd.concat([D.logs[y], D.po[y]])
        who = defaultdict(set)
        for t, i, n in zip(both.team_id, both.player_id, both.player_name):
            who[(int(t), norm_name(n))].add(int(i))
        ppg = D.seasons[D.seasons.y == y].set_index("player_id").ptspg

        def add(team, x, title, detail, level):
            t = back[team]
            ids = [who.get((t, k), set()) for k in x.key]
            if len(x) != 5 or any(len(i) != 1 for i in ids):       # every starter must match one official record
                return
            ps = [(next(iter(i)), group(p)) for i, p in zip(ids, x.pos)]
            k = (team, frozenset(i for i, _ in ps))
            if k in seen:
                return
            seen.add(k)
            out.append({"id": f"{y}-{team}-{len(out)}", "y": y, "team": team, "teamName": D.tname[(y, t)], "title": title, "detail": detail, "level": level,
                        "players": [{"id": i, "pos": p, "ppg": round(float(ppg[i]), 1) if i in ppg.index else None} for i, p in sorted(ps, key=lambda q: "GFC".index(q[1]))]})
        fi = D.fin[y]
        w, l = nba.TEAM[fi[0]], nba.TEAM[fi[1]]
        po = s[s.playoffs]
        sides = po.groupby("game_id").team.agg(lambda t: frozenset(t))
        for n, gid in enumerate(po[po.game_id.isin(sides.index[sides == frozenset({w, l})])].sort_values("date").game_id.unique(), 1):
            for t, o in ((w, l), (l, w)):
                add(t, po[(po.game_id == gid) & (po.team == t)], f"{y} NBA Finals, Game {n}", f"{D.tname[(y, back[t])]} against the {D.tname[(y, back[o])]}",
                    "easy" if y >= 2015 else "medium" if y >= 2008 else "hard")
        reg = s[~s.playoffs]
        for t in D.teams[y].sort_values("net_rating", ascending=False).index[:8]:
            x = reg[reg.team == nba.TEAM[int(t)]]
            c = Counter({g: tuple(sorted(q.key)) for g, q in x.groupby("game_id") if len(q) == 5}.values())
            if c and c.most_common(1)[0][1] >= 20:
                keys, n = c.most_common(1)[0]
                gid = next(g for g, q in x.groupby("game_id") if tuple(sorted(q.key)) == keys)
                add(nba.TEAM[int(t)], x[x.game_id == gid], f"{yr(y)} regular season", f"This five started {n} games together", "medium" if y >= 2015 else "hard")
    return out


# ---------------------------------------------------------------- checks

def validate(D: Data, B: dict) -> list[str]:
    """Independent checks. Any failure stops the bank from being published."""
    bad = []

    def need(ok, msg):
        if not ok:
            bad.append(msg)
    # 1. Game-by-game records and the league's own season totals must agree.
    off = tot = 0
    for y in range(FIRST, D.last + 1):
        a = D.logs[y].groupby("player_id").agg(pts=("pts", "sum"), gp=("game_id", "nunique"), reb=("reb", "sum"), ast=("ast", "sum"))
        s = nba.player_seasons(y)
        j = a.join(s[["pts", "gp", "reb", "ast"]], rsuffix="_s", how="inner")
        tot += len(j)
        off += int(((j.pts != j.pts_s) | (j.gp != j.gp_s) | (j.reb != j.reb_s) | (j.ast != j.ast_s)).sum())
    B["agreement"] = {"playerSeasons": tot, "different": off}
    need(off / tot < 0.01, f"{off} of {tot} player seasons disagree between sources")
    # 2. Facts anyone can look up.
    fin = {y: (D.tname[(y, x[0])], D.tname[(y, x[1])]) for y, x in D.fin.items() if x}
    for y, w, l in ((1998, "Chicago Bulls", "Utah Jazz"), (2004, "Detroit Pistons", "Los Angeles Lakers"), (2011, "Dallas Mavericks", "Miami Heat"),
                    (2016, "Cleveland Cavaliers", "Golden State Warriors"), (2019, "Toronto Raptors", "Golden State Warriors"), (2023, "Denver Nuggets", "Miami Heat")):
        need(fin.get(y) == (w, l), f"{y} Finals: {fin.get(y)}")
    need(all(y in fin for y in range(FIRST, D.last + 1)), "a season has no champion")
    ans = {t["q"]: t["options"][t["answer"]] for t in B["trivia"]}
    for q, a in (("Who led the NBA in points per game in 2005–06?", "Kobe Bryant"), ("Who was the No. 1 pick in the 2003 NBA draft?", "LeBron James"),
                 ("Who scored 81 points against the Toronto Raptors on January 22, 2006?", "Kobe Bryant"), ("How many games did the Golden State Warriors win in the 2015–16 regular season?", "73"),
                 ("Which team selected Stephen Curry in the 2009 NBA draft?", "Golden State Warriors")):
        need(ans.get(q) == a, f"{q} -> {ans.get(q)}")
    for q, a in (("rebounds per game in 1996–97", "Dennis Rodman"), ("points per game in 2002–03", "Tracy McGrady"), ("blocks per game in 2004–05", "Andrei Kirilenko"),
                 ("blocks per game in 2020–21", "Myles Turner"), ("assists per game in 2004–05", "Steve Nash")):
        x = ans.get(f"Who led the NBA in {q}?")
        need(x in (a, None), f"{q} -> {x}")
    # 3. Every question is well formed and has exactly one right answer.
    for t in B["trivia"]:
        need(len(set(t["options"])) == 4 and 0 <= t["answer"] < 4 and all(t["options"]), f"malformed: {t['q']}")
    need(len({t["q"] for t in B["trivia"]}) == len(B["trivia"]), "duplicate questions")
    ids = {p["id"] for p in B["players"]}
    names = Counter(p["n"] for p in B["players"])
    B["sharedNames"] = sorted(n for n, c in names.items() if c > 1)
    for five in B["fives"]:
        need(len({p["id"] for p in five["players"]}) == 5 and all(p["id"] in ids for p in five["players"]), f"bad five {five['id']}")
    return bad


def build(last: int) -> dict:
    D = Data(last)
    rnd = random.Random(last)
    q = trivia(D, rnd)
    seen, uniq = set(), []
    for t in q:
        if t["q"] not in seen:
            seen.add(t["q"])
            t["id"] = f"t{len(uniq)}"
            t.pop("key")
            uniq.append(t)
    P = pool(D)
    second_round_fix(D, P)
    B = {"through": last, "teams": {nba.TEAM[t]: D.tname[(last, t)] for t in nba.TEAM}, "criteria": [{"key": k, "label": l} for k, l in CRITERIA], "trivia": uniq, "players": P, "duels": duel_stats(D), "fives": fives(D)}
    bad = validate(D, B)
    if bad:
        raise SystemExit("Question bank rejected:\n  " + "\n  ".join(bad[:30]))
    log.info("bank: %d trivia, %d players, %d fives, sources disagree on %s", len(uniq), len(P), len(B["fives"]), B["agreement"])
    return B
