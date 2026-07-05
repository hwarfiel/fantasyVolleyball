# Fantasy Volleyball

## Project Overview
You are building Fantasy volleyball, a fantasy volleyball mobile app for competitive fans. Users draft real volleyball players, set lineups, compete in weekly leagues, and track live stats. Think like sleeper and ESPN fantasy football, but instead its volleyball.

## Tech Stack
Front End - React Native
Backend - FastAPI
Database - SQLITE
Auth - Login with Email and password (I want to explore login with google options in the future)

## Professional Leagues you can play with
- Major League Volleyball
- NCAA Division I Men's Volleyball
- NCAA Division I Women's Volleyball

## Scoring Structure
- The League Admin can set the scoring structure when they create the league and can edit it before the start date of the league.However, ,once the league starts the scoring structure is locked.

- Similar to fantasy football each player receives points based on there stats and contributions to the match and reduced point deductions/penalties for errors such and missed serves and reception errors
- Points formula:
  - Kill = 2 pts
  - Block = 3 pts
  - Ace = 4 pts
  - Dig = 1 pt
  - Error = -1 pt
    Weekly leaderboard per league
    
The other scoring structure is a a 'set' based structure. The Rosters stats contribute to 5 separate categories. Whoever has the greater stats in the categories wins the match.
- Kills
- Aces 
- Assists
- Digs 
- Blocks

## Core Features

### Authentication
- Create an Account using email and password
- Sign in using that email and password
- Password Resets through email

### Leagues
- Create League
    - Creator is the League Admin
    - Creator can name the league
    - Public or Private (sey by Admin during creation)
- Join League
    - If private through invite or passcode
    - Every roster on the league has a name the roster manager can set.
- Have Weekly Matches in League
- League Leader board
- League Tournament towards end of season
- Hold Drafts for Leagues 
    - League Admin can set the time and date of the draft
    - League Admins can set the order of the draft or randomize it
    - Use Snake Draft structure
    - If user has not selected a player after two minutes it auto drafts and move onto the next person.
- Trade players with other players in your current league.
    
### Roster Page
- Shows your current roster and the points they have contributed to each rosters
- Each Roster contains
- 4 Pin Hitters
- 2 Middle Blockers
- 2 Setters
- 1 Libero
- 4 Reverse players (reverse players can be any position, but they do not contribute to the rosters scoring).

- Roster positions are locked before the start of games that week. Roster positions can be switched up till the time that athlete plays in a real game, then they cannot be changed till the following week.
- People in league can trade players and add/drop available players that haven't already been added to another roster in the league.

### Live Game Stats
- Create a home dashboard that shows the live stats of current matches, the results of finished matches, and upcoming matches.

### Special Developer Features
- I Want a special Developer account that allows me to see advanced statistics and modify anything in the app.
- I want a dashbaords where I can see how many users the app has, How many leagues are active. Who is the most drafted player etc.
- Dashboard to see all users and there info (besides there passwords). This is for administrative purposes.

### Testing
- Create a series of tests to make sure everything works properly, adn with every update to the app we can test both back a frontend.

## Privacy policy and Terms of Service
- Create a Privacy Policy that discloses how the user information is used
- Create a Terms of Service that makes sure Fantasy Volleyball is not liable for anything that happens on this platform including gambling, and communication on the platform.

## Dev Setup Instructions to Include
Provide a `README.md` with:
1. Backend setup: `python -m venv`, install requirements, set `.env` vars (`DATABASE_URL`, `SECRET_KEY`), run migrations, seed DB, start with `uvicorn`
2. Frontend setup: `npm install`, configure `API_BASE_URL` in `.env`, run with `expo start`
3. A sample `.env.example` for both frontend and backend
4. This app is to hosted on Railway so give me the instructions for how to set it up on railway.


## Other Notes
- I may have missed a few features to make the app fully functional so fiull in those gaps if you spot them.
