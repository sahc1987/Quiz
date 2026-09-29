import { query } from '../src/db.js';
import { api, assign, bearer, closeDb, createCast, createQuiz, resetDb } from './helpers.js';

let cast;
let quiz;
beforeEach(async () => {
  await resetDb();
  cast = await createCast();
  quiz = await createQuiz(cast.admin.token);
});
afterAll(closeDb);

const get = () => api().get(`/api/quizzes/${quiz.id}/assignments`).set(bearer(cast.admin.token));

test('assigns learners with optional due dates', async () => {
  const due = '2030-03-01T09:30:00.000Z';
  const res = await assign(cast.admin.token, quiz.id, [
    { userId: cast.ana.user.id, dueAt: due },
    { userId: cast.ben.user.id, dueAt: null },
  ]);
  expect(res.userIds).toEqual([cast.ana.user.id, cast.ben.user.id]);

  const stored = (await get()).body;
  expect(stored.userIds.sort()).toEqual([cast.ana.user.id, cast.ben.user.id].sort());
  const byUser = Object.fromEntries(stored.assignments.map((a) => [a.userId, a.dueAt]));
  expect(new Date(byUser[cast.ana.user.id]).toISOString()).toBe(due);
  expect(byUser[cast.ben.user.id]).toBeNull();
});

test('accepts the legacy { userIds } body', async () => {
  const res = await api()
    .put(`/api/quizzes/${quiz.id}/assignments`)
    .set(bearer(cast.admin.token))
    .send({ userIds: [cast.ana.user.id, cast.ana.user.id, 'x'] });
  expect(res.status).toBe(200);
  expect(res.body.userIds).toEqual([cast.ana.user.id]);
});

test('replacing the list removes, adds and re-dates only what changed', async () => {
  await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }, { userId: cast.ben.user.id }]);
  const { rows: before } = await query('SELECT user_id, assigned_at FROM quiz_assignments WHERE user_id = $1', [cast.ana.user.id]);

  await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: '2030-01-01T00:00:00Z' }]);
  const stored = (await get()).body.assignments;
  expect(stored.map((a) => a.userId)).toEqual([cast.ana.user.id]);

  // ana was kept, so her assigned_at is unchanged (reminders depend on it)
  const { rows: after } = await query('SELECT assigned_at FROM quiz_assignments WHERE user_id = $1', [cast.ana.user.id]);
  expect(after[0].assigned_at.getTime()).toBe(before[0].assigned_at.getTime());
});

test('unknown user ids are ignored', async () => {
  const res = await assign(cast.admin.token, quiz.id, [{ userId: 999 }, { userId: cast.ana.user.id }]);
  expect(res.userIds).toEqual([cast.ana.user.id]);
});

test('an invalid due date is rejected and nothing is saved', async () => {
  const res = await api()
    .put(`/api/quizzes/${quiz.id}/assignments`)
    .set(bearer(cast.admin.token))
    .send({ assignments: [{ userId: cast.ana.user.id, dueAt: 'next tuesday' }] });
  expect(res.status).toBe(400);
  expect((await get()).body.assignments).toEqual([]);
});

test('empty list unassigns everyone', async () => {
  await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }]);
  await assign(cast.admin.token, quiz.id, []);
  expect((await get()).body.assignments).toEqual([]);
});

test('404 for a missing quiz; admin-only', async () => {
  const missing = await api().put('/api/quizzes/999/assignments').set(bearer(cast.admin.token)).send({ assignments: [] });
  expect(missing.status).toBe(404);
  expect((await api().get('/api/quizzes/abc/assignments').set(bearer(cast.admin.token))).status).toBe(404);
  expect((await api().get(`/api/quizzes/${quiz.id}/assignments`).set(bearer(cast.ana.token))).status).toBe(403);
  const put = await api().put(`/api/quizzes/${quiz.id}/assignments`).set(bearer(cast.ana.token)).send({ assignments: [] });
  expect(put.status).toBe(403);
});
