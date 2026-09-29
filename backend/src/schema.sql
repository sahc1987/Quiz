-- Quiz app schema

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50)  UNIQUE NOT NULL,
  email         VARCHAR(255) UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'user'
                CHECK (role IN ('admin', 'user')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quizzes (
  id           SERIAL PRIMARY KEY,
  title        VARCHAR(255) NOT NULL,
  description  TEXT,
  topic        VARCHAR(100) NOT NULL DEFAULT 'General',
  time_limit_seconds INTEGER NOT NULL DEFAULT 0, -- 0 = no time limit
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Migrations for databases created before these columns existed.
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS topic VARCHAR(100) NOT NULL DEFAULT 'General';
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS time_limit_seconds INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS questions (
  id       SERIAL PRIMARY KEY,
  quiz_id  INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  text     TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS options (
  id          SERIAL PRIMARY KEY,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  text        TEXT NOT NULL,
  is_correct  BOOLEAN NOT NULL DEFAULT false,
  position    INTEGER NOT NULL DEFAULT 0
);

-- Which users a quiz is assigned to. A user only sees quizzes assigned to them.
CREATE TABLE IF NOT EXISTS quiz_assignments (
  quiz_id     INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (quiz_id, user_id)
);

CREATE TABLE IF NOT EXISTS attempts (
  id         SERIAL PRIMARY KEY,
  quiz_id    INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score      INTEGER NOT NULL,
  total      INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Records the moment a user begins a timed quiz so the backend can enforce
-- the time limit server-side and store accurate time_taken_seconds.
-- ON CONFLICT DO UPDATE resets the clock on every retake.
CREATE TABLE IF NOT EXISTS quiz_sessions (
  quiz_id    INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id)   ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (quiz_id, user_id)
);

-- How long the user actually spent on this attempt (seconds).
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS time_taken_seconds INTEGER;

CREATE INDEX IF NOT EXISTS idx_quizzes_topic    ON quizzes(topic);
CREATE INDEX IF NOT EXISTS idx_questions_quiz   ON questions(quiz_id);
CREATE INDEX IF NOT EXISTS idx_options_question ON options(question_id);
CREATE INDEX IF NOT EXISTS idx_assignments_user ON quiz_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_user    ON attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_quiz    ON attempts(quiz_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user    ON quiz_sessions(user_id);

-- App-wide settings as key/value pairs (e.g. app_name, time_zone). Keys that
-- are missing fall back to defaults in routes/settingsRoutes.js.
CREATE TABLE IF NOT EXISTS app_settings (
  key        VARCHAR(50) PRIMARY KEY,
  value      TEXT        NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Optional per-learner deadline for an assignment.
ALTER TABLE quiz_assignments ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ;

-- In-app notifications. `data` holds what the client needs to render the
-- message (quiz title, due date, score, ...) so dates show in the app's zone.
-- dedupe_key makes scheduled reminders idempotent; NULL keys never conflict.
CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       VARCHAR(30) NOT NULL,
  quiz_id    INTEGER REFERENCES quizzes(id) ON DELETE SET NULL,
  data       JSONB NOT NULL DEFAULT '{}',
  dedupe_key TEXT,
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);
