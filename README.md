# 🏐 Fantasy Volleyball

A fantasy volleyball platform — draft real players, set weekly lineups, run snake
drafts, trade, and compete in points or category leagues. Think Sleeper / ESPN
Fantasy, but for volleyball.

Supported real leagues:
- **MLV** — Major League Volleyball
- **NCAAW** — NCAA Division I Women's Volleyball
- **NCAAM** — NCAA Division I Men's Volleyball

**Stack:** FastAPI + SQLAlchemy + SQLite (backend) · React Native / Expo (frontend)
· JWT email/password auth.

---

## How stats & matches are sourced (the reliable method)

There is no clean, free public API for these leagues, so the app treats the data
source as **pluggable** behind one `StatsProvider` interface
(`backend/app/providers/`). Everything downstream (scoring, dashboards, lineups)
consumes that interface, so the source is swappable without touching app logic.

Three providers ship, selected with the `STATS_PROVIDER` env var:

| Provider | `STATS_PROVIDER` | Reliability | Use for |
|----------|------------------|-------------|---------|
| **Seed** | `seed` (default) | Always works, offline, deterministic | Dev, demos, tests |
| **Manual / CSV** | `manual` | **Production-reliable** — depends on nobody | Real box scores keyed/imported by an admin |
| **NCAA scraper** | `ncaa` | Best-effort (site can change / rate-limit) | Automating NCAA D-I ingestion |

- **Seed** generates realistic teams, players, a weekly schedule, and box scores.
  The season is anchored relative to *today*, so the home dashboard always shows a
  live mix of finished / live / upcoming matches.
- **Manual** is the dependable production path: the developer account enters or
  uploads box scores via `POST /admin/box-score` (see `backend/app/routers/admin.py`).
  A CSV importer is just a script that calls that endpoint per row.
- **NCAA scraper** maps `stats.ncaa.org` onto the same interface. It is defensive
  (any failure → empty result → falls back to seed/manual) so the app never hard-
  depends on a fragile external site.

Recommended rollout: run on **seed** in development, switch to **manual** (with the
scraper as optional automation) in production, keying real results as they come in.

---

## Backend setup

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env          # then edit SECRET_KEY etc.

# Create tables, ingest players/matches, create your developer account:
python seed.py

# Run the API (http://localhost:8000, docs at /docs):
uvicorn app.main:app --reload
```

`.env` variables:

| Var | Purpose |
|-----|---------|
| `DATABASE_URL` | `sqlite:///./fantasy_volleyball.db` locally; a Postgres URL on Railway |
| `SECRET_KEY` | JWT signing secret — generate with `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token lifetime |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins |
| `DEVELOPER_EMAIL` | Account auto-granted the developer role on signup |
| `STATS_PROVIDER` | `seed` \| `manual` \| `ncaa` |

The seed script creates a developer account (`DEVELOPER_EMAIL`, default password
`devpassword123` — **change it**).

### Tests

```bash
cd backend
.venv\Scripts\python -m pytest        # Windows
# or: pytest
```

## Frontend setup

```bash
cd frontend
npm install
cp .env.example .env
# Set EXPO_PUBLIC_API_BASE_URL to your backend.
# On a physical device, use your machine's LAN IP, NOT localhost:
#   EXPO_PUBLIC_API_BASE_URL=http://192.168.1.20:8000

npm start        # Expo dev server; press i / a / w for iOS / Android / web
```

## Sample env files

- Backend: [`backend/.env.example`](backend/.env.example)
- Frontend: [`frontend/.env.example`](frontend/.env.example)

---

## Deploying on Railway

Railway runs the **backend**; the Expo app is built separately (EAS / app stores,
or `expo start --web` for a web build).

### 1. Backend service

1. Push this repo to GitHub and create a **New Project → Deploy from GitHub** on
   [railway.app](https://railway.app). Set the service **Root Directory** to `backend`.
2. Add a **PostgreSQL** plugin (Railway → New → Database → PostgreSQL). Railway
   injects `DATABASE_URL`. To use it, install a driver — add `psycopg[binary]` to
   `requirements.txt` and set `DATABASE_URL` to `postgresql+psycopg://...` (Railway's
   default `postgres://` URL works if you swap the scheme). SQLite also works for a
   quick start but is wiped on redeploy (ephemeral filesystem), so Postgres is
   recommended.
3. **Variables:** set `SECRET_KEY`, `DEVELOPER_EMAIL`, `STATS_PROVIDER`, and
   `CORS_ORIGINS` (your frontend origin).
4. **Start command:**
   ```
   uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```
5. **Seed once after first deploy** (Railway shell or a one-off command):
   ```
   python seed.py
   ```

A `Procfile` and `railway.json` are included in `backend/` for convenience.

### 2. Frontend

Set `EXPO_PUBLIC_API_BASE_URL` to your Railway backend URL
(`https://your-service.up.railway.app`), then:
- **Mobile:** build with EAS (`npx eas build`) and submit to the stores.
- **Web:** `npx expo export --platform web` and host the `dist/` folder (Railway
  static, Netlify, etc.).

---

## Project layout

```
backend/
  app/
    main.py            # FastAPI app + routers + legal endpoints
    models.py          # SQLAlchemy models
    schemas.py         # Pydantic request/response models
    scoring.py         # points & category scoring engine
    services.py        # weekly scoring, standings, lineup locking
    ingest.py          # provider -> DB sync (idempotent)
    security.py        # bcrypt + JWT
    providers/         # StatsProvider interface + seed / NCAA / manual
    routers/           # auth, players, matches, leagues, rosters, draft, trades, admin
  tests/               # pytest suite
  seed.py              # create tables + ingest + dev account
frontend/
  App.js               # navigation (auth stack / tabs)
  src/
    api/client.js      # axios client + endpoint helpers
    context/AuthContext.js
    components/ui.js    # shared UI kit
    screens/           # login, home, leagues, draft, roster, lineup, standings, profile
```

## Feature checklist

- ✅ Email/password auth, JWT sessions, password reset flow
- ✅ Create/join public & private (passcode) leagues; league admin controls
- ✅ Configurable scoring (points **or** 5-category), **locked once the league starts**
- ✅ Snake draft — admin sets/randomizes order, 2-min clock, auto-pick on timeout
- ✅ Rosters: 1 setter / 3 pins / 2 middles / 1 libero / 3 flex (any position) + 5 bench (bench doesn't score)
- ✅ Weekly lineups with per-player locking when their real match starts
- ✅ Add/drop free agents, trades between teams
- ✅ Weekly matchups, standings, playoff bracket, weekly leaderboard
- ✅ Home dashboard: live / finished / upcoming matches
- ✅ Developer account + dashboard (users, leagues, most-drafted, provider sync, manual box scores)
- ✅ Privacy Policy & Terms of Service (served at `/privacy`, `/terms`)
- ✅ Backend test suite

## License

Provided as-is for the project owner. See Terms of Service (`/terms`) for liability
disclaimers (including no-gambling and user-communication clauses).
