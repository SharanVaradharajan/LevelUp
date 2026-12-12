# LevelUp — Personal Growth & Goal Tracking Platform

> **Improve Yourself, One Day at a Time.**  
> *Small steps every day. Big achievements over time.*

## Architecture Overview

LevelUp is a full-stack monolithic web application running on **React + Vite + Tailwind CSS** for the frontend and **Node.js + Express + SQLite (`node:sqlite`)** for the backend REST API and relational database (`data/levelup.db`).

### Core Modules
1. **Authentication & Profile**: Registration, login, logout, BCrypt password hashing, JWT authentication, profile updates, and password changes with strict per-user data isolation.
2. **Dashboard**: Live summary cards (Active Goals, Completed Today, Today's Productivity, Current Streak), Weekly Productivity Recharts bar chart, Goal Progress overview, Today's & Upcoming activities, Daily Quote, and Recent Achievements.
3. **Goal Management**: Full CRUD, search/category/status filters, milestones CRUD, linked activities, remaining days, and automatic progress computation.
4. **Daily Activity Tracker**: Schedule and complete small daily activities linked to goals, prevent duplicate completions per scheduled occurrence, filter by date/category/status, and update streaks and XP automatically.
5. **Habit Tracker**: Daily, weekday, or custom-weekday schedules, 7-day interactive tracker, monthly calendar view, scheduled-day streak calculations, and encouraging missed-day indicators.
6. **Progress Analytics**: Date-range filters (`7d`, `14d`, `30d`, `90d`) with 5 live Recharts visualizations across activities, goals, and habits.
7. **Daily Journal**: 5 structured reflection prompts, mood ratings, date filter, and search.
8. **Focus Timer**: Pomodoro focus timer (`25m` / `5m` / `15m`) linked to goals/activities with completion audio chime and saved session history.
9. **Motivation & Rewards**: XP progression, levels, 8 unlockable achievement badges, and daily quotes.

## Database Schema

All 11 relational tables are defined in `database/schema.sql` and initialized automatically on server startup in `server/db.ts`:
- `users`, `goals`, `milestones`, `activities`, `activity_completions`, `habits`, `habit_completions`, `journal_entries`, `focus_sessions`, `achievements`, `user_achievements`.

## REST API Endpoints

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Goals & Milestones**: `GET/POST /api/goals`, `GET/PUT/DELETE /api/goals/:id`, `GET/POST /api/goals/:goalId/milestones`, `PUT/DELETE /api/milestones/:id`
- **Activities**: `GET/POST /api/activities`, `GET/PUT/DELETE /api/activities/:id`, `PATCH /api/activities/:id/complete`, `PATCH /api/activities/:id/pending`
- **Habits**: `GET/POST /api/habits`, `PUT/DELETE /api/habits/:id`, `POST /api/habits/:id/completions`, `GET /api/habits/:id/history`
- **Dashboard**: `GET /api/dashboard/summary`, `GET /api/dashboard/weekly-progress`, `GET /api/dashboard/goal-progress`, `GET /api/dashboard/today-activities`
- **Analytics**: `GET /api/analytics/daily`, `GET /api/analytics/weekly`, `GET /api/analytics/monthly`, `GET /api/analytics/goals`, `GET /api/analytics/habits`
- **Journal**: `GET/POST /api/journal`, `PUT/DELETE /api/journal/:id`
- **Focus Timer**: `GET/POST /api/focus-sessions`, `GET /api/focus-sessions/history`
- **Profile & Achievements**: `GET/PUT /api/users/profile`, `PUT /api/users/change-password`, `GET /api/achievements`

## Running Locally

```bash
npm install
npm run dev
```

The application serves both the REST API and React frontend at `http://localhost:3000`.
