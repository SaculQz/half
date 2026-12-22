"""Official NBA.com statistics, from the SportsDataverse archive (free, no key, rebuilt daily).

Used by Hidden Gems, the Simulator and the Games question bank. The game forecasts do not depend on
anything here, so a problem with this feed can never stop them.
"""
from __future__ import annotations

import logging

import pandas as pd

from .config import RAW, RELEASES
from .sources import _get, norm_name

log = logging.getLogger("halfcourt.official")
DIR = RAW / "official"
FIRST = 1997                     # NBA.com's detailed records begin with 1996-97
FIRST_LINEUPS = 2008
FIRST_STARTERS = 2002            # ESPN's box scores mark starters from 2001-02
DAILY = ("player_season_stats", "rosters", "player_game_logs", "team_season_stats", "player_boxscores")
ONCE = ("draft", "standings", "coaches")

# NBA.com franchise id -> the ESPN id used everywhere else on the site.
TEAM = {1610612737: 1, 1610612738: 2, 1610612751: 17, 1610612766: 30, 1610612741: 4, 1610612739: 5, 1610612742: 6,
        1610612743: 7, 1610612765: 8, 1610612744: 9, 1610612745: 10, 1610612754: 11, 1610612746: 12, 1610612747: 13,
        1610612763: 29, 1610612748: 14, 1610612749: 15, 1610612750: 16, 1610612740: 3, 1610612752: 18, 1610612760: 25,
        1610612753: 19, 1610612755: 20, 1610612756: 21, 1610612757: 22, 1610612758: 23, 1610612759: 24, 1610612761: 28,
        1610612762: 26, 1610612764: 27}


def fetch(name: str, y: int, refresh: bool = False) -> bool:
    path = DIR / f"{name}_{y}.parquet"
    if path.exists() and not refresh:
        return True
    DIR.mkdir(parents=True, exist_ok=True)
    try:
        body = _get(f"{RELEASES}/nba_stats_{name}/{name}_{y}.parquet").content
    except RuntimeError as e:
        log.warning("%s", e)
        return path.exists()
    if body[:4] != b"PAR1":
        return path.exists()
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(body)
    tmp.replace(path)
    return True


def download_current(season: int, refresh: bool = True) -> None:
    """What the daily pages need: this season, plus the three before it for comparison."""
    for y in range(season - 3, season + 1):
        for n in DAILY:
            if not fetch(n, y, refresh and y == season) and y >= season - 1:
                raise RuntimeError(f"official {n} for {y} is not available")


def download_all(season: int) -> None:
    for y in range(FIRST, season + 1):
        for n in DAILY + ONCE + (("lineups",) if y >= FIRST_LINEUPS else ()):
            fetch(n, y)
    for y in range(FIRST_STARTERS, 2010):                # later seasons are already downloaded for the forecasts
        path = DIR / f"espn_box_{y}.parquet"
        if not path.exists():
            path.write_bytes(_get(f"{RELEASES}/espn_nba_player_boxscores/player_box_{y}.parquet").content)


def read(name: str, y: int, cols=None) -> pd.DataFrame:
    return pd.read_parquet(DIR / f"{name}_{y}.parquet", columns=cols)


COUNT = ["min", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf", "pts"]


def player_seasons(y: int, kind: str = "regular-season") -> pd.DataFrame:
    """One row per player: season totals with the official on-court and usage numbers."""
    p = read("player_season_stats", y)
    p = p[p.season_type == kind]
    base = p[(p.measure_type == "base") & (p.per_mode == "totals")].drop_duplicates("player_id").set_index("player_id")
    adv = p[(p.measure_type == "advanced") & (p.per_mode == "pergame")].drop_duplicates("player_id").set_index("player_id")
    d = base[["player_name", "team_id", "team_abbreviation", "age", "gp", *COUNT, "plus_minus"]].copy()
    for c in ("off_rating", "def_rating", "net_rating", "usg_pct", "ts_pct", "poss", "pace"):
        d[c] = adv[c]
    return d


def team_seasons(y: int, kind: str = "regular-season") -> pd.DataFrame:
    p = read("team_season_stats", y)
    p = p[(p.season_type == kind) & (p.per_mode == "pergame")]
    d = p[p.measure_type == "advanced"].drop_duplicates("team_id").set_index("team_id")
    b = p[p.measure_type == "base"].drop_duplicates("team_id").set_index("team_id")
    out = d[["team_name", "gp", "w", "l", "off_rating", "def_rating", "net_rating", "pace", "efg_pct", "ts_pct"]].copy()
    for c in ("pts", "reb", "ast", "fg3_pct", "plus_minus"):
        out[c] = b[c]
    return out


def rosters(y: int) -> pd.DataFrame:
    r = read("rosters", y).drop_duplicates("player_id").set_index("player_id")
    h = r.height.fillna("").str.extract(r"^(\d+)-(\d+)$").astype(float)
    r["inches"] = h[0] * 12 + h[1]
    return r


def game_logs(y: int, kind: str | None = "regular-season") -> pd.DataFrame:
    g = read("player_game_logs", y)
    if kind:
        g = g[g.season_type == kind]
    g = g.copy()
    g["date"] = pd.to_datetime(g.game_date).dt.date
    g[COUNT] = g[COUNT].apply(pd.to_numeric, errors="coerce").fillna(0.0)
    # Appearances of a few seconds are logged as 0 minutes and still count as games played, as they do officially.
    return g.sort_values(["date", "game_id"])


def starts(y: int) -> pd.DataFrame:
    """Which players started which games. Recent box scores list a position only for starters; older ones cannot be used."""
    b = read("player_boxscores", y, ["person_id", "game_id", "position", "minutes"])
    b = b[b.minutes.fillna("").astype(str).str.len() > 0]
    return pd.DataFrame({"player_id": b.person_id.astype(int), "game_id": b.game_id.astype(str), "started": b.position.fillna("") != ""})


def espn_starters(y: int) -> pd.DataFrame:
    """Starters by ESPN game, for seasons where NBA.com's box score does not mark them."""
    path = DIR / f"espn_box_{y}.parquet" if y < 2010 else RAW / f"player_box_{y}.parquet"
    b = pd.read_parquet(path, columns=["game_id", "game_date", "season_type", "team_id", "athlete_display_name", "athlete_position_abbreviation", "starter"])
    b = b[b.starter.fillna(False).astype(bool)]
    return pd.DataFrame({"game_id": b.game_id.astype(int), "date": pd.to_datetime(b.game_date).dt.date, "playoffs": b.season_type.astype(int) == 3, "team": b.team_id.astype(int),
                         "key": b.athlete_display_name.map(norm_name), "pos": b.athlete_position_abbreviation.fillna("")})
