# 🧠 QuizApp

A full-stack quiz platform. **Admins** build quizzes (single- or multiple-answer
questions, optional time limits), assign them to specific learners with optional
due dates, and follow results on a dashboard. **Learners** see only the quizzes
assigned to them, take them one question at a time, get a scored review with the
correct answers, and are notified about new assignments and deadlines.

The app name and an app-wide time zone are configurable from an admin Settings
page.

**Contents:** [Features](#features) · [Tech stack](#tech-stack) ·
[Quick start (Docker)](#quick-start-docker) · [Run locally](#run-locally-without-docker) ·
[Configuration](#configuration) · [Demo data](#demo-data) ·
[Using the app](#using-the-app) · [How it works](#how-it-works) ·
[Project structure](#project-structure) · [Database](#database) ·
[API reference](#api-reference) · [Testing](#testing) · [Scripts](#scripts) ·
[Known limitations](#known-limitations) · [Production notes](#production-notes)

---

## Features

### For learners

- **Dashboard**
  - **Summary cards:** assigned quizzes, how many are completed, what's left to do (with overdue count and the next quiz by due date), and your average best score.
  - **Activity calendar:** a heatmap of the days you took quizzes, with your due dates marked. Click a day to see its attempts and deadlines.
  - **Performance by topic:** average and best score per topic, a chart of your last 10 attempts (passed / below 50%), and a tip naming the quiz to practise in your weakest topic.
  - **Your best scores:** a podium of your top quizzes.
  - **Your quizzes:** grouped by topic, each showing its due state (*Due soon*, *Overdue*, *Completed*), best score, and a Start / Retake button.
- **Taking a quiz**: one question at a time, forward only; each answer is
  confirmed before moving on. Questions can have several correct answers
  (checkboxes). Timed quizzes show a countdown and submit automatically at 0:00.
- **Results**: score, % correct, and a colour-coded review of every question with
  the correct answers revealed. Retake at any time.
- **History**: every attempt with score, result bar, time taken and date.
- **Notifications**: bell with unread count plus a full Notifications page (see
  [Notifications](#notifications)).
- **Search** (top bar): filters the dashboard's quiz list by title, topic or
  description.

### For admins

- **Dashboard**
  - **Summary cards:** quizzes (published / draft), users (learners / admins, and how many learners have taken a quiz), attempts (with a 7-day chart), and average score (with the share of attempts that scored 50% or more).
  - **Calendar and charts:** an activity heatmap across all learners (with the days quizzes were created), performance by topic for every topic, and a **top scorers** podium plus a ranked list.
  - **Recent activity and quiz table:** a feed of the latest attempts, and a table of all quizzes with Edit / Assign actions.
- **Quiz editor**: title, topic, description, time limit (minutes, 0 = none),
  published/draft, questions with 2+ options and one or more correct answers.
  Validation runs in the browser and again on the server.
- **Assignments**: choose exactly which users can see each quiz, with an optional
  **due date per learner** (or one date applied to everyone selected). Dates are
  entered in the app's time zone.
- **Users**: create users or admins, edit username / email / role, reset passwords.
- **Settings**: rename the app, and set one time zone for everyone using a
  searchable picker (type a city, region or offset such as `+9`).
- **Notifications** when a learner completes a quiz (with score, and whether it
  was late) or misses a deadline.

### Platform

- JWT authentication with two roles, `admin` and `user`; role checks on every
  admin endpoint and page.
- The answer key (`is_correct`) is never sent to learners.
- Learners can only see, start or submit quizzes that are **published and
  assigned to them**. This is enforced by the API, not just hidden in the UI.
- Time limits are enforced by the server, not only by the countdown.
- Every date and time is displayed in the app-wide time zone (or each viewer's
  local zone if none is set).
- Responsive layout: sidebar on desktop, top navigation on phones.

## Tech stack

| Layer | Tools |
|-------|-------|
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 3, React Router 6, Redux Toolkit |
| Backend | Node.js, Express 4, PostgreSQL (`pg`), JWT (`jsonwebtoken`), `bcryptjs` |
| Tests | Jest 29 · backend: supertest against a real test database · frontend: React Testing Library + jsdom |
| Deployment | Docker Compose: PostgreSQL 16, Node API, nginx serving the built frontend |

## Quick start (Docker)

Requires **Docker Desktop** (running). From the project root:

```bash
docker compose up --build
```

Then open **http://localhost:8080** and sign in with a
[demo account](#demo-data).

Three containers start on one network. On every boot the backend applies the
schema (safe to re-run) and seeds the demo data if it's missing. nginx proxies
`/api` to the backend, so no CORS setup or `.env` file is needed.

| Service  | Build / image          | Host port | Notes |
|----------|------------------------|-----------|-------|
| frontend | `./frontend` → nginx   | 8080 → 80 | built bundle + `/api` proxy |
| backend  | `./backend` (Node 22)  | 4000      | API + reminder scheduler |
| db       | `postgres:16-alpine`   | 5432      | data in the `pgdata` volume |

Stop with `docker compose down`, or `docker compose down -v` to also delete the
database volume.

## Run locally (without Docker)

**Prerequisites:** Node.js 18+ and a running PostgreSQL server.

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env     # set DATABASE_URL to your PostgreSQL credentials
npm run db:setup         # creates the database (if missing) and applies the schema
npm run db:seed          # demo accounts + sample quizzes
npm run dev              # API on http://localhost:4000 (restarts on file changes)
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env     # VITE_API_URL=http://localhost:4000
npm run dev              # app on http://localhost:5173
```

Open **http://localhost:5173**.

> After pulling new changes, run `npm run db:setup` again. It only adds what's
> missing (new tables and columns) and never deletes data.

## Configuration

### `backend/.env`

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/quizapp` | PostgreSQL connection string |
| `JWT_SECRET` | `dev-secret-change-me` | Secret used to sign login tokens (valid 7 days). **Change it in production.** |
| `PORT` | `4000` | API port |
| `CORS_ORIGIN` | `http://localhost:5173` | Origin allowed to call the API from a browser |
| `TEST_DATABASE_URL` | derived | Optional: database for the test suite (name must end in `_test`) |

### `frontend/.env`

| Variable | Default | Purpose |
|----------|---------|---------|
| `VITE_API_URL` | `http://localhost:4000` | API base URL, baked in at build time. Empty = same origin (used by Docker/nginx). |

### In-app settings (admin → Settings)

| Setting | Default | Effect |
|---------|---------|--------|
| App name | `QuizApp` | Sidebar, top bar ("Welcome to …"), login page and browser tab. 1–40 characters. |
| Time zone | not set | All dates, times, calendars and due-date inputs use this zone. When not set, each viewer sees their own local time. |

## Demo data

`npm run db:seed` (and the Docker backend on startup) creates:

| Role  | Username | Password   |
|-------|----------|------------|
| Admin | `admin`  | `admin123` |
| User  | `user`   | `user123`  |

It also creates three sample quizzes assigned to `user`, if the database has no
quizzes yet: **Programming Basics** (Programming, 1-minute timer,
multiple-answer questions), **World Geography** and **Color Theory**.

> ⚠️ Seeding always resets the `admin` account to password `admin123` and role
> admin. The Docker backend seeds on **every start**, so in Docker a changed
> admin password lasts only until the next restart. The `user` account and all
> other data are left alone.

Anyone can register from the login page. Self-registered accounts are always
regular users; admins create other admins on the Users page.

## Using the app

**As an admin**

1. **Quizzes → + New quiz**: add a title, topic, optional time limit, questions and
   options. Tick **Correct?** on every right answer. Leave *Published* on to make
   it visible to assignees, or off to keep it as a draft.
2. **Assign**: tick learners and optionally give each a due date (or set one date
   and **Apply** it to everyone selected). Past dates are flagged. Saving notifies
   each affected learner.
3. Follow progress on the **Dashboard**. Click any calendar day to see who took
   what. The bell tells you when learners finish quizzes or miss deadlines.
4. **Users** to add or edit accounts; **Settings** for the app name and time zone.

**As a learner**

1. The **Dashboard** lists your quizzes, and red and amber cards show what's overdue or due soon. The bell shows new assignments and reminders.
2. **Start** a quiz, answer each question and **Confirm**. When all are answered, press **Submit quiz** to see your score and review the answers.
3. **Retake** any quiz. **History** lists every attempt.

## How it works

### Grading

Each question is **all-or-nothing**: it counts as correct only if the set of
options selected is exactly the set marked correct. The same rule covers
single- and multiple-answer questions. Every submission is stored as an attempt.
Scores shown as percentages round to whole numbers; **50% or more** counts as
passed.

### Timed quizzes

Opening a quiz calls `POST /api/quizzes/:id/start`, which records the start time
on the server. The browser shows a countdown and submits automatically at 0:00.
The server rejects a timed submission with no start record, or one that arrives
more than **time limit + 10 seconds** after the start. Retaking resets the clock.

### Assignments and due dates

- A learner sees a quiz only while it is **published** and **assigned** to them.
- Each assignment can carry its own `due_at`. The assignment is "done" when the
  learner has an attempt **since it was assigned**, so an attempt made before a
  quiz was re-assigned doesn't count.
- Saving the assign page writes only the differences: new assignees are added,
  removed ones deleted, changed due dates updated. Existing assignees keep their
  original assignment time.

### Notifications

Delivered in the app: a bell in the top bar, and the **Notifications** page.

- **Bell:** refreshes every 30 seconds and whenever the tab regains focus. Its dropdown shows the latest 8.
- **Notifications page:** filter All / Unread, mark one or all as read, dismiss, and load older ones 20 at a time.
- **Opening a notification** marks it read and goes to the related quiz or page.

| Recipient | When | Type |
|-----------|------|------|
| Learner | A quiz is assigned to them (or a draft they're assigned to is published) | `assigned` |
| Learner | Due within the next 24 hours and not taken yet | `due_soon` |
| Learner | The due date has passed and it hasn't been taken | `overdue` |
| Learner | Their due date is changed or removed | `due_changed` |
| Learner | They're unassigned from a published quiz | `unassigned` |
| Learner | A published quiz assigned to them is deleted | `quiz_deleted` |
| Learner | They score under 50% (suggests a retake) | `low_score` |
| Every admin | A learner submits a quiz (score, and whether it was late) | `admin_completed` |
| Every admin | A learner misses a deadline (one per learner per quiz) | `admin_overdue` |

Details:

- **Drafts are silent.** Assigning, unassigning or deleting a draft sends
  nothing; learners are notified when it's published.
- **Reminders** (`due_soon`, `overdue`, `admin_overdue`) come from a sweep that
  runs when the API starts and then every minute. Each reminder is keyed by quiz,
  learner and due date, so it's sent **once**, however often the sweep runs.
  Moving a deadline allows a fresh reminder for the new date.
- **Submitting a quiz** marks that quiz's pending reminders as read.
- Notification text (including dates) is written by the frontend from structured
  data, so it always follows the current time zone setting.

### Time zones

- **Where it's set:** the app-wide zone lives in the database. When none is set,
  each browser uses its own zone.
- **What follows it:** every date and time on screen, the calendar's "today"
  and day boundaries, the 7-day charts, and the due-date inputs on the assign page.
- **How it's stored:** due dates you enter are converted to UTC before saving,
  including across daylight-saving changes.

### Security

- Passwords are hashed with bcrypt. Login tokens are signed JWTs, valid for 7 days
  and stored in `localStorage`. A `401` response clears the stored token.
- Admin-only endpoints check the role on every request. The frontend also hides
  admin pages from learners.
- The answer key is stripped from quizzes sent to learners and only revealed in
  the results of their own submission.
- Users can only read, mark or dismiss their **own** notifications.

## Project structure

```
backend/
  src/
    app.js                  Express app and route wiring (no side effects; imported by tests)
    index.js                Starts the server and the reminder scheduler
    db.js                   pg pool, query() and withTransaction()
    auth.js                 JWT sign/verify, authRequired and adminOnly middleware
    notifications.js        notify(), notifyAdmins() and the due-date reminder sweep
    utils.js                asyncHandler, parseIntId
    schema.sql              Database schema (idempotent)
    setup-db.js             Creates the database if missing, applies schema.sql
    seed.js                 Demo accounts + sample quizzes
    routes/
      authRoutes.js         register, login, me
      quizRoutes.js         quiz CRUD, start/submit and grading, assignments
      attemptRoutes.js      attempt history
      userRoutes.js         list / create / update users
      settingsRoutes.js     app name + time zone
      notificationRoutes.js list / read / read-all / dismiss
  tests/                    Jest + supertest API tests (see Testing)

frontend/
  src/
    main.tsx                Entry: loads the session and settings, renders <App>
    App.tsx                 Routes, sign-in guard, admin-only guard, document title
    api.ts                  fetch wrapper, token storage, ApiError
    store.ts                Redux store (setupStore() is also used by tests)
    hooks.ts                Typed useAppDispatch / useAppSelector
    auth.tsx                useAuth() hook
    time.ts                 Time-zone helpers: formatting, calendar days, datetime inputs
    notificationContent.ts  Turns a notification into title / message / link / icon
    types.ts                Shared TypeScript types
    features/
      auth/authSlice.ts
      settings/settingsSlice.ts
      notifications/notificationsSlice.ts
    components/
      Layout.tsx            Sidebar, top bar, search, bell, logout
      DashboardWidgets.tsx  Stat cards, calendar, topic charts, podium, activity list
      NotificationBell.tsx  Bell, badge, dropdown, polling
      NotificationItem.tsx  One notification row (bell and page)
      TimeZonePicker.tsx    Searchable time zone combobox
      icons.tsx             Inline SVG icons
    pages/
      LoginPage.tsx         Sign in / register
      DashboardPage.tsx     Learner and admin dashboards
      TakeQuizPage.tsx      Question flow, countdown, results review
      HistoryPage.tsx       My attempts
      NotificationsPage.tsx All notifications
      AdminQuizzesPage.tsx  Quiz list with assign / edit / delete
      QuizEditorPage.tsx    Create / edit a quiz
      AssignQuizPage.tsx    Assignees and due dates
      AdminUsersPage.tsx    Create / edit users
      SettingsPage.tsx      App name and time zone
    test/                   Test helpers: fake API, render helper, setup
```

## Database

Created by `schema.sql`. Every statement is `IF NOT EXISTS`, so re-running it is
safe.

| Table | Contents |
|-------|----------|
| `users` | username (unique), email (unique, optional), bcrypt hash, role `admin`/`user` |
| `quizzes` | title, description, topic (default `General`), `time_limit_seconds` (0 = none), `is_published`, creator |
| `questions` | quiz, text, position |
| `options` | question, text, `is_correct`, position |
| `quiz_assignments` | quiz + user (primary key), `assigned_at`, optional `due_at` |
| `attempts` | quiz, user, score, total, `time_taken_seconds`, created time |
| `quiz_sessions` | quiz + user → `started_at`, used to enforce time limits |
| `notifications` | recipient, type, quiz (nullable), JSON `data`, `read_at`, `dedupe_key` (unique per user) |
| `app_settings` | key/value: `app_name`, `time_zone` |

Deleting a quiz deletes its questions, options, assignments, sessions **and
attempts**. Notifications about it are kept, with the quiz reference cleared.

## API reference

All endpoints are under `/api` and exchange JSON. Authenticated requests send
`Authorization: Bearer <token>`. Errors look like `{ "error": "message" }` with
status 400 (invalid input), 401 (not signed in or bad token), 403 (not an admin),
404 (not found or not visible to you) or 409 (username or email taken).

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET    | `/health` | public | `{ ok: true }` |
| POST   | `/auth/register` | public | `{ username, email?, password }` → `{ token, user }`. Always role `user`; password ≥ 6 characters |
| POST   | `/auth/login` | public | `{ username, password }` → `{ token, user }` |
| GET    | `/auth/me` | auth | Current user |
| GET    | `/quizzes` | auth | Admins: all quizzes with question and assignee counts. Learners: their published, assigned quizzes with `assigned_at` and `due_at` |
| GET    | `/quizzes/:id` | auth | Full quiz; `is_correct` only for admins |
| POST   | `/quizzes` | admin | Create: `{ title, description?, topic?, time_limit_seconds?, is_published?, questions: [{ text, options: [{ text, is_correct }] }] }` |
| PUT    | `/quizzes/:id` | admin | Replace a quiz's contents (same body). Publishing a draft notifies its assignees |
| DELETE | `/quizzes/:id` | admin | Delete a quiz and its attempts; notifies assignees if it was published |
| POST   | `/quizzes/:id/start` | auth | Start (or restart) the attempt clock |
| POST   | `/quizzes/:id/submit` | auth | `{ answers: { [questionId]: optionId[] } }` → `{ score, total, results[] }` |
| GET    | `/quizzes/:id/assignments` | admin | `{ userIds, assignments: [{ userId, dueAt }] }` |
| PUT    | `/quizzes/:id/assignments` | admin | Replace assignees: `{ assignments: [{ userId, dueAt: ISO \| null }] }` (legacy `{ userIds }` also accepted) |
| GET    | `/attempts/me` | auth | My attempts, newest first |
| GET    | `/attempts` | admin | Everyone's attempts, with usernames |
| GET    | `/users` | admin | All users (learners first) |
| POST   | `/users` | admin | Create `{ username, email?, password, role }` |
| PUT    | `/users/:id` | admin | Update `{ username, email?, role, password? }` (password only changes if given) |
| GET    | `/notifications` | auth | `?limit=1–50&before=<id>&unread=1` → `{ notifications, hasMore, unreadCount }` |
| POST   | `/notifications/:id/read` | auth | Mark one read |
| POST   | `/notifications/read-all` | auth | Mark all read |
| DELETE | `/notifications/:id` | auth | Dismiss |
| GET    | `/settings` | public | `{ settings: { appName, timeZone } }` |
| PUT    | `/settings` | admin | `{ appName?, timeZone? }`. `timeZone` is an IANA name (e.g. `America/Mexico_City`) or `null`. Invalid input saves nothing |

## Testing

Both halves use **Jest**: about 260 tests in total.

### Backend

```bash
cd backend
npm test                # all API tests
npm run test:coverage   # coverage report in backend/coverage/
```

- The tests call the real Express app through supertest, against a **real
  PostgreSQL database named `<your db>_test`** (e.g. `quizapp_test`). It is
  created and migrated automatically and emptied before every test. The suite
  refuses to run against any database whose name doesn't end in `_test`, so
  your data is never touched.
- PostgreSQL must be running. Set `TEST_DATABASE_URL` to use a different test
  database.
- Covered: registration and login (including forged and expired tokens), user
  management, quiz CRUD and every validation rule, answer-key hiding, visibility
  rules, grading (including multi-answer), time limits and grace, assignments
  and due dates, attempts, settings, every notification rule, and the reminder
  sweep.

### Frontend

```bash
cd frontend
npm test                 # all UI tests
npm run test:watch       # re-run on save
npm run test:coverage    # coverage report in frontend/coverage/
npm run typecheck:test   # type-check the test files
```

- The tests run in jsdom with React Testing Library. The API is replaced by an
  in-memory fake (`src/test/mockApi.ts`), so no server is needed.
- The browser zone is fixed to UTC; time-zone behaviour is tested with explicit
  zones, including daylight-saving changes.
- Covered: every page and dashboard widget, routing and role guards, the Redux
  slices, the API client, the notification bell and page, the time zone picker,
  time helpers, and the quiz countdown.

## Scripts

| Where | Command | What it does |
|-------|---------|--------------|
| backend | `npm run dev` | API with auto-restart |
| backend | `npm start` | API (production) |
| backend | `npm run db:setup` | Create database if missing and apply schema |
| backend | `npm run db:seed` | Demo accounts and sample quizzes |
| backend | `npm run db:reset` | `db:setup` then `db:seed`. Keeps existing data, but resets the `admin` password |
| backend | `npm test` / `npm run test:coverage` | API tests |
| frontend | `npm run dev` | Vite dev server |
| frontend | `npm run build` | Type-check and build to `dist/` |
| frontend | `npm run preview` | Serve the built app |
| frontend | `npm run typecheck` / `npm run typecheck:test` | Type-check the app / the tests |
| frontend | `npm test` / `npm run test:watch` / `npm run test:coverage` | UI tests |

## Known limitations

- **History shows only your own attempts, even for admins.** Admins see everyone's
  activity on the dashboard (calendar, recent activity, top scorers). The
  "completed a quiz" notification links to History.
- **Deleting a quiz also deletes its attempts**, so they disappear from dashboards
  and history.
- **Notifications are in-app only** (no email). The bell refreshes every 30
  seconds, so a new notification can take up to half a minute to appear.
- **Users can be created and edited but not deleted** from the UI or API.
- The reminder sweep runs inside the API process. Running several API instances
  is safe (duplicates are prevented by the database) but redundant.

## Production notes

- Set a long random `JWT_SECRET` and restrict `CORS_ORIGIN` to your domain.
- Don't run the seed in production. It resets `admin` to `admin123`. In
  `docker-compose.yml`, drop `node src/seed.js` from the backend `command` once
  you've created your own admin.
- Serve the built frontend (`npm run build`) behind a reverse proxy, as the Docker
  setup does with nginx.
- Use a dedicated PostgreSQL user for the app, and back up the database. Attempts
  and notifications live only there.
- `.env` files are gitignored; only the `.env.example` files are committed.
