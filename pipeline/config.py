"""Paths and constants shared by the pipeline."""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = Path(os.environ.get("HALFCOURT_CACHE", ROOT / "cache"))
RAW = CACHE / "raw"
MODEL_DIR = ROOT / "data" / "model"
SNAPSHOT = ROOT / "data" / "snapshot"
LEDGER = ROOT / "data" / "ledger.jsonl"

FIRST_SEASON = 2010          # season END year: 2010 = 2009-10
WEIGHT_FIT_SEASONS = range(2011, 2017)   # player-value weights are learned here only
TRAIN_START = 2014           # first season whose games may enter model training
DEV_SEASONS = (2020, 2021, 2022)         # used to choose settings
TEST_SEASONS = (2023, 2024, 2025, 2026, 2027)  # reported as the backtest
REPORT_LEAD_MINUTES = 60     # backtest uses the injury report from >= 1h before tip

RELEASES = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download"
ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba"


def season_for(date) -> int:
    """NBA season end year for a calendar date (rolls over in September)."""
    return date.year + 1 if date.month >= 9 else date.year
