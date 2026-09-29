import { api, assign, bearer, closeDb, correctAnswers, createCast, createQuiz, resetDb, submit } from './helpers.js';

let cast;
beforeEach(async () => {
  await resetDb();
  cast = await createCast();
  const quiz = await createQuiz(cast.admin.token, { title: 'Capitals', topic: 'Geography' });
  await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }, { userId: cast.ben.user.id }]);
  await submit(cast.ana.token, quiz.id, correctAnswers(quiz));
  await submit(cast.ana.token, quiz.id, {});
  await submit(cast.ben.token, quiz.id, correctAnswers(quiz));
});
afterAll(closeDb);

test('GET /api/attempts/me returns only my attempts, newest first, with topic', async () => {
  const res = await api().get('/api/attempts/me').set(bearer(cast.ana.token));
  expect(res.status).toBe(200);
  expect(res.body.attempts.map((a) => a.score)).toEqual([0, 2]);
  expect(res.body.attempts[0]).toMatchObject({ quiz_title: 'Capitals', quiz_topic: 'Geography', total: 2 });
  expect(res.body.attempts[0]).toHaveProperty('time_taken_seconds');
});

test('GET /api/attempts gives admins everyone’s attempts with usernames', async () => {
  const res = await api().get('/api/attempts').set(bearer(cast.admin.token));
  expect(res.body.attempts).toHaveLength(3);
  expect(res.body.attempts.map((a) => a.username).sort()).toEqual(['ana', 'ana', 'ben']);
  expect(res.body.attempts[0]).toHaveProperty('quiz_topic', 'Geography');
});

test('GET /api/attempts is admin-only', async () => {
  expect((await api().get('/api/attempts').set(bearer(cast.ana.token))).status).toBe(403);
  expect((await api().get('/api/attempts/me')).status).toBe(401);
});
