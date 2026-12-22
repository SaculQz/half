import json

import pytest

from pipeline import contracts as C
from pipeline.league import TEAM_DIV


def athlete(i, pay=5_000_000, **k):
    c = {"salary": pay, "season": {"year": 2027}, "incomingTradeValue": pay, "outgoingTradeValue": pay, "yearsRemaining": 2,
         "baseYearCompensation": {"active": False}, "poisonPillProvision": {"active": False}, "tradeKicker": {"active": False}, "tradeRestriction": False} | k.pop("contract", {})
    return {"id": str(i), "displayName": f"Player {i}", "age": 25, "experience": {"years": 3}, "jersey": "4", "height": 80.0, "position": {"abbreviation": "G"},
            "injuries": [], "contracts": [{"salary": pay, "season": {"year": 2027}}], "contract": c} | k


def one(a):
    return C.parse_roster({"athletes": [a]}, 2027)[0]


def test_reads_a_normal_contract():
    p = one(athlete(1, contract={"poisonPillProvision": {"active": True}, "incomingTradeValue": 19_300_000}))
    assert (p["pay"], p["in"], p["out"], p["years"], p["flags"]) == (5_000_000, 19_300_000, 5_000_000, 2, ["poison"])


@pytest.mark.parametrize("bad", [
    athlete(1, 0), athlete(1, None), athlete(1, 900_000_000), {**athlete(1), "contract": None, "contracts": []},
    athlete(1, contract={"season": {"year": 2026}}) | {"contracts": [{"salary": 5_000_000, "season": {"year": 2026}}]},
    athlete(1) | {"contracts": [{"salary": 6_000_000, "season": {"year": 2027}}]}])
def test_a_doubtful_salary_is_unknown_not_guessed(bad):
    p = one(bad)
    assert p["pay"] is None and p["in"] is None and p["years"] is None


def test_a_broken_feed_is_refused():
    good = {t: [one(athlete(100 * t + i)) for i in range(15)] for t in TEAM_DIV}
    C.check(good)
    with pytest.raises(RuntimeError, match="incomplete"):
        C.check({k: v for k, v in good.items() if k != 9})
    with pytest.raises(RuntimeError, match="two teams"):
        C.check(good | {9: good[2]})
    with pytest.raises(RuntimeError, match="salary"):
        C.check({t: [p | {"pay": None} for p in v] for t, v in good.items()})


def test_rules_file():
    r = json.loads(C.RULES.read_text())
    assert r["cap"] < r["tax"] < r["apron1"] < r["apron2"]
    assert r["expanded"] == round(7_500_000 * r["cap"] / 136_021_000, -3)      # the CBA ties it to the cap: same sum gives the published 2024-25 and 2025-26 amounts
    assert round(7_500_000 * 140_588_000 / 136_021_000, -3) == 7_752_000 and round(7_500_000 * 154_647_000 / 136_021_000, -3) == 8_527_000
    assert not set(r["hardCaps"]["first"]) & set(r["hardCaps"]["second"]) and set(r["hardCaps"]["first"]) <= set(TEAM_DIV)


def test_acquired():
    assert C.acquired("Signed on 11/16/26") == {"how": "signed", "on": "2026-11-16"}
    assert C.acquired("Traded from OKC on 07/19/26") == {"how": "traded", "on": "2026-07-19"}
    assert C.acquired("#20 Pick in 2021 Draft")["how"] == "draft" and C.acquired(None) == {"how": None, "on": None}


def test_published_salaries_fill_gaps_and_expire():
    pub = json.loads(C.PUBLISHED.read_text())
    base = {"flags": [], "twoWay": False, "how": "signed", "on": "2026-07-10", "pay": None, "out": None, "in": None, "years": None}
    p = base | {"name": "LeBron James"}
    C.correct(p, pub)
    assert (p["pay"], p["years"], p["src"]) == (3_900_000, 1, "published")
    p = base | {"name": "LeBron James", "on": "2027-01-04", "pay": 3_900_000}
    C.correct(p, pub)
    assert p["pay"] is None
    p = base | {"name": "Keldon Johnson", "pay": 17_500_000}
    C.correct(p, pub)
    assert p["pay"] is None and p["src"] == "disagree"
    p = base | {"name": "Someone Else", "pay": 5}
    C.correct(p, pub)
    assert p["src"] == "feed" and not p["flags"]
