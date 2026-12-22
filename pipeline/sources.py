"""Download and normalise raw data. No modelling logic lives here.

Archive: SportsDataverse release files (free, no key, rebuilt daily around 07:00 UTC).
Live:    ESPN's public JSON (free, no key, undocumented - may change without notice).
"""
from __future__ import annotations

import datetime as dt
import logging
import pickle
import re
import time
import unicodedata

import pandas as pd
import requests

from .config import ESPN, FIRST_SEASON, RAW, RELEASES

log = logging.getLogger("halfcourt.sources")

FILES = {
    "team_box": "espn_nba_team_boxscores/team_box_{y}.parquet",
    "player_box": "espn_nba_player_boxscores/player_box_{y}.parquet",
    "nba_schedule": "espn_nba_schedules/nba_schedule_{y}.parquet",
    "injury_report": "nba_stats_injury_report/injury_report_{y}.parquet",
}
FIRST_INJURY_SEASON = 2019   # official reports are archived from December 2018


def _get(url: str, tries: int = 3, timeout: int = 60) -> requests.Response:
    last: Exception | None = None
    for i in range(tries):
        try:
            r = requests.get(url, timeout=timeout, headers={"User-Agent": "halfcourt/1.0"})
            r.raise_for_status()
            return r
        except requests.RequestException as e:
            last = e
            if i < tries - 1:
                time.sleep(2 ** i)
    raise RuntimeError(f"Could not fetch {url}: {last}")


def download(current: int, refresh: bool = True) -> None:
    """Fetch every season once; re-fetch only the season in progress."""
    RAW.mkdir(parents=True, exist_ok=True)
    for y in range(FIRST_SEASON, current + 1):
        for name, pattern in FILES.items():
            if name == "injury_report" and y < FIRST_INJURY_SEASON:
                continue
            path = RAW / f"{name}_{y}.parquet"
            if path.exists() and not (refresh and y == current):
                continue
            body = _get(f"{RELEASES}/{pattern.format(y=y)}").content
            if body[:4] != b"PAR1":
                raise RuntimeError(f"{path.name}: response was not a parquet file")
            tmp = path.with_suffix(".tmp")
            tmp.write_bytes(body)
            tmp.replace(path)
            log.info("downloaded %s", path.name)


def _read(name: str, y: int, cols: list[str] | None = None) -> pd.DataFrame:
    return pd.read_parquet(RAW / f"{name}_{y}.parquet", columns=cols)


def norm_name(s: str) -> str:
    """'Porter Jr., Michael' and 'Michael Porter Jr.' -> 'michael porter'."""
    if "," in s:
        last, first = s.split(",", 1)
        s = f"{first} {last}"
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\b(jr|sr|ii|iii|iv|v)\b\.?", " ", s)
    s = re.sub(r"[.'`]", "", s)
    return " ".join(re.sub(r"[^a-z ]", " ", s).split())


def load_games(seasons) -> pd.DataFrame:
    """One row per real NBA game, final or scheduled, in tip-off order."""
    out = []
    for y in seasons:
        s = _read("nba_schedule", y)
        s = s[s.home_id.astype(int).between(1, 30) & s.away_id.astype(int).between(1, 30)]
        s = s[s.season_type.isin([2, 3, 5])]
        s = s[~s.status_type_name.isin(["STATUS_POSTPONED", "STATUS_CANCELED"])]
        # The league also stamps all-star events with real team ids in a few seasons.
        if "type_abbreviation" in s:
            s = s[~s.type_abbreviation.fillna("").str.upper().isin(["ALLSTAR", "ALL-STAR"])]
        out.append(pd.DataFrame({
            "game_id": s.game_id.astype(int), "season": y, "season_type": s.season_type.astype(int),
            "tip": pd.to_datetime(s.date, utc=True, format="ISO8601"),
            "date": pd.to_datetime(s.game_date).dt.date,
            "home": s.home_id.astype(int), "away": s.away_id.astype(int),
            "home_score": pd.to_numeric(s.home_score, errors="coerce"),
            "away_score": pd.to_numeric(s.away_score, errors="coerce"),
            "final": s.status_type_completed.astype(bool),
            "neutral": s.neutral_site.fillna(False).astype(bool),
            "note": s.get("notes_headline", pd.Series("", index=s.index)).fillna(""),
            "venue": s.venue_full_name.fillna(""), "city": s.venue_address_city.fillna(""),
            "tv": s.get("broadcast", pd.Series("", index=s.index)).fillna(""),
        }))
    g = pd.concat(out).drop_duplicates("game_id").sort_values(["date", "tip", "game_id"])
    bad = g.final & (g.home_score.isna() | (g.home_score == g.away_score))
    return g[~bad].reset_index(drop=True)


BOX = {
    "field_goals_made": "fgm", "field_goals_attempted": "fga",
    "three_point_field_goals_made": "tpm", "three_point_field_goals_attempted": "tpa",
    "free_throws_made": "ftm", "free_throws_attempted": "fta",
    "offensive_rebounds": "orb", "defensive_rebounds": "drb",
    "assists": "ast", "steals": "stl", "blocks": "blk",
}


def load_team_box(seasons) -> pd.DataFrame:
    out = []
    for y in seasons:
        t = _read("team_box", y)
        d = t[["game_id", "team_id", *BOX, "team_score", "turnovers", "total_turnovers"]].rename(columns=BOX)
        d = d.rename(columns={"team_score": "pts"}).apply(pd.to_numeric, errors="coerce")
        # total_turnovers is double counted in 2010-12 and missing in 2017-18.
        total = d.total_turnovers.where(d.total_turnovers.between(d.turnovers, d.turnovers + 4))
        d["tov"] = total.fillna(d.turnovers + 0.6)
        d["season"] = y
        out.append(d.drop(columns=["turnovers", "total_turnovers"]))
    d = pd.concat(out)
    d = d[d.fga > 40]
    return d.drop_duplicates(["game_id", "team_id"])


def load_player_box(seasons) -> pd.DataFrame:
    out = []
    keep = ["game_id", "team_id", "athlete_id", "athlete_display_name", "athlete_position_abbreviation",
            "minutes", "points", "turnovers", "fouls", "plus_minus", "starter", *BOX]
    for y in seasons:
        p = _read("player_box", y, keep).rename(columns=BOX).rename(columns={
            "athlete_display_name": "name", "athlete_position_abbreviation": "pos",
            "minutes": "min", "points": "pts", "turnovers": "tov", "fouls": "pf", "plus_minus": "pm"})
        p["pm"] = pd.to_numeric(p.pm.astype("string").str.replace("+", "", regex=False), errors="coerce")
        out.append(p)
    p = pd.concat(out).dropna(subset=["athlete_id"])
    num = ["min", "pts", "tov", "pf", "pm", *BOX.values()]
    p[num] = p[num].apply(pd.to_numeric, errors="coerce").fillna(0.0)
    p["starter"] = p.starter.fillna(False).astype(bool)
    p["athlete_id"] = p.athlete_id.astype(int)
    return p.drop_duplicates(["game_id", "athlete_id"])


def load_player_season(season: int) -> pd.DataFrame:
    """Per-game averages and jersey numbers for the season in progress (display only, never a model input)."""
    p = _read("player_box", season, ["game_id", "athlete_id", "athlete_jersey", "minutes", "points", "rebounds", "assists",
                                     "field_goals_made", "field_goals_attempted"])
    p = p.dropna(subset=["athlete_id"]).drop_duplicates(["game_id", "athlete_id"])
    jersey = p.sort_values("game_id").groupby("athlete_id").athlete_jersey.last()
    num = ["minutes", "points", "rebounds", "assists", "field_goals_made", "field_goals_attempted"]
    p[num] = p[num].apply(pd.to_numeric, errors="coerce")
    p = p[p.minutes > 0]
    g = p.groupby("athlete_id")
    out = g[num].mean()
    out["gp"], out["jersey"] = g.size(), jersey
    out.index = out.index.astype(int)
    return out


def load_injury_reports(seasons, team_ids: dict[str, int]) -> dict:
    """{(team_id, date): [(published_at_et, submitted, {norm_name: (status, reason, name)})]}, oldest first.

    `team_ids` maps the full team name to our id. Every report keeps its own publish
    time so callers can ask what was known at a given moment.
    """
    alias = {"LA Clippers": "Los Angeles Clippers", "Los Angeles Clippers": "LA Clippers"}
    out: dict = {}
    for y in seasons:
        path = RAW / f"injury_report_{y}.parquet"
        if y < FIRST_INJURY_SEASON or not path.exists():
            continue
        cached = RAW / f"injury_parsed_{y}.pkl"        # our own derived cache, never downloaded
        if cached.exists() and cached.stat().st_mtime > path.stat().st_mtime:
            out.update(pickle.loads(cached.read_bytes()))
            continue
        season: dict = {}
        d = _read("injury_report", y, ["report_datetime", "game_date", "team", "report_player_name",
                                       "current_status", "reason"])
        for (team, date, at), g in d.groupby(["team", "game_date", "report_datetime"], sort=True):
            tid = team_ids.get(team) or team_ids.get(alias.get(team, ""))
            if tid is None:
                continue
            players, submitted = {}, True
            for n, st, why in zip(g.report_player_name, g.current_status, g.reason):
                if isinstance(why, str) and "NOT YET SUBMITTED" in why.upper():
                    submitted = False
                if isinstance(n, str) and isinstance(st, str) and len(n) > 3:
                    players[norm_name(n)] = (st, why if isinstance(why, str) else "", n)
            season.setdefault((tid, date), []).append((at.to_pydatetime(), submitted, players))
        cached.write_bytes(pickle.dumps(season))
        out.update(season)
    return out


def report_as_of(reports: dict, team: int, date, cutoff_et: dt.datetime):
    """Latest *submitted* report published at or before the cutoff, else None."""
    best = None
    for at, submitted, players in reports.get((team, date), []):
        if at > cutoff_et:
            break
        if submitted:
            best = (at, players)
    return best


def carried_report(reports: dict, team: int, date, cutoff_et: dt.datetime, max_days: int = 3):
    """Upcoming games only: the team's last filed report when tonight's is not in yet."""
    for back in range(1, max_days + 1):
        found = report_as_of(reports, team, date - dt.timedelta(days=back), cutoff_et)
        if found:
            return found
    return None


# ---------------------------------------------------------------- live (ESPN)

def fetch_live_injuries() -> dict[int, dict[int, dict]]:
    """{team_id: {athlete_id: {...}}} from ESPN's current injury list."""
    return parse_live_injuries(_get(f"{ESPN}/injuries").json())


def parse_live_injuries(doc: dict) -> dict[int, dict[int, dict]]:
    out: dict[int, dict[int, dict]] = {}
    for team in doc.get("injuries", []):
        players: dict[int, dict] = {}
        for i in team.get("injuries", []):
            a = i.get("athlete", {})
            href = " ".join([a.get("headshot", {}).get("href", ""), *[l.get("href", "") for l in a.get("links", [])]])
            m = re.search(r"/(?:id|full)/(\d+)", href)   # the feed has no plain id field
            if not m:
                continue
            det = i.get("details", {}) or {}
            what = " ".join(x for x in (det.get("side"), det.get("type"), det.get("detail"))
                            if x and x != "Not Specified")
            players[int(m.group(1))] = {
                "name": a.get("displayName", ""), "status": i.get("status", ""),
                "reason": what, "updated": i.get("date"), "returnDate": det.get("returnDate")}
        out[int(team["id"])] = players
    return out


def fetch_scoreboard(day: dt.date) -> list[dict]:
    """Current state of one day's games (used to pick up time changes and finals)."""
    doc = _get(f"{ESPN}/scoreboard?dates={day:%Y%m%d}").json()
    games = []
    for e in doc.get("events", []):
        c = e["competitions"][0]
        side = {t["homeAway"]: t for t in c["competitors"]}
        st = e["status"]["type"]
        games.append({
            "game_id": int(e["id"]), "tip": e["date"], "state": st["state"],
            "completed": bool(st.get("completed")), "status": st.get("name", ""),
            "home_score": pd.to_numeric(side["home"].get("score"), errors="coerce"),
            "away_score": pd.to_numeric(side["away"].get("score"), errors="coerce")})
    return games
