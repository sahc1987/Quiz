import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db.js';
import { signToken } from '../src/auth.js';

export const app = createApp();
export const api = () => request(app);
export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

/** Empty every table and reset ids, so each test starts from nothing. */
export async function resetDb() {
  await query(`TRUNCATE notifications, quiz_sessions, attempts, quiz_assignments,
               options, questions, quizzes, app_settings, users
               RESTART IDENTITY CASCADE`);
}

export async function closeDb() {
  await pool.end();
}

/** Insert a user directly and return it with a signed token. */
export async function createUser({ username, password = 'secret123', role = 'user', email = null } = {}) {
  const hash = await bcrypt.hash(password, 4); // low cost keeps tests fast
  const { rows } = await query(
    `INSERT INTO users (username, email, password_hash, role)
     VALUES ($1, $2, $3, $4) RETURNING id, username, email, role`,
    [username, email, hash, role]
  );
  return { user: rows[0], token: signToken(rows[0]), password };
}

/** An admin plus two learners — the cast most tests need. */
export async function createCast() {
  const admin = await createUser({ username: 'admin', role: 'admin' });
  const ana = await createUser({ username: 'ana' });
  const ben = await createUser({ username: 'ben' });
  return { admin, ana, ben };
}

export function sampleQuiz(overrides = {}) {
  return {
    title: 'Capitals',
    description: 'World capitals',
    topic: 'Geography',
    time_limit_seconds: 0,
    is_published: true,
    questions: [
      {
        text: 'Capital of France?',
        options: [
          { text: 'Paris', is_correct: true },
          { text: 'Rome', is_correct: false },
        ],
      },
      {
        text: 'Which are in Europe?',
        options: [
          { text: 'Spain', is_correct: true },
          { text: 'Italy', is_correct: true },
          { text: 'Peru', is_correct: false },
        ],
      },
    ],
    ...overrides,
  };
}

export async function createQuiz(adminToken, overrides = {}) {
  const res = await api().post('/api/quizzes').set(bearer(adminToken)).send(sampleQuiz(overrides));
  if (res.status !== 201) throw new Error(`createQuiz failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.quiz;
}

export async function assign(adminToken, quizId, assignments) {
  const res = await api()
    .put(`/api/quizzes/${quizId}/assignments`)
    .set(bearer(adminToken))
    .send({ assignments });
  if (res.status !== 200) throw new Error(`assign failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Option ids by text, taken from the admin view of a quiz. */
export function optionIds(quiz) {
  const ids = {};
  for (const q of quiz.questions) for (const o of q.options) ids[o.text] = o.id;
  return ids;
}

/** Answers that get every question right (from the admin view). */
export function correctAnswers(quiz) {
  return Object.fromEntries(
    quiz.questions.map((q) => [q.id, q.options.filter((o) => o.is_correct).map((o) => o.id)])
  );
}

export async function start(token, quizId) {
  return api().post(`/api/quizzes/${quizId}/start`).set(bearer(token));
}

export async function submit(token, quizId, answers) {
  await start(token, quizId);
  return api().post(`/api/quizzes/${quizId}/submit`).set(bearer(token)).send({ answers });
}

export async function notificationsOf(token) {
  const res = await api().get('/api/notifications?limit=50').set(bearer(token));
  return res.body.notifications;
}
