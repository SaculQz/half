"""Append-only record of real predictions.

Rules, enforced here and again by database triggers:
  * a prediction can only be written before tip-off;
  * nothing is ever edited or deleted - a changed forecast is a new row;
  * each row carries the hash of the row before it, so any later edit breaks the chain;
  * the graded prediction is the last one written before tip-off.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
from pathlib import Path

FIELDS = ("game_id", "tip", "home", "away", "home_prob", "model_version", "created_at", "inputs_hash", "prev_hash")
GENESIS = "0" * 64


def parse(ts: str) -> dt.datetime:
    return dt.datetime.fromisoformat(ts.replace("Z", "+00:00"))


def iso(d: dt.datetime) -> str:
    return d.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def row_hash(row: dict) -> str:
    # Timestamps and numbers are normalised so the hash survives a database round trip.
    c = {k: row[k] for k in FIELDS}
    c["tip"], c["created_at"] = iso(parse(row["tip"])), iso(parse(row["created_at"]))
    c["home_prob"] = f"{float(row['home_prob']):.4f}"
    return hashlib.sha256(json.dumps(c, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def verify(rows: list[dict]) -> None:
    prev = GENESIS
    for i, r in enumerate(rows):
        if r["prev_hash"] != prev or row_hash(r) != r["hash"]:
            raise RuntimeError(f"Prediction ledger is broken at row {i + 1} (game {r['game_id']}). "
                               "A past prediction was changed; restore it before continuing.")
        if parse(r["created_at"]) >= parse(r["tip"]):
            raise RuntimeError(f"Ledger row {i + 1} was written after tip-off.")
        prev = r["hash"]


def new_rows(existing: list[dict], predictions: list[dict], now: dt.datetime, model_version: str,
             window_hours: int = 48, min_change: float = 0.002) -> list[dict]:
    """Rows to append: games tipping within the window whose forecast is new or has moved."""
    verify(existing)
    last = {r["game_id"]: float(r["home_prob"]) for r in existing}
    prev = existing[-1]["hash"] if existing else GENESIS
    out = []
    for p in sorted(predictions, key=lambda p: (p["tip"], p["game_id"])):
        lead = (parse(p["tip"]) - now).total_seconds()
        if lead <= 60 or lead > window_hours * 3600:
            continue
        if p["game_id"] in last and abs(last[p["game_id"]] - p["home_prob"]) < min_change:
            continue
        row = {"game_id": p["game_id"], "tip": iso(parse(p["tip"])), "home": p["home"], "away": p["away"],
               "home_prob": round(p["home_prob"], 4), "model_version": model_version, "created_at": iso(now),
               "inputs_hash": p["inputs_hash"], "prev_hash": prev}
        row["hash"] = prev = row_hash(row)
        out.append(row)
    return out


def official(rows: list[dict]) -> dict[int, dict]:
    """Last prediction before tip-off for each game."""
    out: dict[int, dict] = {}
    for r in rows:
        if parse(r["created_at"]) < parse(r["tip"]):
            out[r["game_id"]] = r
    return out


class FileLedger:
    def __init__(self, path: Path):
        self.path = path

    def read(self) -> list[dict]:
        if not self.path.exists():
            return []
        return [json.loads(x) for x in self.path.read_text().splitlines() if x.strip()]

    def append(self, rows: list[dict]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a") as f:
            for r in rows:
                f.write(json.dumps(r) + "\n")
