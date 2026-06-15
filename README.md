# 🧠 QuizApp

A full-stack quiz application. Admins configure quizzes and questions (with
**multiple correct answers** per question); users log in, take quizzes, and see
their results and history. Authentication uses JWT with two roles: **admin** and
**user**.

## Tech Stack

- **Frontend:** React + TypeScript (Vite) + Tailwind CSS + React Router +
  Redux Toolkit (global auth state)
- **Backend:** Node.js + Express + PostgreSQL (`pg`)
- **Auth:** JWT (`jsonwebtoken`) + bcrypt password hashing, role-based access

## Features

- 🔐 **Login / Register** with roles — `admin` and `user`
- 📝 **Admin question builder** — create/edit quizzes, add questions and options,
  mark one *or many* correct answers per question, publish/unpublish
- ✅ **Multiple-answer questions** — checkbox questions graded as all-or-nothing
  (the selected set must exactly match the correct set)
- 🎯 **Per-user assignment** — admins assign each quiz to specific users; a user
  only sees and can take the quizzes assigned to them (enforced server-side)
- ⏱️ **Timed quizzes** — admins set an optional per-quiz time limit; a countdown
  starts when the quiz opens and auto-submits when it reaches zero
- 🗂️ **Topics** — every quiz has a topic; the home page groups quizzes by topic
  (sorted alphabetically) and the admin list is ordered by topic
- 🎯 **Take quizzes** — users answer and submit, then see a scored, color-coded
  review with the correct answers revealed
- 📊 **History** — every attempt is stored; users see their own, admins see all
- 🚫 **Answer key protection** — the `is_correct` flag is never sent to non-admins

## Project Structure

```
backend/
  src/
    index.js              # Express app + route wiring
    db.js                 # pg pool + transaction helper
    auth.js               # JWT sign/verify, authRequired & adminOnly middleware
    schema.sql            # database schema
    setup-db.js           # creates the DB + applies schema
    seed.js               # seeds admin/user + a sample quiz
    routes/
      authRoutes.js       # register, login, me
      quizRoutes.js       # quiz CRUD + submit/grading
      attemptRoutes.js    # attempt history
frontend/
  src/
    api.ts                # fetch wrapper + token storage
    store.ts              # Redux Toolkit store
    hooks.ts              # typed useAppDispatch / useAppSelector
    features/auth/authSlice.ts  # auth slice: login/register/bootstrap thunks
    auth.tsx              # useAuth() hook backed by the Redux store
    App.tsx               # routes + role-based guards
    types.ts              # shared TypeScript types
    components/Layout.tsx  # header/nav shell
    pages/
      LoginPage.tsx
      DashboardPage.tsx   # user home: assigned quizzes + results
      TakeQuizPage.tsx
      HistoryPage.tsx
      AdminQuizzesPage.tsx
      QuizEditorPage.tsx  # the question builder
      AssignQuizPage.tsx  # assign a quiz to specific users
```

## Run with Docker (easiest)

Requires **Docker Desktop** (running). From the project root:

```bash
docker compose up --build
```

This starts three containers — PostgreSQL, the backend API, and the frontend
(served by nginx) — on one network. The backend automatically creates the
schema and seeds the demo data on first boot. Then open:

- **App:** http://localhost:8080
- **API:** http://localhost:4000

nginx proxies `/api` to the backend, so there's no CORS setup and no `.env`
needed. To stop and remove everything (including the database volume):

```bash
docker compose down -v
```

| Service  | Image / build      | Host port |
|----------|--------------------|-----------|
| frontend | `./frontend` (nginx) | 8080 → 80 |
| backend  | `./backend` (node)   | 4000      |
| db       | `postgres:16-alpine` | 5432      |

## Run locally (without Docker)

### Prerequisites

- Node.js 18+ and a running **PostgreSQL** server.

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env          # then edit DATABASE_URL with your PG credentials
npm run db:setup              # creates the "quizapp" database + tables
npm run db:seed               # creates demo accounts + a sample quiz
npm run dev                  # API on http://localhost:4000
```

Configure `backend/.env`:

```env
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/quizapp
JWT_SECRET=change-me-to-a-long-random-secret
PORT=4000
CORS_ORIGIN=http://localhost:5173
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env          # VITE_API_URL defaults to http://localhost:4000
npm run dev                  # app on http://localhost:5173
```

Open **http://localhost:5173**.

## Demo Accounts (after `npm run db:seed`)

| Role  | Username | Password   |
|-------|----------|------------|
| Admin | `admin`  | `admin123` |
| User  | `user`   | `user123`  |

> New sign-ups via the Register form are always created as regular **users**.
> Admins are seeded (or you can promote a user directly in the database).

## How Grading Works

Each question is graded all-or-nothing: a question counts as correct only when
the set of options the user selected is exactly equal to the set of options the
admin marked correct. This naturally supports both single-answer and
multiple-answer questions.

## API Overview

| Method | Endpoint                  | Access | Description                    |
|--------|---------------------------|--------|--------------------------------|
| POST   | `/api/auth/register`      | public | Register a new user            |
| POST   | `/api/auth/login`         | public | Log in, returns JWT            |
| GET    | `/api/auth/me`            | auth   | Current user                   |
| GET    | `/api/quizzes`            | auth   | List quizzes                   |
| GET    | `/api/quizzes/:id`        | auth   | Quiz detail (no answer key for users) |
| POST   | `/api/quizzes`            | admin  | Create a quiz                  |
| PUT    | `/api/quizzes/:id`        | admin  | Update a quiz                  |
| DELETE | `/api/quizzes/:id`        | admin  | Delete a quiz                  |
| GET    | `/api/quizzes/:id/assignments` | admin | User ids assigned to a quiz |
| PUT    | `/api/quizzes/:id/assignments` | admin | Replace a quiz's assignees  |
| POST   | `/api/quizzes/:id/submit` | auth   | Submit answers, get score      |
| GET    | `/api/users`              | admin  | List users (for assignment)    |
| GET    | `/api/attempts/me`        | auth   | My attempt history             |
| GET    | `/api/attempts`           | admin  | All attempts                   |

## Notes

- `.env` files are gitignored; only `.env.example` is committed.
- For production: set a strong `JWT_SECRET`, restrict `CORS_ORIGIN`, serve the
  built frontend (`npm run build`) behind a reverse proxy, and run PostgreSQL
  with a dedicated app user.
