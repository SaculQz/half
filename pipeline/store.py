"""Where results go: Supabase when configured, otherwise JSON files in data/snapshot."""
from __future__ import annotations

import json
import os
from pathlib import Path

import requests

from .config import LEDGER, SNAPSHOT
from .ledger import FileLedger


class Supabase:
    """Small PostgREST client. Uses the secret key, so it must only ever run server-side."""

    def __init__(self, url: str, key: str):
        self.base = url.rstrip("/") + "/rest/v1"
        self.h = {"apikey": key, "Content-Type": "application/json"}
        if not key.startswith("sb_"):            # legacy JWT keys also need the bearer header
            self.h["Authorization"] = f"Bearer {key}"

    def _do(self, method, path, **kw):
        r = requests.request(method, f"{self.base}/{path}", timeout=60,
                             headers={**self.h, **kw.pop("headers", {})}, **kw)
        if not r.ok:
            raise RuntimeError(f"Supabase {method} {path.split('?')[0]} failed ({r.status_code}): {r.text[:300]}")
        return r

    def read(self) -> list[dict]:
        rows, step = [], 1000
        while True:
            page = self._do("GET", f"predictions?select=*&order=seq.asc&limit={step}&offset={len(rows)}").json()
            rows += page
            if len(page) < step:
                return rows

    def append(self, rows: list[dict]) -> None:
        if rows:
            self._do("POST", "predictions", json=rows, headers={"Prefer": "return=minimal"})

    def get_document(self, key: str) -> dict | None:
        got = self._do("GET", f"documents?key=eq.{key}&select=payload").json()
        return got[0]["payload"] if got else None

    def put_documents(self, docs: dict[str, dict]) -> None:
        items = [{"key": k, "payload": v} for k, v in docs.items()]
        for i in range(0, len(items), 20):
            self._do("POST", "documents?on_conflict=key", json=items[i:i + 20],
                     headers={"Prefer": "resolution=merge-duplicates,return=minimal"})


class Files(FileLedger):
    def __init__(self, folder: Path = SNAPSHOT, ledger: Path = LEDGER):
        super().__init__(ledger)
        self.folder = folder

    def get_document(self, key: str) -> dict | None:
        p = self.folder / (key.replace(":", "/") + ".json")
        return json.loads(p.read_text()) if p.exists() else None

    def put_documents(self, docs: dict[str, dict]) -> None:
        for k, v in docs.items():
            p = self.folder / (k.replace(":", "/") + ".json")
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(json.dumps(v, separators=(",", ":"), allow_nan=False))


def get_store():
    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SECRET_KEY")
    if bool(url) != bool(key):
        raise RuntimeError("Set both SUPABASE_URL and SUPABASE_SECRET_KEY, or neither.")
    return Supabase(url, key) if url else Files()
