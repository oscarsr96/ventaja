"""Export one shot's possession, decision and roster to JSON for the 3D video render.

Usage: uv run python scripts/video/export_play.py shot-191313-1-31 out.json
"""

import json
import sys

import polars as pl
from fastapi.testclient import TestClient

from ventaja.config import Settings
from ventaja.data.load import load_roster
from ventaja.web.app import create_app


def main(shot_id: str, out: str) -> None:
    settings = Settings.from_env()
    client = TestClient(create_app(settings))
    play = client.get(f"/api/play/{shot_id}").json()
    shot = client.get(f"/api/shot/{shot_id}").json()
    ids = {p[0] for f in play["frames"] for p in f["players"]}
    roster = load_roster(settings).filter(pl.col("player_id").is_in(sorted(ids)))
    court = client.get("/api/court").json()
    payload = {"play": play, "shot": shot, "roster": roster.to_dicts(), "court": court}
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
