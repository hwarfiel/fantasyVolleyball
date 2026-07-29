# Plan: Accurate Pre-Season Drafting

**Goal:** Let leagues draft real players a few weeks *before* the season plays its
first game, with enough signal to draft accurately, and have those drafts flow
seamlessly into live scoring once real games arrive — no re-draft, no data wipe.

---

## 1. The core problem

The draft picks from the `players` table filtered by `pro_league`
(`backend/app/routers/draft.py:76-81`). Production runs the **`ncaa`** provider,
which returns **no players until the season has played games** (404 → `[]`,
`ncaa_stats.py`). So the pool is empty and the draft can't start until ~Aug 2026.

It decomposes into three problems, each solvable independently:

| # | Problem | Status |
|---|---------|--------|
| 1 | **Who is draftable** (populate the pool pre-season) | `roster` provider already does this |
| 2 | **Pick accuracy** (no current-season stats exist yet) | Need prior-season projections — new work |
| 3 | **Lifecycle** (draft early, then flip to live scoring cleanly) | New work — composite provider + league state |

---

## 2. Key enabling discovery

Both providers build player identity **identically**:

- `ncaa_stats.py:66` → `player_external_id = f"{pro_league}:{_slug(team)}:{_slug(name)}"`
- `roster_provider.py:177` → `external_id = f"{pro_league}:{_slug(team)}:{_slug(name)}"`
- Both use the **same `_slug`** (NFKD → ascii → lowercase → `-`).

`sync_matches` links a live box score to a player purely by `external_id`
(`ingest.py:85`, `by_ext.get(s.player_external_id)`). Therefore **a player seeded
from the roster file will automatically receive live NCAA stats** when the season
starts — *provided the team name and player name spellings match between the
roster file and the ncaavolleyballr feed*. No reconciliation table needed; name
drift is the only risk (see §6).

This means we do **not** need to switch providers or run `reset_and_sync_all`
mid-season (which wipes the pool and resets every league to pre-draft,
`ingest.py:102-134`). Drafts survive.

---

## 3. Target architecture: a composite provider

Add `PreseasonProvider` (name TBD) selected by `STATS_PROVIDER=preseason`:

- **`list_players`** → real rosters (reuse `RosterProvider` loading). Full pool
  available immediately, pre-season.
- **`list_matches`** → delegate to `NCAAStatsProvider`. Returns `[]` while the
  feed 404s (pre-season), then real games/box scores once they exist. Because IDs
  align, stats attach to already-drafted players automatically.

This is one config value, no mid-season switch, and it reuses both existing
providers. Wire it into `providers/__init__.py:get_provider` alongside the others.

```
STATS_PROVIDER=preseason
STATS_SEASON_YEAR=2026
STATS_REFRESH_ENABLED=true        # refresh loop flips stats on automatically
ROSTER_FILE=<path to 2026 roster CSV/JSON>   # optional; else bundled real_rosters.json
```

The live refresh loop (`refresh.py`) already re-pulls the feed on an interval, so
week-1 stats light up hands-off. `sync_players` upserts by `external_id`
(`ingest.py:16`), so re-running sync never duplicates the roster-seeded players.

---

## 4. Pick accuracy — prior-season projections

A pool of names + positions isn't an *accurate* draft. The asset: **ncaavolleyballr
publishes real box scores for 2020–2025**. For any returning player we can compute
last season's fantasy production today.

### 4a. Data model
Add nullable projection fields to `Player` (Alembic-free; project uses
`create_all`, but confirm migration story before shipping):

- `projected_points: float | None` — prior-season fantasy points per match
- `prior_season_games: int | None` — sample size (freshmen/transfers = 0/null)
- optional `draft_rank: int | None` — derived, position-agnostic ordering

### 4b. Computation
New module (e.g. `app/projections.py`): pull the **2025** playermatch CSV via the
same fetch path `NCAAStatsProvider` uses, compute per-player per-match fantasy
average using the **existing scoring formula** (reuse it — do not re-derive), and
match to pool players by `external_id`. Run it during bootstrap/sync and expose a
`POST /admin/recompute-projections`.

Returning players → real projection. New players → `None` (surface as "Unranked /
Newcomer" in the UI, optionally a position-baseline default).

### 4c. Surfacing
- Draft board (`DraftScreen.js`) sorts available players by projection and shows a
  last-season stat line (kills/digs/aces per match) + a "Returning / New" badge.
- Show **position scarcity** (how many S/L/MB/PIN remain) — draft strategy signal.
- **Upgrade auto-pick.** Today `_best_available` picks the lowest player id
  (`draft.py:137-139`) — on a timeout that hands out a random player. Change it to
  best available by `projected_points` (nulls last) so early/AFK drafts stay sane.

---

## 5. Lifecycle & league state

- **Draft window / pre-season status.** Let an admin open the draft on a date weeks
  before games, independent of stats. Draft already only needs the pool + ≥2 teams
  (`draft.py:57-59`); mainly a UX/date-gate concern, not a scoring one.
- **Zero-stat rendering.** A drafted roster with no games yet must render cleanly
  (scores = 0, "season hasn't started") and then light up automatically at week 1.
  Audit roster/matchup/standings screens for empty-stat handling.
- **Post-draft, pre-season add/drop** rules can come later; not required for v1.

---

## 6. Risks & mitigations

1. **Name/team spelling drift** (biggest risk). If the roster file says
   `Nebraska` but the feed says `Nebraska Cornhuskers`, slugs differ → live stats
   silently don't attach. Mitigation:
   - Build the 2026 roster file from the **ncaavolleyballr 2025 team names** so
     team slugs match by construction.
   - Add an **`/admin/unmatched` diagnostic**: after the first live sync, list pool
     players who received zero stats and feed stat-IDs that matched no player, so
     drift is visible and fixable, not silent.
2. **Freshmen/transfers** have no prior stats → no projection, and won't be in a
   2025-derived roster. Rely on a maintained 2026 roster file for identity; accept
   they draft as "Newcomer" until games generate stats.
3. **Roster churn** between now and the season (portal moves). The roster file is
   hand-maintainable (CSV, `roster_provider.py:9-17`); plan a refresh pass near
   season start. Because sync upserts by `external_id`, adding/renaming is safe.
4. **Migration story** for the new `Player` columns — confirm whether prod relies
   on `create_all` or needs a real migration before adding fields.

---

## 7. Suggested build order

1. **Composite `PreseasonProvider`** + `get_provider` wiring + config. *(Foundation;
   unblocks a pre-season draft that survives into the live season.)*
2. **`/admin/unmatched` diagnostic** — cheap, de-risks the ID-alignment assumption
   before relying on it.
3. **Projections**: `Player` fields → `projections.py` → bootstrap/sync hook →
   `POST /admin/recompute-projections`.
4. **Auto-pick upgrade** to projection-based best-available.
5. **Draft board UX**: projection sort, last-season line, Returning/New badge,
   position scarcity.
6. **Lifecycle polish**: pre-season draft window + zero-stat rendering audit.

Items 1–2 deliver a working early draft. 3–5 make it *accurate*. 6 is polish.
