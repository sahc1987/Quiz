import { api, assign, bearer, closeDb, createCast, createQuiz, resetDb, sampleQuiz } from './helpers.js';

let cast;
beforeEach(async () => {
  await resetDb();
  cast = await createCast();
});
afterAll(closeDb);

describe('POST /api/quizzes', () => {
  test('creates a quiz with nested questions and options in order', async () => {
    const quiz = await createQuiz(cast.admin.token);
    expect(quiz).toMatchObject({ title: 'Capitals', topic: 'Geography', is_published: true, created_by: cast.admin.user.id });
    expect(quiz.questions.map((q) => q.text)).toEqual(['Capital of France?', 'Which are in Europe?']);
    expect(quiz.questions[1].options.map((o) => [o.text, o.is_correct])).toEqual([
      ['Spain', true],
      ['Italy', true],
      ['Peru', false],
    ]);
  });

  test('trims text, defaults the topic and cleans the time limit', async () => {
    const quiz = await createQuiz(cast.admin.token, { title: '  Spaced  ', topic: '   ', time_limit_seconds: -5 });
    expect(quiz.title).toBe('Spaced');
    expect(quiz.topic).toBe('General');
    expect(quiz.time_limit_seconds).toBe(0);
    const timed = await createQuiz(cast.admin.token, { time_limit_seconds: 90.7 });
    expect(timed.time_limit_seconds).toBe(90);
  });

  test.each([
    [{ title: '' }, 'title is required'],
    [{ questions: [] }, 'At least one question is required'],
    [{ questions: [{ text: ' ', options: [{ text: 'a', is_correct: true }, { text: 'b' }] }] }, 'Every question needs text'],
    [{ questions: [{ text: 'Q', options: [{ text: 'a', is_correct: true }] }] }, 'Every question needs at least 2 options'],
    [{ questions: [{ text: 'Q', options: [{ text: 'a' }, { text: 'b' }] }] }, 'Question "Q" needs at least one correct option'],
    [{ questions: [{ text: 'Q', options: [{ text: 'a', is_correct: true }, { text: ' ' }] }] }, 'Every option needs text'],
  ])('rejects %j', async (overrides, error) => {
    const res = await api().post('/api/quizzes').set(bearer(cast.admin.token)).send(sampleQuiz(overrides));
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(error);
  });

  test('is admin-only', async () => {
    const res = await api().post('/api/quizzes').set(bearer(cast.ana.token)).send(sampleQuiz());
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/quizzes/:id', () => {
  test('replaces the quiz contents', async () => {
    const quiz = await createQuiz(cast.admin.token);
    const res = await api()
      .put(`/api/quizzes/${quiz.id}`)
      .set(bearer(cast.admin.token))
      .send(sampleQuiz({
        title: 'Capitals v2',
        topic: 'Travel',
        is_published: false,
        questions: [{ text: 'Capital of Peru?', options: [{ text: 'Lima', is_correct: true }, { text: 'Quito' }] }],
      }));
    expect(res.status).toBe(200);
    expect(res.body.quiz).toMatchObject({ title: 'Capitals v2', topic: 'Travel', is_published: false });
    expect(res.body.quiz.questions).toHaveLength(1);
    expect(res.body.quiz.questions[0].options.map((o) => o.text)).toEqual(['Lima', 'Quito']);
  });

  test('404 for a missing quiz, 400 for bad input, 403 for learners', async () => {
    const quiz = await createQuiz(cast.admin.token);
    expect((await api().put('/api/quizzes/999').set(bearer(cast.admin.token)).send(sampleQuiz())).status).toBe(404);
    expect((await api().put(`/api/quizzes/${quiz.id}`).set(bearer(cast.admin.token)).send(sampleQuiz({ title: '' }))).status).toBe(400);
    expect((await api().put(`/api/quizzes/${quiz.id}`).set(bearer(cast.ana.token)).send(sampleQuiz())).status).toBe(403);
  });
});

describe('DELETE /api/quizzes/:id', () => {
  test('deletes the quiz and everything under it', async () => {
    const quiz = await createQuiz(cast.admin.token);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }]);
    const res = await api().delete(`/api/quizzes/${quiz.id}`).set(bearer(cast.admin.token));
    expect(res.body).toEqual({ ok: true });
    expect((await api().get(`/api/quizzes/${quiz.id}`).set(bearer(cast.admin.token))).status).toBe(404);
    expect((await api().delete(`/api/quizzes/${quiz.id}`).set(bearer(cast.admin.token))).status).toBe(404);
  });

  test('is admin-only', async () => {
    const quiz = await createQuiz(cast.admin.token);
    expect((await api().delete(`/api/quizzes/${quiz.id}`).set(bearer(cast.ana.token))).status).toBe(403);
  });
});

describe('GET /api/quizzes', () => {
  test('admins see every quiz with question and assignee counts, ordered by topic', async () => {
    await createQuiz(cast.admin.token, { title: 'Z quiz', topic: 'Zoology' });
    const a = await createQuiz(cast.admin.token, { title: 'A quiz', topic: 'Art', is_published: false });
    await assign(cast.admin.token, a.id, [{ userId: cast.ana.user.id }, { userId: cast.ben.user.id }]);
    const res = await api().get('/api/quizzes').set(bearer(cast.admin.token));
    expect(res.body.quizzes.map((q) => [q.title, q.question_count, q.assignee_count])).toEqual([
      ['A quiz', 2, 2],
      ['Z quiz', 2, 0],
    ]);
  });

  test('learners see only published quizzes assigned to them, with their due date', async () => {
    const mine = await createQuiz(cast.admin.token, { title: 'Mine' });
    const draft = await createQuiz(cast.admin.token, { title: 'Draft', is_published: false });
    const other = await createQuiz(cast.admin.token, { title: 'Other' });
    const due = '2030-01-15T17:00:00.000Z';
    await assign(cast.admin.token, mine.id, [{ userId: cast.ana.user.id, dueAt: due }]);
    await assign(cast.admin.token, draft.id, [{ userId: cast.ana.user.id }]);
    await assign(cast.admin.token, other.id, [{ userId: cast.ben.user.id }]);

    const res = await api().get('/api/quizzes').set(bearer(cast.ana.token));
    expect(res.body.quizzes).toHaveLength(1);
    expect(res.body.quizzes[0]).toMatchObject({ title: 'Mine', question_count: 2 });
    expect(new Date(res.body.quizzes[0].due_at).toISOString()).toBe(due);
    expect(res.body.quizzes[0].assigned_at).toBeTruthy();
    expect(res.body.quizzes[0]).not.toHaveProperty('assignee_count');
  });

  test('requires login', async () => {
    expect((await api().get('/api/quizzes')).status).toBe(401);
  });
});

describe('GET /api/quizzes/:id', () => {
  test('admins get the answer key', async () => {
    const quiz = await createQuiz(cast.admin.token);
    const res = await api().get(`/api/quizzes/${quiz.id}`).set(bearer(cast.admin.token));
    expect(res.body.quiz.questions[0].options[0]).toHaveProperty('is_correct', true);
  });

  test('learners never see is_correct', async () => {
    const quiz = await createQuiz(cast.admin.token);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }]);
    const res = await api().get(`/api/quizzes/${quiz.id}`).set(bearer(cast.ana.token));
    expect(res.status).toBe(200);
    const options = res.body.quiz.questions.flatMap((q) => q.options);
    expect(options.length).toBe(5);
    options.forEach((o) => expect(o).not.toHaveProperty('is_correct'));
  });

  test('learners get 404 for quizzes that are unassigned, drafts, or missing', async () => {
    const unassigned = await createQuiz(cast.admin.token);
    const draft = await createQuiz(cast.admin.token, { is_published: false });
    await assign(cast.admin.token, draft.id, [{ userId: cast.ana.user.id }]);
    for (const id of [unassigned.id, draft.id, 999, 'abc']) {
      expect((await api().get(`/api/quizzes/${id}`).set(bearer(cast.ana.token))).status).toBe(404);
    }
  });
});
