# Fantasy Volleyball

## Project Overview
You are building SpikeZone, a fantasy volleyball mobile app for competitive fans. Users draft real volleyball players, set lineups, compete in weekly leagues, and track live stats. The aesthetic should feel high-energy, sporty, and bold — think ESPN meets arcade game.

## Tech Stack
| Layer | Technology |
|---|---|
| Frontend | React Native (Expo) |
| Backend | FastAPI (Python) |
| Database | SQLITE |
| Auth | JWT (stored in SecureStore on device) |
| State Management | Zustand |
| API Communication | Axios with a centralized API client |
| Styling | NativeWind (Tailwind for React Native) |

---
## Core Features

### 1. Authentication
- User registration and login
- JWT-based auth with refresh tokens
- Persistent login via Expo SecureStore
- Screens: `LoginScreen`, `RegisterScreen`

### 2. Player Draft
- Browse a pool of real-ish volleyball players (seeded in DB) with stats: `points_per_set`, `blocks_per_set`, `aces_per_set`, `digs_per_set`
- Each player has a position: `Setter`, `Outside Hitter`, `Middle Blocker`, `Libero`, `Opposite`
- Users draft a team of 6 with a salary cap system (each player has a `salary` value)
- Screen: `DraftScreen` with filters by position and sort by stats

### 3. My Team
- View your drafted roster
- Swap players in/out before a weekly deadline
- See projected fantasy score for the week
- Screen: `MyTeamScreen`

### 4. Leagues
- Create or join a league with a unique code
- Leagues have up to 10 members
- Weekly head-to-head matchups auto-generated
- Screen: `LeagueScreen`, `LeagueDetailScreen`

### 5. Scoring & Leaderboard
- Fantasy points calculated from simulated match stats (run via a background job or endpoint trigger)
- Points formula:
  - Kill = 2 pts
  - Block = 3 pts
  - Ace = 4 pts
  - Dig = 1 pt
  - Error = -1 pt
- Weekly leaderboard per league
- Screen: `LeaderboardScreen`

### 6. Player Detail
- Full stat breakdown for each player
- Ownership % across all leagues
- Recent performance trend (last 4 weeks)
- Screen: `PlayerDetailScreen`
---


## Dev Setup Instructions to Include

Provide a `README.md` with:
1. Backend setup: `python -m venv`, install requirements, set `.env` vars (`DATABASE_URL`, `SECRET_KEY`), run migrations, seed DB, start with `uvicorn`
2. Frontend setup: `npm install`, configure `API_BASE_URL` in `.env`, run with `expo start`
3. A sample `.env.example` for both frontend and backend
