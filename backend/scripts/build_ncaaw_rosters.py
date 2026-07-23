"""Regenerate the NCAA D-I Women's volleyball roster pool in real_rosters.json.

Source: the open Sports-Roster-Data/womens-volleyball dataset (MIT licensed),
which standardizes rosters scraped from official team sites for 900+ NCAA
programs. We take the cleaned roster file, keep only Division I teams (per the
dataset's own vb_teams.csv `division == "I"`), and collapse each player's
`primary_position` to the app's four positions (PIN/MB/S/L).

This writes the ``NCAAW`` league in ``app/data/real_rosters.json`` while leaving
the ``MLV`` and ``NCAAM`` leagues untouched. Re-run it to refresh the pool:

    python scripts/build_ncaaw_rosters.py

Rosters are player *identities* only — the app simulates the schedule and box
scores over them (there is no reliable free per-match stat feed), so the exact
source season does not affect scoring. The dataset's most complete Division I
coverage is the 2023 cleaned file; newer partial scrapes omit most top programs.

Note: the pinned commit and source file are chosen for the widest, cleanest D-I
coverage. Bump ``REF`` / ``ROSTERS_FILE`` when a more complete season lands.
"""
from __future__ import annotations

import csv
import io
import json
import urllib.request
from collections import OrderedDict
from pathlib import Path

REPO = "Sports-Roster-Data/womens-volleyball"
REF = "aaa6c0bb223082930d08377dad5ee58cf85c691c"  # pinned commit
ROSTERS_FILE = "data/rosters_2023_cleaned.csv"  # widest, cleaned D-I coverage
TEAMS_FILE = "data/vb_teams.csv"  # carries the division column

DATA_FILE = Path(__file__).resolve().parent.parent / "app" / "data" / "real_rosters.json"

# primary_position (already cleaned in the source) -> app position.
POSITION_MAP = {
    "OH": "PIN", "RS": "PIN", "OPP": "PIN", "PH": "PIN",  # pins / opposites
    "MB": "MB",
    "S": "S",
    "DS": "L", "L": "L",  # libero / defensive specialist
    # "UT" (utility) and blank are intentionally unmapped -> dropped.
}


def _fetch_csv(path: str) -> list[dict]:
    url = f"https://raw.githubusercontent.com/{REPO}/{REF}/{path}"
    with urllib.request.urlopen(url) as resp:  # noqa: S310 (trusted, pinned URL)
        text = resp.read().decode("utf-8")
    return list(csv.DictReader(io.StringIO(text)))


def build_ncaaw_teams() -> list[dict]:
    d1_teams = {
        r["team"] for r in _fetch_csv(TEAMS_FILE) if (r.get("division") or "").strip() == "I"
    }
    # team -> ordered player list, preserving source roster order.
    by_team: "OrderedDict[str, list[dict]]" = OrderedDict()
    dropped = 0
    for row in _fetch_csv(ROSTERS_FILE):
        team = (row.get("team") or "").strip()
        if team not in d1_teams:
            continue
        name = (row.get("name") or "").strip()
        pos = POSITION_MAP.get((row.get("primary_position") or "").strip().upper())
        if not name or pos is None:
            dropped += 1
            continue
        by_team.setdefault(team, []).append({"n": name, "p": pos})

    season = "2023-24"
    teams = [
        {"team": team, "season": season, "players": players}
        for team, players in sorted(by_team.items())
    ]
    total = sum(len(t["players"]) for t in teams)
    print(f"NCAAW: {len(teams)} D-I teams, {total} players ({dropped} rows dropped)")
    return teams


def main() -> None:
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    data.setdefault("leagues", {})["NCAAW"] = build_ncaaw_teams()
    meta = data.setdefault("_meta", {})
    meta["ncaaw_source"] = (
        f"github.com/{REPO}@{REF[:7]} {ROSTERS_FILE} (Division I only); "
        "positions from primary_position -> PIN/MB/S/L."
    )
    DATA_FILE.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Wrote {DATA_FILE}")


if __name__ == "__main__":
    main()
