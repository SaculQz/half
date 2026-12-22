import datetime as dt
import types

import numpy as np
import pandas as pd
import pytest

from pipeline import features as F
from pipeline import ledger as L
from pipeline import model as M
from pipeline import sources as S
from pipeline.config import RAW

UTC = dt.timezone.utc
have_data = pytest.mark.skipif(not (RAW / "nba_schedule_2025.parquet").exists(), reason="run `python -m pipeline update` first")


@pytest.fixture(scope="module")
def data():
    ys = [2024, 2025]
    g, t, p = S.load_games(ys), S.load_team_box(ys), S.load_player_box(ys)
    sched = pd.read_parquet(RAW / "nba_schedule_2025.parquet")
    from pipeline.documents import team_static
    return g, t, p, S.load_injury_reports(ys, {v["fullName"]: k for k, v in team_static(sched).items()})


def feats(f, ids):
    cols = [c for c in f.columns if not c.startswith("act_") and c not in ("final", "y", "margin", "date")]
    return f[f.game_id.isin(ids)].sort_values("game_id")[cols].reset_index(drop=True)


@have_data
def test_scrambling_the_future_changes_nothing(data):
    """Rewrite every result from a date onward; features up to and including that date must not move."""
    g, t, p, r = data
    day = dt.date(2025, 1, 15)
    ids = set(g[g.date <= day].game_id)
    _, base, _ = F.build(g, t, p, r)
    g2, t2, p2 = g.copy(), t.copy(), p.copy()
    late = set(g[g.date >= day].game_id)
    m = g2.game_id.isin(late)
    g2.loc[m, ["home_score", "away_score"]] = g2.loc[m, ["away_score", "home_score"]].to_numpy()
    t2.loc[t2.game_id.isin(late), ["fgm", "pts", "orb"]] *= 3
    p2.loc[p2.game_id.isin(late), ["pts", "min", "pm"]] *= 2
    _, alt, _ = F.build(g2, t2, p2, r)
    pd.testing.assert_frame_equal(feats(base, ids), feats(alt, ids))
    after = set(g[g.date > day].game_id)
    assert not feats(base, after).equals(feats(alt, after))      # and the test can detect a change


@have_data
def test_upcoming_path_matches_history(data):
    """A game featurised as 'upcoming' gets the same features it later gets as history."""
    g, t, p, r = data
    day = dt.date(2025, 2, 5)
    _, base, _ = F.build(g, t, p, r)
    cut = g[g.date <= day].copy()
    cut.loc[cut.date == day, "final"] = False
    cut.loc[cut.date == day, ["home_score", "away_score"]] = np.nan
    _, f, ups = F.build(cut, t, p, r)
    assert len(ups) == (g.date == day).sum() > 3
    known = [i for i in ups if ups[i][1]["report_at"] and not ups[i][1]["carried"] and not ups[i][2]["carried"]]
    pd.testing.assert_frame_equal(feats(base, known), feats(f, known))


@have_data
def test_rest_counts_games_still_to_be_played(data):
    """Two days out, tonight's unplayed game still makes tomorrow a back-to-back."""
    g, t, p, r = data
    d1 = dt.date(2025, 2, 5)
    cut = g[g.date <= d1 + dt.timedelta(days=2)].copy()
    m = cut.date >= d1
    cut.loc[m, "final"] = False
    cut.loc[m, ["home_score", "away_score"]] = np.nan
    _, f, ups = F.build(cut, t, p, r)
    _, base, _ = F.build(g, t, p, r)
    cols = ["game_id", *[f"{s}_{c}" for s in "ha" for c in ("rest", "b2b", "g4", "road_trip")]]
    pick = lambda x: x[x.game_id.isin(list(ups))].sort_values("game_id")[cols].reset_index(drop=True)
    assert pick(f).h_b2b.sum() + pick(f).a_b2b.sum() > 0
    pd.testing.assert_frame_equal(pick(f), pick(base))


@have_data
def test_injury_report_never_postdates_cutoff(data):
    g, t, p, r = data
    cutoffs = []
    for x in g[g.season == 2025].itertuples():
        c = x.tip.to_pydatetime().astimezone(F.ET).replace(tzinfo=None) - dt.timedelta(minutes=60)
        found = S.report_as_of(r, x.home, x.date, c)
        if found:
            assert found[0] <= c
            cutoffs.append(found[0])
    assert len(cutoffs) > 1000


def test_names_match_across_sources():
    assert S.norm_name("Porter Jr., Michael") == S.norm_name("Michael Porter Jr.") == "michael porter"
    assert S.norm_name("Dončić, Luka") == S.norm_name("Luka Doncic")
    assert S.norm_name("Gilgeous-Alexander, Shai") == S.norm_name("Shai Gilgeous-Alexander")


def test_live_injury_parser():
    doc = {"injuries": [{"id": "1", "injuries": [
        {"status": "Out", "date": "2026-12-19T21:43Z",
         "athlete": {"displayName": "Aaron Wiggins", "links": [{"href": "https://www.espn.com/nba/player/_/id/4397183/aaron-wiggins"}],
                     "headshot": {"href": "https://a.espncdn.com/i/headshots/nba/players/full/4397183.png"}},
         "details": {"type": "Achilles", "detail": "Tendinitis", "side": "Left", "returnDate": "2027-01-10"}},
        {"status": "Out", "athlete": {"displayName": "No Link"}}]}]}
    out = S.parse_live_injuries(doc)
    assert out[1][4397183]["reason"] == "Left Achilles Tendinitis" and len(out[1]) == 1


def toy(n=1500):
    rng = np.random.default_rng(0)
    X = pd.DataFrame(rng.normal(size=(n, len(F.FEATURES))), columns=F.FEATURES)
    return X, (rng.random(n) < M.sigmoid(X.net_d * 0.7)).astype(float)


def test_factor_groups_cover_every_feature_once():
    assert sorted(c for g in F.GROUPS.values() for c in g) == sorted(F.FEATURES)


def test_explanations_add_up_and_model_round_trips(tmp_path):
    X, y = toy()
    m = M.Blend().fit(X, y, np.full(len(y), 2025))
    m.temp = 0.93
    np.testing.assert_allclose([sum(d.values()) for d in m.explain(X[:50])], m.logit(X[:50]), atol=1e-4)
    m.save(tmp_path, {"season": 2025})
    np.testing.assert_allclose(M.Blend.load(tmp_path)[0].proba(X), m.proba(X), atol=1e-6)


def test_scores():
    s = M.score([1, 0, 1, 1], [.9, .2, .4, .6])
    assert (s["n"], s["correct"], s["accuracy"]) == (4, 3, .75)
    assert M.score([], [])["accuracy"] is None
    b = M.bins([1, 0], [.62, .38])                    # both favourites won
    assert next(x for x in b if x["lo"] == .6)["actual"] == 1.0


NOW = dt.datetime(2026, 12, 22, 12, tzinfo=UTC)


def pred(i, hours, p=.6):
    return {"game_id": i, "tip": L.iso(NOW + dt.timedelta(hours=hours)), "home": 1, "away": 2, "home_prob": p, "inputs_hash": "x"}


def test_ledger_only_accepts_games_that_have_not_started():
    rows = L.new_rows([], [pred(1, 5), pred(2, -1), pred(3, 0), pred(4, 100)], NOW, "v")
    assert [r["game_id"] for r in rows] == [1]


def test_ledger_appends_revisions_and_grades_the_last_one():
    a = L.new_rows([], [pred(1, 5, .6)], NOW, "v")
    assert L.new_rows(a, [pred(1, 5, .6005)], NOW, "v") == []
    b = a + L.new_rows(a, [pred(1, 5, .7)], NOW + dt.timedelta(hours=1), "v")
    L.verify(b)
    assert len(b) == 2 and L.official(b)[1]["home_prob"] == .7


@pytest.mark.parametrize("how", ["edit", "delete", "reorder", "backdate"])
def test_tampering_is_detected(how):
    rows = L.new_rows([], [pred(i, i + 1) for i in range(4)], NOW, "v")
    bad = [dict(r) for r in rows]
    if how == "edit": bad[1]["home_prob"] = .99
    if how == "delete": bad.pop(1)
    if how == "reorder": bad[1], bad[2] = bad[2], bad[1]
    if how == "backdate": bad[2]["created_at"] = "2026-12-01T00:00:00Z"
    with pytest.raises(RuntimeError):
        L.verify(bad)


def test_hash_survives_database_formatting():
    r = L.new_rows([], [pred(1, 5, .6)], NOW, "v")[0]
    db = {**r, "tip": "2026-12-22T17:00:00+00:00", "created_at": "2026-12-22T12:00:00+00:00", "home_prob": 0.6}
    assert L.row_hash(db) == r["hash"]


def test_supabase_client(monkeypatch):
    from pipeline import store
    calls = []
    def fake(method, url, **kw):
        calls.append((method, url, kw))
        page = [{"seq": i} for i in range(1000)] if "offset=0" in url else [{"seq": 1000}]
        return types.SimpleNamespace(ok=True, json=lambda: page)
    monkeypatch.setattr(store.requests, "request", fake)
    s = store.Supabase("https://x.supabase.co/", "sb_secret_abc")
    assert len(s.read()) == 1001
    assert "Authorization" not in calls[0][2]["headers"]
    s.put_documents({f"k{i}": {} for i in range(45)})
    assert sum(c[0] == "POST" for c in calls) == 3


def test_live_injuries_only_apply_before_tip():
    now = dt.datetime(2026, 12, 22, 1, tzinfo=UTC)
    live = {7: {1: {"status": "Out", "reason": "Knee"}}}
    e = F.Engine({}, None, live, now)
    p = e.players[1]
    p.name, p.exp_min, p.games, p.last_played = "Test Player", 30, 5, dt.date(2026, 12, 20)
    e.by_team[7].add(1)
    status = lambda tip: e.roster_status(7, dt.date(2026, 12, 21), tip, True)[0][0]["status"]
    assert status(now + dt.timedelta(hours=1)) == "Out"
    assert status(now - dt.timedelta(hours=1)) is None
